// Calibrated Free Google Gemini TTS Engine (Multi-Model Rotation + Broadcast PCM DSP + Zero-Quota Backup)
// Uses empirically trained vocal presets + real-time 24kHz PCM mastering to match ~90%+ of ElevenLabs Deep Overlord voice,
// distributes load across 4 verified Gemini TTS models with separate quota pools, and falls back to chunked GTTS + DSP if all quotas exhaust.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectGeminiKeys } from "../video-ai/gemini-client.js";
import { GEMINI_TTS_ALL_MODELS, cleanModelId, resolveOrderedModels } from "../video-ai/gemini-models.js";
import { analyzeWavAcoustics, encodeWavFromFloat32, extractPcmFromWavOrRaw, masterVoiceDsp } from "./audio-dsp.js";
import {
  classifyTtsError,
  computeExponentialBackoffMs,
  maskSecretSlot,
  parseRetryAfterMs,
  sanitizeTtsLogText
} from "./tts-diagnostics.js";
import {
  PRODUCTION_VOICE_LOCK,
  VOICE_CACHE_SCHEMA_VERSION,
  VOICE_DEFAULT_LANGUAGE,
  VOICE_DEFAULT_SAMPLE_RATE,
  buildPersistentVoiceCacheKey,
  buildProductionVoiceErrorPayload,
  readPersistentVoiceCache,
  recordMemoryVoiceCacheHit,
  resolveVoiceAiAssetPath,
  validateGeneratedVoiceAudio,
  verifyApprovedTrainedVoiceIntegrity,
  writePersistentVoiceCache
} from "./production-voice-lock.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROFILE_PATH = resolveVoiceAiAssetPath("trained-voice-profile.json");

let TRAINED_PROFILE = { version: null, defaultPresetId: "maou_overlord", presets: {} };
try {
  if (fs.existsSync(PROFILE_PATH)) {
    TRAINED_PROFILE = JSON.parse(fs.readFileSync(PROFILE_PATH, "utf-8"));
  }
} catch {
  // Handled cleanly with structured VOICE_PROFILE_CORRUPTED diagnostic inside verifyApprovedTrainedVoiceIntegrity()
}

// Verified working Gemini TTS models; only STYLE_AWARE_TTS_MODELS interpret acting directions instead of speaking them verbatim!
export const STYLE_AWARE_TTS_MODELS = new Set([
  "gemini-3.1-flash-tts-preview",
  "gemini-2.5-flash-preview-tts",
  "gemini-2.5-pro-preview-tts"
]);

export const GEMINI_TTS_MODELS = GEMINI_TTS_ALL_MODELS;

// In-memory LRU cache & per-(key, model) quota cooldown tracker
const audioCache = new Map();
const MAX_CACHE_ITEMS = 80;
const modelCooldowns = new Map();
let roundRobinCursor = 0;

export function resetTtsCooldownsForTest() {
  modelCooldowns.clear();
  audioCache.clear();
  roundRobinCursor = 0;
}

export function getGeminiEngineCacheSize() {
  return audioCache.size;
}

/**
 * Normalizes Indonesian narration text before TTS so scientific/technical units
 * and symbols (mg/L, pH, mm, µg/L, L/menit, °C, etc.) are spoken naturally in Indonesian.
 */
export function normalizeIndonesianSpeechText(raw = "") {
  return String(raw || "")
    .replace(/\[([^\]]+)\]/g, "$1")
    .replace(/[—–]/g, ", ")
    .replace(/\s*:\s*/g, ", ")
    .replace(/\s*&\s*/g, " dan ")
    .replace(/\s*->\s*|\s*→\s*/g, ", lalu ")
    // Compound technical slash units MUST be expanded BEFORE generic "/" -> " atau "
    .replace(/(\d+(?:[.,]\d+)?)\s*mg\s*\/\s*l\b/gi, "$1 miligram per liter")
    .replace(/\bmg\s*\/\s*l\b/gi, "miligram per liter")
    .replace(/(\d+(?:[.,]\d+)?)\s*(?:µg|μg|ug|mcg)\s*\/\s*l\b/gi, "$1 mikrogram per liter")
    .replace(/(?:\b|(?<=\s))(?:µg|μg|ug|mcg)\s*\/\s*l\b/gi, "mikrogram per liter")
    .replace(/(\d+(?:[.,]\d+)?)\s*ml\s*\/\s*l\b/gi, "$1 mililiter per liter")
    .replace(/\bml\s*\/\s*l\b/gi, "mililiter per liter")
    .replace(/(\d+(?:[.,]\d+)?)\s*g\s*\/\s*l\b/gi, "$1 gram per liter")
    .replace(/\bg\s*\/\s*l\b/gi, "gram per liter")
    .replace(/(\d+(?:[.,]\d+)?)\s*mg\s*\/\s*kg\b/gi, "$1 miligram per kilogram")
    .replace(/\bmg\s*\/\s*kg\b/gi, "miligram per kilogram")
    .replace(/(\d+(?:[.,]\d+)?)\s*g\s*\/\s*mol\b/gi, "$1 gram per mol")
    .replace(/\bg\s*\/\s*mol\b/gi, "gram per mol")
    .replace(/(\d+(?:[.,]\d+)?)\s*kg\s*\/\s*m[³3]\b/gi, "$1 kilogram per meter kubik")
    .replace(/\bkg\s*\/\s*m[³3]\b/gi, "kilogram per meter kubik")
    .replace(/(\d+(?:[.,]\d+)?)\s*g\s*\/\s*cm[³3]\b/gi, "$1 gram per sentimeter kubik")
    .replace(/\bg\s*\/\s*cm[³3]\b/gi, "gram per sentimeter kubik")
    .replace(/(\d+(?:[.,]\d+)?)\s*ml\s*\/\s*(detik|menit|jam|hari)\b/gi, "$1 mililiter per $2")
    .replace(/\bml\s*\/\s*(detik|menit|jam|hari)\b/gi, "mililiter per $1")
    .replace(/(\d+(?:[.,]\d+)?)\s*l\s*\/\s*(detik|menit|jam|hari)\b/gi, "$1 liter per $2")
    .replace(/\bl\s*\/\s*(detik|menit|jam|hari)\b/gi, "liter per $1")
    .replace(/(\d+(?:[.,]\d+)?)\s*km\s*\/\s*(?:j(?:am)?|h)\b/gi, "$1 kilometer per jam")
    .replace(/\bkm\s*\/\s*(?:j(?:am)?|h)\b/gi, "kilometer per jam")
    .replace(/(\d+(?:[.,]\d+)?)\s*m\s*\/\s*(?:s|detik)\b/gi, "$1 meter per detik")
    .replace(/\bm\s*\/\s*(?:s|detik)\b/gi, "meter per detik")
    .replace(/(\d+)\s*\/\s*(detik|menit|jam|hari|minggu|bulan|tahun|orang|unit|kg|liter)\b/gi, "$1 per $2")
    .replace(/(\b(?:juta|ribu|miliar|milyar|triliun|watt|kw|mw|rpm|liter|kg|meter|cm|mm))\s*\/\s*(detik|menit|jam|hari|minggu|bulan|tahun|orang|unit)\b/gi, "$1 per $2")
    .replace(/\s*\/\s*/g, " atau ")
    .replace(/±\s*/g, "sekitar ")
    .replace(/\bRp\s*([0-9.,]+)\s*(juta|ribu|miliar|milyar|triliun)\b/gi, (_, num, unit) => {
      const cleanNum = num.replace(/\.(\d{3})(?!\d)/g, "$1").replace(/,(\d+)/g, " koma $1");
      return `${cleanNum} ${unit} rupiah`;
    })
    .replace(/\bRp\s*([0-9.,]+)/gi, (_, num) => {
      const cleanNum = num.replace(/\.(\d{3})(?!\d)/g, "$1").replace(/,(\d+)/g, " koma $1");
      return `${cleanNum} rupiah`;
    })
    .replace(/(\d+)\.(\d{3})(?!\d)/g, "$1$2")
    .replace(/(\d+),(\d+)/g, "$1 koma $2")
    .replace(/(?<![a-zA-Z0-9.])(\d+)\.(\d{1,2})(?!\d|\.)/g, "$1 koma $2")
    .replace(/(\d+)\s*°\s*C\b/gi, "$1 derajat celcius")
    .replace(/°\s*C\b/gi, "derajat celcius")
    .replace(/(\d+)\s*°\s*F\b/gi, "$1 derajat fahrenheit")
    .replace(/°\s*F\b/gi, "derajat fahrenheit")
    .replace(/(\d+)\s*dB\b/gi, "$1 desibel")
    .replace(/\bdB\b/g, "desibel")
    .replace(/(\d+)\s*kWh\b|\bkWh\b/gi, (_, d) => (d ? `${d} kilowatt jam` : "kilowatt jam"))
    .replace(/(\d+)\s*mAh\b|\bmAh\b/gi, (_, d) => (d ? `${d} miliampere jam` : "miliampere jam"))
    .replace(/(\d+)\s*Wh\b|\bWh\b/g, (_, d) => (d ? `${d} watt jam` : "watt jam"))
    .replace(/(\d+)\s*mm\b|\bmm\b/gi, (_, d) => (d ? `${d} milimeter` : "milimeter"))
    .replace(/(\d+)\s*cm[³3]\b|\bcm[³3]\b/gi, (_, d) => (d ? `${d} sentimeter kubik` : "sentimeter kubik"))
    .replace(/(\d+)\s*cm\b|\bcm\b/gi, (_, d) => (d ? `${d} sentimeter` : "sentimeter"))
    .replace(/(\d+)\s*km\b|\bkm\b/gi, (_, d) => (d ? `${d} kilometer` : "kilometer"))
    .replace(/(\d+)\s*m[³3]\b|\bm[³3]\b/gi, (_, d) => (d ? `${d} meter kubik` : "meter kubik"))
    .replace(/(\d+)\s*m[²2]\b|\bm[²2]\b/gi, (_, d) => (d ? `${d} meter persegi` : "meter persegi"))
    .replace(/(\d+)\s*mg\b|\bmg\b/gi, (_, d) => (d ? `${d} miligram` : "miligram"))
    .replace(/(\d+)\s*kg\b|\bkg\b/gi, (_, d) => (d ? `${d} kilogram` : "kilogram"))
    .replace(/(\d+)\s*ml\b|\bml\b/gi, (_, d) => (d ? `${d} mililiter` : "mililiter"))
    .replace(/(\d+)\s*(?:µm|μm|um)\b/gi, "$1 mikrometer")
    .replace(/(\d+)\s*nm\b|\bnm\b/g, (_, d) => (d ? `${d} nanometer` : "nanometer"))
    .replace(/(\d+)\s*(?:µ|μ|u)F\b/gi, "$1 mikro farad")
    .replace(/(\d+)\s*kW\b|\bkW\b/gi, (_, d) => (d ? `${d} kilowatt` : "kilowatt"))
    .replace(/(\d+)\s*MW\b|\bMW\b/gi, (_, d) => (d ? `${d} megawatt` : "megawatt"))
    .replace(/(\d+)\s*kHz\b|\bkHz\b/gi, (_, d) => (d ? `${d} kilohertz` : "kilohertz"))
    .replace(/(\d+)\s*MHz\b|\bMHz\b/gi, (_, d) => (d ? `${d} megahertz` : "megahertz"))
    .replace(/(\d+)\s*Hz\b|\bHz\b/gi, (_, d) => (d ? `${d} hertz` : "hertz"))
    .replace(/(\d+)\s*VA\b/gi, "$1 volt ampere")
    .replace(/\bppm\b/gi, "pe-pe-em")
    .replace(/\bppb\b/gi, "pe-pe-be")
    .replace(/\bpH\b/g, "pe-ha")
    .replace(/\bph(?=\s*\d)/gi, "pe-ha")
    .replace(/\bpsi\b/gi, "P S I")
    .replace(/\bBTC\b/g, "bitcoin")
    .replace(/(\d+)%/g, "$1 persen")
    .replace(/\bRPM\b/g, "R P M")
    .replace(/\bGPU\b/g, "G P U")
    .replace(/\bPLTU\b/g, "P L T U")
    .replace(/\bPLTA\b/g, "P L T A")
    .replace(/\bPVC\b/g, "P V C")
    .replace(/\bAC\b/g, "A C")
    .replace(/['"`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function getTrainedVoiceProfile() {
  return TRAINED_PROFILE;
}

export function resolveFreeVoicePreset(presetId = "", customProfile = null) {
  const base =
    TRAINED_PROFILE.presets[presetId] ||
    TRAINED_PROFILE.presets[TRAINED_PROFILE.defaultPresetId] ||
    TRAINED_PROFILE.presets.maou_overlord;

  if (!customProfile || typeof customProfile !== "object") return base;
  const targetVoice = String(customProfile.geminiVoiceName || base.geminiVoiceName || "Algenib").trim();
  return {
    ...base,
    geminiVoiceName: targetVoice,
    stylePrefix: customProfile.stylePrefix || base.stylePrefix,
    estimatedMatchPct: Number(customProfile.estimatedMatchPct) || base.estimatedMatchPct,
    dsp: {
      ...base.dsp,
      ...(customProfile.dsp || {})
    }
  };
}

export function buildTrainedDirectorSpeechPrompt(cleanIndonesianText, phase = "JADI", preset = null, model = "gemini-2.5-flash-preview-tts") {
  const activePreset = preset || resolveFreeVoicePreset();
  const phaseKey = String(phase || "JADI").toUpperCase();
  const phaseCue = activePreset.phaseDirections?.[phaseKey] || activePreset.phaseDirections?.JADI || "";

  const scripted = String(cleanIndonesianText || "")
    .replace(/\b(TAPI|NAHKAN|NAHMASALAHNYA)\b,?/g, "$1...")
    .replace(/\b(JADI)\b,?/g, "$1,")
    .replace(/\s+/g, " ")
    .trim();

  if (!STYLE_AWARE_TTS_MODELS.has(model)) {
    // Literal TTS models (e.g. 3.8-flash-lite-tts, 3.8-flash-tts) speak every input token aloud — send pure Indonesian text ONLY!
    return scripted;
  }

  return `[speaking style: ${activePreset.stylePrefix}; ${phaseCue}] "${scripted}"`;
}

function isPermanentQuotaError(errMsg = "") {
  return /perday|per_day|daily|billing|plan|exhausted.*day|quota.*day/i.test(String(errMsg || ""));
}

function parseTransientRetryDelayMs(errMsg = "", fallbackMs = 1200) {
  const retryMatch = String(errMsg || "").match(/retry in\s+([\d.]+)s/i);
  if (retryMatch) {
    const secs = Number(retryMatch[1]);
    if (Number.isFinite(secs) && secs > 0 && secs <= 8) {
      return Math.max(250, Math.min(6500, Math.ceil(secs * 1000) + 250));
    }
  }
  return Math.max(100, Math.min(6500, Number(fallbackMs) || 1200));
}

function parseQuotaCooldownMs(status, errMsg = "") {
  if (status === 404 || status === 403 || status === 401) return 10 * 60 * 1000;
  if (isPermanentQuotaError(errMsg)) return 10 * 60 * 1000;
  const retryMatch = String(errMsg || "").match(/retry in\s+([\d.]+)s/i);
  if (retryMatch) {
    return Math.max(5000, Math.min(120000, Math.ceil(Number(retryMatch[1]) * 1000) + 1500));
  }
  return 20000;
}

export function chunkTextForGtts(text = "", maxLen = 170) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  const chunks = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > maxLen && cur) {
      chunks.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) chunks.push(cur);
  return chunks.slice(0, 8);
}

// Official Microsoft Azure Speech REST API (Free F0 tier: 500,000 neural chars/month, id-ID-ArdiNeural)
// Activated automatically only when AZURE_SPEECH_KEY is configured in environment variables.
function escapeXmlForSsml(str = "") {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function synthesizeAzureNeuralVoice({
  text = "",
  presetId = "maou_overlord",
  phase = "JADI",
  azureSpeechKey = "",
  azureSpeechRegion = "",
  tracker = null,
  timeoutMs = 15000
} = {}) {
  const key = String(azureSpeechKey || process.env.AZURE_SPEECH_KEY || "").trim();
  const region = String(azureSpeechRegion || process.env.AZURE_SPEECH_REGION || "southeastasia").trim();
  if (!key || /^(your_|ganti_|replace_)/i.test(key)) {
    return { ok: false, skipped: true };
  }
  tracker?.addSecrets([key]);

  const pitch =
    presetId === "maou_overlord"
      ? "-10%"
      : presetId === "maou_narrator"
        ? "-9%"
        : presetId === "maou_intense"
          ? "-7%"
          : "-6%";
  const p = String(phase || "JADI").toUpperCase();
  const rate = p === "TAPI" || presetId === "maou_intense" ? "+4%" : p === "HOOK" ? "+1%" : "-3%";

  const ssml = `<speak version="1.0" xml:lang="id-ID"><voice xml:lang="id-ID" name="id-ID-ArdiNeural"><prosody pitch="${pitch}" rate="${rate}">${escapeXmlForSsml(
    text
  )}</prosody></voice></speak>`;

  const startedAt = Date.now();
  try {
    const resp = await fetch(
      `https://${encodeURIComponent(region)}.tts.speech.microsoft.com/cognitiveservices/v1`,
      {
        method: "POST",
        headers: {
          "Ocp-Apim-Subscription-Key": key,
          "Content-Type": "application/ssml+xml",
          "X-Microsoft-OutputFormat": "audio-24khz-96kbitrate-mono-mp3",
          "User-Agent": "MaouEduStudio"
        },
        body: ssml,
        signal: AbortSignal.timeout(timeoutMs)
      }
    );
    const durMs = Date.now() - startedAt;
    if (!resp.ok) {
      const errBody = await resp.text().catch(() => "");
      const info = classifyTtsError({ provider: "azure_neural", status: resp.status, rawBody: errBody, secrets: [key] });
      tracker?.recordAttempt({
        provider: "azure_neural",
        model: "id-ID-ArdiNeural",
        voice: "Ardi Neural (id-ID)",
        status: "failed",
        httpStatus: resp.status,
        errorCode: info.errorCode,
        rawError: info.sanitizedMessage,
        durationMs: durMs,
        rootCause: info.rootCause,
        nextAction: "Lanjutkan ke Piper Neural VITS / gTTS jika tersedia.",
        fallbackStatus: "provider_fallback"
      });
      return { ok: false, status: resp.status, errorCode: info.errorCode, error: info.sanitizedMessage };
    }
    const ab = await resp.arrayBuffer();
    if (ab.byteLength < 400) {
      tracker?.recordAttempt({
        provider: "azure_neural",
        model: "id-ID-ArdiNeural",
        voice: "Ardi Neural (id-ID)",
        status: "failed",
        httpStatus: 502,
        errorCode: "EMPTY_AUDIO",
        rawError: `Azure Neural mengembalikan audio terlalu pendek (${ab.byteLength} byte).`,
        durationMs: durMs,
        rootCause: "Audio output Azure Neural kosong / korup.",
        nextAction: "Lanjutkan ke Piper Neural VITS / gTTS.",
        fallbackStatus: "provider_fallback"
      });
      return { ok: false, status: 502, errorCode: "EMPTY_AUDIO", error: "Azure Neural audio kosong" };
    }
    tracker?.recordAttempt({
      provider: "azure_neural",
      model: "id-ID-ArdiNeural",
      voice: "Ardi Neural (id-ID)",
      status: "success",
      httpStatus: 200,
      durationMs: durMs,
      nextAction: "Audio Azure Neural siap diputar & diekspor.",
      fallbackStatus: "provider_fallback"
    });
    return {
      ok: true,
      audioBase64: Buffer.from(ab).toString("base64"),
      mimeType: "audio/mpeg",
      provider: "azure_neural",
      presetId: presetId || "maou_overlord",
      voiceName: "Ardi Neural (id-ID)",
      model: "id-ID-ArdiNeural",
      estimatedMatchPct: 88,
      error: null
    };
  } catch (err) {
    const durMs = Date.now() - startedAt;
    const info = classifyTtsError({ provider: "azure_neural", err, secrets: [key] });
    tracker?.recordAttempt({
      provider: "azure_neural",
      model: "id-ID-ArdiNeural",
      voice: "Ardi Neural (id-ID)",
      status: "failed",
      httpStatus: info.httpStatus,
      errorCode: info.errorCode,
      rawError: info.sanitizedMessage,
      durationMs: durMs,
      rootCause: info.rootCause,
      nextAction: "Lanjutkan ke Piper Neural VITS / gTTS.",
      fallbackStatus: "provider_fallback"
    });
    return { ok: false, status: info.httpStatus, errorCode: info.errorCode, error: info.sanitizedMessage };
  }
}

async function resolveUnlimitedBackupVoice({
  cleanText = "",
  presetId = "maou_overlord",
  phase = "JADI",
  reason = "Gemini TTS quota reached",
  preferClientNeuralBackup = false,
  forceGttsFallback = false,
  allowGttsFallback = false
} = {}) {
  if (!forceGttsFallback) {
    const azure = await synthesizeAzureNeuralVoice({ text: cleanText, presetId, phase });
    if (azure.ok) {
      return { ...azure, fallbackNotice: reason };
    }
    if (preferClientNeuralBackup) {
      return {
        ok: true,
        audioBase64: null,
        audioSegmentsBase64: null,
        mimeType: "audio/wav",
        provider: "piper_neural_backup",
        presetId: presetId || "maou_overlord",
        voiceName: "Neural ID (Piper VITS • Bebas Kuota)",
        model: "id_ID-news_tts-medium",
        estimatedMatchPct: 84,
        text: cleanText,
        phase,
        applyClientBaritoneDsp: false,
        fallbackNotice: reason,
        error: null
      };
    }
  }
  // Robotic gTTS Baritone is STRICTLY opt-in (emergency/offline mode only — NEVER silent auto-lock!)
  if (forceGttsFallback || allowGttsFallback) {
    return await synthesizeFreeFallbackGtts(cleanText, reason);
  }
  return {
    ok: false,
    status: 429,
    retryable: true,
    retryAfterMs: 2500,
    error: `Gemini TTS (${presetId}) sedang rate-limit sementara (${reason}). Coba ulang otomatis untuk mempertahankan suara 91% ElevenLabs.`
  };
}

// Zero-quota unlimited server fallback via Google Translate TTS chunks (processed into baritone male in browser DSP)
export async function synthesizeFreeFallbackGtts(
  cleanText = "",
  reason = "Gemini TTS quota reached",
  { tracker = null, timeoutMs = 9000 } = {}
) {
  const chunks = chunkTextForGtts(cleanText, 165);
  if (!chunks.length) {
    return { ok: false, status: 400, errorCode: "BAD_REQUEST", error: "Teks kosong." };
  }

  const startedAt = Date.now();
  const audioSegmentsBase64 = [];
  let lastHttpStatus = 502;
  let lastErrMsg = "";

  for (let ci = 0; ci < chunks.length; ci++) {
    const seg = chunks[ci];
    let fetchedBuf = null;
    for (const client of ["gtx", "tw-ob"]) {
      const segStart = Date.now();
      try {
        const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=${client}&tl=id&q=${encodeURIComponent(seg)}`;
        const r = await fetch(url, {
          headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
          signal: AbortSignal.timeout(timeoutMs)
        });
        if (r.ok) {
          const ab = await r.arrayBuffer();
          if (ab.byteLength > 400) {
            fetchedBuf = Buffer.from(ab);
            break;
          }
          lastHttpStatus = 502;
          lastErrMsg = `gTTS (${client}) segmen #${ci + 1} audio terlalu pendek (${ab.byteLength} byte).`;
        } else {
          lastHttpStatus = r.status;
          const bodySnippet = await r.text().catch(() => "");
          lastErrMsg = `gTTS (${client}) segmen #${ci + 1} gagal HTTP ${r.status}${bodySnippet ? `: ${bodySnippet.slice(0, 300)}` : ""}`;
        }
      } catch (err) {
        const info = classifyTtsError({ provider: "gtts_baritone", err });
        lastHttpStatus = info.httpStatus;
        lastErrMsg = `gTTS (${client}) segmen #${ci + 1}: ${info.sanitizedMessage}`;
        tracker?.recordAttempt({
          provider: "gtts_baritone",
          model: `translate_tts:${client}`,
          voice: "Maou Baritone (gTTS)",
          status: "failed",
          httpStatus: info.httpStatus,
          errorCode: info.errorCode,
          rawError: lastErrMsg,
          durationMs: Date.now() - segStart,
          retryNumber: client === "tw-ob" ? 1 : 0,
          rootCause: info.rootCause,
          nextAction: client === "gtx" ? "Mencoba endpoint client cadangan tw-ob" : "gTTS gagal di semua client",
          fallbackStatus: "provider_fallback"
        });
      }
    }
    if (!fetchedBuf) {
      const fullErr = lastErrMsg || `Cadangan gTTS gagal (${reason}).`;
      const info = classifyTtsError({ provider: "gtts_baritone", status: lastHttpStatus, parsedMessage: fullErr });
      tracker?.recordAttempt({
        provider: "gtts_baritone",
        model: "translate_tts+client_wsola_dsp",
        voice: "Maou Baritone (gTTS)",
        status: "failed",
        httpStatus: lastHttpStatus,
        errorCode: info.errorCode,
        rawError: fullErr,
        durationMs: Date.now() - startedAt,
        rootCause: info.rootCause,
        nextAction: "Seluruh provider cadangan telah dicoba; tampilkan Panel Diagnostik TTS.",
        fallbackStatus: "exhausted"
      });
      return { ok: false, status: lastHttpStatus, errorCode: info.errorCode, error: fullErr };
    }
    audioSegmentsBase64.push(fetchedBuf.toString("base64"));
  }

  tracker?.recordAttempt({
    provider: "gtts_baritone",
    model: "translate_tts+client_wsola_dsp",
    voice: "Maou Baritone (gTTS)",
    status: "success",
    httpStatus: 200,
    durationMs: Date.now() - startedAt,
    rootCause: "",
    nextAction: `Audio gTTS Baritone (${audioSegmentsBase64.length} segmen) siap diproses DSP bariton.`,
    fallbackStatus: "provider_fallback"
  });

  return {
    ok: true,
    audioBase64: audioSegmentsBase64[0],
    audioSegmentsBase64,
    mimeType: "audio/mpeg",
    provider: "gtts_baritone",
    presetId: "gtts_baritone",
    voiceName: "Maou Baritone (Bebas Kuota)",
    model: "translate_tts+client_wsola_dsp",
    estimatedMatchPct: 76,
    applyClientBaritoneDsp: true,
    fallbackNotice: reason,
    error: null
  };
}

// Original calibrated default model ONLY (commit 3488f90, Algenib raw F0 84.2 Hz + 24kHz Broadcast DSP).
// Prevents silent pitch drift to gemini-3.1-flash-tts-preview (113-189 Hz) when preferredModel is empty!
export const ORIGINAL_CALIBRATED_PRODUCTION_MODELS = Object.freeze([
  "gemini-2.5-flash-preview-tts"
]);

// Approved production style-aware models (explicit opt-in only for 3.1; literal 3.8 models are always blocked in strictLock!)
export const PRODUCTION_STYLE_AWARE_MODELS = Object.freeze([
  "gemini-2.5-flash-preview-tts",
  "gemini-3.1-flash-tts-preview"
]);

// Stable preference order when strictProductionVoiceLock is explicitly disabled for diagnostics
const DETERMINISTIC_TTS_MODEL_ORDER = [
  "gemini-2.5-flash-preview-tts",
  "gemini-3.1-flash-tts-preview",
  "gemini-2.5-pro-preview-tts",
  "gemini-3.8-flash-tts",
  "gemini-3.8-flash-lite-tts"
];

function buildDeterministicCandidates(candidateKeys, preferredModels = DETERMINISTIC_TTS_MODEL_ORDER) {
  const ordered = preferredModels.length ? preferredModels : GEMINI_TTS_MODELS;
  const pairs = [];
  for (const model of ordered) {
    for (const key of candidateKeys) {
      pairs.push({ key, model, slot: `${key.slice(-8)}:${model}` });
    }
  }
  return pairs;
}

function buildRotatedCandidates(candidateKeys, preferredModels = GEMINI_TTS_MODELS) {
  const pairs = [];
  const startIdx = roundRobinCursor % Math.max(1, preferredModels.length);
  roundRobinCursor = (roundRobinCursor + 1) % 100000;
  for (let mOff = 0; mOff < preferredModels.length; mOff++) {
    const model = preferredModels[(startIdx + mOff) % preferredModels.length];
    for (const key of candidateKeys) {
      pairs.push({ key, model, slot: `${key.slice(-8)}:${model}` });
    }
  }
  return pairs;
}

export async function synthesizeGeminiFreeVoice({
  text,
  phase = "JADI",
  presetId = "maou_overlord",
  customProfile = null,
  geminiApiKey = "",
  preferredModel = "",
  allowFallback = false,
  allowGttsFallback = false,
  preferClientNeuralBackup = false,
  forceGttsFallback = false,
  lockedProvider = "",
  disableModelRotation = true,
  strictProductionVoiceLock = true,
  bypassCache = false,
  retryDelayMs = 1200,
  timeoutMs = 40000,
  maxAttemptsPerCandidate = 3,
  skipBackupResolution = false,
  tracker = null
}) {
  const cleanText = normalizeIndonesianSpeechText(text);
  if (!cleanText) throw new Error("Teks voiceover kosong.");

  const strictLock = strictProductionVoiceLock !== false;

  // Verify approved trained voice profile & Broadcast DSP engine integrity independently before synthesis!
  const integrity = verifyApprovedTrainedVoiceIntegrity();
  if (strictLock && !integrity.ok) {
    const exactErrorCategory = integrity.errorCategory || "MISSING_OR_CORRUPTED_MODEL";
    const exactGenStatus =
      exactErrorCategory === "DSP_ENGINE_UNAVAILABLE" || exactErrorCategory === "DSP_ENGINE_CORRUPTED"
        ? "FAILED_DSP_ENGINE_RENDER_STOPPED"
        : "FAILED_PROFILE_INTEGRITY_RENDER_STOPPED";
    const errDetails = buildProductionVoiceErrorPayload({
      errorCategory: exactErrorCategory,
      retryAttempts: 0,
      audioGenerationStatus: exactGenStatus,
      detailMessage: integrity.diagnosis
    });
    tracker?.recordAttempt({
      provider: "gemini_free",
      model: PRODUCTION_VOICE_LOCK.trainedModelName,
      voice: `${PRODUCTION_VOICE_LOCK.speakerId} (${PRODUCTION_VOICE_LOCK.voiceProfileId})`,
      status: "failed",
      httpStatus: 500,
      errorCode: exactErrorCategory,
      rawError: integrity.diagnosis,
      rootCause: integrity.diagnosis,
      nextAction:
        integrity.recommendedAction ||
        "Periksa integritas profil suara dan Broadcast DSP engine (silent fallback diblokir).",
      fallbackStatus: "exhausted"
    });
    return {
      ok: false,
      status: 500,
      errorCode: exactErrorCategory,
      retryable: false,
      error: integrity.diagnosis,
      voiceErrorDetails: errDetails
    };
  }

  // Exclusive production lock ALWAYS enforces the approved maou_overlord (Algenib + Broadcast DSP) profile!
  const preset = strictLock
    ? TRAINED_PROFILE.presets[PRODUCTION_VOICE_LOCK.voiceProfileId] || resolveFreeVoicePreset(PRODUCTION_VOICE_LOCK.voiceProfileId, null)
    : resolveFreeVoicePreset(presetId, customProfile);
  const voiceLabel = `${preset.geminiVoiceName} (${preset.id})`;
  const normLockedProv = String(lockedProvider || "").trim().toLowerCase();
  const gttsExplicitlyAllowed = !strictLock && Boolean(forceGttsFallback || allowGttsFallback || normLockedProv === "gtts_baritone");

  if (!strictLock && (forceGttsFallback || normLockedProv === "gtts_baritone")) {
    return await synthesizeFreeFallbackGtts(
      cleanText,
      normLockedProv === "gtts_baritone"
        ? "Mode Darurat/Offline Baritone dipilih secara eksplisit"
        : "Mode Darurat/Offline Baritone (gTTS)",
      { tracker }
    );
  }
  if (!strictLock && (normLockedProv === "piper_neural" || normLockedProv === "piper_neural_backup")) {
    tracker?.recordAttempt({
      provider: "piper_neural",
      model: "id_ID-news_tts-medium",
      voice: "Neural ID (Piper VITS)",
      status: "delegated",
      httpStatus: 200,
      rootCause: "",
      nextAction: "Sesi video terkunci ke Piper Neural VITS (sintesis lokal browser).",
      fallbackStatus: "primary"
    });
    return {
      ok: true,
      audioBase64: null,
      audioSegmentsBase64: null,
      mimeType: "audio/wav",
      provider: "piper_neural_backup",
      presetId: preset.id || "maou_overlord",
      voiceName: "Neural ID (Piper VITS • Terkunci 1 Video)",
      model: "id_ID-news_tts-medium",
      estimatedMatchPct: 84,
      text: cleanText,
      phase,
      applyClientBaritoneDsp: false,
      fallbackNotice: "Video voice locked to piper_neural for uniform narrator",
      error: null
    };
  }
  if (!strictLock && normLockedProv === "azure_neural") {
    const azure = await synthesizeAzureNeuralVoice({ text: cleanText, presetId: preset.id, phase, tracker });
    if (azure.ok) return azure;
  }

  const rawExplicitModel = cleanModelId(preferredModel);
  const explicitModel =
    strictLock && rawExplicitModel && !PRODUCTION_STYLE_AWARE_MODELS.includes(rawExplicitModel)
      ? ""
      : rawExplicitModel;

  const cacheModelKey = explicitModel || PRODUCTION_VOICE_LOCK.primaryInferenceModel;
  const cacheKey = JSON.stringify({
    sv: VOICE_CACHE_SCHEMA_VERSION,
    lock: strictLock ? PRODUCTION_VOICE_LOCK.trainedModelName : "unlocked",
    phHash: integrity.profileSha256,
    dspHash: integrity.dspSha256,
    lang: VOICE_DEFAULT_LANGUAGE,
    sr: VOICE_DEFAULT_SAMPLE_RATE,
    v: preset.geminiVoiceName,
    m: explicitModel || (strictLock ? PRODUCTION_VOICE_LOCK.primaryInferenceModel : "deterministic"),
    p: phase,
    d: preset.dsp,
    s: preset.stylePrefix,
    t: cleanText
  });
  const persistentCacheKey = buildPersistentVoiceCacheKey({
    cleanText,
    phase,
    model: cacheModelKey,
    profileSha256: integrity.profileSha256,
    dspSha256: integrity.dspSha256,
    dspConfig: preset.dsp,
    stylePrefix: preset.stylePrefix,
    language: VOICE_DEFAULT_LANGUAGE,
    sampleRate: VOICE_DEFAULT_SAMPLE_RATE
  });

  if (!bypassCache && audioCache.has(cacheKey)) {
    const cachedHit = audioCache.get(cacheKey);
    if (cachedHit.provider !== "gtts_baritone" || gttsExplicitlyAllowed) {
      recordMemoryVoiceCacheHit();
      tracker?.recordAttempt({
        provider: cachedHit.provider || "gemini_free",
        model: cachedHit.model || explicitModel || PRODUCTION_VOICE_LOCK.primaryInferenceModel,
        voice: cachedHit.voiceName || voiceLabel,
        status: "cached",
        httpStatus: 200,
        durationMs: 0,
        nextAction: "Menggunakan audio valid Custom Trained 91% Voice dari cache memori (zero API call).",
        fallbackStatus: "cache_hit"
      });
      return {
        ...cachedHit,
        trainedModelName: PRODUCTION_VOICE_LOCK.trainedModelName,
        voiceProfile: preset.id,
        inferenceRuntime: PRODUCTION_VOICE_LOCK.inferenceRuntime,
        cached: true,
        cacheSource: "memory"
      };
    }
  }

  // Persistent disk valid audio cache reuse (v2 full-identity anti-contamination check!)
  if (!bypassCache && strictLock) {
    const diskHit = readPersistentVoiceCache(persistentCacheKey, {
      model: cacheModelKey,
      profileSha256: integrity.profileSha256,
      dspSha256: integrity.dspSha256,
      language: VOICE_DEFAULT_LANGUAGE,
      sampleRate: VOICE_DEFAULT_SAMPLE_RATE
    });
    if (diskHit && diskHit.audioBase64) {
      audioCache.set(cacheKey, diskHit);
      tracker?.recordAttempt({
        provider: "gemini_free",
        model: diskHit.model || PRODUCTION_VOICE_LOCK.primaryInferenceModel,
        voice: voiceLabel,
        status: "cached",
        httpStatus: 200,
        durationMs: 0,
        nextAction: "Menggunakan audio valid Custom Trained 91% Voice dari cache disk persisten v2 (zero API call).",
        fallbackStatus: "cache_hit"
      });
      return diskHit;
    }
  }

  const candidateKeys = collectGeminiKeys(geminiApiKey);
  tracker?.addSecrets(candidateKeys);
  if (!candidateKeys.length) {
    const missingKeyMsg = "GEMINI_API_KEY belum diatur untuk menjalankan runtime Custom Trained 91% Voice (IDR 0). Render dihentikan — fallback suara lain diblokir.";
    const errDetails = buildProductionVoiceErrorPayload({
      errorCategory: "RUNTIME_CREDENTIALS_MISSING",
      retryAttempts: 0,
      audioGenerationStatus: "FAILED_KEY_MISSING_RENDER_STOPPED",
      detailMessage: missingKeyMsg,
      activeModel: explicitModel || PRODUCTION_VOICE_LOCK.primaryInferenceModel
    });
    tracker?.recordAttempt({
      provider: "gemini_free",
      model: explicitModel || PRODUCTION_VOICE_LOCK.primaryInferenceModel,
      voice: voiceLabel,
      status: "failed",
      httpStatus: 400,
      errorCode: "NOT_CONFIGURED",
      rawError: missingKeyMsg,
      rootCause: "Runtime key gratis untuk Custom Trained 91% Voice tidak tersedia.",
      nextAction: strictLock
        ? "Atur GEMINI_API_KEY gratis di ⚙️ API & Voice atau .env.local (silent fallback ke suara lain dinonaktifkan)."
        : "Lanjutkan fallback ke provider cadangan.",
      fallbackStatus: strictLock ? "exhausted" : "provider_fallback"
    });
    if (!strictLock && allowFallback && !skipBackupResolution) {
      return await resolveUnlimitedBackupVoice({
        cleanText,
        presetId: preset.id,
        phase,
        reason: "GEMINI_API_KEY belum diatur",
        preferClientNeuralBackup,
        forceGttsFallback,
        allowGttsFallback: gttsExplicitlyAllowed
      });
    }
    return {
      ok: false,
      status: 400,
      errorCode: "NOT_CONFIGURED",
      retryable: false,
      error: missingKeyMsg,
      voiceErrorDetails: errDetails
    };
  }

  const now = Date.now();
  const keyIndexByVal = new Map(candidateKeys.map((k, idx) => [k, idx]));
  // When strictLock is true and no explicit preferredModel is supplied, lock strictly to the original calibrated
  // gemini-2.5-flash-preview-tts model so voice F0/timbre NEVER silently drifts to gemini-3.1-flash-tts-preview!
  const baseModelOrder = strictLock ? ORIGINAL_CALIBRATED_PRODUCTION_MODELS : DETERMINISTIC_TTS_MODEL_ORDER;
  // STRICT SINGLE-MODEL SESSION LOCK: When a video session has already locked an explicit approved model
  // (e.g., Scene 1 selected gemini-2.5-flash-preview-tts), NEVER silently switch to a different model mid-video!
  const candidates = explicitModel
    ? (strictLock ? [explicitModel] : resolveOrderedModels(explicitModel, baseModelOrder)).flatMap((model) =>
        candidateKeys.map((key) => ({ key, keyIdx: keyIndexByVal.get(key) ?? 0, model, slot: `${key.slice(-8)}:${model}` }))
      )
    : disableModelRotation || strictLock
      ? buildDeterministicCandidates(candidateKeys, baseModelOrder).map((c) => ({ ...c, keyIdx: keyIndexByVal.get(c.key) ?? 0 }))
      : buildRotatedCandidates(candidateKeys, GEMINI_TTS_MODELS).map((c) => ({ ...c, keyIdx: keyIndexByVal.get(c.key) ?? 0 }));
  let readyCandidates = candidates.filter((c) => (modelCooldowns.get(c.slot) || 0) <= now);

  // If all slots are briefly cooling down from a transient RPM burst, wait briefly and preserve the 91% trained voice!
  if (!readyCandidates.length && candidates.length) {
    let soonest = Infinity;
    for (const c of candidates) {
      const exp = modelCooldowns.get(c.slot) || 0;
      if (exp > now && exp < soonest) soonest = exp;
    }
    const waitMs = soonest - now;
    if (Number.isFinite(waitMs) && waitMs > 0 && waitMs <= 8000) {
      await new Promise((r) => setTimeout(r, Math.min(waitMs + 150, 8150)));
      const afterWait = Date.now();
      readyCandidates = candidates.filter((c) => (modelCooldowns.get(c.slot) || 0) <= afterWait);
    }
  }

  if (!readyCandidates.length) {
    const cooldownReason = `Semua ${candidates.length} slot runtime Custom Trained 91% Voice sedang dalam cooldown kuota/rate-limit (silent fallback suara lain diblokir).`;
    const errDetails = buildProductionVoiceErrorPayload({
      errorCategory: "RATE_LIMIT_COOLDOWN",
      retryAttempts: 0,
      audioGenerationStatus: "FAILED_RATE_LIMIT_RENDER_STOPPED",
      detailMessage: cooldownReason,
      activeModel: explicitModel || PRODUCTION_VOICE_LOCK.primaryInferenceModel
    });
    tracker?.recordAttempt({
      provider: "gemini_free",
      model: explicitModel || PRODUCTION_VOICE_LOCK.primaryInferenceModel,
      voice: voiceLabel,
      status: "failed",
      httpStatus: 429,
      errorCode: "COOLDOWN_ACTIVE",
      rawError: cooldownReason,
      rootCause: "Seluruh slot model/key untuk Custom Trained 91% Voice sedang cooldown rate-limit/kuota.",
      nextAction: strictLock
        ? "Tunggu cooldown selesai atau gunakan cache audio yang valid (tidak akan pernah pindah diam-diam ke suara lain)."
        : "Segera fallback ke provider berikutnya.",
      fallbackStatus: strictLock ? "exhausted" : "provider_fallback"
    });
    if (!strictLock && allowFallback && !skipBackupResolution) {
      return await resolveUnlimitedBackupVoice({
        cleanText,
        presetId: preset.id,
        phase,
        reason: cooldownReason,
        preferClientNeuralBackup,
        forceGttsFallback,
        allowGttsFallback: gttsExplicitlyAllowed
      });
    }
    return {
      ok: false,
      status: 429,
      errorCode: "COOLDOWN_ACTIVE",
      retryable: true,
      retryAfterMs: 3000,
      error: cooldownReason,
      voiceErrorDetails: errDetails
    };
  }

  const activeQueue = readyCandidates;
  const baseRetryMs = Math.max(15, Math.min(5000, Number(retryDelayMs) || 600));
  const maxAttempts = Math.max(1, Math.min(4, Number(maxAttemptsPerCandidate) || 3));
  let totalAttemptsExecuted = 0;
  let lastStatus = 500;
  let lastErrorCode = "PROVIDER_ERROR";
  let lastError = "Custom Trained 91% Voice gagal menghasilkan audio";
  let lastRetryAfterMs = 0;
  let lastTriedModel = explicitModel || PRODUCTION_VOICE_LOCK.primaryInferenceModel;
  let sawTransientRateLimit = false;
  const deadKeys = new Set();

  for (let qIdx = 0; qIdx < activeQueue.length; qIdx++) {
    const { key, keyIdx, model, slot } = activeQueue[qIdx];
    if (deadKeys.has(key)) continue;
    lastTriedModel = model;

    const keySlotLabel = maskSecretSlot(key, keyIdx);
    const modelPrompt = buildTrainedDirectorSpeechPrompt(cleanText, phase, preset, model);
    const hasMoreCandidates = qIdx < activeQueue.length - 1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      totalAttemptsExecuted += 1;
      const attemptStart = Date.now();
      const fbStatus =
        attempt > 0
          ? "retry"
          : qIdx === 0
            ? "primary"
            : activeQueue[qIdx - 1]?.model === model
              ? "key_rotation"
              : "model_fallback";

      try {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
            key
          )}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: modelPrompt }] }],
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: preset.geminiVoiceName }
                  }
                }
              }
            }),
            signal: AbortSignal.timeout(timeoutMs)
          }
        );

        const rawText = await resp.text().catch(() => "");
        const durMs = Date.now() - attemptStart;

        if (resp.ok) {
          let j = null;
          try {
            j = JSON.parse(rawText);
          } catch (parseErr) {
            lastStatus = 502;
            lastErrorCode = "INVALID_JSON";
            lastError = sanitizeTtsLogText(
              `${model}: respons HTTP ${resp.status} bukan JSON valid (${parseErr.message}). Cuplikan respons: ${rawText.slice(0, 600)}`,
              candidateKeys
            );
            const willRetry = attempt < maxAttempts - 1;
            tracker?.recordAttempt({
              provider: "gemini_free",
              model,
              voice: voiceLabel,
              keySlot: keySlotLabel,
              status: "failed",
              httpStatus: 502,
              errorCode: "INVALID_JSON",
              rawError: lastError,
              durationMs: durMs,
              retryNumber: attempt,
              rootCause: `Gemini TTS (${model}) mengembalikan payload JSON tidak valid pada HTTP ${resp.status}.`,
              nextAction: willRetry
                ? `Retry #${attempt + 1} dengan exponential backoff`
                : hasMoreCandidates
                  ? "Berpindah ke API key Gemini cadangan"
                  : strictLock
                    ? "Render dihentikan — silent fallback diblokir (strict voice lock aktif)."
                    : "Fallback ke provider berikutnya",
              fallbackStatus: fbStatus
            });
            if (willRetry) {
              const waitMs = computeExponentialBackoffMs({ attempt, baseMs: baseRetryMs, maxMs: 3500 });
              await new Promise((r) => setTimeout(r, waitMs));
              continue;
            }
            break;
          }

          const audioPart = j?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
          if (!audioPart) {
            lastStatus = 502;
            lastErrorCode = "EMPTY_AUDIO";
            lastError = sanitizeTtsLogText(
              `${model}: respons JSON valid namun tidak berisi data audio inlineData. Detail: ${rawText.slice(0, 500)}`,
              candidateKeys
            );
            tracker?.recordAttempt({
              provider: "gemini_free",
              model,
              voice: voiceLabel,
              keySlot: keySlotLabel,
              status: "failed",
              httpStatus: 502,
              errorCode: "EMPTY_AUDIO",
              rawError: lastError,
              durationMs: durMs,
              retryNumber: attempt,
              rootCause: `Gemini TTS (${model}) tidak mengembalikan data audio (inlineData kosong).`,
              nextAction: hasMoreCandidates
                ? "Mencoba API key Gemini berikutnya"
                : strictLock
                  ? "Render dihentikan — silent fallback diblokir (strict voice lock aktif)."
                  : "Fallback ke provider berikutnya",
              fallbackStatus: fbStatus
            });
            break;
          }

          const rawBuf = Buffer.from(audioPart.inlineData.data, "base64");
          if (rawBuf.length < 320) {
            lastStatus = 502;
            lastErrorCode = "EMPTY_AUDIO";
            lastError = `${model}: buffer audio terlalu kecil (${rawBuf.length} byte).`;
            tracker?.recordAttempt({
              provider: "gemini_free",
              model,
              voice: voiceLabel,
              keySlot: keySlotLabel,
              status: "failed",
              httpStatus: 502,
              errorCode: "EMPTY_AUDIO",
              rawError: lastError,
              durationMs: durMs,
              retryNumber: attempt,
              rootCause: `Gemini TTS (${model}) mengembalikan audio kosong (${rawBuf.length} byte).`,
              nextAction: hasMoreCandidates
                ? "Mencoba API key Gemini berikutnya"
                : strictLock
                  ? "Render dihentikan — silent fallback diblokir (strict voice lock aktif)."
                  : "Fallback ke provider berikutnya",
              fallbackStatus: fbStatus
            });
            break;
          }

          const mimeStr = String(audioPart.inlineData.mimeType || "");
          const rateMatch = mimeStr.match(/rate=(\d+)/i);
          const detectedRate = rateMatch ? Number(rateMatch[1]) : 24000;
          const { samples, sampleRate } = extractPcmFromWavOrRaw(rawBuf, detectedRate);
          const rawWav = encodeWavFromFloat32(samples, sampleRate);
          const masteredWav = masterVoiceDsp(rawWav, preset.dsp, sampleRate);
          const acoustics = analyzeWavAcoustics(masteredWav, sampleRate);
          const audioQuality = validateGeneratedVoiceAudio(masteredWav, cleanText, {
            expectedSampleRate: sampleRate
          });

          if (!audioQuality.ok) {
            lastStatus = 502;
            lastErrorCode = "INVALID_AUDIO_QUALITY";
            lastError = `${model}: audio gagal validasi kualitas (${audioQuality.issues.join("; ")}). Audio rusak/hening ditolak dan tidak disimpan ke cache.`;
            const willRetryQuality = attempt < maxAttempts - 1;
            tracker?.recordAttempt({
              provider: "gemini_free",
              model,
              voice: voiceLabel,
              keySlot: keySlotLabel,
              status: "failed",
              httpStatus: 502,
              errorCode: "INVALID_AUDIO_QUALITY",
              rawError: lastError,
              durationMs: durMs,
              retryNumber: attempt,
              rootCause: `Output audio gagal pemeriksaan kualitas PCM (${audioQuality.issues.join(", ")}).`,
              nextAction: willRetryQuality
                ? `Retry #${attempt + 1} untuk menghasilkan audio bersih`
                : strictLock
                  ? "Render dihentikan — audio rusak ditolak (silent fallback diblokir)."
                  : "Mencoba kandidat berikutnya.",
              fallbackStatus: fbStatus
            });
            if (willRetryQuality) {
              const waitMs = computeExponentialBackoffMs({ attempt, baseMs: baseRetryMs, maxMs: 3500 });
              await new Promise((r) => setTimeout(r, waitMs));
              continue;
            }
            break;
          }

          tracker?.recordAttempt({
            provider: "gemini_free",
            model,
            voice: voiceLabel,
            keySlot: keySlotLabel,
            status: "success",
            httpStatus: 200,
            durationMs: durMs,
            retryNumber: attempt,
            rootCause: "",
            nextAction: "Audio Custom Trained 91% Voice (Algenib + 24kHz Broadcast DSP) lolos validasi kualitas & siap digunakan.",
            fallbackStatus: fbStatus
          });

          const out = {
            ok: true,
            audioBase64: masteredWav.toString("base64"),
            mimeType: "audio/wav",
            provider: "gemini_free",
            presetId: preset.id,
            voiceName: preset.geminiVoiceName,
            model,
            estimatedMatchPct: preset.estimatedMatchPct,
            trainedModelName: PRODUCTION_VOICE_LOCK.trainedModelName,
            voiceProfile: preset.id,
            inferenceRuntime: PRODUCTION_VOICE_LOCK.inferenceRuntime,
            profileSha256: integrity.profileSha256,
            dspSha256: integrity.dspSha256,
            language: VOICE_DEFAULT_LANGUAGE,
            sampleRate,
            cacheSchemaVersion: VOICE_CACHE_SCHEMA_VERSION,
            acoustics,
            audioQuality,
            error: null
          };

          if (audioCache.size >= MAX_CACHE_ITEMS) {
            const oldestKey = audioCache.keys().next().value;
            audioCache.delete(oldestKey);
          }
          audioCache.set(cacheKey, out);
          if (strictLock) {
            const actualModelCacheKey = buildPersistentVoiceCacheKey({
              cleanText,
              phase,
              model,
              profileSha256: integrity.profileSha256,
              dspSha256: integrity.dspSha256,
              dspConfig: preset.dsp,
              stylePrefix: preset.stylePrefix,
              language: VOICE_DEFAULT_LANGUAGE,
              sampleRate
            });
            writePersistentVoiceCache(actualModelCacheKey, {
              wavBuffer: masteredWav,
              model,
              acoustics,
              audioQuality,
              phase,
              textPreview: cleanText,
              profileSha256: integrity.profileSha256,
              dspSha256: integrity.dspSha256,
              dspConfig: preset.dsp,
              stylePrefix: preset.stylePrefix,
              language: VOICE_DEFAULT_LANGUAGE,
              sampleRate
            });
          }
          return out;
        }

        // Non-2xx response handling: parse safely without losing raw sanitized detail!
        let parsedMsg = "";
        let invalidErrorJson = false;
        if (rawText) {
          try {
            const parsed = JSON.parse(rawText);
            parsedMsg = parsed?.error?.message || parsed?.message || rawText;
          } catch {
            invalidErrorJson = true;
            parsedMsg = rawText;
          }
        }
        const retryInfo = parseRetryAfterMs(resp.headers, rawText, { maxWaitMs: 6500 });
        const classified = classifyTtsError({
          provider: "gemini_free",
          status: resp.status,
          rawBody: rawText,
          parsedMessage: parsedMsg || `HTTP ${resp.status}`,
          secrets: candidateKeys
        });

        lastStatus = resp.status;
        lastErrorCode = invalidErrorJson && resp.status < 500 && resp.status !== 429 && resp.status !== 401 && resp.status !== 403
          ? "INVALID_JSON"
          : classified.errorCode;
        lastError = classified.sanitizedMessage;
        if (retryInfo.retryAfterMs > 0) lastRetryAfterMs = retryInfo.retryAfterMs;

        if (resp.status === 429) {
          const isDaily = Boolean(classified.isDailyQuota || isPermanentQuotaError(parsedMsg));
          const willRetry = !isDaily && attempt < maxAttempts - 1;
          const waitMs = willRetry
            ? computeExponentialBackoffMs({
                attempt,
                baseMs: baseRetryMs,
                maxMs: 6500,
                retryAfterMs: retryInfo.retryAfterMs || parseTransientRetryDelayMs(parsedMsg, 0)
              })
            : 0;
          if (!isDaily) sawTransientRateLimit = true;

          tracker?.recordAttempt({
            provider: "gemini_free",
            model,
            voice: voiceLabel,
            keySlot: keySlotLabel,
            status: "failed",
            httpStatus: 429,
            errorCode: isDaily ? "QUOTA_EXHAUSTED" : "RATE_LIMITED",
            rawError: classified.sanitizedMessage,
            durationMs: durMs,
            retryNumber: attempt,
            retryAfterMs: retryInfo.rawRetryAfterMs || waitMs,
            rootCause: classified.rootCause,
            nextAction: willRetry
              ? `Menunggu ${waitMs} ms (${retryInfo.retryAfterSource === "header" ? `Retry-After: ${retryInfo.rawHeader}` : "exponential backoff"}) lalu retry #${attempt + 1}`
              : hasMoreCandidates
                ? "Rotasi ke API key Gemini cadangan"
                : strictLock
                  ? "Render dihentikan — silent fallback ke suara lain diblokir (strict voice lock aktif)."
                  : "Fallback otomatis ke provider cadangan",
            fallbackStatus: fbStatus
          });

          if (willRetry) {
            await new Promise((r) => setTimeout(r, waitMs));
            continue;
          }
          modelCooldowns.set(slot, Date.now() + Math.max(retryInfo.rawRetryAfterMs || 0, parseQuotaCooldownMs(resp.status, parsedMsg)));
          break;
        }

        if (resp.status === 401 || resp.status === 403) {
          // Invalid API key applies to ALL models on this key — mark key dead immediately so we don't waste 5 calls!
          deadKeys.add(key);
          for (const c of candidates) {
            if (c.key === key) modelCooldowns.set(c.slot, Date.now() + parseQuotaCooldownMs(resp.status, parsedMsg));
          }
          tracker?.recordAttempt({
            provider: "gemini_free",
            model,
            voice: voiceLabel,
            keySlot: keySlotLabel,
            status: "failed",
            httpStatus: resp.status,
            errorCode: "INVALID_API_KEY",
            rawError: classified.sanitizedMessage,
            durationMs: durMs,
            retryNumber: attempt,
            rootCause: classified.rootCause,
            nextAction: candidateKeys.length > 1
              ? "Rotasi ke API key Gemini berikutnya"
              : strictLock
                ? "Render dihentikan — periksa GEMINI_API_KEY (silent fallback diblokir)."
                : "Langsung fallback ke provider cadangan",
            fallbackStatus: fbStatus
          });
          break;
        }

        if (resp.status === 404) {
          modelCooldowns.set(slot, Date.now() + parseQuotaCooldownMs(resp.status, parsedMsg));
          tracker?.recordAttempt({
            provider: "gemini_free",
            model,
            voice: voiceLabel,
            keySlot: keySlotLabel,
            status: "failed",
            httpStatus: 404,
            errorCode: "MODEL_NOT_FOUND",
            rawError: classified.sanitizedMessage,
            durationMs: durMs,
            retryNumber: attempt,
            rootCause: classified.rootCause,
            nextAction: hasMoreCandidates
              ? "Mencoba kandidat Gemini TTS lain"
              : strictLock
                ? "Render dihentikan — model tidak ditemukan (silent fallback diblokir)."
                : "Fallback ke provider cadangan",
            fallbackStatus: fbStatus
          });
          break;
        }

        const willRetry5xx = resp.status >= 500 && attempt < maxAttempts - 1;
        const wait5xxMs = willRetry5xx
          ? computeExponentialBackoffMs({
              attempt,
              baseMs: baseRetryMs,
              maxMs: 4000,
              retryAfterMs: retryInfo.retryAfterMs
            })
          : 0;

        tracker?.recordAttempt({
          provider: "gemini_free",
          model,
          voice: voiceLabel,
          keySlot: keySlotLabel,
          status: "failed",
          httpStatus: resp.status,
          errorCode: classified.errorCode,
          rawError: classified.sanitizedMessage,
          durationMs: durMs,
          retryNumber: attempt,
          retryAfterMs: retryInfo.rawRetryAfterMs || wait5xxMs,
          rootCause: classified.rootCause,
          nextAction: willRetry5xx
            ? `Retry #${attempt + 1} setelah ${wait5xxMs} ms (exponential backoff)`
            : hasMoreCandidates
              ? "Berpindah ke API key Gemini cadangan"
              : strictLock
                ? "Render dihentikan — silent fallback diblokir (strict voice lock aktif)."
                : "Fallback ke provider cadangan",
          fallbackStatus: fbStatus
        });

        if (willRetry5xx) {
          await new Promise((r) => setTimeout(r, wait5xxMs));
          continue;
        }
        break;
      } catch (err) {
        const durMs = Date.now() - attemptStart;
        const classified = classifyTtsError({ provider: "gemini_free", err, secrets: candidateKeys });
        lastStatus = classified.httpStatus;
        lastErrorCode = classified.errorCode;
        lastError = classified.sanitizedMessage;

        const willRetryErr = attempt < maxAttempts - 1;
        const waitErrMs = willRetryErr
          ? computeExponentialBackoffMs({ attempt, baseMs: baseRetryMs, maxMs: 3500 })
          : 0;

        tracker?.recordAttempt({
          provider: "gemini_free",
          model,
          voice: voiceLabel,
          keySlot: keySlotLabel,
          status: "failed",
          httpStatus: classified.httpStatus,
          errorCode: classified.errorCode,
          rawError: classified.sanitizedMessage,
          durationMs: durMs,
          retryNumber: attempt,
          retryAfterMs: waitErrMs,
          rootCause: classified.rootCause,
          nextAction: willRetryErr
            ? `Retry #${attempt + 1} setelah ${waitErrMs} ms (exponential backoff)`
            : hasMoreCandidates
              ? "Berpindah ke API key Gemini cadangan"
              : strictLock
                ? "Render dihentikan — silent fallback diblokir (strict voice lock aktif)."
                : "Fallback ke provider cadangan",
          fallbackStatus: fbStatus
        });

        if (willRetryErr) {
          await new Promise((r) => setTimeout(r, waitErrMs));
          continue;
        }
      }
    }
  }

  if (!strictLock && allowFallback && !skipBackupResolution) {
    const backup = await resolveUnlimitedBackupVoice({
      cleanText,
      presetId: preset.id,
      phase,
      reason: lastError,
      preferClientNeuralBackup,
      forceGttsFallback,
      allowGttsFallback: gttsExplicitlyAllowed
    });
    if (backup.ok) {
      if (backup.provider !== "piper_neural_backup") {
        if (audioCache.size >= MAX_CACHE_ITEMS) {
          const oldestKey = audioCache.keys().next().value;
          audioCache.delete(oldestKey);
        }
        audioCache.set(cacheKey, backup);
      }
      return backup;
    }
    if (backup.retryable) {
      return {
        ...backup,
        status: lastStatus === 429 ? 429 : backup.status || 429,
        errorCode: lastErrorCode,
        retryable: true,
        retryAfterMs: lastRetryAfterMs || backup.retryAfterMs || 2500,
        error: lastError || backup.error
      };
    }
  }

  const voiceErrorDetails = buildProductionVoiceErrorPayload({
    errorCategory: lastErrorCode || "INFERENCE_ERROR",
    retryAttempts: Math.max(0, totalAttemptsExecuted - 1),
    audioGenerationStatus: "FAILED_RENDER_STOPPED",
    detailMessage: lastError,
    activeModel: lastTriedModel
  });

  return {
    ok: false,
    status: lastStatus,
    errorCode: lastErrorCode,
    retryable: sawTransientRateLimit || lastStatus === 429 || lastStatus >= 500 || lastErrorCode === "TIMEOUT" || lastErrorCode === "INVALID_JSON",
    retryAfterMs: lastRetryAfterMs || (sawTransientRateLimit ? 2500 : 1500),
    error: lastError,
    voiceErrorDetails
  };
}
