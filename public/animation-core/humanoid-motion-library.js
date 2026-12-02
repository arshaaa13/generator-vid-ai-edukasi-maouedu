// MaouEdu Animation Core — Reusable Humanoid Clip Library & Body Mechanics (Phase 2B.5 & 2B.6)
// Evaluates coordinated full-body canonical poses across all 25 standardized humanoid bones
// (pelvis, spine, chest, neck, head, clavicles, arms, wrists, legs, ankles, toes).
// Reusable across BOTH internal Unified SkinnedMesh rigs AND external Mixamo/VRM retargeted rigs.

import { CANONICAL_HUMANOID_BONES } from "./humanoid-skeleton.js";
import { computeFootPlantedHipY } from "./physics-kinematics.js";

export const SUPPORTED_HUMANOID_CLIPS = Object.freeze([
  "idle",
  "walk",
  "run",
  "stop",
  "jump",
  "squat",
  "lift",
  "carry",
  "push",
  "reach",
  "sit"
]);

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function easeInOut(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function createZeroCanonicalPose() {
  const pose = {
    hipsOffset: [0, 0, 0],
    fingerCurlLeft: 0.22,
    fingerCurlRight: 0.22,
    allowAirborne: false
  };
  for (const b of CANONICAL_HUMANOID_BONES) {
    pose[b] = [0, 0, 0];
  }
  return pose;
}

/**
 * Smooth linear interpolation between two canonical humanoid poses for cross-fade transitions
 * and cross-scene animation continuity.
 */
export function blendCanonicalPoses(poseA, poseB, alpha = 0.5) {
  if (!poseA) return poseB || createZeroCanonicalPose();
  if (!poseB) return poseA;
  const a = clamp(alpha, 0, 1);
  const inv = 1 - a;
  const out = {
    hipsOffset: [
      (poseA.hipsOffset?.[0] || 0) * inv + (poseB.hipsOffset?.[0] || 0) * a,
      (poseA.hipsOffset?.[1] || 0) * inv + (poseB.hipsOffset?.[1] || 0) * a,
      (poseA.hipsOffset?.[2] || 0) * inv + (poseB.hipsOffset?.[2] || 0) * a
    ],
    fingerCurlLeft: (poseA.fingerCurlLeft ?? 0.22) * inv + (poseB.fingerCurlLeft ?? 0.22) * a,
    fingerCurlRight: (poseA.fingerCurlRight ?? 0.22) * inv + (poseB.fingerCurlRight ?? 0.22) * a,
    allowAirborne: Boolean(a > 0.5 ? poseB.allowAirborne : poseA.allowAirborne)
  };
  for (const bone of CANONICAL_HUMANOID_BONES) {
    const va = poseA[bone] || [0, 0, 0];
    const vb = poseB[bone] || [0, 0, 0];
    out[bone] = [
      va[0] * inv + vb[0] * a,
      va[1] * inv + vb[1] * a,
      va[2] * inv + vb[2] * a
    ];
  }
  return out;
}

/**
 * Computes exact hip Y offset relative to rest baseHipsY so the lowest foot stays planted cleanly on floor.
 */
function calcHipOffsetY(pose, metrics = {}, airborneLiftY = 0) {
  const thighLen = metrics.thighLen || 0.285;
  const shinLen = metrics.shinLen || 0.285;
  const soleOffset = metrics.soleOffset || 0.026;
  const baseHipsY = metrics.baseHipsY || (thighLen + shinLen + soleOffset);
  const targetHipY = computeFootPlantedHipY({
    thighLen,
    shinLen,
    soleOffset,
    leftLeg: { hipRotX: pose.leftUpperLeg[0], kneeRotX: pose.leftLowerLeg[0] },
    rightLeg: { hipRotX: pose.rightUpperLeg[0], kneeRotX: pose.rightLowerLeg[0] },
    airborneLiftY
  });
  return targetHipY - baseHipsY;
}

/**
 * Evaluates any of the 11 standardized reusable humanoid animation clips in canonical bone space.
 * @param {string} clipName - idle|walk|run|stop|jump|squat|lift|carry|push|reach|sit
 * @param {object} params - { tSec, phaseRad, progress, speedNorm, intensity, stepId, objectMassKg, metrics }
 */
export function evaluateHumanoidClip(clipName = "idle", params = {}) {
  const tSec = Number(params.tSec) || 0;
  const progress = clamp(Number(params.progress) || 0, 0, 1);
  const speedNorm = clamp(Number(params.speedNorm ?? 1.0), 0, 1.5);
  const intensity = clamp(Number(params.intensity ?? 1.0), 0.2, 1.8);
  const massKg = Number(params.objectMassKg ?? 2.8);
  const metrics = params.metrics || {};
  const pose = createZeroCanonicalPose();

  if (clipName === "walk" || clipName === "run") {
    const isRun = clipName === "run";
    const freq = isRun ? 10.6 : 6.6;
    const ph = Number.isFinite(params.phaseRad) ? params.phaseRad : tSec * freq;
    const s = clamp(speedNorm, 0.05, 1.35);

    const strideAmp = (isRun ? 0.86 : 0.56) * s;
    const kneeAmp = (isRun ? 1.24 : 0.72) * s;
    const armAmp = (isRun ? 1.05 : 0.60) * s;

    const lSwing = Math.sin(ph);
    const rSwing = Math.sin(ph + Math.PI);
    const lKneeBend = Math.max(0, Math.sin(ph - 0.52)) * kneeAmp + (isRun ? 0.14 : 0.06) * s;
    const rKneeBend = Math.max(0, Math.sin(ph + Math.PI - 0.52)) * kneeAmp + (isRun ? 0.14 : 0.06) * s;

    // Legs: hip drive + dynamic knee flexion + heel-strike / toe-off ankle & forefoot roll!
    pose.leftUpperLeg = [-lSwing * strideAmp - (isRun ? 0.10 : 0.03) * s, 0, 0.02];
    pose.rightUpperLeg = [-rSwing * strideAmp - (isRun ? 0.10 : 0.03) * s, 0, -0.02];
    pose.leftLowerLeg = [lKneeBend, 0, 0];
    pose.rightLowerLeg = [rKneeBend, 0, 0];

    const lAnkle = lSwing > 0 ? -0.18 * lSwing * s : 0.28 * (-lSwing) * s;
    const rAnkle = rSwing > 0 ? -0.18 * rSwing * s : 0.28 * (-rSwing) * s;
    pose.leftFoot = [lAnkle, 0, 0];
    pose.rightFoot = [rAnkle, 0, 0];
    pose.leftToes = [Math.max(0, -lSwing) * (isRun ? 0.42 : 0.26) * s, 0, 0];
    pose.rightToes = [Math.max(0, -rSwing) * (isRun ? 0.42 : 0.26) * s, 0, 0];

    // Coordinated pelvis yaw + OPPOSING thoracic spine/chest counter-rotation (eliminates robotic stiffness!)
    const hipYaw = Math.sin(ph) * (isRun ? 0.16 : 0.09) * s;
    const hipSway = Math.cos(ph) * (isRun ? 0.06 : 0.035) * s;
    const leanFwd = (isRun ? 0.24 : 0.08) * s;
    pose.hips = [leanFwd * 0.35, hipYaw, hipSway];
    pose.spine = [leanFwd * 0.35, -hipYaw * 0.55, -hipSway * 0.6];
    pose.chest = [leanFwd * 0.30, -hipYaw * 0.72, -hipSway * 0.4];
    pose.neck = [-leanFwd * 0.45, hipYaw * 0.25, 0];
    pose.head = [-leanFwd * 0.25, hipYaw * 0.18, 0];

    // Clavicles follow opposing shoulder swing + subtle natural drop on stance (+rotZ elevates right, -rotZ elevates left)
    pose.leftClavicle = [0, -lSwing * (isRun ? 0.14 : 0.07) * s, 0.04];
    pose.rightClavicle = [0, -rSwing * (isRun ? 0.14 : 0.07) * s, -0.04];

    // Opposing arm swing (left arm opposes left leg!) + athletic elbow flex + relaxed wrist trail
    pose.leftUpperArm = [lSwing * armAmp - (isRun ? 0.18 : 0.06) * s, 0, -0.10 - (isRun ? 0.05 : 0.02)];
    pose.rightUpperArm = [rSwing * armAmp - (isRun ? 0.18 : 0.06) * s, 0, 0.10 + (isRun ? 0.05 : 0.02)];
    pose.leftLowerArm = [-(isRun ? 1.18 : 0.36) * s - Math.max(0, -lSwing) * (isRun ? 0.48 : 0.34) * s, 0, 0.06];
    pose.rightLowerArm = [-(isRun ? 1.18 : 0.36) * s - Math.max(0, -rSwing) * (isRun ? 0.48 : 0.34) * s, 0, -0.06];
    pose.leftHand = [lSwing * 0.14 * s, 0, -0.05];
    pose.rightHand = [rSwing * 0.14 * s, 0, 0.05];

    const doubleBounce = Math.abs(Math.sin(ph)) * (isRun ? 0.065 : 0.022) * s;
    pose.allowAirborne = isRun && doubleBounce > 0.032;
    pose.hipsOffset = [0, calcHipOffsetY(pose, metrics, isRun ? doubleBounce * 0.55 : 0), 0];
    pose.fingerCurlLeft = isRun ? 0.72 : 0.24;
    pose.fingerCurlRight = isRun ? 0.72 : 0.24;
    return pose;
  }

  if (clipName === "stop") {
    // Authentic running deceleration lunge & balance recovery
    const peak = Math.sin(Math.min(1, progress * 1.35) * Math.PI * 0.5) * (1 - progress * 0.45);
    pose.leftUpperLeg = [0.24 * peak, 0, 0.03];
    pose.leftLowerLeg = [0.34 * peak, 0, 0];
    pose.rightUpperLeg = [-0.42 * peak, 0, -0.03];
    pose.rightLowerLeg = [0.62 * peak, 0, 0];
    pose.leftFoot = [-0.28 * peak, 0, 0];
    pose.rightFoot = [-0.20 * peak, 0, 0];
    pose.hips = [-0.08 * peak, -0.14 * peak, 0];
    pose.spine = [-0.10 * peak + 0.06 * progress, 0.06 * peak, 0];
    pose.chest = [-0.06 * peak + 0.05 * progress, 0.08 * peak, 0];
    pose.neck = [0.08 * peak, 0, 0];
    pose.head = [0.06, -0.14 * peak, 0];
    pose.leftClavicle = [0, -0.08 * peak, 0.14 * peak];
    pose.rightClavicle = [0, 0.08 * peak, -0.14 * peak];
    pose.leftUpperArm = [-0.58 * peak - 0.18, 0, -0.32 * peak - 0.12];
    pose.rightUpperArm = [-0.44 * peak - 0.20, 0, 0.32 * peak + 0.12];
    pose.leftLowerArm = [-0.74, 0, 0.10];
    pose.rightLowerArm = [-0.68, 0, -0.10];
    pose.hipsOffset = [0, calcHipOffsetY(pose, metrics, 0), 0];
    return pose;
  }

  if (clipName === "squat") {
    // True athletic squat: deep knee bend, neutral braced spine+chest curve, dorsiflexed ankles keeping feet flat!
    const depth = clamp(Number(params.squatDepth ?? Math.sin(progress * Math.PI)), 0, 1);
    const hipFlex = -1.16 * depth;
    const kneeFlex = 1.96 * depth;
    const ankleFlex = -0.80 * depth;
    pose.leftUpperLeg = [hipFlex, 0.08 * depth, 0.07 * depth];
    pose.rightUpperLeg = [hipFlex, -0.08 * depth, -0.07 * depth];
    pose.leftLowerLeg = [kneeFlex, 0, 0];
    pose.rightLowerLeg = [kneeFlex, 0, 0];
    pose.leftFoot = [ankleFlex, 0, 0];
    pose.rightFoot = [ankleFlex, 0, 0];

    // Coordinated distributed pelvis + lumbar spine + thoracic chest forward balance!
    pose.hips = [0.22 * depth, 0, 0];
    pose.spine = [0.24 * depth, 0, 0];
    pose.chest = [0.16 * depth, 0, 0];
    pose.neck = [-0.26 * depth, 0, 0];
    pose.head = [-0.18 * depth, Math.sin(tSec * 2.1) * 0.06, 0];

    // Counterbalance arms reaching forward with subtle clavicle elevation
    pose.leftClavicle = [0, 0.10 * depth, 0.10 * depth];
    pose.rightClavicle = [0, -0.10 * depth, -0.10 * depth];
    pose.leftUpperArm = [-1.18 * depth - 0.14, 0.08 * depth, -0.14];
    pose.rightUpperArm = [-1.18 * depth - 0.14, -0.08 * depth, 0.14];
    pose.leftLowerArm = [-0.42 - 0.16 * depth, 0, 0.08];
    pose.rightLowerArm = [-0.42 - 0.16 * depth, 0, -0.08];
    pose.leftHand = [0.18 * depth, 0, 0];
    pose.rightHand = [0.18 * depth, 0, 0];
    pose.hipsOffset = [0, calcHipOffsetY(pose, metrics, 0), 0];
    return pose;
  }

  if (clipName === "lift") {
    // Full-body heavy lifting mechanics: squat -> grasp -> leg-driven rise -> torso weight compensation!
    const squatAmt = clamp(Number(params.squatAmt ?? 0), 0, 1);
    const carryAmt = clamp(Number(params.carryAmt ?? 0), 0, 1);
    const massComp = clamp(massKg / 3.2, 0.4, 1.35);

    const hipFlex = -1.16 * squatAmt - 0.06 * carryAmt;
    const kneeFlex = 1.94 * squatAmt + 0.10 * carryAmt;
    const ankleFlex = -0.78 * squatAmt - 0.04 * carryAmt;
    pose.leftUpperLeg = [hipFlex, 0.06 * squatAmt, 0.06 * squatAmt];
    pose.rightUpperLeg = [hipFlex, -0.06 * squatAmt, -0.06 * squatAmt];
    pose.leftLowerLeg = [kneeFlex, 0, 0];
    pose.rightLowerLeg = [kneeFlex, 0, 0];
    pose.leftFoot = [ankleFlex, 0, 0];
    pose.rightFoot = [ankleFlex, 0, 0];

    // Distributed spine posture: strong forward hinge when squatting -> gentle posterior counterbalance when carrying!
    pose.hips = [0.30 * squatAmt + 0.03 * carryAmt, 0, 0];
    pose.spine = [0.28 * squatAmt - 0.05 * carryAmt * massComp, 0, 0];
    pose.chest = [0.18 * squatAmt - 0.05 * carryAmt * massComp, 0, 0];
    pose.neck = [-0.30 * squatAmt + 0.06 * carryAmt, 0, 0];
    pose.head = [0.06 + 0.12 * squatAmt + 0.06 * carryAmt, 0, 0];

    // Clavicles depress slightly when squatting down to crate & brace gently elevated when carrying!
    pose.leftClavicle = [0, 0.18 * squatAmt + 0.08 * carryAmt, 0.12 * squatAmt - 0.06 * carryAmt];
    pose.rightClavicle = [0, -0.18 * squatAmt - 0.08 * carryAmt, -0.12 * squatAmt + 0.06 * carryAmt];

    // Base arm pose (will be refined in Stage 4 by exact Dual-Arm IK!)
    pose.leftUpperArm = [-0.95 * squatAmt - 0.72 * carryAmt, 0.12, -0.12];
    pose.rightUpperArm = [-0.95 * squatAmt - 0.72 * carryAmt, -0.12, 0.12];
    pose.leftLowerArm = [-0.45 - 0.45 * carryAmt, 0, 0.08];
    pose.rightLowerArm = [-0.45 - 0.45 * carryAmt, 0, -0.08];
    pose.leftHand = [0.0, 0.18, -0.16];
    pose.rightHand = [0.0, -0.18, 0.16];
    pose.hipsOffset = [0, calcHipOffsetY(pose, metrics, 0), 0];
    pose.fingerCurlLeft = 0.20 + 0.75 * Math.max(carryAmt, squatAmt * 0.7);
    pose.fingerCurlRight = 0.20 + 0.75 * Math.max(carryAmt, squatAmt * 0.7);
    return pose;
  }

  if (clipName === "carry") {
    const breath = Math.sin(tSec * 2.8);
    const massComp = clamp(massKg / 3.0, 0.4, 1.35);
    pose.leftUpperLeg = [-0.08, 0, 0.03];
    pose.rightUpperLeg = [-0.08, 0, -0.03];
    pose.leftLowerLeg = [0.14, 0, 0];
    pose.rightLowerLeg = [0.14, 0, 0];
    pose.leftFoot = [-0.06, 0, 0];
    pose.rightFoot = [-0.06, 0, 0];
    pose.hips = [0.03, 0, breath * 0.015];
    pose.spine = [-0.05 * massComp, 0, -breath * 0.012];
    pose.chest = [-0.05 * massComp + breath * 0.015, 0, 0];
    pose.neck = [0.06, 0, 0];
    pose.head = [0.08, 0, 0];
    pose.leftClavicle = [0, 0.06, 0.08];
    pose.rightClavicle = [0, -0.06, -0.08];
    pose.leftUpperArm = [-0.74, 0.12, -0.10];
    pose.rightUpperArm = [-0.74, -0.12, 0.10];
    pose.leftLowerArm = [-0.92, 0, 0.10];
    pose.rightLowerArm = [-0.92, 0, -0.10];
    pose.hipsOffset = [0, calcHipOffsetY(pose, metrics, 0), 0];
    pose.fingerCurlLeft = 0.94;
    pose.fingerCurlRight = 0.94;
    return pose;
  }

  if (clipName === "push") {
    // Athletic split-stance push drive: coordinated legs, spine lean along push vector, protracted clavicles, flat wrists!
    const effort = clamp(Number(params.effort ?? 1.0), 0.15, 1.15);
    pose.leftUpperLeg = [-0.94 * effort, 0.05, 0.04];
    pose.leftLowerLeg = [1.62 * effort, 0, 0];
    pose.leftFoot = [-0.62 * effort, 0, 0];
    pose.rightUpperLeg = [-0.68 * effort, -0.04, -0.04];
    pose.rightLowerLeg = [1.30 * effort, 0, 0];
    pose.rightFoot = [-0.48 * effort, 0, 0];
    pose.rightToes = [0.28 * effort, 0, 0];

    pose.hips = [0.28 * effort, 0.05, 0];
    pose.spine = [0.24 * effort, 0.03, 0];
    pose.chest = [0.16 * effort, 0.02, 0];
    pose.neck = [-0.26 * effort, -0.12, 0];
    pose.head = [-0.08 * effort, -0.14, 0];

    // Protract both shoulders forward into the crate!
    pose.leftClavicle = [0, 0.22 * effort, 0.06 * effort];
    pose.rightClavicle = [0, -0.22 * effort, -0.06 * effort];
    pose.leftUpperArm = [-1.25 * effort, 0.08, -0.12];
    pose.rightUpperArm = [-1.25 * effort, -0.08, 0.12];
    pose.leftLowerArm = [-0.35 * effort, 0, 0];
    pose.rightLowerArm = [-0.35 * effort, 0, 0];
    // Extended wrists pressing flat palms against box wall!
    pose.leftHand = [0.76 * effort, 0, 0];
    pose.rightHand = [0.76 * effort, 0, 0];
    pose.hipsOffset = [0, calcHipOffsetY(pose, metrics, 0), 0];
    pose.fingerCurlLeft = 0.06;
    pose.fingerCurlRight = 0.06;
    return pose;
  }

  if (clipName === "reach") {
    const crouch = clamp(Number(params.crouchFactor ?? 0), 0, 1);
    const lHip = -0.05 - 1.04 * crouch;
    const lKnee = 0.08 + 1.78 * crouch;
    const rHip = -0.04 - 0.90 * crouch;
    const rKnee = 0.06 + 1.60 * crouch;
    pose.leftUpperLeg = [lHip, 0.04 * crouch, 0.04 * crouch];
    pose.rightUpperLeg = [rHip, -0.04 * crouch, -0.04 * crouch];
    pose.leftLowerLeg = [lKnee, 0, 0];
    pose.rightLowerLeg = [rKnee, 0, 0];
    pose.leftFoot = [-(lHip + lKnee) * 0.72, 0, 0];
    pose.rightFoot = [-(rHip + rKnee) * 0.72, 0, 0];

    pose.hips = [0.03 + 0.26 * crouch, 0.04, 0];
    pose.spine = [0.03 + 0.28 * crouch, 0.04, 0];
    pose.chest = [0.02 + 0.20 * crouch, 0.05, 0];
    pose.neck = [-0.22 * crouch, 0, 0];
    pose.head = [0.14 - 0.10 * crouch, 0.05, 0];
    pose.rightClavicle = [0, -0.14 * Math.max(0.4, crouch), -0.08 * crouch];
    pose.leftClavicle = [0, 0.04, -0.04];
    pose.leftUpperArm = [-0.32 + Math.sin(tSec * 2.2) * 0.03, 0.06, -0.18];
    pose.leftLowerArm = [-0.74, 0, 0.14];
    pose.rightUpperArm = [-0.85, 0.08, 0.10];
    pose.rightLowerArm = [-0.45, 0, 0];
    pose.hipsOffset = [0, calcHipOffsetY(pose, metrics, 0), 0];
    return pose;
  }

  if (clipName === "jump") {
    const stepId = params.stepId || (progress < 0.26 ? "anticipation_crouch" : progress < 0.72 ? "airborne_arc" : "landing_absorb");
    const u = easeInOut(params.localU ?? progress);
    if (stepId === "anticipation_crouch") {
      pose.leftUpperLeg = [-0.68 * u, 0, 0.04];
      pose.rightUpperLeg = [-0.68 * u, 0, -0.04];
      pose.leftLowerLeg = [1.24 * u, 0, 0];
      pose.rightLowerLeg = [1.24 * u, 0, 0];
      pose.leftFoot = [-0.56 * u, 0, 0];
      pose.rightFoot = [-0.56 * u, 0, 0];
      pose.hips = [0.16 * u, 0, 0];
      pose.spine = [0.16 * u, 0, 0];
      pose.chest = [0.10 * u, 0, 0];
      pose.leftUpperArm = [0.62 * u, 0, -0.20];
      pose.rightUpperArm = [0.62 * u, 0, 0.20];
      pose.leftLowerArm = [-0.45 * u, 0, 0];
      pose.rightLowerArm = [-0.45 * u, 0, 0];
      pose.hipsOffset = [0, calcHipOffsetY(pose, metrics, 0), 0];
    } else if (stepId === "airborne_arc") {
      const arc = Math.sin(clamp(params.localU ?? 0.5, 0, 1) * Math.PI);
      pose.allowAirborne = true;
      pose.leftUpperLeg = [-0.48 * arc, 0, 0.04];
      pose.rightUpperLeg = [-0.34 * arc, 0, -0.04];
      pose.leftLowerLeg = [0.92 * arc, 0, 0];
      pose.rightLowerLeg = [0.74 * arc, 0, 0];
      pose.leftFoot = [0.28 * arc, 0, 0];
      pose.rightFoot = [0.24 * arc, 0, 0];
      pose.hips = [-0.06 * arc, 0, 0];
      pose.spine = [-0.05 * arc, 0, 0];
      pose.chest = [-0.06 * arc, 0, 0];
      pose.leftClavicle = [0, 0, 0.28 * arc];
      pose.rightClavicle = [0, 0, -0.28 * arc];
      pose.leftUpperArm = [-2.25 * arc, 0, -0.32];
      pose.rightUpperArm = [-2.25 * arc, 0, 0.32];
      pose.leftLowerArm = [-0.35 * arc, 0, 0];
      pose.rightLowerArm = [-0.35 * arc, 0, 0];
      pose.hipsOffset = [0, arc * 0.52, 0];
    } else {
      const rawU = clamp(params.localU ?? 0.5, 0, 1);
      const absorb = Math.sin(rawU * Math.PI) * Math.exp(-rawU * 2.2);
      pose.leftUpperLeg = [-0.56 * absorb, 0, 0.03];
      pose.rightUpperLeg = [-0.56 * absorb, 0, -0.03];
      pose.leftLowerLeg = [1.04 * absorb, 0, 0];
      pose.rightLowerLeg = [1.04 * absorb, 0, 0];
      pose.leftFoot = [-0.48 * absorb, 0, 0];
      pose.rightFoot = [-0.48 * absorb, 0, 0];
      pose.hips = [0.12 * absorb, 0, 0];
      pose.spine = [0.12 * absorb, 0, 0];
      pose.leftUpperArm = [-0.42, 0, -0.20];
      pose.rightUpperArm = [-0.42, 0, 0.20];
      pose.hipsOffset = [0, calcHipOffsetY(pose, metrics, 0), 0];
    }
    return pose;
  }

  if (clipName === "sit") {
    const sitAmt = clamp(Number(params.sitAmt ?? 1.0), 0, 1);
    pose.leftUpperLeg = [-1.02 * sitAmt, 0.05 * sitAmt, 0.04 * sitAmt];
    pose.rightUpperLeg = [-1.02 * sitAmt, -0.05 * sitAmt, -0.04 * sitAmt];
    pose.leftLowerLeg = [1.24 * sitAmt, 0, 0];
    pose.rightLowerLeg = [1.24 * sitAmt, 0, 0];
    pose.leftFoot = [-0.22 * sitAmt, 0, 0];
    pose.rightFoot = [-0.22 * sitAmt, 0, 0];
    pose.hips = [0.06 * sitAmt, 0, 0];
    pose.spine = [0.08 * sitAmt, Math.sin(tSec * 1.6) * 0.03, 0];
    pose.chest = [0.06 * sitAmt, Math.sin(tSec * 1.6) * 0.03, 0];
    pose.head = [0.14 * sitAmt, Math.sin(tSec * 2.0) * 0.14, 0];
    pose.leftUpperArm = [-0.55 * sitAmt, 0, -0.18];
    pose.rightUpperArm = [-1.08 * sitAmt, 0.08, 0.12];
    pose.leftLowerArm = [-0.65 * sitAmt, 0, 0.14];
    pose.rightLowerArm = [-0.42 * sitAmt, 0, -0.08];
    pose.hipsOffset = [0, calcHipOffsetY(pose, metrics, 0), 0];
    return pose;
  }

  // Default: "idle" — natural organic breathing across spine/chest, gentle weight shift, soft knees!
  const breath = Math.sin(tSec * 2.6 * intensity);
  const weightSway = Math.sin(tSec * 1.3 * intensity);
  const softKnee = 0.08 + Math.max(0, breath) * 0.04;
  pose.leftUpperLeg = [-softKnee * 0.55, 0.03, 0.03];
  pose.rightUpperLeg = [-softKnee * 0.45, -0.03, -0.03];
  pose.leftLowerLeg = [softKnee, 0, 0];
  pose.rightLowerLeg = [softKnee * 0.85, 0, 0];
  pose.leftFoot = [-softKnee * 0.45, 0, 0];
  pose.rightFoot = [-softKnee * 0.40, 0, 0];

  pose.hips = [0.02, weightSway * 0.04, weightSway * 0.02];
  pose.spine = [0.02 + breath * 0.015, weightSway * 0.03, -weightSway * 0.015];
  pose.chest = [0.015 + breath * 0.022, -weightSway * 0.02, 0];
  pose.neck = [0.02 - breath * 0.012, weightSway * 0.03, 0];
  pose.head = [0.04, weightSway * 0.05, Math.sin(tSec * 1.1) * 0.02];
  pose.leftClavicle = [0, 0.02, breath * 0.025];
  pose.rightClavicle = [0, -0.02, -breath * 0.025];
  pose.leftUpperArm = [-0.14 + breath * 0.03, 0, -0.14];
  pose.rightUpperArm = [-0.16 - breath * 0.03, 0, 0.14];
  pose.leftLowerArm = [-0.36, 0, 0.08];
  pose.rightLowerArm = [-0.38, 0, -0.08];
  pose.hipsOffset = [0, calcHipOffsetY(pose, metrics, 0), 0];
  return pose;
}
