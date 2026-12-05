// Unified Google Gemini Primary AI Transport & Reliability Engine for MaouEdu Studio
// Exclusive primary reasoning provider: Google Gemini.
// Supports Text-to-JSON Scriptwriting, Auto-Research, Creative World Planning, 2D/3D Direction,
// 3D Rig Synthesis, and Multimodal Vision Self-Critique with:
// - Transient retry with exponential backoff & Retry-After awareness
// - Per-(key, model) cooldown tracking & multi-key rotation
// - Strict timeout & context-limit handling
// - Structured JSON validation & malformed response recovery
// - TTL response caching & duplicate in-flight request deduplication
// - Secret-redacted structured error diagnostics

import crypto from "node:crypto";
import { GEMINI_TEXT_MODELS, cleanModelId, resolveOrderedModels } from "./gemini-models.js";

export const PRIMARY_AI_PROVIDER = "gemini";

// All active Gemini text/multimodal models ordered fastest free-tier first, then 3.x Flash, Gemini 4 Flagship, Pro & Omni
export const GEMINI_VIDEO_MODELS = GEMINI_TEXT_MODELS;

const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 60;
const responseCache = new Map();
const inFlightRequests = new Map();
const slotCooldowns = new Map();
const stats = {
  totalCalls: 0,
  cacheHits: 0,
  dedupedHits: 0,
  retriesExecuted: 0,
  successes: 0,
  failures: 0
};

export function cleanApiKey(raw = "") {
  return String(raw || "")
    .trim()
    .replace(/^[A-Z0-9_]+=/, "")
    .replace(/^['"]|['"]$/g, "")
    .trim();
}

function splitMultiKeys(raw = "") {
  return String(raw || "")
    .split(/[,;\n]+/)
    .map((part) => cleanApiKey(part))
    .filter(Boolean);
}

export function collectGeminiKeys(browserKey = "") {
  return Array.from(
    new Set([
      ...splitMultiKeys(browserKey),
      ...splitMultiKeys(process.env.GEMINI_API_KEY),
      ...splitMultiKeys(process.env.GEMINI_API_KEY_2),
      ...splitMultiKeys(process.env.GEMINI_API_KEY_BACKUP)
    ])
  );
}

export function resetGeminiClientStateForTest() {
  responseCache.clear();
  inFlightRequests.clear();
  slotCooldowns.clear();
  stats.totalCalls = 0;
  stats.cacheHits = 0;
  stats.dedupedHits = 0;
  stats.retriesExecuted = 0;
  stats.successes = 0;
  stats.failures = 0;
}

export function getGeminiClientStats() {
  return {
    provider: PRIMARY_AI_PROVIDER,
    ...stats,
    cacheSize: responseCache.size,
    inFlightCount: inFlightRequests.size,
    activeCooldownSlots: Array.from(slotCooldowns.entries()).filter(([, until]) => until > Date.now()).length
  };
}

function redactSecrets(text = "", keys = []) {
  let out = String(text || "");
  for (const k of keys || []) {
    if (k && k.length >= 6) {
      out = out.split(k).join("[REDACTED_KEY]");
    }
  }
  out = out.replace(/key=[^&\s"']+/gi, "key=[REDACTED]");
  out = out.replace(/AIza[0-9A-Za-z\-_]{16,}/g, "[REDACTED_GEMINI_KEY]");
  return out;
}

function parseRetryAfterMs(headers, bodyText = "", maxWaitMs = 8000) {
  try {
    const hdr = headers?.get?.("retry-after") || "";
    if (hdr) {
      const sec = Number(hdr);
      if (Number.isFinite(sec) && sec > 0) {
        return { waitMs: Math.min(maxWaitMs, Math.ceil(sec * 1000)), rawMs: Math.ceil(sec * 1000), source: "header" };
      }
      const dateMs = Date.parse(hdr);
      if (Number.isFinite(dateMs) && dateMs > Date.now()) {
        const diff = dateMs - Date.now();
        return { waitMs: Math.min(maxWaitMs, diff), rawMs: diff, source: "header_date" };
      }
    }
  } catch {}
  const m = String(bodyText || "").match(/retry\s+in\s+([\d.]+)\s*(ms|s|m|h)/i);
  if (m) {
    const val = Number(m[1]);
    const unit = String(m[2] || "s").toLowerCase();
    const mult = unit === "ms" ? 1 : unit === "m" ? 60000 : unit === "h" ? 3600000 : 1000;
    if (Number.isFinite(val) && val > 0) {
      const rawMs = Math.ceil(val * mult);
      return { waitMs: Math.min(maxWaitMs, rawMs), rawMs, source: "body" };
    }
  }
  return { waitMs: 0, rawMs: 0, source: "none" };
}

function classifyGeminiHttpError(status, errBody = "") {
  const txt = String(errBody || "");
  if (status === 401 || status === 403) {
    return { category: "AUTH_ERROR", retryable: false, dailyQuota: false, contextLimit: false };
  }
  if (status === 404) {
    return { category: "MODEL_NOT_FOUND", retryable: false, dailyQuota: false, contextLimit: false };
  }
  if (status === 429) {
    const daily = /per_day|perday|daily|generate_content_free_tier_requests|limit:\s*\d+.*day/i.test(txt);
    return {
      category: daily ? "QUOTA_EXHAUSTED" : "RATE_LIMITED",
      retryable: !daily,
      dailyQuota: daily,
      contextLimit: false
    };
  }
  if (status === 400 && /token|context|too\s+long|exceeds\s+the\s+maximum|input\s+length/i.test(txt)) {
    return { category: "CONTEXT_LIMIT_EXCEEDED", retryable: true, dailyQuota: false, contextLimit: true };
  }
  if (status >= 500 || status === 408) {
    return { category: "TRANSIENT_SERVER_ERROR", retryable: true, dailyQuota: false, contextLimit: false };
  }
  return { category: "REQUEST_ERROR", retryable: false, dailyQuota: false, contextLimit: false };
}

export function parseStructuredJsonResponse(rawText = "") {
  const stripped = String(rawText || "")
    .replace(/^\uFEFF/, "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  if (!stripped) return null;

  const tryParse = (candidate) => {
    try {
      const obj = JSON.parse(candidate);
      return obj && typeof obj === "object" ? obj : null;
    } catch {
      // Repair common LLM trailing comma defect cleanly
      try {
        const repaired = candidate.replace(/,\s*([}\]])/g, "$1");
        const obj = JSON.parse(repaired);
        return obj && typeof obj === "object" ? obj : null;
      } catch {
        return null;
      }
    }
  };

  const direct = tryParse(stripped);
  if (direct) return direct;

  const match = stripped.match(/\{[\s\S]*\}/);
  if (match) {
    return tryParse(match[0]);
  }
  return null;
}

function buildCompactPartsForContextLimit(contentParts = []) {
  return contentParts.map((part) => {
    if (typeof part?.text === "string" && part.text.length > 6000) {
      return { text: `${part.text.slice(0, 4800)}\n...[ringkas demi batas konteks]...\n${part.text.slice(-900)}` };
    }
    return part;
  });
}

function buildCacheKey({ preferredModel, models, systemInstruction, contentParts, temperature, maxOutputTokens }) {
  const hasBinary = contentParts.some((p) => p?.inlineData?.data);
  if (hasBinary) return ""; // Do not cache multimodal base64 image frames
  const payload = JSON.stringify({
    p: cleanModelId(preferredModel) || "auto",
    m: Array.isArray(models) ? models.slice(0, 6) : [],
    s: String(systemInstruction || ""),
    u: contentParts.map((p) => p?.text || "").join("\n"),
    t: Number(temperature) || 0.72,
    o: Number(maxOutputTokens) || 16384
  });
  return crypto.createHash("sha256").update(payload).digest("hex");
}

function readCache(key) {
  if (!key || !responseCache.has(key)) return null;
  const entry = responseCache.get(key);
  if (!entry || entry.expiresAt <= Date.now()) {
    responseCache.delete(key);
    return null;
  }
  return entry.value;
}

function writeCache(key, value, ttlMs = DEFAULT_CACHE_TTL_MS) {
  if (!key || ttlMs <= 0) return;
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = responseCache.keys().next().value;
    if (oldest) responseCache.delete(oldest);
  }
  responseCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

/**
 * Executes a reliable Google Gemini JSON generation call (Text or Multimodal Vision).
 */
export async function callGeminiJson({
  geminiApiKey = "",
  systemInstruction = "",
  userPrompt = "",
  parts = null,
  temperature = 0.72,
  maxOutputTokens = 16384,
  timeoutMs = 28000,
  models = GEMINI_VIDEO_MODELS,
  preferredModel = "",
  maxAttemptsPerModel = 2,
  retryBaseMs = 700,
  enableCache = true,
  cacheTtlMs = DEFAULT_CACHE_TTL_MS,
  bypassCache = false,
  validate = null
}) {
  stats.totalCalls++;
  const startedAllAt = Date.now();
  const candidateKeys = collectGeminiKeys(geminiApiKey);
  if (!candidateKeys.length) {
    stats.failures++;
    const errMsg = "GEMINI_API_KEY belum diatur. Isi API Key Google Gemini di ⚙️ API & Voice atau .env.local.";
    return {
      ok: false,
      data: null,
      model: null,
      provider: PRIMARY_AI_PROVIDER,
      elapsedMs: 0,
      error: errMsg,
      diagnostics: {
        provider: PRIMARY_AI_PROVIDER,
        errorCategory: "MISSING_API_KEY",
        httpStatus: 400,
        attempts: 0,
        retries: 0,
        modelsTried: [],
        retryAfterMs: 0,
        retryable: false,
        message: errMsg,
        elapsedMs: 0
      }
    };
  }

  const baseContentParts = Array.isArray(parts) && parts.length ? parts : [{ text: String(userPrompt || "") }];
  const orderedModels = resolveOrderedModels(preferredModel, models);
  const cacheKey = enableCache && !bypassCache
    ? buildCacheKey({
        preferredModel,
        models: orderedModels,
        systemInstruction,
        contentParts: baseContentParts,
        temperature,
        maxOutputTokens
      })
    : "";

  const cachedHit = readCache(cacheKey);
  if (cachedHit) {
    stats.cacheHits++;
    return {
      ...cachedHit,
      cached: true,
      elapsedMs: 0
    };
  }

  if (cacheKey && inFlightRequests.has(cacheKey)) {
    stats.dedupedHits++;
    const shared = await inFlightRequests.get(cacheKey);
    return { ...shared, deduped: true };
  }

  const executeTask = (async () => {
    let activeParts = baseContentParts;
    let activeSystemInstruction = String(systemInstruction || "");
    const attemptsCap = Math.max(1, Math.min(4, Number(maxAttemptsPerModel) || 2));
    const baseDelay = Math.max(20, Math.min(4000, Number(retryBaseMs) || 700));

    let totalAttempts = 0;
    let totalRetries = 0;
    const modelsTried = [];
    let lastError = "Google Gemini tidak mengembalikan JSON valid.";
    let lastCategory = "UNKNOWN_ERROR";
    let lastStatus = 500;
    let lastRetryAfterMs = 0;
    let sawRetryable = false;

    const deadKeys = new Set();

    for (const key of candidateKeys) {
      if (deadKeys.has(key)) continue;
      for (const model of orderedModels) {
        const slot = `${key.slice(-6)}:${model}`;
        const cooldownUntil = slotCooldowns.get(slot) || 0;
        if (cooldownUntil > Date.now()) {
          lastCategory = "RATE_LIMITED";
          lastStatus = 429;
          lastRetryAfterMs = Math.max(lastRetryAfterMs, cooldownUntil - Date.now());
          sawRetryable = true;
          continue;
        }

        if (!modelsTried.includes(model)) modelsTried.push(model);

        for (let attempt = 0; attempt < attemptsCap; attempt++) {
          totalAttempts++;
          if (attempt > 0) {
            totalRetries++;
            stats.retriesExecuted++;
          }
          const t0 = Date.now();
          const body = {
            contents: [{ role: "user", parts: activeParts }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature,
              maxOutputTokens
            }
          };
          if (activeSystemInstruction) {
            body.systemInstruction = { parts: [{ text: activeSystemInstruction }] };
          }

          try {
            const resp = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
                model
              )}:generateContent?key=${encodeURIComponent(key)}`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(timeoutMs)
              }
            );

            if (resp.ok) {
              const rawJson = await resp.json().catch(() => null);
              const finishReason = rawJson?.candidates?.[0]?.finishReason || "";
              const resParts = rawJson?.candidates?.[0]?.content?.parts || [];
              const textOut = resParts
                .filter((p) => p?.text && !p?.thought)
                .map((p) => p.text)
                .join("\n");

              const parsed = parseStructuredJsonResponse(textOut);
              const validSchema = parsed ? (typeof validate === "function" ? Boolean(validate(parsed)) : true) : false;

              if (parsed && validSchema) {
                const elapsedMs = Date.now() - t0;
                stats.successes++;
                const okResult = {
                  ok: true,
                  data: parsed,
                  model,
                  provider: PRIMARY_AI_PROVIDER,
                  trainedPlaybookActive: true,
                  cached: false,
                  elapsedMs,
                  error: null,
                  diagnostics: {
                    provider: PRIMARY_AI_PROVIDER,
                    model,
                    errorCategory: null,
                    httpStatus: 200,
                    attempts: totalAttempts,
                    retries: totalRetries,
                    modelsTried,
                    retryAfterMs: 0,
                    retryable: false,
                    message: "OK",
                    elapsedMs
                  }
                };
                writeCache(cacheKey, okResult, cacheTtlMs);
                return okResult;
              }

              lastStatus = 502;
              lastCategory = parsed ? "SCHEMA_VALIDATION_FAILED" : "MALFORMED_JSON";
              lastError = parsed
                ? `${model}: JSON valid tetapi tidak memenuhi struktur skema MaouEdu${finishReason ? ` (finishReason=${finishReason})` : ""}.`
                : `${model}: respons tidak berisi objek JSON valid${finishReason ? ` (finishReason=${finishReason})` : ""}.`;
              sawRetryable = true;
              if (attempt < attemptsCap - 1) {
                const waitMs = Math.min(3500, baseDelay * Math.pow(2, attempt));
                await new Promise((r) => setTimeout(r, waitMs));
                continue;
              }
              break;
            }

            const errBody = await resp.text().catch(() => "");
            const sanitizedBody = redactSecrets(errBody, candidateKeys);
            const classified = classifyGeminiHttpError(resp.status, sanitizedBody);
            const retryInfo = parseRetryAfterMs(resp.headers, sanitizedBody, 6500);

            lastStatus = resp.status;
            lastCategory = classified.category;
            lastError = redactSecrets(`${model} HTTP ${resp.status}: ${sanitizedBody.slice(0, 220)}`, candidateKeys);
            if (retryInfo.rawMs > 0) lastRetryAfterMs = retryInfo.rawMs;

            if (classified.category === "AUTH_ERROR") {
              deadKeys.add(key);
              break;
            }

            if (classified.contextLimit && attempt < attemptsCap - 1) {
              sawRetryable = true;
              activeParts = buildCompactPartsForContextLimit(activeParts);
              if (activeSystemInstruction.length > 9000) {
                activeSystemInstruction = `${activeSystemInstruction.slice(0, 7500)}\n...[ringkas demi batas konteks]...`;
              }
              continue;
            }

            if (classified.dailyQuota) {
              slotCooldowns.set(slot, Date.now() + Math.max(60000, Math.min(15 * 60 * 1000, retryInfo.rawMs || 10 * 60 * 1000)));
              break;
            }

            if (classified.retryable) {
              sawRetryable = true;
              if (attempt < attemptsCap - 1) {
                const expWait = Math.min(6500, baseDelay * Math.pow(2, attempt));
                const waitMs = retryInfo.waitMs > 0 ? Math.max(expWait, retryInfo.waitMs) : expWait;
                await new Promise((r) => setTimeout(r, waitMs));
                continue;
              }
              if (resp.status === 429) {
                slotCooldowns.set(slot, Date.now() + Math.max(15000, Math.min(120000, retryInfo.rawMs || 25000)));
              }
            }
            break;
          } catch (err) {
            const rawMsg = redactSecrets(err?.message || String(err || "network error"), candidateKeys);
            const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError" || /timeout|aborted/i.test(rawMsg);
            lastStatus = isTimeout ? 408 : 503;
            lastCategory = isTimeout ? "TIMEOUT" : "NETWORK_ERROR";
            lastError = `${model}: ${rawMsg}`;
            sawRetryable = true;
            if (!isTimeout && attempt < attemptsCap - 1) {
              const waitMs = Math.min(4000, baseDelay * Math.pow(2, attempt));
              await new Promise((r) => setTimeout(r, waitMs));
              continue;
            }
            break;
          }
        }
      }
    }

    stats.failures++;
    const elapsedMs = Date.now() - startedAllAt;
    return {
      ok: false,
      data: null,
      model: null,
      provider: PRIMARY_AI_PROVIDER,
      elapsedMs,
      error: lastError,
      diagnostics: {
        provider: PRIMARY_AI_PROVIDER,
        errorCategory: lastCategory,
        httpStatus: lastStatus,
        attempts: totalAttempts,
        retries: totalRetries,
        modelsTried,
        retryAfterMs: lastRetryAfterMs,
        retryable: sawRetryable,
        message: lastError,
        elapsedMs
      }
    };
  })();

  if (cacheKey) inFlightRequests.set(cacheKey, executeTask);
  try {
    return await executeTask;
  } finally {
    if (cacheKey && inFlightRequests.get(cacheKey) === executeTask) {
      inFlightRequests.delete(cacheKey);
    }
  }
}
