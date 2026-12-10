// MaouEdu Reliable Multi-Provider TTS Orchestrator (Zero-Dep ESM)
// Enforces:
// 1) Exact Maou fallback chain: Gemini TTS -> ElevenLabs -> Piper Neural VITS (or Azure) -> gTTS (when available)
// 2) Exponential backoff + HTTP Retry-After + timeout + invalid-JSON protection
// 3) Concurrency semaphore + cross-provider SHA-256 audio cache + in-flight duplicate request deduplication
// 4) Complete sanitized diagnostics history across EVERY attempted provider (never truncates details, never leaks secrets)

import crypto from "node:crypto";
import {
  getGeminiEngineCacheSize,
  normalizeIndonesianSpeechText,
  resetTtsCooldownsForTest,
  synthesizeAzureNeuralVoice,
  synthesizeFreeFallbackGtts,
  synthesizeGeminiFreeVoice
} from "./gemini-tts-engine.js";
import {
  APPROVED_AUDIO_DSP_SHA256,
  APPROVED_PROFILE_SHA256,
  PRODUCTION_VOICE_LOCK,
  VOICE_CACHE_SCHEMA_VERSION,
  VOICE_DEFAULT_LANGUAGE,
  VOICE_DEFAULT_SAMPLE_RATE,
  buildProductionVoiceErrorPayload,
  getProductionVoiceStatus
} from "./production-voice-lock.js";
import {
  TtsDiagnosticsTracker,
  classifyTtsError,
  computeExponentialBackoffMs,
  generateTtsRequestId,
  maskSecretSlot,
  parseRetryAfterMs,
  sanitizeTtsLogText
} from "./tts-diagnostics.js";

const PREMADE_MALE_VOICES = Object.freeze([
  "nPczCjzI2devNBz1zQrb", // Brian — Deep, Resonant Narrator
  "pNInz6obpgDQGcFmaJgB", // Adam — Dominant, Firm Male
  "IKne3meq5aSn9XLyUdCD", // Charlie — Deep, Confident, Energetic
  "JBFqnCBsd6RMkjVDRZzb", // George — Warm Storyteller
  "onwK4e9ZLuTAKqWW03F9" // Daniel — Steady Broadcaster
]);

const elevenlabsBlockedVoicePairs = new Set();
const orchestratorAudioCache = new Map();
const inFlightRequests = new Map();
const MAX_ORCHESTRATOR_CACHE = 120;

export class TtsConcurrencyLimiter {
  constructor(maxConcurrent = 3) {
    this.maxConcurrent = Math.max(1, Number(maxConcurrent) || 3);
    this.active = 0;
    this.queue = [];
    this.peakActive = 0;
  }

  async run(fn) {
    if (this.active >= this.maxConcurrent) {
      await new Promise((resolve) => this.queue.push(resolve));
    }
    this.active += 1;
    if (this.active > this.peakActive) this.peakActive = this.active;
    try {
      return await fn();
    } finally {
      this.active -= 1;
      const next = this.queue.shift();
      if (next) next();
    }
  }
}

const sharedLimiter = new TtsConcurrencyLimiter(3);

export function resetTtsOrchestratorForTest() {
  resetTtsCooldownsForTest();
  elevenlabsBlockedVoicePairs.clear();
  orchestratorAudioCache.clear();
  inFlightRequests.clear();
  sharedLimiter.peakActive = 0;
}

export function getTtsOrchestratorStats() {
  return {
    cacheSize: orchestratorAudioCache.size,
    inFlightCount: inFlightRequests.size,
    activeConcurrent: sharedLimiter.active,
    peakConcurrent: sharedLimiter.peakActive,
    maxConcurrent: sharedLimiter.maxConcurrent
  };
}

function cleanApiKey(raw) {
  const val = String(raw || "").trim();
  if (!val || /^(your_|ganti_|replace_|create_your_)/i.test(val)) return "";
  return val;
}

function buildCacheKey({
  cleanText,
  voiceProvider,
  voicePreset,
  voiceId,
  geminiTtsModel,
  phase,
  customVoiceProfile,
  lockedProvider,
  forceGttsFallback,
  allowGttsFallback,
  strictLock = true
}) {
  const raw = JSON.stringify({
    sv: VOICE_CACHE_SCHEMA_VERSION,
    sl: Boolean(strictLock),
    tm: strictLock ? PRODUCTION_VOICE_LOCK.trainedModelName : "",
    ps: strictLock ? APPROVED_PROFILE_SHA256 : "",
    ds: strictLock ? APPROVED_AUDIO_DSP_SHA256 : "",
    lang: VOICE_DEFAULT_LANGUAGE,
    sr: VOICE_DEFAULT_SAMPLE_RATE,
    t: cleanText,
    vp: voiceProvider || "gemini_free",
    pr: voicePreset || "maou_overlord",
    vid: voiceId || "",
    gm: geminiTtsModel || (strictLock ? PRODUCTION_VOICE_LOCK.primaryInferenceModel : ""),
    ph: phase || "JADI",
    cp: customVoiceProfile || null,
    lp: lockedProvider || "",
    fg: Boolean(forceGttsFallback),
    ag: Boolean(allowGttsFallback)
  });
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function writeCache(key, payload) {
  if (!payload?.audioBase64 && !payload?.audioSegmentsBase64?.length) return;
  if (orchestratorAudioCache.size >= MAX_ORCHESTRATOR_CACHE) {
    const oldest = orchestratorAudioCache.keys().next().value;
    orchestratorAudioCache.delete(oldest);
  }
  orchestratorAudioCache.set(key, payload);
}

/**
 * Reliable ElevenLabs TTS caller with Retry-After, exponential backoff, timeout,
 * invalid-JSON/empty-audio classification, premade deep-male fallback on 402/404,
 * and complete per-attempt diagnostics!
 */
export async function synthesizeElevenLabsReliable({
  cleanText,
  voiceId = "nPczCjzI2devNBz1zQrb",
  elevenlabsApiKey = "",
  tracker = null,
  retryDelayMs = 600,
  timeoutMs = 22000,
  maxAttemptsPerModel = 3,
  isFallbackFromGemini = false
} = {}) {
  const effectiveVoiceId = cleanApiKey(voiceId) || "nPczCjzI2devNBz1zQrb";
  const browserElKey = cleanApiKey(elevenlabsApiKey);
  const envElKey = cleanApiKey(process.env.ELEVENLABS_API_KEY);
  const candidateKeys = Array.from(new Set([browserElKey, envElKey].filter(Boolean)));
  tracker?.addSecrets(candidateKeys);

  if (!candidateKeys.length) {
    const msg = "ELEVENLABS_API_KEY belum diatur di ⚙️ API & Voice atau Vercel Env Vars.";
    tracker?.recordAttempt({
      provider: "elevenlabs",
      model: "eleven_flash_v2_5",
      voice: effectiveVoiceId,
      status: "skipped",
      httpStatus: null,
      errorCode: "NOT_CONFIGURED",
      rawError: msg,
      rootCause: "API key ElevenLabs tidak tersedia pada request maupun server environment.",
      nextAction: "Lanjutkan fallback ke Piper Neural VITS / gTTS.",
      fallbackStatus: isFallbackFromGemini ? "provider_fallback" : "primary"
    });
    return { ok: false, skipped: true, status: 400, errorCode: "NOT_CONFIGURED", error: msg };
  }

  const baseRetryMs = Math.max(15, Math.min(4000, Number(retryDelayMs) || 600));
  const maxAttempts = Math.max(1, Math.min(3, Number(maxAttemptsPerModel) || 3));
  let lastStatus = 500;
  let lastErrorCode = "PROVIDER_ERROR";
  let lastMsg = "ElevenLabs gagal menghasilkan suara.";

  async function callElevenLabsVoice(apiKey, keyIdx, targetVoiceId, isPremadeFallback = false) {
    const keySlot = maskSecretSlot(apiKey, keyIdx);
    for (const modelCfg of [
      { model_id: "eleven_flash_v2_5", language_code: "id" },
      { model_id: "eleven_multilingual_v2" }
    ]) {
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const startedAt = Date.now();
        const fbStatus =
          attempt > 0
            ? "retry"
            : isPremadeFallback
              ? "model_fallback"
              : isFallbackFromGemini
                ? "provider_fallback"
                : "primary";

        try {
          const elResp = await fetch(
            `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(
              targetVoiceId
            )}?output_format=mp3_44100_128`,
            {
              method: "POST",
              headers: {
                "xi-api-key": apiKey,
                "Content-Type": "application/json",
                Accept: "audio/mpeg"
              },
              body: JSON.stringify({
                text: cleanText,
                ...modelCfg,
                voice_settings: {
                  stability: 0.72,
                  similarity_boost: 0.78,
                  style: 0.12,
                  use_speaker_boost: true
                }
              }),
              signal: AbortSignal.timeout(timeoutMs)
            }
          );

          const durMs = Date.now() - startedAt;

          if (elResp.ok) {
            const ct = String(elResp.headers?.get?.("content-type") || "").toLowerCase();
            if (ct.includes("json") || ct.includes("text/html")) {
              const badText = await elResp.text().catch(() => "");
              const errMsg = sanitizeTtsLogText(
                `ElevenLabs mengembalikan konten non-audio (${ct}): ${badText.slice(0, 600)}`,
                candidateKeys
              );
              lastStatus = 502;
              lastErrorCode = "INVALID_JSON";
              lastMsg = errMsg;
              tracker?.recordAttempt({
                provider: "elevenlabs",
                model: modelCfg.model_id,
                voice: targetVoiceId,
                keySlot,
                status: "failed",
                httpStatus: 502,
                errorCode: "INVALID_JSON",
                rawError: errMsg,
                durationMs: durMs,
                retryNumber: attempt,
                rootCause: "ElevenLabs mengembalikan respons teks/JSON bukan stream audio MP3.",
                nextAction: attempt < maxAttempts - 1 ? "Retry dengan exponential backoff" : "Mencoba model ElevenLabs lain / fallback provider",
                fallbackStatus: fbStatus
              });
              if (attempt < maxAttempts - 1) {
                const waitMs = computeExponentialBackoffMs({ attempt, baseMs: baseRetryMs, maxMs: 3000 });
                await new Promise((r) => setTimeout(r, waitMs));
                continue;
              }
              break;
            }

            const buf = Buffer.from(await elResp.arrayBuffer());
            if (buf.length > 500) {
              tracker?.recordAttempt({
                provider: "elevenlabs",
                model: modelCfg.model_id,
                voice: targetVoiceId,
                keySlot,
                status: "success",
                httpStatus: 200,
                durationMs: durMs,
                retryNumber: attempt,
                rootCause: "",
                nextAction: "Audio ElevenLabs MP3 siap diputar & diekspor.",
                fallbackStatus: fbStatus
              });
              return { ok: true, buf, model: modelCfg.model_id };
            }

            lastStatus = 502;
            lastErrorCode = "EMPTY_AUDIO";
            lastMsg = `Audio ElevenLabs kosong (${buf.length} byte).`;
            tracker?.recordAttempt({
              provider: "elevenlabs",
              model: modelCfg.model_id,
              voice: targetVoiceId,
              keySlot,
              status: "failed",
              httpStatus: 502,
              errorCode: "EMPTY_AUDIO",
              rawError: lastMsg,
              durationMs: durMs,
              retryNumber: attempt,
              rootCause: "ElevenLabs mengembalikan buffer MP3 kosong.",
              nextAction: attempt < maxAttempts - 1 ? "Retry dengan exponential backoff" : "Lanjutkan fallback provider berikutnya",
              fallbackStatus: fbStatus
            });
            if (attempt < maxAttempts - 1) {
              const waitMs = computeExponentialBackoffMs({ attempt, baseMs: baseRetryMs, maxMs: 3000 });
              await new Promise((r) => setTimeout(r, waitMs));
              continue;
            }
            break;
          }

          const errBody = await elResp.text().catch(() => "");
          let msg = "";
          if (errBody) {
            try {
              const parsedErr = JSON.parse(errBody);
              msg = parsedErr?.detail?.message || parsedErr?.detail || parsedErr?.message || errBody;
            } catch {
              msg = errBody;
            }
          }
          const retryInfo = parseRetryAfterMs(elResp.headers, errBody, { maxWaitMs: 6500 });
          const classified = classifyTtsError({
            provider: "elevenlabs",
            status: elResp.status,
            rawBody: errBody,
            parsedMessage: typeof msg === "string" ? msg : JSON.stringify(msg),
            secrets: candidateKeys
          });
          lastStatus = elResp.status;
          lastErrorCode = classified.errorCode;
          lastMsg = classified.sanitizedMessage;

          const shouldRetry = (elResp.status === 429 || elResp.status >= 500) && attempt < maxAttempts - 1 && !classified.isDailyQuota;
          const waitMs = shouldRetry
            ? computeExponentialBackoffMs({
                attempt,
                baseMs: baseRetryMs,
                maxMs: 5000,
                retryAfterMs: retryInfo.retryAfterMs
              })
            : 0;

          tracker?.recordAttempt({
            provider: "elevenlabs",
            model: modelCfg.model_id,
            voice: targetVoiceId,
            keySlot,
            status: "failed",
            httpStatus: elResp.status,
            errorCode: classified.errorCode,
            rawError: classified.sanitizedMessage,
            durationMs: durMs,
            retryNumber: attempt,
            retryAfterMs: retryInfo.rawRetryAfterMs || waitMs,
            rootCause: classified.rootCause,
            nextAction: shouldRetry
              ? `Menunggu ${waitMs} ms lalu retry #${attempt + 1}`
              : elResp.status === 402 || elResp.status === 404
                ? "Mencoba premade male voice ElevenLabs"
                : "Fallback otomatis ke Piper Neural VITS → gTTS",
            fallbackStatus: fbStatus
          });

          if (shouldRetry) {
            await new Promise((r) => setTimeout(r, waitMs));
            continue;
          }
          if (elResp.status === 401 || elResp.status === 402 || elResp.status === 403 || elResp.status === 404) {
            return { ok: false, status: elResp.status, errorCode: classified.errorCode, msg: classified.sanitizedMessage };
          }
          break;
        } catch (err) {
          const durMs = Date.now() - startedAt;
          const classified = classifyTtsError({ provider: "elevenlabs", err, secrets: candidateKeys });
          lastStatus = classified.httpStatus;
          lastErrorCode = classified.errorCode;
          lastMsg = classified.sanitizedMessage;
          const willRetry = attempt < maxAttempts - 1;
          const waitMs = willRetry ? computeExponentialBackoffMs({ attempt, baseMs: baseRetryMs, maxMs: 3000 }) : 0;

          tracker?.recordAttempt({
            provider: "elevenlabs",
            model: modelCfg.model_id,
            voice: targetVoiceId,
            keySlot,
            status: "failed",
            httpStatus: classified.httpStatus,
            errorCode: classified.errorCode,
            rawError: classified.sanitizedMessage,
            durationMs: durMs,
            retryNumber: attempt,
            retryAfterMs: waitMs,
            rootCause: classified.rootCause,
            nextAction: willRetry ? `Retry #${attempt + 1} setelah ${waitMs} ms` : "Fallback ke Piper Neural VITS → gTTS",
            fallbackStatus: fbStatus
          });
          if (willRetry) {
            await new Promise((r) => setTimeout(r, waitMs));
            continue;
          }
        }
      }
    }
    return { ok: false, status: lastStatus, errorCode: lastErrorCode, msg: lastMsg };
  }

  for (let keyIdx = 0; keyIdx < candidateKeys.length; keyIdx++) {
    const activeKey = candidateKeys[keyIdx];
    const voicePairKey = `${activeKey}:${effectiveVoiceId}`;
    const primary = elevenlabsBlockedVoicePairs.has(voicePairKey)
      ? { ok: false, status: 402, errorCode: "PLAN_RESTRICTED", msg: "Free users cannot use library voices via the API" }
      : await callElevenLabsVoice(activeKey, keyIdx, effectiveVoiceId, false);

    if (primary.ok) {
      return {
        ok: true,
        audioBase64: primary.buf.toString("base64"),
        mimeType: "audio/mpeg",
        provider: "elevenlabs",
        model: primary.model,
        voiceId: effectiveVoiceId,
        voiceName: `ElevenLabs (${effectiveVoiceId})`,
        elevenlabsError: null
      };
    }

    lastStatus = primary.status;
    lastErrorCode = primary.errorCode || lastErrorCode;
    lastMsg = primary.msg;
    if (primary.status === 402) elevenlabsBlockedVoicePairs.add(voicePairKey);

    if (primary.status === 402 || primary.status === 404) {
      for (const fallbackVoiceId of PREMADE_MALE_VOICES) {
        if (fallbackVoiceId === effectiveVoiceId) continue;
        const premade = await callElevenLabsVoice(activeKey, keyIdx, fallbackVoiceId, true);
        if (premade.ok) {
          return {
            ok: true,
            audioBase64: premade.buf.toString("base64"),
            mimeType: "audio/mpeg",
            provider: "elevenlabs",
            model: premade.model,
            voiceId: fallbackVoiceId,
            voiceName: `ElevenLabs Deep Male (${fallbackVoiceId})`,
            requestedVoiceId: effectiveVoiceId,
            elevenlabsError: null,
            voiceFallbackNote: `Library Voice dibatasi paket Free — tetap menggunakan suara cowok ElevenLabs (${fallbackVoiceId}).`
          };
        }
        lastStatus = premade.status;
        lastErrorCode = premade.errorCode || lastErrorCode;
        lastMsg = premade.msg;
        if (premade.status === 401 || premade.status === 403) break;
      }
    }
  }

  return { ok: false, status: lastStatus, errorCode: lastErrorCode, error: lastMsg };
}

/**
 * Unified, concurrency-limited, cached, deduplicated 4-tier MaouEdu TTS Orchestrator.
 * Preserves 100% compatibility with legacy `synthesizeSpeechStateless()` callers while upgrading:
 * - Provider Chain: 1. Gemini TTS -> 2. ElevenLabs -> 3. Piper Neural VITS (or Azure) -> 4. gTTS (when available)
 * - Complete sanitized `diagnostics` object returned on EVERY response (success, fallback, cache hit, or failure)
 */
export async function orchestrateReliableTts({
  text,
  voiceId = "nPczCjzI2devNBz1zQrb",
  elevenlabsApiKey = "",
  voiceProvider = "gemini_free",
  voicePreset = "maou_overlord",
  phase = "JADI",
  geminiApiKey = "",
  geminiTtsModel = "",
  customVoiceProfile = null,
  preferClientNeuralBackup = false,
  forceGttsFallback = false,
  allowGttsFallback = false,
  fallbackStage = "",
  clientAttempts = [],
  requestId = "",
  lockedProvider = "",
  disableModelRotation = true,
  allowAutoProviderFallback = false,
  strictProductionVoiceLock = true,
  retryDelayMs = 600,
  timeoutMs = 40000,
  maxAttemptsPerCandidate = 3,
  bypassCache = false
} = {}) {
  const cleanText = normalizeIndonesianSpeechText(text);
  if (!cleanText) throw new Error("Teks voiceover kosong.");

  const strictLock = strictProductionVoiceLock !== false;
  const reqId = requestId || generateTtsRequestId();
  const effectiveVoicePreset = strictLock ? PRODUCTION_VOICE_LOCK.voiceProfileId : (voicePreset || "maou_overlord");
  const normalizedProvider = strictLock
    ? "gemini_free"
    : voiceProvider === "elevenlabs" || voiceProvider === "auto" || voiceProvider === "piper_neural" || voiceProvider === "gtts_baritone"
      ? voiceProvider
      : "gemini_free";
  const normLocked = strictLock ? "gemini_free" : String(lockedProvider || "").trim().toLowerCase();
  const isGttsAfterPiper = !strictLock && fallbackStage === "gtts_after_piper_failed";
  const gttsAllowed = !strictLock && Boolean(allowGttsFallback || forceGttsFallback || normLocked === "gtts_baritone" || normalizedProvider === "gtts_baritone" || isGttsAfterPiper);

  const cacheKey = buildCacheKey({
    cleanText,
    voiceProvider: normalizedProvider,
    voicePreset: effectiveVoicePreset,
    voiceId: strictLock ? PRODUCTION_VOICE_LOCK.voiceProfileId : voiceId,
    geminiTtsModel,
    phase,
    customVoiceProfile: strictLock ? null : customVoiceProfile,
    lockedProvider: normLocked,
    forceGttsFallback: !strictLock && (forceGttsFallback || isGttsAfterPiper),
    allowGttsFallback: gttsAllowed,
    strictLock
  });

  // 1) Cross-provider Audio Cache Hit (text + provider + voice + config)
  if (!bypassCache && !isGttsAfterPiper && orchestratorAudioCache.has(cacheKey)) {
    const cachedObj = orchestratorAudioCache.get(cacheKey);
    const cacheTracker = new TtsDiagnosticsTracker({
      requestId: reqId,
      requestedProvider: normalizedProvider,
      voicePreset,
      voiceId,
      phase,
      textPreview: cleanText,
      secrets: [geminiApiKey, elevenlabsApiKey]
    });
    cacheTracker.recordAttempt({
      provider: cachedObj.provider,
      model: cachedObj.model || "",
      voice: cachedObj.voiceName || cachedObj.voiceId || voicePreset,
      status: "cached",
      httpStatus: 200,
      durationMs: 0,
      nextAction: "Audio dikembalikan instan dari cache TTS (tanpa request ulang).",
      fallbackStatus: "cache_hit"
    });
    const diagnostics = cacheTracker.finalize({
      overallStatus: "cached",
      activeProvider: cachedObj.provider,
      activeModel: cachedObj.model || "",
      activeVoice: cachedObj.voiceName || cachedObj.voiceId || voicePreset,
      fallbackUsed: Boolean(cachedObj.fallbackUsed),
      fallbackReason: cachedObj.fallbackNotice || "",
      cacheHit: true,
      deduped: false
    });
    return {
      ...cachedObj,
      cached: true,
      requestId: reqId,
      diagnostics
    };
  }

  // 2) Duplicate In-Flight Request Deduplication
  if (!bypassCache && !isGttsAfterPiper && inFlightRequests.has(cacheKey)) {
    const sharedResult = await inFlightRequests.get(cacheKey);
    const clonedDiag = sharedResult?.diagnostics
      ? {
          ...sharedResult.diagnostics,
          requestId: reqId,
          deduped: true,
          shortSummary: `${sharedResult.diagnostics.shortSummary} (Deduped)`
        }
      : null;
    return {
      ...sharedResult,
      requestId: reqId,
      deduped: true,
      diagnostics: clonedDiag
    };
  }

  const runTask = sharedLimiter.run(async () => {
    const tracker = new TtsDiagnosticsTracker({
      requestId: reqId,
      requestedProvider: normalizedProvider,
      voicePreset,
      voiceId,
      phase,
      textPreview: cleanText,
      secrets: [geminiApiKey, elevenlabsApiKey],
      seedAttempts: Array.isArray(clientAttempts) ? clientAttempts : []
    });

    // Special stage: browser Piper Neural failed after Gemini & ElevenLabs already failed -> execute Tier 4 gTTS!
    // STRICT PRODUCTION LOCK: NEVER enter gTTS shortcut when strictLock is enabled!
    if (!strictLock && (isGttsAfterPiper || forceGttsFallback || normLocked === "gtts_baritone" || normalizedProvider === "gtts_baritone")) {
      const gttsRes = await synthesizeFreeFallbackGtts(
        cleanText,
        isGttsAfterPiper
          ? "Gemini TTS, ElevenLabs, dan Piper Neural VITS gagal — fallback darurat ke gTTS Baritone"
          : "Mode Darurat/Offline Baritone (gTTS)",
        { tracker, timeoutMs: Math.min(timeoutMs, 10000) }
      );
      if (gttsRes.ok) {
        const fallbackUsed = isGttsAfterPiper || (normalizedProvider !== "gtts_baritone" && normLocked !== "gtts_baritone");
        const diagnostics = tracker.finalize({
          overallStatus: "success",
          activeProvider: "gtts_baritone",
          activeModel: gttsRes.model,
          activeVoice: gttsRes.voiceName,
          fallbackUsed,
          fallbackReason: gttsRes.fallbackNotice || ""
        });
        const payload = {
          ok: true,
          requestId: reqId,
          audioBase64: gttsRes.audioBase64,
          audioSegmentsBase64: gttsRes.audioSegmentsBase64,
          mimeType: gttsRes.mimeType,
          provider: "gtts_baritone",
          voicePreset: "gtts_baritone",
          voiceId: "gtts_baritone",
          voiceName: gttsRes.voiceName,
          model: gttsRes.model,
          estimatedMatchPct: gttsRes.estimatedMatchPct,
          applyClientBaritoneDsp: true,
          text: cleanText,
          phase,
          fallbackUsed,
          fallbackNotice: gttsRes.fallbackNotice,
          cached: false,
          elevenlabsError: null,
          diagnostics
        };
        writeCache(cacheKey, payload);
        return payload;
      }

      const diagnostics = tracker.finalize({
        overallStatus: "failed",
        fallbackUsed: false,
        fallbackReason: gttsRes.error || "gTTS gagal"
      });
      return {
        ok: false,
        requestId: reqId,
        audioBase64: null,
        mimeType: null,
        provider: "tts-all-failed",
        status: gttsRes.status || 502,
        retryable: false,
        voicePreset,
        voiceId,
        error: diagnostics.fullSummary,
        shortSummary: diagnostics.shortSummary,
        elevenlabsError: diagnostics.fullSummary,
        diagnostics
      };
    }

    // Locked Piper shortcut (blocked under strictLock)
    if (!strictLock && (normLocked === "piper_neural" || normLocked === "piper_neural_backup" || normalizedProvider === "piper_neural")) {
      tracker.recordAttempt({
        provider: "piper_neural",
        model: "id_ID-news_tts-medium",
        voice: "Neural ID (Piper VITS)",
        status: "delegated",
        httpStatus: 200,
        nextAction: "Sintesis suara Neural ID menggunakan Piper VITS di browser.",
        fallbackStatus: "primary"
      });
      const diagnostics = tracker.finalize({
        overallStatus: "delegated",
        activeProvider: "piper_neural",
        activeModel: "id_ID-news_tts-medium",
        activeVoice: "Neural ID (Piper VITS)",
        fallbackUsed: false
      });
      return {
        ok: true,
        requestId: reqId,
        audioBase64: null,
        audioSegmentsBase64: null,
        mimeType: "audio/wav",
        provider: "piper_neural_backup",
        voicePreset,
        voiceId: "id_ID-news_tts-medium",
        voiceName: "Neural ID (Piper VITS • Terkunci 1 Video)",
        model: "id_ID-news_tts-medium",
        estimatedMatchPct: 84,
        text: cleanText,
        phase,
        applyClientBaritoneDsp: false,
        fallbackNotice: "Video voice locked to piper_neural for uniform narrator",
        cached: false,
        elevenlabsError: null,
        diagnostics
      };
    }

    // Locked Azure shortcut (blocked under strictLock)
    if (!strictLock && normLocked === "azure_neural") {
      const azure = await synthesizeAzureNeuralVoice({ text: cleanText, presetId: voicePreset, phase, tracker });
      if (azure.ok) {
        const diagnostics = tracker.finalize({
          overallStatus: "success",
          activeProvider: "azure_neural",
          activeModel: azure.model,
          activeVoice: azure.voiceName,
          fallbackUsed: false
        });
        const payload = {
          ok: true,
          requestId: reqId,
          ...azure,
          voicePreset: azure.presetId,
          voiceId: azure.presetId,
          text: cleanText,
          phase,
          cached: false,
          elevenlabsError: null,
          diagnostics
        };
        writeCache(cacheKey, payload);
        return payload;
      }
    }

    // Exclusive Production Voice Lock: ONLY run the approved Custom Trained 91% Voice (maou_overlord / Algenib + Broadcast DSP)!
    // NEVER silently substitute ElevenLabs API, Piper VITS, Azure Neural, or gTTS Baritone!
    const providerOrder = strictLock
      ? ["gemini_free"]
      : normalizedProvider === "elevenlabs"
        ? allowAutoProviderFallback
          ? ["elevenlabs", "gemini_free", "piper_neural", "gtts_baritone"]
          : ["elevenlabs"]
        : ["gemini_free", "elevenlabs", "piper_neural", "gtts_baritone"];

    let lastFailStatus = 500;
    let lastRetryable = false;
    let lastRetryAfterMs = 2000;
    let primaryFailureReason = "";
    let lastVoiceErrorDetails = null;

    for (let stepIdx = 0; stepIdx < providerOrder.length; stepIdx++) {
      const tier = providerOrder[stepIdx];
      const isFallbackTier = stepIdx > 0;

      // ---------- TIER: APPROVED CUSTOM TRAINED 91% VOICE (ALGENIB + BROADCAST DSP) ----------
      if (tier === "gemini_free") {
        const gemRes = await synthesizeGeminiFreeVoice({
          text: cleanText,
          phase,
          presetId: effectiveVoicePreset,
          customProfile: strictLock ? null : (customVoiceProfile || null),
          geminiApiKey,
          preferredModel: geminiTtsModel || "",
          allowFallback: false,
          skipBackupResolution: true,
          allowGttsFallback: false,
          preferClientNeuralBackup: false,
          forceGttsFallback: false,
          lockedProvider: strictLock ? "gemini_free" : "",
          disableModelRotation: disableModelRotation !== false,
          strictProductionVoiceLock: strictLock,
          bypassCache,
          retryDelayMs,
          timeoutMs,
          maxAttemptsPerCandidate,
          tracker
        });

        if (gemRes.ok && gemRes.audioBase64) {
          const prodStatus = getProductionVoiceStatus({
            hasGeminiKey: Boolean(geminiApiKey || process.env.GEMINI_API_KEY),
            memoryCacheCount: orchestratorAudioCache.size + getGeminiEngineCacheSize()
          });
          const diagnostics = tracker.finalize({
            overallStatus: gemRes.cached ? "cached" : "success",
            activeProvider: "gemini_free",
            activeModel: gemRes.model,
            activeVoice: `${gemRes.voiceName} (${gemRes.presetId})`,
            fallbackUsed: isFallbackTier,
            fallbackReason: isFallbackTier ? primaryFailureReason : "",
            cacheHit: Boolean(gemRes.cached)
          });
          const payload = {
            ok: true,
            requestId: reqId,
            audioBase64: gemRes.audioBase64,
            audioSegmentsBase64: null,
            mimeType: gemRes.mimeType || "audio/wav",
            provider: "gemini_free",
            voicePreset: gemRes.presetId,
            voiceId: gemRes.presetId,
            voiceName: gemRes.voiceName,
            model: gemRes.model,
            trainedModelName: PRODUCTION_VOICE_LOCK.trainedModelName,
            voiceProfile: gemRes.presetId,
            inferenceRuntime: PRODUCTION_VOICE_LOCK.inferenceRuntime,
            productionVoiceDisplayName: PRODUCTION_VOICE_LOCK.displayName,
            strictProductionVoiceLock: strictLock,
            estimatedMatchPct: gemRes.estimatedMatchPct,
            profileSha256: gemRes.profileSha256 || APPROVED_PROFILE_SHA256,
            dspSha256: gemRes.dspSha256 || APPROVED_AUDIO_DSP_SHA256,
            language: gemRes.language || VOICE_DEFAULT_LANGUAGE,
            sampleRate: gemRes.sampleRate || VOICE_DEFAULT_SAMPLE_RATE,
            cacheSchemaVersion: gemRes.cacheSchemaVersion || VOICE_CACHE_SCHEMA_VERSION,
            acoustics: gemRes.acoustics || null,
            audioQuality: gemRes.audioQuality || null,
            applyClientBaritoneDsp: false,
            text: cleanText,
            phase,
            fallbackUsed: isFallbackTier,
            fallbackNotice: isFallbackTier ? `Fallback aktif ke Custom Trained 91% Voice (${primaryFailureReason})` : null,
            cached: Boolean(gemRes.cached),
            cacheSource: gemRes.cacheSource || (gemRes.cached ? "memory" : "live_synthesis"),
            productionVoiceStatus: prodStatus,
            elevenlabsError: null,
            diagnostics
          };
          writeCache(cacheKey, payload);
          return payload;
        }

        lastFailStatus = gemRes.status || lastFailStatus;
        lastRetryable = Boolean(gemRes.retryable) || lastRetryable;
        if (gemRes.retryAfterMs) lastRetryAfterMs = gemRes.retryAfterMs;
        if (gemRes.voiceErrorDetails) lastVoiceErrorDetails = gemRes.voiceErrorDetails;
        if (!primaryFailureReason) primaryFailureReason = gemRes.error || "Custom Trained 91% Voice gagal menghasilkan audio";
        continue;
      }

      // ---------- TIER: ELEVENLABS ----------
      if (tier === "elevenlabs") {
        const elRes = await synthesizeElevenLabsReliable({
          cleanText,
          voiceId,
          elevenlabsApiKey,
          tracker,
          retryDelayMs,
          timeoutMs: Math.min(timeoutMs, 22000),
          maxAttemptsPerModel: maxAttemptsPerCandidate,
          isFallbackFromGemini: isFallbackTier
        });

        if (elRes.ok && elRes.audioBase64) {
          const diagnostics = tracker.finalize({
            overallStatus: "success",
            activeProvider: "elevenlabs",
            activeModel: elRes.model || "eleven_flash_v2_5",
            activeVoice: elRes.voiceId,
            fallbackUsed: isFallbackTier,
            fallbackReason: isFallbackTier ? primaryFailureReason : ""
          });
          const payload = {
            ok: true,
            requestId: reqId,
            audioBase64: elRes.audioBase64,
            audioSegmentsBase64: null,
            mimeType: elRes.mimeType || "audio/mpeg",
            provider: "elevenlabs",
            voicePreset,
            voiceId: elRes.voiceId,
            voiceName: elRes.voiceName,
            model: elRes.model || "eleven_flash_v2_5",
            requestedVoiceId: elRes.requestedVoiceId || voiceId,
            voiceFallbackNote: elRes.voiceFallbackNote || null,
            text: cleanText,
            phase,
            fallbackUsed: isFallbackTier,
            fallbackNotice: isFallbackTier
              ? `Gemini TTS gagal (${sanitizeTtsLogText(primaryFailureReason, [geminiApiKey, elevenlabsApiKey]).slice(0, 120)}) → fallback otomatis ke ElevenLabs (${elRes.voiceId})`
              : null,
            cached: false,
            elevenlabsError: null,
            diagnostics
          };
          writeCache(cacheKey, payload);
          return payload;
        }

        if (!elRes.skipped) {
          lastFailStatus = elRes.status || lastFailStatus;
          if (elRes.status === 429 || elRes.status >= 500) lastRetryable = true;
          if (!primaryFailureReason) primaryFailureReason = elRes.error || "ElevenLabs gagal";
        }
        continue;
      }

      // ---------- TIER: PIPER NEURAL VITS (with Azure Neural server check first if configured) ----------
      if (tier === "piper_neural") {
        const azure = await synthesizeAzureNeuralVoice({
          text: cleanText,
          presetId: voicePreset,
          phase,
          tracker,
          timeoutMs: Math.min(timeoutMs, 15000)
        });
        if (azure.ok && azure.audioBase64) {
          const diagnostics = tracker.finalize({
            overallStatus: "success",
            activeProvider: "azure_neural",
            activeModel: azure.model,
            activeVoice: azure.voiceName,
            fallbackUsed: true,
            fallbackReason: primaryFailureReason
          });
          const payload = {
            ok: true,
            requestId: reqId,
            ...azure,
            voicePreset: azure.presetId,
            voiceId: azure.presetId,
            text: cleanText,
            phase,
            fallbackUsed: true,
            fallbackNotice: primaryFailureReason,
            cached: false,
            elevenlabsError: null,
            diagnostics
          };
          writeCache(cacheKey, payload);
          return payload;
        }

        if (preferClientNeuralBackup) {
          tracker.recordAttempt({
            provider: "piper_neural",
            model: "id_ID-news_tts-medium",
            voice: "Neural ID (Piper VITS)",
            status: "delegated",
            httpStatus: 200,
            rootCause: "",
            nextAction: "Mendelegasikan sintesis ke Piper Neural VITS (ONNX WASM browser) sebagai cadangan bebas kuota.",
            fallbackStatus: "provider_fallback"
          });
          const diagnostics = tracker.finalize({
            overallStatus: "delegated",
            activeProvider: "piper_neural",
            activeModel: "id_ID-news_tts-medium",
            activeVoice: "Neural ID (Piper VITS)",
            fallbackUsed: true,
            fallbackReason: primaryFailureReason
          });
          return {
            ok: true,
            requestId: reqId,
            audioBase64: null,
            audioSegmentsBase64: null,
            mimeType: "audio/wav",
            provider: "piper_neural_backup",
            voicePreset: voicePreset || "maou_overlord",
            voiceId: "id_ID-news_tts-medium",
            voiceName: "Neural ID (Piper VITS • Bebas Kuota)",
            model: "id_ID-news_tts-medium",
            estimatedMatchPct: 84,
            text: cleanText,
            phase,
            applyClientBaritoneDsp: false,
            fallbackUsed: true,
            fallbackNotice: primaryFailureReason,
            cached: false,
            elevenlabsError: null,
            diagnostics
          };
        }

        tracker.recordAttempt({
          provider: "piper_neural",
          model: "id_ID-news_tts-medium",
          voice: "Neural ID (Piper VITS)",
          status: "skipped",
          httpStatus: null,
          errorCode: "CLIENT_ONLY_PROVIDER",
          rawError: "Piper Neural VITS berjalan di browser WASM (preferClientNeuralBackup=false pada percobaan retry awal).",
          rootCause: "Percobaan ini masih memprioritaskan retry suara 91% sebelum berpindah ke Piper Neural browser.",
          nextAction: gttsAllowed ? "Mencoba gTTS Baritone" : "Browser akan otomatis mengaktifkan Piper Neural VITS pada percobaan fallback berikutnya.",
          fallbackStatus: "provider_fallback"
        });
        continue;
      }

      // ---------- TIER: gTTS BARITONE (if available & enabled) ----------
      if (tier === "gtts_baritone") {
        if (!gttsAllowed) {
          tracker.recordAttempt({
            provider: "gtts_baritone",
            model: "translate_tts+client_wsola_dsp",
            voice: "Maou Baritone (gTTS)",
            status: "skipped",
            httpStatus: null,
            errorCode: "OPT_IN_REQUIRED",
            rawError: "gTTS Baritone tidak diaktifkan otomatis sebelum Piper Neural VITS dicoba (atau tanpa allowGttsFallback=true).",
            rootCause: "Menjaga kualitas suara natural Maou (~91% Gemini / ElevenLabs / Piper Neural) sebelum fallback darurat gTTS.",
            nextAction: "Akan dicoba otomatis oleh studio sebagai opsi terakhir jika Piper Neural juga gagal, atau aktifkan mode gTTS manual.",
            fallbackStatus: "provider_fallback"
          });
          continue;
        }

        const gttsRes = await synthesizeFreeFallbackGtts(cleanText, primaryFailureReason || "Fallback gTTS", {
          tracker,
          timeoutMs: Math.min(timeoutMs, 10000)
        });
        if (gttsRes.ok) {
          const diagnostics = tracker.finalize({
            overallStatus: "success",
            activeProvider: "gtts_baritone",
            activeModel: gttsRes.model,
            activeVoice: gttsRes.voiceName,
            fallbackUsed: true,
            fallbackReason: primaryFailureReason
          });
          const payload = {
            ok: true,
            requestId: reqId,
            audioBase64: gttsRes.audioBase64,
            audioSegmentsBase64: gttsRes.audioSegmentsBase64,
            mimeType: gttsRes.mimeType,
            provider: "gtts_baritone",
            voicePreset: "gtts_baritone",
            voiceId: "gtts_baritone",
            voiceName: gttsRes.voiceName,
            model: gttsRes.model,
            estimatedMatchPct: gttsRes.estimatedMatchPct,
            applyClientBaritoneDsp: true,
            text: cleanText,
            phase,
            fallbackUsed: true,
            fallbackNotice: primaryFailureReason,
            cached: false,
            elevenlabsError: null,
            diagnostics
          };
          writeCache(cacheKey, payload);
          return payload;
        }
        lastFailStatus = gttsRes.status || lastFailStatus;
      }
    }

    // ALL providers in this pass failed — NEVER return silent/empty audio & NEVER silently switch voice!
    const voiceErrorDetails =
      lastVoiceErrorDetails ||
      buildProductionVoiceErrorPayload({
        errorCategory: lastRetryable ? "RATE_LIMITED" : "INFERENCE_FAILED",
        retryAttempts: tracker.totalRetries,
        audioGenerationStatus: "FAILED_RENDER_STOPPED",
        detailMessage: primaryFailureReason || "Custom Trained 91% Voice gagal menghasilkan audio."
      });
    const prodStatus = getProductionVoiceStatus({
      hasGeminiKey: Boolean(geminiApiKey || process.env.GEMINI_API_KEY),
      memoryCacheCount: orchestratorAudioCache.size + getGeminiEngineCacheSize()
    });

    const diagnostics = tracker.finalize({
      overallStatus: "failed",
      fallbackUsed: false,
      fallbackReason: primaryFailureReason,
      voiceErrorDetails
    });

    return {
      ok: false,
      requestId: reqId,
      audioBase64: null,
      mimeType: null,
      provider: strictLock
        ? "custom-trained-voice-failed"
        : lastRetryable
          ? "gemini-tts-rate-limit"
          : "tts-all-failed",
      retryable: lastRetryable,
      retryAfterMs: lastRetryAfterMs,
      status: lastFailStatus,
      errorCode: voiceErrorDetails.errorCategory || "INFERENCE_FAILED",
      voicePreset: effectiveVoicePreset,
      voiceId: normalizedProvider === "elevenlabs" ? voiceId : effectiveVoicePreset,
      trainedModelName: PRODUCTION_VOICE_LOCK.trainedModelName,
      voiceProfile: effectiveVoicePreset,
      inferenceRuntime: PRODUCTION_VOICE_LOCK.inferenceRuntime,
      strictProductionVoiceLock: strictLock,
      silentFallbackBlocked: strictLock,
      audioGenerationStatus: voiceErrorDetails.audioGenerationStatus,
      voiceErrorDetails,
      productionVoiceStatus: prodStatus,
      error: diagnostics.fullSummary,
      shortSummary: diagnostics.shortSummary,
      elevenlabsError: diagnostics.fullSummary,
      diagnostics
    };
  });

  if (!bypassCache && !isGttsAfterPiper) {
    inFlightRequests.set(cacheKey, runTask);
  }
  try {
    return await runTask;
  } finally {
    if (inFlightRequests.get(cacheKey) === runTask) {
      inFlightRequests.delete(cacheKey);
    }
  }
}

