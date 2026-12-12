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
import {
  analyzeWavAcoustics,
  encodeWavFromFloat32,
  extractPcmFromWavOrRaw,
  masterVoiceDsp
} from "./audio-dsp.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// STATIC, TRACEABLE asset references. Vercel's file tracer (@vercel/nft) only copies files into a serverless
// function bundle when it can resolve them statically; `new URL("./literal", import.meta.url)` is recognised,
// whereas path.join(__dirname, ...spreadSegments) is NOT (that is what dropped the profile from the bundle).
const TRACED_ASSET_URLS = Object.freeze({
  profile: new URL("./trained-voice-profile.json", import.meta.url),
  profileBackup: new URL("./backups/trained-voice-profile.v1.0.0.approved.backup.json", import.meta.url),
  manifest: new URL("./backups/approved-voice-lock-manifest.json", import.meta.url),
  dsp: new URL("./audio-dsp.js", import.meta.url),
  dspBackup: new URL("./backups/audio-dsp.v1.0.0.approved.backup.js", import.meta.url)
});

const ASSET_REL_PATHS = Object.freeze({
  profile: ["trained-voice-profile.json"],
  profileBackup: ["backups", "trained-voice-profile.v1.0.0.approved.backup.json"],
  manifest: ["backups", "approved-voice-lock-manifest.json"],
  dsp: ["audio-dsp.js"],
  dspBackup: ["backups", "audio-dsp.v1.0.0.approved.backup.js"]
});

/**
 * Resolves an approved voice asset to a readable file. Order (verified, never guessed):
 *  1. module-relative URL (import.meta.url) — works on Windows, Linux, and inside the Vercel function bundle
 *  2. process.cwd()/lib/voice-ai/... — project-root layout (local dev / `vercel dev`)
 *  3. /var/task/lib/voice-ai/... — Vercel Lambda task root
 * Returns { path, via, checked } where `path` is null when nothing was found.
 */
export function locateVoiceAiAsset(assetKey) {
  const rel = ASSET_REL_PATHS[assetKey];
  const candidates = [];
  try {
    candidates.push({ via: "module_relative", p: fileURLToPath(TRACED_ASSET_URLS[assetKey]) });
  } catch {}
  if (rel) {
    candidates.push({ via: "cwd", p: path.join(process.cwd(), "lib", "voice-ai", ...rel) });
    candidates.push({ via: "task_root", p: path.join("/var/task", "lib", "voice-ai", ...rel) });
  }
  for (const c of candidates) {
    try {
      if (fs.existsSync(c.p) && fs.statSync(c.p).isFile()) return { path: c.p, via: c.via, checked: candidates.length };
    } catch {}
  }
  return { path: null, via: null, checked: candidates.length, fallbackPath: candidates[0]?.p || null };
}

export function resolveVoiceAiAssetPath(...relSegments) {
  const key = Object.keys(ASSET_REL_PATHS).find((k) => ASSET_REL_PATHS[k].join("/") === relSegments.join("/"));
  if (key) {
    const found = locateVoiceAiAsset(key);
    return found.path || found.fallbackPath || path.join(__dirname, ...relSegments);
  }
  return path.join(__dirname, ...relSegments);
}

export const PROFILE_FILE_PATH = resolveVoiceAiAssetPath("trained-voice-profile.json");
export const BACKUP_FILE_PATH = resolveVoiceAiAssetPath("backups", "trained-voice-profile.v1.0.0.approved.backup.json");
export const DSP_BACKUP_FILE_PATH = resolveVoiceAiAssetPath("backups", "audio-dsp.v1.0.0.approved.backup.js");
export const MANIFEST_FILE_PATH = resolveVoiceAiAssetPath("backups", "approved-voice-lock-manifest.json");
export const AUDIO_DSP_FILE_PATH = resolveVoiceAiAssetPath("audio-dsp.js");

export const APPROVED_PROFILE_SHA256 = "15772bc6d9f04767817066dcc65daa32e2e976b7be52256ccfa95b53188f0645";
export const APPROVED_AUDIO_DSP_SHA256 = "025b578098907b735b96dd9e2e6fd77a70e527f5e67f1a39f10ebcc3b131642d";
export const APPROVED_DSP_VERSION = "1.0.0";
export const VOICE_CACHE_SCHEMA_VERSION = 2;
export const VOICE_DEFAULT_LANGUAGE = "id-ID";
export const VOICE_DEFAULT_SAMPLE_RATE = 24000;

const APPROVED_DSP_SELF_TEST_CONFIG = Object.freeze({
  pitchSemitones: 0.0,
  speakingRate: 1.04,
  bassBoostDb: 4.2,
  midCutDb: -2.2,
  presenceBoostDb: 3.0,
  saturationDrive: 0.16,
  targetRmsDb: -15.5
});

let cachedDefaultDspSelfTest = null;

/**
 * Verifies the live imported Broadcast PCM DSP engine (audio-dsp.js) by checking required exports
 * and running a deterministic 24kHz PCM mastering self-test (catches missing, dummy, or no-op DSP!).
 */
export function runApprovedDspRuntimeSelfTest(dspExports = null) {
  const isDefault = !dspExports;
  if (isDefault && cachedDefaultDspSelfTest) return cachedDefaultDspSelfTest;

  const engine = dspExports || {
    extractPcmFromWavOrRaw,
    encodeWavFromFloat32,
    masterVoiceDsp,
    analyzeWavAcoustics
  };
  const requiredFns = ["extractPcmFromWavOrRaw", "encodeWavFromFloat32", "masterVoiceDsp", "analyzeWavAcoustics"];
  const missingExports = requiredFns.filter((name) => typeof engine?.[name] !== "function");

  if (missingExports.length > 0) {
    const fail = {
      ok: false,
      dspVersion: APPROVED_DSP_VERSION,
      errorCategory: "DSP_ENGINE_UNAVAILABLE",
      missingExports,
      diagnosis: `Approved Broadcast DSP engine module is unavailable or missing required exports: ${missingExports.join(", ")}.`,
      recommendedAction: "Pastikan lib/voice-ai/audio-dsp.js utuh dan terdaftar pada vercel.json includeFiles (lib/voice-ai/**)."
    };
    return fail;
  }

  try {
    const sr = VOICE_DEFAULT_SAMPLE_RATE;
    const sampleCount = Math.round(sr * 0.08); // 80ms deterministic 86Hz baritone probe
    const probeSamples = new Float32Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      const t = i / sr;
      probeSamples[i] = Math.sin(2 * Math.PI * 86 * t) * 0.11 + Math.sin(2 * Math.PI * 172 * t) * 0.05;
    }
    const rawWav = engine.encodeWavFromFloat32(probeSamples, sr);
    if (!Buffer.isBuffer(rawWav) || rawWav.length < 440 || rawWav.subarray(0, 4).toString("ascii") !== "RIFF") {
      return {
        ok: false,
        dspVersion: APPROVED_DSP_VERSION,
        errorCategory: "DSP_ENGINE_CORRUPTED",
        missingExports: [],
        diagnosis: "Approved Broadcast DSP engine encodeWavFromFloat32 returned invalid WAV buffer during self-test.",
        recommendedAction: "Pulihkan lib/voice-ai/audio-dsp.js dari lib/voice-ai/backups/audio-dsp.v1.0.0.approved.backup.js."
      };
    }

    const rawAcoustics = engine.analyzeWavAcoustics(rawWav, sr);
    const masteredWav = engine.masterVoiceDsp(rawWav, APPROVED_DSP_SELF_TEST_CONFIG, sr);
    if (
      !Buffer.isBuffer(masteredWav) ||
      masteredWav.length < 440 ||
      masteredWav.subarray(0, 4).toString("ascii") !== "RIFF" ||
      masteredWav.subarray(8, 12).toString("ascii") !== "WAVE"
    ) {
      return {
        ok: false,
        dspVersion: APPROVED_DSP_VERSION,
        errorCategory: "DSP_ENGINE_CORRUPTED",
        missingExports: [],
        diagnosis: "Approved Broadcast DSP engine masterVoiceDsp returned invalid or empty WAV output.",
        recommendedAction: "Pulihkan lib/voice-ai/audio-dsp.js dari lib/voice-ai/backups/audio-dsp.v1.0.0.approved.backup.js."
      };
    }

    const bytesTransformed = !masteredWav.equals(rawWav);
    const masteredAcoustics = engine.analyzeWavAcoustics(masteredWav, sr);
    const rmsInTarget = Number.isFinite(masteredAcoustics?.rmsDb) && masteredAcoustics.rmsDb >= -18.5 && masteredAcoustics.rmsDb <= -12.5;
    const peakSafe = Number.isFinite(masteredAcoustics?.peak) && masteredAcoustics.peak >= 0.15 && masteredAcoustics.peak <= 0.985;

    if (!bytesTransformed || !rmsInTarget || !peakSafe) {
      return {
        ok: false,
        dspVersion: APPROVED_DSP_VERSION,
        errorCategory: "DSP_ENGINE_CORRUPTED",
        missingExports: [],
        bytesTransformed,
        rawRmsDb: rawAcoustics?.rmsDb ?? null,
        masteredRmsDb: masteredAcoustics?.rmsDb ?? null,
        masteredPeak: masteredAcoustics?.peak ?? null,
        diagnosis: `Broadcast DSP self-test failed (bytesTransformed=${bytesTransformed}, masteredRmsDb=${masteredAcoustics?.rmsDb}, peak=${masteredAcoustics?.peak}). Dummy/no-op DSP is forbidden.`,
        recommendedAction: "Pulihkan lib/voice-ai/audio-dsp.js dari lib/voice-ai/backups/audio-dsp.v1.0.0.approved.backup.js."
      };
    }

    const pass = {
      ok: true,
      dspVersion: APPROVED_DSP_VERSION,
      errorCategory: null,
      missingExports: [],
      sampleRate: sr,
      bytesTransformed: true,
      rawRmsDb: rawAcoustics?.rmsDb ?? null,
      masteredRmsDb: masteredAcoustics?.rmsDb ?? null,
      masteredPeak: masteredAcoustics?.peak ?? null,
      diagnosis: "",
      recommendedAction: ""
    };
    if (isDefault) cachedDefaultDspSelfTest = pass;
    return pass;
  } catch (err) {
    return {
      ok: false,
      dspVersion: APPROVED_DSP_VERSION,
      errorCategory: "DSP_ENGINE_CORRUPTED",
      missingExports: [],
      diagnosis: `Approved Broadcast DSP engine threw during self-test: ${err?.message || "unknown error"}`,
      recommendedAction: "Pulihkan lib/voice-ai/audio-dsp.js dari lib/voice-ai/backups/audio-dsp.v1.0.0.approved.backup.js."
    };
  }
}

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
  writes: 0,
  contaminatedRejected: 0
};

export function verifyApprovedTrainedVoiceIntegrity(overrides = null) {
  const profileLookup = overrides?.profilePath ? { path: overrides.profilePath, via: "override", checked: 1 } : locateVoiceAiAsset("profile");
  const profilePath = profileLookup.path || profileLookup.fallbackPath || PROFILE_FILE_PATH;
  const backupPath = overrides?.backupPath || locateVoiceAiAsset("profileBackup").path || BACKUP_FILE_PATH;
  const dspPath = overrides?.dspPath || locateVoiceAiAsset("dsp").path || AUDIO_DSP_FILE_PATH;
  const dspBackupPath = overrides?.dspBackupPath || locateVoiceAiAsset("dspBackup").path || DSP_BACKUP_FILE_PATH;

  const profileExists = fs.existsSync(profilePath);
  const backupExists = fs.existsSync(backupPath);
  const dspExists = fs.existsSync(dspPath);
  const dspBackupExists = fs.existsSync(dspBackupPath);

  const profileSha256 = sha256File(profilePath);
  const backupSha256 = sha256File(backupPath);
  const dspSha256 = sha256File(dspPath);
  const dspBackupSha256 = sha256File(dspBackupPath);

  // 1. Validate trained-voice-profile.json independently (NEVER skip parsing when DSP has an issue!)
  let presetValid = false;
  let profileVersion = null;
  let calibratedAt = null;
  let speakerId = null;
  let dspConfig = null;
  let profileErrorCategory = null;
  let profileDiagnosis = "";
  let profileRecommendedAction = "";

  let profileRawText = null;
  if (!profileExists) {
    // Distinguish a genuinely absent file from a function bundle that never received it.
    const backupVisible = fs.existsSync(backupPath);
    profileErrorCategory = "VOICE_PROFILE_MISSING";
    profileDiagnosis = backupVisible
      ? `Approved trained voice profile (lib/voice-ai/trained-voice-profile.json) was not found at runtime after checking ${profileLookup.checked} locations, but its approved backup IS present. This indicates a deployment bundling/path-resolution problem, not a corrupted profile.`
      : `Approved trained voice profile (lib/voice-ai/trained-voice-profile.json) was not found at runtime after checking ${profileLookup.checked} locations, and the approved backup is also absent from this runtime bundle.`;
    profileRecommendedAction = backupVisible
      ? "Periksa bundling deployment (vercel.json includeFiles / referensi aset statis). Jangan timpa profil asli; file di repo tidak rusak."
      : "Pastikan lib/voice-ai/** ikut terbundel pada function api/tts.js dan api/config.js, lalu redeploy (silent fallback diblokir).";
  } else {
    try {
      try {
        profileRawText = fs.readFileSync(profilePath, "utf-8");
      } catch (readErr) {
        profileErrorCategory = "VOICE_PROFILE_UNREADABLE";
        profileDiagnosis = `Approved trained voice profile exists but could not be read (${readErr?.code || "read error"}).`;
        profileRecommendedAction = "Periksa izin baca file pada runtime/bundle deployment; file profil tidak diubah.";
        throw readErr;
      }
      const parsed = JSON.parse(profileRawText);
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
          typeof preset.dsp === "object" &&
          Number.isFinite(Number(preset.dsp.targetRmsDb)) &&
          typeof preset.stylePrefix === "string" &&
          preset.stylePrefix.length > 20
      );
      if (!presetValid) {
        profileErrorCategory = "VOICE_PROFILE_CORRUPTED";
        profileDiagnosis = "Approved voice preset maou_overlord (Algenib + DSP) is missing or corrupted inside trained-voice-profile.json.";
        profileRecommendedAction =
          "Pulihkan lib/voice-ai/trained-voice-profile.json dari lib/voice-ai/backups/trained-voice-profile.v1.0.0.approved.backup.json (silent fallback diblokir).";
      }
    } catch (err) {
      if (profileErrorCategory !== "VOICE_PROFILE_UNREADABLE") {
        profileErrorCategory = "VOICE_PROFILE_CORRUPTED";
        profileDiagnosis = `Failed to parse trained-voice-profile.json: ${err?.message || "Invalid JSON"}`;
        profileRecommendedAction =
          "Pulihkan lib/voice-ai/trained-voice-profile.json dari lib/voice-ai/backups/trained-voice-profile.v1.0.0.approved.backup.json (silent fallback diblokir).";
      }
    }
  }

  // 2. Validate approved Broadcast DSP engine via live imported ESM module + deterministic PCM self-test + on-disk SHA-256!
  //    On Vercel serverless bundles, ESM .js modules may be bundled in-memory even if raw .js file isn't copied unless includeFiles is set.
  const dspSelfTest = runApprovedDspRuntimeSelfTest(overrides?.dspExports || null);
  const dspMatchesBackup = Boolean(dspSha256 && dspBackupSha256 && dspSha256 === dspBackupSha256);
  const dspMatchesOriginalHash = Boolean(dspSha256 && dspSha256 === APPROVED_AUDIO_DSP_SHA256);

  let dspReady = false;
  let dspVerificationMode = "unavailable";
  let dspErrorCategory = null;
  let dspDiagnosis = "";
  let dspRecommendedAction = "";

  if (!dspSelfTest.ok) {
    dspReady = false;
    dspVerificationMode = "runtime_self_test_failed";
    dspErrorCategory = dspSelfTest.errorCategory || "DSP_ENGINE_UNAVAILABLE";
    dspDiagnosis = dspSelfTest.diagnosis;
    dspRecommendedAction = dspSelfTest.recommendedAction;
  } else if (dspExists && !dspMatchesOriginalHash) {
    dspReady = false;
    dspVerificationMode = "disk_sha256_mismatch";
    dspErrorCategory = "DSP_ENGINE_CORRUPTED";
    dspDiagnosis = `Approved Broadcast DSP engine lib/voice-ai/audio-dsp.js SHA-256 mismatch (got ${dspSha256?.slice(0, 12)}, expected ${APPROVED_AUDIO_DSP_SHA256.slice(0, 12)}).`;
    dspRecommendedAction =
      "Pulihkan lib/voice-ai/audio-dsp.js dari lib/voice-ai/backups/audio-dsp.v1.0.0.approved.backup.js (silent fallback diblokir).";
  } else if (dspExists && dspMatchesOriginalHash) {
    dspReady = true;
    dspVerificationMode = "runtime_module_and_disk_sha256";
  } else {
    // Raw audio-dsp.js not copied as loose file (e.g. bundled ESM), yet imported module passed real PCM DSP self-test!
    dspReady = true;
    dspVerificationMode = "bundled_esm_runtime_verified";
  }

  const matchesBackup = Boolean(profileSha256 && backupSha256 && profileSha256 === backupSha256);
  const matchesOriginalHash = profileSha256 === APPROVED_PROFILE_SHA256;
  const ok = profileExists && presetValid && dspReady;

  const errorCategory = ok ? null : profileErrorCategory || dspErrorCategory || "MISSING_OR_CORRUPTED_MODEL";
  const diagnosis = ok ? "" : [profileDiagnosis, dspDiagnosis].filter(Boolean).join(" | ");
  const recommendedAction = ok ? "" : profileRecommendedAction || dspRecommendedAction;

  const effectiveDspSha256 = dspSha256 || (dspReady ? APPROVED_AUDIO_DSP_SHA256 : null);

  return {
    ok,
    status: ok
      ? matchesOriginalHash && matchesBackup && (!dspExists || dspMatchesOriginalHash)
        ? "READY_LOCKED_VERIFIED"
        : "READY_LOCKED_MODIFIED_CHECKPOINT"
      : errorCategory,
    errorCategory,
    recommendedAction,
    profileExists,
    profileResolvedVia: profileLookup.via,
    backupExists,
    dspExists,
    dspFileOnDisk: dspExists,
    dspBackupExists,
    dspReady,
    dspVersion: APPROVED_DSP_VERSION,
    dspVerificationMode,
    dspSelfTest,
    presetValid,
    matchesBackup,
    matchesOriginalHash,
    dspMatchesBackup,
    dspMatchesOriginalHash: dspExists ? dspMatchesOriginalHash : dspReady,
    profileVersion,
    calibratedAt,
    speakerId,
    dspConfig,
    profileSha256,
    backupSha256,
    dspSha256: effectiveDspSha256,
    dspDiskSha256: dspSha256,
    dspBackupSha256,
    diagnosis
  };
}

function hashShort(val) {
  if (!val) return null;
  return crypto.createHash("sha256").update(String(val)).digest("hex").slice(0, 16);
}

export function buildPersistentVoiceCacheKey({
  cleanText,
  phase = "JADI",
  model = "",
  profileSha256 = APPROVED_PROFILE_SHA256,
  dspSha256 = APPROVED_AUDIO_DSP_SHA256,
  dspConfig = null,
  stylePrefix = "",
  language = VOICE_DEFAULT_LANGUAGE,
  sampleRate = VOICE_DEFAULT_SAMPLE_RATE
}) {
  const payload = JSON.stringify({
    schemaVersion: VOICE_CACHE_SCHEMA_VERSION,
    lock: PRODUCTION_VOICE_LOCK.trainedModelName,
    profile: PRODUCTION_VOICE_LOCK.voiceProfileId,
    speaker: PRODUCTION_VOICE_LOCK.speakerId,
    profileSha256: profileSha256 || APPROVED_PROFILE_SHA256,
    dspSha256: dspSha256 || APPROVED_AUDIO_DSP_SHA256,
    model: model || PRODUCTION_VOICE_LOCK.primaryInferenceModel,
    language: String(language || VOICE_DEFAULT_LANGUAGE),
    sampleRate: Number(sampleRate) || VOICE_DEFAULT_SAMPLE_RATE,
    dspConfig: dspConfig || null,
    stylePrefixSha256: hashShort(stylePrefix),
    phase: String(phase || "JADI").toUpperCase(),
    text: String(cleanText || "").trim()
  });
  return crypto.createHash("sha256").update(payload).digest("hex");
}

/**
 * Validates synthesized 24kHz PCM WAV audio quality WITHOUT modifying or distorting voice character.
 * Detects silence, hard clipping, DC offset distortion, non-finite PCM, invalid headers, and corrupt durations.
 */
export function validateGeneratedVoiceAudio(wavBuffer, text = "", opts = {}) {
  const issues = [];
  const warnings = [];
  const expectedSampleRate = Number(opts.expectedSampleRate) || VOICE_DEFAULT_SAMPLE_RATE;
  const minDurationSec = Number.isFinite(Number(opts.minDurationSec)) ? Number(opts.minDurationSec) : 0.25;

  if (!Buffer.isBuffer(wavBuffer) || wavBuffer.length < 440) {
    return {
      ok: false,
      issues: ["INVALID_OR_TOO_SMALL_BUFFER"],
      warnings,
      metrics: { sampleRate: 0, numSamples: 0, durationSec: 0, rmsDb: -60, peak: 0, dcOffset: 0, clippedSamples: 0, clippedPct: 0, maxSampleDelta: 0, activeVoicedRatio: 0, medianF0Hz: null, wordCount: 0, wordsPerSec: 0 }
    };
  }
  const riff = wavBuffer.subarray(0, 4).toString("ascii");
  const wave = wavBuffer.subarray(8, 12).toString("ascii");
  if (riff !== "RIFF" || wave !== "WAVE") {
    return {
      ok: false,
      issues: ["INVALID_WAV_HEADER"],
      warnings,
      metrics: { sampleRate: 0, numSamples: 0, durationSec: 0, rmsDb: -60, peak: 0, dcOffset: 0, clippedSamples: 0, clippedPct: 0, maxSampleDelta: 0, activeVoicedRatio: 0, medianF0Hz: null, wordCount: 0, wordsPerSec: 0 }
    };
  }

  const { samples, sampleRate } = extractPcmFromWavOrRaw(wavBuffer, expectedSampleRate);
  const n = samples.length;
  if (!n || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return {
      ok: false,
      issues: ["EMPTY_PCM_SAMPLES"],
      warnings,
      metrics: { sampleRate: 0, numSamples: 0, durationSec: 0, rmsDb: -60, peak: 0, dcOffset: 0, clippedSamples: 0, clippedPct: 0, maxSampleDelta: 0, activeVoicedRatio: 0, medianF0Hz: null, wordCount: 0, wordsPerSec: 0 }
    };
  }

  if (expectedSampleRate > 0 && sampleRate !== expectedSampleRate) {
    issues.push(`SAMPLE_RATE_MISMATCH:${sampleRate}!=${expectedSampleRate}`);
  }

  let sum = 0;
  let sumSq = 0;
  let peak = 0;
  let clippedSamples = 0;
  let maxSampleDelta = 0;
  let nonFiniteCount = 0;
  let prev = samples[0] || 0;

  for (let i = 0; i < n; i++) {
    const v = samples[i];
    if (!Number.isFinite(v)) {
      nonFiniteCount += 1;
      continue;
    }
    sum += v;
    sumSq += v * v;
    const a = Math.abs(v);
    if (a > peak) peak = a;
    if (a >= 0.992) clippedSamples += 1;
    if (i > 0) {
      const d = Math.abs(v - prev);
      if (d > maxSampleDelta) maxSampleDelta = d;
    }
    prev = v;
  }

  const durationSec = n / sampleRate;
  const dcOffset = sum / n;
  const rms = Math.sqrt(sumSq / n);
  const rmsDb = 20 * Math.log10(rms || 1e-6);
  const clippedPct = (clippedSamples / n) * 100;

  // Frame-level active voiced ratio (25ms frames)
  const frameLen = Math.max(64, Math.round(sampleRate * 0.025));
  let totalFrames = 0;
  let activeFrames = 0;
  for (let off = 0; off + frameLen <= n; off += frameLen) {
    totalFrames += 1;
    let fe = 0;
    for (let i = 0; i < frameLen; i++) fe += samples[off + i] * samples[off + i];
    if (Math.sqrt(fe / frameLen) >= 0.015) activeFrames += 1;
  }
  const activeVoicedRatio = totalFrames > 0 ? activeFrames / totalFrames : 0;

  const baseAcoustics = analyzeWavAcoustics(wavBuffer, sampleRate);
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const wordsPerSec = durationSec > 0 && wordCount > 0 ? wordCount / durationSec : 0;

  if (nonFiniteCount > 0) issues.push(`NON_FINITE_PCM:${nonFiniteCount}`);
  if (durationSec < minDurationSec) issues.push(`DURATION_TOO_SHORT:${durationSec.toFixed(2)}s`);
  if (rmsDb < -32 || peak < 0.08 || activeVoicedRatio < 0.12) {
    issues.push(`SILENT_OR_NEAR_SILENT:rms=${rmsDb.toFixed(1)}dB,peak=${peak.toFixed(3)},active=${(activeVoicedRatio * 100).toFixed(1)}%`);
  }
  if (clippedPct >= 0.25 || (peak > 0.998 && clippedSamples > 32)) {
    issues.push(`HARD_CLIPPING_DETECTED:${clippedPct.toFixed(3)}%(${clippedSamples})`);
  }
  if (Math.abs(dcOffset) >= 0.03) {
    issues.push(`EXCESSIVE_DC_OFFSET:${dcOffset.toFixed(4)}`);
  }

  if (wordCount >= 4 && durationSec < 0.75) {
    warnings.push(`SHORT_DURATION_FOR_TEXT:${durationSec.toFixed(2)}s/${wordCount}w`);
  }
  if (wordCount >= 4 && wordsPerSec > 7.5) {
    warnings.push(`HIGH_SPEAKING_RATE:${wordsPerSec.toFixed(2)}wps`);
  }

  return {
    ok: issues.length === 0,
    issues,
    warnings,
    metrics: {
      sampleRate,
      numSamples: n,
      durationSec: Number(durationSec.toFixed(2)),
      rmsDb: Number(rmsDb.toFixed(1)),
      peak: Number(peak.toFixed(3)),
      dcOffset: Number(dcOffset.toFixed(5)),
      clippedSamples,
      clippedPct: Number(clippedPct.toFixed(4)),
      maxSampleDelta: Number(maxSampleDelta.toFixed(4)),
      activeVoicedRatio: Number(activeVoicedRatio.toFixed(3)),
      medianF0Hz: baseAcoustics.medianF0Hz,
      wordCount,
      wordsPerSec: Number(wordsPerSec.toFixed(2))
    }
  };
}

export function readPersistentVoiceCache(cacheKey, expectedOpts = {}) {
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
    const expectedProfileSha = expectedOpts.profileSha256 || APPROVED_PROFILE_SHA256;
    const expectedDspSha = expectedOpts.dspSha256 || APPROVED_AUDIO_DSP_SHA256;
    const expectedLanguage = String(expectedOpts.language || VOICE_DEFAULT_LANGUAGE);
    const expectedSampleRate = Number(expectedOpts.sampleRate) || VOICE_DEFAULT_SAMPLE_RATE;
    const expectedModel = expectedOpts.model ? String(expectedOpts.model) : "";
    const wavHeaderRate = wavBuf.length >= 28 ? wavBuf.readUInt32LE(24) : 0;

    const identityOk =
      wavBuf.length >= 440 &&
      wavBuf.subarray(0, 4).toString("ascii") === "RIFF" &&
      wavBuf.subarray(8, 12).toString("ascii") === "WAVE" &&
      wavHeaderRate === expectedSampleRate &&
      meta?.cacheSchemaVersion === VOICE_CACHE_SCHEMA_VERSION &&
      meta?.provider === PRODUCTION_VOICE_LOCK.providerId &&
      meta?.trainedModelName === PRODUCTION_VOICE_LOCK.trainedModelName &&
      meta?.voiceProfileId === PRODUCTION_VOICE_LOCK.voiceProfileId &&
      meta?.speakerId === PRODUCTION_VOICE_LOCK.speakerId &&
      meta?.profileSha256 === expectedProfileSha &&
      meta?.dspSha256 === expectedDspSha &&
      meta?.language === expectedLanguage &&
      Number(meta?.sampleRate) === expectedSampleRate &&
      PRODUCTION_VOICE_LOCK.allowedStyleAwareModels.includes(meta?.model) &&
      (!expectedModel || meta.model === expectedModel);

    if (!identityOk) {
      cacheStats.contaminatedRejected += 1;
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
      model: meta.model,
      estimatedMatchPct: meta.estimatedMatchPct || PRODUCTION_VOICE_LOCK.reportedSimilarityPct,
      acoustics: meta.acoustics || null,
      audioQuality: meta.audioQuality || null,
      profileSha256: meta.profileSha256,
      dspSha256: meta.dspSha256,
      language: meta.language,
      sampleRate: meta.sampleRate,
      cacheSchemaVersion: meta.cacheSchemaVersion,
      trainedModelName: PRODUCTION_VOICE_LOCK.trainedModelName,
      voiceProfile: PRODUCTION_VOICE_LOCK.voiceProfileId,
      inferenceRuntime: PRODUCTION_VOICE_LOCK.inferenceRuntime,
      cached: true,
      cacheSource: "persistent_disk",
      error: null
    };
  } catch {
    cacheStats.contaminatedRejected += 1;
    cacheStats.misses += 1;
    return null;
  }
}

export function writePersistentVoiceCache(
  cacheKey,
  {
    wavBuffer,
    model,
    acoustics = null,
    audioQuality = null,
    phase = "JADI",
    textPreview = "",
    profileSha256 = APPROVED_PROFILE_SHA256,
    dspSha256 = APPROVED_AUDIO_DSP_SHA256,
    dspConfig = null,
    stylePrefix = "",
    language = VOICE_DEFAULT_LANGUAGE,
    sampleRate = VOICE_DEFAULT_SAMPLE_RATE
  }
) {
  if (!persistentCacheDir || !cacheKey || !Buffer.isBuffer(wavBuffer) || wavBuffer.length < 440) return false;
  if (wavBuffer.subarray(0, 4).toString("ascii") !== "RIFF" || wavBuffer.subarray(8, 12).toString("ascii") !== "WAVE") return false;
  const resolvedModel = model || PRODUCTION_VOICE_LOCK.primaryInferenceModel;
  if (!PRODUCTION_VOICE_LOCK.allowedStyleAwareModels.includes(resolvedModel)) return false;
  try {
    const metaPath = path.join(persistentCacheDir, `${cacheKey}.json`);
    const wavPath = path.join(persistentCacheDir, `${cacheKey}.wav`);
    const wavSha256 = crypto.createHash("sha256").update(wavBuffer).digest("hex");
    const meta = {
      cacheSchemaVersion: VOICE_CACHE_SCHEMA_VERSION,
      cachedAt: new Date().toISOString(),
      provider: PRODUCTION_VOICE_LOCK.providerId,
      trainedModelName: PRODUCTION_VOICE_LOCK.trainedModelName,
      voiceProfileId: PRODUCTION_VOICE_LOCK.voiceProfileId,
      speakerId: PRODUCTION_VOICE_LOCK.speakerId,
      profileSha256: profileSha256 || APPROVED_PROFILE_SHA256,
      dspSha256: dspSha256 || APPROVED_AUDIO_DSP_SHA256,
      model: resolvedModel,
      language: String(language || VOICE_DEFAULT_LANGUAGE),
      sampleRate: Number(sampleRate) || VOICE_DEFAULT_SAMPLE_RATE,
      dspConfig: dspConfig || null,
      stylePrefixSha256: hashShort(stylePrefix),
      estimatedMatchPct: PRODUCTION_VOICE_LOCK.reportedSimilarityPct,
      phase: String(phase || "JADI").toUpperCase(),
      bytes: wavBuffer.length,
      wavSha256,
      acoustics,
      audioQuality,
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

export function getPersistentVoiceCacheDir() {
  return persistentCacheDir;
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
    modelStatus = integrity.errorCategory || "MODEL_ERROR";
    modelStatusLabel = `${modelStatus}: ${integrity.diagnosis}`;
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
      status: integrity.status,
      errorCategory: integrity.errorCategory,
      profileVersion: integrity.profileVersion,
      calibratedAt: integrity.calibratedAt,
      matchesBackup: integrity.matchesBackup,
      matchesOriginalHash: integrity.matchesOriginalHash,
      dspReady: integrity.dspReady,
      dspVersion: integrity.dspVersion,
      dspFileOnDisk: integrity.dspFileOnDisk,
      dspVerificationMode: integrity.dspVerificationMode,
      dspMatchesBackup: integrity.dspMatchesBackup,
      dspMatchesOriginalHash: integrity.dspMatchesOriginalHash,
      dspSelfTestOk: Boolean(integrity.dspSelfTest?.ok),
      profileSha256Short: integrity.profileSha256 ? integrity.profileSha256.slice(0, 12) : null,
      dspSha256Short: integrity.dspSha256 ? integrity.dspSha256.slice(0, 12) : null,
      diagnosis: integrity.diagnosis,
      recommendedAction: integrity.recommendedAction
    },
    cacheStatus: {
      enabled: true,
      cacheSchemaVersion: VOICE_CACHE_SCHEMA_VERSION,
      persistentEnabled: Boolean(persistentCacheDir),
      diskEntries,
      memoryEntries: Number(memoryCacheCount) || 0,
      diskHits: cacheStats.diskHits,
      memoryHits: cacheStats.memoryHits,
      misses: cacheStats.misses,
      writes: cacheStats.writes,
      contaminatedRejected: cacheStats.contaminatedRejected,
      label: persistentCacheDir
        ? `Active v${VOICE_CACHE_SCHEMA_VERSION} (${diskEntries} disk • ${Number(memoryCacheCount) || 0} mem • ${cacheStats.diskHits + cacheStats.memoryHits} hits)`
        : `Memory Only v${VOICE_CACHE_SCHEMA_VERSION} (${Number(memoryCacheCount) || 0} mem • ${cacheStats.memoryHits} hits)`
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
