// MaouEdu Post-Phase-6 — Goal-Driven Natural Action Director
// Implements the 10-stage Action Lifecycle (intention -> preparation -> anticipation ->
// movement -> contact -> execution -> reaction -> follow_through -> recovery -> idle)
// with deterministic body mechanics, foot locking, hand-tool alignment, and physical contact events.

export const ACTION_LIFECYCLE_STAGES = Object.freeze([
  "intention",
  "preparation",
  "anticipation",
  "movement",
  "contact",
  "execution",
  "reaction",
  "follow_through",
  "recovery",
  "idle"
]);

function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

function smoothstep(u) {
  const t = clamp01(u);
  return t * t * (3 - 2 * t);
}

function lerp(a, b, u) {
  return a + (b - a) * u;
}

function lerp3(a, b, u) {
  return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
}

/**
 * Resolves normalized cycle progress u in [0, 1] into one of the 10 canonical Action Lifecycle stages.
 */
export function resolveActionLifecycleStage(u) {
  const p = clamp01(u);
  if (p < 0.08) return { stage: "intention", stageIndex: 0, localU: p / 0.08 };
  if (p < 0.17) return { stage: "preparation", stageIndex: 1, localU: (p - 0.08) / 0.09 };
  if (p < 0.28) return { stage: "anticipation", stageIndex: 2, localU: (p - 0.17) / 0.11 };
  if (p < 0.42) return { stage: "movement", stageIndex: 3, localU: (p - 0.28) / 0.14 };
  if (p < 0.52) return { stage: "contact", stageIndex: 4, localU: (p - 0.42) / 0.10 };
  if (p < 0.68) return { stage: "execution", stageIndex: 5, localU: (p - 0.52) / 0.16 };
  if (p < 0.78) return { stage: "reaction", stageIndex: 6, localU: (p - 0.68) / 0.10 };
  if (p < 0.87) return { stage: "follow_through", stageIndex: 7, localU: (p - 0.78) / 0.09 };
  if (p < 0.95) return { stage: "recovery", stageIndex: 8, localU: (p - 0.87) / 0.08 };
  return { stage: "idle", stageIndex: 9, localU: (p - 0.95) / 0.05 };
}

/**
 * Evaluates a goal-driven natural character action frame from (actionType, stageProgress, tSec, spec).
 * Returns exact grounded character pose targets, IK hand targets, aligned tool transform,
 * and cause-and-effect physical events to drive construction-sequence-engine.js & environment-behavior-engine.js!
 */
export function evaluateNaturalActionFrame({
  actionType = "walk_inspect_structure",
  stageProgress = 0.5,
  tSec = 0,
  spec = null
} = {}) {
  const p = clamp01(stageProgress);
  const spawnPos = spec?.characterPlacement?.spawnPos || [1.45, 0, 0.45];
  const workPos = spec?.characterPlacement?.workPos || [1.35, 0, 0.25];
  const baseYaw = Number.isFinite(spec?.characterPlacement?.facingYaw)
    ? spec.characterPlacement.facingYaw
    : -Math.PI * 0.5;

  // Defaults for grounded natural human posture
  let rootPos = [...workPos];
  let yaw = baseYaw;
  let footPlanted = true;
  let walkCyclePhase = 0;
  let isWalking = false;
  let spineLeanX = 0.04;
  let spineYaw = 0;
  let crouchDepth = 0;
  let headTargetWorld = [0, 0.55, 0];
  let ikMode = "none";
  let leftHandWorld = null;
  let rightHandWorld = null;
  let fingerCurlLeft = 0.35;
  let fingerCurlRight = 0.35;
  let activeTool = "none";
  let toolPos = null;
  let toolRot = [0, 0, 0];
  let cycleU = p;

  const physicalEvents = {
    digCompletedRatio: 0,
    digContactImpulse: 0,
    bricksPlacedRatio: 0,
    pipeInstallRatio: 0,
    waterFillRatio: 0,
    koiTransferIndex: -1,
    koiTransferPhase: 0,
    koiInNetVisible: false,
    netBasketWorld: null,
    feedPourImpulse: 0,
    hammerStrikeImpulse: 0
  };

  // =========================================================================
  // 1. TWO-HANDED SHOVEL DIGGING (Koi Pond Stage 1 / Novel Site Prep)
  // =========================================================================
  if (actionType === "dig_pond_basin") {
    activeTool = "shovel";
    ikMode = "dual";
    rootPos = [workPos[0], 0.0, workPos[2]];
    yaw = -Math.PI * 0.55;
    footPlanted = true;

    const totalCycles = 3;
    const rawCycle = p * totalCycles;
    const cycleIdx = Math.min(totalCycles - 1, Math.floor(rawCycle));
    cycleU = rawCycle - Math.floor(rawCycle);
    const lc = resolveActionLifecycleStage(cycleU);

    // Shovel strike geometry: anticipates upward-right -> plunges into pit -> scoops soil -> tosses to mound!
    const rx = rootPos[0];
    const rz = rootPos[2];
    const highR = [rx - 0.16, 1.06, rz + 0.05];
    const highL = [rx - 0.36, 0.86, rz - 0.04];
    const plungeR = [rx - 0.28, 0.72, rz - 0.06];
    const plungeL = [rx - 0.46, 0.46, rz - 0.14];
    const tossR = [rx - 0.04, 1.02, rz - 0.26];
    const tossL = [rx - 0.24, 0.84, rz - 0.32];

    if (lc.stage === "intention" || lc.stage === "preparation") {
      rightHandWorld = lerp3([rx - 0.18, 0.90, rz + 0.02], highR, smoothstep(lc.localU));
      leftHandWorld = lerp3([rx - 0.35, 0.74, rz - 0.02], highL, smoothstep(lc.localU));
      spineLeanX = lerp(0.06, -0.06, lc.localU);
      crouchDepth = 0.03;
    } else if (lc.stage === "anticipation") {
      rightHandWorld = highR;
      leftHandWorld = highL;
      spineLeanX = -0.08;
      spineYaw = 0.14;
      crouchDepth = 0.02;
    } else if (lc.stage === "movement") {
      const s = smoothstep(lc.localU);
      rightHandWorld = lerp3(highR, plungeR, s);
      leftHandWorld = lerp3(highL, plungeL, s);
      spineLeanX = lerp(-0.08, 0.30, s);
      crouchDepth = lerp(0.02, 0.14, s);
    } else if (lc.stage === "contact" || lc.stage === "execution") {
      const s = lc.stage === "contact" ? lc.localU * 0.4 : 0.4 + lc.localU * 0.6;
      rightHandWorld = lerp3(plungeR, [plungeR[0] - 0.04, plungeR[1] - 0.04, plungeR[2]], Math.sin(s * Math.PI));
      leftHandWorld = lerp3(plungeL, [plungeL[0] - 0.05, plungeL[1] - 0.05, plungeL[2]], Math.sin(s * Math.PI));
      spineLeanX = 0.32;
      crouchDepth = 0.15;
      physicalEvents.digContactImpulse = lc.stage === "contact" ? Math.sin(lc.localU * Math.PI) : 0.65 * (1 - lc.localU);
    } else if (lc.stage === "reaction" || lc.stage === "follow_through") {
      const s = lc.stage === "reaction" ? lc.localU * 0.5 : 0.5 + lc.localU * 0.5;
      rightHandWorld = lerp3(plungeR, tossR, smoothstep(s));
      leftHandWorld = lerp3(plungeL, tossL, smoothstep(s));
      spineLeanX = lerp(0.32, 0.04, s);
      spineYaw = lerp(0, -0.22, s);
      crouchDepth = lerp(0.15, 0.03, s);
      physicalEvents.digContactImpulse = lc.stage === "reaction" ? 0.9 * (1 - lc.localU) : 0.25;
    } else {
      const s = smoothstep(lc.localU);
      rightHandWorld = lerp3(tossR, [rx - 0.18, 0.90, rz + 0.02], s);
      leftHandWorld = lerp3(tossL, [rx - 0.35, 0.74, rz - 0.02], s);
      spineLeanX = 0.06;
      crouchDepth = 0.02;
    }

    // Monotonic pit depth progression linked directly to completed shovel contacts!
    const strokeAdvance = lc.stageIndex >= 5 ? 1.0 : lc.stageIndex === 4 ? lc.localU : 0.0;
    physicalEvents.digCompletedRatio = clamp01((cycleIdx + strokeAdvance) / totalCycles);

    // Align shovel shaft directly between rightHandWorld (upper grip) and leftHandWorld (lower shaft)!
    const midX = (rightHandWorld[0] + leftHandWorld[0]) * 0.5;
    const midY = (rightHandWorld[1] + leftHandWorld[1]) * 0.5;
    const midZ = (rightHandWorld[2] + leftHandWorld[2]) * 0.5;
    const dx = rightHandWorld[0] - leftHandWorld[0];
    const dy = rightHandWorld[1] - leftHandWorld[1];
    const dz = rightHandWorld[2] - leftHandWorld[2];
    toolPos = [midX, midY, midZ];
    toolRot = [Math.atan2(dz, Math.max(0.05, dy)), 0, -Math.atan2(dx, Math.max(0.05, dy))];
    fingerCurlLeft = 0.88;
    fingerCurlRight = 0.88;
    headTargetWorld = [0.15, -0.25, 0.20];

  // =========================================================================
  // 2. LAYING BRICK MASONRY COURSES (Koi Pond Stage 2)
  // =========================================================================
  } else if (actionType === "lay_brick_wall") {
    activeTool = "brick";
    ikMode = "dual";
    rootPos = [workPos[0] - 0.04, 0.0, workPos[2] + 0.02];
    yaw = -Math.PI * 0.56;
    footPlanted = true;

    const totalCourses = 5;
    const rawCourse = p * totalCourses;
    const courseIdx = Math.min(totalCourses - 1, Math.floor(rawCourse));
    cycleU = rawCourse - Math.floor(rawCourse);
    const lc = resolveActionLifecycleStage(cycleU);

    const rx = rootPos[0];
    const rz = rootPos[2];
    const pickPos = [rx - 0.14, 0.54, rz + 0.24];
    const carryPos = [rx - 0.24, 0.82, rz + 0.06];
    const wallY = 0.22 + (courseIdx / totalCourses) * 0.42;
    const placePos = [rx - 0.42, wallY, rz - 0.08 + ((courseIdx % 3) - 1) * 0.14];

    let brickTarget = carryPos;
    if (lc.stageIndex <= 2) {
      brickTarget = lerp3(pickPos, carryPos, smoothstep(lc.stageIndex === 0 ? 0 : lc.stageIndex === 1 ? lc.localU * 0.6 : 0.6 + lc.localU * 0.4));
      crouchDepth = lc.stageIndex <= 1 ? 0.12 : 0.04;
      spineLeanX = lc.stageIndex <= 1 ? 0.24 : 0.10;
    } else if (lc.stageIndex === 3) {
      brickTarget = lerp3(carryPos, placePos, smoothstep(lc.localU));
      crouchDepth = lerp(0.04, 0.14, lc.localU);
      spineLeanX = lerp(0.10, 0.28, lc.localU);
    } else if (lc.stageIndex <= 6) {
      brickTarget = [placePos[0], placePos[1] - 0.02 * Math.sin(lc.localU * Math.PI), placePos[2]];
      crouchDepth = 0.15;
      spineLeanX = 0.28;
    } else {
      brickTarget = lerp3(placePos, pickPos, smoothstep(lc.localU));
      crouchDepth = lerp(0.15, 0.04, lc.localU);
      spineLeanX = lerp(0.28, 0.08, lc.localU);
    }

    rightHandWorld = [brickTarget[0], brickTarget[1], brickTarget[2] + 0.09];
    leftHandWorld = [brickTarget[0], brickTarget[1], brickTarget[2] - 0.09];
    toolPos = [...brickTarget];
    toolRot = [0, Math.PI * 0.5, 0];
    fingerCurlLeft = 0.85;
    fingerCurlRight = 0.85;
    headTargetWorld = [...placePos];

    const courseDone = lc.stageIndex >= 5 ? 1.0 : lc.stageIndex === 4 ? lc.localU : 0.0;
    physicalEvents.bricksPlacedRatio = clamp01((courseIdx + courseDone) / totalCourses);

  // =========================================================================
  // 3. INSTALLING TRICKLE FILTER & TIGHTENING PIPES (Stage 3 / Novel Conduits)
  // =========================================================================
  } else if (actionType === "install_filter_pipes") {
    activeTool = "pipe_wrench";
    ikMode = "right";
    const isKoi = spec?.concept?.environmentCategory === "koi_pond";
    rootPos = isKoi ? [-1.52, 0.0, 0.72] : [-0.72, 0.0, 0.48];
    yaw = isKoi ? Math.PI * 0.92 : Math.PI * 0.85;
    footPlanted = true;

    const totalTurns = 3;
    const rawTurn = p * totalTurns;
    cycleU = rawTurn - Math.floor(rawTurn);
    const lc = resolveActionLifecycleStage(cycleU);

    const valveWorld = isKoi ? [-1.42, 0.62, 0.25] : [-0.88, 0.58, -0.05];
    const torqueArc = lc.stageIndex >= 4 && lc.stageIndex <= 6 ? Math.sin(lc.localU * Math.PI) * 0.16 : 0;
    rightHandWorld = [valveWorld[0] + 0.06, valveWorld[1] + torqueArc, valveWorld[2] + 0.12];
    spineLeanX = 0.14 + torqueArc * 0.45;
    crouchDepth = 0.05;
    toolPos = [...rightHandWorld];
    toolRot = [0.2, yaw, -0.35 + torqueArc * 3.2];
    fingerCurlRight = 0.90;
    headTargetWorld = [...valveWorld];
    physicalEvents.pipeInstallRatio = clamp01(p);

  // =========================================================================
  // 4. OPENING WATER VALVE & FILLING POND (Koi Pond Stage 4)
  // =========================================================================
  } else if (actionType === "fill_pond_water") {
    activeTool = "none";
    ikMode = "right";
    rootPos = [-1.52, 0.0, 0.78];
    yaw = Math.PI * 0.68;
    footPlanted = true;
    const lc = resolveActionLifecycleStage(p);

    const valvePos = [-1.38, 0.60, 0.34];
    const openGesture = lc.stageIndex <= 3 ? smoothstep(p / 0.35) : 1.0;
    if (p < 0.35) {
      rightHandWorld = lerp3([-1.24, 0.78, 0.62], valvePos, openGesture);
      spineLeanX = 0.12 * openGesture;
    } else {
      // Gestures smoothly from clear grass beside pond toward rising water surface!
      rightHandWorld = [-1.15, 0.95 + Math.sin(tSec * 2.4) * 0.04, 0.64];
      spineLeanX = 0.05;
    }
    headTargetWorld = [0.0, -0.10, 0.25];
    physicalEvents.waterFillRatio = clamp01(Math.max(0, (p - 0.08) / 0.88));

  // =========================================================================
  // 5. GENTLY TRANSFERRING KOI FISH WITH LONG-HANDLED NET (Koi Pond Stage 5)
  // =========================================================================
  } else if (actionType === "transfer_koi_net") {
    activeTool = "fish_net";
    ikMode = "dual";
    rootPos = [workPos[0] - 0.04, 0.0, workPos[2] + 0.06];
    yaw = -Math.PI * 0.56;
    footPlanted = true;

    const totalTransfers = 4;
    const rawT = p * totalTransfers;
    const fishIdx = Math.min(totalTransfers - 1, Math.floor(rawT));
    cycleU = rawT - Math.floor(rawT);
    const lc = resolveActionLifecycleStage(cycleU);

    const rx = rootPos[0];
    const rz = rootPos[2];
    const liftR = [rx - 0.16, 1.04, rz + 0.14];
    const liftL = [rx - 0.34, 0.88, rz + 0.08];
    const dipR = [rx - 0.32, 0.80, rz - 0.06];
    const dipL = [rx - 0.54, 0.60, rz - 0.12];

    const dipAmt =
      lc.stageIndex <= 2
        ? 0.0
        : lc.stageIndex === 3
          ? smoothstep(lc.localU)
          : lc.stageIndex <= 6
            ? 1.0
            : 1.0 - smoothstep(lc.localU);

    rightHandWorld = lerp3(liftR, dipR, dipAmt);
    leftHandWorld = lerp3(liftL, dipL, dipAmt);
    spineLeanX = lerp(0.06, 0.24, dipAmt);
    crouchDepth = lerp(0.02, 0.10, dipAmt);

    const midX = (rightHandWorld[0] + leftHandWorld[0]) * 0.5;
    const midY = (rightHandWorld[1] + leftHandWorld[1]) * 0.5;
    const midZ = (rightHandWorld[2] + leftHandWorld[2]) * 0.5;
    const dx = rightHandWorld[0] - leftHandWorld[0];
    const dy = rightHandWorld[1] - leftHandWorld[1];
    const dz = rightHandWorld[2] - leftHandWorld[2];
    toolPos = [midX, midY, midZ];
    toolRot = [Math.atan2(dz, Math.max(0.08, dy)), 0, -Math.atan2(dx, Math.max(0.08, dy))];
    fingerCurlLeft = 0.85;
    fingerCurlRight = 0.85;
    headTargetWorld = [0.25, -0.08, 0.20];

    // Exact world coordinate of the net basket tip clamped cleanly inside pond water so koi NEVER touch rim!
    const netBasketWorld = [
      Math.max(-0.82, Math.min(0.76, leftHandWorld[0] - 0.38)),
      Math.max(-0.20, Math.min(-0.08, leftHandWorld[1] - 0.56)),
      Math.max(-0.28, Math.min(0.68, leftHandWorld[2] - 0.06))
    ];
    physicalEvents.koiTransferIndex = fishIdx;
    physicalEvents.koiTransferPhase = cycleU;
    physicalEvents.koiInNetVisible = lc.stageIndex < 5;
    physicalEvents.netBasketWorld = netBasketWorld;

  // =========================================================================
  // 6. POURING CHICKEN FEED (Chicken Farm Action Benchmark!)
  // =========================================================================
  } else if (actionType === "pour_chicken_feed") {
    activeTool = "feed_scoop";
    ikMode = "right";
    rootPos = [workPos[0] + 0.12, 0.0, workPos[2] + 0.08];
    yaw = -0.58;
    footPlanted = true;

    const totalPours = 2;
    const rawPour = p * totalPours;
    cycleU = rawPour - Math.floor(rawPour);
    const lc = resolveActionLifecycleStage(cycleU);

    const feederPos = [0.35, 0.44, 0.55];
    const restPos = [rootPos[0] - 0.12, 0.78, rootPos[2] - 0.18];
    const reach =
      lc.stageIndex <= 2
        ? 0.2
        : lc.stageIndex === 3
          ? 0.2 + 0.8 * smoothstep(lc.localU)
          : lc.stageIndex <= 6
            ? 1.0
            : 1.0 - 0.8 * smoothstep(lc.localU);

    rightHandWorld = lerp3(restPos, [feederPos[0] + 0.12, feederPos[1] + 0.12, feederPos[2] + 0.14], reach);
    const pourTilt = lc.stageIndex >= 4 && lc.stageIndex <= 6 ? 0.65 * Math.sin(clamp01((cycleU - 0.42) / 0.36) * Math.PI) : 0;
    spineLeanX = lerp(0.06, 0.22, reach);
    crouchDepth = lerp(0.02, 0.08, reach);
    toolPos = [...rightHandWorld];
    toolRot = [pourTilt + 0.25, yaw, 0.18];
    fingerCurlRight = 0.82;
    headTargetWorld = [feederPos[0], 0.18, feederPos[2]];
    physicalEvents.feedPourImpulse = pourTilt > 0.1 ? pourTilt : 0;

  // =========================================================================
  // 7. HAMMERING WOODEN BEAMS / BUILDING FRAME (Treehouse & Novel Construction!)
  // =========================================================================
  } else if (actionType === "assemble_wooden_beams") {
    activeTool = "hammer";
    ikMode = "right";
    rootPos = [workPos[0], 0.0, workPos[2]];
    yaw = -0.35;
    footPlanted = true;

    const strikes = 4;
    const rawS = p * strikes;
    cycleU = rawS - Math.floor(rawS);
    const lc = resolveActionLifecycleStage(cycleU);

    const rx = rootPos[0];
    const rz = rootPos[2];
    const cocked = [rx - 0.04, 1.24, rz - 0.12];
    const hit = [rx - 0.14, 0.94, rz - 0.34];
    let swing = 0;
    if (lc.stageIndex === 2) swing = -0.15 * lc.localU;
    else if (lc.stageIndex === 3) swing = smoothstep(lc.localU);
    else if (lc.stageIndex === 4 || lc.stageIndex === 5) swing = 1.0;
    else if (lc.stageIndex >= 6) swing = 1.0 - smoothstep((cycleU - 0.68) / 0.32);

    rightHandWorld = lerp3(cocked, hit, Math.max(0, swing));
    spineLeanX = 0.08 + Math.max(0, swing) * 0.14;
    toolPos = [...rightHandWorld];
    toolRot = [-0.45 + Math.max(0, swing) * 1.15, yaw, 0.08];
    fingerCurlRight = 0.92;
    headTargetWorld = [0.0, 1.35, -0.15];
    physicalEvents.hammerStrikeImpulse = lc.stageIndex === 4 ? Math.sin(lc.localU * Math.PI) : 0;

  // =========================================================================
  // 8. NATURAL WALKING APPROACH / INSPECTION / EDUCATIONAL EXPLANATION
  // =========================================================================
  } else {
    activeTool = "none";
    const walkFrac = Math.min(1, p / 0.48);
    if (actionType.startsWith("walk_") && walkFrac < 1) {
      isWalking = true;
      footPlanted = false;
      const u = smoothstep(walkFrac);
      rootPos = lerp3(spawnPos, workPos, u);
      const dx = workPos[0] - spawnPos[0];
      const dz = workPos[2] - spawnPos[2];
      yaw = Math.hypot(dx, dz) > 0.05 ? Math.atan2(dx, dz) : baseYaw;
      walkCyclePhase = p * 12.0;
      spineLeanX = 0.08;
    } else {
      isWalking = false;
      footPlanted = true;
      rootPos = [...workPos];
      yaw = baseYaw;
      spineLeanX = 0.05 + Math.sin(tSec * 1.8) * 0.015;
      // Natural educational pointing / open-hand presentation toward hero structure!
      ikMode = "right";
      const mainPos = spec?.mainStructures?.[0]?.pos || [0, 0.6, 0];
      const gestureWave = Math.sin(tSec * 2.3) * 0.04;
      rightHandWorld = [
        rootPos[0] + Math.sin(yaw) * 0.36 + 0.12,
        0.92 + gestureWave,
        rootPos[2] + Math.cos(yaw) * 0.36
      ];
      headTargetWorld = [mainPos[0], Math.max(0.45, mainPos[1] + 0.45), mainPos[2]];
    }
  }

  const lifecycle = resolveActionLifecycleStage(cycleU);
  return {
    actionType,
    lifecycleStage: lifecycle.stage,
    lifecycleIndex: lifecycle.stageIndex,
    cycleU: Number(cycleU.toFixed(4)),
    rootPos,
    yaw,
    footPlanted,
    isWalking,
    walkCyclePhase,
    spineLeanX,
    spineYaw,
    crouchDepth,
    headTargetWorld,
    ikMode,
    leftHandWorld,
    rightHandWorld,
    fingerCurlLeft,
    fingerCurlRight,
    activeTool,
    toolPos,
    toolRot,
    physicalEvents
  };
}
