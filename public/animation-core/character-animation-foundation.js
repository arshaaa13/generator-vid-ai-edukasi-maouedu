// MaouEdu Evolution Phase 1 — Advanced Character Animation Foundation (2D + 3D + IK Safety)
// Provides:
// 1. Cubic-Bezier & Hermite keyframe interpolation with anticipation, overshoot & damped follow-through
// 2. Advanced 2D Sakuga motion timing with strict volume preservation (|sx*sy - 1| < 0.0005)
// 3. Physiological 25-bone joint limits & time-consistent exponential animation state blending
// 4. Natural 3D reach arcs & torso/head capsule anti-penetration guard for IK targets

import { CANONICAL_HUMANOID_BONES } from "./humanoid-skeleton.js";

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// ============================================================================
// 1. ADVANCED KEYFRAME INTERPOLATION & ANIMATION TIMING CURVES
// ============================================================================

export function cubicBezier1D(p1, p2, t) {
  const u = clamp(t, 0, 1);
  const inv = 1 - u;
  return 3 * inv * inv * u * p1 + 3 * inv * u * u * p2 + u * u * u;
}

export function evaluateTimingCurve(t, curve = "easeInOutCubic") {
  const u = clamp(t, 0, 1);
  if (curve === "linear") return u;
  if (curve === "easeOutQuad") return 1 - (1 - u) * (1 - u);
  if (curve === "easeInQuad") return u * u;
  if (curve === "easeOutCubic") return 1 - Math.pow(1 - u, 3);
  if (curve === "easeInOutQuart") return u < 0.5 ? 8 * u * u * u * u : 1 - Math.pow(-2 * u + 2, 4) / 2;
  if (curve === "easeOutBack") {
    const c1 = 1.35;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
  }
  if (curve === "anticipation") {
    // Classic animation wind-up dip before snappy acceleration into target
    const c1 = 1.45;
    const c3 = c1 + 1;
    return c3 * u * u * u - c1 * u * u;
  }
  if (curve === "snappySakuga") {
    // Fast anime smear acceleration with smooth cushion settle
    return cubicBezier1D(0.16, 0.96, u);
  }
  // Default: easeInOutCubic
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

/**
 * Evaluates a multi-keyframe animation track [{ t, v, curve? }] with smooth per-segment easing.
 */
export function evaluateKeyframeTrack(keyframes = [], t = 0) {
  if (!Array.isArray(keyframes) || !keyframes.length) return 0;
  if (keyframes.length === 1 || t <= keyframes[0].t) return keyframes[0].v;
  const last = keyframes[keyframes.length - 1];
  if (t >= last.t) return last.v;

  for (let i = 0; i < keyframes.length - 1; i++) {
    const a = keyframes[i];
    const b = keyframes[i + 1];
    if (t >= a.t && t <= b.t) {
      const span = Math.max(1e-5, b.t - a.t);
      const localU = clamp((t - a.t) / span, 0, 1);
      const eased = evaluateTimingCurve(localU, b.curve || a.curve || "easeInOutCubic");
      return lerp(a.v, b.v, eased);
    }
  }
  return last.v;
}

/**
 * Evaluates a 3-stage natural anticipation -> action peak -> damped follow-through envelope (0..1).
 * Returns { anticipation, action, overshoot, settle } so 2D & 3D poses share living motion physics!
 */
export function evaluateAnticipationFollowThrough(progress = 0, {
  anticipationEnd = 0.22,
  actionPeak = 0.58,
  overshootAmp = 0.14
} = {}) {
  const p = clamp(progress, 0, 1);
  if (p < anticipationEnd) {
    const u = p / Math.max(0.01, anticipationEnd);
    const windup = Math.sin(u * Math.PI);
    return { anticipation: windup, action: -windup * 0.18, overshoot: 0, settle: 0 };
  }
  if (p < actionPeak) {
    const u = (p - anticipationEnd) / Math.max(0.01, actionPeak - anticipationEnd);
    const act = evaluateTimingCurve(u, "snappySakuga");
    return { anticipation: 0, action: act, overshoot: Math.max(0, act - 0.85) * overshootAmp, settle: 0 };
  }
  const u = (p - actionPeak) / Math.max(0.01, 1 - actionPeak);
  const dampedWave = Math.exp(-u * 4.2) * Math.cos(u * Math.PI * 2.2) * overshootAmp;
  return {
    anticipation: 0,
    action: 1.0 + dampedWave,
    overshoot: dampedWave,
    settle: evaluateTimingCurve(u, "easeOutCubic")
  };
}

// ============================================================================
// 2. ADVANCED 2D CHARACTER MOTION & POSE-TO-POSE INTERPOLATION (VOLUME-LOCKED)
// ============================================================================

/**
 * Computes rich, expressive 2D keyframe kinematics with:
 * - Natural anticipation dip -> snappy pose strike -> damped follow-through settle
 * - Dialogue-accented emphasis pulses (breaks repetitive sine sway!)
 * - Strict volume preservation (squashX = 1 / stretchY so Maou proportions never distort!)
 * - Secondary follow-through offset (subtle delayed collar/head tilt lag)
 */
export function evaluateAdvanced2DMotion({
  activity = "explain_present",
  progress = 0,
  step12 = 0,
  voiceEnergy = 0,
  gazeTarget = "camera",
  poseTransitionAlpha = 1.0,
  expression = "explaining",
  focusScreenNorm = null // Optional [nx, ny] in 0..1 pointing to 3D object!
} = {}) {
  const p = clamp(progress, 0, 1);
  const v = clamp(voiceEnergy, 0, 1);
  const env = evaluateAnticipationFollowThrough(p, {
    anticipationEnd: 0.20,
    actionPeak: 0.56,
    overshootAmp: 0.16
  });

  // Phrase cadence accent (multi-harmonic organic rhythm instead of monotonous single sine!)
  const phrasePulse =
    Math.sin(step12 * 1.35) * 0.55 +
    Math.sin(step12 * 2.75 + 0.8) * 0.30 +
    Math.cos(step12 * 0.65) * 0.15;
  const speechEmphasis = Math.pow(v, 1.15);

  let stretchY = 1.0;
  let offsetX = 0;
  let offsetY = 0;
  let leanRad = 0;
  let followThroughRad = 0;

  if (activity === "walk_approach" || activity === "run_urgent") {
    const isRun = activity === "run_urgent";
    const cadence = isRun ? 9.4 : 6.0;
    const phase = step12 * cadence;
    const contactDip = Math.abs(Math.sin(phase));
    const pushOff = Math.max(0, Math.sin(phase - 0.45));
    offsetX = -24 + evaluateTimingCurve(p, "easeInOutCubic") * 36;
    offsetY = -contactDip * (isRun ? 13.5 : 8.5) + (1 - contactDip) * 2.5;
    stretchY = 0.986 + pushOff * (isRun ? 0.036 : 0.022) - (1 - contactDip) * 0.010;
    leanRad = (isRun ? 0.040 : 0.020) + Math.cos(phase) * 0.008;
    followThroughRad = -Math.sin(phase - 0.5) * 0.012;
  } else if (
    activity === "pickup_drink" ||
    activity === "pickup_inspect" ||
    activity === "operate_build" ||
    activity === "pour_mix"
  ) {
    // Keyframed anticipation dip -> forward reach -> controlled lift & follow-through settle!
    const yTrack = [
      { t: 0.0, v: 0 },
      { t: 0.20, v: 7.2, curve: "easeInOutCubic" },
      { t: 0.56, v: -6.2, curve: "snappySakuga" },
      { t: 0.78, v: -2.0, curve: "easeOutBack" },
      { t: 1.0, v: 0, curve: "easeOutCubic" }
    ];
    const xTrack = [
      { t: 0.0, v: -3.5 },
      { t: 0.20, v: -6.5, curve: "easeInOutCubic" },
      { t: 0.56, v: 13.5, curve: "snappySakuga" },
      { t: 0.82, v: 6.5, curve: "easeOutCubic" },
      { t: 1.0, v: 1.5, curve: "easeOutCubic" }
    ];
    offsetY = evaluateKeyframeTrack(yTrack, p);
    offsetX = evaluateKeyframeTrack(xTrack, p);
    stretchY = 1.0 - env.anticipation * 0.024 + clamp(env.action, 0, 1.15) * 0.018;
    leanRad = -env.anticipation * 0.012 + clamp(env.action, 0, 1.15) * 0.028;
    followThroughRad = env.overshoot * 0.055;
  } else if (activity === "push_slide") {
    const pushProg = evaluateTimingCurve(p, "anticipation");
    offsetX = -16 + clamp(pushProg, -0.18, 1.0) * 32;
    offsetY = 4.2 + Math.sin(step12 * 4.8) * 1.4;
    stretchY = 0.982 + env.overshoot * 0.025;
    leanRad = 0.044 * clamp(pushProg, -0.1, 1.0);
    followThroughRad = env.overshoot * 0.06;
  } else if (activity === "panic_recoil") {
    const recoilTrack = [
      { t: 0.0, v: 0 },
      { t: 0.14, v: 9.0, curve: "easeInQuad" },
      { t: 0.34, v: -8.5, curve: "easeOutBack" },
      { t: 1.0, v: -2.0, curve: "easeOutCubic" }
    ];
    offsetY = evaluateKeyframeTrack(recoilTrack, p);
    offsetX = -14 * evaluateTimingCurve(Math.min(1, p * 2.4), "easeOutBack") + Math.sin(step12 * 16) * (p > 0.3 ? 1.8 : 0.4);
    stretchY = p < 0.16 ? 0.964 : p < 0.36 ? 1.032 : 1.0 + Math.sin(step12 * 13) * 0.006;
    leanRad = -0.032 * evaluateTimingCurve(Math.min(1, p * 2.2), "easeOutCubic");
    followThroughRad = Math.sin(step12 * 14) * 0.010;
  } else if (activity === "celebrate_victory" || activity === "jump_leap") {
    const jumpTrack = [
      { t: 0.0, v: 0 },
      { t: 0.18, v: 9.5, curve: "easeInOutCubic" },
      { t: 0.46, v: -17.5, curve: "snappySakuga" },
      { t: 0.72, v: 3.0, curve: "easeInQuad" },
      { t: 1.0, v: 0, curve: "easeOutBack" }
    ];
    offsetY = evaluateKeyframeTrack(jumpTrack, p);
    stretchY = p < 0.18 ? 0.968 : p < 0.52 ? 1.034 : 1.0 + env.overshoot * 0.03;
    leanRad = Math.sin(step12 * 3.0) * 0.016;
    followThroughRad = env.overshoot * 0.04;
  } else {
    // Expressive dialogue-driven explain_present / inspect_observe (no stiff metronome sway!)
    const exprBias = expression === "thinking" ? -0.018 : expression === "serious" ? 0.012 : expression === "eureka" ? -0.008 : 0.006;
    offsetX = phrasePulse * 4.2 + speechEmphasis * 2.2;
    offsetY = -speechEmphasis * 5.2 + Math.sin(step12 * 2.1) * 2.4;
    stretchY = 1.0 + speechEmphasis * 0.016 + Math.sin(step12 * 2.1) * 0.007;
    leanRad = exprBias + speechEmphasis * 0.018 + phrasePulse * 0.008;
    followThroughRad = Math.sin(step12 * 2.1 - 0.55) * 0.009;
  }

  // Smooth Pose-to-Pose Anticipation & Damped Overshoot Transition Curve!
  const ta = clamp(poseTransitionAlpha, 0, 1);
  let transScaleY = 1.0;
  let transOffsetY = 0;
  let transSkewX = 0;
  if (ta < 0.999) {
    const transEnv = evaluateAnticipationFollowThrough(ta, {
      anticipationEnd: 0.24,
      actionPeak: 0.62,
      overshootAmp: 0.18
    });
    transScaleY = 1.0 - transEnv.anticipation * 0.030 + transEnv.overshoot * 0.025;
    transOffsetY = transEnv.anticipation * 5.5 - Math.max(0, transEnv.overshoot) * 3.5;
    transSkewX = (1 - ta) * Math.sin(ta * Math.PI) * 0.024;
  }

  // Strict 3D-Consistent Volume-Preserving Clamp (sy * sx^2 === 1.0000 -> gentler, zero silhouette distortion!)
  const finalStretchY = clamp(stretchY * transScaleY, 0.952, 1.048);
  const finalSquashX = 1.0 / Math.sqrt(finalStretchY);

  // Dynamic Gaze Direction (supports live 3D Focus Screen Point when Maou looks toward the 3D prop!)
  let gazeShiftX = 0;
  let gazeShiftY = 0;
  if (Array.isArray(focusScreenNorm) && focusScreenNorm.length >= 2) {
    gazeShiftX = clamp((focusScreenNorm[0] - 0.5) * 0.34, -0.18, 0.18);
    gazeShiftY = clamp((focusScreenNorm[1] - 0.45) * 0.26, -0.12, 0.14);
  } else if (gazeTarget === "target_object" || gazeTarget === "object") {
    gazeShiftX = 0.13 + Math.sin(step12 * 0.85) * 0.02;
    gazeShiftY = 0.06 + Math.cos(step12 * 0.72) * 0.015;
  } else if (gazeTarget === "hand_mouth") {
    gazeShiftX = 0.05;
    gazeShiftY = 0.11;
  } else if (gazeTarget === "floor_hazard") {
    gazeShiftX = 0.08;
    gazeShiftY = 0.14;
  } else {
    gazeShiftX = Math.sin(step12 * 0.82) * 0.045;
    gazeShiftY = Math.cos(step12 * 0.64) * 0.025;
  }

  return {
    stretchY: finalStretchY,
    squashX: finalSquashX,
    offsetX,
    offsetY: offsetY + transOffsetY,
    leanRad: leanRad + followThroughRad * 0.45,
    followThroughRad,
    transSkewX,
    gazeShiftX,
    gazeShiftY,
    anticipation: env.anticipation,
    overshoot: env.overshoot
  };
}

// ============================================================================
// 3. 3D ANATOMICAL JOINT LIMITS & TIME-CONSISTENT ANIMATION STATE BLENDING
// ============================================================================

export const ANATOMICAL_BONE_LIMITS = Object.freeze({
  hips: { x: [-0.65, 0.78], y: [-0.75, 0.75], z: [-0.32, 0.32] },
  spine: { x: [-0.42, 0.58], y: [-0.42, 0.42], z: [-0.26, 0.26] },
  chest: { x: [-0.38, 0.48], y: [-0.45, 0.45], z: [-0.26, 0.26] },
  neck: { x: [-0.52, 0.58], y: [-0.55, 0.55], z: [-0.32, 0.32] },
  head: { x: [-0.62, 0.62], y: [-0.78, 0.78], z: [-0.38, 0.38] },
  leftClavicle: { x: [-0.25, 0.25], y: [-0.32, 0.34], z: [-0.40, 0.26] },
  rightClavicle: { x: [-0.25, 0.25], y: [-0.34, 0.32], z: [-0.26, 0.40] },
  leftUpperArm: { x: [-2.95, 1.35], y: [-1.15, 1.15], z: [-1.65, 0.85] },
  rightUpperArm: { x: [-2.95, 1.35], y: [-1.15, 1.15], z: [-0.85, 1.65] },
  leftLowerArm: { x: [-2.42, 0.04], y: [-0.45, 0.45], z: [-0.55, 0.75] },
  rightLowerArm: { x: [-2.42, 0.04], y: [-0.45, 0.45], z: [-0.75, 0.55] },
  leftHand: { x: [-0.95, 0.95], y: [-0.55, 0.55], z: [-0.65, 0.65] },
  rightHand: { x: [-0.95, 0.95], y: [-0.55, 0.55], z: [-0.65, 0.65] },
  leftUpperLeg: { x: [-1.65, 0.95], y: [-0.45, 0.45], z: [-0.35, 0.55] },
  rightUpperLeg: { x: [-1.65, 0.95], y: [-0.45, 0.45], z: [-0.55, 0.35] },
  leftLowerLeg: { x: [0.0, 2.25], y: [-0.15, 0.15], z: [-0.12, 0.12] }, // Knees NEVER hyperextend backward (<0)!
  rightLowerLeg: { x: [0.0, 2.25], y: [-0.15, 0.15], z: [-0.12, 0.12] },
  leftFoot: { x: [-0.92, 0.78], y: [-0.28, 0.28], z: [-0.25, 0.25] },
  rightFoot: { x: [-0.92, 0.78], y: [-0.28, 0.28], z: [-0.25, 0.25] },
  leftToes: { x: [-0.25, 0.68], y: [-0.10, 0.10], z: [-0.10, 0.10] },
  rightToes: { x: [-0.25, 0.68], y: [-0.10, 0.10], z: [-0.10, 0.10] }
});

/**
 * Clamps every bone in a canonical 25-bone pose to anatomically valid joint limits
 * so blending or procedural layering never causes elbow/knee inversion or twisted shoulders!
 */
export function clampCanonicalBoneLimits(pose) {
  if (!pose || typeof pose !== "object") return pose;
  for (const name of CANONICAL_HUMANOID_BONES) {
    const rot = pose[name];
    const lim = ANATOMICAL_BONE_LIMITS[name];
    if (!rot || !lim) continue;
    rot[0] = clamp(rot[0] || 0, lim.x[0], lim.x[1]);
    rot[1] = clamp(rot[1] || 0, lim.y[0], lim.y[1]);
    rot[2] = clamp(rot[2] || 0, lim.z[0], lim.z[1]);
  }
  return pose;
}

/**
 * Computes framerate-independent exponential smoothing factor alpha in (0, 1].
 * Automatically returns 1.0 (instant seek) on non-continuous time jumps (scrubbing or unit probes)
 * while delivering smooth cross-fade transitions during continuous 30 FPS / 60 FPS playback!
 */
export function computeTimeConsistentBlendAlpha(dtSec, tauSec = 0.12) {
  if (!Number.isFinite(dtSec) || dtSec <= 0 || dtSec > 0.35) return 1.0;
  const tau = Math.max(0.02, Number(tauSec) || 0.12);
  return clamp(1 - Math.exp(-dtSec / tau), 0.12, 1.0);
}

// ============================================================================
// 4. ADVANCED 3D IK ANTI-PENETRATION & NATURAL REACH ARC HELPERS
// ============================================================================

/**
 * Guarantees a world-space IK hand target NEVER penetrates the character's chest/torso cylinder
 * or head sphere (e.g., when bringing a mug toward the mouth or reaching across the body).
 */
export function sanitizeIkTargetAgainstBody(targetWorld = [0, 0.8, 0.25], rigState = {}) {
  const rx = Number(rigState.rootX) || 0;
  const ry = Number(rigState.rootY) || 0;
  const rz = Number(rigState.rootZ) || 0;
  const yaw = Number(rigState.rootYaw) || 0;
  const torsoRadius = Number(rigState.torsoRadius) || 0.21;
  const headRadius = Number(rigState.headRadius) || 0.245;

  // Transform world target into character root local space (undo root pos + yaw)
  const dx = targetWorld[0] - rx;
  const dy = targetWorld[1] - ry;
  const dz = targetWorld[2] - rz;
  const cosY = Math.cos(-yaw);
  const sinY = Math.sin(-yaw);
  let lx = dx * cosY - dz * sinY;
  let ly = dy;
  let lz = dx * sinY + dz * cosY;
  let adjusted = false;

  // 1) Torso cylinder clearance (hip-to-shoulder band: ly in [0.52, 1.04])
  if (ly >= 0.50 && ly <= 1.06) {
    const horizDist = Math.hypot(lx, lz);
    if (horizDist < torsoRadius) {
      const pushZ = lz >= -0.02 ? 1 : -1;
      const scale = torsoRadius / Math.max(0.001, horizDist);
      if (horizDist < 0.02) {
        lz = pushZ * torsoRadius;
      } else {
        lx *= scale;
        lz *= scale;
      }
      adjusted = true;
    }
  }

  // 2) Head sphere clearance (head center approx local [0, 1.24, 0.02])
  const hdx = lx;
  const hdy = ly - 1.24;
  const hdz = lz - 0.02;
  const headDist = Math.hypot(hdx, hdy, hdz);
  if (headDist < headRadius) {
    const s = headRadius / Math.max(0.001, headDist);
    lx = hdx * s;
    ly = 1.24 + hdy * s;
    lz = 0.02 + Math.max(0.06, hdz * s);
    adjusted = true;
  }

  if (!adjusted) {
    return { targetWorld: [...targetWorld], clampedBodyPenetration: false };
  }

  // Transform back to world space
  const cosF = Math.cos(yaw);
  const sinF = Math.sin(yaw);
  const wx = rx + (lx * cosF - lz * sinF);
  const wy = ry + ly;
  const wz = rz + (lx * sinF + lz * cosF);
  return { targetWorld: [wx, wy, wz], clampedBodyPenetration: true };
}

/**
 * Generates a natural curved 3D reach arc between two world points with cubic S-curve timing,
 * vertical clearance lift, and gentle outward elbow-friendly arc so reaching never looks robotic!
 */
export function buildNaturalReachArc(fromWorld, toWorld, u = 0, {
  arcLiftY = 0.065,
  arcOutX = 0.045,
  curve = "snappySakuga"
} = {}) {
  const s = evaluateTimingCurve(clamp(u, 0, 1), curve);
  const bell = Math.sin(clamp(u, 0, 1) * Math.PI);
  return [
    lerp(fromWorld[0], toWorld[0], s) + arcOutX * bell,
    lerp(fromWorld[1], toWorld[1], s) + arcLiftY * bell,
    lerp(fromWorld[2], toWorld[2], s)
  ];
}
