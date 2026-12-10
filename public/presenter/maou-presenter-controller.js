// MaouEdu Sprint 2 — AI Virtual Presenter Maou Controller (Modular, Zero-Circular-Import)
// Strictly preserves Maou Vaelen (MC Raja Iblis / mc_default.jpg) visual identity, obsidian/crimson/gold palette,
// and Sprint 1 Real Audio-Driven Viseme Lip-Sync across 2D MAPPA, 3D SkinnedMesh, and 9:16 / 1:1 / 16:9 exports.

import { evaluateAudioDrivenViseme } from "../animation-core/viseme-lipsync.js";
import { resolveMaouSceneLightingHarmony } from "../animation-core/cinematic-rendering-engine.js";

export const PRESENTER_MODES = Object.freeze(["with_presenter", "without_presenter", "per_scene"]);
export const PRESENTER_PLACEMENTS = Object.freeze(["left", "right", "bottom_center", "pip", "hidden"]);
export const PRESENTER_EXPRESSIONS = Object.freeze(["smirk", "explaining", "serious", "shock", "eureka", "thinking"]);
export const PRESENTER_GESTURES = Object.freeze([
  "auto",
  "idle_breathe",
  "explain_point",
  "emphasize_hand",
  "lean_inspect",
  "shock_recoil",
  "eureka_rise",
  "thinking_tilt"
]);

export const PRESENTER_SCALE_RANGE = Object.freeze({
  min: 0.55,
  max: 1.45,
  default: 1.0
});

// All 6 expressions stay strictly locked to canonical mc_default.jpg poses (ZERO identity drift!)
export const EXPRESSION_PROFILES = Object.freeze({
  smirk: Object.freeze({
    id: "smirk",
    label: "Smirk (Khas Maou)",
    poseKey: "pose_default_smirk",
    visemeEmotion: "sarcastic",
    defaultGesture: "idle_breathe",
    auraInner: "rgba(225, 29, 72, 0.34)",
    auraOuter: "rgba(136, 19, 55, 0.13)",
    accentHex: "#e11d48",
    pointerHex: "#fbbf24",
    badgeText: "😏 DASAR MANUSIA...",
    showPointerByDefault: false
  }),
  explaining: Object.freeze({
    id: "explaining",
    label: "Explaining (Menjelaskan)",
    poseKey: "pose_explaining",
    visemeEmotion: "explaining",
    defaultGesture: "explain_point",
    auraInner: "rgba(245, 158, 11, 0.30)",
    auraOuter: "rgba(180, 83, 9, 0.10)",
    accentHex: "#f59e0b",
    pointerHex: "#fbbf24",
    badgeText: "",
    showPointerByDefault: true
  }),
  serious: Object.freeze({
    id: "serious",
    label: "Serious (Tegas)",
    poseKey: "pose_default_smirk",
    visemeEmotion: "neutral",
    defaultGesture: "emphasize_hand",
    auraInner: "rgba(190, 18, 60, 0.30)",
    auraOuter: "rgba(15, 23, 42, 0.24)",
    accentHex: "#fb7185",
    pointerHex: "#f43f5e",
    badgeText: "⚔️ PERHATIKAN!",
    showPointerByDefault: true
  }),
  shock: Object.freeze({
    id: "shock",
    label: "Shock (Kaget/Bahaya)",
    poseKey: "pose_shock_panic",
    visemeEmotion: "panic",
    defaultGesture: "shock_recoil",
    auraInner: "rgba(244, 63, 94, 0.42)",
    auraOuter: "rgba(136, 19, 55, 0.18)",
    accentHex: "#f43f5e",
    pointerHex: "#fb7185",
    badgeText: "⚠️ BAHAYA!",
    showPointerByDefault: false
  }),
  eureka: Object.freeze({
    id: "eureka",
    label: "Eureka (Klimaks/Solusi)",
    poseKey: "pose_climax_domain",
    visemeEmotion: "eureka",
    defaultGesture: "eureka_rise",
    auraInner: "rgba(251, 191, 36, 0.40)",
    auraOuter: "rgba(245, 158, 11, 0.14)",
    accentHex: "#fde047",
    pointerHex: "#fde047",
    badgeText: "👑 VONIS PENGUASA",
    showPointerByDefault: true
  }),
  thinking: Object.freeze({
    id: "thinking",
    label: "Thinking (Analisis)",
    poseKey: "pose_default_smirk",
    visemeEmotion: "neutral",
    defaultGesture: "thinking_tilt",
    auraInner: "rgba(139, 92, 246, 0.28)",
    auraOuter: "rgba(245, 158, 11, 0.10)",
    accentHex: "#a78bfa",
    pointerHex: "#c084fc",
    badgeText: "🤔 MENARIK...",
    showPointerByDefault: true
  })
});

export const DEFAULT_PRESENTER_CONFIG = Object.freeze({
  mode: "without_presenter", // clean_cinematic default; manual "with_presenter" | "per_scene" preserved
  placement: "auto", // "auto" | "left" | "right" | "bottom_center" | "pip" | "hidden"
  scale: 1.0,
  expression: "auto", // "auto" | 6 PRESENTER_EXPRESSIONS
  gesture: "auto", // "auto" | PRESENTER_GESTURES
  showFocusPointer: false
});

const STORAGE_KEY = "maou_presenter_config_v1";

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function normalizeScale(rawScale, fallback = PRESENTER_SCALE_RANGE.default) {
  const n = Number(rawScale);
  if (!Number.isFinite(n)) return fallback;
  return Number(clamp(n, PRESENTER_SCALE_RANGE.min, PRESENTER_SCALE_RANGE.max).toFixed(2));
}

export function normalizePlacement(rawPlacement, fallback = "left", allowAuto = false) {
  const raw = String(rawPlacement || "").trim().toLowerCase();
  if (allowAuto && raw === "auto") return "auto";
  if (raw === "presenter-left") return "left";
  if (raw === "presenter-right") return "right";
  if (raw === "center" || raw === "bottom-center") return "bottom_center";
  if (raw === "picture-in-picture" || raw === "picture_in_picture") return "pip";
  if (PRESENTER_PLACEMENTS.includes(raw)) return raw;
  return fallback;
}

export function normalizeExpression(rawExpr, fallback = "explaining", allowAuto = false) {
  const raw = String(rawExpr || "").trim().toLowerCase();
  if (allowAuto && raw === "auto") return "auto";
  if (raw === "sarcastic" || raw === "default") return "smirk";
  if (raw === "panic" || raw === "shock_panic") return "shock";
  if (raw === "climax" || raw === "happy") return "eureka";
  if (raw === "explain" || raw === "point") return "explaining";
  if (raw === "think" || raw === "analyze") return "thinking";
  if (PRESENTER_EXPRESSIONS.includes(raw)) return raw;
  return fallback;
}

export function normalizeGesture(rawGesture, fallback = "auto") {
  const raw = String(rawGesture || "").trim().toLowerCase();
  if (PRESENTER_GESTURES.includes(raw)) return raw;
  return fallback;
}

export function normalizePresenterConfig(raw = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  const mode = PRESENTER_MODES.includes(src.mode) ? src.mode : DEFAULT_PRESENTER_CONFIG.mode;
  return {
    mode,
    placement: normalizePlacement(src.placement, "auto", true),
    scale: normalizeScale(src.scale, DEFAULT_PRESENTER_CONFIG.scale),
    expression: normalizeExpression(src.expression, "auto", true),
    gesture: normalizeGesture(src.gesture, "auto"),
    showFocusPointer: src.showFocusPointer !== false
  };
}

/**
 * Infers intelligent AI-automated per-scene Maou presenter defaults from phase, narration & legacy mcPose/mcPlacement.
 * Backward compatible with legacy scripts that have NO `scene.presenter` field!
 */
export function inferAiScenePresenter(scene = {}, sceneIndex = 0) {
  const phase = String(scene?.phase || "HOOK").toUpperCase();
  const narration = String(scene?.plainNarration || scene?.narration || "").toLowerCase();
  const mcPose = String(scene?.mcPose || "").toLowerCase();
  const existing = scene?.presenter && typeof scene.presenter === "object" ? scene.presenter : null;

  let expression = "smirk";
  if (existing?.expression && PRESENTER_EXPRESSIONS.includes(existing.expression)) {
    expression = existing.expression;
  } else if (/\b(kenapa|mengapa|bagaimana|apa jadinya|coba bayangkan|pernah mikir|pikirkan)\b/i.test(narration)) {
    expression = "thinking";
  } else if (phase === "TAPI") {
    expression = /\b(bahaya|meledak|bocor|gagal|panik|fatal|rusak|alarm|mati)\b/i.test(narration)
      ? "shock"
      : "serious";
  } else if (phase === "CLIMAX" || mcPose === "eureka") {
    expression = "eureka";
  } else if (phase === "JADI" || mcPose === "explaining") {
    expression = "explaining";
  } else if (mcPose === "sarcastic") {
    expression = "smirk";
  } else if (sceneIndex > 0) {
    expression = "explaining";
  }

  const profile = EXPRESSION_PROFILES[expression] || EXPRESSION_PROFILES.explaining;
  const legacyPlace = normalizePlacement(scene?.mcPlacement, phase === "TAPI" ? "right" : "left", false);
  const placement = existing?.placement
    ? normalizePlacement(existing.placement, legacyPlace, false)
    : phase === "CLIMAX" && scene?.visual?.heroObject === "none"
      ? "bottom_center"
      : legacyPlace;

  const gesture =
    existing?.gesture && existing.gesture !== "auto"
      ? normalizeGesture(existing.gesture, profile.defaultGesture)
      : profile.defaultGesture;

  const visible =
    typeof existing?.visible === "boolean"
      ? existing.visible && placement !== "hidden"
      : placement !== "hidden";

  const showFocusPointer =
    typeof existing?.showFocusPointer === "boolean"
      ? existing.showFocusPointer
      : Boolean(profile.showPointerByDefault || phase === "JADI");

  return {
    visible,
    placement,
    scale: normalizeScale(existing?.scale, 1.0),
    expression,
    gesture,
    showFocusPointer,
    focusTargetLabel: String(existing?.focusTargetLabel || scene?.componentLabel || "").trim().slice(0, 28)
  };
}

/**
 * Resolves the authoritative presenter state for a single scene by combining:
 *  - Global presenter config (`with_presenter` | `without_presenter` | `per_scene`)
 *  - Legacy `#toggleMcOverlay` checkbox (backward compatibility)
 *  - Per-scene manual overrides or AI-inferred `scene.presenter`
 */
export function resolveScenePresenterState(globalConfig = DEFAULT_PRESENTER_CONFIG, scene = {}, context = {}) {
  const cfg = normalizePresenterConfig(globalConfig);
  const aiScene = inferAiScenePresenter(scene, context.sceneIndex || 0);
  const legacyToggle = context.legacyToggleChecked !== undefined ? Boolean(context.legacyToggleChecked) : true;

  // Explicit mode: WITHOUT PRESENTER -> always hidden across 2D & 3D!
  if (cfg.mode === "without_presenter" || (!legacyToggle && cfg.mode !== "per_scene")) {
    const profile = EXPRESSION_PROFILES[aiScene.expression] || EXPRESSION_PROFILES.smirk;
    return {
      mode: cfg.mode,
      visible: false,
      placement: "hidden",
      scale: cfg.scale,
      expression: aiScene.expression,
      gesture: aiScene.gesture,
      poseKey: profile.poseKey,
      visemeEmotion: profile.visemeEmotion,
      profile,
      showFocusPointer: false,
      focusTargetLabel: aiScene.focusTargetLabel
    };
  }

  let visible = true;
  let placement = aiScene.placement;
  let scale = aiScene.scale;
  let expression = aiScene.expression;
  let gesture = aiScene.gesture;
  let showFocusPointer = cfg.showFocusPointer && aiScene.showFocusPointer;

  if (cfg.mode === "per_scene") {
    const sp = scene?.presenter && typeof scene.presenter === "object" ? scene.presenter : aiScene;
    placement = normalizePlacement(sp.placement, aiScene.placement, false);
    visible = sp.visible !== false && placement !== "hidden";
    scale = normalizeScale(sp.scale, cfg.scale);
    expression = normalizeExpression(sp.expression, aiScene.expression, false);
    const exprProf = EXPRESSION_PROFILES[expression] || EXPRESSION_PROFILES.explaining;
    gesture =
      sp.gesture && sp.gesture !== "auto"
        ? normalizeGesture(sp.gesture, exprProf.defaultGesture)
        : exprProf.defaultGesture;
    showFocusPointer =
      visible &&
      cfg.showFocusPointer &&
      (typeof sp.showFocusPointer === "boolean" ? sp.showFocusPointer : exprProf.showPointerByDefault);
  } else {
    // mode === "with_presenter": global controls override when set away from "auto"
    placement = cfg.placement === "auto" ? aiScene.placement : normalizePlacement(cfg.placement, aiScene.placement, false);
    if (placement === "hidden") visible = false;
    scale = normalizeScale(cfg.scale, 1.0);
    expression = cfg.expression === "auto" ? aiScene.expression : normalizeExpression(cfg.expression, aiScene.expression, false);
    const exprProf = EXPRESSION_PROFILES[expression] || EXPRESSION_PROFILES.explaining;
    gesture =
      cfg.gesture === "auto"
        ? exprProf.defaultGesture
        : normalizeGesture(cfg.gesture, exprProf.defaultGesture);
    showFocusPointer = visible && cfg.showFocusPointer && (cfg.expression !== "auto" ? exprProf.showPointerByDefault || gesture === "explain_point" : aiScene.showFocusPointer || gesture === "explain_point");
  }

  const profile = EXPRESSION_PROFILES[expression] || EXPRESSION_PROFILES.explaining;
  return {
    mode: cfg.mode,
    visible,
    placement: visible ? placement : "hidden",
    scale,
    expression,
    gesture,
    poseKey: profile.poseKey,
    visemeEmotion: profile.visemeEmotion,
    profile,
    showFocusPointer: visible && placement !== "hidden" && showFocusPointer,
    focusTargetLabel: aiScene.focusTargetLabel
  };
}

/**
 * Evaluates natural head movement, breathing, gesture posture & focus-tracked gaze shifts.
 * Feeds directly into drawLiving2DAnimeHostCel() motionOpts so 2D & 3D share identical acting polish!
 */
export function evaluatePresenterGestureKinematics({
  gesture = "idle_breathe",
  expression = "explaining",
  placement = "left",
  tSec = 0,
  sceneElapsedSec = 0,
  voiceEnergy = 0,
  focusDirX = 0,
  focusDirY = 0
} = {}) {
  const step12 = Math.floor(tSec * 12) / 12;
  const v = clamp(voiceEnergy || 0, 0, 1);
  const sideBias = placement === "right" ? -1 : placement === "left" ? 1 : 0;

  // Natural continuous head & torso cadence (syllable nod + breathing sway — zero robotic loop!)
  const speechNodY = -v * (2.6 + Math.sin(step12 * 7.5) * 1.6);
  let offsetX = Math.sin(step12 * 1.25) * 3.2;
  let offsetY = Math.sin(step12 * 2.2) * 2.2 + speechNodY;
  let leanRad = Math.sin(step12 * 1.15) * 0.015 + Math.cos(step12 * 2.6) * 0.008 * v;
  let stretchY = 1.0 + v * 0.012;
  let gazeShiftX = clamp(focusDirX * 0.14, -0.16, 0.16);
  let gazeShiftY = clamp(focusDirY * 0.12, -0.14, 0.14);

  if (gesture === "explain_point") {
    const pulse = Math.sin(step12 * 3.6);
    offsetX += sideBias * (4.5 + v * 6.0 + pulse * 2.2);
    offsetY -= v * 3.5;
    leanRad += sideBias * (0.018 + v * 0.016);
    stretchY = 1.0 + v * 0.018;
  } else if (gesture === "emphasize_hand") {
    const beat = Math.abs(Math.sin(step12 * 4.8));
    offsetY += beat * v * 4.5 - 2.0;
    leanRad += Math.sin(step12 * 3.2) * 0.020 * (0.4 + v);
    stretchY = 1.0 + beat * v * 0.022;
  } else if (gesture === "lean_inspect") {
    const inspectEase = Math.min(1, sceneElapsedSec / 0.55);
    offsetX += sideBias * 10.0 * inspectEase;
    offsetY += 3.5 * inspectEase;
    leanRad += sideBias * 0.036 * inspectEase;
    stretchY = 0.992;
  } else if (gesture === "shock_recoil") {
    const recoil = Math.exp(-Math.max(0, sceneElapsedSec) * 3.8);
    offsetX -= sideBias * 16.0 * recoil + Math.sin(step12 * 20) * (1.8 + v * 1.4);
    offsetY -= 6.5 * recoil;
    leanRad -= sideBias * 0.042 * recoil;
    stretchY = 1.0 + recoil * 0.035;
  } else if (gesture === "eureka_rise") {
    const rise = Math.sin(Math.min(1, sceneElapsedSec / 0.45) * Math.PI * 0.5);
    offsetY -= 9.5 * rise + v * 4.0;
    leanRad += Math.sin(step12 * 2.4) * 0.018;
    stretchY = 1.018 + v * 0.018;
  } else if (gesture === "thinking_tilt") {
    const tiltEase = Math.min(1, sceneElapsedSec / 0.45);
    leanRad += (-0.046 + Math.sin(step12 * 1.1) * 0.010) * tiltEase;
    offsetY += 2.5 * tiltEase;
    gazeShiftX = 0.13;
    gazeShiftY = -0.14;
  }

  // Expression-specific subtle head posture seasoning
  if (expression === "serious") {
    leanRad *= 0.65;
    offsetY += 1.5;
  } else if (expression === "thinking") {
    gazeShiftX = 0.13;
    gazeShiftY = -0.14;
  }

  const squashX = 1.0 / Math.sqrt(clamp(stretchY, 0.90, 1.12));
  return {
    stretchY: Number(stretchY.toFixed(4)),
    squashX: Number(squashX.toFixed(4)),
    offsetX: Number(offsetX.toFixed(2)),
    offsetY: Number(offsetY.toFixed(2)),
    leanRad: Number(leanRad.toFixed(4)),
    gazeShiftX: Number(gazeShiftX.toFixed(3)),
    gazeShiftY: Number(gazeShiftY.toFixed(3))
  };
}

/**
 * Aspect-aware layout solver supporting 9:16, 1:1, and 16:9 across all 5 placements + scale!
 */
export function computePresenterLayoutRect({
  placement = "left",
  scale = 1.0,
  canvasW = 540,
  canvasH = 960,
  imgAspect = 1.333
} = {}) {
  const s = normalizeScale(scale, 1.0);
  const aspect = canvasW / Math.max(1, canvasH);
  const baseUnit = Math.min(canvasW, canvasH);

  if (placement === "hidden") {
    return { placement: "hidden", visible: false, hostX: 0, bottomY: 0, drawW: 0, drawH: 0, clipBottomY: canvasH };
  }

  if (placement === "pip") {
    const pipFraction = aspect > 1.25 ? 0.28 : aspect > 0.85 ? 0.25 : 0.27;
    const pipSize = Math.round(clamp(baseUnit * pipFraction * s, 96, Math.min(canvasW * 0.42, canvasH * 0.38)));
    const pad = Math.round(baseUnit * 0.032);
    const pipX = Math.round(canvasW - pipSize - pad);
    // Keep PiP neatly clear of top header cards and bottom subtitles in 9:16, 1:1 & 16:9
    const pipY = Math.round(
      aspect > 1.25
        ? canvasH * 0.50 - pipSize * 0.15
        : aspect > 0.85
          ? canvasH * 0.54
          : canvasH * 0.56
    );
    return {
      placement: "pip",
      visible: true,
      pipX,
      pipY: Math.min(canvasH - pipSize - Math.round(canvasH * 0.15), Math.max(pad, pipY)),
      pipSize,
      hostX: pipX + pipSize * 0.5,
      bottomY: pipY + pipSize,
      drawW: Math.round(pipSize * 1.48),
      drawH: Math.round(pipSize * 1.48 * imgAspect),
      clipBottomY: pipY + pipSize
    };
  }

  // Standard foreground placements: left | right | bottom_center
  const widthFactor = aspect > 1.25 ? 0.44 : aspect > 0.85 ? 0.35 : 0.44;
  const drawW = Math.round(clamp(baseUnit * widthFactor * s, baseUnit * 0.22, canvasW * 0.68));
  const drawH = Math.round(drawW * imgAspect);
  const bottomRatio = aspect > 1.25 ? 0.90 : aspect > 0.85 ? 0.865 : 0.855;
  const bottomY = Math.round(canvasH * bottomRatio);
  const clipBottomY = Math.round(canvasH * (bottomRatio - 0.01));

  let hostX;
  if (placement === "right") {
    hostX = Math.round(Math.min(canvasW - drawW * 0.34, canvasW - drawW * 0.44));
  } else if (placement === "bottom_center") {
    hostX = Math.round(canvasW * 0.50);
  } else {
    hostX = Math.round(Math.max(drawW * 0.34, drawW * 0.45));
  }

  return {
    placement,
    visible: true,
    hostX,
    bottomY,
    drawW,
    drawH,
    clipBottomY
  };
}

/**
 * Calibrated anime micro-overlays for all 6 expressions on top of Maou's canonical pose artwork.
 * Never alters Maou's core facial identity or locks out Sprint 1 viseme lip-sync!
 */
export function drawExpressionMicroOverlay(ctx, { expression = "smirk", lm, ox, oy, drawW, drawH, step12 = 0, voiceEnergy = 0 } = {}) {
  if (!ctx || !lm || !expression) return;
  const leftEyeX = ox + lm.leftEye[0] * drawW;
  const leftEyeY = oy + lm.leftEye[1] * drawH;
  const rightEyeX = ox + lm.rightEye[0] * drawW;
  const rightEyeY = oy + lm.rightEye[1] * drawH;
  const faceCx = (leftEyeX + rightEyeX) * 0.5;
  const eyeW = lm.eyeW * drawW;

  ctx.save();
  if (expression === "serious") {
    // Focused obsidian upper-brow intensity vignette + crisp angled serious brows
    const browY = oy + (lm.browTopY + 0.032) * drawH;
    const grad = ctx.createRadialGradient(faceCx, browY, drawW * 0.01, faceCx, browY, drawW * 0.13);
    grad.addColorStop(0, "rgba(15, 10, 24, 0.34)");
    grad.addColorStop(1, "rgba(15, 10, 24, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(faceCx, browY, drawW * 0.13, drawH * 0.042, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#090a0f";
    ctx.lineWidth = Math.max(1.8, drawW * 0.0085);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(leftEyeX - eyeW * 0.46, leftEyeY - eyeW * 0.44);
    ctx.lineTo(leftEyeX + eyeW * 0.44, leftEyeY - eyeW * 0.22);
    ctx.moveTo(rightEyeX + eyeW * 0.46, rightEyeY - eyeW * 0.44);
    ctx.lineTo(rightEyeX - eyeW * 0.44, rightEyeY - eyeW * 0.22);
    ctx.stroke();
  } else if (expression === "eureka") {
    // Gleaming 4-point golden anime eureka starlight sparks near upper temple
    const pulse = 0.78 + 0.22 * Math.sin(step12 * 8.0) + voiceEnergy * 0.25;
    const sparks = [
      { sx: faceCx + drawW * 0.21, sy: oy + lm.browTopY * drawH - drawH * 0.03, r: drawW * 0.044 * pulse },
      { sx: faceCx + drawW * 0.27, sy: oy + lm.browTopY * drawH + drawH * 0.025, r: drawW * 0.025 * pulse }
    ];
    for (const sp of sparks) {
      ctx.save();
      ctx.translate(sp.sx, sp.sy);
      ctx.fillStyle = "#fde047";
      ctx.shadowColor = "#f59e0b";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const rad = i % 2 === 0 ? sp.r : sp.r * 0.24;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (expression === "thinking") {
    // Subtle raised quizzical brow + clean obsidian-gold anime thinking indicator ("• • •") beside temple
    ctx.strokeStyle = "#090a0f";
    ctx.lineWidth = Math.max(1.5, drawW * 0.007);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(rightEyeX - eyeW * 0.35, rightEyeY - eyeW * 0.44);
    ctx.quadraticCurveTo(rightEyeX, rightEyeY - eyeW * 0.62, rightEyeX + eyeW * 0.42, rightEyeY - eyeW * 0.46);
    ctx.stroke();

    const bx = faceCx + drawW * 0.22;
    const by = oy + (lm.browTopY - 0.02) * drawH + Math.sin(step12 * 3.0) * 2.5;
    const pillW = Math.max(30, drawW * 0.14);
    const pillH = Math.max(16, drawW * 0.068);
    drawRoundedRectPath(ctx, bx - pillW * 0.5, by - pillH * 0.5, pillW, pillH, pillH * 0.5);
    ctx.fillStyle = "rgba(11, 13, 22, 0.88)";
    ctx.fill();
    ctx.strokeStyle = "#a78bfa";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const activeDot = Math.floor(step12 * 3) % 3;
    for (let d = 0; d < 3; d++) {
      ctx.fillStyle = d === activeDot ? "#fde047" : "#c4b5fd";
      ctx.beginPath();
      ctx.arc(bx + (d - 1) * (pillW * 0.25), by, d === activeDot ? pillH * 0.17 : pillH * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (expression === "shock") {
    // Crisp minimal crimson-white anime shock accent rays above forehead
    const topY = oy + (lm.browTopY - 0.05) * drawH;
    ctx.strokeStyle = "#fb7185";
    ctx.lineWidth = Math.max(1.8, drawW * 0.009);
    ctx.lineCap = "round";
    const rays = [-0.14, -0.05, 0.05, 0.14];
    for (const rx of rays) {
      const x0 = faceCx + drawW * rx;
      const len = drawW * (0.04 + Math.abs(Math.sin(step12 * 14 + rx * 20)) * 0.015);
      ctx.beginPath();
      ctx.moveTo(x0, topY);
      ctx.lineTo(x0 + rx * drawW * 0.28, topY - len);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Dynamic Focus Pointer — renders a sleek holographic obsidian/crimson/gold pointer arc & targeting reticle
 * from Maou's active hand/PiP anchor directly onto the live 3D/2D target coordinates!
 */
export function drawDynamicFocusPointer(
  ctx,
  {
    fromX,
    fromY,
    targetX,
    targetY,
    label = "",
    tSec = 0,
    voiceEnergy = 0,
    accentHex = "#fbbf24",
    canvasW = 540,
    canvasH = 960
  } = {}
) {
  if (!ctx || !Number.isFinite(fromX) || !Number.isFinite(targetX)) return;
  const dx = targetX - fromX;
  const dy = targetY - fromY;
  const dist = Math.hypot(dx, dy);
  if (dist < 28) return;

  const v = clamp(voiceEnergy || 0, 0, 1);
  const midX = (fromX + targetX) * 0.5;
  const arcLift = Math.min(72, dist * 0.18);
  const midY = Math.min(fromY, targetY) - arcLift * 0.45 + (fromY + targetY) * 0.5 * 0.0;
  const ctrlY = (fromY + targetY) * 0.5 - arcLift;

  ctx.save();

  // 1. Soft glowing director arc
  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.22 + v * 0.20;
  ctx.lineWidth = 6.0 + v * 2.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.quadraticCurveTo(midX, ctrlY, targetX, targetY);
  ctx.stroke();

  // 2. Crisp animated flowing dashed beam
  ctx.globalAlpha = 0.78 + v * 0.22;
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2.2 + v * 1.2;
  ctx.setLineDash([8, 6]);
  ctx.lineDashOffset = -tSec * 58;
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.quadraticCurveTo(midX, ctrlY, targetX, targetY);
  ctx.stroke();
  ctx.setLineDash([]);

  // 3. Hand origin emitter spark
  ctx.fillStyle = "#fffbeb";
  ctx.beginPath();
  ctx.arc(fromX, fromY, 3.6 + v * 2.2, 0, Math.PI * 2);
  ctx.fill();

  // 4. Pulsing Overlord diamond + concentric reticle on actual 3D/2D target object
  const pulseR = 9 + Math.sin(tSec * 6.5) * 2.2 + v * 4.5;
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(targetX, targetY, pulseR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.translate(targetX, targetY);
  ctx.rotate(tSec * 0.8);
  const dR = pulseR + 4.5;
  ctx.beginPath();
  ctx.moveTo(0, -dR);
  ctx.lineTo(dR, 0);
  ctx.lineTo(0, dR);
  ctx.lineTo(-dR, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = "#fffbeb";
  ctx.beginPath();
  ctx.arc(targetX, targetY, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // 5. Optional crisp obsidian-gold target callout pill (clamped inside canvas safe bounds)
  const cleanLabel = String(label || "").trim();
  if (cleanLabel) {
    ctx.font = "800 10.5px 'JetBrains Mono', monospace";
    const tw = ctx.measureText(cleanLabel).width;
    const pillW = tw + 16;
    const pillH = 20;
    const lx = clamp(targetX + pulseR + 10, 12, canvasW - pillW - 12);
    const ly = clamp(targetY - pillH * 0.5, 16, canvasH - pillH - 16);
    drawRoundedRectPath(ctx, lx, ly, pillW, pillH, 6);
    ctx.fillStyle = "rgba(9, 10, 15, 0.90)";
    ctx.fill();
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = "#fef3c7";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(cleanLabel, lx + 8, ly + pillH * 0.5 + 0.5);
  }

  ctx.restore();
}

/**
 * Stateful Maou Virtual Presenter Controller — manages config persistence, per-scene overrides,
 * smooth focus-point tracking, and unified 3D/PiP rendering across 9:16, 1:1, and 16:9!
 */
export class MaouPresenterController {
  constructor({ poseCache = null, drawHostCel = null, initialConfig = null } = {}) {
    this.poseCache = poseCache || new Map();
    this.drawHostCel = drawHostCel;
    this.config = normalizePresenterConfig(initialConfig || this.loadSavedConfig());
    this.lastSceneKey = "";
    this.sceneEnterSec = 0;
    this.smoothedFocus = null;
    this.lastPoseKey = "";
    this.prevPoseKey = "";
    this.prevPoseImg = null;
    this.poseSwitchSec = -10;
    this.lastRenderTSec = -10;
    this.lastTelemetry = null;
  }

  loadSavedConfig() {
    try {
      if (typeof localStorage === "undefined") return { ...DEFAULT_PRESENTER_CONFIG };
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_PRESENTER_CONFIG };
      return normalizePresenterConfig(JSON.parse(raw));
    } catch {
      return { ...DEFAULT_PRESENTER_CONFIG };
    }
  }

  saveConfig() {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.config));
      }
    } catch {}
  }

  getConfig() {
    return { ...this.config };
  }

  setConfig(patch = {}, { persist = true } = {}) {
    this.config = normalizePresenterConfig({ ...this.config, ...patch });
    if (persist) this.saveConfig();
    return this.getConfig();
  }

  updateScenePresenter(scene, patch = {}) {
    if (!scene || typeof scene !== "object") return null;
    const base = inferAiScenePresenter(scene);
    const merged = { ...base, ...(scene.presenter || {}), ...patch };
    const placement = normalizePlacement(merged.placement, base.placement, false);
    const expression = normalizeExpression(merged.expression, base.expression, false);
    const exprProf = EXPRESSION_PROFILES[expression] || EXPRESSION_PROFILES.explaining;
    scene.presenter = {
      visible: placement === "hidden" ? false : merged.visible !== false,
      placement,
      scale: normalizeScale(merged.scale, base.scale),
      expression,
      gesture: normalizeGesture(merged.gesture, exprProf.defaultGesture),
      showFocusPointer: typeof merged.showFocusPointer === "boolean" ? merged.showFocusPointer : exprProf.showPointerByDefault,
      focusTargetLabel: String(merged.focusTargetLabel || base.focusTargetLabel || "").trim().slice(0, 28)
    };
    // Keep legacy fields cleanly synchronized for backward compatibility
    scene.mcPlacement = placement === "right" ? "presenter-right" : "presenter-left";
    scene.mcPose = expression === "shock" ? "sarcastic" : expression === "smirk" ? "sarcastic" : expression;
    return scene.presenter;
  }

  resolveForScene(scene = {}, context = {}) {
    return resolveScenePresenterState(this.config, scene, context);
  }

  resolveFocusTargetPx(focusScreenPoint, canvasW, canvasH, placement, sceneKey) {
    // Fallback heuristic if 3D stage did not provide a live projected coordinate
    const fallbackNormX = placement === "right" ? 0.38 : placement === "bottom_center" ? 0.50 : 0.62;
    const fallbackNormY = 0.42;
    const rawX = Number.isFinite(focusScreenPoint?.normX) ? clamp(focusScreenPoint.normX, 0.12, 0.88) * canvasW : fallbackNormX * canvasW;
    const rawY = Number.isFinite(focusScreenPoint?.normY) ? clamp(focusScreenPoint.normY, 0.14, 0.78) * canvasH : fallbackNormY * canvasH;

    if (!this.smoothedFocus || this.lastSceneKey !== sceneKey) {
      this.smoothedFocus = { x: rawX, y: rawY };
    } else {
      // Smooth exponential glide so pointer follows moving 3D objects without jitter
      this.smoothedFocus.x += (rawX - this.smoothedFocus.x) * 0.24;
      this.smoothedFocus.y += (rawY - this.smoothedFocus.y) * 0.24;
    }
    return {
      x: Number(this.smoothedFocus.x.toFixed(1)),
      y: Number(this.smoothedFocus.y.toFixed(1)),
      label: focusScreenPoint?.label || "",
      source: focusScreenPoint?.source || "heuristic_stage_focus"
    };
  }

  /**
   * Renders Maou Virtual Presenter + Dynamic Focus Pointer directly in full `(canvasW, canvasH)` viewport space
   * (supports 9:16, 1:1, and 16:9 seamlessly with zero aspect distortion!).
   */
  render3DOverlay(
    ctx,
    {
      canvasW = 540,
      canvasH = 960,
      scene = {},
      sceneIndex = 0,
      presenterState = null,
      tSec = 0,
      sceneElapsedSec = 0,
      visemeState = null,
      focusScreenPoint = null,
      fallbackVideoEl = null,
      fallbackImage = null,
      drawHostCel = null
    } = {}
  ) {
    const state = presenterState || this.resolveForScene(scene, { sceneIndex });
    const sceneKey = `${scene?.sceneNumber || sceneIndex}::${scene?.phase || ""}`;
    if (this.lastSceneKey !== sceneKey) {
      this.lastSceneKey = sceneKey;
      this.sceneEnterSec = tSec;
      this.smoothedFocus = null;
    }

    if (!state.visible || state.placement === "hidden") {
      this.lastTelemetry = {
        rendered: false,
        mode: state.mode,
        placement: "hidden",
        scale: state.scale,
        expression: state.expression,
        gesture: state.gesture,
        focusPointerActive: false,
        viseme: visemeState?.activeViseme || "closed"
      };
      return this.lastTelemetry;
    }

    const hostDrawFn = drawHostCel || this.drawHostCel;
    const poseKey = state.poseKey || "pose_explaining";
    const keyedPose =
      this.poseCache.get(poseKey) ||
      this.poseCache.get("pose_explaining") ||
      this.poseCache.get("pose_default_smirk");

    const hasAnimatedMcVideo = Boolean(fallbackVideoEl && fallbackVideoEl.readyState >= 2);
    const activeViseme =
      visemeState ||
      evaluateAudioDrivenViseme({
        text: scene?.plainNarration || scene?.narration || "",
        sceneElapsedSec,
        liveVoiceEnergy: 0,
        emotion: state.visemeEmotion
      });
    const voice = clamp(activeViseme?.voiceEnergy || 0, 0, 1);
    const step12 = Math.floor(tSec * 12) / 12;

    const dtFrame = tSec - this.lastRenderTSec;
    const isContinuousPlayback = dtFrame > 0 && dtFrame < 0.25;
    this.lastRenderTSec = tSec;

    if (this.lastPoseKey && this.lastPoseKey !== poseKey) {
      if (isContinuousPlayback) {
        this.prevPoseKey = this.lastPoseKey;
        this.prevPoseImg = this.poseCache.get(this.lastPoseKey) || null;
        this.poseSwitchSec = tSec;
      } else {
        this.prevPoseKey = "";
        this.prevPoseImg = null;
        this.poseSwitchSec = -10;
      }
    }
    this.lastPoseKey = poseKey;
    const poseTransitionAlpha = this.poseSwitchSec > -5 ? clamp((tSec - this.poseSwitchSec) / 0.18, 0, 1) : 1.0;

    const sw = keyedPose?.width || keyedPose?.naturalWidth || 720;
    const sh = keyedPose?.height || keyedPose?.naturalHeight || 960;
    const layout = computePresenterLayoutRect({
      placement: state.placement,
      scale: state.scale,
      canvasW,
      canvasH,
      imgAspect: sh / Math.max(1, sw)
    });

    const focusPx = this.resolveFocusTargetPx(focusScreenPoint, canvasW, canvasH, state.placement, sceneKey);
    const eyeApproxX = layout.hostX;
    const eyeApproxY = layout.placement === "pip" ? layout.pipY + layout.pipSize * 0.36 : layout.bottomY - layout.drawH * 0.70;
    const focusDirX = clamp((focusPx.x - eyeApproxX) / Math.max(120, canvasW * 0.45), -1, 1);
    const focusDirY = clamp((focusPx.y - eyeApproxY) / Math.max(120, canvasH * 0.45), -1, 1);

    const kin = evaluatePresenterGestureKinematics({
      gesture: state.gesture,
      expression: state.expression,
      placement: state.placement,
      tSec,
      sceneElapsedSec,
      voiceEnergy: voice,
      focusDirX,
      focusDirY
    });

    const enterProgress = clamp(sceneElapsedSec / 0.34, 0, 1);
    const slideEase = 1 - Math.pow(1 - enterProgress, 3);
    const entryDir = state.placement === "right" || state.placement === "pip" ? 1 : state.placement === "bottom_center" ? 0 : -1;
    const entryOffX = (1 - slideEase) * entryDir * 44;
    const entryOffY = state.placement === "bottom_center" ? (1 - slideEase) * 40 : 0;

    // 1. Dynamic Focus Pointer (drawn beneath Maou foreground silhouette so beam originates cleanly from his hand!)
    let pointerDrawn = false;
    if (state.showFocusPointer) {
      let handX;
      let handY;
      if (state.placement === "pip") {
        handX = focusPx.x < layout.pipX ? layout.pipX : layout.pipX + layout.pipSize;
        handY = layout.pipY + layout.pipSize * 0.48;
      } else if (state.placement === "right") {
        handX = layout.hostX + entryOffX - layout.drawW * 0.25;
        handY = layout.bottomY - layout.drawH * 0.45;
      } else if (state.placement === "bottom_center") {
        const dir = focusPx.x >= layout.hostX ? 1 : -1;
        handX = layout.hostX + dir * layout.drawW * 0.24;
        handY = layout.bottomY - layout.drawH * 0.48;
      } else {
        handX = layout.hostX + entryOffX + layout.drawW * 0.28;
        handY = layout.bottomY - layout.drawH * 0.44;
      }
      drawDynamicFocusPointer(ctx, {
        fromX: handX,
        fromY: handY,
        targetX: focusPx.x,
        targetY: focusPx.y,
        label: state.focusTargetLabel || focusPx.label || "",
        tSec,
        voiceEnergy: voice,
        accentHex: state.profile.pointerHex || "#fbbf24",
        canvasW,
        canvasH
      });
      pointerDrawn = true;
    }

    // 2. Picture-in-Picture Mode (sleek obsidian/crimson/gold live bust frame)
    if (state.placement === "pip") {
      const px = layout.pipX + entryOffX;
      const py = layout.pipY;
      const sz = layout.pipSize;
      const rad = Math.round(sz * 0.16);

      ctx.save();
      // Subtle voice-reactive outer glow ring
      ctx.shadowColor = state.profile.accentHex || "#e11d48";
      ctx.shadowBlur = 14 + voice * 16;
      drawRoundedRectPath(ctx, px, py, sz, sz, rad);
      ctx.fillStyle = "#0b0d16";
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRectPath(ctx, px, py, sz, sz, rad);
      ctx.clip();

      // Deep obsidian-crimson inner backdrop matching MaouEdu branding
      const bgGrad = ctx.createRadialGradient(px + sz * 0.5, py + sz * 0.42, sz * 0.08, px + sz * 0.5, py + sz * 0.5, sz * 0.72);
      bgGrad.addColorStop(0, state.profile.auraInner);
      bgGrad.addColorStop(0.65, "#111422");
      bgGrad.addColorStop(1, "#090a0f");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(px, py, sz, sz);

      if (!hasAnimatedMcVideo && keyedPose && hostDrawFn) {
        // Frame Maou's full face, horns, expression overlays & viseme mouth dead-center inside PiP medallion!
        const pipCharW = Math.round(sz * 1.18);
        const pipCharH = Math.round(pipCharW * (sh / Math.max(1, sw)));
        const faceCenterX = poseKey === "pose_explaining" ? px + sz * 0.625 : px + sz * 0.50;
        const pipBottomY = Math.round(py + sz * 0.46 + pipCharH * 0.67);
        hostDrawFn(ctx, keyedPose, poseKey, faceCenterX, pipBottomY, pipCharW, pipCharH, step12, voice, false, {
          kinematics: { ...kin, offsetX: kin.offsetX * 0.25, offsetY: kin.offsetY * 0.25 },
          poseTransitionAlpha,
          prevCharImg: this.prevPoseImg,
          visemeState: activeViseme,
          expression: state.expression,
          exactTimeSec: tSec,
          sceneElapsedSec,
          narration: scene?.plainNarration || scene?.narration || ""
        });
      } else if (hasAnimatedMcVideo) {
        ctx.drawImage(fallbackVideoEl, px, py, sz, sz);
      } else if (fallbackImage?.complete && fallbackImage?.naturalWidth) {
        ctx.drawImage(fallbackImage, px, py, sz, sz);
      }
      ctx.restore();

      // Crisp crimson-gold PiP bezel border
      ctx.save();
      drawRoundedRectPath(ctx, px, py, sz, sz, rad);
      const borderGrad = ctx.createLinearGradient(px, py, px + sz, py + sz);
      borderGrad.addColorStop(0, "#e11d48");
      borderGrad.addColorStop(0.55, "#f59e0b");
      borderGrad.addColorStop(1, "#e11d48");
      ctx.strokeStyle = borderGrad;
      ctx.lineWidth = 2.6 + voice * 1.2;
      ctx.stroke();

      // Compact MAOU badge at PiP bottom rim
      const tagText = `👑 MAOU • ${state.expression.toUpperCase()}`;
      ctx.font = "800 9px 'JetBrains Mono', monospace";
      const tw = ctx.measureText(tagText).width + 14;
      const tx = px + (sz - tw) * 0.5;
      const ty = py + sz - 11;
      drawRoundedRectPath(ctx, tx, ty, tw, 18, 6);
      ctx.fillStyle = "rgba(9, 10, 15, 0.94)";
      ctx.fill();
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = "#fde68a";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tagText, px + sz * 0.5, ty + 9);
      ctx.restore();
    } else if (!hasAnimatedMcVideo && keyedPose && hostDrawFn) {
      // 3. Standard Foreground Living 2D Anime Host (left | right | bottom_center)
      const hostX = layout.hostX + entryOffX;
      const bottomY = layout.bottomY + entryOffY;

      ctx.save();
      // Phase 3: Scene-lighting-matched studio rim halo + grounded base contact shadow for seamless 2D-to-3D integration!
      const harmony = resolveMaouSceneLightingHarmony(scene?.phase || "JADI", scene?.visual?.stage3d?.skyMode || "day");
      const auraGrad = ctx.createRadialGradient(
        hostX,
        bottomY - layout.drawH * 0.48,
        layout.drawW * 0.08,
        hostX,
        bottomY - layout.drawH * 0.48,
        layout.drawW * 0.70
      );
      auraGrad.addColorStop(0, harmony.rimColor);
      auraGrad.addColorStop(0.50, state.profile.auraInner);
      auraGrad.addColorStop(0.75, state.profile.auraOuter);
      auraGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.ellipse(hostX, bottomY - layout.drawH * 0.48, layout.drawW * 0.60, layout.drawH * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle grounded ambient occlusion ellipse beneath Maou's foreground waist/coat edge
      const baseShadow = ctx.createRadialGradient(
        hostX,
        layout.clipBottomY - 4,
        layout.drawW * 0.05,
        hostX,
        layout.clipBottomY - 4,
        layout.drawW * 0.48
      );
      baseShadow.addColorStop(0, `rgba(6, 8, 14, ${harmony.floorShadowAlpha})`);
      baseShadow.addColorStop(1, "rgba(6, 8, 14, 0)");
      ctx.fillStyle = baseShadow;
      ctx.beginPath();
      ctx.ellipse(hostX, layout.clipBottomY - 4, layout.drawW * 0.46, Math.max(10, layout.drawH * 0.05), 0, 0, Math.PI * 2);
      ctx.fill();

      // Clip bottom coat neatly above subtitle zone so captions stay 100% legible
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, canvasW, layout.clipBottomY);
      ctx.clip();
      ctx.shadowColor = "rgba(4, 6, 12, 0.42)";
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 6;
      hostDrawFn(ctx, keyedPose, poseKey, hostX, bottomY, layout.drawW, layout.drawH, step12, voice, false, {
        kinematics: kin,
        poseTransitionAlpha,
        prevCharImg: this.prevPoseImg,
        visemeState: activeViseme,
        expression: state.expression,
        exactTimeSec: tSec,
        sceneElapsedSec,
        narration: scene?.plainNarration || scene?.narration || ""
      });
      ctx.restore();

      // Compact Overlord micro-tag above horns on dramatic expressions (kept safely inside frame)
      if (state.profile.badgeText) {
        const badgeText = state.profile.badgeText;
        ctx.font = "900 9.5px 'JetBrains Mono', monospace";
        const bw = ctx.measureText(badgeText).width + 16;
        const bx = clamp(hostX - bw * 0.5, 12, canvasW - bw - 12);
        const by = clamp(bottomY - layout.drawH - 18, Math.round(canvasH * 0.14), canvasH - 40);
        drawRoundedRectPath(ctx, bx, by, bw, 21, 6);
        ctx.fillStyle = "rgba(11, 13, 22, 0.94)";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = state.profile.accentHex;
        ctx.stroke();
        ctx.fillStyle = state.expression === "eureka" ? "#fde047" : "#fda4af";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(badgeText, bx + 8, by + 10.5);
      }
      ctx.restore();
    } else if (hasAnimatedMcVideo || (fallbackImage?.complete && fallbackImage?.naturalWidth)) {
      // Uploaded MC Video / Legacy mc_default.jpg fallback
      const media = hasAnimatedMcVideo ? fallbackVideoEl : fallbackImage;
      const cw = Math.round(Math.min(canvasW, canvasH) * 0.26 * state.scale);
      const ch = Math.round(cw * 1.26);
      const cx =
        state.placement === "right"
          ? canvasW - cw - 14
          : state.placement === "bottom_center"
            ? Math.round((canvasW - cw) * 0.5)
            : 14;
      const cy = Math.round(canvasH * 0.84 - ch);
      ctx.save();
      drawRoundedRectPath(ctx, cx, cy, cw, ch, 16);
      ctx.clip();
      ctx.drawImage(media, cx, cy, cw, ch);
      ctx.restore();
      ctx.save();
      drawRoundedRectPath(ctx, cx, cy, cw, ch, 16);
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }

    this.lastTelemetry = {
      rendered: true,
      mode: state.mode,
      placement: state.placement,
      scale: state.scale,
      expression: state.expression,
      gesture: state.gesture,
      poseKey,
      focusPointerActive: pointerDrawn,
      focusTarget: focusPx,
      viseme: activeViseme?.activeViseme || "closed",
      syncSource: activeViseme?.syncSource || "unknown",
      layoutRect: {
        hostX: Math.round(layout.hostX),
        bottomY: Math.round(layout.bottomY),
        drawW: Math.round(layout.drawW),
        drawH: Math.round(layout.drawH)
      }
    };
    return this.lastTelemetry;
  }
}
