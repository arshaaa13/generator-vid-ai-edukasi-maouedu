// Sumopod OpenAI-Compatible AI Client (https://ai.sumopod.com/v1)
// Supports DeepSeek V4.1 Flash (deepseek-v4.1-flash-1017), DeepSeek Flash/Pro, Claude Opus, etc.
// Provides dynamic per-key model discovery (/v1/models), multimodal image conversion, and strict JSON extraction.

import crypto from "node:crypto";

export const DEFAULT_SUMOPOD_BASE_URL = "https://ai.sumopod.com/v1";
export const SUMOPOD_PREFERRED_ORDER = [
  "deepseek-v4.1-flash-1017",
  "deepseek-flash",
  "deepseek-v4-flash",
  "claude-opus-5-5",
  "deepseek-v4-pro"
];

const PLACEHOLDER_RE = /^(your_|ganti_|replace_|sk-placeholder|sk_test)/i;
const keyModelCache = new Map();
const MODEL_CACHE_TTL_MS = 5 * 60 * 1000;

export function isSumopodBalanceError(status, errTxt = "") {
  if (status === 402) return true;
  return /(insufficient|balance|credit|budget|spending limit|quota exceeded|payment required|out of funds)/i.test(
    String(errTxt || "")
  );
}

export function cleanSumopodKey(raw = "") {
  const s = String(raw || "")
    .trim()
    .replace(/^[A-Z0-9_]+=/, "")
    .replace(/^['"]|['"]$/g, "")
    .trim();
  if (!s || PLACEHOLDER_RE.test(s)) return "";
  return s;
}

function splitKeys(raw = "") {
  return String(raw || "")
    .split(/[,;\n]+/)
    .map((k) => cleanSumopodKey(k))
    .filter(Boolean);
}

export function collectSumopodKeys(browserKey = "") {
  return Array.from(
    new Set([
      ...splitKeys(browserKey),
      ...splitKeys(process.env.SUMOPOD_API_KEY),
      ...splitKeys(process.env.SUMOPOD_API_KEY_2)
    ])
  );
}

export function getSumopodBaseUrl() {
  const raw = String(process.env.SUMOPOD_BASE_URL || DEFAULT_SUMOPOD_BASE_URL)
    .trim()
    .replace(/\/+$/, "");
  return /^https:\/\/[a-z0-9.-]+/i.test(raw) ? raw : DEFAULT_SUMOPOD_BASE_URL;
}

function keyHash(key) {
  return crypto.createHash("sha256").update(key).digest("hex").slice(0, 12);
}

export async function fetchSumopodModels(browserKey = "", { forceRefresh = false } = {}) {
  const keys = collectSumopodKeys(browserKey);
  const envDefault = String(process.env.SUMOPOD_MODEL || "deepseek-v4.1-flash-1017").trim();

  if (!keys.length) {
    return {
      ok: false,
      source: "builtin_fallback",
      models: SUMOPOD_PREFERRED_ORDER.map((id) => ({ id, owned_by: "sumopod" })),
      warning: "SUMOPOD_API_KEY belum diatur.",
      error: "SUMOPOD_API_KEY belum diatur."
    };
  }

  const baseUrl = getSumopodBaseUrl();
  let lastError = "Gagal mengambil daftar model Sumopod.";

  for (const key of keys) {
    const cacheId = keyHash(key);
    const cached = keyModelCache.get(cacheId);
    if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
      return { ok: true, source: "live_cache", models: cached.models, warning: null };
    }

    try {
      const resp = await fetch(`${baseUrl}/models`, {
        method: "GET",
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(7000)
      });
      if (!resp.ok) {
        const snippet = await resp.text().catch(() => "");
        lastError = `Sumopod /models HTTP ${resp.status}: ${snippet.slice(0, 120)}`;
        continue;
      }
      const data = await resp.json();
      const rawList = Array.isArray(data?.data) ? data.data : [];
      const models = rawList
        .filter((m) => m && m.id)
        .map((m) => ({
          id: String(m.id).trim(),
          owned_by: String(m.owned_by || "sumopod"),
          maxInputTokens: Number(m.max_input_tokens) || null,
          maxOutputTokens: Number(m.max_output_tokens) || null
        }));

      if (models.length) {
        keyModelCache.set(cacheId, {
          models,
          expiresAt: Date.now() + MODEL_CACHE_TTL_MS
        });
        return { ok: true, source: "live_api", models, warning: null };
      }
    } catch (err) {
      lastError = `Sumopod /models error: ${err?.message || "network"}`;
    }
  }

  return {
    ok: false,
    source: "env_fallback",
    models: [{ id: envDefault, owned_by: "sumopod" }],
    warning: lastError,
    error: lastError
  };
}

async function resolveModelsForKey(key, preferredModel = "") {
  const cleanPref = String(preferredModel || "").trim();
  const explicit = cleanPref && cleanPref !== "auto" ? cleanPref : "";
  const envDefault = String(process.env.SUMOPOD_MODEL || "").trim();

  // Discover the exact models enabled on this API key (cached 5 min) so we never waste requests on locked models
  const live = await fetchSumopodModels(key);
  const liveIds = live.ok && live.models?.length ? live.models.map((m) => m.id) : [];

  if (liveIds.length) {
    const ordered = [];
    if (explicit && liveIds.includes(explicit)) ordered.push(explicit);
    if (envDefault && liveIds.includes(envDefault) && !ordered.includes(envDefault)) {
      ordered.push(envDefault);
    }
    for (const pref of SUMOPOD_PREFERRED_ORDER) {
      if (liveIds.includes(pref) && !ordered.includes(pref)) ordered.push(pref);
    }
    for (const id of liveIds) {
      if (!ordered.includes(id)) ordered.push(id);
    }
    return ordered;
  }

  return Array.from(
    new Set([explicit, envDefault, ...SUMOPOD_PREFERRED_ORDER].filter(Boolean))
  );
}

function buildUserMessageContent(parts = null, userPrompt = "") {
  if (!Array.isArray(parts) || !parts.length) {
    return String(userPrompt || "");
  }

  const hasBinaryImage = parts.some((p) => p?.inlineData?.data);
  if (!hasBinaryImage) {
    return parts
      .map((p) => p?.text || "")
      .filter(Boolean)
      .join("\n\n");
  }

  const converted = [];
  for (const p of parts) {
    if (p?.text) {
      converted.push({ type: "text", text: String(p.text) });
    } else if (p?.inlineData?.data) {
      const mime = p.inlineData.mimeType || "image/jpeg";
      converted.push({
        type: "image_url",
        image_url: {
          url: `data:${mime};base64,${p.inlineData.data}`
        }
      });
    }
  }
  return converted.length ? converted : String(userPrompt || "");
}

function parseStrictJsonObject(rawText = "") {
  const stripped = String(rawText || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const match = stripped.match(/\{[\s\S]*\}/);
  if (!match) return null;
  return JSON.parse(match[0]);
}

/**
 * Executes an OpenAI-compatible JSON completion on Sumopod AI (ai.sumopod.com/v1).
 */
export async function callSumopodChatJson({
  sumopodApiKey = "",
  preferredModel = "",
  systemInstruction = "",
  userPrompt = "",
  parts = null,
  temperature = 0.72,
  maxOutputTokens = 16384,
  timeoutMs = 32000
}) {
  const candidateKeys = collectSumopodKeys(sumopodApiKey);
  if (!candidateKeys.length) {
    return { ok: false, data: null, model: null, elapsedMs: 0, error: "SUMOPOD_API_KEY belum diatur." };
  }

  const baseUrl = getSumopodBaseUrl();
  const messages = [];
  if (systemInstruction) {
    messages.push({ role: "system", content: String(systemInstruction) });
  }
  messages.push({ role: "user", content: buildUserMessageContent(parts, userPrompt) });

  let lastError = "Sumopod tidak mengembalikan JSON valid.";
  let lastStatus = null;
  let balanceExhausted = false;

  for (const key of candidateKeys) {
    let keyBalanceOut = false;
    const models = await resolveModelsForKey(key, preferredModel);
    for (const model of models) {
      let useJsonFormat = true;
      let useReasoningNone = /^deepseek/i.test(model);
      for (let attempt = 0; attempt < 2; attempt++) {
        const t0 = Date.now();
        try {
          const payload = {
            model,
            messages,
            temperature,
            max_tokens: maxOutputTokens
          };
          if (useJsonFormat) {
            payload.response_format = { type: "json_object" };
          }
          if (useReasoningNone) {
            // Disables hidden thinking-token overhead on DeepSeek V4.1 Flash so Vercel stays fast (<15s) and saves user balance
            payload.reasoning_effort = "none";
          }

          const resp = await fetch(`${baseUrl}/chat/completions`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${key}`
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(timeoutMs)
          });

          if (resp.ok) {
            const j = await resp.json();
            const content = j?.choices?.[0]?.message?.content;
            const rawText = Array.isArray(content)
              ? content.map((c) => c?.text || "").join("\n")
              : String(content || "");
            const parsed = parseStrictJsonObject(rawText);
            if (parsed && typeof parsed === "object") {
              return {
                ok: true,
                data: parsed,
                model: `sumopod:${model}`,
                rawModel: model,
                provider: "sumopod",
                usage: j?.usage || null,
                balanceExhausted: false,
                elapsedMs: Date.now() - t0,
                error: null
              };
            }
            lastError = `Sumopod (${model}): respons tidak berisi JSON valid.`;
            break;
          }

          const errTxt = await resp.text().catch(() => "");
          lastStatus = resp.status;
          lastError = `Sumopod (${model}) HTTP ${resp.status}: ${errTxt.slice(0, 160)}`;

          if (isSumopodBalanceError(resp.status, errTxt)) {
            balanceExhausted = true;
            keyBalanceOut = true;
            break;
          }
          if (resp.status === 400 && useReasoningNone && /reasoning_effort/i.test(errTxt)) {
            useReasoningNone = false;
            continue;
          }
          if (resp.status === 400 && useJsonFormat && /response_format|json_object/i.test(errTxt)) {
            useJsonFormat = false;
            continue;
          }
          if ((resp.status === 429 || resp.status >= 500) && attempt === 0) {
            await new Promise((r) => setTimeout(r, 850));
            continue;
          }
          break;
        } catch (err) {
          lastError = `Sumopod (${model}): ${err?.message || "timeout"}`;
          // Never re-run a full timeout attempt twice inside a 60s serverless ceiling
          if (attempt === 0 && !/timeout|abort/i.test(lastError)) {
            await new Promise((r) => setTimeout(r, 700));
            continue;
          }
          break;
        }
      }
      if (keyBalanceOut) break;
    }
  }

  return {
    ok: false,
    data: null,
    model: null,
    status: lastStatus,
    balanceExhausted,
    elapsedMs: 0,
    error: lastError
  };
}
