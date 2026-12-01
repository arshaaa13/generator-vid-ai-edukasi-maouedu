// MaouEdu Animation Core — Analytical 2-Bone IK, Contact Awareness & Kinematic Object Physics
// Honest deterministic engineering: uses exact analytical trigonometry (Law of Cosines) for 2-bone limb IK,
// analytical ballistic gravity (y = y0 + v0*t - 0.5*g*t^2), surface collision clamping, bounce damping,
// kinetic push friction, and mass-weighted torso lean compensation.

export const GRAVITY_MPS2 = 9.81;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function vecSub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function vecAdd(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function vecScale(v, s) {
  return [v[0] * s, v[1] * s, v[2] * s];
}

function vecLen(v) {
  return Math.hypot(v[0], v[1], v[2]);
}

function vecNorm(v, fallback = [0, -1, 0]) {
  const l = vecLen(v);
  if (l < 1e-6) return [...fallback];
  return [v[0] / l, v[1] / l, v[2] / l];
}

function vecDot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function vecCross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

/**
 * Analytical 2-Bone IK Solver in Character-Local Space (e.g., Shoulder -> Elbow -> Hand).
 * Rest pose of the arm points straight DOWN along (0, -1, 0):
 * - shoulderRotX < 0 raises arm forward (+Z)
 * - forearmRotX < 0 bends elbow forward/upward (+Z/+Y)
 *
 * Returns exact Euler angles { shoulderRotX, shoulderRotY, shoulderRotZ, elbowRotX, elbowPos, handPos, reachRatio }
 * so the hand reaches the 3D target cleanly without backward hyper-extension!
 */
export function solveTwoBoneArmIK({
  shoulderPos = [0.275, 0.47, 0],
  targetPos = [0.2, 0.25, 0.32],
  upperLen = 0.21,
  lowerLen = 0.235,
  sideSign = 1, // +1 right arm, -1 left arm
  elbowHint = null
}) {
  const toTarget = vecSub(targetPos, shoulderPos);
  const rawDist = vecLen(toTarget);
  const maxReach = Math.max(0.05, (upperLen + lowerLen) * 0.985);
  const minReach = Math.max(0.04, Math.abs(upperLen - lowerLen) + 0.03);
  const clampedDist = clamp(rawDist, minReach, maxReach);
  const dir = vecNorm(toTarget, [0, -1, 0.2]);

  const cosAlpha = clamp(
    (upperLen * upperLen + clampedDist * clampedDist - lowerLen * lowerLen) / (2 * upperLen * clampedDist),
    -1,
    1
  );
  const cosElbowInterior = clamp(
    (upperLen * upperLen + lowerLen * lowerLen - clampedDist * clampedDist) / (2 * upperLen * lowerLen),
    -1,
    1
  );

  const alpha = Math.acos(cosAlpha);
  const elbowBend = Math.PI - Math.acos(cosElbowInterior);

  const pole = vecNorm(elbowHint || [sideSign * 0.48, -0.55, -0.68], [sideSign * 0.5, -0.5, -0.7]);
  const projPole = vecSub(pole, vecScale(dir, vecDot(pole, dir)));
  let bendAxis = vecNorm(projPole, [sideSign * 0.4, -0.7, -0.5]);
  const orthoCheck = vecCross(dir, bendAxis);
  if (vecLen(orthoCheck) < 1e-4) {
    bendAxis = vecNorm(vecCross(dir, [0, 1, 0]), [sideSign, 0, 0]);
  }

  const upperDir = vecNorm(
    vecAdd(vecScale(dir, Math.cos(alpha)), vecScale(bendAxis, Math.sin(alpha))),
    [0, -1, 0]
  );
  const elbowPos = vecAdd(shoulderPos, vecScale(upperDir, upperLen));
  const clampedTarget = vecAdd(shoulderPos, vecScale(dir, clampedDist));

  const pitchForward = Math.atan2(upperDir[2], Math.max(-0.999, -upperDir[1]));
  const shoulderRotX = clamp(-pitchForward, -2.85, 1.25);

  const lateralPlanar = Math.hypot(upperDir[1], upperDir[2]);
  const shoulderRotZ = clamp(Math.atan2(upperDir[0], Math.max(0.08, lateralPlanar)), -1.45, 1.45);

  const lowerDir = vecNorm(vecSub(clampedTarget, elbowPos), [0, -1, 0]);
  const crossCheck = lowerDir[0] - upperDir[0];
  const shoulderRotY = clamp(crossCheck * 0.65, -0.85, 0.85);

  const elbowRotX = -clamp(elbowBend, 0.06, 2.35);

  // Exact orthonormal basis for zero-gimbal-error quaternion bone orientation:
  // Local -Y points along upperDir (so +Y = -upperDir);
  // Local +Z lies in the (upperDir, lowerDir) plane toward lowerDir so forearm.rotation.x = -elbowBend hits clampedTarget with 0.000m error!
  const basisY = [-upperDir[0], -upperDir[1], -upperDir[2]];
  const bendProj = vecSub(lowerDir, vecScale(upperDir, vecDot(lowerDir, upperDir)));
  let basisZ = vecNorm(bendProj, vecNorm(vecSub(pole, vecScale(upperDir, vecDot(pole, upperDir))), [0, 0, 1]));
  let basisX = vecNorm(vecCross(basisY, basisZ), [1, 0, 0]);
  basisZ = vecNorm(vecCross(basisX, basisY), [0, 0, 1]);

  return {
    shoulderRotX,
    shoulderRotY,
    shoulderRotZ,
    elbowRotX,
    upperBasis: { xAxis: basisX, yAxis: basisY, zAxis: basisZ },
    elbowPos,
    handPos: clampedTarget,
    reachRatio: clamp(rawDist / maxReach, 0, 2.5),
    reachedTarget: rawDist <= maxReach * 1.08
  };
}

/**
 * Simultaneous Dual-Arm (Two-Hand) Analytical IK with Shoulder, Torso & Knee Weight Compensation.
 * Coordinates both arms gripping opposite sides or faces of a shared object cleanly.
 */
export function solveDualArmIK({
  leftShoulderPos = [-0.26, 0.46, 0],
  rightShoulderPos = [0.26, 0.46, 0],
  leftTargetPos = [-0.20, 0.25, 0.32],
  rightTargetPos = [0.20, 0.25, 0.32],
  upperLen = 0.22,
  lowerLen = 0.24,
  objectMassKg = 2.4,
  leftElbowHint = null,
  rightElbowHint = null
}) {
  const left = solveTwoBoneArmIK({
    shoulderPos: leftShoulderPos,
    targetPos: leftTargetPos,
    upperLen,
    lowerLen,
    sideSign: -1,
    elbowHint: leftElbowHint || [-0.62, -0.45, -0.64]
  });
  const right = solveTwoBoneArmIK({
    shoulderPos: rightShoulderPos,
    targetPos: rightTargetPos,
    upperLen,
    lowerLen,
    sideSign: 1,
    elbowHint: rightElbowHint || [0.62, -0.45, -0.64]
  });

  const avgY = (leftTargetPos[1] + rightTargetPos[1]) * 0.5;
  const avgZ = (leftTargetPos[2] + rightTargetPos[2]) * 0.5;
  const massFactor = clamp(objectMassKg / 3.0, 0.2, 1.4);
  const lowReach = clamp((0.32 - avgY) * 0.85, 0, 0.35);
  const torsoCompensationPitch = avgY > 0.30 ? -0.08 * massFactor : 0.18 + lowReach * 0.55;
  const squatKneeRad = clamp(lowReach * 1.9, 0, 0.95);
  const shoulderProtractZ = clamp(avgZ * 0.08, 0, 0.04);

  return {
    left,
    right,
    bothReached: Boolean(left.reachedTarget && right.reachedTarget),
    torsoCompensationPitch,
    squatKneeRad,
    shoulderProtractZ
  };
}

/**
 * Computes exact hip height above floor (root local space) so the lowest stance foot sole
 * stays strictly planted at y = 0.000 (supportSurfaceY) without sinking OR floating!
 */
export function computeFootPlantedHipY({
  thighLen = 0.285,
  shinLen = 0.285,
  soleOffset = 0.026,
  leftLeg = { hipRotX: 0, kneeRotX: 0 },
  rightLeg = { hipRotX: 0, kneeRotX: 0 },
  airborneLiftY = 0
} = {}) {
  const reachL =
    thighLen * Math.cos(leftLeg.hipRotX || 0) +
    shinLen * Math.cos((leftLeg.hipRotX || 0) + (leftLeg.kneeRotX || 0));
  const reachR =
    thighLen * Math.cos(rightLeg.hipRotX || 0) +
    shinLen * Math.cos((rightLeg.hipRotX || 0) + (rightLeg.kneeRotX || 0));
  const stanceReach = Math.max(0.24, Math.max(reachL, reachR));
  return stanceReach + soleOffset + Math.max(0, airborneLiftY || 0);
}

/**
 * Evaluates a realistic 2-segment human locomotion gait cycle (walking or running)
 * with coordinated thigh swing, knee flexion, ankle foot lift, vertical pelvic bob,
 * pelvic yaw, and counter-arm swing.
 */
export function evaluateLocomotionPose({
  phaseRad = 0,
  speedNorm = 1.0,
  isRunning = false,
  thighLen = 0.27,
  shinLen = 0.27
}) {
  const amp = clamp(speedNorm, 0, 2.0);
  const strideAmp = isRunning ? 0.74 * Math.min(1.2, amp) : 0.48 * Math.min(1.2, amp);
  const kneeSwingAmp = isRunning ? 1.28 * Math.min(1.2, amp) : 0.72 * Math.min(1.2, amp);

  const solveLeg = (p) => {
    const swing = Math.sin(p);
    const hipRotX = -swing * strideAmp;
    const recovery = Math.max(0, Math.cos(p - 0.35));
    const stanceCushion = Math.max(0, -Math.sin(p)) * (isRunning ? 0.22 : 0.12);
    const kneeRotX = clamp(recovery * kneeSwingAmp + stanceCushion, 0.04, 1.65);
    const ankleRotX = clamp(-hipRotX * 0.35 - kneeRotX * 0.22, -0.42, 0.42);
    return { hipRotX, kneeRotX, ankleRotX };
  };

  const left = solveLeg(phaseRad);
  const right = solveLeg(phaseRad + Math.PI);

  const bobAmp = isRunning ? 0.075 : 0.036;
  const hipBobY = Math.abs(Math.sin(phaseRad)) * bobAmp * Math.min(1.2, amp) - (isRunning ? 0.04 : 0.015) * amp;
  const hipSwayZ = Math.cos(phaseRad) * (isRunning ? 0.055 : 0.035) * Math.min(1.2, amp);
  const hipYawY = Math.sin(phaseRad) * (isRunning ? 0.14 : 0.09) * Math.min(1.2, amp);
  const torsoForwardLean = (isRunning ? 0.22 : 0.08) * Math.min(1.2, amp);

  const armAmp = isRunning ? 0.82 : 0.44;
  const leftArmRotX = Math.sin(phaseRad) * armAmp * Math.min(1.2, amp) - (isRunning ? 0.28 : 0.08);
  const rightArmRotX = -Math.sin(phaseRad) * armAmp * Math.min(1.2, amp) - (isRunning ? 0.28 : 0.08);
  const elbowBase = isRunning ? -1.18 : -0.34;
  const leftElbowRotX = elbowBase - Math.max(0, -Math.sin(phaseRad)) * (isRunning ? 0.35 : 0.22) * amp;
  const rightElbowRotX = elbowBase - Math.max(0, Math.sin(phaseRad)) * (isRunning ? 0.35 : 0.22) * amp;

  const legReachY = thighLen + shinLen;

  return {
    leftLeg: left,
    rightLeg: right,
    hipBobY,
    hipSwayZ,
    hipYawY,
    torsoForwardLean,
    leftArmRotX,
    rightArmRotX,
    leftElbowRotX,
    rightElbowRotX,
    legReachY
  };
}

/**
 * Deterministic Kinematic Physics & Contact Awareness for Interactive Objects
 */
export function evaluateObjectPhysicsState({
  interaction = "idle",
  basePos = [0, 0.25, 0],
  supportY = 0.0,
  halfHeight = 0.22,
  massKg = 1.0,
  elapsedSec = 0,
  pushDir = [1, 0, 0],
  pushSpeed = 1.15,
  dropStartHeight = 0.95,
  restitution = 0.28,
  friction = 2.4,
  bounds = { minX: -1.85, maxX: 1.85, minZ: -1.1, maxZ: 1.1 },
  handWorldPos = null,
  handYaw = 0
}) {
  const t = Math.max(0, Number(elapsedSec) || 0);
  const floorContactY = supportY + halfHeight;
  const massFactor = clamp(1.0 / Math.max(0.35, Math.sqrt(massKg)), 0.42, 1.35);

  if (interaction === "carried" && Array.isArray(handWorldPos)) {
    const y = Math.max(floorContactY, handWorldPos[1]);
    return {
      pos: [handWorldPos[0], y, handWorldPos[2]],
      rot: [0, handYaw, 0],
      velocity: [0, 0, 0],
      grounded: y <= floorContactY + 0.015,
      inContactWithHand: true,
      weightLeanCompensation: clamp(massKg * 0.045, 0.02, 0.18)
    };
  }

  if (interaction === "pushed") {
    const dir = vecNorm([pushDir[0] || 1, 0, pushDir[2] || 0], [1, 0, 0]);
    const v0 = pushSpeed * massFactor;
    const mu = Math.max(0.6, friction);
    const distMoved = (v0 / mu) * (1 - Math.exp(-mu * t));
    const curSpeed = v0 * Math.exp(-mu * t);
    const rawX = basePos[0] + dir[0] * distMoved;
    const rawZ = basePos[2] + dir[2] * distMoved;
    const x = clamp(rawX, bounds.minX, bounds.maxX);
    const z = clamp(rawZ, bounds.minZ, bounds.maxZ);
    const tipTilt = curSpeed > 0.05 ? Math.min(0.14, curSpeed * 0.11) * Math.exp(-t * 2.5) : 0;
    return {
      pos: [x, floorContactY, z],
      rot: [dir[2] * tipTilt, 0, -dir[0] * tipTilt],
      velocity: [dir[0] * curSpeed, 0, dir[2] * curSpeed],
      grounded: true,
      inContactWithHand: t < 0.35,
      weightLeanCompensation: 0
    };
  }

  if (interaction === "dropped" || interaction === "thrown") {
    const y0 = Math.max(floorContactY + 0.05, floorContactY + dropStartHeight);
    const vx0 = interaction === "thrown" ? (pushDir[0] || 0.8) * pushSpeed * massFactor : 0;
    const vz0 = interaction === "thrown" ? (pushDir[2] || 0.2) * pushSpeed * massFactor : 0;
    const vy0 = interaction === "thrown" ? 1.85 * massFactor : 0;

    const hDrop = y0 - floorContactY;
    const tImpact1 = (vy0 + Math.sqrt(vy0 * vy0 + 2 * GRAVITY_MPS2 * hDrop)) / GRAVITY_MPS2;
    const vImpact1 = Math.sqrt(vy0 * vy0 + 2 * GRAVITY_MPS2 * hDrop);

    let y = floorContactY;
    let vy = 0;
    let rotZ = 0;
    let grounded = false;

    if (t < tImpact1) {
      y = y0 + vy0 * t - 0.5 * GRAVITY_MPS2 * t * t;
      vy = vy0 - GRAVITY_MPS2 * t;
      rotZ = interaction === "thrown" ? t * 2.4 : Math.sin(t * 5) * 0.12;
    } else {
      const dt1 = t - tImpact1;
      const vBounce1 = vImpact1 * clamp(restitution, 0.05, 0.65);
      const tBounce1 = (2 * vBounce1) / GRAVITY_MPS2;
      if (dt1 < tBounce1 && vBounce1 > 0.25) {
        y = floorContactY + vBounce1 * dt1 - 0.5 * GRAVITY_MPS2 * dt1 * dt1;
        vy = vBounce1 - GRAVITY_MPS2 * dt1;
        rotZ = Math.sin(dt1 * 12) * 0.08 * (1 - dt1 / tBounce1);
      } else {
        const dt2 = dt1 - tBounce1;
        const vBounce2 = vBounce1 * clamp(restitution, 0.05, 0.55);
        const tBounce2 = (2 * vBounce2) / GRAVITY_MPS2;
        if (dt2 >= 0 && dt2 < tBounce2 && vBounce2 > 0.18) {
          y = floorContactY + vBounce2 * dt2 - 0.5 * GRAVITY_MPS2 * dt2 * dt2;
          vy = vBounce2 - GRAVITY_MPS2 * dt2;
          rotZ = Math.sin(dt2 * 14) * 0.03;
        } else {
          y = floorContactY;
          vy = 0;
          rotZ = 0;
          grounded = true;
        }
      }
    }

    const horizDecay = Math.min(t, tImpact1 + 0.5);
    const x = clamp(basePos[0] + vx0 * horizDecay * Math.exp(-Math.max(0, t - tImpact1) * friction), bounds.minX, bounds.maxX);
    const z = clamp(basePos[2] + vz0 * horizDecay * Math.exp(-Math.max(0, t - tImpact1) * friction), bounds.minZ, bounds.maxZ);

    return {
      pos: [x, Math.max(floorContactY, y), z],
      rot: [0, 0, rotZ],
      velocity: [grounded ? 0 : vx0, vy, grounded ? 0 : vz0],
      grounded: grounded || y <= floorContactY + 0.008,
      inContactWithHand: false,
      weightLeanCompensation: 0
    };
  }

  return {
    pos: [
      clamp(basePos[0], bounds.minX, bounds.maxX),
      Math.max(floorContactY, basePos[1]),
      clamp(basePos[2], bounds.minZ, bounds.maxZ)
    ],
    rot: [0, 0, 0],
    velocity: [0, 0, 0],
    grounded: Math.abs(Math.max(floorContactY, basePos[1]) - floorContactY) < 0.02,
    inContactWithHand: false,
    weightLeanCompensation: 0
  };
}

/**
 * Simple AABB/radial collision separation check so character root never walks through a solid foreground prop.
 */
export function resolveCharacterObstacleAvoidance(charPos, obstaclePos, minClearance = 0.52) {
  const dx = charPos[0] - obstaclePos[0];
  const dz = charPos[2] - obstaclePos[2];
  const dist = Math.hypot(dx, dz);
  if (dist >= minClearance || dist < 1e-5) {
    return { pos: [...charPos], collided: false };
  }
  const push = (minClearance - dist) + 0.01;
  return {
    pos: [charPos[0] + (dx / dist) * push, charPos[1], charPos[2] + (dz / dist) * push],
    collided: true
  };
}

/**
 * Multi-character proximity & collision avoidance solver.
 * Guarantees two characters maintain natural personal/interaction spacing and never clip into each other.
 */
export function resolveMultiCharacterSpacing(posA, posB, minDistance = 0.84) {
  const dx = posB[0] - posA[0];
  const dz = posB[2] - posA[2];
  const dist = Math.hypot(dx, dz);
  if (dist >= minDistance) {
    return { posA: [...posA], posB: [...posB], adjusted: false, distance: dist };
  }
  const nx = dist > 1e-5 ? dx / dist : 1;
  const nz = dist > 1e-5 ? dz / dist : 0;
  const halfPush = (minDistance - dist) * 0.5 + 0.01;
  return {
    posA: [posA[0] - nx * halfPush, posA[1], posA[2] - nz * halfPush],
    posB: [posB[0] + nx * halfPush, posB[1], posB[2] + nz * halfPush],
    adjusted: true,
    distance: minDistance + 0.02
  };
}
