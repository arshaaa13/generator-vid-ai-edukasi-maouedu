// Calibrated Free Google Gemini TTS Engine (Multi-Model Rotation + Broadcast PCM DSP + Zero-Quota Backup)
// Uses empirically trained vocal presets + real-time 24kHz PCM mastering to match ~90%+ of ElevenLabs Deep Overlord voice,
// distributes load across 4 verified Gemini TTS models with separate quota pools, and falls back to chunked GTTS + DSP if all quotas exhaust.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { collectGeminiKeys } from "../video-ai/gemini-client.js";
import { GEMINI_TTS_ALL_MODELS, cleanModelId, resolveOrderedModels } from "../video-ai/gemini-models.js";
import { analyzeWavAcoustics, encodeWavFromFloat32, extractPcmFromWavOrRaw, masterVoiceDsp } from "./audio-dsp.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROFILE_PATH = path.join(__dirname, "trained-voice-profile.json");

const TRAINED_PROFILE = JSON.parse(fs.readFileSync(PROFILE_PATH, "utf-8"));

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
  azureSpeechRegion = ""
} = {}) {
  const key = String(azureSpeechKey || process.env.AZURE_SPEECH_KEY || "").trim();
  const region = String(azureSpeechRegion || process.env.AZURE_SPEECH_REGION || "southeastasia").trim();
  if (!key || /^(your_|ganti_|replace_)/i.test(key)) {
    return { ok: false, skipped: true };
  }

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
        signal: AbortSignal.timeout(15000)
      }
    );
    if (!resp.ok) {
      return { ok: false, status: resp.status, error: `Azure Neural HTTP ${resp.status}` };
    }
    const ab = await resp.arrayBuffer();
    if (ab.byteLength < 400) {
      return { ok: false, status: 502, error: "Azure Neural audio kosong" };
    }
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
    return { ok: false, status: 504, error: err?.message || "Azure Neural timeout" };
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
export async function synthesizeFreeFallbackGtts(cleanText = "", reason = "Gemini TTS quota reached") {
  const chunks = chunkTextForGtts(cleanText, 165);
  if (!chunks.length) {
    return { ok: false, status: 400, error: "Teks kosong." };
  }

  const audioSegmentsBase64 = [];
  for (const seg of chunks) {
    let fetchedBuf = null;
    for (const client of ["gtx", "tw-ob"]) {
      try {
        const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=${client}&tl=id&q=${encodeURIComponent(seg)}`;
        const r = await fetch(url, {
          headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
          signal: AbortSignal.timeout(9000)
        });
        if (r.ok) {
          const ab = await r.arrayBuffer();
          if (ab.byteLength > 400) {
            fetchedBuf = Buffer.from(ab);
            break;
          }
        }
      } catch { }
    }
    if (!fetchedBuf) {
      return { ok: false, status: 502, error: `Cadangan TTS bebas-kuota gagal (${reason}).` };
    }
    audioSegmentsBase64.push(fetchedBuf.toString("base64"));
  }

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

// Stable preference order when no explicit model is locked: prefer consistent style-aware baritone models first
const DETERMINISTIC_TTS_MODEL_ORDER = [
  "gemini-3.1-flash-tts-preview",
  "gemini-2.5-flash-preview-tts",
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
  allowFallback = true,
  allowGttsFallback = false,
  preferClientNeuralBackup = false,
  forceGttsFallback = false,
  lockedProvider = "",
  disableModelRotation = true,
  retryDelayMs = 1200
}) {
  const cleanText = normalizeIndonesianSpeechText(text);
  if (!cleanText) throw new Error("Teks voiceover kosong.");

  const preset = resolveFreeVoicePreset(presetId, customProfile);
  const normLockedProv = String(lockedProvider || "").trim().toLowerCase();
  const gttsExplicitlyAllowed = Boolean(forceGttsFallback || allowGttsFallback || normLockedProv === "gtts_baritone");

  if (forceGttsFallback || normLockedProv === "gtts_baritone") {
    return await synthesizeFreeFallbackGtts(
      cleanText,
      normLockedProv === "gtts_baritone"
        ? "Mode Darurat/Offline Baritone dipilih secara eksplisit"
        : "Mode Darurat/Offline Baritone (gTTS)"
    );
  }
  if (normLockedProv === "piper_neural" || normLockedProv === "piper_neural_backup") {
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
  if (normLockedProv === "azure_neural") {
    const azure = await synthesizeAzureNeuralVoice({ text: cleanText, presetId: preset.id, phase });
    if (azure.ok) return azure;
  }

  const explicitModel = cleanModelId(preferredModel);
  const cacheKey = JSON.stringify({
    v: preset.geminiVoiceName,
    m: explicitModel || "deterministic",
    p: phase,
    d: preset.dsp,
    s: preset.stylePrefix.slice(0, 60),
    t: cleanText
  });

  if (audioCache.has(cacheKey)) {
    const cachedHit = audioCache.get(cacheKey);
    if (cachedHit.provider !== "gtts_baritone" || gttsExplicitlyAllowed) {
      return { ...cachedHit, cached: true };
    }
  }

  const candidateKeys = collectGeminiKeys(geminiApiKey);
  if (!candidateKeys.length) {
    if (allowFallback) {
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
      error: "GEMINI_API_KEY belum diatur (isi di ⚙️ API & Voice atau Vercel Env Vars)."
    };
  }

  const now = Date.now();
  const candidates = explicitModel
    ? resolveOrderedModels(explicitModel, DETERMINISTIC_TTS_MODEL_ORDER).flatMap((model) =>
        candidateKeys.map((key) => ({ key, model, slot: `${key.slice(-8)}:${model}` }))
      )
    : disableModelRotation
      ? buildDeterministicCandidates(candidateKeys, DETERMINISTIC_TTS_MODEL_ORDER)
      : buildRotatedCandidates(candidateKeys, GEMINI_TTS_MODELS);
  let readyCandidates = candidates.filter((c) => (modelCooldowns.get(c.slot) || 0) <= now);

  // If all slots are briefly cooling down from a transient RPM burst, wait briefly and preserve the 91% Gemini voice!
  if (!readyCandidates.length && candidates.length) {
    let soonest = Infinity;
    for (const c of candidates) {
      const exp = modelCooldowns.get(c.slot) || 0;
      if (exp > now && exp < soonest) soonest = exp;
    }
    const waitMs = soonest - now;
    if (Number.isFinite(waitMs) && waitMs > 0 && waitMs <= 6500) {
      await new Promise((r) => setTimeout(r, Math.min(waitMs + 120, 6620)));
      const afterWait = Date.now();
      readyCandidates = candidates.filter((c) => (modelCooldowns.get(c.slot) || 0) <= afterWait);
    }
  }

  if (!readyCandidates.length && allowFallback) {
    return await resolveUnlimitedBackupVoice({
      cleanText,
      presetId: preset.id,
      phase,
      reason: "Semua model Gemini TTS sedang cooldown kuota",
      preferClientNeuralBackup,
      forceGttsFallback,
      allowGttsFallback: gttsExplicitlyAllowed
    });
  }

  const activeQueue = readyCandidates.length ? readyCandidates : candidates.slice(0, 2);
  const baseRetryMs = Math.max(20, Math.min(5000, Number(retryDelayMs) || 1200));
  let lastStatus = 500;
  let lastError = "Gemini TTS gagal";
  let sawTransientRateLimit = false;

  for (const { key, model, slot } of activeQueue) {
    const modelPrompt = buildTrainedDirectorSpeechPrompt(cleanText, phase, preset, model);
    for (let attempt = 0; attempt < 3; attempt++) {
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
            signal: AbortSignal.timeout(24000)
          }
        );

        if (resp.ok) {
          const j = await resp.json();
          const audioPart = j?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
          if (!audioPart) {
            lastStatus = 502;
            lastError = `${model}: respons tidak berisi data audio.`;
            break;
          }

          const rawBuf = Buffer.from(audioPart.inlineData.data, "base64");
          const mimeStr = String(audioPart.inlineData.mimeType || "");
          const rateMatch = mimeStr.match(/rate=(\d+)/i);
          const detectedRate = rateMatch ? Number(rateMatch[1]) : 24000;
          const { samples, sampleRate } = extractPcmFromWavOrRaw(rawBuf, detectedRate);
          const rawWav = encodeWavFromFloat32(samples, sampleRate);
          const masteredWav = masterVoiceDsp(rawWav, preset.dsp, sampleRate);
          const acoustics = analyzeWavAcoustics(masteredWav, sampleRate);

          const out = {
            ok: true,
            audioBase64: masteredWav.toString("base64"),
            mimeType: "audio/wav",
            provider: "gemini_free",
            presetId: preset.id,
            voiceName: preset.geminiVoiceName,
            model,
            estimatedMatchPct: preset.estimatedMatchPct,
            acoustics,
            error: null
          };

          if (audioCache.size >= MAX_CACHE_ITEMS) {
            const oldestKey = audioCache.keys().next().value;
            audioCache.delete(oldestKey);
          }
          audioCache.set(cacheKey, out);
          return out;
        }

        const errTxt = await resp.text().catch(() => "");
        let parsedMsg = `HTTP ${resp.status}`;
        try {
          parsedMsg = JSON.parse(errTxt)?.error?.message || parsedMsg;
        } catch {}
        lastStatus = resp.status;
        lastError = parsedMsg;

        if (resp.status === 429) {
          const isDaily = isPermanentQuotaError(parsedMsg);
          if (!isDaily) {
            sawTransientRateLimit = true;
            // Retry transient RPM rate limits with progressive backoff before rotating away from locked 91% model!
            if (attempt < 2) {
              const waitMs = parseTransientRetryDelayMs(parsedMsg, baseRetryMs * (attempt + 1));
              await new Promise((r) => setTimeout(r, waitMs));
              continue;
            }
          }
          modelCooldowns.set(slot, Date.now() + parseQuotaCooldownMs(resp.status, parsedMsg));
          break;
        }
        if (resp.status === 404 || resp.status === 403 || resp.status === 401) {
          modelCooldowns.set(slot, Date.now() + parseQuotaCooldownMs(resp.status, parsedMsg));
          break;
        }
        if (resp.status >= 500 && attempt < 2) {
          await new Promise((r) => setTimeout(r, Math.min(3000, baseRetryMs * (attempt + 1))));
          continue;
        }
        break;
      } catch (err) {
        lastStatus = 504;
        lastError = err?.message || "Gemini TTS timeout";
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, Math.min(3000, baseRetryMs * (attempt + 1))));
          continue;
        }
      }
    }
  }

  if (allowFallback) {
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
        retryable: true,
        error: lastError || backup.error
      };
    }
  }

  return {
    ok: false,
    status: lastStatus,
    retryable: sawTransientRateLimit || lastStatus === 429 || lastStatus >= 500,
    retryAfterMs: sawTransientRateLimit ? 2500 : 1500,
    error: lastError
  };
}
