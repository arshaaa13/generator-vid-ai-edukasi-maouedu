// MaouEdu — Exclusive Production Voice Lock, Integrity Verifier & Persistent Approved-Voice Audio Cache
// Locks ALL production narration exclusively to the user's existing FREE Custom Trained 91% Voice:
//   - Profile: maou_overlord (lib/voice-ai/trained-voice-profile.json, v1.0.0)
//   - Speaker ID: Algenib (measuredRawF0Hz: 84.2 Hz)
//   - Architecture: Style-Aware Free Gemini TTS + Pure-Node 24kHz Broadcast PCM DSP (audio-dsp.js)
//   - Strict IDR 0 enforcement: NEVER silently switches to ElevenLabs API, Piper VITS, Azure, or gTTS!

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROFILE_FILE_PATH = path.join(__dirname, "trained-voice-profile.json");
export const BACKUP_FILE_PATH = path.join(__dirname, "backups", "trained-voice-profile.v1.0.0.approved.backup.json");
export const MANIFEST_FILE_PATH = path.join(__dirname, "backups", "approved-voice-lock-manifest.json");
export const AUDIO_DSP_FILE_PATH = path.join(__dirname, "audio-dsp.js");

export const APPROVED_PROFILE_SHA256 = "15772bc6d9f04767817066dcc65daa32e2e976b7be52256ccfa95b53188f0645";

export const PRODUCTION_VOICE_LOCK = Object.freeze({
  displayName: "Custom Trained 91% Voice",
  uiLabel: "Production Voice: Custom Trained 91% Voice",
  trainedModelName: "maou_overlord_algenib_dsp_v1",
  voiceProfileId: "maou_overlord",
  speakerId: "Algenib",
  providerId: "gemini_free",
  architecture: "Calibrated Style-Aware Neural TTS (Algenib) + 24kHz Broadcast PCM DSP",
  inferenceRuntime: "Gemini Free Style-Aware TTS (gemini-2.5-flash-preview-tts • Algenib) + Node Broadcast PCM DSP",
  primaryInferenceModel: "gemini-2.5-flash-preview-tts",
  allowedStyleAwareModels: Object.freeze([
    "gemini-2.5-flash-preview-tts",
    "gemini-3.1-flash-tts-preview"
  ]),
  reportedSimilarityPct: 91,
  independentlyVerified: false,
  strictLockDefault: true,
  allowSilentProviderFallback: false,
  zeroCostEnforced: true,
  usesElevenLabsApi: false
});

function sha256File(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
  } catch {
    return null;
  }
}

// Persistent disk cache directory (prefers workspace staging/voice_cache locally, falls back to os.tmpdir() on serverless!)
function resolvePersistentCacheDir() {
  const candidates = [
    path.resolve(__dirname, "..", "..", "staging", "voice_cache", "custom_trained_91"),
    path.join(os.tmpdir(), "maouedu_custom_trained_91_voice_cache")
  ];
  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const probe = path.join(dir, ".write_probe");
      fs.writeFileSync(probe, "ok");
      fs.unlinkSync(probe);
      return dir;
    } catch {}
  }
  return null;
}

const persistentCacheDir = resolvePersistentCacheDir();
const cacheStats = {
  memoryHits: 0,
  diskHits: 0,
  misses: 0,
  writes: 0
};

export function verifyApprovedTrainedVoiceIntegrity() {
  const profileExists = fs.existsSync(PROFILE_FILE_PATH);
  const backupExists = fs.existsSync(BACKUP_FILE_PATH);
  const dspExists = fs.existsSync(AUDIO_DSP_FILE_PATH);

  const profileSha256 = sha256File(PROFILE_FILE_PATH);
  const backupSha256 = sha256File(BACKUP_FILE_PATH);
  const dspSha256 = sha256File(AUDIO_DSP_FILE_PATH);

  let presetValid = false;
  let profileVersion = null;
  let calibratedAt = null;
  let speakerId = null;
  let dspConfig = null;
  let diagnosis = "";

  if (!profileExists) {
    diagnosis = "Missing approved trained voice profile file: lib/voice-ai/trained-voice-profile.json";
  } else if (!dspExists) {
    diagnosis = "Missing approved Broadcast DSP engine: lib/voice-ai/audio-dsp.js";
  } else {
    try {
      const parsed = JSON.parse(fs.readFileSync(PROFILE_FILE_PATH, "utf-8"));
      const preset = parsed?.presets?.[PRODUCTION_VOICE_LOCK.voiceProfileId];
      profileVersion = parsed?.version || null;
      calibratedAt = parsed?.calibratedAt || null;
      speakerId = preset?.geminiVoiceName || null;
      dspConfig = preset?.dsp || null;
      presetValid = Boolean(
        preset &&
          preset.id === PRODUCTION_VOICE_LOCK.voiceProfileId &&
          preset.geminiVoiceName === PRODUCTION_VOICE_LOCK.speakerId &&
          preset.dsp &&
          typeof preset.stylePrefix === "string" &&
          preset.stylePrefix.length > 20
      );
      if (!presetValid) {
        diagnosis = "Approved voice preset maou_overlord (Algenib + DSP) is missing or corrupted inside trained-voice-profile.json.";
      }
    } catch (err) {
      diagnosis = `Failed to parse trained-voice-profile.json: ${err?.message || "Invalid JSON"}`;
    }
  }

  const matchesBackup = Boolean(profileSha256 && backupSha256 && profileSha256 === backupSha256);
  const matchesOriginalHash = profileSha256 === APPROVED_PROFILE_SHA256;
  const ok = profileExists && dspExists && presetValid;

  return {
    ok,
    status: ok
      ? matchesOriginalHash && matchesBackup
        ? "READY_LOCKED_VERIFIED"
        : "READY_LOCKED_MODIFIED_CHECKPOINT"
      : "MISSING_OR_CORRUPTED_MODEL",
    profileExists,
    backupExists,
    dspExists,
    presetValid,
    matchesBackup,
    matchesOriginalHash,
    profileVersion,
    calibratedAt,
    speakerId,
    dspConfig,
    profileSha256,
    backupSha256,
    dspSha256,
    diagnosis
  };
}

export function buildPersistentVoiceCacheKey({ cleanText, phase = "JADI", model = "", profileSha256 = APPROVED_PROFILE_SHA256 }) {
  const payload = JSON.stringify({
    lock: PRODUCTION_VOICE_LOCK.trainedModelName,
    profile: PRODUCTION_VOICE_LOCK.voiceProfileId,
    speaker: PRODUCTION_VOICE_LOCK.speakerId,
    hash: profileSha256 || APPROVED_PROFILE_SHA256,
    model: model || "style_aware_auto",
    phase: String(phase || "JADI").toUpperCase(),
    text: String(cleanText || "").trim()
  });
  return crypto.createHash("sha256").update(payload).digest("hex");
}

export function readPersistentVoiceCache(cacheKey) {
  if (!persistentCacheDir || !cacheKey) {
    cacheStats.misses += 1;
    return null;
  }
  const metaPath = path.join(persistentCacheDir, `${cacheKey}.json`);
  const wavPath = path.join(persistentCacheDir, `${cacheKey}.wav`);
  try {
    if (!fs.existsSync(metaPath) || !fs.existsSync(wavPath)) {
      cacheStats.misses += 1;
      return null;
    }
    const meta = JSON.parse(fs.readFileSync(metaPath, "utf-8"));
    const wavBuf = fs.readFileSync(wavPath);
    if (
      wavBuf.length < 440 ||
      wavBuf.subarray(0, 4).toString("ascii") !== "RIFF" ||
      meta?.trainedModelName !== PRODUCTION_VOICE_LOCK.trainedModelName ||
      meta?.voiceProfileId !== PRODUCTION_VOICE_LOCK.voiceProfileId ||
      meta?.speakerId !== PRODUCTION_VOICE_LOCK.speakerId
    ) {
      cacheStats.misses += 1;
      return null;
    }
    cacheStats.diskHits += 1;
    return {
      ok: true,
      audioBase64: wavBuf.toString("base64"),
      mimeType: "audio/wav",
      provider: "gemini_free",
      presetId: PRODUCTION_VOICE_LOCK.voiceProfileId,
      voiceName: PRODUCTION_VOICE_LOCK.speakerId,
      model: meta.model || PRODUCTION_VOICE_LOCK.primaryInferenceModel,
      estimatedMatchPct: meta.estimatedMatchPct || PRODUCTION_VOICE_LOCK.reportedSimilarityPct,
      acoustics: meta.acoustics || null,
      trainedModelName: PRODUCTION_VOICE_LOCK.trainedModelName,
      voiceProfile: PRODUCTION_VOICE_LOCK.voiceProfileId,
      inferenceRuntime: PRODUCTION_VOICE_LOCK.inferenceRuntime,
      cached: true,
      cacheSource: "persistent_disk",
      error: null
    };
  } catch {
    cacheStats.misses += 1;
    return null;
  }
}

export function writePersistentVoiceCache(cacheKey, { wavBuffer, model, acoustics = null, phase = "JADI", textPreview = "" }) {
  if (!persistentCacheDir || !cacheKey || !Buffer.isBuffer(wavBuffer) || wavBuffer.length < 440) return false;
  if (wavBuffer.subarray(0, 4).toString("ascii") !== "RIFF") return false;
  try {
    const metaPath = path.join(persistentCacheDir, `${cacheKey}.json`);
    const wavPath = path.join(persistentCacheDir, `${cacheKey}.wav`);
    const meta = {
      cachedAt: new Date().toISOString(),
      trainedModelName: PRODUCTION_VOICE_LOCK.trainedModelName,
      voiceProfileId: PRODUCTION_VOICE_LOCK.voiceProfileId,
      speakerId: PRODUCTION_VOICE_LOCK.speakerId,
      model: model || PRODUCTION_VOICE_LOCK.primaryInferenceModel,
      estimatedMatchPct: PRODUCTION_VOICE_LOCK.reportedSimilarityPct,
      phase,
      bytes: wavBuffer.length,
      acoustics,
      textPreview: String(textPreview || "").slice(0, 120)
    };
    fs.writeFileSync(wavPath, wavBuffer);
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), "utf-8");
    cacheStats.writes += 1;
    return true;
  } catch {
    return false;
  }
}

export function recordMemoryVoiceCacheHit() {
  cacheStats.memoryHits += 1;
}

export function countPersistentVoiceCacheEntries() {
  if (!persistentCacheDir) return 0;
  try {
    return fs.readdirSync(persistentCacheDir).filter((f) => f.endsWith(".wav")).length;
  } catch {
    return 0;
  }
}

export function getProductionVoiceStatus({ hasGeminiKey = null, memoryCacheCount = 0 } = {}) {
  const integrity = verifyApprovedTrainedVoiceIntegrity();
  const keyConfigured =
    hasGeminiKey !== null
      ? Boolean(hasGeminiKey)
      : Boolean(
          String(process.env.GEMINI_API_KEY || "").trim() ||
            String(process.env.GEMINI_API_KEY_2 || "").trim() ||
            String(process.env.GEMINI_API_KEY_BACKUP || "").trim()
        );
  const diskEntries = countPersistentVoiceCacheEntries();

  let modelStatus = "LOCKED_READY";
  let modelStatusLabel = "Locked & Verified (IDR 0 • Ready)";
  if (!integrity.ok) {
    modelStatus = "MODEL_ERROR";
    modelStatusLabel = `Model Error: ${integrity.diagnosis}`;
  } else if (!keyConfigured) {
    modelStatus = "RUNTIME_KEY_MISSING";
    modelStatusLabel = "Model Intact — Gemini Free Runtime Key Not Set";
  }

  return {
    displayName: PRODUCTION_VOICE_LOCK.displayName,
    uiLabel: PRODUCTION_VOICE_LOCK.uiLabel,
    trainedModelName: PRODUCTION_VOICE_LOCK.trainedModelName,
    voiceProfile: PRODUCTION_VOICE_LOCK.voiceProfileId,
    speakerId: PRODUCTION_VOICE_LOCK.speakerId,
    architecture: PRODUCTION_VOICE_LOCK.architecture,
    inferenceRuntime: PRODUCTION_VOICE_LOCK.inferenceRuntime,
    primaryInferenceModel: PRODUCTION_VOICE_LOCK.primaryInferenceModel,
    allowedStyleAwareModels: [...PRODUCTION_VOICE_LOCK.allowedStyleAwareModels],
    reportedSimilarityPct: PRODUCTION_VOICE_LOCK.reportedSimilarityPct,
    reportedSimilarityNote: "Self-calibrated estimate from 2026-11-27 profile (not ElevenLabs API; IDR 0)",
    usesElevenLabsApi: false,
    strictProductionLock: true,
    allowSilentFallback: false,
    zeroCostEnforced: true,
    modelStatus,
    modelStatusLabel,
    integrity: {
      ok: integrity.ok,
      profileVersion: integrity.profileVersion,
      calibratedAt: integrity.calibratedAt,
      matchesBackup: integrity.matchesBackup,
      matchesOriginalHash: integrity.matchesOriginalHash,
      profileSha256Short: integrity.profileSha256 ? integrity.profileSha256.slice(0, 12) : null,
      diagnosis: integrity.diagnosis
    },
    cacheStatus: {
      enabled: true,
      persistentEnabled: Boolean(persistentCacheDir),
      diskEntries,
      memoryEntries: Number(memoryCacheCount) || 0,
      diskHits: cacheStats.diskHits,
      memoryHits: cacheStats.memoryHits,
      misses: cacheStats.misses,
      writes: cacheStats.writes,
      label: persistentCacheDir
        ? `Active (${diskEntries} disk • ${Number(memoryCacheCount) || 0} mem • ${cacheStats.diskHits + cacheStats.memoryHits} hits)`
        : `Memory Only (${Number(memoryCacheCount) || 0} mem • ${cacheStats.memoryHits} hits)`
    }
  };
}

export function buildProductionVoiceErrorPayload({
  errorCategory = "INFERENCE_ERROR",
  retryAttempts = 0,
  audioGenerationStatus = "FAILED_RENDER_STOPPED",
  detailMessage = "",
  activeModel = PRODUCTION_VOICE_LOCK.primaryInferenceModel
} = {}) {
  return {
    productionVoiceDisplayName: PRODUCTION_VOICE_LOCK.displayName,
    trainedModel: PRODUCTION_VOICE_LOCK.trainedModelName,
    inferenceRuntime: `${PRODUCTION_VOICE_LOCK.inferenceRuntime} [${activeModel || PRODUCTION_VOICE_LOCK.primaryInferenceModel}]`,
    voiceProfile: `${PRODUCTION_VOICE_LOCK.voiceProfileId} (speaker=${PRODUCTION_VOICE_LOCK.speakerId}, DSP v1.0.0)`,
    errorCategory,
    retryAttempts: Math.max(0, Number(retryAttempts) || 0),
    audioGenerationStatus,
    silentFallbackBlocked: true,
    renderAction: "STOP_AFFECTED_PRODUCTION_RENDER",
    zeroCostEnforced: true,
    detail: detailMessage
  };
}
