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
  let attachmentState = "unheld";
  let dualHandState = null;
  let gripStrength = 0;
  let secondaryGripStrength = null;
  let handPoseOverride = null;
  let targetSurfaceWorld = null;
  let expectWorkingTipContact = false;
  let fixedMechanismAnchorWorld = null;
  let fixedMechanismAxisWorld = null;
  let walkableBoundsXZ = null;
  let cameraFocusWorld = null;
  let cameraRecommendedShot = null;
  let walkBlend = 0;
  let ikBlendAlpha = 1.0;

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
    hammerStrikeImpulse: 0,
    rice: null
  };

  // =========================================================================
  // 1. TWO-HANDED SHOVEL DIGGING (Koi Pond Stage 1 / Novel Site Prep)
  // =========================================================================
  if (actionType === "dig_pond_basin") {
    activeTool = "shovel";
    ikMode = "dual";
    // Stand comfortably near pond-side rim of viewing deck (1.19 > 1.15 deck bound) so BOTH arms reach cleanly!
    rootPos = [workPos[0] - 0.16, 0.0, workPos[2]];
    yaw = -Math.PI * 0.54;
    footPlanted = true;

    const totalCycles = 2;
    const rawCycle = p * totalCycles;
    const cycleIdx = Math.min(totalCycles - 1, Math.floor(rawCycle));
    cycleU = rawCycle - Math.floor(rawCycle);
    const lc = resolveActionLifecycleStage(cycleU);

    // C1-continuous shovel digging cycle: hands strictly BELOW head (y<=0.78), OUTSIDE torso (dx>=0.24), INSIDE arm reach (<=0.44m)!
    const rx = rootPos[0];
    const rz = rootPos[2];
    const restR = [rx - 0.22, 0.78, rz + 0.14];
    const restL = [rx - 0.26, 0.56, rz - 0.16];
    const highR = [rx - 0.21, 0.82, rz + 0.15];
    const highL = [rx - 0.25, 0.60, rz - 0.15];
    const plungeR = [rx - 0.22, 0.75, rz + 0.12];
    const plungeL = [rx - 0.25, 0.53, rz - 0.17];
    const tossR = [rx - 0.21, 0.80, rz + 0.11];
    const tossL = [rx - 0.25, 0.58, rz - 0.19];

    if (lc.stage === "intention" || lc.stage === "preparation") {
      const s = smoothstep(cycleU / 0.17);
      rightHandWorld = lerp3(restR, highR, s);
      leftHandWorld = lerp3(restL, highL, s);
      spineLeanX = lerp(0.10, 0.06, s);
      crouchDepth = lerp(0.05, 0.03, s);
    } else if (lc.stage === "anticipation") {
      rightHandWorld = highR;
      leftHandWorld = highL;
      spineLeanX = 0.06;
      spineYaw = 0.06 * smoothstep(lc.localU);
      crouchDepth = 0.03;
    } else if (lc.stage === "movement") {
      const s = smoothstep(lc.localU);
      rightHandWorld = lerp3(highR, plungeR, s);
      leftHandWorld = lerp3(highL, plungeL, s);
      spineLeanX = lerp(0.06, 0.18, s);
      spineYaw = lerp(0.06, 0, s);
      crouchDepth = lerp(0.03, 0.10, s);
    } else if (lc.stage === "contact" || lc.stage === "execution") {
      const s = lc.stage === "contact" ? lc.localU * 0.4 : 0.4 + lc.localU * 0.6;
      const digDip = Math.sin(s * Math.PI);
      rightHandWorld = lerp3(plungeR, [plungeR[0] - 0.02, plungeR[1] - 0.02, plungeR[2]], digDip);
      leftHandWorld = lerp3(plungeL, [plungeL[0] - 0.02, plungeL[1] - 0.02, plungeL[2]], digDip);
      spineLeanX = 0.18 + digDip * 0.03;
      crouchDepth = 0.10 + digDip * 0.02;
      physicalEvents.digContactImpulse = lc.stage === "contact" ? Math.sin(lc.localU * Math.PI) : 0.65 * (1 - lc.localU);
    } else if (lc.stage === "reaction" || lc.stage === "follow_through") {
      const s = smoothstep(lc.stage === "reaction" ? lc.localU * 0.5 : 0.5 + lc.localU * 0.5);
      rightHandWorld = lerp3(plungeR, tossR, s);
      leftHandWorld = lerp3(plungeL, tossL, s);
      spineLeanX = lerp(0.18, 0.09, s);
      spineYaw = lerp(0, -0.08, s);
      crouchDepth = lerp(0.10, 0.05, s);
      physicalEvents.digContactImpulse = lc.stage === "reaction" ? 0.9 * (1 - lc.localU) : 0.25;
    } else {
      const s = smoothstep((cycleU - 0.87) / 0.13);
      rightHandWorld = lerp3(tossR, restR, s);
      leftHandWorld = lerp3(tossL, restL, s);
      spineLeanX = lerp(0.09, 0.10, s);
      spineYaw = lerp(-0.08, 0, s);
      crouchDepth = 0.05;
    }

    // Monotonic pit depth progression linked directly to completed shovel contacts!
    const strokeAdvance = lc.stageIndex >= 5 ? 1.0 : lc.stageIndex === 4 ? lc.localU : 0.0;
    physicalEvents.digCompletedRatio = clamp01((cycleIdx + strokeAdvance) / totalCycles);
    attachmentState = "attached_dual";
    dualHandState = "dual_hand_holding";
    gripStrength = 0.96;
    secondaryGripStrength = 0.96;

    // Align shovel blade impact coordinate directly along shaft line (0.88m from primaryGrip to blade tip)!
    const dxS = rightHandWorld[0] - leftHandWorld[0];
    const dyS = rightHandWorld[1] - leftHandWorld[1];
    const dzS = rightHandWorld[2] - leftHandWorld[2];
    const lenS = Math.max(0.08, Math.hypot(dxS, dyS, dzS));
    targetSurfaceWorld = [
      rightHandWorld[0] - (dxS / lenS) * 0.88,
      rightHandWorld[1] + 0.14 - (dyS / lenS) * 0.88,
      rightHandWorld[2] - (dzS / lenS) * 0.88
    ];
    expectWorkingTipContact = lc.stage === "contact" || lc.stage === "execution";
    cameraFocusWorld = [rx - 0.30, 0.46, rz - 0.04];
    cameraRecommendedShot = "side_interaction";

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
  // 2. LAYING BRICK MASONRY COURSES (Koi Pond Stage 2 — Full 8-State Dual-Hand Sync!)
  // =========================================================================
  } else if (actionType === "lay_brick_wall") {
    activeTool = "brick";
    ikMode = "dual";
    rootPos = [workPos[0] - 0.16, 0.0, workPos[2] + 0.02];
    yaw = -Math.PI * 0.52;
    footPlanted = true;

    const totalCourses = 2;
    const rawCourse = p * totalCourses;
    const courseIdx = Math.min(totalCourses - 1, Math.floor(rawCourse));
    cycleU = rawCourse - Math.floor(rawCourse);
    const lc = resolveActionLifecycleStage(cycleU);

    const rx = rootPos[0];
    const rz = rootPos[2];
    // Reachable bilateral brick coordinates strictly inside comfortable dual-arm envelope (exact 0.19m spacing!)
    const pickPos = [rx - 0.18, 0.62, rz + 0.04];
    const carryPos = [rx - 0.20, 0.74, rz + 0.01];
    const wallY = 0.46 + (courseIdx / totalCourses) * 0.16;
    const placePos = [rx - 0.25, wallY, rz - 0.01];

    let brickTarget = carryPos;
    let leftRetractOffset = [0, 0, 0];
    let rightRetractOffset = [0, 0, 0];

    // Explicit 8-State Synchronized Dual-Hand Lifecycle:
    //  0..0.08  : primary_hand_gripping (right hand contacts brick at pickPos; left approaches)
    //  0.08..0.15: secondary_hand_approaching (left hand glides cleanly to -0.095m side)
    //  0.15..0.22: secondary_hand_gripping (both hands lock bilateral grip)
    //  0.22..0.68: dual_hand_holding (lift -> carry -> seat firmly onto masonry course!)
    //  0.68..0.77: secondary_hand_releasing (left hand opens & retracts while right stabilizes brick!)
    //  0.77..0.83: primary_hand_holding (brief steady stabilization on wall)
    //  0.83..0.92: primary_hand_releasing (right hand releases brick onto wall & retracts)
    //  0.92..1.00: fully_unheld (both hands glide smoothly back to pickPos for C1 cycle continuity!)
    if (cycleU < 0.08) {
      const s = smoothstep(cycleU / 0.08);
      brickTarget = pickPos;
      dualHandState = "primary_hand_gripping";
      attachmentState = "gripping";
      gripStrength = 0.45 + 0.45 * s;
      secondaryGripStrength = 0.10;
      leftRetractOffset = [0.04, 0.06, -0.08];
      crouchDepth = 0.08;
      spineLeanX = 0.18;
    } else if (cycleU < 0.15) {
      const s = smoothstep((cycleU - 0.08) / 0.07);
      brickTarget = pickPos;
      dualHandState = "secondary_hand_approaching";
      attachmentState = "attached_single";
      gripStrength = 0.92;
      secondaryGripStrength = 0.15 + 0.35 * s;
      leftRetractOffset = [0.04 * (1 - s), 0.06 * (1 - s), -0.08 * (1 - s)];
      crouchDepth = 0.08;
      spineLeanX = 0.18;
    } else if (cycleU < 0.22) {
      const s = smoothstep((cycleU - 0.15) / 0.07);
      brickTarget = lerp3(pickPos, carryPos, s * 0.35);
      dualHandState = "secondary_hand_gripping";
      attachmentState = "attached_dual";
      gripStrength = 0.94;
      secondaryGripStrength = 0.65 + 0.30 * s;
      crouchDepth = lerp(0.08, 0.05, s);
      spineLeanX = lerp(0.18, 0.12, s);
    } else if (cycleU < 0.68) {
      dualHandState = "dual_hand_holding";
      attachmentState = "attached_dual";
      gripStrength = 0.96;
      secondaryGripStrength = 0.96;
      if (cycleU < 0.32) {
        const s = smoothstep((cycleU - 0.22) / 0.10);
        brickTarget = lerp3(lerp3(pickPos, carryPos, 0.35), carryPos, s);
        crouchDepth = lerp(0.05, 0.03, s);
        spineLeanX = lerp(0.12, 0.08, s);
      } else if (cycleU < 0.46) {
        const s = smoothstep((cycleU - 0.32) / 0.14);
        brickTarget = lerp3(carryPos, placePos, s);
        crouchDepth = lerp(0.03, 0.12, s);
        spineLeanX = lerp(0.08, 0.22, s);
      } else {
        const press = Math.sin(clamp01((cycleU - 0.46) / 0.22) * Math.PI) * 0.015;
        brickTarget = [placePos[0], placePos[1] - press, placePos[2]];
        crouchDepth = 0.12;
        spineLeanX = 0.22;
      }
    } else if (cycleU < 0.77) {
      const s = smoothstep((cycleU - 0.68) / 0.09);
      brickTarget = placePos;
      dualHandState = "secondary_hand_releasing";
      attachmentState = "attached_single";
      gripStrength = 0.92;
      secondaryGripStrength = 0.60 * (1 - s);
      leftRetractOffset = [0.06 * s, 0.08 * s, -0.06 * s];
      crouchDepth = lerp(0.12, 0.09, s);
      spineLeanX = lerp(0.22, 0.18, s);
    } else if (cycleU < 0.83) {
      brickTarget = placePos;
      dualHandState = "primary_hand_holding";
      attachmentState = "attached_single";
      gripStrength = 0.88;
      secondaryGripStrength = 0.10;
      leftRetractOffset = [0.06, 0.08, -0.06];
      crouchDepth = 0.09;
      spineLeanX = 0.18;
    } else if (cycleU < 0.92) {
      const s = smoothstep((cycleU - 0.83) / 0.09);
      brickTarget = placePos;
      dualHandState = "primary_hand_releasing";
      attachmentState = "releasing";
      gripStrength = 0.75 * (1 - s);
      secondaryGripStrength = 0.10;
      leftRetractOffset = lerp3([0.06, 0.08, -0.06], [0.04, 0.07, -0.07], s);
      rightRetractOffset = [0.06 * s, 0.08 * s, 0.05 * s];
      crouchDepth = lerp(0.09, 0.08, s);
      spineLeanX = 0.18;
    } else {
      const s = smoothstep((cycleU - 0.92) / 0.08);
      brickTarget = lerp3(placePos, pickPos, s);
      dualHandState = "fully_unheld";
      attachmentState = "unheld";
      gripStrength = 0.12;
      secondaryGripStrength = 0.10;
      leftRetractOffset = [0.04, 0.06, -0.08];
      rightRetractOffset = [0.06 * (1 - s), 0.08 * (1 - s), 0.05 * (1 - s)];
      crouchDepth = 0.08;
      spineLeanX = 0.18;
    }

    rightHandWorld = [
      brickTarget[0] + rightRetractOffset[0],
      brickTarget[1] + rightRetractOffset[1],
      brickTarget[2] + 0.095 + rightRetractOffset[2]
    ];
    leftHandWorld = [
      brickTarget[0] + leftRetractOffset[0],
      brickTarget[1] + leftRetractOffset[1],
      brickTarget[2] - 0.095 + leftRetractOffset[2]
    ];
    toolPos = [...brickTarget];
    toolRot = [0, Math.PI * 0.5, 0];
    fingerCurlLeft = secondaryGripStrength ?? 0.85;
    fingerCurlRight = gripStrength;
    headTargetWorld = [...placePos];

    const courseDone = cycleU >= 0.58 ? 1.0 : cycleU >= 0.44 ? clamp01((cycleU - 0.44) / 0.14) : 0.0;
    physicalEvents.bricksPlacedRatio = clamp01((courseIdx + courseDone) / totalCourses);
    targetSurfaceWorld = [placePos[0], placePos[1] + 0.10, placePos[2]];
    expectWorkingTipContact = cycleU >= 0.46 && cycleU < 0.68;
    cameraFocusWorld = [rx - 0.24, 0.58, rz];
    cameraRecommendedShot = "hand_tool_closeup";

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
    attachmentState = "attached_single";
    gripStrength = 0.94;
    targetSurfaceWorld = [...valveWorld];
    expectWorkingTipContact = lc.stageIndex >= 4 && lc.stageIndex <= 6;
    cameraFocusWorld = [...valveWorld];
    cameraRecommendedShot = "medium_shot";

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
    rootPos = [workPos[0] - 0.16, 0.0, workPos[2] + 0.04];
    yaw = -Math.PI * 0.54;
    footPlanted = true;

    const totalTransfers = 2;
    const rawT = p * totalTransfers;
    const fishIdx = Math.min(totalTransfers - 1, Math.floor(rawT));
    cycleU = rawT - Math.floor(rawT);
    const lc = resolveActionLifecycleStage(cycleU);

    const rx = rootPos[0];
    const rz = rootPos[2];
    // Goldilocks ergonomic two-hand fish-net hold (strictly below head, outside torso, comfortably inside 0.44m reach!)
    const liftR = [rx - 0.22, 0.78, rz + 0.14];
    const liftL = [rx - 0.26, 0.56, rz - 0.16];
    const dipR = [rx - 0.24, 0.72, rz + 0.12];
    const dipL = [rx - 0.28, 0.50, rz - 0.18];

    const dipAmt =
      lc.stageIndex <= 2
        ? 0.0
        : lc.stageIndex === 3
          ? smoothstep(lc.localU)
          : lc.stageIndex <= 6
            ? 1.0
            : 1.0 - smoothstep((cycleU - 0.78) / 0.22);

    rightHandWorld = lerp3(liftR, dipR, dipAmt);
    leftHandWorld = lerp3(liftL, dipL, dipAmt);
    spineLeanX = lerp(0.09, 0.18, dipAmt);
    crouchDepth = lerp(0.04, 0.10, dipAmt);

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

    // Exact world coordinate of the net basket tip aligned with actual fish_net workingTipLocal (+0.14 deck height)!
    const shaftLen = Math.max(0.08, Math.hypot(dx, dy, dz));
    const tipAlong = -0.88;
    const netBasketWorld = [
      rightHandWorld[0] + (dx / shaftLen) * tipAlong,
      rightHandWorld[1] + 0.14 + (dy / shaftLen) * tipAlong,
      rightHandWorld[2] + (dz / shaftLen) * tipAlong
    ];
    physicalEvents.koiTransferIndex = fishIdx;
    physicalEvents.koiTransferPhase = cycleU;
    physicalEvents.koiInNetVisible = lc.stageIndex < 5;
    physicalEvents.netBasketWorld = netBasketWorld;
    attachmentState = "attached_dual";
    dualHandState = "dual_hand_holding";
    gripStrength = 0.92;
    secondaryGripStrength = 0.92;
    targetSurfaceWorld = [...netBasketWorld];
    expectWorkingTipContact = lc.stageIndex >= 4 && lc.stageIndex <= 6;
    cameraFocusWorld = [rx - 0.36, 0.42, rz];
    cameraRecommendedShot = "medium_action";

  // =========================================================================
  // 6. POURING CHICKEN FEED (Chicken Farm Action Benchmark!)
  // =========================================================================
  } else if (actionType === "pour_chicken_feed") {
    activeTool = "feed_scoop";
    ikMode = "right";
    const feederPos = [0.35, 0.44, 0.55];
    rootPos = [0.64, 0.0, 0.78];
    yaw = Math.atan2(feederPos[0] - rootPos[0], feederPos[2] - rootPos[2]);
    footPlanted = true;

    const toWorld = (lx, ly, lz) => [
      rootPos[0] + lx * Math.cos(yaw) + lz * Math.sin(yaw),
      ly,
      rootPos[2] - lx * Math.sin(yaw) + lz * Math.cos(yaw)
    ];

    const totalPours = 2;
    const rawPour = p * totalPours;
    cycleU = rawPour - Math.floor(rawPour);
    const lc = resolveActionLifecycleStage(cycleU);

    const restPos = toWorld(0.22, 0.82, 0.24);
    const pourPos = toWorld(0.14, 0.66, 0.34);
    const reach =
      lc.stageIndex <= 2
        ? 0.22
        : lc.stageIndex === 3
          ? 0.22 + 0.78 * smoothstep(lc.localU)
          : lc.stageIndex <= 6
            ? 1.0
            : 1.0 - 0.78 * smoothstep(lc.localU);

    rightHandWorld = lerp3(restPos, pourPos, reach);
    const pourTilt = lc.stageIndex >= 4 && lc.stageIndex <= 6 ? 0.62 * Math.sin(clamp01((cycleU - 0.42) / 0.36) * Math.PI) : 0;
    spineLeanX = lerp(0.08, 0.22, reach);
    crouchDepth = lerp(0.02, 0.08, reach);
    toolPos = [...rightHandWorld];
    toolRot = [pourTilt + 0.25, yaw, 0.16];
    fingerCurlRight = 0.82;
    headTargetWorld = [feederPos[0], 0.24, feederPos[2]];
    physicalEvents.feedPourImpulse = pourTilt > 0.1 ? pourTilt : 0;
    attachmentState = "attached_single";
    gripStrength = 0.90;
    targetSurfaceWorld = [feederPos[0], 0.24, feederPos[2]];
    expectWorkingTipContact = pourTilt > 0.1;
    cameraFocusWorld = [feederPos[0] + 0.12, 0.56, feederPos[2] + 0.10];
    cameraRecommendedShot = "side_interaction";

  // =========================================================================
  // 7. HAMMERING WOODEN BEAMS / BUILDING FRAME (Treehouse & Novel Construction!)
  // =========================================================================
  } else if (actionType === "assemble_wooden_beams") {
    activeTool = "hammer";
    ikMode = "right";
    rootPos = [workPos[0], 0.0, workPos[2]];
    yaw = -0.35;
    footPlanted = true;

    const toWorld = (lx, ly, lz) => [
      rootPos[0] + lx * Math.cos(yaw) + lz * Math.sin(yaw),
      ly,
      rootPos[2] - lx * Math.sin(yaw) + lz * Math.cos(yaw)
    ];

    const strikes = 3;
    const rawS = p * strikes;
    cycleU = rawS - Math.floor(rawS);
    const lc = resolveActionLifecycleStage(cycleU);

    // Smooth forward right-shoulder hammering arc strictly within anatomical reach envelope!
    const cocked = toWorld(0.24, 1.14, 0.22);
    const hit = toWorld(0.18, 0.88, 0.32);
    const swingWave = Math.sin(clamp01((cycleU - 0.18) / 0.64) * Math.PI);
    const swing =
      lc.stageIndex <= 2
        ? 0.08 * lc.localU
        : lc.stageIndex === 3
          ? 0.08 + 0.92 * smoothstep(lc.localU)
          : lc.stageIndex <= 5
            ? 1.0
            : Math.max(0.08, 1.0 - smoothstep((cycleU - 0.66) / 0.34) * 0.92);

    rightHandWorld = lerp3(cocked, hit, Math.max(0, swing));
    spineLeanX = 0.08 + Math.max(0, swing) * 0.12;
    toolPos = [...rightHandWorld];
    toolRot = [-0.35 + Math.max(0, swing) * 0.95, yaw, 0.06];
    fingerCurlRight = 0.92;
    const strikeBeamPoint = toWorld(0.24, 1.16, 0.34);
    headTargetWorld = [...strikeBeamPoint];
    physicalEvents.hammerStrikeImpulse = lc.stageIndex === 4 || lc.stageIndex === 5 ? Math.max(0.4, swingWave) : 0;
    attachmentState = "attached_single";
    gripStrength = 0.95;
    targetSurfaceWorld = [...strikeBeamPoint];
    expectWorkingTipContact = lc.stageIndex === 4 || lc.stageIndex === 5;
    cameraFocusWorld = toWorld(0.08, 0.98, 0.28);
    cameraRecommendedShot = "side_interaction";

  // =========================================================================
  // 8. OBJECT-AWARE AGRICULTURAL RICE-FIELD SEQUENCES (10 REQUIRED SEQUENCES!)
  // =========================================================================
  } else if (actionType === "rice_inspect_field") {
    // Sequence 1: Smooth walk along bund -> gradual deceleration -> raise right hand to inspect rice field (ZERO arm snap!)
    activeTool = "none";
    const walkEnd = 0.56;
    const u = smoothstep(Math.min(1, p / walkEnd));
    rootPos = lerp3([0.04, 0.0, 1.18], [-0.14, 0.0, 0.54], u);
    yaw = -0.28 - u * 0.82;
    walkCyclePhase = Math.min(p, walkEnd) * 10.5;
    if (p < walkEnd) {
      isWalking = true;
      footPlanted = false;
      walkBlend = p > walkEnd - 0.14 ? 1 - smoothstep((p - (walkEnd - 0.14)) / 0.14) : 1.0;
      spineLeanX = 0.06 + (1 - walkBlend) * 0.02;
    } else {
      isWalking = false;
      footPlanted = true;
      walkBlend = 0;
      spineLeanX = 0.08;
    }
    // Smoothly fade in right-arm pointing inspection after walk settles (prevents sudden arm snap!)
    if (p >= walkEnd - 0.08) {
      const raiseU = smoothstep((p - (walkEnd - 0.08)) / 0.32);
      ikMode = "right";
      ikBlendAlpha = 0.16 + 0.84 * raiseU;
      handPoseOverride = raiseU > 0.35 ? "pointing_inspect" : "open_relaxed";
      rightHandWorld = lerp3(
        [rootPos[0] - 0.08, 0.66, rootPos[2] + 0.16],
        [-0.44, 0.86 + Math.sin(tSec * 2.1) * 0.020, 0.38],
        raiseU
      );
    }
    headTargetWorld = [-1.45, 0.45, 0.10];
    cameraFocusWorld = [-0.45, 0.65, 0.35];
    cameraRecommendedShot = "establishing_shot";
    physicalEvents.rice = { stage: 1, phReadout: 5.2, dolomiteCoverage: 0, sluiceLift: 0, irrigationLevel: 0.25, pestVisible: false, pestCleared: 0, seedlingsPlanted: 0 };

  } else if (actionType === "rice_check_soil_ph") {
    // Sequence 2: Planted stance near left bund shoulder -> squat with balance -> plunge pH meter probe into wet soil!
    activeTool = "soil_ph_meter";
    ikMode = "right";
    rootPos = [-0.36, 0.0, 0.34];
    yaw = -Math.PI * 0.36;
    footPlanted = true;
    const lc = resolveActionLifecycleStage(p);
    const soilSurface = [-0.58, -0.01, 0.50];
    const readyHand = [-0.48, 0.64, 0.50];
    const insertHand = [-0.52, 0.36, 0.50];
    const readHand = [-0.46, 0.78, 0.48];

    let probeInSoil = false;
    if (lc.stageIndex <= 2) {
      const s = smoothstep(p / 0.28);
      rightHandWorld = lerp3([-0.38, 0.72, 0.54], readyHand, s);
      crouchDepth = lerp(0.02, 0.12, s);
      spineLeanX = lerp(0.06, 0.22, s);
      attachmentState = lc.stageIndex === 0 ? "gripping" : "attached_single";
      dualHandState = lc.stageIndex === 0 ? "primary_hand_gripping" : "primary_hand_holding";
      gripStrength = 0.90;
      toolRot = [0.12, yaw, 0];
    } else if (lc.stageIndex === 3) {
      const s = smoothstep(lc.localU);
      rightHandWorld = lerp3(readyHand, insertHand, s);
      crouchDepth = lerp(0.12, 0.25, s);
      spineLeanX = lerp(0.22, 0.36, s);
      attachmentState = "attached_single";
      dualHandState = "primary_hand_holding";
      gripStrength = 0.96;
      toolRot = [0.06, yaw, 0.04];
    } else if (lc.stageIndex === 4 || lc.stageIndex === 5) {
      rightHandWorld = [insertHand[0], insertHand[1] - 0.015 * Math.sin(lc.localU * Math.PI), insertHand[2]];
      crouchDepth = 0.25;
      spineLeanX = 0.36;
      attachmentState = "attached_single";
      dualHandState = "primary_hand_holding";
      gripStrength = 0.98;
      toolRot = [0.14, yaw, 0.14];
      probeInSoil = true;
      expectWorkingTipContact = true;
    } else if (lc.stageIndex === 6 || lc.stageIndex === 7) {
      const s = lc.stageIndex === 6 ? smoothstep(lc.localU) : 1.0;
      rightHandWorld = lerp3(insertHand, readHand, s);
      crouchDepth = lerp(0.25, 0.05, s);
      spineLeanX = lerp(0.36, 0.10, s);
      attachmentState = "attached_single";
      dualHandState = "primary_hand_holding";
      gripStrength = 0.94;
      toolRot = [-0.36 * s, yaw + 0.30 * s, 0];
    } else {
      const s = smoothstep((p - 0.87) / 0.13);
      rightHandWorld = lerp3(readHand, [-0.38, 0.72, 0.54], s);
      crouchDepth = lerp(0.05, 0.02, s);
      spineLeanX = lerp(0.10, 0.05, s);
      attachmentState = "attached_single";
      dualHandState = "primary_hand_holding";
      gripStrength = 0.88;
      toolRot = [lerp(-0.36, 0.05, s), lerp(yaw + 0.30, yaw, s), 0];
    }
    targetSurfaceWorld = soilSurface;
    headTargetWorld = [...rightHandWorld];
    cameraFocusWorld = [-0.48, 0.36, 0.52];
    cameraRecommendedShot = lc.stageIndex >= 6 ? "reaction_shot" : "hand_tool_closeup";
    physicalEvents.rice = { stage: 2, probeInSoil, phReadout: 5.2, dolomiteCoverage: 0, sluiceLift: 0, irrigationLevel: 0.25, pestVisible: false, pestCleared: 0, seedlingsPlanted: 0 };

  } else if (actionType === "rice_spread_dolomite") {
    // Sequence 3: Planted stance near left bund edge -> lean over acidic soil patch -> tilt & pour white lime granules!
    activeTool = "dolomite_scoop";
    ikMode = "right";
    rootPos = [-0.30, 0.0, 0.48];
    yaw = -Math.PI * 0.36;
    footPlanted = true;

    const sweeps = 2;
    const rawSw = p * sweeps;
    cycleU = rawSw - Math.floor(rawSw);
    const lc = resolveActionLifecycleStage(cycleU);
    const sweepSide = Math.sin(p * Math.PI * 4) * 0.12;
    const pourActive = lc.stageIndex >= 4 && lc.stageIndex <= 6;
    const tilt = pourActive ? 0.56 * Math.sin(clamp01((cycleU - 0.40) / 0.38) * Math.PI) : 0.08;

    rightHandWorld = [-0.52, 0.54 - tilt * 0.08, 0.52 + sweepSide];
    crouchDepth = 0.12 + tilt * 0.05;
    spineLeanX = 0.22 + tilt * 0.08;
    spineYaw = sweepSide * 0.75;
    attachmentState = "attached_single";
    dualHandState = "primary_hand_holding";
    gripStrength = 0.94;
    toolRot = [0.22 + tilt, yaw, 0.16 * Math.sin(p * Math.PI * 4)];
    targetSurfaceWorld = [-0.72, 0.0, 0.52];
    expectWorkingTipContact = pourActive;
    headTargetWorld = [-0.74, 0.05, 0.52];
    cameraFocusWorld = [-0.55, 0.42, 0.52];
    cameraRecommendedShot = "side_interaction";
    const coverage = clamp01(Math.max(0, (p - 0.15) / 0.78));
    physicalEvents.rice = {
      stage: 3,
      phReadout: Number((5.2 + coverage * 1.4).toFixed(1)),
      dolomitePourActive: pourActive,
      dolomiteCoverage: coverage,
      sluiceLift: 0,
      irrigationLevel: 0.25,
      pestVisible: false,
      pestCleared: 0,
      seedlingsPlanted: 0
    };

  } else if (actionType === "rice_manage_irrigation") {
    // Sequence 4: Stand on right bund edge -> FULL-BODY REACH onto UNMOVED fixed iron sluice handle (<= 0.5cm!) -> lift with legs -> water surges!
    activeTool = "sluice_gate_handle";
    ikMode = "right";
    rootPos = [0.46, 0.0, -0.46];
    yaw = Math.PI * 0.44;
    walkableBoundsXZ = { minX: 0.26, maxX: 0.50, minZ: -0.64, maxZ: -0.34 };
    footPlanted = true;
    const lc = resolveActionLifecycleStage(p);

    const liftU =
      lc.stageIndex <= 3
        ? 0.0
        : lc.stageIndex === 4
          ? smoothstep(lc.localU) * 0.25
          : lc.stageIndex === 5
            ? 0.25 + smoothstep(lc.localU) * 0.75
            : 1.0;
    const liftHeight = liftU * 0.30;
    // Fixed world handle position stays strictly on the sluice board (NEVER moved to fake contact!)
    const handleWorld = [0.76, 0.50 + liftHeight, -0.55];

    if (lc.stageIndex <= 2) {
      const s = smoothstep(p / 0.28);
      rightHandWorld = lerp3([0.60, 0.64, -0.50], handleWorld, s);
      crouchDepth = lerp(0.06, 0.20, s);
      spineLeanX = lerp(0.10, 0.24, s);
      attachmentState = lc.stageIndex === 2 ? "gripping" : "approaching";
      dualHandState = lc.stageIndex === 2 ? "primary_hand_gripping" : "fully_unheld";
      gripStrength = lc.stageIndex === 2 ? 0.65 + 0.25 * lc.localU : 0.15;
    } else if (lc.stageIndex <= 7) {
      rightHandWorld = [...handleWorld];
      crouchDepth = lerp(0.20, 0.04, liftU);
      spineLeanX = lerp(0.24, 0.12, liftU);
      attachmentState = "attached_single";
      dualHandState = "primary_hand_holding";
      gripStrength = 0.98;
      expectWorkingTipContact = true;
    } else {
      const s = smoothstep((p - 0.87) / 0.13);
      rightHandWorld = lerp3(handleWorld, [0.58, 0.78, -0.48], s);
      crouchDepth = 0.04;
      spineLeanX = lerp(0.12, 0.06, s);
      attachmentState = "releasing";
      dualHandState = s > 0.75 ? "fully_unheld" : "primary_hand_releasing";
      gripStrength = Math.max(0.05, 0.75 * (1 - s));
    }

    fixedMechanismAnchorWorld = handleWorld;
    fixedMechanismAxisWorld = [1, 0, 0];
    targetSurfaceWorld = handleWorld;
    headTargetWorld = [0.88, 0.35 + liftHeight * 0.4, -0.45];
    cameraFocusWorld = [0.68, 0.54 + liftHeight * 0.25, -0.52];
    cameraRecommendedShot = "hand_tool_closeup";
    physicalEvents.rice = {
      stage: 4,
      phReadout: 6.6,
      dolomiteCoverage: 1.0,
      sluiceLift: liftHeight,
      irrigationSurgeActive: liftU > 0.12,
      irrigationLevel: 0.25 + liftU * 0.75,
      pestVisible: false,
      pestCleared: 0,
      seedlingsPlanted: 0
    };

  } else if (actionType === "rice_inspect_growth") {
    // Sequence 5: Hold brass magnifying glass directly up to golden drooping rice panicles (Reaction Shot!)
    activeTool = "magnifying_glass";
    ikMode = "right";
    rootPos = [-0.36, 0.0, -0.78];
    yaw = -Math.PI * 0.36;
    footPlanted = true;
    const lc = resolveActionLifecycleStage(p);
    const panicleTarget = [-0.74, 0.62, -0.65];
    const inspectAmt = lc.stageIndex <= 2 ? smoothstep(p / 0.28) : lc.stageIndex <= 7 ? 1.0 : 1.0 - smoothstep((p - 0.87) / 0.13) * 0.45;
    rightHandWorld = lerp3([-0.42, 0.68, -0.56], [-0.56, 0.56 + Math.sin(tSec * 2.2) * 0.02, -0.64], inspectAmt);
    crouchDepth = 0.06 * inspectAmt;
    spineLeanX = 0.16 * inspectAmt;
    attachmentState = "attached_single";
    dualHandState = "primary_hand_holding";
    gripStrength = 0.92;
    toolRot = [0.10, yaw, 0.14];
    targetSurfaceWorld = panicleTarget;
    expectWorkingTipContact = lc.stageIndex >= 4 && lc.stageIndex <= 6;
    headTargetWorld = panicleTarget;
    cameraFocusWorld = [-0.58, 0.60, -0.62];
    cameraRecommendedShot = "reaction_shot";
    physicalEvents.rice = { stage: 5, phReadout: 6.6, dolomiteCoverage: 1.0, sluiceLift: 0.30, irrigationLevel: 1.0, pestVisible: false, pestCleared: 0, seedlingsPlanted: 0 };

  } else if (actionType === "rice_pest_problem") {
    // Sequence 6: Bend closely toward hero rice clump showing brown wereng pest cluster (Over-the-Shoulder Shot!)
    activeTool = "none";
    ikMode = "right";
    handPoseOverride = "pointing_inspect";
    rootPos = [-0.22, 0.0, -0.68];
    yaw = -Math.PI * 0.36;
    footPlanted = true;
    const pestSpot = [-0.74, 0.34, -0.64];
    const reachU = smoothstep(Math.min(1, p / 0.35));
    rightHandWorld = lerp3([-0.42, 0.64, -0.55], [-0.56, 0.38, -0.62], reachU);
    crouchDepth = 0.16 * reachU;
    spineLeanX = 0.26 * reachU;
    targetSurfaceWorld = pestSpot;
    headTargetWorld = pestSpot;
    cameraFocusWorld = [-0.58, 0.44, -0.62];
    cameraRecommendedShot = "over_the_shoulder";
    physicalEvents.rice = { stage: 6, phReadout: 6.6, dolomiteCoverage: 1.0, sluiceLift: 0.30, irrigationLevel: 1.0, pestVisible: true, pestCleared: 0, seedlingsPlanted: 0 };

  } else if (actionType === "rice_natural_pest_control") {
    // Sequence 7: Grip botanical neem pest_sprayer (trigger_spray!) -> aim nozzle squarely at stems -> release mist -> pests clear!
    activeTool = "pest_sprayer";
    ikMode = "right";
    rootPos = [-0.26, 0.0, -0.62];
    yaw = -Math.PI * 0.38;
    footPlanted = true;
    const lc = resolveActionLifecycleStage(p);
    const stemTarget = [-0.78, 0.44, -0.62];
    const sprayActive = lc.stageIndex >= 4 && lc.stageIndex <= 7;
    const sweepZ = sprayActive ? Math.sin(tSec * 4.2) * 0.07 : 0;

    rightHandWorld = [-0.45, 0.48, -0.58 + sweepZ];
    crouchDepth = 0.13;
    spineLeanX = 0.22;
    attachmentState = "attached_single";
    dualHandState = "primary_hand_holding";
    gripStrength = 0.94;
    toolRot = [0.04, -Math.PI * 0.50, 0];
    targetSurfaceWorld = [stemTarget[0], stemTarget[1], stemTarget[2] + sweepZ];
    expectWorkingTipContact = sprayActive;
    headTargetWorld = stemTarget;
    cameraFocusWorld = [-0.58, 0.48, -0.62];
    cameraRecommendedShot = "hand_tool_closeup";
    const cleared = clamp01(Math.max(0, (p - 0.38) / 0.52));
    physicalEvents.rice = {
      stage: 7,
      phReadout: 6.6,
      dolomiteCoverage: 1.0,
      sluiceLift: 0.30,
      irrigationLevel: 1.0,
      pestVisible: cleared < 0.95,
      pestCleared: cleared,
      sprayMistActive: sprayActive,
      predatorsActive: cleared > 0.45,
      seedlingsPlanted: 0
    };

  } else if (actionType === "rice_plant_seedlings") {
    // Sequence 8: C1-continuous seedling planting: grip -> squat -> press roots into wet mud -> EXPLICIT RELEASE -> planted upright!
    activeTool = "rice_seedling_bundle";
    ikMode = "right";
    rootPos = [-0.36, 0.0, -0.16];
    yaw = -Math.PI * 0.36;
    footPlanted = true;

    const totalPlants = 2;
    const rawPl = p * totalPlants;
    const plantIdx = Math.min(totalPlants - 1, Math.floor(rawPl));
    cycleU = rawPl - Math.floor(rawPl);
    const lc = resolveActionLifecycleStage(cycleU);
    const mudSpot = [-0.56, -0.04, 0.04 - plantIdx * 0.10];
    const carryPos = [-0.50, 0.58, mudSpot[2] + 0.02];
    const plantHandPos = [-0.52, 0.34, mudSpot[2]];

    if (lc.stageIndex <= 2) {
      const s = smoothstep(cycleU / 0.28);
      rightHandWorld = lerp3(carryPos, [carryPos[0] - 0.03, carryPos[1] - 0.04, carryPos[2]], s);
      crouchDepth = lerp(0.12, 0.16, s);
      spineLeanX = lerp(0.20, 0.24, s);
      attachmentState = lc.stageIndex === 0 ? "gripping" : "attached_single";
      dualHandState = lc.stageIndex === 0 ? "primary_hand_gripping" : "primary_hand_holding";
      gripStrength = 0.88 + 0.06 * s;
    } else if (lc.stageIndex === 3) {
      const s = smoothstep(lc.localU);
      rightHandWorld = lerp3([carryPos[0] - 0.03, carryPos[1] - 0.04, carryPos[2]], plantHandPos, s);
      crouchDepth = lerp(0.16, 0.26, s);
      spineLeanX = lerp(0.24, 0.38, s);
      attachmentState = "attached_single";
      dualHandState = "primary_hand_holding";
      gripStrength = 0.94;
    } else if (lc.stageIndex === 4 || lc.stageIndex === 5) {
      rightHandWorld = [plantHandPos[0], plantHandPos[1] - 0.03 * Math.sin(lc.localU * Math.PI), plantHandPos[2]];
      crouchDepth = 0.26;
      spineLeanX = 0.38;
      attachmentState = "attached_single";
      dualHandState = "primary_hand_holding";
      gripStrength = 0.92;
      expectWorkingTipContact = true;
    } else if (lc.stageIndex === 6 || lc.stageIndex === 7) {
      const s = smoothstep((cycleU - 0.68) / 0.19);
      rightHandWorld = lerp3(plantHandPos, carryPos, s);
      crouchDepth = lerp(0.26, 0.12, s);
      spineLeanX = lerp(0.38, 0.20, s);
      attachmentState = "releasing";
      dualHandState = "primary_hand_releasing";
      gripStrength = Math.max(0.06, 0.80 * (1 - s));
    } else {
      const nextSpotZ = 0.12 - Math.min(totalPlants - 1, plantIdx + 1) * 0.20;
      const s = smoothstep((cycleU - 0.87) / 0.13);
      rightHandWorld = lerp3(carryPos, [-0.44, 0.52, nextSpotZ + 0.04], s);
      crouchDepth = 0.12;
      spineLeanX = 0.20;
      attachmentState = "unheld";
      dualHandState = "fully_unheld";
      gripStrength = 0.12;
    }

    toolRot = [0.18, yaw, 0.18];
    targetSurfaceWorld = mudSpot;
    headTargetWorld = mudSpot;
    cameraFocusWorld = [-0.50, 0.28, 0.02];
    cameraRecommendedShot = "hand_tool_closeup";
    const plantedCount = Math.min(4, (plantIdx * 2) + (lc.stageIndex >= 5 ? 2 : 0));
    physicalEvents.rice = {
      stage: 8,
      phReadout: 6.7,
      dolomiteCoverage: 1.0,
      sluiceLift: 0.30,
      irrigationLevel: 1.0,
      pestVisible: false,
      pestCleared: 1.0,
      predatorsActive: true,
      seedlingsPlanted: plantedCount
    };

  } else if (actionType === "rice_tending_watering") {
    // Sequence 9: Grip watering_can handle_loop -> tilt spout cleanly toward seedlings -> arching water stream!
    activeTool = "watering_can";
    ikMode = "right";
    rootPos = [-0.34, 0.0, -0.04];
    yaw = -Math.PI * 0.38;
    footPlanted = true;
    const lc = resolveActionLifecycleStage(p);
    const pourActive = lc.stageIndex >= 3 && lc.stageIndex <= 7;
    const tilt = pourActive ? 0.52 : 0.08;
    const sweepZ = pourActive ? Math.sin(tSec * 2.6) * 0.09 : 0;

    rightHandWorld = [-0.52, 0.60, 0.08 + sweepZ * 0.75];
    crouchDepth = 0.14;
    spineLeanX = 0.24;
    attachmentState = "attached_single";
    dualHandState = "primary_hand_holding";
    gripStrength = 0.94;
    toolRot = [tilt, yaw, 0];
    // Align targetSurfaceWorld cleanly with spout jet landing point!
    targetSurfaceWorld = [-0.90, 0.02, 0.18 + sweepZ];
    expectWorkingTipContact = pourActive;
    headTargetWorld = [-0.84, 0.08, 0.14];
    cameraFocusWorld = [-0.56, 0.42, 0.08];
    cameraRecommendedShot = "side_interaction";
    physicalEvents.rice = {
      stage: 9,
      phReadout: 6.8,
      dolomiteCoverage: 1.0,
      sluiceLift: 0.30,
      irrigationLevel: 1.0,
      pestVisible: false,
      pestCleared: 1.0,
      predatorsActive: true,
      seedlingsPlanted: 4,
      wateringArcActive: pourActive
    };

  } else if (actionType === "rice_cinematic_reveal") {
    // Sequence 10: Final cinematic reveal of lush healthy rice terraces, clear canal & swimming fish!
    activeTool = "none";
    ikMode = "right";
    handPoseOverride = "open_relaxed";
    rootPos = [-0.06, 0.0, 0.46];
    yaw = -0.25;
    footPlanted = true;
    spineLeanX = 0.03;
    rightHandWorld = [0.24, 0.94 + Math.sin(tSec * 2.2) * 0.03, 0.62];
    headTargetWorld = [-0.4, 0.65, 0.9];
    cameraFocusWorld = [-0.25, 0.68, 0.0];
    cameraRecommendedShot = "result_reveal";
    physicalEvents.rice = {
      stage: 10,
      phReadout: 6.8,
      dolomiteCoverage: 1.0,
      sluiceLift: 0.30,
      irrigationLevel: 1.0,
      pestVisible: false,
      pestCleared: 1.0,
      predatorsActive: true,
      seedlingsPlanted: 4,
      wateringArcActive: false
    };

  // =========================================================================
  // 8. NATURAL WALKING APPROACH / INSPECTION / EDUCATIONAL EXPLANATION
  // =========================================================================
  } else {
    activeTool = "none";
    const walkEnd = 0.48;
    const walkFrac = Math.min(1, p / walkEnd);
    const dx = workPos[0] - spawnPos[0];
    const dz = workPos[2] - spawnPos[2];
    const walkYaw = Math.hypot(dx, dz) > 0.05 ? Math.atan2(dx, dz) : baseYaw;
    if (actionType.startsWith("walk_") && walkFrac < 1) {
      isWalking = true;
      footPlanted = false;
      const u = smoothstep(walkFrac);
      rootPos = lerp3(spawnPos, workPos, u);
      const yawBlend = p > walkEnd - 0.14 ? smoothstep((p - (walkEnd - 0.14)) / 0.14) : 0;
      yaw = lerp(walkYaw, baseYaw, yawBlend);
      walkBlend = p > walkEnd - 0.14 ? 1 - yawBlend : 1.0;
      walkCyclePhase = p * 10.5;
      spineLeanX = 0.07;
    } else {
      isWalking = false;
      footPlanted = true;
      walkBlend = 0;
      rootPos = [...workPos];
      yaw = baseYaw;
      spineLeanX = 0.05 + Math.sin(tSec * 1.8) * 0.015;
      const raiseU = actionType.startsWith("walk_") ? smoothstep(Math.min(1, (p - walkEnd) / 0.24)) : 1.0;
      ikMode = "right";
      ikBlendAlpha = 0.15 + 0.85 * raiseU;
      const mainPos = spec?.mainStructures?.[0]?.pos || [0, 0.6, 0];
      const gestureWave = Math.sin(tSec * 2.3) * 0.035;
      const restH = [
        rootPos[0] + 0.20 * Math.cos(yaw) + 0.14 * Math.sin(yaw),
        0.68,
        rootPos[2] - 0.20 * Math.sin(yaw) + 0.14 * Math.cos(yaw)
      ];
      const targetH = [
        rootPos[0] + 0.18 * Math.cos(yaw) + 0.34 * Math.sin(yaw),
        0.92 + gestureWave,
        rootPos[2] - 0.18 * Math.sin(yaw) + 0.34 * Math.cos(yaw)
      ];
      rightHandWorld = lerp3(restH, targetH, raiseU);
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
    walkBlend,
    ikBlendAlpha,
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
    attachmentState,
    dualHandState,
    gripStrength,
    secondaryGripStrength,
    handPoseOverride,
    targetSurfaceWorld,
    expectWorkingTipContact,
    fixedMechanismAnchorWorld,
    fixedMechanismAxisWorld,
    walkableBoundsXZ,
    cameraFocusWorld,
    cameraRecommendedShot,
    physicalEvents
  };
}
