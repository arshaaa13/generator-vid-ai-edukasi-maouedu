// MaouEdu Animation Core — Mixamo / VRM / Generic SkinnedMesh Retargeting Adapter (Phase 2B.3)
// Maps external GLB/FBX (Mixamo), VRM 0.x/1.0, and standard Three.js SkinnedMesh skeletons into
// our standardized 25-bone humanoid architecture with bind-pose basis similarity retargeting,
// scale/coordinate normalization, root-motion handling, and character identity preservation.
// External assets are strictly optional: procedural Unified SkinnedMesh remains the reliable default.

import {
  CANONICAL_HUMANOID_BONES,
  EXTERNAL_BONE_ALIASES,
  HUMANOID_BONE_PARENTS,
  validateHumanoidSkeleton
} from "./humanoid-skeleton.js";

const VRM_TO_CANONICAL_BONE = Object.freeze({
  hips: "hips",
  spine: "spine",
  chest: "chest",
  upperChest: "chest",
  neck: "neck",
  head: "head",
  leftShoulder: "leftClavicle",
  leftUpperArm: "leftUpperArm",
  leftLowerArm: "leftLowerArm",
  leftHand: "leftHand",
  leftMiddleProximal: "leftFingers",
  leftThumbProximal: "leftThumb",
  rightShoulder: "rightClavicle",
  rightUpperArm: "rightUpperArm",
  rightLowerArm: "rightLowerArm",
  rightHand: "rightHand",
  rightMiddleProximal: "rightFingers",
  rightThumbProximal: "rightThumb",
  leftUpperLeg: "leftUpperLeg",
  leftLowerLeg: "leftLowerLeg",
  leftFoot: "leftFoot",
  leftToes: "leftToes",
  rightUpperLeg: "rightUpperLeg",
  rightLowerLeg: "rightLowerLeg",
  rightFoot: "rightFoot",
  rightToes: "rightToes"
});

export function normalizeBoneToken(rawName = "") {
  return String(rawName || "")
    .trim()
    .toLowerCase()
    .replace(/^armature[|/:._-]?/, "")
    .replace(/^character[0-9]*[|/:._-]?/, "")
    .replace(/[\s.\-|/]+/g, "")
    .replace(/_+$/g, "");
}

/**
 * Detects whether an external model / glTF payload is VRM 1.0, VRM 0.x, Mixamo, or generic Three.js SkinnedMesh.
 */
export function detectExternalRigFormat({ gltfJson = null, boneNames = [] } = {}) {
  if (gltfJson?.extensions?.VRMC_vrm) return "vrm_1_0";
  if (gltfJson?.extensions?.VRM) return "vrm_0_x";
  const lowerNames = boneNames.map((n) => String(n || "").toLowerCase());
  if (lowerNames.some((n) => n.includes("mixamorig"))) return "mixamo";
  if (lowerNames.some((n) => n.startsWith("j_bip_"))) return "vrm_0_x";
  if (lowerNames.some((n) => n.includes("humanoid_"))) return "maou_internal_skinned";
  return "three_skinned_generic";
}

/**
 * Maps an external bone array or Three.js scene graph onto our canonical 25-bone dictionary.
 * Supports VRM 1.0 (VRMC_vrm), VRM 0.x (VRM), Mixamo GLB/FBX, Blender Rigify, and generic rigs.
 */
export function mapExternalSkeletonToHumanoid(rootOrBones, options = {}) {
  const gltfJson = options.gltfJson || null;
  const nodeIndexToObj = options.nodeIndexToObj || null;
  const collectedBones = [];

  if (Array.isArray(rootOrBones)) {
    for (const b of rootOrBones) if (b) collectedBones.push(b);
  } else if (rootOrBones && typeof rootOrBones.traverse === "function") {
    rootOrBones.traverse((obj) => {
      if (obj.isBone || obj.type === "Bone") collectedBones.push(obj);
    });
  }

  const boneNames = collectedBones.map((b) => b.name || "");
  const format = detectExternalRigFormat({ gltfJson, boneNames });
  const mapped = {};

  // 1. Explicit VRM 1.0 or VRM 0.x humanoid metadata mapping (highest fidelity!)
  if (format === "vrm_1_0" && gltfJson?.extensions?.VRMC_vrm?.humanoid?.humanBones) {
    const hb = gltfJson.extensions.VRMC_vrm.humanoid.humanBones;
    for (const [vrmName, def] of Object.entries(hb)) {
      const canon = VRM_TO_CANONICAL_BONE[vrmName];
      if (!canon || mapped[canon]) continue;
      const nodeIdx = def?.node;
      const nodeObj = nodeIndexToObj?.[nodeIdx] || collectedBones.find((b) => b.userData?.gltfNodeIndex === nodeIdx);
      if (nodeObj) mapped[canon] = nodeObj;
    }
  } else if (format === "vrm_0_x" && Array.isArray(gltfJson?.extensions?.VRM?.humanoid?.humanBones)) {
    for (const entry of gltfJson.extensions.VRM.humanoid.humanBones) {
      const canon = VRM_TO_CANONICAL_BONE[entry.bone];
      if (!canon || mapped[canon]) continue;
      const nodeObj = nodeIndexToObj?.[entry.node] || collectedBones.find((b) => b.userData?.gltfNodeIndex === entry.node);
      if (nodeObj) mapped[canon] = nodeObj;
    }
  }

  // 2. Normalized cross-format alias dictionary matching (Mixamo, J_Bip, Unity, Rigify, generic)
  const usedSet = new Set(Object.values(mapped));
  const lookup = collectedBones.map((bone) => ({
    bone,
    raw: String(bone.name || "").toLowerCase(),
    norm: normalizeBoneToken(bone.name || "")
  }));

  for (const canonName of CANONICAL_HUMANOID_BONES) {
    if (mapped[canonName]) continue;
    const aliases = EXTERNAL_BONE_ALIASES[canonName] || [canonName.toLowerCase()];
    const normAliases = aliases.map((a) => normalizeBoneToken(a));

    // Exact normalized match first
    let found = lookup.find((it) => !usedSet.has(it.bone) && (normAliases.includes(it.norm) || aliases.includes(it.raw)));
    // Partial suffix match (handles prefixed Mixamo/Rigify names like "Armature_mixamorigLeftArm")
    if (!found) {
      found = lookup.find((it) =>
        !usedSet.has(it.bone) &&
        normAliases.some((al) => al.length >= 4 && (it.norm.endsWith(al) || it.norm === al))
      );
    }
    if (found) {
      mapped[canonName] = found.bone;
      usedSet.add(found.bone);
    }
  }

  const validation = validateHumanoidSkeleton(mapped);
  return {
    format,
    bones: mapped,
    totalExternalBones: collectedBones.length,
    mappedBoneCount: Object.keys(mapped).length,
    validation
  };
}

/**
 * Normalizes scale (cm -> m or arbitrary height -> targetHeight), coordinate facing (+Z forward, +Y up),
 * and floor alignment (lowest vertex at exact y = 0.000 in container root space).
 */
export function normalizeExternalModelTransform(THREE, modelRoot, options = {}) {
  const targetHeight = Number(options.targetHeight) || 1.56;
  const format = options.format || "three_skinned_generic";

  const wrapper = new THREE.Group();
  wrapper.name = options.characterId ? `external_humanoid_${options.characterId}` : "external_humanoid_wrapper";
  wrapper.add(modelRoot);

  // VRM 0.x models face -Z by specification; rotate +180deg around Y to normalize into internal +Z forward!
  let facingYawCorrection = 0;
  if (format === "vrm_0_x") {
    facingYawCorrection = Math.PI;
    modelRoot.rotation.y += facingYawCorrection;
  }

  wrapper.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(modelRoot);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const rawHeight = Math.max(0.01, size.y);
  const scaleFactor = Number((targetHeight / rawHeight).toFixed(5));
  modelRoot.scale.multiplyScalar(scaleFactor);

  wrapper.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(modelRoot);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  // Shift so X/Z centered and lowest sole sits strictly at y = 0.000!
  modelRoot.position.x -= scaledCenter.x;
  modelRoot.position.z -= scaledCenter.z;
  modelRoot.position.y -= scaledBox.min.y;
  wrapper.updateMatrixWorld(true);

  return {
    wrapper,
    modelRoot,
    rawHeight: Number(rawHeight.toFixed(4)),
    targetHeight,
    scaleFactor,
    facingYawCorrection,
    normalizedFloorY: 0
  };
}

/**
 * Captures bind-pose rest transforms, world orientations, and T-pose / A-pose / I-pose arm bind angles
 * so canonical internal poses retarget cleanly onto arbitrary external bone local axes.
 */
export function calibrateExternalRestPose(THREE, rootObj, mappedBones) {
  rootObj.updateMatrixWorld(true);
  const rootInvWorldQ = new THREE.Quaternion();
  rootObj.getWorldQuaternion(rootInvWorldQ).invert();

  const restByBone = {};
  const tmpPosA = new THREE.Vector3();
  const tmpPosB = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();

  for (const name of CANONICAL_HUMANOID_BONES) {
    const bone = mappedBones[name];
    if (!bone) continue;

    const restWorldQ = new THREE.Quaternion();
    bone.getWorldQuaternion(restWorldQ);
    // Relative to character root so character yaw doesn't contaminate bind basis!
    const restCharSpaceQ = rootInvWorldQ.clone().multiply(restWorldQ);
    const restCharSpaceInvQ = restCharSpaceQ.clone().invert();

    restByBone[name] = {
      bone,
      restLocalPos: bone.position.clone(),
      restLocalQuat: bone.quaternion.clone(),
      restCharSpaceQ,
      restCharSpaceInvQ,
      bindArmToRestDownQuat: null
    };
  }

  // Detect external arm bind pose (T-pose vs A-pose vs I-pose) by measuring upperArm -> lowerArm vector!
  let armPoseClass = "I_POSE";
  const detectArmBindDelta = (upperName, lowerName, sideSign) => {
    const up = mappedBones[upperName];
    const lo = mappedBones[lowerName];
    if (!up || !lo) return;
    up.getWorldPosition(tmpPosA);
    lo.getWorldPosition(tmpPosB);
    tmpDir.subVectors(tmpPosB, tmpPosA).applyQuaternion(rootInvWorldQ).normalize();
    // Internal canonical rest pose has arms pointing straight down along (0, -1, 0)
    const downDir = new THREE.Vector3(0, -1, 0);
    const dotDown = Math.max(-1, Math.min(1, tmpDir.dot(downDir)));
    const angleFromDownDeg = (Math.acos(dotDown) * 180) / Math.PI;
    if (angleFromDownDeg > 65) armPoseClass = "T_POSE";
    else if (angleFromDownDeg > 22 && armPoseClass !== "T_POSE") armPoseClass = "A_POSE";

    if (angleFromDownDeg > 8) {
      // Exact rotation in character-root space taking external bind arm direction -> internal -Y rest!
      const qAlignDown = new THREE.Quaternion().setFromUnitVectors(tmpDir, downDir);
      restByBone[upperName].bindArmToRestDownQuat = qAlignDown;
      // Check if forearm is also horizontal in bind pose
      if (restByBone[lowerName]) {
        restByBone[lowerName].bindArmToRestDownQuat = null;
      }
    }
  };
  detectArmBindDelta("leftUpperArm", "leftLowerArm", -1);
  detectArmBindDelta("rightUpperArm", "rightLowerArm", 1);

  return {
    armPoseClass,
    restByBone
  };
}

/**
 * Retargets a canonical pose map ({ boneName: [rx, ry, rz] } or { boneName: THREE.Quaternion })
 * onto ANY mapped external Mixamo / VRM / SkinnedMesh skeleton using exact similarity basis change:
 *   qLocalTarget = qRestLocal * (qRestCharInv * qDeltaChar * qRestChar)
 * Supports optional root-motion handling ("in_place" vs "root_driven").
 */
export function retargetPoseToExternalRig(THREE, adapterRig, canonicalPose, options = {}) {
  if (!adapterRig?.calibration?.restByBone || !canonicalPose) return { bonesUpdated: 0 };
  const { restByBone } = adapterRig.calibration;
  const rootMotionMode = options.rootMotionMode || "in_place";
  const tmpEuler = new THREE.Euler(0, 0, 0, "XYZ");
  const tmpCanonQ = new THREE.Quaternion();
  const tmpLocalDeltaQ = new THREE.Quaternion();
  let bonesUpdated = 0;

  for (const name of CANONICAL_HUMANOID_BONES) {
    const rec = restByBone[name];
    if (!rec?.bone) continue;
    const poseVal = canonicalPose[name];

    if (poseVal && typeof poseVal.isQuaternion === "boolean" && poseVal.isQuaternion) {
      tmpCanonQ.copy(poseVal);
    } else if (Array.isArray(poseVal)) {
      tmpEuler.set(poseVal[0] || 0, poseVal[1] || 0, poseVal[2] || 0, "XYZ");
      tmpCanonQ.setFromEuler(tmpEuler);
    } else {
      tmpCanonQ.identity();
    }

    // If external model is bound in T-pose / A-pose, pre-align arm bone to internal I-pose reference first!
    if (rec.bindArmToRestDownQuat) {
      tmpCanonQ.multiply(rec.bindArmToRestDownQuat);
    }

    // Similarity basis transformation: character-space rotation -> external bone-local rotation!
    tmpLocalDeltaQ
      .copy(rec.restCharSpaceInvQ)
      .multiply(tmpCanonQ)
      .multiply(rec.restCharSpaceQ);

    rec.bone.quaternion.copy(rec.restLocalQuat).multiply(tmpLocalDeltaQ);
    bonesUpdated++;
  }

  // Root-motion handling on Hips translation
  const hipsRec = restByBone.hips;
  if (hipsRec?.bone) {
    const hipDelta = canonicalPose.hipsOffset || [0, 0, 0];
    const scaleInv = adapterRig.normalization?.scaleFactor ? 1 / adapterRig.normalization.scaleFactor : 1;
    if (rootMotionMode === "root_driven") {
      hipsRec.bone.position.set(
        hipsRec.restLocalPos.x + (hipDelta[0] || 0) * scaleInv,
        hipsRec.restLocalPos.y + (hipDelta[1] || 0) * scaleInv,
        hipsRec.restLocalPos.z + (hipDelta[2] || 0) * scaleInv
      );
    } else {
      // In-place mode: preserve vertical squat/bounce Y offset, keep XZ controlled by locomotion root!
      hipsRec.bone.position.set(
        hipsRec.restLocalPos.x,
        hipsRec.restLocalPos.y + (hipDelta[1] || 0) * scaleInv,
        hipsRec.restLocalPos.z
      );
    }
  }

  return { bonesUpdated, rootMotionMode };
}

/**
 * Extracts a canonical animation pose snapshot from a Three.js AnimationClip at time tSec,
 * retargetable onto EITHER our internal SkinnedMesh rig OR any external Mixamo/VRM rig.
 */
export function createExternalHumanoidAdapter(THREE, modelRoot, options = {}) {
  const gltfJson = options.gltfJson || null;
  const targetHeight = Number(options.targetHeight) || 1.56;
  const characterLock = options.characterLock || null;

  const mapping = mapExternalSkeletonToHumanoid(modelRoot, {
    gltfJson,
    nodeIndexToObj: options.nodeIndexToObj
  });

  if (!mapping.validation.valid) {
    return {
      ok: false,
      format: mapping.format,
      reason: `Incomplete humanoid bone hierarchy: missing [${mapping.validation.missingCore.join(", ")}]`,
      mapping,
      fallbackRequired: true
    };
  }

  const normalization = normalizeExternalModelTransform(THREE, modelRoot, {
    targetHeight,
    format: mapping.format,
    characterId: characterLock?.characterId || options.characterId
  });
  const calibration = calibrateExternalRestPose(THREE, normalization.wrapper, mapping.bones);

  // Mount calibrated hand sockets & sole contact probes on mapped external bones for 100% IK/grounding parity!
  const leftHandSocket = new THREE.Group();
  leftHandSocket.name = "retargeted_leftHandSocket";
  leftHandSocket.position.set(0, -0.02, 0.04);
  if (mapping.bones.leftHand) mapping.bones.leftHand.add(leftHandSocket);

  const rightHandSocket = new THREE.Group();
  rightHandSocket.name = "retargeted_rightHandSocket";
  rightHandSocket.position.set(0, -0.02, 0.04);
  if (mapping.bones.rightHand) mapping.bones.rightHand.add(rightHandSocket);

  const leftSoleRef = new THREE.Object3D();
  const rightSoleRef = new THREE.Object3D();
  normalization.wrapper.updateMatrixWorld(true);
  if (mapping.bones.leftFoot) {
    const lfWorld = new THREE.Vector3();
    mapping.bones.leftFoot.getWorldPosition(lfWorld);
    const localZero = new THREE.Vector3(lfWorld.x, 0, lfWorld.z);
    mapping.bones.leftFoot.worldToLocal(localZero);
    leftSoleRef.position.copy(localZero);
    mapping.bones.leftFoot.add(leftSoleRef);
  }
  if (mapping.bones.rightFoot) {
    const rfWorld = new THREE.Vector3();
    mapping.bones.rightFoot.getWorldPosition(rfWorld);
    const localZero = new THREE.Vector3(rfWorld.x, 0, rfWorld.z);
    mapping.bones.rightFoot.worldToLocal(localZero);
    rightSoleRef.position.copy(localZero);
    mapping.bones.rightFoot.add(rightSoleRef);
  }

  // Collect all external SkinnedMeshes for GPU matrix update & performance telemetry
  const skinnedMeshes = [];
  modelRoot.traverse((obj) => {
    if (obj.isSkinnedMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
      skinnedMeshes.push(obj);
    }
  });

  const adapterRig = {
    ok: true,
    isExternalRetargeted: true,
    format: mapping.format,
    armPoseClass: calibration.armPoseClass,
    characterId: characterLock?.characterId || options.characterId || "external_humanoid",
    identityHash: characterLock?.identityHash || null,
    root: normalization.wrapper,
    modelRoot,
    bones: mapping.bones,
    skinnedMeshes,
    boneCount: mapping.totalExternalBones,
    mappedBoneCount: mapping.mappedBoneCount,
    mapping,
    normalization,
    calibration,
    leftHandSocket,
    rightHandSocket,
    leftSoleRef,
    rightSoleRef,
    applyCanonicalPose(canonicalPose, opts = {}) {
      return retargetPoseToExternalRig(THREE, adapterRig, canonicalPose, opts);
    },
    updateSkinning() {
      normalization.wrapper.updateMatrixWorld(true);
      for (const sm of skinnedMeshes) {
        if (sm.skeleton?.update) sm.skeleton.update();
      }
    }
  };

  return adapterRig;
}
