// MaouEdu Animation Core — Standardized 25-Bone Humanoid Skeleton Architecture (Phase 2B.1)
// Shared between Node.js validation/planning and Browser Three.js SkinnedMesh rendering.
// Preserves exact Phase 2A sole calibration (y = 0.000 in root space) and character consistency locks.

export const CANONICAL_HUMANOID_BONES = Object.freeze([
  "hips",
  "spine",
  "chest",
  "neck",
  "head",
  "leftClavicle",
  "leftUpperArm",
  "leftLowerArm",
  "leftHand",
  "leftFingers",
  "leftThumb",
  "rightClavicle",
  "rightUpperArm",
  "rightLowerArm",
  "rightHand",
  "rightFingers",
  "rightThumb",
  "leftUpperLeg",
  "leftLowerLeg",
  "leftFoot",
  "leftToes",
  "rightUpperLeg",
  "rightLowerLeg",
  "rightFoot",
  "rightToes"
]);

export const HUMANOID_BONE_INDEX = Object.freeze(
  Object.fromEntries(CANONICAL_HUMANOID_BONES.map((name, idx) => [name, idx]))
);

export const HUMANOID_BONE_PARENTS = Object.freeze({
  hips: null,
  spine: "hips",
  chest: "spine",
  neck: "chest",
  head: "neck",
  leftClavicle: "chest",
  leftUpperArm: "leftClavicle",
  leftLowerArm: "leftUpperArm",
  leftHand: "leftLowerArm",
  leftFingers: "leftHand",
  leftThumb: "leftHand",
  rightClavicle: "chest",
  rightUpperArm: "rightClavicle",
  rightLowerArm: "rightUpperArm",
  rightHand: "rightLowerArm",
  rightFingers: "rightHand",
  rightThumb: "rightHand",
  leftUpperLeg: "hips",
  leftLowerLeg: "leftUpperLeg",
  leftFoot: "leftLowerLeg",
  leftToes: "leftFoot",
  rightUpperLeg: "hips",
  rightLowerLeg: "rightUpperLeg",
  rightFoot: "rightLowerLeg",
  rightToes: "rightFoot"
});

export const REQUIRED_CORE_BONES = Object.freeze([
  "hips",
  "spine",
  "chest",
  "neck",
  "head",
  "leftUpperArm",
  "leftLowerArm",
  "leftHand",
  "rightUpperArm",
  "rightLowerArm",
  "rightHand",
  "leftUpperLeg",
  "leftLowerLeg",
  "leftFoot",
  "rightUpperLeg",
  "rightLowerLeg",
  "rightFoot"
]);

/**
 * Standardized cross-format bone alias dictionary for Mixamo, VRM 0.x/1.0, Blender Rigify,
 * Unity Humanoid, and generic Three.js SkinnedMesh skeletons.
 */
export const EXTERNAL_BONE_ALIASES = Object.freeze({
  hips: ["hips", "mixamorig:hips", "mixamorighips", "j_bip_c_hips", "pelvis", "root_hips", "hip", "cc_base_hip"],
  spine: ["spine", "spine0", "spine1", "mixamorig:spine", "mixamorigspine", "j_bip_c_spine", "waist", "abdomen", "torso_lower"],
  chest: ["chest", "upperchest", "spine2", "mixamorig:spine1", "mixamorig:spine2", "mixamorigspine1", "mixamorigspine2", "j_bip_c_chest", "j_bip_c_upperchest", "torso", "ribcage"],
  neck: ["neck", "mixamorig:neck", "mixamorigneck", "j_bip_c_neck", "neck_01"],
  head: ["head", "mixamorig:head", "mixamorighead", "j_bip_c_head", "head_01"],
  leftClavicle: ["leftshoulder", "leftclavicle", "mixamorig:leftshoulder", "mixamorigleftshoulder", "j_bip_l_shoulder", "clavicle_l", "shoulder_l", "l_clavicle"],
  leftUpperArm: ["leftupperarm", "leftarm", "mixamorig:leftarm", "mixamorigleftarm", "j_bip_l_upperarm", "upperarm_l", "arm_l", "l_upperarm"],
  leftLowerArm: ["leftlowerarm", "leftforearm", "mixamorig:leftforearm", "mixamorigleftforearm", "j_bip_l_lowerarm", "lowerarm_l", "forearm_l", "l_forearm"],
  leftHand: ["lefthand", "leftwrist", "mixamorig:lefthand", "mixamoriglefthand", "j_bip_l_hand", "hand_l", "wrist_l", "l_hand"],
  leftFingers: ["leftfingers", "lefthandmiddle1", "mixamorig:lefthandmiddle1", "mixamoriglefthandmiddle1", "j_bip_l_middle1", "leftmiddleproximal"],
  leftThumb: ["leftthumb", "lefthandthumb1", "mixamorig:lefthandthumb1", "mixamoriglefthandthumb1", "j_bip_l_thumb1", "leftthumbproximal"],
  rightClavicle: ["rightshoulder", "rightclavicle", "mixamorig:rightshoulder", "mixamorigrightshoulder", "j_bip_r_shoulder", "clavicle_r", "shoulder_r", "r_clavicle"],
  rightUpperArm: ["rightupperarm", "rightarm", "mixamorig:rightarm", "mixamorigrightarm", "j_bip_r_upperarm", "upperarm_r", "arm_r", "r_upperarm"],
  rightLowerArm: ["rightlowerarm", "rightforearm", "mixamorig:rightforearm", "mixamorigrightforearm", "j_bip_r_lowerarm", "lowerarm_r", "forearm_r", "r_forearm"],
  rightHand: ["righthand", "rightwrist", "mixamorig:righthand", "mixamorigrighthand", "j_bip_r_hand", "hand_r", "wrist_r", "r_hand"],
  rightFingers: ["rightfingers", "righthandmiddle1", "mixamorig:righthandmiddle1", "mixamorigrighthandmiddle1", "j_bip_r_middle1", "rightmiddleproximal"],
  rightThumb: ["rightthumb", "righthandthumb1", "mixamorig:righthandthumb1", "mixamorigrighthandthumb1", "j_bip_r_thumb1", "rightthumbproximal"],
  leftUpperLeg: ["leftupperleg", "leftupleg", "leftthigh", "mixamorig:leftupleg", "mixamorigleftupleg", "j_bip_l_upperleg", "thigh_l", "upleg_l", "l_thigh"],
  leftLowerLeg: ["leftlowerleg", "leftleg", "leftshin", "leftcalf", "mixamorig:leftleg", "mixamorigleftleg", "j_bip_l_lowerleg", "calf_l", "shin_l", "l_calf"],
  leftFoot: ["leftfoot", "leftankle", "mixamorig:leftfoot", "mixamorigleftfoot", "j_bip_l_foot", "foot_l", "ankle_l", "l_foot"],
  leftToes: ["lefttoes", "lefttoebase", "mixamorig:lefttoebase", "mixamoriglefttoebase", "j_bip_l_toebase", "ball_l", "toe_l"],
  rightUpperLeg: ["rightupperleg", "rightupleg", "rightthigh", "mixamorig:rightupleg", "mixamorigrightupleg", "j_bip_r_upperleg", "thigh_r", "upleg_r", "r_thigh"],
  rightLowerLeg: ["rightlowerleg", "rightleg", "rightshin", "rightcalf", "mixamorig:rightleg", "mixamorigrightleg", "j_bip_r_lowerleg", "calf_r", "shin_r", "r_calf"],
  rightFoot: ["rightfoot", "rightankle", "mixamorig:rightfoot", "mixamorigrightfoot", "j_bip_r_foot", "foot_r", "ankle_r", "r_foot"],
  rightToes: ["righttoes", "righttoebase", "mixamorig:righttoebase", "mixamorigrighttoebase", "j_bip_r_toebase", "ball_r", "toe_r"]
});

/**
 * Computes calibrated local bone rest offsets from character consistency proportions.
 * Guarantees shoe soles sit at exact y = 0.000 in character root space.
 */
export function computeHumanoidBoneOffsets(proportions = {}) {
  const thighLen = Number(proportions.thighLength) || 0.285;
  const shinLen = Number(proportions.shinLength) || 0.285;
  const soleOffset = Number(proportions.soleOffset) || 0.026;
  const baseHipsY = thighLen + shinLen + soleOffset; // 0.596m default

  const torsoHeight = Number(proportions.torsoHeight) || 0.54;
  const spineY = Number((torsoHeight * 0.26).toFixed(4)); // 0.1404m
  const chestY = Number((torsoHeight * 0.35).toFixed(4)); // 0.1890m
  const neckY = Number((torsoHeight * 0.39).toFixed(4));  // 0.2106m (total 0.54m above hips!)
  const headY = 0.18;

  const shoulderHalfW = Number(proportions.shoulderHalfWidth) || 0.252;
  const clavicleOffsetX = 0.072;
  const shoulderFromClavX = Math.max(0.12, shoulderHalfW - clavicleOffsetX);
  const clavicleYInChest = Number((neckY * 0.64).toFixed(4)); // ~0.135m -> shoulder at y = hips + 0.460m

  const upperArmLen = Number(proportions.upperArmLength) || 0.24;
  const lowerArmLen = Number(proportions.forearmLength) || 0.25;
  const hipHalfW = Number(proportions.hipHalfWidth) || 0.106;

  return {
    metrics: {
      baseHipsY,
      thighLen,
      shinLen,
      soleOffset,
      torsoHeight,
      upperArmLen,
      lowerArmLen,
      shoulderHalfW,
      hipHalfW,
      totalHeight: Number((baseHipsY + torsoHeight + headY + 0.24).toFixed(3))
    },
    offsets: {
      hips: [0, baseHipsY, 0],
      spine: [0, spineY, 0],
      chest: [0, chestY, 0],
      neck: [0, neckY, 0],
      head: [0, headY, 0],
      leftClavicle: [-clavicleOffsetX, clavicleYInChest, 0],
      leftUpperArm: [-shoulderFromClavX, -0.005, 0],
      leftLowerArm: [0, -upperArmLen, 0],
      leftHand: [0, -lowerArmLen, 0],
      leftFingers: [0, -0.048, 0.018],
      leftThumb: [0.054, 0.01, 0.036],
      rightClavicle: [clavicleOffsetX, clavicleYInChest, 0],
      rightUpperArm: [shoulderFromClavX, -0.005, 0],
      rightLowerArm: [0, -upperArmLen, 0],
      rightHand: [0, -lowerArmLen, 0],
      rightFingers: [0, -0.048, 0.018],
      rightThumb: [-0.054, 0.01, 0.036],
      leftUpperLeg: [-hipHalfW, 0, 0],
      leftLowerLeg: [0, -thighLen, 0],
      leftFoot: [0, -shinLen, 0],
      leftToes: [0, -0.012, 0.118],
      rightUpperLeg: [hipHalfW, 0, 0],
      rightLowerLeg: [0, -thighLen, 0],
      rightFoot: [0, -shinLen, 0],
      rightToes: [0, -0.012, 0.118]
    }
  };
}

/**
 * Computes world-space bind positions of all 25 canonical bones (pure JS, works in Node & Browser).
 */
export function computeBindWorldPositions(proportions = {}) {
  const { offsets, metrics } = computeHumanoidBoneOffsets(proportions);
  const world = {};
  for (const name of CANONICAL_HUMANOID_BONES) {
    const parent = HUMANOID_BONE_PARENTS[name];
    const off = offsets[name];
    if (!parent) {
      world[name] = [off[0], off[1], off[2]];
    } else {
      const p = world[parent];
      world[name] = [p[0] + off[0], p[1] + off[1], p[2] + off[2]];
    }
  }
  return { world, offsets, metrics };
}

/**
 * Validates that a mapped bone dictionary satisfies humanoid hierarchy integrity.
 */
export function validateHumanoidSkeleton(bonesMap = {}) {
  const missingCore = [];
  const hierarchyErrors = [];

  for (const req of REQUIRED_CORE_BONES) {
    if (!bonesMap[req]) missingCore.push(req);
  }

  // Verify descendant relationships where parent exists
  const isDescendant = (child, ancestor) => {
    let cur = child?.parent;
    let guard = 0;
    while (cur && guard < 32) {
      if (cur === ancestor) return true;
      cur = cur.parent;
      guard++;
    }
    return false;
  };

  for (const boneName of CANONICAL_HUMANOID_BONES) {
    const bone = bonesMap[boneName];
    const expectedParentName = HUMANOID_BONE_PARENTS[boneName];
    if (!bone || !expectedParentName) continue;
    const expectedAncestor = bonesMap[expectedParentName];
    if (expectedAncestor && !isDescendant(bone, expectedAncestor)) {
      hierarchyErrors.push(`${boneName} is not a descendant of ${expectedParentName}`);
    }
  }

  return {
    valid: missingCore.length === 0 && hierarchyErrors.length === 0,
    boneCount: Object.values(bonesMap).filter(Boolean).length,
    missingCore,
    hierarchyErrors
  };
}

/**
 * Builds an actual Three.js 25-bone THREE.Skeleton hierarchy attached to root.
 */
export function createHumanoidSkeleton(THREE, options = {}) {
  const proportions = options.proportions || {};
  const { offsets, metrics } = computeHumanoidBoneOffsets(proportions);

  const root = options.root || new THREE.Group();
  root.name = options.characterId ? `humanoid_root_${options.characterId}` : "humanoid_root";

  const bones = {};
  const boneArray = [];

  for (const name of CANONICAL_HUMANOID_BONES) {
    const bone = new THREE.Bone();
    bone.name = `humanoid_${name}`;
    const off = offsets[name];
    bone.position.set(off[0], off[1], off[2]);
    bones[name] = bone;
    boneArray.push(bone);
  }

  for (const name of CANONICAL_HUMANOID_BONES) {
    const parentName = HUMANOID_BONE_PARENTS[name];
    if (parentName && bones[parentName]) {
      bones[parentName].add(bones[name]);
    } else {
      root.add(bones[name]);
    }
  }

  // Pre-capture rest offsets & rest quaternions
  root.updateMatrixWorld(true);
  const restState = {};
  for (const name of CANONICAL_HUMANOID_BONES) {
    const b = bones[name];
    restState[name] = {
      position: [b.position.x, b.position.y, b.position.z],
      quaternion: [b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w]
    };
  }

  const skeleton = new THREE.Skeleton(boneArray);
  const validation = validateHumanoidSkeleton(bones);

  return {
    root,
    bones,
    boneArray,
    skeleton,
    metrics,
    offsets,
    restState,
    validation
  };
}

/**
 * Resets all canonical humanoid bones cleanly back to calibrated rest pose before each frame's 8-stage pipeline.
 */
export function resetHumanoidSkeletonToRestPose(skeletonBundle) {
  if (!skeletonBundle?.bones || !skeletonBundle?.offsets) return;
  const { bones, offsets } = skeletonBundle;
  for (const name of CANONICAL_HUMANOID_BONES) {
    const b = bones[name];
    if (!b) continue;
    const off = offsets[name];
    if (off) b.position.set(off[0], off[1], off[2]);
    b.rotation.set(0, 0, 0);
    b.scale.set(1, 1, 1);
  }
}
