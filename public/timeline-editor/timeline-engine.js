// MaouEdu Sprint 3 — Modular Multi-Track Timeline Engine & AI Auto-Arranger
// Pure, zero-DOM-required core usable identically in live Studio UI, deterministic 30 FPS MP4 export,
// and automated Node/Chrome test suites. 100% backward compatible with legacy scene schemas.

import {
  PRESENTER_PLACEMENTS,
  PRESENTER_EXPRESSIONS,
  PRESENTER_GESTURES,
  inferAiScenePresenter,
  normalizePlacement,
  normalizeExpression,
  normalizeGesture,
  normalizeScale
} from "../presenter/maou-presenter-controller.js";
import {
  ACTING_INTENTS,
  ACTING_GESTURE_LAYERS,
  ACTING_GAZE_MODES,
  buildDialogueActingPlan
} from "../animation-core/dialogue-acting-director.js";
import {
  STORYTELLING_MOVEMENTS,
  planCinematicStoryboard
} from "../animation-core/cinematic-director-engine.js";

export const TIMELINE_TRACK_IDS = Object.freeze([
  "scene",
  "camera",
  "presenter",
  "audio",
  "subtitle",
  "transition"
]);

export const TIMELINE_TRANSITIONS = Object.freeze([
  { id: "cut", label: "Cut (Instan)", short: "CUT", defaultDur: 0.0 },
  { id: "whip_cut", label: "Whip Cut (Cepat)", short: "WHIP", defaultDur: 0.22 },
  { id: "zoom_punch", label: "Zoom Punch (Klimaks)", short: "ZOOM", defaultDur: 0.26 },
  { id: "fade_black", label: "Fade Obsidian", short: "FADE", defaultDur: 0.34 },
  { id: "slide_left", label: "Slide Curtain", short: "SLIDE", defaultDur: 0.28 },
  { id: "flash_gold", label: "Flash Emas Maou", short: "GOLD", defaultDur: 0.24 }
]);

export const TIMELINE_TRANSITION_IDS = Object.freeze(TIMELINE_TRANSITIONS.map((t) => t.id));

export const TIMELINE_CAMERA_SHOTS_3D = Object.freeze([
  { id: "wide_establishing", label: "Wide Establishing" },
  { id: "medium_shot", label: "Medium Shot" },
  { id: "closeup_drama", label: "Close-Up Drama" },
  { id: "low_angle_hazard", label: "Low Angle Hazard" },
  { id: "orbit_inspect", label: "Orbit Inspect" },
  { id: "side_inspection", label: "Side Inspection" },
  { id: "tracking_shot", label: "Tracking Shot" },
  { id: "hero_climax_push", label: "Hero Climax Push" },
  { id: "isometric_cutaway", label: "Isometric Cutaway" }
]);

export const TIMELINE_CAMERA_MOTIONS_2D = Object.freeze([
  { id: "slow_push_in", label: "Slow Push-In" },
  { id: "pan_left_to_right", label: "Pan Kiri → Kanan" },
  { id: "pan_right_to_left", label: "Pan Kanan → Kiri" },
  { id: "tilt_up_hero", label: "Tilt Up Hero" },
  { id: "dutch_shibuya_shake", label: "Dutch Shake (Tegang)" },
  { id: "crash_zoom_impact", label: "Crash Zoom Impact" }
]);

export const TIMELINE_WORKER_ACTIONS = Object.freeze([
  { id: "inspect", label: "Inspect / Amati" },
  { id: "point", label: "Point / Tunjuk" },
  { id: "walk", label: "Walk / Berjalan" },
  { id: "run", label: "Run / Berlari" },
  { id: "build", label: "Build / Rakit" },
  { id: "drink", label: "Drink / Minum Gelas" },
  { id: "lift_two_hands", label: "Lift 2-Hand / Angkat" },
  { id: "push", label: "Push / Dorong" },
  { id: "squat", label: "Squat / Jongkok" },
  { id: "handoff", label: "Handoff / 2 Karakter" },
  { id: "panic", label: "Panic / Kaget" },
  { id: "celebrate", label: "Celebrate / Selebrasi" }
]);

export const TIMELINE_LIMITS = Object.freeze({
  minDurationSec: 1.2,
  maxDurationSec: 30.0,
  minZoom: 0.5,
  maxZoom: 3.0,
  minPlaybackRate: 0.75,
  maxPlaybackRate: 1.35,
  minAudioOffsetSec: -0.5,
  maxAudioOffsetSec: 1.5,
  minVolume: 0.0,
  maxVolume: 1.5,
  minTransitionSec: 0.08,
  maxTransitionSec: 0.6
});

const waveformCache = new WeakMap();

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function formatTimecode(sec = 0) {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const secs = Math.floor(rem);
  const hundredths = Math.floor((rem - secs) * 100);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(hundredths).padStart(2, "0")}`;
}

export function parseSubtitleTextToPhrases(rawText = "", highlightWords = []) {
  const clean = String(rawText || "").trim();
  if (!clean) return [[{ text: "...", highlight: false }]];
  const hiSet = new Set((highlightWords || []).map((w) => String(w || "").toLowerCase()));
  const tokens = [];
  const regex = /\[([^\]]+)\]|([^\s\[]+)/g;
  let match;
  while ((match = regex.exec(clean)) !== null) {
    if (match[1]) {
      match[1].split(/\s+/).filter(Boolean).forEach((w) => {
        tokens.push({ text: w, highlight: true });
      });
    } else if (match[2]) {
      const stripped = match[2].replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
      tokens.push({ text: match[2], highlight: hiSet.has(stripped) });
    }
  }
  const phrases = [];
  for (let i = 0; i < tokens.length; i += 4) {
    phrases.push(tokens.slice(i, i + 4));
  }
  return phrases.length ? phrases : [[{ text: clean, highlight: false }]];
}

export function normalizeAudioSync(raw = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  const offsetRaw = Number(src.offsetSec);
  const rateRaw = Number(src.playbackRate);
  const volRaw = Number(src.volume);
  return {
    offsetSec: Number.isFinite(offsetRaw)
      ? Number(clamp(offsetRaw, TIMELINE_LIMITS.minAudioOffsetSec, TIMELINE_LIMITS.maxAudioOffsetSec).toFixed(2))
      : 0,
    playbackRate: Number.isFinite(rateRaw)
      ? Number(clamp(rateRaw, TIMELINE_LIMITS.minPlaybackRate, TIMELINE_LIMITS.maxPlaybackRate).toFixed(2))
      : 1.0,
    volume: Number.isFinite(volRaw)
      ? Number(clamp(volRaw, TIMELINE_LIMITS.minVolume, TIMELINE_LIMITS.maxVolume).toFixed(2))
      : 1.0,
    muted: Boolean(src.muted)
  };
}

export function normalizeTransitionStyle(rawStyle, phase = "JADI") {
  const s = String(rawStyle || "").trim().toLowerCase();
  if (TIMELINE_TRANSITION_IDS.includes(s)) return s;
  const p = String(phase || "").toUpperCase();
  if (p === "HOOK" || p === "CLIMAX") return "zoom_punch";
  if (p === "TAPI") return "whip_cut";
  return "slide_left";
}

export function getTransitionMeta(styleId = "cut") {
  return TIMELINE_TRANSITIONS.find((t) => t.id === styleId) || TIMELINE_TRANSITIONS[0];
}

/**
 * Computes AI-recommended scene duration from actual recorded AudioBuffer OR Indonesian speech pacing.
 */
export function estimateRecommendedDurationSec(scene = {}, audioBuffer = null, playbackRate = 1.0) {
  const rate = clamp(Number(playbackRate) || 1.0, TIMELINE_LIMITS.minPlaybackRate, TIMELINE_LIMITS.maxPlaybackRate);
  if (audioBuffer && Number.isFinite(audioBuffer.duration) && audioBuffer.duration > 0.2) {
    return Number(clamp(audioBuffer.duration / rate + 0.15, TIMELINE_LIMITS.minDurationSec, TIMELINE_LIMITS.maxDurationSec).toFixed(2));
  }
  const plain = String(scene?.plainNarration || scene?.narration || "")
    .replace(/\[([^\]]+)\]/g, "$1")
    .trim();
  if (!plain) return 3.8;
  const words = plain.split(/\s+/).filter(Boolean).length;
  const pauseCount = (plain.match(/[.,!?;:]/g) || []).length;
  const est = (words / 2.55 + pauseCount * 0.22 + 0.65) / rate;
  return Number(clamp(est, 2.4, 14.0).toFixed(2));
}

/**
 * Resolves the active duration for a scene, honoring manual `durationOverrideSec` first!
 */
export function resolveSceneDurationSec(scene = {}, audioEntry = null) {
  const manual = Number(scene?.durationOverrideSec);
  if (Number.isFinite(manual) && manual >= TIMELINE_LIMITS.minDurationSec) {
    return Number(clamp(manual, TIMELINE_LIMITS.minDurationSec, TIMELINE_LIMITS.maxDurationSec).toFixed(2));
  }
  const sync = normalizeAudioSync(scene?.audioSync);
  const effRate = clamp((audioEntry?.playbackRate || 1.0) * sync.playbackRate, 0.6, 1.6);
  if (audioEntry?.buffer?.duration && Number.isFinite(audioEntry.buffer.duration)) {
    const pad = Math.max(0, sync.offsetSec) + 0.15;
    return Number(clamp(audioEntry.buffer.duration / effRate + pad, TIMELINE_LIMITS.minDurationSec, TIMELINE_LIMITS.maxDurationSec).toFixed(2));
  }
  const aiRec = Number(scene?.timeline?.recommendedDurationSec);
  if (Number.isFinite(aiRec) && aiRec >= TIMELINE_LIMITS.minDurationSec) {
    return Number(clamp(aiRec, TIMELINE_LIMITS.minDurationSec, TIMELINE_LIMITS.maxDurationSec).toFixed(2));
  }
  return estimateRecommendedDurationSec(scene, null, effRate);
}

/**
 * Builds deterministic contiguous timeline spans for all scenes in a script.
 */
export function computeTimelineSpans(scenes = [], audioBuffersMap = null) {
  const list = Array.isArray(scenes) ? scenes : [];
  let cursor = 0;
  const spans = list.map((sc, idx) => {
    const entry = audioBuffersMap && typeof audioBuffersMap.get === "function" ? audioBuffersMap.get(idx) : null;
    const audioSync = normalizeAudioSync(sc?.audioSync);
    const effRate = clamp((entry?.playbackRate || 1.0) * audioSync.playbackRate, 0.6, 1.6);
    const recommendedDurationSec = estimateRecommendedDurationSec(sc, entry?.buffer || null, effRate);
    const durationSec = resolveSceneDurationSec(sc, entry);
    const hasDurationOverride = Number.isFinite(Number(sc?.durationOverrideSec)) && Number(sc.durationOverrideSec) >= TIMELINE_LIMITS.minDurationSec;
    const transitionStyle = normalizeTransitionStyle(sc?.transitionStyle || sc?.animeBlueprint?.transitionStyle, sc?.phase);
    const tMeta = getTransitionMeta(transitionStyle);
    const rawTDur = Number(sc?.transitionDurationSec);
    const transitionDurationSec =
      transitionStyle === "cut"
        ? 0
        : Number.isFinite(rawTDur)
          ? Number(clamp(rawTDur, TIMELINE_LIMITS.minTransitionSec, TIMELINE_LIMITS.maxTransitionSec).toFixed(2))
          : tMeta.defaultDur;
    const phrases = Array.isArray(sc?.subtitlePhrases) && sc.subtitlePhrases.length
      ? sc.subtitlePhrases
      : parseSubtitleTextToPhrases(sc?.narration || "");

    const startSec = Number(cursor.toFixed(3));
    cursor += durationSec;
    const endSec = Number(cursor.toFixed(3));

    return {
      sceneIndex: idx,
      sceneNumber: idx + 1,
      phase: sc?.phase || "JADI",
      startSec,
      endSec,
      durationSec,
      recommendedDurationSec,
      hasDurationOverride,
      transitionStyle,
      transitionDurationSec,
      audioDurationSec: entry?.buffer?.duration ? Number((entry.buffer.duration / effRate).toFixed(2)) : null,
      hasAudioBuffer: Boolean(entry?.buffer),
      audioSync,
      effectivePlaybackRate: Number(effRate.toFixed(3)),
      subtitlePhrases: phrases,
      subtitleCount: phrases.length,
      cameraShot3d: sc?.visual?.stage3d?.cameraShot || "medium_shot",
      cameraMotion2d: sc?.animeBlueprint?.cameraMotion2d || "slow_push_in",
      workerAction: sc?.visual?.workerAction || "inspect"
    };
  });

  return {
    totalDurationSec: Number(cursor.toFixed(3)),
    spans
  };
}

/**
 * Resolves exact scene, local elapsed time, phrase index & transition state for any global playhead timestamp.
 */
export function locatePlayheadInTimeline(spans = [], playheadSec = 0) {
  if (!Array.isArray(spans) || !spans.length) {
    return {
      sceneIndex: 0,
      sceneElapsedSec: 0,
      sceneDurationSec: 4.0,
      progress: 0,
      phraseIndex: 0,
      inTransition: false,
      transitionProgress: 1,
      transitionStyle: "cut"
    };
  }
  const total = spans[spans.length - 1].endSec || 0.1;
  const clampedT = clamp(Number.isFinite(playheadSec) ? playheadSec : 0, 0, total);
  let active = spans[spans.length - 1];
  for (let i = 0; i < spans.length; i++) {
    if (clampedT < spans[i].endSec || i === spans.length - 1) {
      active = spans[i];
      break;
    }
  }
  const sceneElapsedSec = Number(clamp(clampedT - active.startSec, 0, active.durationSec).toFixed(4));
  const progress = active.durationSec > 0 ? clamp(sceneElapsedSec / active.durationSec, 0, 1) : 0;

  // Phrase lookup weighted identically to computeSubtitlePhraseAtTime
  const phrases = active.subtitlePhrases || [];
  let phraseIndex = 0;
  if (phrases.length > 1) {
    const weights = phrases.map((ph) => Math.max(5, ph.map((t) => t.text || "").join(" ").length));
    const totalW = weights.reduce((a, b) => a + b, 0) || 1;
    let accum = 0;
    for (let i = 0; i < phrases.length; i++) {
      accum += weights[i] / totalW;
      if (progress <= accum) {
        phraseIndex = i;
        break;
      }
      phraseIndex = phrases.length - 1;
    }
  }

  const inTransition =
    active.sceneIndex > 0 &&
    active.transitionStyle !== "cut" &&
    active.transitionDurationSec > 0 &&
    sceneElapsedSec < active.transitionDurationSec;
  const transitionProgress = inTransition
    ? clamp(sceneElapsedSec / Math.max(0.05, active.transitionDurationSec), 0, 1)
    : 1;

  return {
    sceneIndex: active.sceneIndex,
    sceneElapsedSec,
    sceneDurationSec: active.durationSec,
    progress: Number(progress.toFixed(4)),
    phraseIndex,
    inTransition,
    transitionProgress: Number(transitionProgress.toFixed(4)),
    transitionStyle: active.transitionStyle,
    transitionDurationSec: active.transitionDurationSec
  };
}

/**
 * Extracts real per-bin PCM amplitude peaks from an AudioBuffer (WeakMap-cached),
 * or returns an explicitly-labeled script-estimated cadence when audio has not been recorded yet.
 */
export function extractWaveformPeaks(audioBuffer = null, barCount = 36, fallbackText = "") {
  const nBars = Math.max(8, Math.min(96, Math.round(barCount)));
  if (audioBuffer && typeof audioBuffer.getChannelData === "function") {
    const cached = waveformCache.get(audioBuffer);
    if (cached && cached.peaks.length === nBars) return cached;
    const ch = audioBuffer.getChannelData(0);
    const len = ch.length || 0;
    if (len > 0) {
      const peaks = new Array(nBars);
      const step = Math.max(1, Math.floor(len / nBars));
      let maxVal = 0.001;
      for (let b = 0; b < nBars; b++) {
        const s = b * step;
        const e = Math.min(len, s + step);
        let peak = 0;
        const stride = Math.max(1, Math.floor((e - s) / 160));
        for (let i = s; i < e; i += stride) {
          const a = Math.abs(ch[i]);
          if (a > peak) peak = a;
        }
        peaks[b] = peak;
        if (peak > maxVal) maxVal = peak;
      }
      const norm = peaks.map((p) => Number(clamp(p / maxVal, 0.04, 1.0).toFixed(3)));
      const res = { peaks: norm, source: "audio_buffer_pcm" };
      waveformCache.set(audioBuffer, res);
      return res;
    }
  }

  // Deterministic cadence preview derived from text characters (honestly labeled script_estimated!)
  const txt = String(fallbackText || "narasi").replace(/\[([^\]]+)\]/g, "$1");
  const peaks = [];
  for (let b = 0; b < nBars; b++) {
    const chIdx = Math.floor((b / nBars) * txt.length);
    const c = txt[chIdx] || " ";
    if (/[.,!?;:]/.test(c)) peaks.push(0.10);
    else if (/\s/.test(c)) peaks.push(0.22);
    else if (/[aiueo]/i.test(c)) peaks.push(Number((0.58 + ((b * 17) % 10) * 0.035).toFixed(3)));
    else peaks.push(Number((0.36 + ((b * 11) % 8) * 0.03).toFixed(3)));
  }
  return { peaks, source: "script_estimated" };
}

function remapIndexedMap(map, indexOrder) {
  if (!map || typeof map.get !== "function") return;
  const snapshot = new Map();
  for (const [k, v] of map.entries()) snapshot.set(k, v);
  map.clear();
  indexOrder.forEach((oldIdx, newIdx) => {
    if (oldIdx !== null && snapshot.has(oldIdx)) {
      map.set(newIdx, snapshot.get(oldIdx));
    }
  });
}

/**
 * Safely reorders scenes AND keeps sceneAudioBuffers + sceneVideoClips locked to their moved scenes!
 */
export function reorderScenesInScript(script, fromIndex, toIndex, { sceneAudioBuffers = null, sceneVideoClips = null } = {}) {
  if (!script?.scenes?.length) return { ok: false, activeIndex: 0 };
  const n = script.scenes.length;
  const from = Math.max(0, Math.min(n - 1, Math.round(fromIndex)));
  const to = Math.max(0, Math.min(n - 1, Math.round(toIndex)));
  if (from === to) return { ok: true, activeIndex: to };

  const order = Array.from({ length: n }, (_, i) => i);
  const [movedIdx] = order.splice(from, 1);
  order.splice(to, 0, movedIdx);

  const [movedScene] = script.scenes.splice(from, 1);
  script.scenes.splice(to, 0, movedScene);
  script.scenes.forEach((sc, i) => {
    sc.sceneNumber = i + 1;
  });

  remapIndexedMap(sceneAudioBuffers, order);
  remapIndexedMap(sceneVideoClips, order);
  return { ok: true, activeIndex: to, order };
}

/**
 * Safely duplicates a scene right after `index`, preserving audio & video maps cleanly.
 */
export function duplicateSceneInScript(script, index, { sceneAudioBuffers = null, sceneVideoClips = null } = {}) {
  if (!script?.scenes?.length) return { ok: false, activeIndex: 0 };
  const n = script.scenes.length;
  const srcIdx = Math.max(0, Math.min(n - 1, Math.round(index)));
  const clone = JSON.parse(JSON.stringify(script.scenes[srcIdx]));
  clone.componentLabel = clone.componentLabel ? `${clone.componentLabel} (Copy)` : `SCENE #${srcIdx + 2}`;

  const order = Array.from({ length: n }, (_, i) => i);
  order.splice(srcIdx + 1, 0, srcIdx); // Duplicate inherits audio reference cleanly until re-recorded
  script.scenes.splice(srcIdx + 1, 0, clone);
  script.scenes.forEach((sc, i) => {
    sc.sceneNumber = i + 1;
  });

  remapIndexedMap(sceneAudioBuffers, order);
  remapIndexedMap(sceneVideoClips, order);
  return { ok: true, activeIndex: srcIdx + 1 };
}

/**
 * Safely deletes a scene (always keeps >= 1 scene) and remaps audio/video maps cleanly.
 */
export function deleteSceneFromScript(script, index, { sceneAudioBuffers = null, sceneVideoClips = null } = {}) {
  if (!script?.scenes?.length || script.scenes.length <= 1) return { ok: false, activeIndex: 0 };
  const n = script.scenes.length;
  const delIdx = Math.max(0, Math.min(n - 1, Math.round(index)));
  const order = Array.from({ length: n }, (_, i) => i);
  order.splice(delIdx, 1);

  script.scenes.splice(delIdx, 1);
  script.scenes.forEach((sc, i) => {
    sc.sceneNumber = i + 1;
  });

  remapIndexedMap(sceneAudioBuffers, order);
  remapIndexedMap(sceneVideoClips, order);
  return { ok: true, activeIndex: Math.min(delIdx, script.scenes.length - 1) };
}

/**
 * Applies manual creative control edits onto a scene cleanly & marks manual override without locking future AI resets.
 */
export function updateSceneCreativeProps(scene, patch = {}, { sceneIndex = 0, presenterController = null } = {}) {
  if (!scene || typeof scene !== "object") return null;
  const p = patch && typeof patch === "object" ? patch : {};
  if (!scene.timeline || typeof scene.timeline !== "object") scene.timeline = {};

  if (p.durationOverrideSec === null || p.durationOverrideSec === "auto") {
    delete scene.durationOverrideSec;
  } else if (Number.isFinite(Number(p.durationOverrideSec))) {
    scene.durationOverrideSec = Number(
      clamp(Number(p.durationOverrideSec), TIMELINE_LIMITS.minDurationSec, TIMELINE_LIMITS.maxDurationSec).toFixed(2)
    );
  }

  if (typeof p.componentLabel === "string") {
    scene.componentLabel = p.componentLabel.slice(0, 60);
  }

  if (typeof p.narration === "string") {
    scene.narration = p.narration;
    scene.plainNarration = p.narration.replace(/\[([^\]]+)\]/g, "$1");
    scene.subtitlePhrases = parseSubtitleTextToPhrases(p.narration, scene.highlightWords || []);
  }

  if (typeof p.subtitleText === "string") {
    scene.subtitleOverrideText = p.subtitleText;
    scene.subtitlePhrases = parseSubtitleTextToPhrases(p.subtitleText, scene.highlightWords || []);
  }

  if (typeof p.subtitleVisible === "boolean") {
    scene.subtitleVisible = p.subtitleVisible;
  }

  if (Number.isFinite(Number(p.subtitleOffsetY))) {
    scene.subtitleOffsetY = Math.round(clamp(Number(p.subtitleOffsetY), -160, 48));
  }

  if (typeof p.cameraShot === "string" && p.cameraShot) {
    if (!scene.visual) scene.visual = {};
    if (!scene.visual.stage3d) scene.visual.stage3d = {};
    scene.visual.stage3d.cameraShot = p.cameraShot;
  }

  if (typeof p.cameraMotion2d === "string" && p.cameraMotion2d) {
    if (!scene.animeBlueprint) scene.animeBlueprint = {};
    scene.animeBlueprint.cameraMotion2d = p.cameraMotion2d;
  }

  if (typeof p.workerAction === "string" && p.workerAction) {
    if (!scene.visual) scene.visual = {};
    scene.visual.workerAction = p.workerAction;
    if (scene.animationPlan?.motionInstructions) {
      const actMap = {
        walk: "walk_approach",
        run: "run_urgent",
        drink: "pickup_drink",
        lift_two_hands: "lift_two_hands",
        push: "push_slide",
        squat: "squat_hold",
        handoff: "character_handoff",
        panic: "panic_recoil",
        celebrate: "celebrate_victory",
        point: "explain_present",
        build: "operate_build",
        inspect: "inspect_observe"
      };
      scene.animationPlan.motionInstructions.activity = actMap[p.workerAction] || "inspect_observe";
    }
  }

  if (p.motionOverrides && typeof p.motionOverrides === "object") {
    const prev = scene.motionOverrides && typeof scene.motionOverrides === "object" ? scene.motionOverrides : {};
    const next = { ...prev, ...p.motionOverrides };
    scene.motionOverrides = {
      intent: next.intent && ACTING_INTENTS.includes(next.intent) ? next.intent : undefined,
      gestureLayer: next.gestureLayer && ACTING_GESTURE_LAYERS.includes(next.gestureLayer) ? next.gestureLayer : "auto",
      gazeMode: next.gazeMode && ACTING_GAZE_MODES.includes(next.gazeMode) ? next.gazeMode : "auto",
      variationSeed: Number.isFinite(Number(next.variationSeed)) ? Number(next.variationSeed) : prev.variationSeed,
      locked: typeof next.locked === "boolean" ? next.locked : true
    };
    if (scene.animationPlan?.motionInstructions) {
      scene.animationPlan.motionInstructions.dialogueActingPlan = buildDialogueActingPlan(scene, {
        activity: scene.animationPlan.motionInstructions.activity,
        sceneIndex
      });
    }
  }

  if (p.cameraOverrides && typeof p.cameraOverrides === "object") {
    const prevCam = scene.cameraOverrides && typeof scene.cameraOverrides === "object" ? scene.cameraOverrides : {};
    const nextCam = { ...prevCam, ...p.cameraOverrides };
    scene.cameraOverrides = {
      movement:
        nextCam.movement && STORYTELLING_MOVEMENTS.includes(nextCam.movement)
          ? nextCam.movement
          : prevCam.movement || "auto",
      focusTarget: typeof nextCam.focusTarget === "string" ? nextCam.focusTarget : prevCam.focusTarget || "auto",
      locked: typeof nextCam.locked === "boolean" ? nextCam.locked : true
    };
  }

  if (typeof p.transitionStyle === "string") {
    scene.transitionStyle = normalizeTransitionStyle(p.transitionStyle, scene.phase);
    if (scene.animeBlueprint) {
      scene.animeBlueprint.transitionStyle = scene.transitionStyle === "cut" ? "whip_cut" : scene.transitionStyle;
    }
  }

  if (Number.isFinite(Number(p.transitionDurationSec))) {
    scene.transitionDurationSec = Number(
      clamp(Number(p.transitionDurationSec), TIMELINE_LIMITS.minTransitionSec, TIMELINE_LIMITS.maxTransitionSec).toFixed(2)
    );
  }

  if (p.audioSync && typeof p.audioSync === "object") {
    scene.audioSync = normalizeAudioSync({ ...(scene.audioSync || {}), ...p.audioSync });
  }

  if (p.presenter && typeof p.presenter === "object") {
    if (presenterController && typeof presenterController.updateScenePresenter === "function") {
      presenterController.updateScenePresenter(scene, p.presenter);
    } else {
      const base = inferAiScenePresenter(scene, sceneIndex);
      const merged = { ...base, ...(scene.presenter || {}), ...p.presenter };
      const placement = normalizePlacement(merged.placement, base.placement, false);
      const expression = normalizeExpression(merged.expression, base.expression, false);
      scene.presenter = {
        visible: placement === "hidden" ? false : merged.visible !== false,
        placement,
        scale: normalizeScale(merged.scale, base.scale),
        expression,
        gesture: normalizeGesture(merged.gesture, base.gesture),
        showFocusPointer: Boolean(merged.showFocusPointer),
        focusTargetLabel: String(merged.focusTargetLabel || base.focusTargetLabel || "").trim().slice(0, 28)
      };
      scene.mcPlacement = placement === "right" ? "presenter-right" : "presenter-left";
      scene.mcPose = expression === "shock" || expression === "smirk" ? "sarcastic" : expression;
    }
  }

  scene.timeline.manualEdited = true;
  return scene;
}

/**
 * AI Automated Timeline Arranger — generates smart durations, anti-monotony cameras,
 * transitions, Maou presenter choreography, and synced subtitles from script without locking manual edits!
 */
export function buildAiTimelinePlan(script, { audioBuffersMap = null, respectManualOverrides = false } = {}) {
  if (!script?.scenes?.length) return { ok: false, updatedCount: 0 };

  const phaseShots = {
    HOOK: ["wide_establishing", "medium_shot"],
    TAPI: ["low_angle_hazard", "closeup_drama", "side_inspection"],
    JADI: ["orbit_inspect", "tracking_shot", "side_inspection", "medium_shot"],
    CLIMAX: ["hero_climax_push", "closeup_drama"]
  };
  const phase2dMotions = {
    HOOK: "slow_push_in",
    TAPI: "dutch_shibuya_shake",
    JADI: "pan_left_to_right",
    CLIMAX: "crash_zoom_impact"
  };

  let prevShot = "";
  let updatedCount = 0;
  const storyboard = planCinematicStoryboard(script.scenes, { respectManualOverrides });

  script.scenes.forEach((sc, idx) => {
    if (respectManualOverrides && (sc.timeline?.manualEdited || sc.motionOverrides?.locked || sc.cameraOverrides?.locked)) return;
    const sbEntry = storyboard.scenes[idx] || null;
    const phase = String(sc.phase || (idx === 0 ? "HOOK" : idx === script.scenes.length - 1 ? "CLIMAX" : "JADI")).toUpperCase();
    const entry = audioBuffersMap && typeof audioBuffersMap.get === "function" ? audioBuffersMap.get(idx) : null;
    const recDur = estimateRecommendedDurationSec(sc, entry?.buffer || null, entry?.playbackRate || 1.0);

    // Clear manual duration override when user explicitly triggers AI auto-arrange
    delete sc.durationOverrideSec;

    // Anti-monotony contrasting 3D shot selection (respects manual camera lock when present!)
    const candidates = phaseShots[phase] || phaseShots.JADI;
    const chosenShot =
      sc.cameraOverrides?.locked && sc.visual?.stage3d?.cameraShot
        ? sc.visual.stage3d.cameraShot
        : sbEntry?.shotType && sbEntry.shotType !== prevShot
          ? sbEntry.shotType
          : candidates.find((s) => s !== prevShot) || candidates[idx % candidates.length];
    prevShot = chosenShot;
    if (!sc.visual) sc.visual = {};
    if (!sc.visual.stage3d) sc.visual.stage3d = {};
    sc.visual.stage3d.cameraShot = chosenShot;
    if (!sc.cameraOverrides?.locked && sbEntry) {
      sc.cameraDirection = {
        shotType: chosenShot,
        movement: sbEntry.movement,
        focusTarget: sbEntry.focusTarget,
        maouRole: sbEntry.maouRole?.role || "point_detail",
        continuityPreserved: true
      };
    }

    if (sc.animeBlueprint && typeof sc.animeBlueprint === "object") {
      sc.animeBlueprint.cameraMotion2d = phase2dMotions[phase] || "slow_push_in";
    }

    // Phase-synced transitions
    const trans = idx === 0 ? "cut" : phase === "CLIMAX" ? "flash_gold" : phase === "TAPI" ? "whip_cut" : "slide_left";
    sc.transitionStyle = trans;
    sc.transitionDurationSec = getTransitionMeta(trans).defaultDur;

    // Smart AI Maou Presenter suggestion per scene (keeps manual editing completely unlocked!)
    const freshScene = { ...sc };
    delete freshScene.presenter;
    sc.presenter = inferAiScenePresenter(freshScene, idx);
    sc.mcPlacement = sc.presenter.placement === "right" ? "presenter-right" : "presenter-left";

    // Re-sync subtitle phrases cleanly
    sc.plainNarration = String(sc.narration || "").replace(/\[([^\]]+)\]/g, "$1");
    sc.subtitlePhrases = parseSubtitleTextToPhrases(sc.narration || "", sc.highlightWords || []);
    sc.audioSync = normalizeAudioSync(sc.audioSync || {});

    // Phase 2 Motion Intelligence plan (preserves locked manual overrides!)
    if (!sc.motionOverrides?.locked) {
      sc.dialogueActingPlan = buildDialogueActingPlan(sc, {
        sceneIndex: idx,
        totalScenes: script.scenes.length
      });
    }

    sc.timeline = {
      ...(sc.timeline || {}),
      recommendedDurationSec: recDur,
      aiArrangedAt: new Date().toISOString(),
      manualEdited: Boolean(sc.motionOverrides?.locked)
    };
    updatedCount++;
  });

  const computed = computeTimelineSpans(script.scenes, audioBuffersMap);
  return { ok: true, updatedCount, ...computed };
}

/**
 * Unified Scene Transition Effect Renderer for BOTH 3D and 2D stages
 * during real-time playhead scrubbing AND deterministic 30 FPS MP4 export!
 */
export function drawSceneTransitionEffect(
  ctx,
  {
    canvasW = 540,
    canvasH = 960,
    transitionStyle = "cut",
    sceneElapsedSec = 0,
    transitionDurationSec = 0.25,
    sceneIndex = 0
  } = {}
) {
  if (!ctx || sceneIndex <= 0 || transitionStyle === "cut" || transitionDurationSec <= 0.01) return false;
  if (sceneElapsedSec < 0 || sceneElapsedSec >= transitionDurationSec) return false;

  const p = clamp(sceneElapsedSec / transitionDurationSec, 0, 1);
  const easeOut = 1 - Math.pow(1 - p, 3);
  const inv = 1 - easeOut;

  ctx.save();
  if (transitionStyle === "fade_black") {
    ctx.fillStyle = `rgba(9, 10, 15, ${(inv * 0.96).toFixed(3)})`;
    ctx.fillRect(0, 0, canvasW, canvasH);
  } else if (transitionStyle === "whip_cut") {
    // Sleek crimson/obsidian kinetic horizontal swipe flash
    const wipeW = Math.round(canvasW * inv * 0.42);
    const grad = ctx.createLinearGradient(0, 0, Math.max(12, wipeW), 0);
    grad.addColorStop(0, "rgba(9, 10, 15, 0.92)");
    grad.addColorStop(0.75, "rgba(225, 29, 72, 0.55)");
    grad.addColorStop(1, "rgba(225, 29, 72, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.strokeStyle = `rgba(251, 191, 36, ${(inv * 0.7).toFixed(3)})`;
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const ly = canvasH * (0.14 + i * 0.14);
      ctx.beginPath();
      ctx.moveTo(0, ly);
      ctx.lineTo(canvasW * inv * 0.85, ly);
      ctx.stroke();
    }
  } else if (transitionStyle === "zoom_punch") {
    const cx = canvasW * 0.5;
    const cy = canvasH * 0.5;
    const maxR = Math.hypot(cx, cy);
    const rGrad = ctx.createRadialGradient(cx, cy, maxR * (0.25 + easeOut * 0.65), cx, cy, maxR);
    rGrad.addColorStop(0, "rgba(225, 29, 72, 0)");
    rGrad.addColorStop(0.7, `rgba(225, 29, 72, ${(inv * 0.34).toFixed(3)})`);
    rGrad.addColorStop(1, `rgba(9, 10, 15, ${(inv * 0.82).toFixed(3)})`);
    ctx.fillStyle = rGrad;
    ctx.fillRect(0, 0, canvasW, canvasH);
  } else if (transitionStyle === "slide_left") {
    const curtainX = Math.round(canvasW * easeOut);
    ctx.fillStyle = "#090a0f";
    ctx.fillRect(curtainX, 0, canvasW - curtainX, canvasH);
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(Math.max(0, curtainX - 4), 0, 4, canvasH);
  } else if (transitionStyle === "flash_gold") {
    const flashAlpha = Math.sin((1 - p) * Math.PI * 0.5) * 0.72;
    ctx.fillStyle = `rgba(254, 240, 138, ${flashAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, canvasW, canvasH);
  }
  ctx.restore();
  return true;
}
