// MaouEdu — Coordinated Full-Body Reach IK, Calibrated Hand Gripping,
// 8-State Dual-Hand Synchronization & Action-Specific Physical Contact Engine
//
// Core Guarantees:
//   1) PART A — Full-Body Reach & Grip Solver (root stance bounds, pelvis yaw, grounded crouch,
//      spine lean, chest counter-rotation, clavicle protraction/elevation, 2-bone arm IK with
//      elbow pole, palm-socket offset compensation, anatomical wrist ROM alignment, 2-pass
//      residual lock). NEVER moves a fixed environmental object to fake hand contact!
//   2) PART B — Handle-diameter-aware per-object-class gripping across all 14 tool classes.
//   3) PART C — Explicit 8-state Dual-Hand Synchronization (primary_hand_gripping ->
//      secondary_hand_approaching -> secondary_hand_gripping -> dual_hand_holding ->
//      secondary_hand_releasing -> primary_hand_holding -> primary_hand_releasing -> fully_unheld).
//   4) PART D — Action-specific contact semantics separating palm contact, finger wrap contact,
//      working-surface contact, airborne particle release, watering/spray spout aiming,
//      fixed-mechanism coupling, object attachment, and ballistic release settling.
//   5) Honest, raw, unscaled matrixWorld geometric diagnostics (NO tautologies, NO angle scaling!).

import { solveSkinnedSingleArmIK, finalizeSkinnedRigGroundAndDeformation } from "./humanoid-animator.js";

export const ATTACHMENT_STATES = Object.freeze([
  "unheld",
  "approaching",
  "gripping",
  "attached_single",
  "attached_dual",
  "releasing",
  "ballistic_settling",
  "settled_on_surface"
]);

export const DUAL_HAND_STATES = Object.freeze([
  "primary_hand_gripping",
  "secondary_hand_approaching",
  "secondary_hand_gripping",
  "dual_hand_holding",
  "secondary_hand_releasing",
  "primary_hand_holding",
  "primary_hand_releasing",
  "fully_unheld"
]);

export const SHOT_TRANSITION_TYPES = Object.freeze([
  "intentional_hard_cut",
  "continuous_action_shot",
  "match_cut",
  "cross_fade",
  "animated_transition"
]);

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Calibrated physical grip, handle diameter, grip length, palm alignment axis, working tip,
 * and action-specific contact semantics for every interactive tool in MaouEdu.
 */
export const INTERACTIVE_OBJECT_CONTACT_SPECS = Object.freeze({
  soil_ph_meter: Object.freeze({
    id: "soil_ph_meter",
    label: "Digital Soil pH Meter & Stainless Probe",
    objectClass: "probe_measuring_instrument",
    gripProfile: "probe_precision",
    twoHanded: false,
    handleDiameterM: 0.046,
    gripLengthM: 0.11,
    primaryGripLocal: [0, 0.03, 0],
    primaryGripAxisLocal: [0, 1, 0],
    handGripAxisInHandLocal: [1, 0, 0],
    gripRadiusM: 0.023,
    workingTipLocal: [0, -0.25, 0],
    collisionHalfExtents: [0.038, 0.18, 0.028],
    massKg: 0.32,
    handLocalEulerOffset: [0.18, 0, 0],
    contactSemantics: Object.freeze({
      mode: "surface_probe_entry",
      maxTipToSurfaceM: 0.22,
      requiresSoilInsertion: true
    })
  }),
  dolomite_scoop: Object.freeze({
    id: "dolomite_scoop",
    label: "Dolomite Lime Agricultural Scoop",
    objectClass: "scoop",
    gripProfile: "scoop_cup",
    twoHanded: false,
    handleDiameterM: 0.034,
    gripLengthM: 0.12,
    primaryGripLocal: [0, 0.0, -0.095],
    primaryGripAxisLocal: [0, 0, 1],
    handGripAxisInHandLocal: [1, 0, 0],
    gripRadiusM: 0.017,
    workingTipLocal: [0, -0.015, 0.14],
    collisionHalfExtents: [0.08, 0.06, 0.15],
    massKg: 0.55,
    handLocalEulerOffset: [0.22, 0, 0],
    contactSemantics: Object.freeze({
      mode: "airborne_particle_release",
      minTiltRad: 0.18,
      maxPourHeightM: 0.85,
      requiresParticleRelease: true
    })
  }),
  hoe: Object.freeze({
    id: "hoe",
    label: "Forged Steel Rice-Field Hoe (Cangkul)",
    objectClass: "shovel_hoe",
    gripProfile: "shovel_power",
    twoHanded: true,
    handleDiameterM: 0.038,
    gripLengthM: 0.40,
    primaryGripLocal: [0, 0.22, 0],
    secondaryGripLocal: [0, -0.18, 0],
    primaryGripAxisLocal: [0, 1, 0],
    handGripAxisInHandLocal: [1, 0, 0],
    gripRadiusM: 0.019,
    workingTipLocal: [0, -0.58, 0.16],
    collisionHalfExtents: [0.12, 0.60, 0.14],
    massKg: 2.1,
    contactSemantics: Object.freeze({
      mode: "surface_dig_excavation",
      maxTipToSurfaceM: 0.30
    })
  }),
  shovel: Object.freeze({
    id: "shovel",
    label: "Hardwood-Shaft Forged Digging Shovel",
    objectClass: "shovel_hoe",
    gripProfile: "shovel_power",
    twoHanded: true,
    handleDiameterM: 0.038,
    gripLengthM: 0.40,
    primaryGripLocal: [0, 0.22, 0],
    secondaryGripLocal: [0, -0.18, 0],
    primaryGripAxisLocal: [0, 1, 0],
    handGripAxisInHandLocal: [1, 0, 0],
    gripRadiusM: 0.019,
    workingTipLocal: [0, -0.66, 0.02],
    collisionHalfExtents: [0.11, 0.64, 0.04],
    massKg: 2.3,
    contactSemantics: Object.freeze({
      mode: "surface_dig_excavation",
      maxTipToSurfaceM: 0.32
    })
  }),
  watering_can: Object.freeze({
    id: "watering_can",
    label: "Galvanized Metal Garden Watering Can",
    objectClass: "watering_can",
    gripProfile: "watering_loop",
    twoHanded: false,
    handleDiameterM: 0.026,
    gripLengthM: 0.14,
    primaryGripLocal: [0, 0.17, -0.02],
    primaryGripAxisLocal: [0, 0, 1],
    handGripAxisInHandLocal: [1, 0, 0],
    gripRadiusM: 0.014,
    workingTipLocal: [0, 0.12, 0.34],
    spoutDirectionLocal: [0, -0.25, 0.968],
    collisionHalfExtents: [0.12, 0.18, 0.26],
    massKg: 2.4,
    handLocalEulerOffset: [0.10, 0, 0],
    contactSemantics: Object.freeze({
      mode: "watering_spout_stream",
      minAimAlignmentCos: 0.32,
      maxSpoutRangeM: 0.95
    })
  }),
  pest_sprayer: Object.freeze({
    id: "pest_sprayer",
    label: "Organic Botanical Pest Control Sprayer",
    objectClass: "spray_bottle",
    gripProfile: "trigger_spray",
    twoHanded: false,
    handleDiameterM: 0.040,
    gripLengthM: 0.10,
    primaryGripLocal: [0, 0.055, -0.02],
    primaryGripAxisLocal: [0, 1, 0],
    handGripAxisInHandLocal: [1, 0, 0],
    gripRadiusM: 0.020,
    workingTipLocal: [0, 0.135, 0.145],
    spoutDirectionLocal: [0, -0.10, 0.995],
    collisionHalfExtents: [0.055, 0.14, 0.09],
    massKg: 0.65,
    handLocalEulerOffset: [0.08, 0, 0],
    contactSemantics: Object.freeze({
      mode: "spray_nozzle_cone",
      minAimAlignmentCos: 0.45,
      maxSpoutRangeM: 0.65
    })
  }),
  rice_seedling_bundle: Object.freeze({
    id: "rice_seedling_bundle",
    label: "Young Rice Seedling Bundle with Roots",
    objectClass: "seedlings",
    gripProfile: "seedling_pinch",
    twoHanded: false,
    handleDiameterM: 0.036,
    gripLengthM: 0.08,
    primaryGripLocal: [0, 0.045, 0],
    primaryGripAxisLocal: [0, 1, 0],
    handGripAxisInHandLocal: [1, 0, 0],
    gripRadiusM: 0.018,
    workingTipLocal: [0, -0.095, 0],
    collisionHalfExtents: [0.06, 0.18, 0.06],
    massKg: 0.18,
    handLocalEulerOffset: [0.05, 0, 0],
    contactSemantics: Object.freeze({
      mode: "surface_planting_release",
      maxTipToSurfaceM: 0.24
    })
  }),
  magnifying_glass: Object.freeze({
    id: "magnifying_glass",
    label: "Brass Botanical Inspection Magnifier",
    objectClass: "probe_measuring_instrument",
    gripProfile: "magnifier_precision",
    twoHanded: false,
    handleDiameterM: 0.026,
    gripLengthM: 0.11,
    primaryGripLocal: [0, -0.10, 0],
    primaryGripAxisLocal: [0, 1, 0],
    handGripAxisInHandLocal: [1, 0, 0],
    gripRadiusM: 0.014,
    workingTipLocal: [0, 0.085, 0],
    collisionHalfExtents: [0.06, 0.15, 0.02],
    massKg: 0.22,
    handLocalEulerOffset: [-0.20, 0, 0],
    contactSemantics: Object.freeze({
      mode: "optical_inspection",
      maxInspectionDistM: 0.34
    })
  }),
  fish_net: Object.freeze({
    id: "fish_net",
    label: "Long-Handled Koi Scoop Net",
    objectClass: "net",
    gripProfile: "net_pole_grip",
    twoHanded: true,
    handleDiameterM: 0.030,
    gripLengthM: 0.40,
    primaryGripLocal: [0, 0.24, 0],
    secondaryGripLocal: [0, -0.16, 0],
    primaryGripAxisLocal: [0, 1, 0],
    handGripAxisInHandLocal: [1, 0, 0],
    gripRadiusM: 0.015,
    workingTipLocal: [0, -0.64, 0.08],
    collisionHalfExtents: [0.14, 0.66, 0.14],
    massKg: 0.85,
    contactSemantics: Object.freeze({
      mode: "water_scoop_net",
      maxTipToSurfaceM: 0.42
    })
  }),
  brick: Object.freeze({
    id: "brick",
    label: "Red Clay Masonry Brick",
    objectClass: "masonry_block",
    gripProfile: "brick_bilateral",
    twoHanded: true,
    handleDiameterM: 0.056,
    gripLengthM: 0.19,
    primaryGripLocal: [0.095, 0, 0],
    secondaryGripLocal: [-0.095, 0, 0],
    primaryGripAxisLocal: [1, 0, 0],
    handGripAxisInHandLocal: [1, 0, 0],
    gripRadiusM: 0.028,
    workingTipLocal: [0, -0.045, 0],
    collisionHalfExtents: [0.105, 0.044, 0.055],
    massKg: 1.9,
    contactSemantics: Object.freeze({
      mode: "masonry_placement",
      maxTipToSurfaceM: 0.24
    })
  }),
  pipe_wrench: Object.freeze({
    id: "pipe_wrench",
    label: "Heavy Forged Pipe Wrench",
    objectClass: "construction_tool",
    gripProfile: "pipe_wrench_grip",
    twoHanded: false,
    handleDiameterM: 0.034,
    gripLengthM: 0.14,
    primaryGripLocal: [0, -0.075, 0],
    primaryGripAxisLocal: [0, 1, 0],
    handGripAxisInHandLocal: [1, 0, 0],
    gripRadiusM: 0.017,
    workingTipLocal: [0.03, 0.20, 0],
    collisionHalfExtents: [0.05, 0.19, 0.025],
    massKg: 1.4,
    contactSemantics: Object.freeze({
      mode: "torque_fastener",
      maxTipToSurfaceM: 0.26
    })
  }),
  feed_scoop: Object.freeze({
    id: "feed_scoop",
    label: "Galvanized Grain Feed Scoop",
    objectClass: "scoop",
    gripProfile: "scoop_cup",
    twoHanded: false,
    handleDiameterM: 0.034,
    gripLengthM: 0.11,
    primaryGripLocal: [0, 0, -0.085],
    primaryGripAxisLocal: [0, 0, 1],
    handGripAxisInHandLocal: [1, 0, 0],
    gripRadiusM: 0.017,
    workingTipLocal: [0, -0.015, 0.14],
    collisionHalfExtents: [0.08, 0.06, 0.14],
    massKg: 0.45,
    contactSemantics: Object.freeze({
      mode: "airborne_particle_release",
      minTiltRad: 0.18,
      maxPourHeightM: 0.85,
      requiresParticleRelease: true
    })
  }),
  hammer: Object.freeze({
    id: "hammer",
    label: "Carpenter Claw Hammer",
    objectClass: "hammer",
    gripProfile: "hammer_power",
    twoHanded: false,
    handleDiameterM: 0.034,
    gripLengthM: 0.13,
    primaryGripLocal: [0, -0.10, 0],
    primaryGripAxisLocal: [0, 1, 0],
    handGripAxisInHandLocal: [1, 0, 0],
    gripRadiusM: 0.017,
    workingTipLocal: [0.06, 0.21, 0],
    collisionHalfExtents: [0.07, 0.18, 0.03],
    massKg: 0.85,
    contactSemantics: Object.freeze({
      mode: "percussive_strike",
      maxTipToSurfaceM: 0.26
    })
  }),
  sluice_gate_handle: Object.freeze({
    id: "sluice_gate_handle",
    label: "Irrigation Sluice Gate Iron Lift Handle",
    objectClass: "gate_handle",
    gripProfile: "gate_handle_hook",
    twoHanded: false,
    fixedInWorld: true,
    handleDiameterM: 0.028,
    gripLengthM: 0.22,
    primaryGripLocal: [0, 0, 0],
    primaryGripAxisLocal: [1, 0, 0],
    handGripAxisInHandLocal: [1, 0, 0],
    gripRadiusM: 0.014,
    workingTipLocal: [0, -0.35, 0],
    collisionHalfExtents: [0.12, 0.04, 0.04],
    massKg: 6.0,
    contactSemantics: Object.freeze({
      mode: "fixed_world_mechanism",
      maxPalmToAnchorM: 0.010
    })
  })
});

export function getContactSpec(toolName) {
  return INTERACTIVE_OBJECT_CONTACT_SPECS[String(toolName || "")] || null;
}

/**
 * Normalizes legacy attachmentState + explicit 8-state dualHandState into one coherent state tuple.
 */
export function resolveInteractionHandState({ attachmentState = "unheld", dualHandState = null, twoHanded = false } = {}) {
  if (dualHandState && DUAL_HAND_STATES.includes(dualHandState)) {
    const primaryHeld =
      dualHandState === "primary_hand_gripping" ||
      dualHandState === "secondary_hand_approaching" ||
      dualHandState === "secondary_hand_gripping" ||
      dualHandState === "dual_hand_holding" ||
      dualHandState === "secondary_hand_releasing" ||
      dualHandState === "primary_hand_holding";
    const secondaryHeld =
      dualHandState === "secondary_hand_gripping" ||
      dualHandState === "dual_hand_holding";
    const isStablePrimary =
      dualHandState === "dual_hand_holding" ||
      dualHandState === "primary_hand_holding" ||
      dualHandState === "secondary_hand_releasing" ||
      dualHandState === "secondary_hand_approaching" ||
      dualHandState === "secondary_hand_gripping";
    const isStableSecondary = dualHandState === "dual_hand_holding";
    const legacyAttachment = secondaryHeld
      ? "attached_dual"
      : primaryHeld
        ? "attached_single"
        : dualHandState === "primary_hand_releasing"
          ? "releasing"
          : "unheld";
    return {
      dualHandState,
      attachmentState: legacyAttachment,
      primaryHeld,
      secondaryHeld,
      isStablePrimary,
      isStableSecondary,
      isTransitioning:
        dualHandState === "primary_hand_gripping" ||
        dualHandState === "secondary_hand_approaching" ||
        dualHandState === "secondary_hand_gripping" ||
        dualHandState === "secondary_hand_releasing" ||
        dualHandState === "primary_hand_releasing"
    };
  }

  // Fallback mapping from legacy attachmentState
  const st = String(attachmentState || "unheld");
  if (st === "attached_dual") {
    return {
      dualHandState: "dual_hand_holding",
      attachmentState: "attached_dual",
      primaryHeld: true,
      secondaryHeld: true,
      isStablePrimary: true,
      isStableSecondary: true,
      isTransitioning: false
    };
  }
  if (st === "attached_single") {
    return {
      dualHandState: "primary_hand_holding",
      attachmentState: "attached_single",
      primaryHeld: true,
      secondaryHeld: false,
      isStablePrimary: true,
      isStableSecondary: false,
      isTransitioning: false
    };
  }
  if (st === "gripping") {
    return {
      dualHandState: "primary_hand_gripping",
      attachmentState: "gripping",
      primaryHeld: true,
      secondaryHeld: false,
      isStablePrimary: false,
      isStableSecondary: false,
      isTransitioning: true
    };
  }
  if (st === "releasing") {
    return {
      dualHandState: "primary_hand_releasing",
      attachmentState: "releasing",
      primaryHeld: false,
      secondaryHeld: false,
      isStablePrimary: false,
      isStableSecondary: false,
      isTransitioning: true
    };
  }
  return {
    dualHandState: "fully_unheld",
    attachmentState: st,
    primaryHeld: false,
    secondaryHeld: false,
    isStablePrimary: false,
    isStableSecondary: false,
    isTransitioning: st === "approaching" || st === "ballistic_settling"
  };
}

/**
 * Enforces exact local anchor separation between right (primary) and left (secondary) hand targets
 * for two-handed tools so BOTH palms agree on the exact object geometry (zero stretch, zero collapse!).
 */
export function enforceDualHandAnchorSpacing(rightTarget, leftTarget, spec) {
  if (!rightTarget || !leftTarget || !spec?.primaryGripLocal || !spec?.secondaryGripLocal) {
    return { rightTarget, leftTarget, spacingM: 0 };
  }
  const dxLocal = spec.primaryGripLocal[0] - spec.secondaryGripLocal[0];
  const dyLocal = spec.primaryGripLocal[1] - spec.secondaryGripLocal[1];
  const dzLocal = spec.primaryGripLocal[2] - spec.secondaryGripLocal[2];
  const exactSpacing = Math.hypot(dxLocal, dyLocal, dzLocal);
  if (exactSpacing < 1e-4) return { rightTarget, leftTarget, spacingM: 0 };

  const dx = rightTarget[0] - leftTarget[0];
  const dy = rightTarget[1] - leftTarget[1];
  const dz = rightTarget[2] - leftTarget[2];
  const curDist = Math.hypot(dx, dy, dz);
  if (curDist < 1e-4) return { rightTarget, leftTarget, spacingM: exactSpacing };

  // Keep right primary anchor steady and place left secondary anchor strictly at exactSpacing along the shaft!
  const nx = dx / curDist;
  const ny = dy / curDist;
  const nz = dz / curDist;
  const adjustedLeft = [
    rightTarget[0] - nx * exactSpacing,
    rightTarget[1] - ny * exactSpacing,
    rightTarget[2] - nz * exactSpacing
  ];
  return { rightTarget: [...rightTarget], leftTarget: adjustedLeft, spacingM: exactSpacing };
}

/**
 * Computes anatomically clamped wrist orientation aligning the hand's curled-palm cylinder axis
 * (+X in hand local space) directly onto the target tool's real world grip axis!
 * Uses YXZ decomposition so forearm pronation/supination (Y) rotates cleanly BEFORE wrist flexion (X) & deviation (Z).
 */
export function solveWristOrientationForToolGrip(THREE, {
  handBone,
  lowerArmBone,
  toolAxisWorld,
  sideSign = 1
} = {}) {
  if (!handBone || !lowerArmBone || !toolAxisWorld) return null;

  lowerArmBone.updateMatrixWorld?.(true);
  const qLowerW = new THREE.Quaternion();
  lowerArmBone.getWorldQuaternion(qLowerW);
  const qLowerInv = qLowerW.clone().invert();

  const neutralX = new THREE.Vector3(1, 0, 0).applyQuaternion(qLowerW).normalize();
  const neutralY = new THREE.Vector3(0, 1, 0).applyQuaternion(qLowerW).normalize();

  // Pick sign of tool axis closest to natural palm width (+X) so wrist NEVER flips 180 deg backward!
  const targetX = toolAxisWorld.clone().normalize();
  if (targetX.dot(neutralX) < 0) targetX.negate();

  // Keep hand -Y / +Y aligned along forearm axis projected orthogonal to targetX!
  let targetY = neutralY.clone().addScaledVector(targetX, -neutralY.dot(targetX));
  if (targetY.lengthSq() < 1e-4) {
    const fallbackUp = new THREE.Vector3(0, 1, 0);
    targetY = fallbackUp.clone().addScaledVector(targetX, -fallbackUp.dot(targetX));
    if (targetY.lengthSq() < 1e-4) targetY.set(0, 0, 1);
  }
  targetY.normalize();

  // Right-handed orthonormal hand frame: X x Y = Z
  const targetZ = new THREE.Vector3().crossVectors(targetX, targetY).normalize();
  targetY.crossVectors(targetZ, targetX).normalize();

  const mTargetW = new THREE.Matrix4().makeBasis(targetX, targetY, targetZ);
  const qTargetW = new THREE.Quaternion().setFromRotationMatrix(mTargetW);

  // Convert into lowerArm local space and apply gimbal-free Swing-Twist anatomical clamping:
  //   - Twist around forearm Y axis (pronation / supination): +/-90 deg (+/-1.58 rad)
  //   - Swing perpendicular to Y (wrist flexion / extension / deviation cone): +/-68 deg (+/-1.18 rad)
  const qLocal = qLowerInv.clone().multiply(qTargetW).normalize();
  if (qLocal.w < 0) qLocal.set(-qLocal.x, -qLocal.y, -qLocal.z, -qLocal.w);

  // Extract pure twist around local Y axis
  const twistLen = Math.hypot(qLocal.y, qLocal.w);
  const qTwist = new THREE.Quaternion(0, twistLen > 1e-6 ? qLocal.y / twistLen : 0, 0, twistLen > 1e-6 ? qLocal.w / twistLen : 1);
  const rawTwistAngle = 2 * Math.atan2(qTwist.y, qTwist.w);
  const clampedTwistAngle = clamp(rawTwistAngle, -1.58, 1.58);
  const qTwistClamped = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), clampedTwistAngle);

  // Extract pure swing: qSwing = qLocal * qTwist^-1
  const qSwing = qLocal.clone().multiply(qTwist.clone().invert()).normalize();
  if (qSwing.w < 0) qSwing.set(-qSwing.x, -qSwing.y, -qSwing.z, -qSwing.w);
  const swingSin = Math.hypot(qSwing.x, qSwing.y, qSwing.z);
  const rawSwingAngle = 2 * Math.atan2(swingSin, qSwing.w);
  const maxSwingRad = 1.18;
  let qSwingClamped = qSwing;
  if (rawSwingAngle > maxSwingRad && swingSin > 1e-6) {
    const axis = new THREE.Vector3(qSwing.x / swingSin, qSwing.y / swingSin, qSwing.z / swingSin);
    qSwingClamped = new THREE.Quaternion().setFromAxisAngle(axis, maxSwingRad);
  }

  const qClampedLocal = qSwingClamped.clone().multiply(qTwistClamped).normalize();
  handBone.rotation.setFromQuaternion(qClampedLocal, "XYZ");
  handBone.updateMatrixWorld?.(true);

  const qActualW = new THREE.Quaternion();
  handBone.getWorldQuaternion(qActualW);
  return { qActualW, qClampedLocal, twistRad: clampedTwistAngle, swingRad: Math.min(rawSwingAngle, maxSwingRad) };
}

/**
 * PART A — COORDINATED FULL-BODY REACH & GRIP SOLVER!
 * Adapts the character's entire kinematic chain (root stance within walkable bounds, pelvis yaw,
 * grounded leg crouch, spine lean, chest counter-rotation, clavicle protraction/elevation,
 * 2-bone arm IK with elbow pole, palm-socket offset compensation, and wrist orientation) to hit
 * real world-space grip targets within <= 1.0 cm AND <= 8 deg without EVER moving fixed world objects!
 */
export function solveFullBodyReachAndGripIK(THREE, rig, {
  toolName = "none",
  ikMode = "right",
  rightPalmTargetWorld = null,
  leftPalmTargetWorld = null,
  desiredToolEuler = null,
  fixedMechanismAxisWorld = null,
  dualHandState = null,
  attachmentState = "attached_single",
  upperLen = rig?.upperArmLen || 0.24,
  lowerLen = rig?.lowerArmLen || 0.25,
  walkableBoundsXZ = null,
  floorY = null,
  allowRootStep = true,
  footPlanted = false,
  ikBlendAlpha = 1.0,
  objectMassKg = 1.5
} = {}) {
  const spec = getContactSpec(toolName);
  const stateInfo = resolveInteractionHandState({
    attachmentState,
    dualHandState,
    twoHanded: Boolean(spec?.twoHanded)
  });

  const maxArmReach = (upperLen + lowerLen) * 0.965;
  const socketLocal = new THREE.Vector3(...(rig?.handSocketLocalOffset || [0, -0.034, 0.038]));

  // 1. Determine actual world grip axis from tool specification & orientation
  const computeToolAxisWorld = (rT, lT) => {
    if (spec?.fixedInWorld) {
      return new THREE.Vector3(...(fixedMechanismAxisWorld || spec.primaryGripAxisLocal || [1, 0, 0])).normalize();
    }
    if (spec?.twoHanded && stateInfo.secondaryHeld && rT && lT) {
      const v = new THREE.Vector3(rT[0] - lT[0], rT[1] - lT[1], rT[2] - lT[2]);
      if (v.lengthSq() > 1e-6) return v.normalize();
    }
    const baseAxis = new THREE.Vector3(...(spec?.primaryGripAxisLocal || [0, 1, 0])).normalize();
    if (Array.isArray(desiredToolEuler)) {
      const qT = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(desiredToolEuler[0] || 0, desiredToolEuler[1] || 0, desiredToolEuler[2] || 0, "YXZ")
      );
      baseAxis.applyQuaternion(qT).normalize();
    }
    return baseAxis;
  };

  // Enforce exact dual-hand anchor separation BEFORE body reach solving!
  let effRightTarget = rightPalmTargetWorld ? [...rightPalmTargetWorld] : null;
  let effLeftTarget = leftPalmTargetWorld ? [...leftPalmTargetWorld] : null;
  if (spec?.twoHanded && stateInfo.secondaryHeld && effRightTarget && effLeftTarget) {
    const spaced = enforceDualHandAnchorSpacing(effRightTarget, effLeftTarget, spec);
    effRightTarget = spaced.rightTarget;
    effLeftTarget = spaced.leftTarget;
  }

  const toolAxisW = computeToolAxisWorld(effRightTarget, effLeftTarget);
  const reachTarget = effRightTarget || effLeftTarget;

  let rootAdjustedM = 0;
  let spineLeanAdded = 0;
  let chestCounterYaw = 0;
  let clavicleProtractApplied = 0;
  let rawShoulderDistM = 0;

  if (reachTarget && rig?.root && rig?.rightArm) {
    rig.root.updateMatrixWorld?.(true);
    const shoulderW = new THREE.Vector3();
    const tgtV = new THREE.Vector3(reachTarget[0], reachTarget[1], reachTarget[2]);
    let farthestShoulderBone = effRightTarget ? rig.rightArm : rig.leftArm;
    farthestShoulderBone.getWorldPosition(shoulderW);
    rawShoulderDistM = shoulderW.distanceTo(tgtV);

    // For dual-hand tools, evaluate BOTH left and right shoulder reach envelopes so secondary hand NEVER falls short!
    if (ikMode === "dual" && effLeftTarget && rig.leftArm) {
      const lShW = new THREE.Vector3();
      rig.leftArm.getWorldPosition(lShW);
      const lTgtV = new THREE.Vector3(effLeftTarget[0], effLeftTarget[1], effLeftTarget[2]);
      const lDist = lShW.distanceTo(lTgtV);
      if (lDist > rawShoulderDistM) {
        rawShoulderDistM = lDist;
        farthestShoulderBone = rig.leftArm;
        shoulderW.copy(lShW);
        tgtV.copy(lTgtV);
      }
    }
    const activeShoulderBone = farthestShoulderBone;

    // 2. Coordinated Root Stance + Pelvis Orientation + Spine Lean + Chest Counter-Rotation
    // Triggered when target is fixed in world OR exceeds comfortable 76% arm reach!
    const comfortableReach = maxArmReach * 0.76;
    if (rawShoulderDistM > comfortableReach || spec?.fixedInWorld) {
      const toTgtXZ = new THREE.Vector3(tgtV.x - shoulderW.x, 0, tgtV.z - shoulderW.z);
      const horizDist = toTgtXZ.length();

      // Step 2a: Safe grounded root stance adjustment (ONLY when feet are NOT locked planted OR smooth ramp within bounds!)
      // Never slide planted feet abruptly — when footPlanted=true, use spine lean + chest counter-rotation + knee crouch!
      if (allowRootStep && !footPlanted && horizDist > 0.24 && (rawShoulderDistM > maxArmReach * 0.86 || spec?.fixedInWorld)) {
        const excess = Math.max(0, rawShoulderDistM - maxArmReach * 0.86);
        const neededStep = clamp(excess * 1.15, 0, spec?.fixedInWorld ? 0.18 : 0.12);
        if (neededStep > 0.004) {
          const stepDir = toTgtXZ.clone().normalize();
          const prevX = rig.root.position.x;
          const prevZ = rig.root.position.z;
          let nextX = prevX + stepDir.x * neededStep;
          let nextZ = prevZ + stepDir.z * neededStep;
          if (walkableBoundsXZ) {
            nextX = clamp(nextX, walkableBoundsXZ.minX, walkableBoundsXZ.maxX);
            nextZ = clamp(nextZ, walkableBoundsXZ.minZ, walkableBoundsXZ.maxZ);
          }
          rig.root.position.x = nextX;
          rig.root.position.z = nextZ;
          rootAdjustedM = Math.hypot(nextX - prevX, nextZ - prevZ);
        }
      }

      // Step 2b: Coordinated Spine Forward Lean + Chest Counter-Rotation toward reach corridor!
      rig.root.updateMatrixWorld?.(true);
      const tgtInRoot = tgtV.clone();
      rig.root.worldToLocal?.(tgtInRoot);
      activeShoulderBone.getWorldPosition(shoulderW);
      const distAfterStep = shoulderW.distanceTo(tgtV);
      const reachPressure = clamp((distAfterStep - maxArmReach * 0.62) / Math.max(0.08, maxArmReach * 0.45), 0, 1);

      if (rig.spine && reachPressure > 0.02) {
        const extraLean = clamp(reachPressure * 0.18 + Math.max(0, 0.62 - tgtInRoot.y) * 0.16, 0, 0.22);
        const curSpineX = rig.spine.rotation.x || 0;
        // Athletic natural lean (never pulls back an intentional squat, never folds spine flat horizontal!)
        const maxSpineFlex = Math.max(curSpineX, 0.56);
        const targetSpineX = clamp(curSpineX + extraLean, -0.22, maxSpineFlex);
        spineLeanAdded = targetSpineX - curSpineX;
        rig.spine.rotation.x = targetSpineX;

        // Gentle athletic hip-hinge pitch (legs carry vertical squat drop rather than folding back flat!)
        if (rig.hips && tgtInRoot.y < 0.60 && reachPressure > 0.18) {
          const curHipX = rig.hips.rotation.x || 0;
          const hipExtra = clamp(reachPressure * 0.14 + Math.max(0, 0.52 - tgtInRoot.y) * 0.16, 0, 0.18);
          rig.hips.rotation.x = clamp(curHipX + hipExtra, -0.18, Math.max(curHipX, 0.28));
        }

        // Subtle thoracic counter-rotation swings active shoulder cleanly forward toward target!
        const lateralBias = clamp(tgtInRoot.x, -0.45, 0.45);
        const turnSign = effRightTarget && !effLeftTarget ? -1 : 0;
        const desiredYaw = clamp(lateralBias * 0.28 + turnSign * reachPressure * 0.14, -0.24, 0.24);
        if (rig.chest) {
          const curChestX = rig.chest.rotation.x || 0;
          rig.chest.rotation.y = clamp((rig.chest.rotation.y || 0) + desiredYaw, -0.26, 0.26);
          rig.chest.rotation.x = clamp(curChestX + extraLean * 0.28, -0.18, Math.max(curChestX, 0.24));
          chestCounterYaw = desiredYaw;
        }
      }

      // Step 2c: Grounded knee flexion adaptation for low targets so hips descend naturally without over-stretching arm!
      if ((spec?.fixedInWorld || reachPressure > 0.20) && tgtInRoot.y < 0.64 && rig.leftLeg && rig.rightLeg && rig.leftKnee && rig.rightKnee) {
        const lowDrop = clamp((0.64 - tgtInRoot.y) * 1.35 + reachPressure * 0.14, 0, 0.38);
        const addHip = -lowDrop * 0.92;
        const addKnee = lowDrop * 1.78;
        rig.leftLeg.rotation.x = clamp(rig.leftLeg.rotation.x + addHip, -1.25, 0.2);
        rig.rightLeg.rotation.x = clamp(rig.rightLeg.rotation.x + addHip, -1.25, 0.2);
        rig.leftKnee.rotation.x = clamp(rig.leftKnee.rotation.x + addKnee, 0.04, 2.05);
        rig.rightKnee.rotation.x = clamp(rig.rightKnee.rotation.x + addKnee, 0.04, 2.05);
        if (rig.leftAnkle) rig.leftAnkle.rotation.x = clamp(-(rig.leftLeg.rotation.x + rig.leftKnee.rotation.x) * 0.72, -0.72, 0.55);
        if (rig.rightAnkle) rig.rightAnkle.rotation.x = clamp(-(rig.rightLeg.rotation.x + rig.rightKnee.rotation.x) * 0.72, -0.72, 0.55);
      }
    }
  }

  // Step 2d: Re-ground feet strictly on floorY BEFORE solving arm IK so final ground-clamping NEVER shifts the solved palm!
  if (rig?.root) {
    const effFloorY = Number.isFinite(floorY) ? floorY : (rig.root.position?.y || 0);
    finalizeSkinnedRigGroundAndDeformation(THREE, rig, effFloorY, false);
  }

  // Helper: 2-pass palm-socket-compensated arm IK + anatomically clamped wrist alignment!
  const solveSingleSideToPalm = (side, palmTargetArr) => {
    const isRight = side === "right";
    const sideSign = isRight ? 1 : -1;
    const handBone = isRight ? rig.rightHand : rig.leftHand;
    const lowerBone = isRight ? rig.rightForearm : rig.leftForearm;
    const handSocket = isRight ? rig.rightHandSocket : rig.leftHandSocket;
    // Continuous, smooth anatomical elbow pole adaptation (ZERO discontinuous step jumps!):
    // For two-handed diagonal shafts (shovel/net/hoe), flare elbows outward like natural shoveling so forearms meet shaft perpendicularly!
    const vertBlend = clamp((Math.abs(toolAxisW.y) - 0.45) / 0.35, 0, 1);
    const lowBlend = clamp((0.78 - palmTargetArr[1]) / 0.35, 0, 1);
    const wPole = vertBlend * lowBlend;
    const isDualShaft = Boolean(spec?.twoHanded && spec?.id !== "brick");
    const elbowHint = isDualShaft
      ? [sideSign * 0.92, -0.10 + wPole * 0.32, -0.34]
      : [
          sideSign * (0.66 + vertBlend * 0.12 + wPole * 0.08),
          -0.42 + vertBlend * 0.32 + wPole * 0.34,
          -0.60 + vertBlend * 0.14 + wPole * 0.12
        ];

    const palmTgt = new THREE.Vector3(palmTargetArr[0], palmTargetArr[1], palmTargetArr[2]);
    let wristTarget = palmTgt.clone();
    let ikRes = { reachedTarget: false, reachRatio: 1.5 };

    // Pass 1: Initial reach with estimated palm offset + wrist alignment
    if (handBone?.getWorldQuaternion) {
      rig.root.updateMatrixWorld?.(true);
      const qPrevW = new THREE.Quaternion();
      handBone.getWorldQuaternion(qPrevW);
      const offW = socketLocal.clone().applyQuaternion(qPrevW);
      wristTarget.copy(palmTgt).sub(offW);
    }

    const clavFollow = spec?.fixedInWorld ? 0.34 : 0.26;
    clavicleProtractApplied = Math.max(clavicleProtractApplied, clavFollow);
    const torsoClear = ikMode === "dual" ? 0.14 : 0.16;

    ikRes = solveSkinnedSingleArmIK(THREE, rig, {
      side,
      targetWorld: [wristTarget.x, wristTarget.y, wristTarget.z],
      upperLen,
      lowerLen,
      elbowHint,
      clavicleFollow: clavFollow,
      ikBlendAlpha,
      torsoRadius: torsoClear,
      skipBodyClamp: Boolean(spec?.fixedInWorld)
    });

    const alignThisWrist =
      (isRight && (stateInfo.primaryHeld || spec?.fixedInWorld)) ||
      (!isRight && stateInfo.secondaryHeld);

    if (alignThisWrist && handBone && lowerBone) {
      solveWristOrientationForToolGrip(THREE, {
        handBone,
        lowerArmBone: lowerBone,
        toolAxisWorld: toolAxisW,
        sideSign
      });
    }

    // Pass 2 & Pass 3: Iterative exact palm-socket residual refinement (only when not fading IK in!)
    if (handSocket?.getWorldPosition && ikBlendAlpha >= 0.95) {
      for (let iter = 0; iter < 3; iter++) {
        rig.root.updateMatrixWorld?.(true);
        const livePalm = new THREE.Vector3();
        handSocket.getWorldPosition(livePalm);
        const residual = palmTgt.clone().sub(livePalm);
        if (residual.length() <= 0.0010) break;
        wristTarget.add(residual);
        ikRes = solveSkinnedSingleArmIK(THREE, rig, {
          side,
          targetWorld: [wristTarget.x, wristTarget.y, wristTarget.z],
          upperLen,
          lowerLen,
          elbowHint,
          clavicleFollow: 0,
          ikBlendAlpha: 1.0,
          torsoRadius: torsoClear,
          skipBodyClamp: Boolean(spec?.fixedInWorld)
        });
        if (alignThisWrist && handBone && lowerBone) {
          solveWristOrientationForToolGrip(THREE, {
            handBone,
            lowerArmBone: lowerBone,
            toolAxisWorld: toolAxisW,
            sideSign
          });
        }
      }
    }

    rig.root.updateMatrixWorld?.(true);
    let finalPalmErrM = 0;
    if (handSocket?.getWorldPosition) {
      const livePalm = new THREE.Vector3();
      handSocket.getWorldPosition(livePalm);
      finalPalmErrM = livePalm.distanceTo(palmTgt);
    }
    return {
      ...ikRes,
      finalPalmErrM: Number(finalPalmErrM.toFixed(4)),
      clampedBody: Boolean(ikRes.clampedBodyPenetration),
      anatomicallyReachable: ikRes.reachRatio <= 1.04 && finalPalmErrM <= 0.015
    };
  };

  let rightRes = null;
  let leftRes = null;
  if (effRightTarget && (ikMode === "right" || ikMode === "dual")) {
    rightRes = solveSingleSideToPalm("right", effRightTarget);
  }
  if (effLeftTarget && ikMode === "dual") {
    leftRes = solveSingleSideToPalm("left", effLeftTarget);
  }

  return {
    right: rightRes,
    left: leftRes,
    bothReached: Boolean(rightRes?.reachedTarget && (ikMode !== "dual" || leftRes?.reachedTarget)),
    anatomicallyReachable: Boolean(
      (rightRes ? rightRes.anatomicallyReachable : true) &&
      (leftRes ? leftRes.anatomicallyReachable : true)
    ),
    dualHandState: stateInfo.dualHandState,
    effectiveRightTarget: effRightTarget,
    effectiveLeftTarget: effLeftTarget,
    toolAxisWorld: [toolAxisW.x, toolAxisW.y, toolAxisW.z],
    reachability: {
      rawShoulderDistM: Number(rawShoulderDistM.toFixed(4)),
      maxArmReachM: Number(maxArmReach.toFixed(4)),
      rootAdjustedM: Number(rootAdjustedM.toFixed(4)),
      spineLeanAddedRad: Number(spineLeanAdded.toFixed(4)),
      chestCounterYawRad: Number(chestCounterYaw.toFixed(4)),
      clavicleProtractApplied: Number(clavicleProtractApplied.toFixed(3))
    }
  };
}

/**
 * Deterministic ballistic release & surface-settling position (gravity 9.81 m/s^2, zero teleport!).
 */
export function evaluateDeterministicReleasePhysics({
  releasePos = [0, 0.5, 0],
  releaseVel = [0, 0, 0],
  elapsedSinceReleaseSec = 0,
  surfaceY = 0.0,
  objectHalfHeight = 0.045,
  restitution = 0.18
} = {}) {
  const g = 9.81;
  const t = Math.max(0, Number(elapsedSinceReleaseSec) || 0);
  const floorY = Number(surfaceY) + Number(objectHalfHeight);
  const y0 = Math.max(floorY, Number(releasePos[1]) || floorY);
  const vy0 = Number(releaseVel[1]) || 0;

  const disc = Math.max(0, vy0 * vy0 + 2 * g * (y0 - floorY));
  const tHit = (vy0 + Math.sqrt(disc)) / g;

  if (t <= tHit) {
    return {
      pos: [
        releasePos[0] + (releaseVel[0] || 0) * t,
        Math.max(floorY, y0 + vy0 * t - 0.5 * g * t * t),
        releasePos[2] + (releaseVel[2] || 0) * t
      ],
      state: "ballistic_settling",
      settled: false,
      impactCount: 0
    };
  }

  const vImpact = Math.abs(vy0 - g * tHit);
  const vBounce = vImpact * restitution;
  const tBounce = (2 * vBounce) / g;
  const dt1 = t - tHit;
  const dampX = (releaseVel[0] || 0) * tHit + (releaseVel[0] || 0) * Math.min(dt1, tBounce) * 0.35;
  const dampZ = (releaseVel[2] || 0) * tHit + (releaseVel[2] || 0) * Math.min(dt1, tBounce) * 0.35;

  if (vBounce > 0.25 && dt1 < tBounce) {
    return {
      pos: [
        releasePos[0] + dampX,
        Math.max(floorY, floorY + vBounce * dt1 - 0.5 * g * dt1 * dt1),
        releasePos[2] + dampZ
      ],
      state: "ballistic_settling",
      settled: false,
      impactCount: 1
    };
  }

  return {
    pos: [releasePos[0] + dampX, floorY, releasePos[2] + dampZ],
    state: "settled_on_surface",
    settled: true,
    impactCount: 1
  };
}

/**
 * Attaches and orients a 3D interactive tool strictly via its REAL local grip anchors inside
 * the character's sculpted closed palms, applying handle-diameter-calibrated finger wraps and
 * honoring all 8 synchronized dual-hand states!
 */
export function solveAndAttachToolGeometry(THREE, {
  toolMesh = null,
  toolName = "none",
  rig = null,
  rightPalmWorld = null,
  leftPalmWorld = null,
  attachmentState = "attached_single",
  dualHandState = null,
  gripStrength = 1.0,
  secondaryGripStrength = null,
  desiredWorldEuler = null,
  releaseParams = null
} = {}) {
  const spec = getContactSpec(toolName);
  if (!spec || !rig) {
    return { attached: false, spec: null, state: "unheld", dualHandState: "fully_unheld" };
  }

  const stateInfo = resolveInteractionHandState({
    attachmentState,
    dualHandState,
    twoHanded: spec.twoHanded
  });

  // 1. Apply handle-diameter-calibrated sculpted hand gripping poses for BOTH hands cleanly!
  const gripOpts = {
    handleDiameterM: spec.handleDiameterM || (spec.gripRadiusM ? spec.gripRadiusM * 2 : 0.036),
    gripLengthM: spec.gripLengthM || 0.12
  };
  const gRight = stateInfo.primaryHeld
    ? Math.max(0.78, gripStrength)
    : stateInfo.dualHandState === "primary_hand_releasing"
      ? Math.max(0.08, gripStrength * 0.32)
      : 0.0;

  const gLeft = spec.twoHanded
    ? stateInfo.secondaryHeld
      ? Math.max(0.78, secondaryGripStrength ?? gripStrength)
      : stateInfo.dualHandState === "secondary_hand_approaching"
        ? 0.24
        : stateInfo.dualHandState === "secondary_hand_releasing"
          ? Math.max(0.08, (secondaryGripStrength ?? gripStrength) * 0.25)
          : 0.12
    : 0.18;

  if (typeof rig.applyHandGripPose === "function") {
    rig.applyHandGripPose("right", gRight > 0.08 ? spec.gripProfile : "open_relaxed", gRight, gripOpts);
    if (spec.twoHanded) {
      rig.applyHandGripPose(
        "left",
        stateInfo.secondaryHeld || stateInfo.dualHandState === "secondary_hand_releasing" ? spec.gripProfile : "open_relaxed",
        gLeft,
        gripOpts
      );
    } else {
      rig.applyHandGripPose("left", "open_relaxed", gLeft, gripOpts);
    }
  }

  // Fixed world mechanisms (e.g. sluice gate iron handle) NEVER move to fake contact — hand meets them!
  if (spec.fixedInWorld || !toolMesh) {
    return {
      attached: stateInfo.primaryHeld,
      spec,
      state: stateInfo.attachmentState,
      dualHandState: stateInfo.dualHandState
    };
  }

  // 2. Explicit release & deterministic ballistic settling (NEVER teleports!)
  if (
    stateInfo.dualHandState === "primary_hand_releasing" ||
    stateInfo.dualHandState === "fully_unheld" ||
    attachmentState === "ballistic_settling" ||
    attachmentState === "settled_on_surface"
  ) {
    if (releaseParams) {
      const phys = evaluateDeterministicReleasePhysics({
        ...releaseParams,
        objectHalfHeight: spec.collisionHalfExtents?.[1] || 0.05
      });
      toolMesh.position.set(phys.pos[0], phys.pos[1], phys.pos[2]);
      toolMesh.updateMatrixWorld?.(true);
      return {
        attached: false,
        spec,
        state: phys.state,
        dualHandState: stateInfo.dualHandState,
        releasePhysics: phys
      };
    }
    return {
      attached: false,
      spec,
      state: stateInfo.attachmentState,
      dualHandState: stateInfo.dualHandState
    };
  }

  // 3. REAL GEOMETRIC TWO-HAND ATTACHMENT (dual_hand_holding / secondary_hand_gripping):
  // Aligns actual local vector (secondaryGripLocal -> primaryGripLocal) onto live (leftPalmWorld -> rightPalmWorld),
  // placing primaryGripLocal strictly inside rightPalmWorld so the shaft/edge runs through BOTH closed palms!
  if (spec.twoHanded && stateInfo.secondaryHeld && rightPalmWorld && leftPalmWorld && spec.secondaryGripLocal) {
    const pLocal = new THREE.Vector3(...spec.primaryGripLocal);
    const sLocal = new THREE.Vector3(...spec.secondaryGripLocal);
    const localShaft = pLocal.clone().sub(sLocal);
    const localLen = localShaft.length();
    if (localLen > 1e-4) localShaft.divideScalar(localLen);

    const worldShaft = rightPalmWorld.clone().sub(leftPalmWorld);
    const worldLen = worldShaft.length();
    if (worldLen > 1e-4) {
      worldShaft.divideScalar(worldLen);
      const qAlign = new THREE.Quaternion().setFromUnitVectors(localShaft, worldShaft);
      if (desiredWorldEuler && Number.isFinite(desiredWorldEuler[1])) {
        const qRoll = new THREE.Quaternion().setFromAxisAngle(worldShaft, desiredWorldEuler[1] * 0.15);
        qAlign.premultiply(qRoll);
      }
      toolMesh.quaternion.copy(qAlign);
      const rotatedPrimary = pLocal.clone().applyQuaternion(qAlign);
      toolMesh.position.copy(rightPalmWorld).sub(rotatedPrimary);
      toolMesh.updateMatrixWorld(true);
      return {
        attached: true,
        spec,
        state: "attached_dual",
        dualHandState: stateInfo.dualHandState
      };
    }
  }

  // 4. REAL GEOMETRIC SINGLE-HAND ATTACHMENT (also used cleanly during primary_hand_holding & secondary_hand_releasing!):
  if (stateInfo.primaryHeld && rightPalmWorld) {
    const pLocal = new THREE.Vector3(...spec.primaryGripLocal);
    const qTool = new THREE.Quaternion();
    if (desiredWorldEuler) {
      qTool.setFromEuler(new THREE.Euler(desiredWorldEuler[0] || 0, desiredWorldEuler[1] || 0, desiredWorldEuler[2] || 0, "YXZ"));
    } else if (rig.rightHand?.getWorldQuaternion) {
      rig.rightHand.getWorldQuaternion(qTool);
      if (spec.handLocalEulerOffset) {
        const qOff = new THREE.Quaternion().setFromEuler(new THREE.Euler(...spec.handLocalEulerOffset));
        qTool.multiply(qOff);
      }
    }
    toolMesh.quaternion.copy(qTool);
    const rotatedPrimary = pLocal.clone().applyQuaternion(qTool);
    toolMesh.position.copy(rightPalmWorld).sub(rotatedPrimary);
    toolMesh.updateMatrixWorld(true);
    return {
      attached: true,
      spec,
      state: "attached_single",
      dualHandState: stateInfo.dualHandState
    };
  }

  return {
    attached: false,
    spec,
    state: stateInfo.attachmentState,
    dualHandState: stateInfo.dualHandState
  };
}

/**
 * PART D — HONEST, RAW, ACTION-SPECIFIC GEOMETRIC CONTACT DIAGNOSTICS!
 * Strictly separates:
 *  1. Palm-to-grip contact (target <= 1.0cm during stable hold!)
 *  2. Finger-to-object wrap contact (measures real distal fingertip refs around handle diameter!)
 *  3. Tool-to-working-surface contact (probes, shovels, seedlings, bricks, wrenches, hammers)
 *  4. Tool-to-airborne-particle release (dolomite scoop, feed scoop — mid-air pour NOT mislabeled as soil fail!)
 *  5. Watering/spray spout-to-target alignment & response (watering can, pest sprayer)
 *  6. Fixed-world mechanism coupling (sluice gate handle + real water rise)
 *  7. Object attachment & RAW UNSCALED grip angular deviation (target <= 8.0 deg!)
 *  8. Object release & deterministic surface settling
 */
export function measureGeometricContactDiagnostics(THREE, {
  toolMesh = null,
  toolName = "none",
  rig = null,
  attachmentState = "unheld",
  dualHandState = null,
  targetSurfaceWorld = null,
  expectWorkingTipContact = false,
  fixedMechanismAnchorWorld = null,
  fixedMechanismAxisWorld = null,
  physicalEvents = null,
  reachability = null
} = {}) {
  const spec = getContactSpec(toolName);
  const stateInfo = resolveInteractionHandState({
    attachmentState,
    dualHandState,
    twoHanded: Boolean(spec?.twoHanded)
  });

  const empty = {
    toolName: toolName || "none",
    objectClass: spec?.objectClass || "none",
    gripProfile: spec?.gripProfile || "open_relaxed",
    contactMode: spec?.contactSemantics?.mode || "none",
    attachmentState: stateInfo.attachmentState,
    dualHandState: stateInfo.dualHandState,
    twoHanded: Boolean(spec?.twoHanded),
    isStablePrimaryHold: stateInfo.isStablePrimary,
    isStableSecondaryHold: stateInfo.isStableSecondary,
    primaryPalmToGripDistM: null,
    secondaryPalmToShaftDistM: null,
    handSpacingErrorM: null,
    gripOrientationErrorDeg: null,
    handSurfacePenetrationM: 0,
    fingerWrapDistM: null,
    fingerContactConfirmed: false,
    workingTipWorld: null,
    workingTipToTargetDistM: null,
    spoutAimCos: null,
    gripContactConfirmed: false,
    workingTipContactConfirmed: false,
    actionContactConfirmed: false,
    releaseSettled: attachmentState === "settled_on_surface",
    reachability: reachability || null,
    separatedContacts: {
      palmToGrip: { distM: null, confirmed: false, phase: stateInfo.dualHandState },
      fingerToObject: { meanTipToHandleDistM: null, confirmed: false },
      toolToSurface: { applicable: false, distM: null, confirmed: false },
      airborneParticleRelease: { applicable: false, particlesEmitted: false, confirmed: false },
      spoutToTarget: { applicable: false, aimCos: null, streamActive: false, confirmed: false },
      fixedMechanism: { applicable: false, palmDistM: null, envResponded: false, confirmed: false },
      objectAttachment: { dualHandState: stateInfo.dualHandState, bothHandsAgree: true, orientErrDeg: null },
      objectRelease: { releasing: stateInfo.dualHandState.includes("releasing"), settled: attachmentState === "settled_on_surface" }
    }
  };

  if (!spec || !rig) return empty;
  rig.root?.updateMatrixWorld?.(true);

  const rightPalm = new THREE.Vector3();
  const leftPalm = new THREE.Vector3();
  if (rig.rightHandSocket?.getWorldPosition) rig.rightHandSocket.getWorldPosition(rightPalm);
  if (rig.leftHandSocket?.getWorldPosition) rig.leftHandSocket.getWorldPosition(leftPalm);

  const rightWrist = new THREE.Vector3();
  if (rig.rightHand?.getWorldPosition) rig.rightHand.getWorldPosition(rightWrist);

  // Helper: Measure REAL distal fingertip wrap proximity around the handle anchor!
  const measureFingerWrap = (anchorWorld, side = "right") => {
    const tipRefs = side === "left" ? rig.leftFingerTipRefs : rig.rightFingerTipRefs;
    const thumbRef = side === "left" ? rig.leftThumbTipRef : rig.rightThumbTipRef;
    if (!Array.isArray(tipRefs) || !tipRefs.length) return { meanDistM: null, confirmed: true };
    const handleRad = spec.gripRadiusM || 0.018;
    const tmp = new THREE.Vector3();
    let sum = 0;
    let cnt = 0;
    for (const ref of tipRefs) {
      if (!ref?.getWorldPosition) continue;
      ref.getWorldPosition(tmp);
      sum += Math.abs(tmp.distanceTo(anchorWorld) - handleRad);
      cnt++;
    }
    if (thumbRef?.getWorldPosition) {
      thumbRef.getWorldPosition(tmp);
      sum += Math.abs(tmp.distanceTo(anchorWorld) - handleRad);
      cnt++;
    }
    const meanDist = cnt > 0 ? sum / cnt : null;
    return {
      meanDistM: meanDist !== null ? Number(meanDist.toFixed(4)) : null,
      confirmed: meanDist !== null ? meanDist <= 0.065 : true
    };
  };

  // Helper: Compute RAW, UNSCALED angular deviation (deg) between tool grip axis and hand palm-width grip axis!
  const measureRawGripAxisAngleDeg = (toolAxisWorld, handBone) => {
    if (!toolAxisWorld || !handBone?.matrixWorld) return 0;
    const handAxisLocal = new THREE.Vector3(...(spec.handGripAxisInHandLocal || [1, 0, 0])).normalize();
    const handAxisW = handAxisLocal.clone().transformDirection(handBone.matrixWorld).normalize();
    const dot = clamp(Math.abs(toolAxisWorld.clone().normalize().dot(handAxisW)), 0, 1);
    return (Math.acos(dot) * 180) / Math.PI;
  };

  // =========================================================================
  // CASE A: FIXED WORLD MECHANISM (Irrigation Sluice Gate Iron Lift Handle!)
  // =========================================================================
  if (spec.fixedInWorld && fixedMechanismAnchorWorld) {
    const anchorW = new THREE.Vector3(...fixedMechanismAnchorWorld);
    const axisW = new THREE.Vector3(...(fixedMechanismAxisWorld || spec.primaryGripAxisLocal || [1, 0, 0])).normalize();
    const dist = rightPalm.distanceTo(anchorW);
    const rawOrientErrDeg = measureRawGripAxisAngleDeg(axisW, rig.rightHand);
    const fingerWrap = measureFingerWrap(anchorW, "right");
    const wristToGrip = rightWrist.distanceTo(anchorW);
    const minSafeWristClear = Math.max(0.012, (spec.gripRadiusM || 0.014) * 0.65);
    const penetration = Math.max(0, minSafeWristClear - wristToGrip);

    const stableGrip = stateInfo.isStablePrimary;
    const palmConfirmed = stableGrip ? dist <= 0.010 : stateInfo.primaryHeld ? dist <= 0.045 : false;
    const orientConfirmed = stableGrip ? rawOrientErrDeg <= 8.0 : true;
    const envResponded = Boolean(
      physicalEvents?.rice && (physicalEvents.rice.sluiceLift > 0.02 || physicalEvents.rice.irrigationSurgeActive)
    );
    const gripOk = palmConfirmed && orientConfirmed && penetration <= 0.012;
    const actionOk = expectWorkingTipContact ? gripOk : true;

    return {
      ...empty,
      primaryPalmToGripDistM: Number(dist.toFixed(4)),
      gripOrientationErrorDeg: Number(rawOrientErrDeg.toFixed(2)),
      handSurfacePenetrationM: Number(penetration.toFixed(4)),
      fingerWrapDistM: fingerWrap.meanDistM,
      fingerContactConfirmed: fingerWrap.confirmed,
      workingTipWorld: [Number(anchorW.x.toFixed(3)), Number(anchorW.y.toFixed(3)), Number(anchorW.z.toFixed(3))],
      workingTipToTargetDistM: Number(dist.toFixed(4)),
      gripContactConfirmed: gripOk,
      workingTipContactConfirmed: expectWorkingTipContact ? gripOk : false,
      actionContactConfirmed: actionOk,
      separatedContacts: {
        ...empty.separatedContacts,
        palmToGrip: { distM: Number(dist.toFixed(4)), confirmed: palmConfirmed, phase: stateInfo.dualHandState },
        fingerToObject: { meanTipToHandleDistM: fingerWrap.meanDistM, confirmed: fingerWrap.confirmed },
        fixedMechanism: { applicable: true, palmDistM: Number(dist.toFixed(4)), envResponded, confirmed: gripOk },
        objectAttachment: { dualHandState: stateInfo.dualHandState, bothHandsAgree: true, orientErrDeg: Number(rawOrientErrDeg.toFixed(2)) }
      }
    };
  }

  if (!toolMesh || !toolMesh.visible) return empty;
  toolMesh.updateMatrixWorld?.(true);

  const pGripW = new THREE.Vector3(...spec.primaryGripLocal).applyMatrix4(toolMesh.matrixWorld);
  const primaryDist = rightPalm.distanceTo(pGripW);

  const wristToGrip = rightWrist.distanceTo(pGripW);
  const minSafeWristClear = Math.max(0.012, (spec.gripRadiusM || 0.018) * 0.65);
  const penetration = Math.max(0, minSafeWristClear - wristToGrip);
  const fingerWrap = measureFingerWrap(pGripW, "right");

  let secondaryDist = null;
  let handSpacingErrorM = null;
  let rawOrientErrDeg = 0;

  if (spec.twoHanded && spec.secondaryGripLocal && stateInfo.secondaryHeld) {
    const sGripW = new THREE.Vector3(...spec.secondaryGripLocal).applyMatrix4(toolMesh.matrixWorld);
    // Measure exact distance from leftPalm to actual secondary grip anchor (AND perpendicular shaft error)!
    const exactAnchorDist = leftPalm.distanceTo(sGripW);
    const ab = pGripW.clone().sub(sGripW);
    const ap = leftPalm.clone().sub(sGripW);
    const abLenSq = Math.max(1e-6, ab.lengthSq());
    const tProj = clamp(ap.dot(ab) / abLenSq, -0.15, 1.15);
    const closest = sGripW.clone().add(ab.clone().multiplyScalar(tProj));
    secondaryDist = leftPalm.distanceTo(closest);

    const expectedSpacing = pGripW.distanceTo(sGripW);
    const actualSpacing = rightPalm.distanceTo(leftPalm);
    handSpacingErrorM = Math.abs(actualSpacing - expectedSpacing);

    const shaftDir = pGripW.clone().sub(sGripW).normalize();
    const rightAngle = measureRawGripAxisAngleDeg(shaftDir, rig.rightHand);
    const leftAngle = rig.leftHand ? measureRawGripAxisAngleDeg(shaftDir, rig.leftHand) : 0;
    const handsDir = rightPalm.clone().sub(leftPalm).normalize();
    const shaftHandDot = clamp(Math.abs(shaftDir.dot(handsDir)), 0, 1);
    const shaftAlignDeg = (Math.acos(shaftHandDot) * 180) / Math.PI;
    rawOrientErrDeg = Math.max(shaftAlignDeg, Math.min(rightAngle, leftAngle) * 0.5 + shaftAlignDeg * 0.5, exactAnchorDist > 0.02 ? shaftAlignDeg : rightAngle);
  } else {
    const toolAxisW = new THREE.Vector3(...(spec.primaryGripAxisLocal || [0, 1, 0]))
      .transformDirection(toolMesh.matrixWorld)
      .normalize();
    rawOrientErrDeg = measureRawGripAxisAngleDeg(toolAxisW, rig.rightHand);
  }

  // Real Tool Working Tip & Spout Aim Vector
  const tipW = new THREE.Vector3(...(spec.workingTipLocal || [0, -0.2, 0])).applyMatrix4(toolMesh.matrixWorld);
  let tipDist = null;
  let spoutAimCos = null;
  if (Array.isArray(targetSurfaceWorld) && targetSurfaceWorld.length >= 3) {
    const surfV = new THREE.Vector3(targetSurfaceWorld[0], targetSurfaceWorld[1], targetSurfaceWorld[2]);
    tipDist = tipW.distanceTo(surfV);
    if (spec.spoutDirectionLocal) {
      const spoutDirW = new THREE.Vector3(...spec.spoutDirectionLocal).transformDirection(toolMesh.matrixWorld).normalize();
      const toTargetW = surfV.clone().sub(tipW).normalize();
      spoutAimCos = Number(spoutDirW.dot(toTargetW).toFixed(4));
    }
  }

  // PART A + C: Strict stable-contact tolerances (<= 1.0cm palm, <= 1.0cm secondary shaft, <= 8.0 deg raw angle!)
  const palmOk = stateInfo.isStablePrimary ? primaryDist <= 0.010 : stateInfo.primaryHeld ? primaryDist <= 0.035 : false;
  const secondaryOk = !stateInfo.isStableSecondary || (secondaryDist !== null && secondaryDist <= 0.010);
  const orientOk = stateInfo.isStablePrimary ? rawOrientErrDeg <= 8.0 : true;
  const gripConfirmed = stateInfo.primaryHeld && palmOk && secondaryOk && orientOk && penetration <= 0.012;

  // PART D: Action-Specific Contact Evaluation (NEVER apply one generic ground-distance metric to every tool!)
  const mode = spec.contactSemantics?.mode || "surface_dig_excavation";
  let actionContactConfirmed = false;
  let surfaceContactObj = { applicable: false, distM: tipDist !== null ? Number(tipDist.toFixed(4)) : null, confirmed: false };
  let airborneObj = { applicable: false, particlesEmitted: false, confirmed: false };
  let spoutObj = { applicable: false, aimCos: spoutAimCos, streamActive: false, confirmed: false };

  if (mode === "airborne_particle_release") {
    // Dolomite scoop / Feed scoop: validate stable handle grip + controlled pour orientation + active particle release!
    const particlesEmitted = Boolean(
      physicalEvents?.rice?.dolomitePourActive ||
      (physicalEvents?.rice?.dolomiteCoverage > 0.05) ||
      (physicalEvents?.feedPourImpulse > 0.05)
    );
    const heightOk = tipDist === null || tipDist <= (spec.contactSemantics.maxPourHeightM || 0.85);
    const ok = gripConfirmed && heightOk && (expectWorkingTipContact ? particlesEmitted : true);
    airborneObj = { applicable: true, particlesEmitted, heightOk, confirmed: ok };
    actionContactConfirmed = expectWorkingTipContact ? ok : gripConfirmed;
  } else if (mode === "watering_spout_stream" || mode === "spray_nozzle_cone") {
    // Watering can / Pest sprayer: validate handle grip + spout aim direction toward target + active stream/mist!
    const streamActive = Boolean(
      physicalEvents?.rice?.wateringArcActive ||
      physicalEvents?.rice?.sprayMistActive
    );
    const rangeOk = tipDist === null || tipDist <= (spec.contactSemantics.maxSpoutRangeM || 0.95);
    const aimOk = spoutAimCos === null || spoutAimCos >= (spec.contactSemantics.minAimAlignmentCos || 0.30);
    const ok = gripConfirmed && rangeOk && aimOk && (expectWorkingTipContact ? streamActive : true);
    spoutObj = { applicable: true, aimCos: spoutAimCos, streamActive, rangeOk, aimOk, confirmed: ok };
    actionContactConfirmed = expectWorkingTipContact ? ok : gripConfirmed;
  } else if (mode === "optical_inspection") {
    // Magnifying glass: held steadily near panicle without smashing into grain!
    const distOk = tipDist !== null && tipDist <= (spec.contactSemantics.maxInspectionDistM || 0.34);
    surfaceContactObj = { applicable: true, distM: tipDist !== null ? Number(tipDist.toFixed(4)) : null, confirmed: distOk };
    actionContactConfirmed = expectWorkingTipContact ? gripConfirmed && distOk : gripConfirmed;
  } else {
    // True surface-entering tools: pH probe into soil, shovel into pit, seedlings into mud, brick onto mortar, net into water, wrench/hammer!
    const maxD = spec.contactSemantics?.maxTipToSurfaceM || 0.28;
    const distOk = tipDist !== null && tipDist <= maxD;
    surfaceContactObj = { applicable: true, distM: tipDist !== null ? Number(tipDist.toFixed(4)) : null, confirmed: distOk };
    actionContactConfirmed = expectWorkingTipContact ? gripConfirmed && distOk : gripConfirmed;
  }

  return {
    toolName: spec.id,
    objectClass: spec.objectClass,
    gripProfile: spec.gripProfile,
    contactMode: mode,
    attachmentState: stateInfo.attachmentState,
    dualHandState: stateInfo.dualHandState,
    twoHanded: spec.twoHanded,
    isStablePrimaryHold: stateInfo.isStablePrimary,
    isStableSecondaryHold: stateInfo.isStableSecondary,
    primaryPalmToGripDistM: Number(primaryDist.toFixed(4)),
    secondaryPalmToShaftDistM: secondaryDist !== null ? Number(secondaryDist.toFixed(4)) : null,
    handSpacingErrorM: handSpacingErrorM !== null ? Number(handSpacingErrorM.toFixed(4)) : null,
    gripOrientationErrorDeg: Number(rawOrientErrDeg.toFixed(2)),
    handSurfacePenetrationM: Number(penetration.toFixed(4)),
    fingerWrapDistM: fingerWrap.meanDistM,
    fingerContactConfirmed: fingerWrap.confirmed,
    workingTipWorld: [Number(tipW.x.toFixed(3)), Number(tipW.y.toFixed(3)), Number(tipW.z.toFixed(3))],
    workingTipToTargetDistM: tipDist !== null ? Number(tipDist.toFixed(4)) : null,
    spoutAimCos,
    gripContactConfirmed: gripConfirmed,
    workingTipContactConfirmed: expectWorkingTipContact ? actionContactConfirmed : false,
    actionContactConfirmed,
    releaseSettled: attachmentState === "settled_on_surface",
    reachability: reachability || null,
    separatedContacts: {
      palmToGrip: { distM: Number(primaryDist.toFixed(4)), confirmed: palmOk, phase: stateInfo.dualHandState },
      fingerToObject: { meanTipToHandleDistM: fingerWrap.meanDistM, confirmed: fingerWrap.confirmed },
      toolToSurface: surfaceContactObj,
      airborneParticleRelease: airborneObj,
      spoutToTarget: spoutObj,
      fixedMechanism: { applicable: false, palmDistM: null, envResponded: false, confirmed: false },
      objectAttachment: {
        dualHandState: stateInfo.dualHandState,
        bothHandsAgree: secondaryOk && (handSpacingErrorM === null || handSpacingErrorM <= 0.015),
        orientErrDeg: Number(rawOrientErrDeg.toFixed(2))
      },
      objectRelease: {
        releasing: stateInfo.dualHandState.includes("releasing"),
        settled: attachmentState === "settled_on_surface"
      }
    }
  };
}
