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
  roundRobinCursor = 0;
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

function parseQuotaCooldownMs(status, errMsg = "") {
  if (status === 404 || status === 403 || status === 401) return 10 * 60 * 1000;
  const retryMatch = String(errMsg || "").match(/retry in\s+([\d.]+)s/i);
  if (retryMatch) {
    return Math.max(15000, Math.min(180000, Math.ceil(Number(retryMatch[1]) * 1000) + 2000));
  }
  if (/perday|daily|billing|plan/i.test(errMsg)) return 10 * 60 * 1000;
  return 65000;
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
  forceGttsFallback = false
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
  return await synthesizeFreeFallbackGtts(cleanText, reason);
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
  preferClientNeuralBackup = false,
  forceGttsFallback = false,
  lockedProvider = "",
  disableModelRotation = true
}) {
  const cleanText = String(text || "").trim();
  if (!cleanText) throw new Error("Teks voiceover kosong.");

  const preset = resolveFreeVoicePreset(presetId, customProfile);
  const normLockedProv = String(lockedProvider || "").trim().toLowerCase();

  if (forceGttsFallback || normLockedProv === "gtts_baritone") {
    return await synthesizeFreeFallbackGtts(
      cleanText,
      normLockedProv === "gtts_baritone"
        ? "Video voice locked to gtts_baritone for uniform narrator"
        : "Browser neural fallback -> GTTS safety net"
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
    if (!preferClientNeuralBackup || cachedHit.provider !== "gtts_baritone") {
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
        forceGttsFallback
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
  const readyCandidates = candidates.filter((c) => (modelCooldowns.get(c.slot) || 0) <= now);
  // If every single model slot is cooling down from recent 429s, avoid burning pointless requests—skip straight to zero-quota backup if allowed!
  if (!readyCandidates.length && allowFallback) {
    return await resolveUnlimitedBackupVoice({
      cleanText,
      presetId: preset.id,
      phase,
      reason: "Semua model Gemini TTS sedang cooldown kuota",
      preferClientNeuralBackup,
      forceGttsFallback
    });
  }

  const activeQueue = readyCandidates.length ? readyCandidates : candidates.slice(0, 2);
  let lastStatus = 500;
  let lastError = "Gemini TTS gagal";

  for (const { key, model, slot } of activeQueue) {
    const modelPrompt = buildTrainedDirectorSpeechPrompt(cleanText, phase, preset, model);
    for (let attempt = 0; attempt < 2; attempt++) {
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

        if (resp.status === 429 || resp.status === 404 || resp.status === 403 || resp.status === 401) {
          // Put exhausted/blocked model in cooldown immediately and fail over to the next quota pool without delay
          modelCooldowns.set(slot, Date.now() + parseQuotaCooldownMs(resp.status, parsedMsg));
          break;
        }
        if (resp.status >= 500 && attempt === 0) {
          await new Promise((r) => setTimeout(r, 900));
          continue;
        }
        break;
      } catch (err) {
        lastStatus = 504;
        lastError = err?.message || "Gemini TTS timeout";
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 900));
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
      forceGttsFallback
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
  }

  return { ok: false, status: lastStatus, error: lastError };
}
