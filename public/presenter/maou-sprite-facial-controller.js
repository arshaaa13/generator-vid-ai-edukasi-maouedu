// MaouEdu — Modular 2D Maou Sprite-Based Facial Animation Controller
// Strictly preserves Maou's canonical 2D presenter artwork while replacing procedural black-bar
// eyelids and geometric mouth patches with real pixel-aligned transparent illustrated PNG sprites:
//   - Independent Eye Layer: eyes_open | eyes_half_closed | eyes_closed | eyes_reopening
//   - Independent Mouth Layer: CLOSED | A | I | U | E | O (driven by Sprint 1 viseme-lipsync.js)
//   - Safe static fallback: if sprites are unavailable or disabled, retains Maou's clean original static face!

import { evaluateNaturalBlink } from "../animation-core/facial-animation-engine.js";
import { evaluateAudioDrivenViseme } from "../animation-core/viseme-lipsync.js";

export const MAOU_EYE_SPRITE_STATES = Object.freeze([
  "eyes_open",
  "eyes_half_closed",
  "eyes_closed",
  "eyes_reopening"
]);

export const MAOU_MOUTH_SPRITE_VISEMES = Object.freeze([
  "CLOSED",
  "A",
  "I",
  "U",
  "E",
  "O"
]);

const DEFAULT_MANIFEST_URL = "/assets/mappa/maou_facial_sprites/manifest.json";
const FACIAL_PREFS_STORAGE_KEY = "maou_sprite_facial_prefs_v1";

function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

function loadImageSafe(url) {
  return new Promise((resolve) => {
    if (typeof Image === "undefined") return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Deterministic 4-state Eye Blink Sprite Selector (2–5s natural cadence + double blinks + fast close / smooth reopen).
 * Never blinks during inappropriate high-shock freeze frames.
 */
export function selectMaouEyeSpriteState(tSec = 0, options = {}) {
  const emotion = String(options.emotion || "explaining").toLowerCase();
  const poseKey = String(options.poseKey || "pose_default_smirk");
  if (options.enableBlink === false) {
    return { state: "eyes_open", blinkAmount: 0, isBlinking: false, suppressed: true };
  }
  // Suppress blinking during peak shock freeze to preserve dramatic wide-eyed expression
  if (emotion === "shock" && Number(options.sceneElapsedSec) < 0.45) {
    return { state: "eyes_open", blinkAmount: 0, isBlinking: false, suppressed: true };
  }

  const blink = evaluateNaturalBlink(Number(tSec) || 0, {
    emotion: poseKey === "pose_shock_panic" ? "shock" : emotion,
    seedOffset: Number(options.seedOffset ?? 5)
  });

  // Distinguish closing vs reopening by sampling tiny forward delta (100% deterministic!)
  const blinkNext = evaluateNaturalBlink((Number(tSec) || 0) + 0.025, {
    emotion: poseKey === "pose_shock_panic" ? "shock" : emotion,
    seedOffset: Number(options.seedOffset ?? 5)
  });
  const isReopening = blinkNext.blinkAmount < blink.blinkAmount - 0.02;

  let state = "eyes_open";
  if (blink.blinkAmount >= 0.78) {
    state = "eyes_closed";
  } else if (blink.blinkAmount >= 0.24) {
    state = isReopening ? "eyes_reopening" : "eyes_half_closed";
  }

  return {
    state,
    blinkAmount: Number(blink.blinkAmount.toFixed(3)),
    isBlinking: state !== "eyes_open",
    suppressed: false
  };
}

/**
 * Selects the canonical Maou mouth viseme sprite (`CLOSED`, `A`, `I`, `U`, `E`, `O`) from Sprint 1's
 * real audio-driven viseme state (prioritizing phoneme timing / AudioBuffer RMS+ZCR; NEVER fake Math.sin!).
 */
export function selectMaouMouthSpriteViseme(visemeState = null, options = {}) {
  if (options.enableLipSync === false) {
    return { viseme: "CLOSED", isSpeaking: false, syncSource: "disabled_by_user" };
  }
  const vs =
    visemeState ||
    evaluateAudioDrivenViseme({
      text: options.narration || "",
      sceneElapsedSec: Number(options.sceneElapsedSec) || 0,
      sceneDurationSec: Number(options.sceneDurationSec) || 4.0,
      liveVoiceEnergy: clamp01(options.voiceEnergy),
      emotion: options.emotion || "explaining"
    });

  if (!vs || (!vs.isSpeaking && (vs.jawOpen || 0) < 0.08)) {
    return { viseme: "CLOSED", isSpeaking: false, syncSource: vs?.syncSource || "silence_closed" };
  }

  const raw = String(vs.activeViseme || "closed").toUpperCase();
  const viseme = MAOU_MOUTH_SPRITE_VISEMES.includes(raw) ? raw : "A";
  return {
    viseme,
    isSpeaking: viseme !== "CLOSED",
    syncSource: vs.syncSource || "audio_buffer_phoneme_fused"
  };
}

export class MaouSpriteFacialController {
  constructor(options = {}) {
    this.manifestUrl = options.manifestUrl || DEFAULT_MANIFEST_URL;
    this.manifest = null;
    this.spriteCache = new Map(); // url -> HTMLImageElement
    this.ready = false;
    this.loadPromise = null;
    this.prefs = {
      enableEyeBlinking: options.enableEyeBlinking !== undefined ? Boolean(options.enableEyeBlinking) : true,
      enableLipSync: options.enableLipSync !== undefined ? Boolean(options.enableLipSync) : true
    };
    this.loadSavedPrefs();
    this.lastTelemetry = {
      mode: "static_fallback",
      eyeState: "eyes_open",
      mouthViseme: "CLOSED",
      spritesLoaded: false
    };
  }

  loadSavedPrefs() {
    try {
      if (typeof localStorage === "undefined") return;
      const raw = localStorage.getItem(FACIAL_PREFS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.enableEyeBlinking === "boolean") this.prefs.enableEyeBlinking = parsed.enableEyeBlinking;
      if (typeof parsed.enableLipSync === "boolean") this.prefs.enableLipSync = parsed.enableLipSync;
    } catch {}
  }

  savePrefs() {
    try {
      if (typeof localStorage === "undefined") return;
      localStorage.setItem(FACIAL_PREFS_STORAGE_KEY, JSON.stringify(this.prefs));
    } catch {}
  }

  getPrefs() {
    return { ...this.prefs };
  }

  setPrefs(patch = {}, { persist = true } = {}) {
    if (typeof patch.enableEyeBlinking === "boolean") this.prefs.enableEyeBlinking = patch.enableEyeBlinking;
    if (typeof patch.enableLipSync === "boolean") this.prefs.enableLipSync = patch.enableLipSync;
    if (persist) this.savePrefs();
    return this.getPrefs();
  }

  /**
   * Loads manifest.json + preloads all illustrated transparent PNG eye & mouth sprites cleanly.
   * Safe no-op in pure Node environments; falls back gracefully to static face if assets are missing.
   */
  async preload() {
    if (this.ready) return true;
    if (this.loadPromise) return this.loadPromise;
    if (typeof fetch !== "function" || typeof Image === "undefined") return false;

    this.loadPromise = (async () => {
      try {
        const res = await fetch(this.manifestUrl);
        if (!res.ok) return false;
        const manifest = await res.json();
        if (!manifest?.poses) return false;
        this.manifest = manifest;

        const uniqueUrls = new Set();
        for (const pSpec of Object.values(manifest.poses)) {
          for (const u of Object.values(pSpec.eyeSprites || {})) uniqueUrls.add(u);
          for (const u of Object.values(pSpec.mouthSprites || {})) uniqueUrls.add(u);
        }

        await Promise.all(
          Array.from(uniqueUrls).map(async (url) => {
            const img = await loadImageSafe(url);
            if (img) this.spriteCache.set(url, img);
          })
        );
        this.ready = this.spriteCache.size > 0;
        return this.ready;
      } catch {
        return false;
      }
    })();

    return this.loadPromise;
  }

  hasValidPoseSprites(poseKey = "pose_default_smirk") {
    const pSpec = this.manifest?.poses?.[poseKey];
    if (!pSpec) return false;
    const hasEyes = Boolean(this.spriteCache.get(pSpec.eyeSprites?.eyes_closed));
    const hasMouth = Boolean(this.spriteCache.get(pSpec.mouthSprites?.A));
    return hasEyes || hasMouth;
  }

  /**
   * Renders independent Eye Blink & Mouth Lip-Sync sprite layers over Maou's canonical base cel
   * inside the already-transformed character coordinate space `(ox = -drawW/2, oy = -drawH, drawW, drawH)`.
   * Returns `{ renderedEyes, renderedMouth, eyeState, mouthViseme, usedSprites }`.
   */
  renderFacialLayers(ctx, {
    poseKey = "pose_default_smirk",
    ox = 0,
    oy = 0,
    drawW = 400,
    drawH = 536,
    tSec = 0,
    sceneElapsedSec = 0,
    sceneDurationSec = 4.0,
    voiceEnergy = 0,
    visemeState = null,
    expression = "explaining",
    narration = "",
    enableEyeBlinking = this.prefs.enableEyeBlinking,
    enableLipSync = this.prefs.enableLipSync
  } = {}) {
    const pSpec = this.manifest?.poses?.[poseKey] || this.manifest?.poses?.pose_default_smirk;
    const eyeChoice = selectMaouEyeSpriteState(tSec, {
      emotion: expression,
      poseKey,
      sceneElapsedSec,
      enableBlink: enableEyeBlinking
    });
    const mouthChoice = selectMaouMouthSpriteViseme(visemeState, {
      narration,
      sceneElapsedSec,
      sceneDurationSec,
      voiceEnergy,
      emotion: expression,
      enableLipSync
    });

    let renderedEyes = false;
    let renderedMouth = false;

    if (ctx && pSpec) {
      // 1. Independent Eye Layer (only draws overlay sprite when blinking — eyes_open is ALREADY canonical artwork!)
      if (enableEyeBlinking && eyeChoice.state !== "eyes_open") {
        const eyeUrl = pSpec.eyeSprites?.[eyeChoice.state];
        const eyeImg = eyeUrl ? this.spriteCache.get(eyeUrl) : null;
        const anc = pSpec.eyeAnchorNorm;
        if (eyeImg && anc) {
          ctx.drawImage(eyeImg, ox + anc.x * drawW, oy + anc.y * drawH, anc.w * drawW, anc.h * drawH);
          renderedEyes = true;
        }
      }

      // 2. Independent Mouth Viseme Layer (only draws overlay when speaking; silence keeps exact canonical CLOSED mouth!)
      if (enableLipSync && mouthChoice.viseme !== "CLOSED") {
        const mouthUrl = pSpec.mouthSprites?.[mouthChoice.viseme];
        const mouthImg = mouthUrl ? this.spriteCache.get(mouthUrl) : null;
        const anc = pSpec.mouthAnchorNorm;
        if (mouthImg && anc) {
          ctx.drawImage(mouthImg, ox + anc.x * drawW, oy + anc.y * drawH, anc.w * drawW, anc.h * drawH);
          renderedMouth = true;
        }
      }
    }

    this.lastTelemetry = {
      mode: this.ready && pSpec ? "illustrated_sprites" : "static_safe_fallback",
      poseKey,
      eyeState: eyeChoice.state,
      isBlinking: eyeChoice.isBlinking,
      mouthViseme: mouthChoice.viseme,
      isSpeaking: mouthChoice.isSpeaking,
      syncSource: mouthChoice.syncSource,
      renderedEyes,
      renderedMouth,
      spritesLoaded: this.ready,
      enableEyeBlinking,
      enableLipSync
    };
    return this.lastTelemetry;
  }
}

// Shared singleton for seamless integration between anime-mappa-engine.js, maou-presenter-controller.js, and UI toggles
export const sharedMaouFacialController = new MaouSpriteFacialController();
if (typeof window !== "undefined") {
  sharedMaouFacialController.preload().catch(() => {});
  window.__maouSpriteFacialController = sharedMaouFacialController;
}
