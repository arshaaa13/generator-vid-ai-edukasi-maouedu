// MaouEdu TTS Diagnostics, Secret Sanitizer, Retry-After & Error Classifier (Zero-Dep ESM)
// Records EVERY provider attempt chronologically without truncating important diagnostic details,
// while strictly redacting API keys, Authorization headers, Supabase keys, passwords, and auth tokens.

import crypto from "node:crypto";

const PROVIDER_LABELS = Object.freeze({
  gemini_free: "Custom Trained 91% Voice (Algenib + DSP)",
  elevenlabs: "ElevenLabs API (Non-Production)",
  azure_neural: "Azure Neural TTS (Non-Production)",
  piper_neural: "Piper Neural VITS (Non-Production)",
  piper_neural_backup: "Piper Neural VITS (Non-Production)",
  gtts_baritone: "gTTS Baritone (Non-Production)"
});

const MAX_SAFE_LOG_LEN = 16000;

export function getProviderLabel(provider = "") {
  const key = String(provider || "").trim().toLowerCase();
  return PROVIDER_LABELS[key] || provider || "Unknown TTS";
}

export function generateTtsRequestId() {
  const ts = Date.now().toString(36);
  const rnd = crypto.randomBytes(4).toString("hex");
  return `tts_${ts}_${rnd}`;
}

export function maskSecretSlot(secret = "", index = 0) {
  const clean = String(secret || "").trim();
  if (!clean) return `key#${index + 1}`;
  if (clean.length <= 6) return `key#${index + 1} (***)`;
  return `key#${index + 1} (...${clean.slice(-4)})`;
}

/**
 * Collects all sensitive env secrets currently loaded in process.env so they can never leak into logs.
 */
export function collectKnownEnvSecrets(extraSecrets = []) {
  const out = new Set();
  const envNames = [
    "GEMINI_API_KEY",
    "GEMINI_API_KEY_1",
    "GEMINI_API_KEY_2",
    "GEMINI_API_KEY_3",
    "GEMINI_API_KEY_4",
    "GEMINI_API_KEYS",
    "ELEVENLABS_API_KEY",
    "AZURE_SPEECH_KEY",
    "SUPABASE_SECRET_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "APP_ACCESS_PIN",
    "SUMOPOD_API_KEY",
    "SUMOPOD_API_KEYS",
    "KAGGLE_KEY",
    "COMFY_BRIDGE_SECRET"
  ];
  for (const name of envNames) {
    const raw = String(process.env?.[name] || "").trim();
    if (!raw) continue;
    for (const part of raw.split(/[\s,;]+/)) {
      const p = part.trim();
      if (p.length >= 8) out.add(p);
    }
  }
  for (const item of Array.isArray(extraSecrets) ? extraSecrets : [extraSecrets]) {
    const raw = String(item || "").trim();
    if (!raw) continue;
    for (const part of raw.split(/[\s,;]+/)) {
      const p = part.trim();
      if (p.length >= 6) out.add(p);
    }
  }
  return Array.from(out).sort((a, b) => b.length - a.length);
}

/**
 * Sanitizes any error string/body/URL before storing, logging, or returning to frontend.
 * Preserves full multiline diagnostic detail while strictly removing ALL secrets & auth tokens!
 */
export function sanitizeTtsLogText(rawText = "", extraSecrets = []) {
  let out = String(rawText ?? "");
  if (!out) return "";

  const secrets = collectKnownEnvSecrets(extraSecrets);
  for (const sec of secrets) {
    if (sec && out.includes(sec)) {
      out = out.split(sec).join("[REDACTED_SECRET]");
    }
  }

  // Pattern-based redaction for keys, headers, tokens, passwords, and Supabase service_role tokens
  // Handles both raw newlines AND JSON-escaped `\n` prefixes as well as snake_case prefixes (e.g. supabase_secret=...)
  out = out
    .replace(/([?&](?:key|api_key|apikey|token|access_token|secret|password|pin)=)([^&\s"'<>\\]+)/gi, "$1[REDACTED]")
    .replace(/AIzaSy[0-9A-Za-z_-]{10,}/g, "[REDACTED_GEMINI_KEY]")
    .replace(/sb_secret_[0-9A-Za-z_-]{6,}/g, "[REDACTED_SUPABASE_SECRET]")
    .replace(/eyJhbGciOi[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[REDACTED_JWT]")
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, "$1[REDACTED_TOKEN]")
    .replace(/((?:xi-api-key|x-api-key|x-access-pin|ocp-apim-subscription-key|authorization|apikey)\s*[:=]\s*["']?)([^\r\n"',;}\s\\]+)/gi, "$1[REDACTED]")
    .replace(/((?:[a-z0-9_-]*_)?(?:password|passwd|pwd|secret|api_key|apiKey|access_token|refresh_token|service_role_key)\s*[:=]\s*["']?)([^\r\n"',;}\s\\]+)/gi, "$1[REDACTED]")
    .replace(/\bsk_[0-9a-f]{20,}\b/gi, "[REDACTED_API_KEY]")
    .replace(/\bsk-[A-Za-z0-9_-]{16,}\b/g, "[REDACTED_API_KEY]")
    .replace(/\bgsk_[A-Za-z0-9_-]{16,}\b/g, "[REDACTED_API_KEY]")
    .replace(/\bgh[pousr]_[A-Za-z0-9]{16,}\b/g, "[REDACTED_GITHUB_TOKEN]");

  if (out.length > MAX_SAFE_LOG_LEN) {
    out = `${out.slice(0, MAX_SAFE_LOG_LEN)}\n...[trimmed at 16000 chars safety limit]`;
  }
  return out;
}

export function sanitizeTtsObject(value, extraSecrets = []) {
  if (value == null) return value;
  if (typeof value === "string") return sanitizeTtsLogText(value, extraSecrets);
  if (Array.isArray(value)) return value.map((v) => sanitizeTtsObject(v, extraSecrets));
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (/^(authorization|xi-api-key|api_?key|secret|password|token|supabase_?secret|access_?pin)$/i.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeTtsObject(v, extraSecrets);
      }
    }
    return out;
  }
  return value;
}

/**
 * Parses standard HTTP `Retry-After` headers (seconds or HTTP-date) AND provider body hints (`retry in Xs`).
 */
export function parseRetryAfterMs(headers = null, bodyText = "", { maxWaitMs = 8000 } = {}) {
  let rawHeader = "";
  if (headers) {
    if (typeof headers.get === "function") {
      rawHeader = String(headers.get("retry-after") || headers.get("Retry-After") || "").trim();
    } else if (typeof headers === "object") {
      rawHeader = String(headers["retry-after"] || headers["Retry-After"] || "").trim();
    }
  }

  if (rawHeader) {
    const numSec = Number(rawHeader);
    if (Number.isFinite(numSec) && numSec >= 0) {
      const exactMs = Math.ceil(numSec * 1000);
      return {
        retryAfterMs: Math.min(maxWaitMs, Math.max(0, exactMs)),
        rawRetryAfterMs: exactMs,
        retryAfterSource: "header",
        rawHeader
      };
    }
    const dateMs = Date.parse(rawHeader);
    if (Number.isFinite(dateMs)) {
      const exactMs = Math.max(0, dateMs - Date.now());
      return {
        retryAfterMs: Math.min(maxWaitMs, exactMs),
        rawRetryAfterMs: exactMs,
        retryAfterSource: "header",
        rawHeader
      };
    }
  }

  const txt = String(bodyText || "");
  const bodySecMatch =
    txt.match(/retry\s+in\s+([\d.]+)\s*s/i) ||
    txt.match(/"retryDelay"\s*:\s*"([\d.]+)s"/i) ||
    txt.match(/try\s+again\s+in\s+([\d.]+)\s*s/i);
  if (bodySecMatch) {
    const sec = Number(bodySecMatch[1]);
    if (Number.isFinite(sec) && sec > 0) {
      const exactMs = Math.ceil(sec * 1000);
      return {
        retryAfterMs: Math.min(maxWaitMs, exactMs),
        rawRetryAfterMs: exactMs,
        retryAfterSource: "body",
        rawHeader: `${sec}s`
      };
    }
  }

  return {
    retryAfterMs: 0,
    rawRetryAfterMs: 0,
    retryAfterSource: "none",
    rawHeader: ""
  };
}

/**
 * Computes exponential backoff with bounded jitter while strictly honoring Retry-After when supplied.
 */
export function computeExponentialBackoffMs({
  attempt = 0,
  baseMs = 500,
  maxMs = 6500,
  retryAfterMs = 0,
  jitterRatio = 0.18
} = {}) {
  const safeBase = Math.max(15, Number(baseMs) || 500);
  const exp = safeBase * Math.pow(2, Math.max(0, attempt));
  const jitter = Math.round(exp * jitterRatio * Math.random());
  const computed = Math.min(maxMs, Math.round(exp + jitter));
  if (retryAfterMs > 0) {
    return Math.min(maxMs, Math.max(computed, Math.round(retryAfterMs)));
  }
  return computed;
}

export function isPermanentQuotaText(msg = "") {
  return /perday|per_day|daily|billing|plan|exhausted.*day|quota.*day|credit.*exhausted|character.*limit|exceeds your quota/i.test(
    String(msg || "")
  );
}

/**
 * Classifies any TTS HTTP/network/parse/timeout error into a deterministic errorCode,
 * rootCause (Indonesian), suggested nextAction, and retryable flag.
 */
export function classifyTtsError({
  provider = "",
  status = null,
  rawBody = "",
  parsedMessage = "",
  err = null,
  secrets = []
} = {}) {
  const providerLabel = getProviderLabel(provider);
  const rawCombined = parsedMessage || rawBody || err?.message || (status ? `HTTP ${status}` : "Error tidak diketahui");
  const sanitizedMessage = sanitizeTtsLogText(rawCombined, secrets);

  if (err && (err.name === "TimeoutError" || err.name === "AbortError" || /timed?\s*out|aborted/i.test(String(err.message || "")))) {
    return {
      errorCode: "TIMEOUT",
      httpStatus: status || 504,
      retryable: true,
      rootCause: `${providerLabel} melebihi batas waktu respons (timeout).`,
      nextAction: "Retry dengan exponential backoff atau fallback ke provider berikutnya.",
      sanitizedMessage
    };
  }

  if (err && /unexpected token|json|not valid json|syntaxerror/i.test(String(err.message || ""))) {
    return {
      errorCode: "INVALID_JSON",
      httpStatus: status || 502,
      retryable: true,
      rootCause: `${providerLabel} mengembalikan respons JSON tidak valid / rusak.`,
      nextAction: "Catat payload error tersanitasi, lalu retry atau fallback ke provider berikutnya.",
      sanitizedMessage
    };
  }

  if (status === 429) {
    const isDaily = isPermanentQuotaText(sanitizedMessage);
    return {
      errorCode: isDaily ? "QUOTA_EXHAUSTED" : "RATE_LIMITED",
      httpStatus: 429,
      retryable: !isDaily,
      isDailyQuota: isDaily,
      rootCause: isDaily
        ? `Kuota harian / billing ${providerLabel} telah habis (HTTP 429).`
        : `${providerLabel} terkena rate-limit sementara / RPM burst (HTTP 429).`,
      nextAction: isDaily
        ? "Rotasi API key / model atau langsung fallback ke provider berikutnya."
        : "Hormati Retry-After & retry dengan exponential backoff, lalu fallback jika tetap limit.",
      sanitizedMessage
    };
  }

  if (status === 401 || status === 403 || /api[_ ]?key[_ ]?invalid|invalid[_ ]?api[_ ]?key|unauthenticated|permission[_ ]?denied|unauthorized/i.test(sanitizedMessage)) {
    return {
      errorCode: "INVALID_API_KEY",
      httpStatus: status || 401,
      retryable: false,
      rootCause: `API key ${providerLabel} tidak valid, dicabut, atau tidak memiliki izin akses TTS (HTTP ${status || 401}).`,
      nextAction: "Periksa API key di ⚙️ API & Voice / Vercel Env Vars; sementara lanjutkan fallback provider berikutnya.",
      sanitizedMessage
    };
  }

  if (status === 402) {
    return {
      errorCode: "PLAN_RESTRICTED",
      httpStatus: 402,
      retryable: false,
      rootCause: `Paket akun ${providerLabel} membatasi voice/fitur yang dipilih (HTTP 402).`,
      nextAction: "Ganti ke premade male voice atau fallback ke provider berikutnya.",
      sanitizedMessage
    };
  }

  if (status === 404) {
    return {
      errorCode: "MODEL_NOT_FOUND",
      httpStatus: 404,
      retryable: false,
      rootCause: `Model atau voice ${providerLabel} tidak ditemukan (HTTP 404).`,
      nextAction: "Coba model/voice cadangan atau fallback ke provider berikutnya.",
      sanitizedMessage
    };
  }

  if (status >= 500 && status <= 599) {
    return {
      errorCode: "HTTP_5XX",
      httpStatus: status,
      retryable: true,
      rootCause: `Server upstream ${providerLabel} mengalami gangguan internal (HTTP ${status}).`,
      nextAction: "Retry dengan exponential backoff, lalu fallback ke provider berikutnya.",
      sanitizedMessage
    };
  }

  if (err && /fetch failed|network|econnrefused|enotfound|econnreset|socket|dns/i.test(String(err.message || ""))) {
    return {
      errorCode: "NETWORK_ERROR",
      httpStatus: status || 503,
      retryable: true,
      rootCause: `Gagal terhubung ke jaringan / endpoint ${providerLabel}.`,
      nextAction: "Retry singkat atau fallback ke provider berikutnya (termasuk Piper Neural lokal).",
      sanitizedMessage
    };
  }

  return {
    errorCode: status === 400 ? "BAD_REQUEST" : "PROVIDER_ERROR",
    httpStatus: status || 500,
    retryable: status === 408 || status >= 500,
    rootCause: `${providerLabel} gagal menghasilkan audio (${status ? `HTTP ${status}` : "error internal"}).`,
    nextAction: "Lanjutkan fallback ke provider berikutnya dan tinjau detail error di Panel Diagnostik TTS.",
    sanitizedMessage
  };
}

/**
 * Formats a complete multiline diagnostic log suitable for "Salin Log" (Copy Log) and full inspection.
 */
export function formatDiagnosticsCopyText(diag = {}) {
  const ved = diag.voiceErrorDetails || null;
  const lines = [
    `=== MAOUEDU TTS DIAGNOSTIC REPORT ===`,
    `Request ID      : ${diag.requestId || "-"}`,
    `Overall Status  : ${diag.overallStatus || "-"}`,
    `Production Voice: ${ved?.productionVoiceDisplayName || "Custom Trained 91% Voice"}`,
    ...(ved
      ? [
          `Trained Model   : ${ved.trainedModel || "-"}`,
          `Inference Runtime: ${ved.inferenceRuntime || "-"}`,
          `Voice Profile   : ${ved.voiceProfile || "-"}`,
          `Error Category  : ${ved.errorCategory || "-"}`,
          `Retry Attempts  : ${ved.retryAttempts ?? diag.totalRetries ?? 0}`,
          `Audio Gen Status: ${ved.audioGenerationStatus || "-"}`
        ]
      : []),
    `Active Provider : ${diag.activeProviderLabel || diag.activeProvider || "-"} (${diag.activeModel || "-"} / ${diag.activeVoice || "-"})`,
    `Fallback Used   : ${diag.fallbackUsed ? "YA" : "TIDAK"}${diag.fallbackReason ? ` (${diag.fallbackReason})` : ""}`,
    `Cache / Dedupe  : cacheHit=${Boolean(diag.cacheHit)} | deduped=${Boolean(diag.deduped)}`,
    `Total Duration  : ${diag.totalDurationMs ?? 0} ms | Total Retries: ${diag.totalRetries ?? 0}`,
    `Started At      : ${diag.startedAt || "-"}`,
    `Completed At    : ${diag.completedAt || "-"}`,
    `Summary         : ${diag.fullSummary || diag.shortSummary || "-"}`,
    `--- PROVIDER ATTEMPT HISTORY (${(diag.attempts || []).length} events) ---`
  ];

  for (const a of diag.attempts || []) {
    lines.push(
      `[#${a.attemptIndex}] ${a.timestamp} | ${a.providerLabel || a.provider} | model=${a.model || "-"} | voice=${a.voice || "-"} | status=${a.status} | http=${a.httpStatus ?? "-"} | code=${a.errorCode || "OK"} | retry=${a.retryNumber ?? 0} | duration=${a.durationMs ?? 0}ms | fallback=${a.fallbackStatus || "-"}`
    );
    if (a.retryAfterMs) lines.push(`     Retry-After : ${a.retryAfterMs} ms`);
    if (a.rootCause) lines.push(`     Penyebab    : ${a.rootCause}`);
    if (a.nextAction) lines.push(`     Tindakan    : ${a.nextAction}`);
    if (a.rawErrorSanitized) lines.push(`     Detail Error:\n       ${String(a.rawErrorSanitized).replace(/\n/g, "\n       ")}`);
  }
  return lines.join("\n");
}

export class TtsDiagnosticsTracker {
  constructor({
    requestId = generateTtsRequestId(),
    requestedProvider = "gemini_free",
    voicePreset = "maou_overlord",
    voiceId = "",
    phase = "JADI",
    textPreview = "",
    secrets = [],
    seedAttempts = []
  } = {}) {
    this.requestId = requestId;
    this.requestedProvider = requestedProvider;
    this.voicePreset = voicePreset;
    this.voiceId = voiceId;
    this.phase = phase;
    this.textPreview = String(textPreview || "").slice(0, 140);
    this.secrets = collectKnownEnvSecrets(secrets);
    this.startedAtMs = Date.now();
    this.startedAt = new Date(this.startedAtMs).toISOString();
    this.attempts = [];
    this.totalRetries = 0;

    if (Array.isArray(seedAttempts)) {
      for (const a of seedAttempts) {
        this.recordAttempt(a);
      }
    }
  }

  addSecrets(extra = []) {
    this.secrets = collectKnownEnvSecrets([...this.secrets, ...(Array.isArray(extra) ? extra : [extra])]);
  }

  recordAttempt({
    provider = "",
    model = "",
    voice = "",
    keySlot = "",
    status = "failed",
    httpStatus = null,
    errorCode = null,
    rawError = "",
    timestamp = new Date().toISOString(),
    durationMs = 0,
    retryNumber = 0,
    retryAfterMs = 0,
    rootCause = "",
    nextAction = "",
    fallbackStatus = "primary"
  } = {}) {
    const safeRetryNum = Math.max(0, Number(retryNumber) || 0);
    if (safeRetryNum > 0) this.totalRetries += 1;

    const entry = {
      attemptIndex: this.attempts.length + 1,
      provider: String(provider || ""),
      providerLabel: getProviderLabel(provider),
      model: String(model || ""),
      voice: String(voice || ""),
      keySlot: String(keySlot || ""),
      status: String(status || "failed"),
      httpStatus: httpStatus == null ? null : Number(httpStatus),
      errorCode: errorCode ? String(errorCode) : null,
      rawErrorSanitized: sanitizeTtsLogText(rawError, this.secrets),
      timestamp: String(timestamp || new Date().toISOString()),
      durationMs: Math.max(0, Math.round(Number(durationMs) || 0)),
      retryNumber: safeRetryNum,
      retryAfterMs: Math.max(0, Math.round(Number(retryAfterMs) || 0)),
      rootCause: sanitizeTtsLogText(rootCause, this.secrets),
      nextAction: sanitizeTtsLogText(nextAction, this.secrets),
      fallbackStatus: String(fallbackStatus || "primary")
    };
    this.attempts.push(entry);
    return entry;
  }

  finalize({
    overallStatus = "failed",
    activeProvider = "",
    activeModel = "",
    activeVoice = "",
    fallbackUsed = false,
    fallbackReason = "",
    cacheHit = false,
    deduped = false,
    shortSummary = "",
    fullSummary = "",
    voiceErrorDetails = null
  } = {}) {
    const completedAtMs = Date.now();
    const failedProviders = Array.from(
      new Set(this.attempts.filter((a) => a.status === "failed").map((a) => a.providerLabel))
    );
    const triedProviders = Array.from(new Set(this.attempts.map((a) => a.providerLabel)));

    let computedShort = shortSummary;
    let computedFull = fullSummary;

    if (!computedShort) {
      if (overallStatus === "success" || overallStatus === "cached") {
        computedShort = fallbackUsed
          ? `Fallback aktif: ${getProviderLabel(activeProvider)} (${activeVoice || activeModel})`
          : `${getProviderLabel(activeProvider)} aktif (${activeVoice || activeModel})`;
      } else if (overallStatus === "delegated") {
        computedShort = `Delegasi ke ${getProviderLabel(activeProvider)} (Browser Neural)`;
      } else {
        const lastFail = [...this.attempts].reverse().find((a) => a.status === "failed");
        computedShort = lastFail
          ? `${lastFail.providerLabel} gagal (${lastFail.errorCode || `HTTP ${lastFail.httpStatus || "?"}`}) — klik Detail Error`
          : "Seluruh provider TTS gagal — klik Detail Error";
      }
    }

    if (!computedFull) {
      if (overallStatus === "success" || overallStatus === "cached") {
        computedFull = fallbackUsed
          ? `Berhasil menghasilkan suara melalui fallback ${getProviderLabel(activeProvider)} (${activeModel || "-"} / ${activeVoice || "-"}). Provider gagal sebelumnya: ${failedProviders.join(", ") || "-"}.`
          : `Berhasil melalui ${getProviderLabel(activeProvider)} (${activeModel || "-"} / ${activeVoice || "-"})${cacheHit ? " [Cache Hit]" : ""}.`;
      } else if (overallStatus === "delegated") {
        computedFull = `Server mendelegasikan sintesis ke ${getProviderLabel(activeProvider)} di browser setelah: ${failedProviders.join(" → ") || "permintaan langsung"}.`;
      } else {
        const failLines = this.attempts
          .filter((a) => a.status === "failed" || a.status === "skipped")
          .map(
            (a) =>
              `• ${a.providerLabel} (${a.model || "-"}): [${a.errorCode || "ERR"}${a.httpStatus ? ` HTTP ${a.httpStatus}` : ""}] ${a.rootCause || a.rawErrorSanitized}`
          );
        computedFull = [
          `Semua provider TTS yang tersedia gagal (${triedProviders.join(" → ")}).`,
          ...failLines
        ].join("\n");
      }
    }

    const report = {
      requestId: this.requestId,
      requestedProvider: this.requestedProvider,
      voicePreset: this.voicePreset,
      phase: this.phase,
      textPreview: this.textPreview,
      overallStatus,
      activeProvider: activeProvider || "",
      activeProviderLabel: activeProvider ? getProviderLabel(activeProvider) : "",
      activeModel: activeModel || "",
      activeVoice: activeVoice || "",
      fallbackUsed: Boolean(fallbackUsed),
      fallbackReason: sanitizeTtsLogText(fallbackReason, this.secrets),
      fallbackChainAttempted: triedProviders,
      failedProviders,
      cacheHit: Boolean(cacheHit),
      deduped: Boolean(deduped),
      totalDurationMs: Math.max(0, completedAtMs - this.startedAtMs),
      totalRetries: this.totalRetries,
      startedAt: this.startedAt,
      completedAt: new Date(completedAtMs).toISOString(),
      shortSummary: sanitizeTtsLogText(computedShort, this.secrets),
      fullSummary: sanitizeTtsLogText(computedFull, this.secrets),
      voiceErrorDetails: voiceErrorDetails ? sanitizeTtsObject(voiceErrorDetails, this.secrets) : null,
      attempts: this.attempts
    };
    report.copyableLogText = formatDiagnosticsCopyText(report);
    return report;
  }
}
