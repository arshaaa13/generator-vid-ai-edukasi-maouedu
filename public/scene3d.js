// MaouEdu 3D Video World Engine v3 (Three.js WebGL)
// High-Craft @untabiru5 x @dhotscliper 3D Diorama Storytelling + Gemini Composite 3D Prefab Compiler!
// Features extruded slotted stator + copper windings, stone-tiled cutaway pond + fish drop shadows,
// curved golden rice paddy ditch + palm + flag, beveled Blender-style geometry, and 10+ composite prefabs.

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import {
  createExtrudedPolygonGeo,
  createLatheGeo,
  createTubeSplineGeo,
  createBevelBoxGeo
} from "./video-engine/procedural-rig-builder.js";
import { buildCharacterConsistencyLock } from "./animation-core/character-consistency.js";
import {
  evaluateMotionTimeline,
  isMultiCharacterActivity,
  planSceneMotionIntelligence
} from "./animation-core/motion-intelligence.js";
import {
  computeFootPlantedHipY,
  evaluateLocomotionPose,
  evaluateObjectPhysicsState,
  resolveCharacterObstacleAvoidance,
  resolveMultiCharacterSpacing,
  solveDualArmIK,
  solveTwoBoneArmIK
} from "./animation-core/physics-kinematics.js";
import {
  calibratePropSpec,
  getEnvironmentFloorY,
  getHandGripSpec
} from "./animation-core/prop-calibration.js";
import { resetHumanoidSkeletonToRestPose } from "./animation-core/humanoid-skeleton.js";
import { createSkinnedHumanoidRig, validateSkinnedRigContract } from "./animation-core/humanoid-skinned-mesh.js";
import { createExternalHumanoidAdapter } from "./animation-core/humanoid-retarget-adapter.js";
import { evaluateHumanoidClip } from "./animation-core/humanoid-motion-library.js";
import {
  applyCanonicalPoseToSkinnedRig,
  applyProceduralBodyAdjustments,
  finalizeSkinnedRigGroundAndDeformation,
  solveSkinnedDualArmIK,
  solveSkinnedSingleArmIK
} from "./animation-core/humanoid-animator.js";
import { evaluateAudioDrivenViseme } from "./animation-core/viseme-lipsync.js";
import {
  buildNaturalReachArc,
  computeTimeConsistentBlendAlpha
} from "./animation-core/character-animation-foundation.js";
import {
  evaluateFacialExpressionState,
  evaluateHeadLocalGaze,
  evaluateNaturalBlink
} from "./animation-core/facial-animation-engine.js";
import {
  buildDialogueActingPlan,
  evaluateDialogueActingFrame,
  composeLayeredHumanoidPose
} from "./animation-core/dialogue-acting-director.js";
import {
  RENDER_QUALITY_PRESETS,
  probeExperimentalWebGPU,
  createCinematicStudioEnvMap,
  buildAtmosphericSkyDome,
  createCharacterPbrTextures,
  upgradeRigToCinematicPBR,
  CinematicPostPipeline
} from "./animation-core/cinematic-rendering-engine.js";
import {
  resolveQualityExecutionProfile,
  resolveSceneLightingPlan,
  validateSceneStyleConsistency
} from "./animation-core/art-direction-system.js";
import { getMaterialSystemStats } from "./animation-core/premium-pbr-material-system.js";
import { planVisualAssetIntelligence } from "./animation-core/visual-asset-intelligence.js";
import {
  evaluateSecondaryMotionState,
  applyRigSecondaryMotion,
  DeterministicEnvironmentVFX
} from "./animation-core/deterministic-physics-engine.js";
import {
  evaluateCinematicDirectorCamera,
  directMaouNarrativeRole
} from "./animation-core/cinematic-director-engine.js";
import { planCreativeSceneSpecification } from "./animation-core/creative-world-intelligence.js";
import { buildCreativeWorldFromSpec } from "./animation-core/procedural-world-builder.js";
import { evaluateNaturalActionFrame } from "./animation-core/natural-action-director.js";
import { updateProgressiveConstructionState } from "./animation-core/construction-sequence-engine.js";
import { updateLivingEnvironmentBehavior } from "./animation-core/environment-behavior-engine.js";
import {
  solveFullBodyReachAndGripIK,
  solveAndAttachToolGeometry,
  measureGeometricContactDiagnostics
} from "./animation-core/hand-object-contact-engine.js";
import { buildBotanicalRiceFieldWorld } from "./animation-core/rice-field-world-builder.js";

const DRACO_DECODER_CDN_PATH =
  "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/";
const GLB_FETCH_TIMEOUT_MS = 10_000;

// ============================================================================
// 1. PROCEDURAL 512x512 PBR TEXTURES (MAP + BUMPMAP + ROUGHNESSMAP) & HELPERS
// ============================================================================
function configureCanvasTexture(canvas, { repeatX = 1, repeatY = 1, isColor = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  if (typeof THREE.RepeatWrapping !== "undefined") {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.repeat?.set?.(repeatX, repeatY);
  if (isColor && "colorSpace" in tex && THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function deterministicHash(x, y, seed = 1) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Generates paired 512x512 procedural PBR maps (albedo map + bumpMap + roughnessMap)
 * for core studio materials: wood, metal, ice, stone, plastic.
 */
function createPbrMaterialSet(type = "plastic") {
  const size = 512;
  const cMap = document.createElement("canvas");
  const cBump = document.createElement("canvas");
  const cRough = document.createElement("canvas");
  cMap.width = cBump.width = cRough.width = size;
  cMap.height = cBump.height = cRough.height = size;
  const gM = cMap.getContext("2d");
  const gB = cBump.getContext("2d");
  const gR = cRough.getContext("2d");

  let bumpScale = 0.03;
  let roughness = 0.45;
  let metalness = 0.1;
  let repeatX = 2;
  let repeatY = 2;

  if (type === "wood") {
    bumpScale = 0.038;
    roughness = 0.56;
    metalness = 0.04;
    gM.fillStyle = "#c98542";
    gM.fillRect(0, 0, size, size);
    gB.fillStyle = "#888888";
    gB.fillRect(0, 0, size, size);
    gR.fillStyle = "#949494";
    gR.fillRect(0, 0, size, size);

    // Subtle plank horizontal seams + multi-wave organic wood grain
    for (let y = 0; y < size; y += 3) {
      const wave = Math.sin(y * 0.045) * 14 + Math.cos(y * 0.12) * 5;
      const darkBand = Math.sin((y + wave) * 0.14);
      const grainAlpha = 0.08 + Math.abs(darkBand) * 0.18;
      gM.fillStyle = darkBand > 0 ? `rgba(92, 44, 14, ${grainAlpha.toFixed(3)})` : `rgba(255, 224, 178, ${(grainAlpha * 0.65).toFixed(3)})`;
      gM.fillRect(0, y, size, 3);

      const bVal = Math.round(128 + darkBand * 38);
      gB.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      gB.fillRect(0, y, size, 3);

      const rVal = Math.round(145 - darkBand * 28);
      gR.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      gR.fillRect(0, y, size, 3);
    }
    // Wood knots & plank bevel joints
    for (let p = 1; p <= 3; p++) {
      const py = p * 128;
      gM.fillStyle = "rgba(62, 28, 10, 0.42)";
      gM.fillRect(0, py - 2, size, 4);
      gB.fillStyle = "#222222";
      gB.fillRect(0, py - 2, size, 4);
      gR.fillStyle = "#e0e0e0";
      gR.fillRect(0, py - 2, size, 4);
    }
    for (let k = 0; k < 5; k++) {
      const kx = 70 + ((k * 107) % 380);
      const ky = 48 + ((k * 97) % 416);
      gM.strokeStyle = "rgba(74, 34, 10, 0.28)";
      gM.lineWidth = 3;
      gM.beginPath();
      gM.ellipse?.(kx, ky, 28, 11, 0, 0, Math.PI * 2);
      gM.stroke();
      gB.strokeStyle = "#4a4a4a";
      gB.lineWidth = 2;
      gB.beginPath();
      gB.ellipse?.(kx, ky, 28, 11, 0, 0, Math.PI * 2);
      gB.stroke();
    }
  } else if (type === "metal") {
    bumpScale = 0.022;
    roughness = 0.28;
    metalness = 0.78;
    repeatX = 1.5;
    repeatY = 1.5;
    gM.fillStyle = "#d8e0ea";
    gM.fillRect(0, 0, size, size);
    gB.fillStyle = "#808080";
    gB.fillRect(0, 0, size, size);
    gR.fillStyle = "#525252";
    gR.fillRect(0, 0, size, size);

    // Brushed anisotropic metal streaks
    for (let y = 0; y < size; y += 2) {
      const h = deterministicHash(y, 13, 3);
      const tone = Math.round(202 + (h - 0.5) * 38);
      gM.fillStyle = `rgb(${tone},${tone + 4},${tone + 10})`;
      gM.fillRect(0, y, size, 2);

      const bv = Math.round(128 + (h - 0.5) * 44);
      gB.fillStyle = `rgb(${bv},${bv},${bv})`;
      gB.fillRect(0, y, size, 2);

      const rv = Math.round(78 + (h - 0.5) * 34);
      gR.fillStyle = `rgb(${rv},${rv},${rv})`;
      gR.fillRect(0, y, size, 2);
    }
    // Subtle machined panel seam + specular scratches
    gM.strokeStyle = "rgba(15, 23, 42, 0.16)";
    gM.lineWidth = 2;
    gM.strokeRect?.(8, 8, size - 16, size - 16);
    gB.strokeStyle = "#3a3a3a";
    gB.lineWidth = 3;
    gB.strokeRect?.(8, 8, size - 16, size - 16);
    for (let s = 0; s < 36; s++) {
      const sx = deterministicHash(s, 1, 7) * size;
      const sy = deterministicHash(s, 2, 7) * size;
      const len = 24 + deterministicHash(s, 3, 7) * 75;
      gR.strokeStyle = "rgba(195, 195, 195, 0.35)";
      gR.lineWidth = 1.5;
      gR.beginPath();
      gR.moveTo(sx, sy);
      gR.lineTo(sx + len, sy + (deterministicHash(s, 4, 7) - 0.5) * 14);
      gR.stroke();
    }
  } else if (type === "ice") {
    bumpScale = 0.045;
    roughness = 0.16;
    metalness = 0.08;
    repeatX = 1.5;
    repeatY = 1.5;
    gM.fillStyle = "#dcf4ff";
    gM.fillRect(0, 0, size, size);
    gB.fillStyle = "#888888";
    gB.fillRect(0, 0, size, size);
    gR.fillStyle = "#303030";
    gR.fillRect(0, 0, size, size);

    // Crystalline ice facets & frost fractures
    for (let i = 0; i < 65; i++) {
      const x1 = deterministicHash(i, 1, 11) * size;
      const y1 = deterministicHash(i, 2, 11) * size;
      const rad = 22 + deterministicHash(i, 3, 11) * 68;
      const bright = i % 2 === 0;
      gM.fillStyle = bright ? "rgba(255,255,255,0.28)" : "rgba(125,211,252,0.24)";
      gM.beginPath();
      gM.moveTo(x1, y1 - rad * 0.6);
      gM.lineTo(x1 + rad * 0.7, y1 + rad * 0.2);
      gM.lineTo(x1 - rad * 0.5, y1 + rad * 0.7);
      gM.closePath?.();
      gM.fill();

      const bv = bright ? 185 : 95;
      gB.fillStyle = `rgba(${bv},${bv},${bv},0.45)`;
      gB.beginPath();
      gB.moveTo(x1, y1 - rad * 0.6);
      gB.lineTo(x1 + rad * 0.7, y1 + rad * 0.2);
      gB.lineTo(x1 - rad * 0.5, y1 + rad * 0.7);
      gB.closePath?.();
      gB.fill();

      gR.fillStyle = bright ? "rgba(25,25,25,0.45)" : "rgba(125,125,125,0.45)";
      gR.beginPath();
      gR.arc(x1, y1, rad * 0.35, 0, Math.PI * 2);
      gR.fill();
    }
    // Sharp micro-cracks
    for (let c = 0; c < 28; c++) {
      const x0 = deterministicHash(c, 5, 19) * size;
      const y0 = deterministicHash(c, 6, 19) * size;
      const x1 = x0 + (deterministicHash(c, 7, 19) - 0.5) * 140;
      const y1 = y0 + (deterministicHash(c, 8, 19) - 0.5) * 140;
      gM.strokeStyle = "rgba(255,255,255,0.68)";
      gM.lineWidth = 2;
      gM.beginPath();
      gM.moveTo(x0, y0);
      gM.lineTo(x1, y1);
      gM.stroke();
      gB.strokeStyle = "#ffffff";
      gB.lineWidth = 2;
      gB.beginPath();
      gB.moveTo(x0, y0);
      gB.lineTo(x1, y1);
      gB.stroke();
    }
  } else if (type === "stone") {
    bumpScale = 0.055;
    roughness = 0.86;
    metalness = 0.04;
    repeatX = 2;
    repeatY = 2;
    gM.fillStyle = "#9ca3af";
    gM.fillRect(0, 0, size, size);
    gB.fillStyle = "#808080";
    gB.fillRect(0, 0, size, size);
    gR.fillStyle = "#cfcfcf";
    gR.fillRect(0, 0, size, size);

    // Mineral aggregate speckles, pores & concrete mottling
    for (let i = 0; i < 900; i++) {
      const x = deterministicHash(i, 1, 29) * size;
      const y = deterministicHash(i, 2, 29) * size;
      const r = 1.5 + deterministicHash(i, 3, 29) * 5.5;
      const v = deterministicHash(i, 4, 29);
      const shade = Math.round(112 + v * 90);
      gM.fillStyle = `rgba(${shade},${shade},${shade + 4},0.42)`;
      gM.beginPath();
      gM.arc(x, y, r, 0, Math.PI * 2);
      gM.fill();

      const bv = Math.round(68 + v * 140);
      gB.fillStyle = `rgba(${bv},${bv},${bv},0.55)`;
      gB.beginPath();
      gB.arc(x, y, r, 0, Math.PI * 2);
      gB.fill();

      const rv = Math.round(180 + (1 - v) * 65);
      gR.fillStyle = `rgba(${rv},${rv},${rv},0.45)`;
      gR.beginPath();
      gR.arc(x, y, r * 1.15, 0, Math.PI * 2);
      gR.fill();
    }
    // Fine stress hairlines
    for (let k = 0; k < 14; k++) {
      const x0 = deterministicHash(k, 9, 31) * size;
      const y0 = deterministicHash(k, 10, 31) * size;
      gB.strokeStyle = "#2b2b2b";
      gB.lineWidth = 1.8;
      gB.beginPath();
      gB.moveTo(x0, y0);
      gB.lineTo(x0 + (deterministicHash(k, 11, 31) - 0.5) * 90, y0 + (deterministicHash(k, 12, 31) - 0.5) * 90);
      gB.stroke();
    }
  } else {
    // Stylized studio satin plastic (Blender clay/toy diorama finish!)
    bumpScale = 0.014;
    roughness = 0.36;
    metalness = 0.08;
    repeatX = 1.5;
    repeatY = 1.5;
    gM.fillStyle = "#f4f6f9";
    gM.fillRect(0, 0, size, size);
    gB.fillStyle = "#808080";
    gB.fillRect(0, 0, size, size);
    gR.fillStyle = "#6e6e6e";
    gR.fillRect(0, 0, size, size);

    // Subtle soft micro-pebble & studio sheen variation
    for (let i = 0; i < 420; i++) {
      const x = deterministicHash(i, 1, 41) * size;
      const y = deterministicHash(i, 2, 41) * size;
      const r = 2 + deterministicHash(i, 3, 41) * 7;
      const v = deterministicHash(i, 4, 41);
      const tone = Math.round(234 + v * 20);
      gM.fillStyle = `rgba(${tone},${tone},${tone},0.22)`;
      gM.beginPath();
      gM.arc(x, y, r, 0, Math.PI * 2);
      gM.fill();

      const bv = Math.round(118 + v * 24);
      gB.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
      gB.beginPath();
      gB.arc(x, y, r * 0.7, 0, Math.PI * 2);
      gB.fill();

      const rv = Math.round(84 + v * 42);
      gR.fillStyle = `rgba(${rv},${rv},${rv},0.35)`;
      gR.beginPath();
      gR.arc(x, y, r, 0, Math.PI * 2);
      gR.fill();
    }
  }

  return {
    type,
    resolution: size,
    map: configureCanvasTexture(cMap, { repeatX, repeatY, isColor: true }),
    bumpMap: configureCanvasTexture(cBump, { repeatX, repeatY, isColor: false }),
    roughnessMap: configureCanvasTexture(cRough, { repeatX, repeatY, isColor: false }),
    bumpScale,
    roughness,
    metalness
  };
}

function createStudioPbrLibrary() {
  return {
    wood: createPbrMaterialSet("wood"),
    metal: createPbrMaterialSet("metal"),
    ice: createPbrMaterialSet("ice"),
    stone: createPbrMaterialSet("stone"),
    plastic: createPbrMaterialSet("plastic")
  };
}

function createContactShadowTexture() {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  g.clearRect(0, 0, size, size);
  if (typeof g.createRadialGradient === "function") {
    const grad = g.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size * 0.48);
    grad.addColorStop(0.0, "rgba(6, 10, 20, 0.56)");
    grad.addColorStop(0.45, "rgba(8, 12, 24, 0.30)");
    grad.addColorStop(0.78, "rgba(8, 12, 24, 0.09)");
    grad.addColorStop(1.0, "rgba(8, 12, 24, 0.0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  } else {
    g.fillStyle = "rgba(8, 12, 24, 0.38)";
    g.beginPath();
    g.arc(size / 2, size / 2, size * 0.42, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowMesh(contactTex, radiusX = 0.55, radiusZ = 0.45, opacity = 0.52) {
  const mat = new THREE.MeshBasicMaterial({
    map: contactTex || null,
    color: 0xffffff,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 1;
  mesh.userData = { isContactShadow: true, noOutline: true, baseOpacity: opacity };
  return mesh;
}

function createBrickTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#e2d5c1";
  g.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 10; r++) {
    const off = (r % 2) * 52;
    for (let col = -1; col <= 6; col++) {
      g.fillStyle = (r + col) % 2 === 0 ? "#b8432e" : "#9e3624";
      g.fillRect(col * 104 + off + 5, r * 52 + 5, 94, 42);
      g.fillStyle = "rgba(255, 224, 194, 0.14)";
      g.fillRect(col * 104 + off + 5, r * 52 + 5, 94, 7);
    }
  }
  return configureCanvasTexture(c, { repeatX: 3, repeatY: 2, isColor: true });
}

function createTileTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#d8e0ea";
  g.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      g.fillStyle = (r + col) % 2 === 0 ? "#fef3c7" : "#fffbeb";
      g.fillRect(col * 128 + 5, r * 128 + 5, 118, 118);
      g.fillStyle = "rgba(255, 255, 255, 0.35)";
      g.fillRect(col * 128 + 5, r * 128 + 5, 118, 10);
    }
  }
  return configureCanvasTexture(c, { repeatX: 4, repeatY: 2.5, isColor: true });
}

function createWoodTexture() {
  return createPbrMaterialSet("wood").map;
}

function createSoilTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#8a562e";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 320; i++) {
    g.fillStyle = i % 3 === 0 ? "#5c3619" : i % 3 === 1 ? "#a86f42" : "#d6ab7c";
    g.beginPath();
    g.arc((i * 83) % 512, (i * 149) % 512, 4 + (i % 10), 0, Math.PI * 2);
    g.fill();
  }
  return configureCanvasTexture(c, { repeatX: 2, repeatY: 2, isColor: true });
}

function createWireMeshTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = "#18181b";
  g.lineWidth = 4;
  for (let i = 0; i <= 128; i += 12) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 128);
    g.moveTo(0, i);
    g.lineTo(128, i);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 2);
  return tex;
}

function createStingraySpotTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#334155";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 46; i++) {
    const x = 16 + ((i * 53) % 224);
    const y = 16 + ((i * 89) % 224);
    const r = 5 + (i % 5);
    g.fillStyle = "#fef3c7";
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  return new THREE.CanvasTexture(c);
}

function createArowanaScaleTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#dc2626";
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = "#fca5a5";
  g.lineWidth = 3;
  for (let y = 8; y < 128; y += 18) {
    const off = ((y / 18) % 2) * 12;
    for (let x = -12; x < 268; x += 24) {
      g.beginPath();
      g.arc(x + off, y, 11, -Math.PI * 0.45, Math.PI * 0.45);
      g.stroke();
    }
  }
  return new THREE.CanvasTexture(c);
}

function createSolarGridTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#0f172a";
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#38bdf8";
  g.lineWidth = 4;
  for (let x = 32; x < 256; x += 32) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 256);
    g.stroke();
  }
  for (let y = 32; y < 256; y += 32) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y);
    g.stroke();
  }
  return new THREE.CanvasTexture(c);
}

function createCapacitorLabelTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#f8fafc";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "#1d4ed8";
  g.fillRect(16, 38, 224, 96);
  g.fillStyle = "#ffffff";
  g.font = "900 54px sans-serif";
  g.textAlign = "center";
  g.fillText("1,5 µF", 128, 102);
  g.fillStyle = "#0f172a";
  g.font = "700 30px monospace";
  g.fillText("450V~ AC", 128, 188);
  return new THREE.CanvasTexture(c);
}

// MaouEdu Sovereign Signature: Dark Obsidian Cutting-Mat Blueprint Grid (@xirooo4k x Overlord War Room!)
function createBlueprintGridTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#121a2b";
  g.fillRect(0, 0, 512, 512);

  // Subtle radial vignette glow
  if (typeof g.createRadialGradient === "function") {
    const rad = g.createRadialGradient(256, 256, 24, 256, 256, 280);
    rad.addColorStop(0, "rgba(245, 158, 11, 0.22)");
    rad.addColorStop(0.55, "rgba(56, 189, 248, 0.14)");
    rad.addColorStop(1, "rgba(9, 10, 15, 0.35)");
    g.fillStyle = rad;
    g.fillRect(0, 0, 512, 512);
  }

  // Minor grid lines (bright tactical cyan blueprint)
  g.strokeStyle = "rgba(56, 189, 248, 0.52)";
  g.lineWidth = 2.6;
  for (let i = 0; i <= 512; i += 32) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 512);
    g.stroke();
    g.beginPath();
    g.moveTo(0, i);
    g.lineTo(512, i);
    g.stroke();
  }

  // Major grid lines (warm amber gold registration lines)
  g.strokeStyle = "rgba(245, 158, 11, 0.78)";
  g.lineWidth = 4.2;
  for (let i = 0; i <= 512; i += 128) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 512);
    g.stroke();
    g.beginPath();
    g.moveTo(0, i);
    g.lineTo(512, i);
    g.stroke();
  }

  // Framing corners + precision ruler ticks
  g.strokeStyle = "#f59e0b";
  g.lineWidth = 8;
  if (typeof g.strokeRect === "function") g.strokeRect(8, 8, 496, 496);
  g.fillStyle = "rgba(253, 224, 71, 0.92)";
  g.font = "900 18px monospace";
  g.fillText("MAOUEDU // OVERLORD LAB 04", 22, 34);
  g.fillText("SCALE 1:12", 386, 488);
  const bTex = new THREE.CanvasTexture(c);
  if (typeof THREE.RepeatWrapping !== "undefined") {
    bTex.wrapS = THREE.RepeatWrapping;
    bTex.wrapT = THREE.RepeatWrapping;
  }
  return bTex;
}

// Hazard Tape Trim Texture (@untabiru5 x @anatomibenda construction diorama borders!)
function createWarningStripeTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "#111827";
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = "#f59e0b";
  for (let x = -64; x < 320; x += 48) {
    g.beginPath();
    g.moveTo(x, 64);
    g.lineTo(x + 24, 64);
    g.lineTo(x + 56, 0);
    g.lineTo(x + 32, 0);
    if (typeof g.closePath === "function") g.closePath();
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  return tex;
}

// Crisp 3D Placard Texture (@kapten.arsitek x @xirooo4k dimensional labels inside WebGL!)
function createCalloutLabelTexture(text = "550°C", accentHex = "#f59e0b") {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 96;
  const g = c.getContext("2d");
  g.fillStyle = "#0b0f19";
  g.fillRect(0, 0, 256, 96);
  g.strokeStyle = accentHex;
  g.lineWidth = 8;
  if (typeof g.strokeRect === "function") g.strokeRect(4, 4, 248, 88);
  g.fillStyle = accentHex;
  g.fillRect(4, 4, 14, 88);
  g.fillStyle = "#f8fafc";
  g.font = "900 30px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const display = String(text || "")
    .replace(/µ|μ/g, "__MU__")
    .toUpperCase()
    .replace(/__MU__/g, "µ")
    .slice(0, 18);
  g.fillText(display, 134, 49, 212);
  return new THREE.CanvasTexture(c);
}

// @dekodaid x @xirooo4k Stylized Ink-Edge Silhouette Outliner (safe under mocks & real WebGL!)
function applyInkOutline(root, colorHex = 0x090a0f, thresholdDeg = 28) {
  if (!root || typeof THREE.EdgesGeometry !== "function" || typeof THREE.LineSegments !== "function") return;
  const edgeMat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.72 });
  const toAttach = [];
  root.traverse((ch) => {
    if (!ch || !ch.isMesh || !ch.geometry || ch.userData?.noOutline) return;
    if (ch.material?.transparent || (ch.material?.opacity ?? 1) < 0.92) return;
    const gType = ch.geometry.type || "";
    if (/SphereGeometry|PlaneGeometry/i.test(gType)) return;
    if (!ch.geometry.attributes?.position) return;
    toAttach.push(ch);
  });
  for (const m of toAttach) {
    try {
      const edges = new THREE.EdgesGeometry(m.geometry, thresholdDeg);
      const lines = new THREE.LineSegments(edges, edgeMat.clone());
      lines.userData = { isInkOutline: true };
      m.add(lines);
    } catch { }
  }
}

// Sovereign Obsidian & Brushed-Gold Diorama Plinth Rim (@xirooo4k x MaouEdu Ciri Khas!)
function addSovereignPlinth(group, w = 5.4, d = 3.2, yTop = 0.0, accentHex = 0xf59e0b, hazardTex = null) {
  const rimH = 0.14;
  const plinth = new THREE.Mesh(
    createRoundedBoxGeometry(w, rimH, d, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.45, roughness: 0.48 })
  );
  plinth.position.set(0, yTop - rimH / 2 - 0.01, 0.05);
  plinth.receiveShadow = true;
  group.add(plinth);

  // Perimeter gold trim strip + optional hazard strip on front cutaway bevel
  const frontBarMat = hazardTex
    ? new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.55 })
    : new THREE.MeshStandardMaterial({ color: accentHex, metalness: 0.65, roughness: 0.3 });
  const frontBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, 0.045, 0.05), frontBarMat);
  frontBar.position.set(0, yTop - 0.03, 0.05 + d / 2 + 0.01);
  group.add(frontBar);

  const goldMat = new THREE.MeshStandardMaterial({ color: accentHex, metalness: 0.78, roughness: 0.25 });
  [[-w / 2 + 0.12, 0.05 - d / 2 + 0.12], [w / 2 - 0.12, 0.05 - d / 2 + 0.12], [-w / 2 + 0.12, 0.05 + d / 2 - 0.12], [w / 2 - 0.12, 0.05 + d / 2 - 0.12]].forEach(([cx, cz]) => {
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.24), goldMat);
    corner.position.set(cx, yTop + 0.005, cz);
    group.add(corner);
  });
}

// Smooth Blender-Style Rounded Bevel Box Geometry (backed by procedural-rig-builder.js!)
function createRoundedBoxGeometry(w = 1, h = 1, d = 1, r = 0.08) {
  return createBevelBoxGeo(w, h, d, r);
}

function easeOutBack(x) {
  const t = Math.max(0, Math.min(1, x));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeInOutCubic(x) {
  const t = Math.max(0, Math.min(1, x));
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(x) {
  const t = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - t, 3);
}

// ============================================================================
// 2. ARTICULATED 3D "IPUL" CHARACTER v2 (Expressive Face, Elbows, Lip-Sync & Contact Shadow)
// ============================================================================
function applyUpperArmIKPose(armObj, forearmObj, ikRes) {
  if (!armObj || !ikRes) return;
  if (ikRes.upperBasis && typeof THREE.Matrix4 === "function" && typeof THREE.Quaternion === "function") {
    const { xAxis, yAxis, zAxis } = ikRes.upperBasis;
    const m = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(xAxis[0], xAxis[1], xAxis[2]),
      new THREE.Vector3(yAxis[0], yAxis[1], yAxis[2]),
      new THREE.Vector3(zAxis[0], zAxis[1], zAxis[2])
    );
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    armObj.rotation.setFromQuaternion(q, "XYZ");
  } else {
    armObj.rotation.set(ikRes.shoulderRotX, ikRes.shoulderRotY, ikRes.shoulderRotZ);
  }
  if (forearmObj) forearmObj.rotation.set(ikRes.elbowRotX, 0, 0);
}

function applyCharacterAppearanceToRig(rig, appearance = null) {
  if (!rig?.materials || !appearance) return;
  const m = rig.materials;
  if (appearance.hoodieColor && m.hoodieMat?.color) m.hoodieMat.color.set(appearance.hoodieColor);
  if (appearance.hoodieTrimColor && m.hoodieDarkMat?.color) m.hoodieDarkMat.color.set(appearance.hoodieTrimColor);
  if (appearance.pantsColor && m.pantsMat?.color) m.pantsMat.color.set(appearance.pantsColor);
  if (appearance.skinColor && m.skinMat?.color) m.skinMat.color.set(appearance.skinColor);
  if (appearance.skinColor && m.headSkinMat?.color) m.headSkinMat.color.set(appearance.skinColor);
  if (appearance.skinColor && m.eyelidMat?.color) {
    m.eyelidMat.color.set(appearance.skinColor);
    m.eyelidMat.emissive?.set?.(appearance.skinColor);
  }
  if (appearance.hairColor && m.hairMat?.color) m.hairMat.color.set(appearance.hairColor);
  if (appearance.shoeColor && m.shoeMat?.color) m.shoeMat.color.set(appearance.shoeColor);
  if (appearance.shoeSoleColor && m.shoeSoleMat?.color) m.shoeSoleMat.color.set(appearance.shoeSoleColor);
}

function createHumanWorkerRig(contactShadowTex = null, appearanceOverride = null) {
  const root = new THREE.Group();
  const app = appearanceOverride || {};
  const skinMat = new THREE.MeshStandardMaterial({ color: app.skinColor || 0xf0bc92, roughness: 0.44, metalness: 0.02 });
  const blushMat = new THREE.MeshStandardMaterial({ color: app.blushColor || 0xfb7185, roughness: 0.65, transparent: true, opacity: 0.34 });
  const hoodieMat = new THREE.MeshStandardMaterial({ color: app.hoodieColor || 0x0d9488, roughness: 0.48, metalness: 0.04 });
  const hoodieDarkMat = new THREE.MeshStandardMaterial({ color: app.hoodieTrimColor || 0x0f766e, roughness: 0.55 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: app.pantsColor || 0x1e3a5f, roughness: 0.62 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: app.shoeColor || 0xf8fafc, roughness: 0.36 });
  const shoeSoleMat = new THREE.MeshStandardMaterial({ color: app.shoeSoleColor || 0x334155, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: app.hairColor || 0x18181b, roughness: 0.7 });

  // Grounding Soft Contact Shadow strictly flush at floor plane (y = 0.003 in root space)
  const contactShadow = createContactShadowMesh(contactShadowTex, 0.46, 0.36, 0.52);
  contactShadow.position.set(0, 0.003, 0.02);
  root.add(contactShadow);

  // Calibrated leg geometry: thigh(0.285) + shin(0.285) + soleOffset(0.026) = 0.596m => shoe sole bottom sits EXACTLY at y = 0.000!
  const THIGH_LEN = 0.285;
  const SHIN_LEN = 0.285;
  const SOLE_OFFSET = 0.026;
  const BASE_HIPS_Y = THIGH_LEN + SHIN_LEN + SOLE_OFFSET; // 0.596

  const hips = new THREE.Group();
  hips.position.y = BASE_HIPS_Y;
  root.add(hips);

  // Sculpted Upper Body Pivot (for breathing, squash-and-stretch & anticipation lean)
  const chest = new THREE.Group();
  hips.add(chest);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.235, 0.35, 12, 20), hoodieMat);
  torso.position.y = 0.32;
  torso.castShadow = true;
  chest.add(torso);

  // Stylized Hoodie Collar & Waist Hem Ring
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.042, 10, 22), hoodieDarkMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.54, 0.01);
  chest.add(collar);

  const hemRing = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.028, 8, 22), hoodieDarkMat);
  hemRing.rotation.x = Math.PI / 2;
  hemRing.position.set(0, 0.11, 0);
  chest.add(hemRing);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.13, 12), skinMat);
  neck.position.set(0, 0.59, 0);
  chest.add(neck);

  // Cute white vertical shirt buttons
  const btnGroup = new THREE.Group();
  const btnMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
  [0.44, 0.32, 0.2].forEach((by) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), btnMat);
    b.position.set(0, by, 0.235);
    btnGroup.add(b);
  });
  chest.add(btnGroup);

  const head = new THREE.Group();
  head.position.y = 0.74;
  chest.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.238, 24, 20), skinMat);
  skull.scale.set(1.0, 1.03, 0.98);
  skull.castShadow = true;
  head.add(skull);

  // Stylized Hair Cap + Front Fringe Tuft
  const hairTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.246, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairTop.position.set(0, 0.028, -0.008);
  head.add(hairTop);

  const hairBang = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.11, 6, 10), hairMat);
  hairBang.position.set(0.055, 0.155, 0.185);
  hairBang.rotation.set(0.25, 0.18, -0.68);
  head.add(hairBang);

  // Little Rounded Ears
  [-0.228, 0.228].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 10), skinMat);
    ear.scale.set(0.62, 1.05, 0.85);
    ear.position.set(ex, -0.005, -0.01);
    head.add(ear);
  });

  // Expressive Eyes (White Sclera + Glossy Dark Iris + Catchlight + Animated Blink Eyelids!)
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.1 });
  const highlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const eyelidMat = new THREE.MeshStandardMaterial({ color: 0xe6ad82, roughness: 0.48 });

  const buildEyeUnit = (sideSign) => {
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(sideSign * 0.082, 0.026, 0.198);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 12), scleraMat);
    sclera.scale.set(0.95, 1.08, 0.65);
    eyeGrp.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), irisMat);
    iris.position.set(0, -0.002, 0.022);
    iris.scale.set(0.95, 1.05, 0.55);
    eyeGrp.add(iris);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), highlightMat);
    glint.position.set(0.009, 0.011, 0.036);
    eyeGrp.add(glint);

    const eyelid = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), eyelidMat);
    eyelid.scale.set(1.0, 1.08, 0.72);
    eyelid.rotation.x = -0.78;
    eyelid.userData.noOutline = true;
    eyeGrp.add(eyelid);

    head.add(eyeGrp);
    return { eyeGrp, eyelid, iris };
  };
  const leftEyeUnit = buildEyeUnit(-1);
  const rightEyeUnit = buildEyeUnit(1);

  // Expressive Eyebrows (animated per mood: panic / focused / celebrate!)
  const browMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 });
  const leftBrow = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.056, 6, 8), browMat);
  leftBrow.rotation.z = Math.PI / 2;
  leftBrow.position.set(-0.082, 0.088, 0.214);
  leftBrow.userData.noOutline = true;
  head.add(leftBrow);

  const rightBrow = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.056, 6, 8), browMat);
  rightBrow.rotation.z = Math.PI / 2;
  rightBrow.position.set(0.082, 0.088, 0.214);
  rightBrow.userData.noOutline = true;
  head.add(rightBrow);

  // Small Stylized Nose & Rosy Cheek Blushes
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), skinMat);
  nose.scale.set(1.05, 0.85, 1.15);
  nose.position.set(0, -0.018, 0.236);
  head.add(nose);

  [-0.125, 0.125].forEach((bx) => {
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), blushMat);
    blush.scale.set(1.2, 0.62, 0.35);
    blush.position.set(bx, -0.036, 0.195);
    blush.userData.noOutline = true;
    head.add(blush);
  });

  // Articulated Audio-Synced Mouth (closed smile lip + dynamic open oral cavity + tongue!)
  const mouth = new THREE.Group();
  mouth.position.set(0, -0.088, 0.214);
  head.add(mouth);

  const mouthInner = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x5b1224, roughness: 0.55 })
  );
  mouthInner.scale.set(1.15, 0.28, 0.45);
  mouthInner.userData.noOutline = true;
  mouth.add(mouthInner);

  const mouthTongue = new THREE.Mesh(
    new THREE.SphereGeometry(0.024, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.42 })
  );
  mouthTongue.position.set(0, -0.012, 0.008);
  mouthTongue.scale.set(1.0, 0.45, 0.45);
  mouthTongue.userData.noOutline = true;
  mouth.add(mouthTongue);

  const mouthSmileBar = new THREE.Mesh(
    new THREE.TorusGeometry(0.036, 0.0075, 6, 14, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0x3f1d1d })
  );
  mouthSmileBar.rotation.z = Math.PI;
  mouthSmileBar.position.set(0, 0.01, 0.014);
  mouthSmileBar.userData.noOutline = true;
  mouth.add(mouthSmileBar);

  // @dhotscliper Yellow Farmer Caping Hat with crisp dark outline rim!
  const capingGroup = new THREE.Group();
  const capingCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.58, 0.24, 24),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.62 })
  );
  capingCone.castShadow = true;
  capingGroup.add(capingCone);
  const capingRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.58, 0.018, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0x141824 })
  );
  capingRim.rotation.x = Math.PI / 2;
  capingRim.position.y = -0.11;
  capingGroup.add(capingRim);
  capingGroup.position.set(0, 0.22, 0);
  capingGroup.visible = false;
  head.add(capingGroup);

  // Chef Hat
  const chefHat = new THREE.Group();
  const chefBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.16, 14),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 })
  );
  chefBase.position.y = 0.22;
  chefHat.add(chefBase);
  const chefPuff = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 })
  );
  chefPuff.position.y = 0.34;
  chefHat.add(chefPuff);
  chefHat.visible = false;
  head.add(chefHat);

  // Articulated 2-Segment Legs (Hip/Thigh -> Knee Joint -> Shin -> Ankle/Sneaker, sole bottom === y=0.000 in root space!)
  const buildLeg = (sideSign) => {
    const thigh = new THREE.Group();
    thigh.position.set(sideSign * 0.11, 0.0, 0);
    hips.add(thigh);

    const thighMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.17, 8, 12), pantsMat);
    thighMesh.position.y = -THIGH_LEN * 0.5;
    thighMesh.castShadow = true;
    thigh.add(thighMesh);

    const knee = new THREE.Group();
    knee.position.set(0, -THIGH_LEN, 0);
    thigh.add(knee);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 10), pantsMat);
    knee.add(kneeCap);

    const shinMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.16, 8, 12), pantsMat);
    shinMesh.position.y = -SHIN_LEN * 0.5;
    shinMesh.castShadow = true;
    knee.add(shinMesh);

    const ankle = new THREE.Group();
    ankle.position.set(0, -SHIN_LEN, 0);
    knee.add(ankle);

    // Sneaker upper sits cleanly ABOVE the sole; sole bottom is at exact y = -0.026 relative to ankle!
    const shoe = new THREE.Mesh(createBevelBoxGeo(0.132, 0.082, 0.225, 0.028), shoeMat);
    shoe.position.set(0, 0.028, 0.044);
    shoe.castShadow = true;
    ankle.add(shoe);

    const sole = new THREE.Mesh(createBevelBoxGeo(0.140, 0.026, 0.236, 0.01), shoeSoleMat);
    sole.position.set(0, -0.013, 0.044);
    sole.castShadow = true;
    ankle.add(sole);

    // Exact world-space ground contact probe at bottom of shoe sole
    const soleRef = new THREE.Object3D();
    soleRef.position.set(0, -SOLE_OFFSET, 0.044);
    ankle.add(soleRef);

    return { thigh, knee, ankle, soleRef };
  };
  const leftLegRig = buildLeg(-1);
  const rightLegRig = buildLeg(1);
  const leftLeg = leftLegRig.thigh;
  const rightLeg = rightLegRig.thigh;

  // Articulated 2-Segment Arms + Graspable Fingers + Calibrated Hand Socket
  const UPPER_ARM_LEN = 0.24;
  const LOWER_ARM_LEN = 0.25;
  const buildArticulatedArm = (sideSign) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sideSign * 0.26, 0.46, 0);
    chest.add(shoulder);

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), hoodieMat);
    shoulderCap.scale.set(0.92, 0.96, 0.92);
    shoulder.add(shoulderCap);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.185, 8, 12), hoodieMat);
    upperArm.position.y = -UPPER_ARM_LEN * 0.5;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const forearm = new THREE.Group();
    forearm.position.set(0, -UPPER_ARM_LEN, 0);
    shoulder.add(forearm);

    const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.060, 10, 10), hoodieMat);
    forearm.add(elbowCap);

    const lowerArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.165, 8, 12), hoodieMat);
    lowerArm.position.y = -LOWER_ARM_LEN * 0.46;
    lowerArm.castShadow = true;
    forearm.add(lowerArm);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.015, 8, 16), hoodieDarkMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.20;
    forearm.add(cuff);

    const hand = new THREE.Group();
    hand.position.y = -LOWER_ARM_LEN;
    forearm.add(hand);

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.074, 16, 14), skinMat);
    palm.scale.set(0.96, 0.90, 0.72);
    palm.castShadow = true;
    hand.add(palm);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.020, 0.038, 6, 8), skinMat);
    thumb.position.set(-sideSign * 0.056, 0.01, 0.036);
    thumb.rotation.set(0.35, 0, sideSign * 0.65);
    hand.add(thumb);

    const fingersPivot = new THREE.Group();
    fingersPivot.position.set(0, -0.048, 0.018);
    hand.add(fingersPivot);
    [-0.030, 0, 0.030].forEach((fx) => {
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.042, 6, 8), skinMat);
      finger.position.set(fx, -0.028, 0.010);
      finger.castShadow = true;
      fingersPivot.add(finger);
    });

    const handSocket = new THREE.Group();
    handSocket.position.set(0, -0.02, 0.055);
    hand.add(handSocket);

    return { arm: shoulder, forearm, hand, fingers: fingersPivot, thumb, socket: handSocket };
  };
  const leftArmRig = buildArticulatedArm(-1);
  const rightArmRig = buildArticulatedArm(1);
  const leftArm = leftArmRig.arm;
  const rightArm = rightArmRig.arm;
  const leftForearm = leftArmRig.forearm;
  const rightForearm = rightArmRig.forearm;

  // Switchable Bamboo Scoop / Blowtorch Group mounted at right hand
  const toolGroup = new THREE.Group();
  toolGroup.position.set(0, -0.23, 0.06);
  rightForearm.add(toolGroup);
  const stick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.9, 8),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 })
  );
  stick.position.y = -0.28;
  stick.rotation.x = 0.42;
  toolGroup.add(stick);

  const basketRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.022, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0x18181b })
  );
  basketRim.position.set(0, -0.68, -0.18);
  basketRim.rotation.x = Math.PI / 2;
  basketRim.visible = false;
  toolGroup.add(basketRim);

  const flameTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.06, 0.16, 8),
    new THREE.MeshBasicMaterial({ color: 0xf97316 })
  );
  flameTip.position.set(0, -0.66, -0.16);
  flameTip.rotation.x = Math.PI + 0.45;
  flameTip.visible = false;
  toolGroup.add(flameTip);

  return {
    root,
    hips,
    chest,
    head,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
    leftHand: leftArmRig.hand,
    rightHand: rightArmRig.hand,
    leftFingers: leftArmRig.fingers,
    rightFingers: rightArmRig.fingers,
    leftThumb: leftArmRig.thumb,
    rightThumb: rightArmRig.thumb,
    leftHandSocket: leftArmRig.socket,
    rightHandSocket: rightArmRig.socket,
    leftLeg,
    rightLeg,
    leftKnee: leftLegRig.knee,
    rightKnee: rightLegRig.knee,
    leftAnkle: leftLegRig.ankle,
    rightAnkle: rightLegRig.ankle,
    leftSoleRef: leftLegRig.soleRef,
    rightSoleRef: rightLegRig.soleRef,
    baseHipsY: BASE_HIPS_Y,
    thighLen: THIGH_LEN,
    shinLen: SHIN_LEN,
    soleOffset: SOLE_OFFSET,
    upperArmLen: UPPER_ARM_LEN,
    lowerArmLen: LOWER_ARM_LEN,
    leftEye: leftEyeUnit.eyeGrp,
    rightEye: rightEyeUnit.eyeGrp,
    leftIris: leftEyeUnit.iris,
    rightIris: rightEyeUnit.iris,
    leftEyelid: leftEyeUnit.eyelid,
    rightEyelid: rightEyeUnit.eyelid,
    leftBrow,
    rightBrow,
    mouth,
    mouthInner,
    mouthTongue,
    mouthSmileBar,
    contactShadow,
    toolGroup,
    basketRim,
    flameTip,
    capingHat: capingGroup,
    chefHat,
    materials: {
      skinMat,
      hoodieMat,
      hoodieDarkMat,
      pantsMat,
      shoeMat,
      shoeSoleMat
    }
  };
}

// ============================================================================
// 3. DETAILED 3D FISH (+ DROP SHADOW), RICE STALK, PALM, GEAR, FAN, COIL
// ============================================================================
function createFishMesh(species = "arowana", colorHex = "#ef4444", scaleTex = null) {
  const g = new THREE.Group();
  const baseColor = new THREE.Color(colorHex || (species === "betta" ? "#2563eb" : "#ef4444"));

  // Grounding Soft Shadow Oval beneath every fish (ref_1.jpg!)
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.28, 16),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.22 })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.scale.set(1.5, 0.65, 1);

  if (species === "betta") {
    const bodyMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.25, metalness: 0.2 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), bodyMat);
    body.scale.set(1.45, 0.62, 0.42);
    g.add(body);

    const finMat = new THREE.MeshPhysicalMaterial({
      color: baseColor.clone().lerp(new THREE.Color("#f43f5e"), 0.35),
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      roughness: 0.2
    });
    const tail = new THREE.Mesh(new THREE.CircleGeometry(0.3, 16, -Math.PI * 0.45, Math.PI * 0.9), finMat);
    tail.position.set(-0.2, 0, 0);
    tail.rotation.y = Math.PI;
    g.add(tail);

    const dorsal = new THREE.Mesh(new THREE.CircleGeometry(0.18, 12, 0, Math.PI), finMat);
    dorsal.position.set(-0.04, 0.09, 0);
    g.add(dorsal);

    const anal = new THREE.Mesh(new THREE.CircleGeometry(0.2, 12, Math.PI, Math.PI), finMat);
    anal.position.set(-0.06, -0.08, 0);
    g.add(anal);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat);
    e1.position.set(0.17, 0.03, 0.055);
    g.add(e1);
    const e2 = e1.clone();
    e2.position.z = -0.055;
    g.add(e2);
    return { group: g, tail, shadowDisc };
  }

  // Sculpted Scaled Arowana / Orange Carp (matches ref_1.jpg & ref_3.jpg!)
  const bodyMat = new THREE.MeshStandardMaterial({
    color: species === "orange_fish" ? 0xf97316 : baseColor,
    map: species === "arowana" && scaleTex ? scaleTex : null,
    roughness: 0.26,
    metalness: 0.2
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 14), bodyMat);
  body.scale.set(species === "arowana" ? 1.95 : 1.4, 0.46, 0.3);
  body.castShadow = true;
  g.add(body);

  const finMat = new THREE.MeshStandardMaterial({
    color: species === "orange_fish" ? 0xfb923c : 0xf43f5e,
    roughness: 0.35,
    side: THREE.DoubleSide
  });
  const tail = new THREE.Mesh(new THREE.CircleGeometry(0.145, 10, -Math.PI * 0.42, Math.PI * 0.84), finMat);
  tail.position.set(species === "arowana" ? -0.43 : -0.31, 0, 0);
  tail.rotation.y = Math.PI;
  g.add(tail);

  if (species === "arowana") {
    const dorsalLong = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.02), finMat);
    dorsalLong.position.set(-0.22, 0.09, 0);
    dorsalLong.rotation.z = 0.08;
    g.add(dorsalLong);
    const analLong = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.02), finMat);
    analLong.position.set(-0.22, -0.08, 0);
    g.add(analLong);

    // Classic Arowana Mouth Whisker Barbels!
    const barbelMat = new THREE.MeshBasicMaterial({ color: 0x7f1d1d });
    [-0.03, 0.03].forEach((bz) => {
      const barb = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.004, 0.09, 5), barbelMat);
      barb.position.set(0.41, 0.01, bz);
      barb.rotation.z = -1.1;
      g.add(barb);
    });
  }

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), eyeMat);
  e1.position.set(species === "arowana" ? 0.31 : 0.21, 0.03, 0.058);
  g.add(e1);
  const e2 = e1.clone();
  e2.position.z = -0.058;
  g.add(e2);
  return { group: g, tail, shadowDisc };
}

function createGoldenRicePlant() {
  const g = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.7 });
  const grainMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
  for (let b = 0; b < 3; b++) {
    const offX = (b - 1) * 0.06;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.024, 0.92, 6), stemMat);
    stem.position.set(offX, 0.46, (b % 2) * 0.04);
    g.add(stem);
    // Curved golden drooping grain head at top (ref_3.jpg!)
    const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.26, 4, 8), grainMat);
    head.position.set(offX + 0.06, 0.96, (b % 2) * 0.04);
    head.rotation.z = -0.58 + b * 0.14;
    g.add(head);
  }
  return g;
}

function createCoconutPalm(x, z, scale = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08 * scale, 0.14 * scale, 1.9 * scale, 8),
    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 })
  );
  trunk.position.y = 0.95 * scale;
  trunk.rotation.z = 0.08;
  g.add(trunk);

  const leafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.65, side: THREE.DoubleSide });
  for (let f = 0; f < 6; f++) {
    const ang = (f / 6) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.24 * scale, 1.05 * scale, 4), leafMat);
    frond.position.set(Math.cos(ang) * 0.45 * scale, 1.85 * scale, Math.sin(ang) * 0.45 * scale);
    frond.rotation.z = -1.25;
    frond.rotation.y = -ang;
    g.add(frond);
  }
  g.position.set(x, 0, z);
  return g;
}

function buildGearMesh(radius = 0.3, teeth = 8, color = "#f59e0b", metallic = true) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    metalness: metallic ? 0.65 : 0.15,
    roughness: metallic ? 0.28 : 0.45
  });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.14, 20), mat);
  disc.rotation.x = Math.PI / 2;
  disc.castShadow = true;
  g.add(disc);
  for (let i = 0; i < teeth; i++) {
    const ang = (i / teeth) * Math.PI * 2;
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.32, radius * 0.28, 0.15), mat);
    tooth.position.set(Math.cos(ang) * (radius + radius * 0.14), Math.sin(ang) * (radius + radius * 0.14), 0);
    tooth.rotation.z = ang;
    g.add(tooth);
  }
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.32, radius * 0.32, 0.18, 12),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 })
  );
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  return g;
}

function buildFanMesh(radius = 0.45, blades = 3, color = "#38bdf8") {
  const g = new THREE.Group();
  const bladeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    transparent: true,
    opacity: 0.88,
    roughness: 0.18
  });
  const hub = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.22, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 })
  );
  g.add(hub);
  for (let i = 0; i < blades; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.z = (i * Math.PI * 2) / blades;
    const blade = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.34, radius * 0.16, radius * 0.88, 10), bladeMat);
    blade.scale.set(1, 1, 0.14);
    blade.position.set(0, radius * 0.54, 0.04);
    blade.rotation.y = 0.28;
    blade.castShadow = true;
    pivot.add(blade);
    g.add(pivot);
  }
  return g;
}

function buildHelixCoilMesh(radius = 0.35, h = 0.65, turns = 5, tube = 0.04, color = "#38bdf8", glow = false) {
  const pts = [];
  const steps = turns * 18;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const ang = u * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(ang) * radius, (u - 0.5) * h, Math.sin(ang) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geom = new THREE.TubeGeometry(curve, steps, tube, 8, false);
  const c = new THREE.Color(color);
  const mat = new THREE.MeshStandardMaterial({
    color: c,
    emissive: glow ? c.clone().multiplyScalar(0.55) : new THREE.Color(0x000000),
    metalness: 0.45,
    roughness: 0.28
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  return mesh;
}

function buildCurvedTube(from, to, radius = 0.04, color = "#64748b", glow = false) {
  const p0 = new THREE.Vector3(from[0], from[1], from[2]);
  const p2 = new THREE.Vector3(to[0], to[1], to[2]);
  const mid = new THREE.Vector3((p0.x + p2.x) / 2, Math.max(p0.y, p2.y) + 0.16, (p0.z + p2.z) / 2 + 0.08);
  const curve = new THREE.CatmullRomCurve3([p0, mid, p2]);
  const geom = new THREE.TubeGeometry(curve, 16, radius, 8, false);
  const c = new THREE.Color(color);
  const mat = new THREE.MeshStandardMaterial({
    color: c,
    emissive: glow ? c.clone().multiplyScalar(0.45) : new THREE.Color(0x000000),
    metalness: 0.45,
    roughness: 0.3
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  return mesh;
}

function createStingrayMesh(spotTex, scale = 1, bellyAlert = false) {
  const g = new THREE.Group();
  const topMat = new THREE.MeshStandardMaterial({
    map: spotTex,
    color: bellyAlert ? 0xf87171 : 0xffffff,
    roughness: 0.35
  });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.14, 18), topMat);
  disc.scale.set(1.22, 0.46, 1.05);
  disc.castShadow = true;
  g.add(disc);

  const belly = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 12, 8),
    new THREE.MeshStandardMaterial({ color: bellyAlert ? 0xfca5a5 : 0xfef3c7, roughness: 0.5 })
  );
  belly.scale.set(1.1, 0.16, 0.95);
  belly.position.y = -0.028;
  g.add(belly);

  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.035, 0.52), topMat);
  leftWing.position.set(-0.34, 0.01, 0);
  g.add(leftWing);
  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.035, 0.52), topMat);
  rightWing.position.set(0.34, 0.01, 0);
  g.add(rightWing);

  const tail = new THREE.Group();
  tail.position.set(-0.4, 0, 0);
  const tailRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.035, 0.58, 8),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 })
  );
  tailRod.rotation.z = Math.PI / 2;
  tailRod.position.x = -0.26;
  tail.add(tailRod);

  const spineTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.042, 0.16, 8),
    new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: 0x9f1239 })
  );
  spineTip.rotation.z = Math.PI / 2;
  spineTip.position.set(-0.36, 0.035, 0);
  spineTip.visible = false;
  tail.add(spineTip);
  g.add(tail);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  [-0.085, 0.085].forEach((ez) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), eyeMat);
    eye.position.set(0.18, 0.045, ez);
    g.add(eye);
  });

  g.scale.setScalar(scale);
  return { group: g, leftWing, rightWing, tail, spineTip };
}

function createCamelMascot() {
  const g = new THREE.Group();
  const coat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.55 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.34, 8, 12), coat);
  body.rotation.z = Math.PI / 2;
  body.position.y = 0.46;
  body.castShadow = true;
  g.add(body);

  const hump = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), coat);
  hump.position.set(-0.02, 0.62, 0);
  g.add(hump);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.38, 8), coat);
  neck.position.set(0.26, 0.68, 0);
  neck.rotation.z = -0.35;
  g.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), coat);
  head.scale.set(1.25, 0.9, 0.85);
  head.position.set(0.36, 0.86, 0);
  g.add(head);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), eyeMat);
  eye.position.set(0.42, 0.88, 0.085);
  g.add(eye);

  [[-0.14, 0.09], [-0.14, -0.09], [0.14, 0.09], [0.14, -0.09]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.44, 6), coat);
    leg.position.set(lx, 0.22, lz);
    g.add(leg);
  });
  return g;
}

function createFilterSumpMesh(w = 1.0, h = 0.68, d = 0.72, accentColor = "#0ea5e9") {
  const g = new THREE.Group();
  const boxMat = new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.34, roughness: 0.1 });
  const tank = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
  g.add(tank);
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), new THREE.LineBasicMaterial({ color: 0x0284c7 })));

  // 2 Internal Chamber Baffles
  const baffleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 });
  [-w * 0.17, w * 0.17].forEach((bx) => {
    const baf = new THREE.Mesh(new THREE.BoxGeometry(0.03, h * 0.82, d - 0.05), baffleMat);
    baf.position.set(bx, -h * 0.05, 0);
    g.add(baf);
  });

  // Chamber 1: Filter Brushes
  const brushMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
  [-0.16, 0, 0.16].forEach((bz) => {
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, h * 0.68, 8), brushMat);
    br.position.set(-w * 0.33, 0, bz);
    g.add(br);
  });

  // Chamber 2: Stacked Blue & Yellow Foam Sponges
  const spBlue = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.25, h * 0.28, d * 0.78),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.9 })
  );
  spBlue.position.set(0, -h * 0.18, 0);
  g.add(spBlue);
  const spYellow = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.25, h * 0.22, d * 0.78),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.9 })
  );
  spYellow.position.set(0, h * 0.1, 0);
  g.add(spYellow);

  // Chamber 3: Bio-bacteria Media + Submersible Pump
  const pump = new THREE.Mesh(
    createRoundedBoxGeometry(w * 0.22, h * 0.28, d * 0.45, 0.03),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(accentColor), roughness: 0.35 })
  );
  pump.position.set(w * 0.34, -h * 0.26, 0);
  g.add(pump);

  const bioSpheres = [];
  const bioMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x10b981, emissiveIntensity: 0.4 });
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), bioMat);
    sp.position.set(w * 0.33 + ((i % 2) - 0.5) * 0.12, -0.05 + Math.floor(i / 2) * 0.1, ((i % 3) - 1) * 0.12);
    g.add(sp);
    bioSpheres.push({ mesh: sp, baseY: sp.position.y, seed: i * 1.1 });
  }
  g.userData.bioSpheres = bioSpheres;
  return g;
}

function createTurbineGenMesh(radius = 0.42, blades = 8, color = "#e2e8f0", glowing = true) {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.35 });
  const base = new THREE.Mesh(createRoundedBoxGeometry(radius * 2.6, 0.14, radius * 1.4, 0.03), frameMat);
  base.position.y = -radius * 0.95;
  base.castShadow = true;
  g.add(base);

  const rotor = buildFanMesh(radius * 0.92, Math.max(6, blades), color);
  rotor.position.set(-radius * 0.65, 0, 0);
  rotor.rotation.y = Math.PI / 2;
  g.add(rotor);

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, radius * 1.7, 12),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 })
  );
  shaft.rotation.z = Math.PI / 2;
  g.add(shaft);

  const genBody = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, radius * 0.95, 18),
    new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.55, roughness: 0.3 })
  );
  genBody.rotation.z = Math.PI / 2;
  genBody.position.set(radius * 0.55, 0, 0);
  genBody.castShadow = true;
  g.add(genBody);

  const terminal = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 10, 10),
    new THREE.MeshStandardMaterial({
      color: glowing ? 0xfde047 : 0x64748b,
      emissive: glowing ? 0xf59e0b : 0x000000
    })
  );
  terminal.position.set(radius * 0.65, radius * 0.66, 0);
  g.add(terminal);

  g.userData.spinChild = rotor;
  return g;
}

function createMinerRigMesh(w = 0.88, h = 0.68, d = 0.58, color = "#475569", immersed = false) {
  const g = new THREE.Group();
  const chassis = new THREE.Mesh(
    createRoundedBoxGeometry(w, h, d, 0.05),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(color), metalness: 0.65, roughness: 0.35 })
  );
  chassis.castShadow = true;
  g.add(chassis);

  const topBoard = new THREE.Mesh(
    createRoundedBoxGeometry(w * 0.72, 0.08, d * 0.65, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
  );
  topBoard.position.y = h / 2 + 0.04;
  g.add(topBoard);

  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 8, 8),
    new THREE.MeshBasicMaterial({ color: immersed ? 0x10b981 : 0xef4444 })
  );
  led.position.set(w * 0.34, h * 0.28, d / 2 + 0.02);
  g.add(led);

  const spinFans = [];
  [-w * 0.22, w * 0.22].forEach((fx) => {
    const fan = buildFanMesh(Math.min(w, h) * 0.28, 4, "#0f172a");
    fan.position.set(fx, -0.02, d / 2 + 0.025);
    g.add(fan);
    spinFans.push(fan);
  });
  g.userData.spinFans = spinFans;

  if (immersed) {
    const vat = new THREE.Mesh(
      new THREE.BoxGeometry(w * 1.38, h * 1.38, d * 1.45),
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.32, roughness: 0.08 })
    );
    g.add(vat);
    g.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w * 1.38, h * 1.38, d * 1.45)), new THREE.LineBasicMaterial({ color: 0xe0f2fe })));
  }
  return g;
}

function createSoundRingsMesh(radius = 0.75, rings = 4, color = "#ef4444") {
  const g = new THREE.Group();
  const c = new THREE.Color(color);
  const ringMeshes = [];
  for (let i = 0; i < rings; i++) {
    const r = radius * (0.4 + (i / rings) * 0.7);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.024, 8, 28),
      new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85 - i * 0.15 })
    );
    ring.position.z = i * 0.06;
    g.add(ring);
    ringMeshes.push({ mesh: ring, idx: i });
  }
  g.userData.ringMeshes = ringMeshes;
  return g;
}

function createRebarPitMesh(w = 1.15, h = 0.5, d = 0.85) {
  const g = new THREE.Group();
  const plankMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.78 });
  const rebarMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.35 });

  const concrete = new THREE.Mesh(
    new THREE.BoxGeometry(w - 0.08, 0.08, d - 0.08),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 })
  );
  concrete.position.y = -h * 0.42;
  g.add(concrete);

  [-w / 2, w / 2].forEach((px) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, d), plankMat);
    wall.position.x = px;
    g.add(wall);
  });
  [-d / 2, d / 2].forEach((pz) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), plankMat);
    wall.position.z = pz;
    g.add(wall);
  });

  for (let i = -2; i <= 2; i++) {
    const barX = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, w * 0.88, 6), rebarMat);
    barX.rotation.z = Math.PI / 2;
    barX.position.set(0, -h * 0.28, (i / 2.5) * (d * 0.45));
    g.add(barX);

    const barZ = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, d * 0.88, 6), rebarMat);
    barZ.rotation.x = Math.PI / 2;
    barZ.position.set((i / 2.5) * (w * 0.45), -h * 0.25, 0);
    g.add(barZ);
  }
  return g;
}

function createThermalPlatesMesh(w = 1.55, d = 1.05, heated = false, color = "#64748b") {
  const g = new THREE.Group();
  const tankUnder = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.96, 0.14, d * 0.96),
    new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: heated ? 0x7c2d12 : 0x451a03, roughness: 0.4 })
  );
  tankUnder.position.y = -0.05;
  g.add(tankUnder);

  const tiles = [];
  const tw = w * 0.28;
  const td = d * 0.28;
  const tileMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(heated ? "#fb923c" : color),
    emissive: heated ? new THREE.Color(0x9a3412) : new THREE.Color(0x000000),
    metalness: 0.72,
    roughness: 0.28
  });

  for (let r = -1; r <= 1; r++) {
    for (let c = -1; c <= 1; c++) {
      const tile = new THREE.Mesh(createRoundedBoxGeometry(tw, 0.09, td, 0.015), tileMat);
      const gap = heated ? 1.02 : 1.18;
      tile.position.set(c * tw * gap, 0.07, r * td * gap);
      tile.castShadow = true;
      g.add(tile);
      tiles.push({ mesh: tile, col: c, row: r, tw, td });
    }
  }
  g.userData.tiles = tiles;
  g.userData.heated = heated;
  return g;
}

function createAircraftJetMesh(color = "#1e293b", heated = false) {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    emissive: heated ? new THREE.Color(0x7c2d12) : new THREE.Color(0x000000),
    metalness: 0.55,
    roughness: 0.35
  });

  const fuselage = new THREE.Mesh(new THREE.ConeGeometry(0.16, 2.25, 10), hullMat);
  fuselage.rotation.z = -Math.PI / 2;
  fuselage.scale.set(1, 1, 0.55);
  fuselage.castShadow = true;
  g.add(fuselage);

  const cockpit = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.1, 0.14),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  cockpit.position.set(0.42, 0.08, 0);
  g.add(cockpit);

  const deltaWing = new THREE.Mesh(new THREE.ConeGeometry(0.88, 1.55, 3), hullMat);
  deltaWing.rotation.z = -Math.PI / 2;
  deltaWing.scale.set(0.08, 1, 1.25);
  deltaWing.position.set(-0.22, -0.02, 0);
  deltaWing.castShadow = true;
  g.add(deltaWing);

  [-0.36, 0.36].forEach((ez) => {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 1.05, 12), hullMat);
    pod.rotation.z = Math.PI / 2;
    pod.position.set(-0.32, 0.01, ez);
    g.add(pod);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.03), hullMat);
    fin.position.set(-0.68, 0.14, ez * 0.92);
    fin.rotation.x = ez > 0 ? 0.25 : -0.25;
    g.add(fin);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.095, heated ? 0.55 : 0.18, 10),
      new THREE.MeshBasicMaterial({ color: heated ? 0xf97316 : 0x64748b })
    );
    flame.rotation.z = Math.PI / 2;
    flame.position.set(heated ? -1.05 : -0.88, 0.01, ez);
    g.add(flame);
  });

  // Landing gear legs
  [[-0.3, -0.2, 0.26], [-0.3, -0.2, -0.26], [0.55, -0.2, 0]].forEach(([gx, gy, gz]) => {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 6), new THREE.MeshStandardMaterial({ color: 0x94a3b8 }));
    strut.position.set(gx, gy + 0.06, gz);
    g.add(strut);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 10), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(gx, gy - 0.06, gz);
    g.add(wheel);
  });

  return g;
}

// ============================================================================
// 3B. VT SYNTHESIS PREFABS (@kapten.arsitek, @xirooo4k, @dekodaid)
// ============================================================================
function createVectorArrowsMesh(from = [-0.6, 0.5, 0], to = [0.6, 0.5, 0], count = 3, color = "#ef4444", size = 0.14, speed = 1.8) {
  const g = new THREE.Group();
  const c = new THREE.Color(color);
  const f = new THREE.Vector3(from[0] ?? -0.6, from[1] ?? 0.5, from[2] ?? 0);
  const t = new THREE.Vector3(to[0] ?? 0.6, to[1] ?? 0.5, to[2] ?? 0);
  const dir = new THREE.Vector3(t.x - f.x, t.y - f.y, t.z - f.z);
  const len = Math.max(0.2, Math.hypot(dir.x, dir.y, dir.z));
  const arrows = [];
  const mat = new THREE.MeshStandardMaterial({
    color: c,
    emissive: c.clone().multiplyScalar(0.55),
    roughness: 0.25,
    metalness: 0.2
  });

  for (let i = 0; i < count; i++) {
    const unit = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.16, size * 0.16, size * 1.15, 8), mat);
    shaft.position.y = -size * 0.45;
    unit.add(shaft);
    const head = new THREE.Mesh(new THREE.ConeGeometry(size * 0.42, size * 0.72, 10), mat);
    head.position.y = size * 0.36;
    unit.add(head);

    if (typeof THREE.Quaternion === "function" && typeof THREE.Vector3 === "function") {
      const nDir = new THREE.Vector3(dir.x / len, dir.y / len, dir.z / len);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), nDir);
      unit.quaternion?.copy(q);
    } else {
      unit.rotation.z = -Math.atan2(dir.x, dir.y);
    }
    g.add(unit);
    arrows.push({ mesh: unit, tOffset: i / Math.max(1, count) });
  }
  g.userData.vectorArrows = { from: f, to: t, speed, arrows };
  return g;
}

function createSpotlightConeMesh(radius = 0.65, h = 1.65, color = "#fde047") {
  const g = new THREE.Group();
  const c = new THREE.Color(color);
  const head = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.22, radius * 0.3, 0.16, 14),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.75, roughness: 0.3 })
  );
  head.position.y = h / 2 + 0.06;
  g.add(head);

  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, 0.04, 12),
    new THREE.MeshBasicMaterial({ color: c })
  );
  lens.position.y = h / 2 - 0.02;
  g.add(lens);

  const coneMat = new THREE.MeshBasicMaterial({
    color: c,
    transparent: true,
    opacity: 0.19,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.14, radius, h, 20, 1, true), coneMat);
  cone.userData.noOutline = true;
  g.add(cone);

  const floorDisc = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.92, 0.026, 8, 28),
    new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85 })
  );
  floorDisc.rotation.x = Math.PI / 2;
  floorDisc.position.y = -h / 2 + 0.02;
  floorDisc.userData.noOutline = true;
  g.add(floorDisc);

  g.userData.spotlightCone = { cone, coneMat, floorDisc };
  return g;
}

function createExplodeStackMesh(w = 1.15, d = 0.85, layers = 4, baseColor = "#38bdf8", accentColor = "#f59e0b", explodeAmount = 0.28) {
  const g = new THREE.Group();
  const count = Math.max(2, Math.min(5, layers || 4));
  const palette = ["#1e293b", accentColor, baseColor, "#0f172a", "#94a3b8"];
  const stackLayers = [];

  for (let i = 0; i < count; i++) {
    const layer = new THREE.Group();
    const isHeatFin = i === count - 2 && count >= 3;
    const isTopShroud = i === count - 1;
    const lw = w * (isTopShroud ? 0.98 : 0.82 + i * 0.04);
    const ld = d * (isTopShroud ? 0.96 : 0.8 + i * 0.04);
    const lh = i === 0 ? 0.09 : 0.07;

    const plate = new THREE.Mesh(
      createRoundedBoxGeometry(lw, lh, ld, 0.02),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(palette[i % palette.length]),
        metalness: i === 1 || isHeatFin ? 0.65 : 0.25,
        roughness: 0.34,
        emissive: i === 1 ? new THREE.Color(accentColor).multiplyScalar(0.25) : new THREE.Color(0x000000)
      })
    );
    plate.castShadow = true;
    layer.add(plate);

    if (isHeatFin) {
      for (let f = -3; f <= 3; f++) {
        const fin = new THREE.Mesh(
          new THREE.BoxGeometry(lw * 0.9, 0.07, 0.025),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.22 })
        );
        fin.position.set(0, 0.06, f * (ld * 0.11));
        layer.add(fin);
      }
    }
    if (isTopShroud) {
      const fan = buildFanMesh(Math.min(lw, ld) * 0.34, 4, accentColor);
      fan.rotation.x = -Math.PI / 2;
      fan.position.y = 0.055;
      layer.add(fan);
      g.userData.spinChild = fan;
    }

    const baseLocalY = (i - (count - 1) / 2) * 0.11;
    layer.position.y = baseLocalY;
    g.add(layer);
    stackLayers.push({ mesh: layer, baseLocalY, idx: i });
  }

  // Vertical guide rails showing assembly axis (@xirooo4k CAD look!)
  const railMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.45 });
  [[-w * 0.46, -d * 0.44], [w * 0.46, -d * 0.44], [-w * 0.46, d * 0.44], [w * 0.46, d * 0.44]].forEach(([rx, rz]) => {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, count * (explodeAmount + 0.12), 6), railMat);
    rail.userData.noOutline = true;
    rail.position.set(rx, 0.18, rz);
    g.add(rail);
  });

  g.userData.explodeStack = { layers: stackLayers, explodeAmount };
  return g;
}

function createCalloutPinMesh(h = 0.8, label = "500°C", color = "#f59e0b") {
  const g = new THREE.Group();
  const c = new THREE.Color(color);
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, h, 8),
    new THREE.MeshBasicMaterial({ color: c })
  );
  stem.position.y = h / 2;
  stem.userData.noOutline = true;
  g.add(stem);

  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 10, 10),
    new THREE.MeshBasicMaterial({ color: c })
  );
  dot.position.y = 0.02;
  g.add(dot);

  const tex = createCalloutLabelTexture(label, color);
  const placard = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.28, 0.045),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.1 })
  );
  placard.position.set(0, h + 0.14, 0);
  g.add(placard);
  g.userData.calloutPin = { placard, baseY: h + 0.14 };
  return g;
}

// ============================================================================
// 4. MAIN MAOU 3D DIORAMA STAGE v4 (MaouEdu Sovereign 3D Overlord Studio)
// ============================================================================
export class Maou3DStage {
  constructor(width = 540, height = 960) {
    this.width = width;
    this.height = height;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true
    });
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(1);
    if ("outputColorSpace" in this.renderer && THREE.SRGBColorSpace) {
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    }
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderQualityPreset = "cinematic";
    this.executionQualityProfile = "production";
    this.qualityFallbackEvents = [];
    this.activeLightingPlanId = "studio_lab";
    this.envMapCache = new Map();
    this.webgpuProbe = probeExperimentalWebGPU();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xfff7ed);

    // Phase 3 + Part 7: Scene-specific Procedural HDR PMREM Environment Map (cached per mood)
    this.envMap = this.createStudioEnvMap("studio_day");
    if (this.envMap) {
      this.envMapCache.set("studio_day", this.envMap);
      this.scene.environment = this.envMap;
      if ("environmentIntensity" in this.scene) {
        this.scene.environmentIntensity = 0.92;
      }
    }

    this.camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 80);
    this.camera.position.set(0.28, 1.38, 2.75);
    this.cameraTarget = new THREE.Vector3(0, 0.28, 0.0);
    this.camPosGoal = new THREE.Vector3(0.28, 1.38, 2.75);
    this.camLookGoal = new THREE.Vector3(0, 0.28, 0.0);
    this.lastCamSceneKey = "";

    const hemi = new THREE.HemisphereLight(0xffffff, 0x64748b, 1.18);
    this.scene.add(hemi);
    this.hemiLight = hemi;

    const sun = new THREE.DirectionalLight(0xfffbeb, 1.65);
    sun.position.set(3.4, 6.8, 4.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 18;
    sun.shadow.camera.left = -3.2;
    sun.shadow.camera.right = 3.2;
    sun.shadow.camera.top = 3.2;
    sun.shadow.camera.bottom = -3.2;
    sun.shadow.bias = -0.0003;
    if ("normalBias" in sun.shadow) sun.shadow.normalBias = 0.018;
    if ("radius" in sun.shadow) sun.shadow.radius = 2.8;
    this.scene.add(sun);
    this.sunLight = sun;

    const fill = new THREE.DirectionalLight(0xbae6fd, 0.52);
    fill.position.set(-4, 3.5, 2.5);
    this.scene.add(fill);
    this.fillLight = fill;

    // Overlord Back-Rim Accent Light (warm gold or crimson phase separation!)
    const rim = new THREE.DirectionalLight(0xf59e0b, 0.85);
    rim.position.set(-2.6, 4.2, -4.2);
    this.scene.add(rim);
    this.rimLight = rim;

    this.pbrSets = createStudioPbrLibrary();
    this.contactShadowTex = createContactShadowTexture();
    this.brickTex = createBrickTexture();
    this.tileTex = createTileTexture();
    this.woodTex = this.pbrSets.wood.map;
    this.soilTex = createSoilTexture();
    this.meshFenceTex = createWireMeshTexture();
    this.stingrayTex = createStingraySpotTexture();
    this.arowanaTex = createArowanaScaleTexture();
    this.solarTex = createSolarGridTexture();
    this.capTex = createCapacitorLabelTexture();
    this.blueprintTex = createBlueprintGridTexture();
    this.hazardTex = createWarningStripeTexture();

    // Phase 2B Unified SkinnedMesh Humanoid Rig (25-bone standardized skeleton, seamless torso/shoulders/elbows/knees!)
    // Legacy procedural segmented rig (createHumanWorkerRig) remains preserved as optional fallback.
    this.worker = createSkinnedHumanoidRig(THREE, {
      contactShadowTex: this.contactShadowTex,
      characterId: "ipul_worker"
    });
    this.worker.root.position.set(0.0, 0.041, -0.62);
    this.scene.add(this.worker.root);

    // Secondary Independent SkinnedMesh Humanoid Rig (Budi — activated dynamically for multi-character social activities!)
    this.partnerWorker = createSkinnedHumanoidRig(THREE, {
      contactShadowTex: this.contactShadowTex,
      characterId: "budi_partner",
      proportions: { totalHeight: 1.58, torsoHeight: 0.55, shoulderHalfWidth: 0.258, thighLength: 0.29, shinLength: 0.29 },
      appearanceOverride: {
        skinColor: "#eab68d",
        hairColor: "#451a03",
        eyeIrisColor: "#1e3a8a",
        hoodieColor: "#2563eb",
        hoodieTrimColor: "#f59e0b",
        pantsColor: "#334155",
        shoeColor: "#f1f5f9",
        shoeSoleColor: "#f59e0b"
      }
    });
    this.partnerWorker.root.visible = false;
    this.partnerWorker.root.position.set(0.52, 0.041, -0.34);
    this.scene.add(this.partnerWorker.root);
    this.characterRigs = [this.worker, this.partnerWorker];
    this.workerRigContract = validateSkinnedRigContract(this.worker);
    this.charPbrTextures = createCharacterPbrTextures(THREE, this.executionQualityProfile);
    upgradeRigToCinematicPBR(THREE, this.worker, this.charPbrTextures);
    upgradeRigToCinematicPBR(THREE, this.partnerWorker, this.charPbrTextures);
    this.lastWorldBuildMs = 0;
    this.lastStyleValidation = null;
    this.lastVisualAssetPlan = null;
    this.postPipeline = new CinematicPostPipeline(THREE, this.renderer, width, height, this.renderQualityPreset);
    this.envVfx = new DeterministicEnvironmentVFX(THREE, this.scene);
    this.externalAdapters = new Map();
    this.sceneObjectStates = new Map();

    this.dioramaGroup = new THREE.Group();
    this.scene.add(this.dioramaGroup);

    this.activeKey = "";
    this.dioramaParts = {};
    this.customNodes = [];
    this.customFlows = [];
    this.customParticles = [];
    this.customVectors = [];
    this.contactShadows = [];
    this.lastRenderTimeSec = null;
    this.camTransitionFromPos = null;
    this.camTransitionFromLook = null;
    this.camTransitionStartSec = 0;

    this.glbCache = new Map();
    this.glbPendingPromises = new Map();
    this.glbFailedUrls = new Map();
    this.dracoLoader = null;
    this.gltfLoader = null;
    try {
      this.dracoLoader = new DRACOLoader();
      this.dracoLoader.setDecoderPath(DRACO_DECODER_CDN_PATH);
      this.gltfLoader = new GLTFLoader();
      this.gltfLoader.setDRACOLoader(this.dracoLoader);
    } catch {}

    this.lastSkyMode = "day";
    this.baseLightState = {
      hemi: 1.18,
      sun: 1.65,
      fill: 0.58,
      rim: 0.85,
      env: 0.85
    };
    this.engineUpgrades = {
      motionIntensity: 1.0,
      cameraDynamicLevel: 1.0,
      ambientParticles: 0.45,
      lightingPreset: "studio",
      workerIdleEnergy: 1.0,
      outlineCrispness: 1.0,
      appliedRules: []
    };
    this.ambientParticleItems = [];
    this.ambientParticleGroup = this.createAmbientParticleSystem();
    if (this.ambientParticleGroup) {
      this.scene.add(this.ambientParticleGroup);
    }
  }

  get domElement() {
    return this.renderer.domElement;
  }

  /**
   * Modular Mixamo / VRM / Generic SkinnedMesh External Model Adapter Hook (Phase 2B.3).
   * Normalizes scale, coordinate system (+Z forward), floor alignment (y=0), and bind-pose basis.
   * Never required for normal operation — automatically keeps Unified Procedural SkinnedMesh fallback.
   */
  attachExternalHumanoidModel(modelRoot, options = {}) {
    const adapter = createExternalHumanoidAdapter(THREE, modelRoot, options);
    if (!adapter.ok) return adapter;
    const key = options.slot || adapter.characterId || "primary";
    this.externalAdapters.set(key, adapter);
    return adapter;
  }

  buildFallbackSegmentedRig(appearanceOverride = null) {
    return createHumanWorkerRig(this.contactShadowTex, appearanceOverride);
  }

  inferPbrMaterialType(o = {}) {
    const explicit = String(o.materialType || "").trim().toLowerCase();
    if (["wood", "metal", "ice", "stone", "plastic"].includes(explicit)) return explicit;
    if (/crystal|frost|es/.test(explicit)) return "ice";
    if (/concrete|rock|batu|beton/.test(explicit)) return "stone";
    if (/kayu/.test(explicit)) return "wood";
    if (/steel|copper|gold|iron|logam/.test(explicit)) return "metal";

    const kind = String(o.kind || "").toLowerCase();
    if (o.glass || kind === "beaker" || kind === "glass_tank") return "ice";
    if (o.metallic || ["pot_pan", "gear", "turbine_gen", "miner_rig", "thermal_plates", "aircraft_jet", "coil"].includes(kind)) {
      return "metal";
    }
    if (["volcano", "rebar_pit"].includes(kind)) return "stone";
    return "plastic";
  }

  createPbrMaterial(materialType = "plastic", colorHex = "#ffffff", opts = {}) {
    const key = ["wood", "metal", "ice", "stone", "plastic"].includes(materialType) ? materialType : "plastic";
    const set = this.pbrSets?.[key] || this.pbrSets?.plastic;
    const col = colorHex instanceof THREE.Color ? colorHex : new THREE.Color(colorHex || "#ffffff");

    if (opts.glass || key === "ice") {
      return new THREE.MeshPhysicalMaterial({
        color: col,
        map: opts.useAlbedoMap === false ? null : set?.map || null,
        bumpMap: set?.bumpMap || null,
        bumpScale: opts.bumpScale ?? set?.bumpScale ?? 0.035,
        roughnessMap: set?.roughnessMap || null,
        roughness: opts.roughness ?? set?.roughness ?? 0.14,
        metalness: opts.metalness ?? 0.06,
        transparent: opts.transparent ?? true,
        opacity: opts.opacity ?? 0.78,
        clearcoat: 0.65,
        clearcoatRoughness: 0.14
      });
    }

    return new THREE.MeshStandardMaterial({
      color: col,
      map: opts.useAlbedoMap === false ? null : set?.map || null,
      bumpMap: set?.bumpMap || null,
      bumpScale: opts.bumpScale ?? set?.bumpScale ?? 0.025,
      roughnessMap: set?.roughnessMap || null,
      roughness: opts.roughness ?? set?.roughness ?? 0.44,
      metalness: opts.metalness ?? set?.metalness ?? 0.12,
      emissive: opts.emissive || new THREE.Color(0x000000),
      emissiveIntensity: opts.emissiveIntensity ?? 1.0,
      side: opts.side ?? THREE.FrontSide
    });
  }

  attachContactShadow(parentGroup, x = 0, z = 0, radiusX = 0.55, radiusZ = 0.48, yFloor = 0.014, opacity = 0.46) {
    if (!parentGroup) return null;
    const shadow = createContactShadowMesh(this.contactShadowTex, radiusX, radiusZ, opacity);
    shadow.position.set(x, yFloor, z);
    parentGroup.add(shadow);
    this.contactShadows.push(shadow);
    return shadow;
  }

  /**
   * Applies persisted self-upgrading 3D parameters compiled from user feedback & 3D Vision Critic.
   */
  applyEngineUpgrades(patch = {}) {
    if (!patch || typeof patch !== "object") return this.getEngineUpgrades();
    const clampNum = (v, min, max, fb) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fb;
    };
    const next = {
      ...this.engineUpgrades,
      motionIntensity: Number(clampNum(patch.motionIntensity ?? this.engineUpgrades.motionIntensity, 0.8, 2.2, 1.0).toFixed(2)),
      cameraDynamicLevel: Number(clampNum(patch.cameraDynamicLevel ?? this.engineUpgrades.cameraDynamicLevel, 0.8, 2.2, 1.0).toFixed(2)),
      ambientParticles: Number(clampNum(patch.ambientParticles ?? this.engineUpgrades.ambientParticles, 0.0, 1.0, 0.45).toFixed(2)),
      workerIdleEnergy: Number(clampNum(patch.workerIdleEnergy ?? this.engineUpgrades.workerIdleEnergy, 0.8, 2.0, 1.0).toFixed(2)),
      outlineCrispness: Number(clampNum(patch.outlineCrispness ?? this.engineUpgrades.outlineCrispness, 0.8, 1.6, 1.0).toFixed(2)),
      lightingPreset: ["studio", "dramatic_rim", "bright_clean", "warm_overlord"].includes(patch.lightingPreset)
        ? patch.lightingPreset
        : this.engineUpgrades.lightingPreset,
      appliedRules: Array.isArray(patch.appliedRules)
        ? patch.appliedRules.slice(0, 12)
        : this.engineUpgrades.appliedRules
    };
    this.engineUpgrades = next;
    this.applyLightingPresetAdjustments(this.lastSkyMode || "day");
    return this.getEngineUpgrades();
  }

  getEngineUpgrades() {
    return { ...this.engineUpgrades, appliedRules: [...(this.engineUpgrades.appliedRules || [])] };
  }

  createAmbientParticleSystem() {
    if (typeof THREE.SphereGeometry !== "function") return null;
    const grp = new THREE.Group();
    grp.name = "__maouAmbientParticles";
    const geo = new THREE.SphereGeometry(0.022, 6, 6);
    const items = [];
    for (let i = 0; i < 32; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xfde047 : 0x38bdf8,
        transparent: true,
        opacity: 0.42
      });
      const m = new THREE.Mesh(geo, mat);
      const angle = (i / 32) * Math.PI * 2;
      const radius = 0.75 + (i % 5) * 0.34;
      const baseY = 0.22 + (i % 7) * 0.28;
      m.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
      grp.add(m);
      items.push({ mesh: m, mat, angle, radius, baseY, speed: 0.35 + (i % 4) * 0.14, seed: i * 0.67 });
    }
    this.ambientParticleItems = items;
    return grp;
  }

  updateAmbientParticles(tSec, phase = "HOOK") {
    if (!this.ambientParticleGroup || !this.ambientParticleItems.length) return;
    const density = Math.max(0, Math.min(1, Number(this.engineUpgrades.ambientParticles ?? 0.45)));
    const motionMul = Number(this.engineUpgrades.motionIntensity || 1.0);
    const activeCount = density <= 0.02 ? 0 : Math.round(density * this.ambientParticleItems.length);
    this.ambientParticleGroup.visible = activeCount > 0;
    if (!activeCount) return;

    const colA = phase === "TAPI" ? 0xfb7185 : phase === "CLIMAX" ? 0xfde047 : 0x38bdf8;
    const colB = phase === "TAPI" ? 0xf97316 : phase === "CLIMAX" ? 0x34d399 : 0xfbbf24;
    for (let i = 0; i < this.ambientParticleItems.length; i++) {
      const it = this.ambientParticleItems[i];
      const show = i < activeCount;
      it.mesh.visible = show;
      if (!show) continue;
      const orbitA = it.angle + tSec * it.speed * motionMul * 0.65;
      const lift = ((tSec * 0.24 * motionMul + it.seed) % 1.0) * 1.45;
      it.mesh.position.set(
        Math.cos(orbitA) * it.radius,
        0.15 + lift,
        Math.sin(orbitA) * it.radius * 0.8
      );
      const pulse = 0.7 + Math.sin(tSec * 3.2 * motionMul + it.seed) * 0.35;
      it.mesh.scale.setScalar(pulse * (0.75 + density * 0.5));
      it.mat.color.setHex(i % 2 === 0 ? colA : colB);
      it.mat.opacity = Math.min(0.85, (0.24 + density * 0.45) * (0.7 + Math.sin(tSec * 2.5 + it.seed) * 0.3));
    }
  }

  applyLightingPresetAdjustments(skyMode = "day") {
    const preset = this.engineUpgrades?.lightingPreset || "studio";
    if (!this.renderer) return;
    const base = this.baseLightState || { hemi: 1.18, sun: 1.65, fill: 0.58, rim: 0.85, env: 0.85 };
    if (this.hemiLight) this.hemiLight.intensity = base.hemi;
    if (this.sunLight) this.sunLight.intensity = base.sun;
    if (this.fillLight) this.fillLight.intensity = base.fill;
    if (this.rimLight) this.rimLight.intensity = base.rim;
    if ("environmentIntensity" in this.scene) {
      this.scene.environmentIntensity = base.env;
    }
    if (preset === "bright_clean") {
      this.renderer.toneMappingExposure = 1.28;
      if ("environmentIntensity" in this.scene) {
        this.scene.environmentIntensity = skyMode === "night" ? 0.68 : 1.05;
      }
      if (this.hemiLight) this.hemiLight.intensity = base.hemi * 1.24;
      if (this.fillLight) this.fillLight.intensity = base.fill * 1.32;
    } else if (preset === "dramatic_rim") {
      this.renderer.toneMappingExposure = 1.18;
      if (this.sunLight) this.sunLight.intensity = base.sun * 1.18;
      if (this.fillLight) this.fillLight.intensity = base.fill * 0.78;
      if (this.rimLight) this.rimLight.intensity = base.rim * 1.45;
    } else if (preset === "warm_overlord") {
      this.renderer.toneMappingExposure = 1.2;
      if (this.sunLight) {
        this.sunLight.color.setHex(0xfef3c7);
        this.sunLight.intensity = base.sun * 1.15;
      }
      if (this.rimLight) {
        this.rimLight.color.setHex(0xf59e0b);
        this.rimLight.intensity = base.rim * 1.32;
      }
    } else {
      this.renderer.toneMappingExposure = 1.16;
    }
  }

  /**
   * Resizes the WebGL drawing buffer and updates camera aspect for native 720p/1080p MP4 exports.
   */
  setRenderQualityPreset(presetId = "cinematic") {
    const chosen = RENDER_QUALITY_PRESETS[presetId] ? presetId : "cinematic";
    this.renderQualityPreset = chosen;
    this.postPipeline?.setQualityPreset?.(chosen);
    return RENDER_QUALITY_PRESETS[chosen];
  }

  /**
   * Part 11 Execution Quality Profile selector (`preview` | `standard` | `production`).
   * Production & Standard profiles NEVER silently fall back to Preview; any unavoidable downgrade is recorded.
   */
  setExecutionQualityProfile(profileId = "production") {
    const resolved = resolveQualityExecutionProfile(profileId);
    const changed = this.executionQualityProfile !== resolved.id;
    this.executionQualityProfile = resolved.id;
    this.setRenderQualityPreset(resolved.id);
    if (this.sunLight?.shadow) {
      this.sunLight.shadow.radius = resolved.shadowRadius;
    }
    if (changed) {
      this.activeKey = "";
    }
    return resolved;
  }

  getEnvironmentMapForMood(envMood = "studio_day") {
    const key = String(envMood || "studio_day");
    if (this.envMapCache?.has(key)) {
      return this.envMapCache.get(key);
    }
    const built = createCinematicStudioEnvMap(THREE, this.renderer, key);
    if (built && this.envMapCache) {
      this.envMapCache.set(key, built);
    }
    return built || this.envMap;
  }

  resize(width, height) {
    const w = Math.max(1, Math.round(Number(width) || 540));
    const h = Math.max(1, Math.round(Number(height) || 960));
    if (this.width === w && this.height === h) return;
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.postPipeline?.resize?.(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix?.();
  }

  createStudioEnvMap(envMood = "studio_day") {
    return createCinematicStudioEnvMap(THREE, this.renderer, envMood);
  }

  /**
   * Normalizes an imported GLB scene into a clean 1-unit unit cube with base anchored at Y = 0.
   */
  normalizeGlbTemplate(rawRoot) {
    const wrapper = new THREE.Group();
    if (!rawRoot) return wrapper;
    rawRoot.updateMatrixWorld?.(true);

    let cx = 0;
    let minY = 0;
    let cz = 0;
    let normScale = 1.0;

    if (typeof THREE.Box3 === "function") {
      try {
        const box = new THREE.Box3().setFromObject(rawRoot);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const maxDim = Math.max(size.x || 0, size.y || 0, size.z || 0);
        if (Number.isFinite(maxDim) && maxDim > 0.0001) {
          normScale = 1.0 / maxDim;
          cx = center.x;
          minY = box.min.y;
          cz = center.z;
        }
      } catch {}
    }

    rawRoot.scale.multiplyScalar(normScale);
    rawRoot.position.set(-cx * normScale, -minY * normScale, -cz * normScale);
    rawRoot.traverse((ch) => {
      if (ch.isMesh) {
        ch.castShadow = true;
        ch.receiveShadow = true;
        ch.userData = { ...(ch.userData || {}), sharedGlbAsset: true };
      }
    });
    wrapper.add(rawRoot);
    wrapper.updateMatrixWorld?.(true);
    return wrapper;
  }

  /**
   * Loads & caches an external .glb model (supports Draco compression) with a strict timeout and safe null fallback.
   */
  async loadGlbModel(url, { timeoutMs = GLB_FETCH_TIMEOUT_MS } = {}) {
    const cleanUrl = String(url || "").trim();
    if (!cleanUrl || !this.gltfLoader) return null;
    if (!/^(https?:\/\/|\/|blob:|data:)/i.test(cleanUrl)) return null;

    if (this.glbCache.has(cleanUrl)) {
      return this.glbCache.get(cleanUrl);
    }

    const failedAt = this.glbFailedUrls.get(cleanUrl);
    if (failedAt && Date.now() - failedAt < 30_000) {
      return null;
    }

    if (this.glbPendingPromises.has(cleanUrl)) {
      return await this.glbPendingPromises.get(cleanUrl);
    }

    const task = (async () => {
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      let timerId = null;
      const deadlinePromise = new Promise((_, reject) => {
        timerId = setTimeout(() => {
          try {
            controller?.abort();
          } catch {}
          reject(new Error(`GLB load timeout (${timeoutMs}ms): ${cleanUrl}`));
        }, timeoutMs);
      });

      try {
        const workPromise = (async () => {
          const resp = await fetch(cleanUrl, controller ? { signal: controller.signal } : undefined);
          if (!resp.ok) {
            throw new Error(`HTTP ${resp.status}`);
          }
          const arrayBuf = await resp.arrayBuffer();
          if (!arrayBuf || arrayBuf.byteLength < 12) {
            throw new Error("GLB payload kosong");
          }
          const resourceBase = cleanUrl.startsWith("data:")
            ? ""
            : cleanUrl.slice(0, cleanUrl.lastIndexOf("/") + 1);
          const gltf = await this.gltfLoader.parseAsync(arrayBuf, resourceBase);
          if (!gltf?.scene) {
            throw new Error("GLB tidak memiliki scene root");
          }
          const normalized = this.normalizeGlbTemplate(gltf.scene);
          this.glbCache.set(cleanUrl, normalized);
          return normalized;
        })();

        return await Promise.race([workPromise, deadlinePromise]);
      } catch (err) {
        console.warn(`loadGlbModel fallback (${cleanUrl}):`, err?.message || err);
        this.glbFailedUrls.set(cleanUrl, Date.now());
        return null;
      } finally {
        if (timerId !== null) clearTimeout(timerId);
        this.glbPendingPromises.delete(cleanUrl);
      }
    })();

    this.glbPendingPromises.set(cleanUrl, task);
    return await task;
  }

  /**
   * Preloads all external .glb model URLs referenced across scenes before deterministic MP4 export starts.
   */
  async ensureAssetsReady(scenes = [], opts = {}) {
    const urls = new Set();
    for (const sc of scenes || []) {
      const objs = sc?.visual?.stage3d?.objects || [];
      for (const o of objs) {
        if (o?.modelUrl) urls.add(String(o.modelUrl).trim());
      }
      const glbList = sc?.visual?.glbModels || [];
      for (const g of glbList) {
        if (typeof g === "string") urls.add(g.trim());
        else if (g?.modelUrl || g?.url) urls.add(String(g.modelUrl || g.url).trim());
      }
    }
    const cleanList = Array.from(urls).filter(Boolean);
    if (!cleanList.length) return { total: 0, loaded: 0, failed: 0 };

    const settled = await Promise.allSettled(
      cleanList.map((u) => this.loadGlbModel(u, opts))
    );
    let loaded = 0;
    let failed = 0;
    for (const r of settled) {
      if (r.status === "fulfilled" && r.value) loaded++;
      else failed++;
    }
    if (loaded > 0) {
      this.activeKey = "";
    }
    return { total: cleanList.length, loaded, failed };
  }

  clearDiorama() {
    this.dioramaGroup.traverse((child) => {
      if ((child.isMesh || child.isLineSegments) && !child.userData?.sharedGlbAsset) {
        if (child.geometry) child.geometry.dispose?.();
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose?.());
        else child.material?.dispose?.();
      }
    });
    while (this.dioramaGroup.children.length > 0) {
      this.dioramaGroup.remove(this.dioramaGroup.children[0]);
    }
    this.dioramaParts = {};
    this.customNodes = [];
    this.customFlows = [];
    this.customParticles = [];
    this.customVectors = [];
    this.contactShadows = [];
    this.creativeWorld = null;
  }

  // Unified MaouEdu Sovereign Diorama Environments (Surface aligned cleanly at Y = 0.0!)
  buildEnvironmentStage(envType, skyMode = "day") {
    this.applySkyLighting(skyMode);

    if (envType === "house_bunker") {
      // Multi-story cutaway House + Underground Subterranean Bunker!
      const soilCutaway = new THREE.Mesh(
        new THREE.BoxGeometry(8.6, 2.0, 5.2),
        new THREE.MeshStandardMaterial({ map: this.soilTex, roughness: 0.92 })
      );
      soilCutaway.position.set(0, -1.04, -0.6);
      soilCutaway.receiveShadow = true;
      this.dioramaGroup.add(soilCutaway);

      // Left & Right Green Front Lawns flanking concrete bunker opening
      const lawnMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.8 });
      [-2.85, 2.85].forEach((lx) => {
        const lawn = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.14, 5.4), lawnMat);
        lawn.position.set(lx, -0.04, -0.4);
        this.dioramaGroup.add(lawn);
      });

      // Subterranean Concrete Bunker Box Cutaway (y = -1.52..-0.12, front open)
      const bunkerMat = this.createPbrMaterial("stone", 0x94a3b8, { roughness: 0.78 });
      const bunkerBack = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.38, 0.16), bunkerMat);
      bunkerBack.position.set(0, -0.82, -1.25);
      this.dioramaGroup.add(bunkerBack);
      const bunkerFloor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 2.3), bunkerMat);
      bunkerFloor.position.set(0, -1.48, -0.18);
      bunkerFloor.receiveShadow = true;
      this.dioramaGroup.add(bunkerFloor);
      [-1.65, 1.65].forEach((bx) => {
        const bSide = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.38, 1.45), bunkerMat);
        bSide.position.set(bx, -0.82, -0.58);
        this.dioramaGroup.add(bSide);
      });

      // Vertical Yellow Steel Access Ladder into Bunker
      const ladderMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
      [-1.42, -1.16].forEach((lx) => {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.48, 6), ladderMat);
        rail.position.set(lx, -0.76, 0.35);
        this.dioramaGroup.add(rail);
      });
      for (let r = 0; r < 6; r++) {
        const rung = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.03), ladderMat);
        rung.position.set(-1.29, -1.3 + r * 0.22, 0.35);
        this.dioramaGroup.add(rung);
      }

      // Ground-Floor Cozy Bedroom Cutaway (y = 0.0..1.48)
      const houseBack = new THREE.Mesh(
        new THREE.BoxGeometry(3.6, 1.52, 0.16),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 })
      );
      houseBack.position.set(0, 0.76, -1.25);
      houseBack.receiveShadow = true;
      applyInkOutline(houseBack, 0x1e293b, 30);
      this.dioramaGroup.add(houseBack);

      const floorSlab = new THREE.Mesh(
        new THREE.BoxGeometry(3.6, 0.12, 2.4),
        new THREE.MeshStandardMaterial({ map: this.woodTex, roughness: 0.5 })
      );
      floorSlab.position.set(0, -0.02, -0.15);
      floorSlab.receiveShadow = true;
      this.dioramaGroup.add(floorSlab);

      [-1.74, 1.74].forEach((wx) => {
        const sideW = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 1.52, 1.48),
          new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.7 })
        );
        sideW.position.set(wx, 0.76, -0.58);
        applyInkOutline(sideW, 0x1e293b, 30);
        this.dioramaGroup.add(sideW);
      });

      // Red Pitched Roof (supports Solar Panels on right slope!)
      const roofMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 });
      const leftSlope = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.12, 2.65), roofMat);
      leftSlope.position.set(-0.95, 1.85, -0.15);
      leftSlope.rotation.z = 0.44;
      applyInkOutline(leftSlope, 0x0f172a, 28);
      this.dioramaGroup.add(leftSlope);
      const rightSlope = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.12, 2.65), roofMat);
      rightSlope.position.set(0.95, 1.85, -0.15);
      rightSlope.rotation.z = -0.44;
      applyInkOutline(rightSlope, 0x0f172a, 28);
      this.dioramaGroup.add(rightSlope);

      // Bed Prop on left side of upstairs bedroom
      const bedFrame = new THREE.Mesh(
        createRoundedBoxGeometry(0.85, 0.24, 0.75, 0.03),
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 })
      );
      bedFrame.position.set(-1.12, 0.16, -0.55);
      applyInkOutline(bedFrame);
      this.dioramaGroup.add(bedFrame);
      const mattress = new THREE.Mesh(
        createRoundedBoxGeometry(0.78, 0.14, 0.68, 0.03),
        new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.6 })
      );
      mattress.position.set(-1.12, 0.31, -0.55);
      this.dioramaGroup.add(mattress);

      // Ceiling Light Bulbs (toggled ON/OFF by power scenes!)
      const roomBulbMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 0.8 });
      const upperBulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), roomBulbMat);
      upperBulb.position.set(0, 1.38, -0.3);
      this.dioramaGroup.add(upperBulb);
      const lowerBulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), roomBulbMat);
      lowerBulb.position.set(0, -0.22, -0.3);
      this.dioramaGroup.add(lowerBulb);
      this.dioramaParts.roomBulbMat = roomBulbMat;

      // Sovereign Collector Bedrock Trim + Hazard Cutaway Lip
      addSovereignPlinth(this.dioramaGroup, 8.75, 5.25, -2.02, 0xf59e0b, this.hazardTex);
    } else if (envType === "runway_tarmac") {
      // Airport Tarmac Runway + Hills + Hangar (@dekodaid SR-71!)
      const runway = new THREE.Mesh(
        new THREE.BoxGeometry(9.5, 0.3, 4.6),
        this.createPbrMaterial("stone", 0x334155, { roughness: 0.84 })
      );
      runway.position.set(0, -0.15, 0.2);
      runway.receiveShadow = true;
      this.dioramaGroup.add(runway);

      const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
      for (let sx = -3.6; sx <= 3.6; sx += 1.2) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.02, 0.12), stripeMat);
        dash.position.set(sx, 0.01, 0.2);
        this.dioramaGroup.add(dash);
      }

      const grassStrip = new THREE.Mesh(
        new THREE.BoxGeometry(10.5, 0.25, 3.6),
        new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.85 })
      );
      grassStrip.position.set(0, -0.14, -3.5);
      this.dioramaGroup.add(grassStrip);

      // Hangar Building + Control Tower
      const hangar = new THREE.Mesh(
        createRoundedBoxGeometry(1.9, 1.05, 1.3, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.7 })
      );
      hangar.position.set(-2.1, 0.52, -3.4);
      applyInkOutline(hangar);
      this.dioramaGroup.add(hangar);

      const towerStem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.24, 1.85, 10),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 })
      );
      towerStem.position.set(2.25, 0.92, -3.6);
      applyInkOutline(towerStem);
      this.dioramaGroup.add(towerStem);
      const towerCab = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.32, 0.38, 12),
        new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.3 })
      );
      towerCab.position.set(2.25, 1.95, -3.6);
      applyInkOutline(towerCab);
      this.dioramaGroup.add(towerCab);

      addSovereignPlinth(this.dioramaGroup, 9.6, 4.7, -0.26, 0x38bdf8, this.hazardTex);
    } else if (envType === "kitchen_tile") {
      if (skyMode === "day") {
        this.scene.background = new THREE.Color(0xfff7ed);
        this.scene.fog = new THREE.FogExp2(0xfff7ed, 0.02);
      }

      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(8.5, 4.8, 0.25),
        new THREE.MeshStandardMaterial({ map: this.tileTex, roughness: 0.55 })
      );
      wall.position.set(0, 1.9, -2.25);
      wall.receiveShadow = true;
      this.dioramaGroup.add(wall);

      const windowGlass = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 1.5, 0.08),
        new THREE.MeshBasicMaterial({ color: 0xbae6fd })
      );
      windowGlass.position.set(-1.6, 1.75, -2.1);
      this.dioramaGroup.add(windowGlass);

      const counter = new THREE.Mesh(
        new THREE.BoxGeometry(7.6, 0.7, 4.2),
        this.createPbrMaterial("wood", 0xffffff, { roughness: 0.52 })
      );
      counter.position.set(0, -0.35, 0.15);
      counter.receiveShadow = true;
      this.dioramaGroup.add(counter);

      // MaouEdu Overlord Blueprint Cutting-Mat Inlay on foreground prep surface
      const prepMat = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 0.018, 2.35),
        new THREE.MeshStandardMaterial({
          map: this.blueprintTex,
          emissiveMap: this.blueprintTex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.42,
          roughness: 0.38,
          metalness: 0.12
        })
      );
      prepMat.position.set(0, 0.032, 0.05);
      prepMat.receiveShadow = true;
      this.dioramaGroup.add(prepMat);
      addSovereignPlinth(this.dioramaGroup, 4.1, 2.55, 0.0, 0xf59e0b, null);
    } else if (envType === "backyard_cutaway") {
      if (skyMode === "day") {
        this.scene.background = new THREE.Color(0xbae6fd);
        this.scene.fog = new THREE.FogExp2(0xbae6fd, 0.018);
      }

      const soilBlock = new THREE.Mesh(
        new THREE.BoxGeometry(8.2, 1.25, 6.2),
        new THREE.MeshStandardMaterial({ map: this.soilTex, roughness: 0.9 })
      );
      soilBlock.position.set(0, -0.66, 0.2);
      soilBlock.receiveShadow = true;
      this.dioramaGroup.add(soilBlock);

      // @anatomibenda Lower Clay/Bedrock Cutaway Strata + Hazard Construction Trim
      const strataClay = new THREE.Mesh(
        new THREE.BoxGeometry(8.26, 0.36, 6.26),
        new THREE.MeshStandardMaterial({ color: 0x572e18, roughness: 0.95 })
      );
      strataClay.position.set(0, -1.08, 0.2);
      this.dioramaGroup.add(strataClay);

      const grassLawn = new THREE.Mesh(
        new THREE.BoxGeometry(8.3, 0.08, 6.3),
        new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.78 })
      );
      grassLawn.position.set(0, -0.02, 0.2);
      grassLawn.receiveShadow = true;
      this.dioramaGroup.add(grassLawn);

      const houseWall = new THREE.Mesh(
        new THREE.BoxGeometry(14.8, 4.4, 0.35),
        new THREE.MeshStandardMaterial({ map: this.brickTex, roughness: 0.8 })
      );
      houseWall.position.set(0, 1.95, -2.6);
      this.dioramaGroup.add(houseWall);

      addSovereignPlinth(this.dioramaGroup, 8.45, 6.45, -1.24, 0xf59e0b, this.hazardTex);
    } else if (envType === "farm_trench") {
      if (skyMode === "day") {
        this.scene.background = new THREE.Color(0x7dd3fc);
        this.scene.fog = new THREE.FogExp2(0xbae6fd, 0.02);
      }

      const soilBase = new THREE.Mesh(
        new THREE.BoxGeometry(9.0, 0.8, 8.5),
        new THREE.MeshStandardMaterial({ map: this.soilTex, roughness: 0.9 })
      );
      soilBase.position.set(0, -0.75, -1.0);
      soilBase.receiveShadow = true;
      this.dioramaGroup.add(soilBase);

      const bankMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.8 });
      [-1.55, 1.55].forEach((bx) => {
        const bank = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.38, 7.6), bankMat);
        bank.position.set(bx, -0.15, -0.6);
        bank.receiveShadow = true;
        this.dioramaGroup.add(bank);
      });

      const hutBody = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.7, 0.9),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.8 })
      );
      hutBody.position.set(-1.65, 0.35, -4.1);
      applyInkOutline(hutBody);
      this.dioramaGroup.add(hutBody);
      const hutRoof = new THREE.Mesh(
        new THREE.ConeGeometry(0.95, 0.55, 4),
        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 })
      );
      hutRoof.position.set(-1.65, 0.96, -4.1);
      hutRoof.rotation.y = Math.PI / 4;
      applyInkOutline(hutRoof);
      this.dioramaGroup.add(hutRoof);

      this.dioramaGroup.add(createCoconutPalm(-0.1, -4.6, 1.25));
      this.dioramaGroup.add(createCoconutPalm(1.75, -4.2, 1.05));

      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 1.9, 6),
        new THREE.MeshStandardMaterial({ color: 0x475569 })
      );
      pole.position.set(-1.05, 0.95, -4.4);
      this.dioramaGroup.add(pole);
      const flagRed = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.02), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      flagRed.position.set(-0.83, 1.76, -4.4);
      this.dioramaGroup.add(flagRed);
      const flagWhite = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.02), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      flagWhite.position.set(-0.83, 1.62, -4.4);
      this.dioramaGroup.add(flagWhite);
    } else if (envType === "outdoor_sky") {
      if (skyMode === "day") {
        this.scene.background = new THREE.Color(0x93c5fd);
        this.scene.fog = new THREE.FogExp2(0xbae6fd, 0.02);
      }
      const lawn = new THREE.Mesh(
        new THREE.BoxGeometry(16.5, 0.7, 10.5),
        new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.8 })
      );
      lawn.position.set(0, -0.35, 0);
      lawn.receiveShadow = true;
      this.dioramaGroup.add(lawn);
      addSovereignPlinth(this.dioramaGroup, 5.2, 3.2, 0.0, 0xf59e0b, this.hazardTex);
    } else {
      // Flagship Default Stage: MaouEdu Overlord Obsidian-Gold Cutting Mat x Warm Workbench (@xirooo4k x @untabiru5!)
      if (skyMode === "day") {
        this.scene.background = new THREE.Color(0x131926);
        this.scene.fog = new THREE.FogExp2(0x131926, 0.025);
      }

      // Expanded Wide-Aspect Studio Cyclorama BackWall (eliminates edge clipping on 16:9, 1:1 & wide orbit pans
      // while preserving 100% of classic MaouEdu Obsidian-Gold Workbench proportions and Y=0.0 alignment!)
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 });
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(20.0, 8.2, 0.25), wallMat);
      backWall.position.set(0, 2.65, -2.38);
      backWall.receiveShadow = true;
      this.dioramaGroup.add(backWall);
      this.dioramaParts.backWall = backWall;

      // Subtle angled cyclorama side wings far outside 9:16 frame so 16:9 & tracking pans stay seamlessly enclosed
      [-1, 1].forEach((side) => {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(6.8, 8.2, 0.25), wallMat);
        wing.position.set(side * 11.4, 2.65, -0.85);
        wing.rotation.y = -side * 0.42;
        wing.receiveShadow = true;
        this.dioramaGroup.add(wing);
      });

      // Architectural Pegboard + Illuminated Accent Rails on back wall (@xirooo4k x MaouEdu!)
      const pegPanel = new THREE.Mesh(
        createRoundedBoxGeometry(4.8, 2.45, 0.08, 0.03),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.3, roughness: 0.55 })
      );
      pegPanel.position.set(0, 1.35, -2.18);
      applyInkOutline(pegPanel, 0xf59e0b, 35);
      this.dioramaGroup.add(pegPanel);

      const ledBarTop = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 0.05, 0.06),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b })
      );
      ledBarTop.position.set(0, 2.42, -2.12);
      this.dioramaGroup.add(ledBarTop);

      const cyanShelf = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.06, 0.24),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x0284c7, emissiveIntensity: 0.35 })
      );
      cyanShelf.position.set(-0.7, 1.82, -2.02);
      this.dioramaGroup.add(cyanShelf);

      const desk = new THREE.Mesh(
        new THREE.BoxGeometry(12.6, 0.72, 4.6),
        this.createPbrMaterial("wood", 0xffffff, { roughness: 0.52 })
      );
      desk.position.set(0, -0.37, 0.15);
      desk.receiveShadow = true;
      this.dioramaGroup.add(desk);

      // Centered Dark-Obsidian Cutting-Mat Blueprint Grid Pad (calibrated albedo/emissive so real soft shadows POP!)
      const cutMat = new THREE.Mesh(
        new THREE.BoxGeometry(4.36, 0.018, 2.56),
        new THREE.MeshStandardMaterial({
          map: this.blueprintTex,
          emissiveMap: this.blueprintTex,
          emissive: new THREE.Color(0x94a3b8),
          emissiveIntensity: 0.16,
          roughness: 0.50,
          metalness: 0.08,
          envMapIntensity: 0.72
        })
      );
      cutMat.position.set(0, 0.032, 0.05);
      cutMat.receiveShadow = true;
      this.dioramaGroup.add(cutMat);

      addSovereignPlinth(this.dioramaGroup, 4.65, 2.85, 0.0, 0xf59e0b, this.hazardTex);
    }
  }

  applySkyLighting(skyMode = "day") {
    this.lastSkyMode = skyMode || "day";
    if (this.envMap && this.scene.environment !== this.envMap) {
      this.scene.environment = this.envMap;
    }
    if ("environmentIntensity" in this.scene) {
      this.scene.environmentIntensity =
        skyMode === "night" ? 0.45 : skyMode === "heat_alert" ? 0.65 : 0.85;
    }
    if (skyMode === "night") {
      this.scene.background = new THREE.Color(0x0b0f1a);
      this.scene.fog = new THREE.FogExp2(0x0b0f1a, 0.022);
      if (this.hemiLight) this.hemiLight.intensity = 0.72;
      if (this.sunLight) {
        this.sunLight.color.setHex(0x93c5fd);
        this.sunLight.intensity = 0.92;
      }
      if (this.fillLight) this.fillLight.intensity = 0.52;
      if (this.rimLight) {
        this.rimLight.color.setHex(0x38bdf8);
        this.rimLight.intensity = 1.15;
      }
      const starMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      for (let i = 0; i < 16; i++) {
        const star = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), starMat);
        star.position.set(-3.2 + ((i * 1.1) % 6.4), 2.4 + ((i * 0.7) % 1.8), -3.8);
        this.dioramaGroup.add(star);
      }
    } else if (skyMode === "heat_alert") {
      this.scene.background = new THREE.Color(0x450a0a);
      this.scene.fog = new THREE.FogExp2(0x7c2d12, 0.026);
      if (this.hemiLight) this.hemiLight.intensity = 1.1;
      if (this.sunLight) {
        this.sunLight.color.setHex(0xfb923c);
        this.sunLight.intensity = 1.85;
      }
      if (this.fillLight) this.fillLight.intensity = 0.52;
      if (this.rimLight) {
        this.rimLight.color.setHex(0xf43f5e);
        this.rimLight.intensity = 1.45;
      }
    } else {
      this.scene.background = new THREE.Color(0xbae6fd);
      this.scene.fog = new THREE.FogExp2(0xbae6fd, 0.018);
      if (this.hemiLight) this.hemiLight.intensity = 1.18;
      if (this.sunLight) {
        this.sunLight.color.setHex(0xfffbeb);
        this.sunLight.intensity = 1.65;
      }
      if (this.fillLight) this.fillLight.intensity = 0.58;
      if (this.rimLight) {
        this.rimLight.color.setHex(0xf59e0b);
        this.rimLight.intensity = 0.85;
      }
    }
    this.baseLightState = {
      hemi: this.hemiLight ? this.hemiLight.intensity : 1.18,
      sun: this.sunLight ? this.sunLight.intensity : 1.65,
      fill: this.fillLight ? this.fillLight.intensity : 0.58,
      rim: this.rimLight ? this.rimLight.intensity : 0.85,
      env: "environmentIntensity" in this.scene ? this.scene.environmentIntensity : 0.85
    };
    this.applyLightingPresetAdjustments(skyMode);
  }

  // ============================================================================
  // 5. CURATED @UNTABIRU5 / @DHOTSCLIPER WORLDS + GEMINI COMPOSITE 3D COMPILER
  // ============================================================================
  buildDiorama(worldKey, scene, cleanTopic) {
    if (this.activeKey === worldKey) return;
    this.activeKey = worldKey;
    this.clearDiorama();

    const visual = scene?.visual || {};
    const phase = scene?.phase || "HOOK";
    const hero = visual.heroObject || "custom_stage";
    const s3d = visual.stage3d || {};

    // 0. CREATIVE WORLD INTELLIGENCE & PROCEDURAL 3D WORLD BUILDER (Production Path incl. upgraded rice_fish!)
    if (hero === "creative_world" || hero === "rice_fish" || s3d.creativeSpec || scene?.creativeSpec) {
      const buildStartMs = typeof performance !== "undefined" ? performance.now() : Date.now();
      const qualityId = String(s3d.qualityProfile || scene?.qualityProfile || this.executionQualityProfile || "production").toLowerCase();
      const qualityCfg = resolveQualityExecutionProfile(qualityId);
      const spec =
        scene?.creativeSpec ||
        s3d.creativeSpec ||
        planCreativeSceneSpecification(
          hero === "rice_fish"
            ? (cleanTopic || "Sawah padi irigasi minapadi") + " sawah padi"
            : cleanTopic || scene?.narration || "",
          {
            artDirection: s3d.artDirection || null,
            forceConstructionSequence: Boolean(s3d.progressiveConstruction),
            qualityProfile: qualityCfg.id
          }
        );

      const envCategory = spec?.concept?.environmentCategory || "koi_pond";
      const lightingPlan =
        spec?.lighting?.plan || spec?.lightingPlan || resolveSceneLightingPlan(spec?.lighting?.mood || envCategory, envCategory);
      this.activeLightingPlanId = lightingPlan.id;

      // Apply calibrated 5-point scene-specific lighting plan (key sun + hemi bounce + cool fill + rim + practical accent!)
      this.applySkyLighting("day");
      this.scene.background = new THREE.Color(lightingPlan.skyMid || lightingPlan.fogColor || 0x9bd3f7);
      this.scene.fog = new THREE.FogExp2(lightingPlan.fogColor || 0xdceefa, lightingPlan.fogDensity || 0.011);

      const moodEnvMap = this.getEnvironmentMapForMood(lightingPlan.envMood || "day_garden");
      if (moodEnvMap) {
        this.scene.environment = moodEnvMap;
        if ("environmentIntensity" in this.scene) {
          this.scene.environmentIntensity = lightingPlan.envIntensity ?? 0.92;
        }
      }
      if (this.sunLight) {
        this.sunLight.color.setHex(lightingPlan.sunColor ?? 0xfff8e6);
        this.sunLight.intensity = lightingPlan.sunIntensity ?? 1.82;
        if (Array.isArray(lightingPlan.sunPos) && lightingPlan.sunPos.length === 3) {
          this.sunLight.position.set(lightingPlan.sunPos[0], lightingPlan.sunPos[1], lightingPlan.sunPos[2]);
        }
        if (this.sunLight.shadow) {
          this.sunLight.shadow.radius = qualityCfg.shadowRadius;
        }
      }
      if (this.hemiLight) {
        this.hemiLight.color?.setHex?.(lightingPlan.hemiSky ?? 0xd8effc);
        this.hemiLight.groundColor?.setHex?.(lightingPlan.hemiGround ?? 0x5d5747);
        this.hemiLight.intensity = lightingPlan.hemiIntensity ?? 1.06;
      }
      if (this.fillLight) {
        this.fillLight.color?.setHex?.(lightingPlan.fillColor ?? 0xcce8ff);
        this.fillLight.intensity = lightingPlan.fillIntensity ?? 0.66;
        if (Array.isArray(lightingPlan.fillPos) && lightingPlan.fillPos.length === 3) {
          this.fillLight.position.set(lightingPlan.fillPos[0], lightingPlan.fillPos[1], lightingPlan.fillPos[2]);
        }
      }
      if (this.rimLight) {
        this.rimLight.color.setHex(lightingPlan.rimColor ?? 0xfbbf24);
        this.rimLight.intensity = lightingPlan.rimIntensity ?? 0.78;
        if (Array.isArray(lightingPlan.rimPos) && lightingPlan.rimPos.length === 3) {
          this.rimLight.position.set(lightingPlan.rimPos[0], lightingPlan.rimPos[1], lightingPlan.rimPos[2]);
        }
      }
      if (this.renderer && Number.isFinite(lightingPlan.exposure)) {
        this.renderer.toneMappingExposure = lightingPlan.exposure;
      }
      this.baseLightState = {
        hemi: this.hemiLight ? this.hemiLight.intensity : 1.08,
        sun: this.sunLight ? this.sunLight.intensity : 1.82,
        fill: this.fillLight ? this.fillLight.intensity : 0.66,
        rim: this.rimLight ? this.rimLight.intensity : 0.78,
        env: "environmentIntensity" in this.scene ? this.scene.environmentIntensity : 0.92
      };

      // Stylized Atmospheric Sky Dome (replaces flat single-color background with warm-horizon animated-film sky!)
      if (qualityCfg.enableSkyDome) {
        const skyDome = buildAtmosphericSkyDome(THREE, lightingPlan);
        if (skyDome) {
          this.dioramaGroup.add(skyDome);
          this.dioramaParts.skyDome = skyDome;
        }
      }

      // Localized Practical Accent Light (e.g., garden lantern, treehouse warm lantern, observatory core glow!)
      if (lightingPlan.practicalAccent && typeof THREE.PointLight === "function") {
        const pa = lightingPlan.practicalAccent;
        const pLight = new THREE.PointLight(pa.color ?? 0xfbbf24, pa.intensity ?? 0.85, pa.distance ?? 4.5, 1.5);
        if (Array.isArray(pa.pos) && pa.pos.length === 3) {
          pLight.position.set(pa.pos[0], pa.pos[1], pa.pos[2]);
        }
        this.dioramaGroup.add(pLight);
        this.dioramaParts.practicalLight = pLight;
      }

      this.worker.capingHat.visible = envCategory === "rice_field";
      this.worker.chefHat.visible = false;
      this.lastVisualAssetPlan =
        spec?.visualAssetPlan ||
        planVisualAssetIntelligence(spec, {
          qualityProfile: qualityCfg.id,
          artDirectionId: spec?.artDirection?.id || "premium_stylized_3d"
        });
      this.creativeWorld = buildCreativeWorldFromSpec(THREE, spec, {
        qualityProfile: qualityCfg.id,
        artDirectionId: spec?.artDirection?.id || "premium_stylized_3d"
      });
      this.dioramaGroup.add(this.creativeWorld.root);
      this.dioramaParts.focusTarget = this.creativeWorld.root;
      if (this.creativeWorld.riceField) {
        this.dioramaParts.stalks = (this.creativeWorld.riceField.riceClumps || []).map((cl) => ({
          mesh: cl.group,
          seed: cl.seed || 1
        }));
        this.dioramaParts.fishes = (this.creativeWorld.livingEntities || []).map((e) => ({
          group: e.rig.root,
          tail: e.rig.tailFinGroup,
          seed: e.seed || 1
        }));
      }
      this.lastStyleValidation = validateSceneStyleConsistency(this.creativeWorld.root, {
        profileId: spec?.artDirection?.id || "premium_stylized_3d"
      });
      this.lastWorldBuildMs = Number(((typeof performance !== "undefined" ? performance.now() : Date.now()) - buildStartMs).toFixed(2));
      return;
    }

    const envType =
      s3d.environment ||
      (hero === "ice_cream"
        ? "kitchen_tile"
        : hero === "betta_fish"
          ? "wood_desk"
          : hero === "arowana_fish"
            ? visual.setting === "aquarium"
              ? "wood_desk"
              : "backyard_cutaway"
            : hero === "stingray_pond"
              ? "backyard_cutaway"
              : hero === "bitcoin_bunker"
                ? "house_bunker"
                : hero === "supersonic_jet"
                  ? "runway_tarmac"
                  : hero === "rice_fish"
                    ? "farm_trench"
                    : hero === "rocket"
                      ? "outdoor_sky"
                      : "wood_desk");

    const skyMode = s3d.skyMode || "day";
    this.buildEnvironmentStage(envType, skyMode);

    this.worker.capingHat.visible = envType === "farm_trench";
    this.worker.chefHat.visible = envType === "kitchen_tile";

    const extraGlbs = this.extractGlbObjectSpecs(visual);
    const isMajorPreset =
      hero === "ice_cream" ||
      hero === "betta_fish" ||
      hero === "arowana_fish" ||
      hero === "fan_blades" ||
      hero === "rice_fish" ||
      hero === "stingray_pond" ||
      hero === "bitcoin_bunker" ||
      hero === "supersonic_jet";

    // A. CUSTOM GEMINI 3D SCENE COMPILER (FOR ANY TOPIC!)
    if (
      hero === "custom_stage" ||
      (Array.isArray(s3d.objects) && s3d.objects.length >= 2 && !isMajorPreset)
    ) {
      this.buildGeminiCustomObjects([...(s3d.objects || []), ...extraGlbs], worldKey);
      return;
    }

    const usesCuratedBranch =
      isMajorPreset || hero === "ornamental_fish" || hero === "catfish";
    if (usesCuratedBranch && extraGlbs.length) {
      this.buildGeminiCustomObjects(extraGlbs, worldKey);
    }

    // B. CURATED ES KRIM KITCHEN DIORAMA (Sculpted LatheGeometry + 512px PBR + Contact Shadow)
    if (hero === "ice_cream") {
      const station = new THREE.Group();
      this.dioramaGroup.add(station);
      this.attachContactShadow(station, 0, 0, 1.05, 1.0, 0.042, 0.46);

      const bucketGeo = createLatheGeo([
        [0.01, -0.31], [0.76, -0.31], [0.80, -0.25], [0.92, 0.25],
        [0.98, 0.29], [0.98, 0.33], [0.90, 0.33], [0.88, 0.27]
      ], 32);
      const bucket = new THREE.Mesh(
        bucketGeo,
        this.createPbrMaterial("plastic", 0x0ea5e9, { roughness: 0.32, side: THREE.DoubleSide })
      );
      bucket.position.y = 0.31;
      bucket.castShadow = true;
      station.add(bucket);
      this.dioramaParts.iceBucket = bucket;

      const iceGroup = new THREE.Group();
      const iceMat = this.createPbrMaterial("ice", 0xe0f2fe, { opacity: 0.88, roughness: 0.12 });
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2;
        const cube = new THREE.Mesh(createBevelBoxGeo(0.16, 0.16, 0.16, 0.025), iceMat);
        cube.position.set(Math.cos(ang) * 0.74, 0.6, Math.sin(ang) * 0.74);
        cube.rotation.set(i * 0.4, i * 0.7, 0.3);
        iceGroup.add(cube);
      }
      station.add(iceGroup);
      this.dioramaParts.iceGroup = iceGroup;

      const bowlGeo = createLatheGeo([
        [0.01, -0.28], [0.42, -0.28], [0.54, -0.14], [0.64, 0.14],
        [0.69, 0.28], [0.64, 0.29], [0.59, 0.18]
      ], 32);
      const bowl = new THREE.Mesh(
        bowlGeo,
        this.createPbrMaterial("metal", 0xe2e8f0, { metalness: 0.82, roughness: 0.22, side: THREE.DoubleSide })
      );
      bowl.position.y = 0.38;
      bowl.castShadow = true;
      station.add(bowl);

      const mixMat = this.createPbrMaterial("plastic", visual.accentColor || "#f9a8d4", { roughness: 0.24 });
      const mixSurface = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.1, 24), mixMat);
      mixSurface.position.y = 0.64;
      station.add(mixSurface);
      this.dioramaParts.mixMat = mixMat;

      const hardIceGroup = new THREE.Group();
      const spikeMat = this.createPbrMaterial("ice", 0x7dd3fc, { roughness: 0.12, opacity: 0.92 });
      for (let s = 0; s < 9; s++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.46, 5), spikeMat);
        const ang = (s / 9) * Math.PI * 2;
        spike.position.set(Math.cos(ang) * 0.28, 0.82, Math.sin(ang) * 0.28);
        spike.rotation.set((s % 2 - 0.5) * 0.35, s, (s % 3 - 1) * 0.3);
        hardIceGroup.add(spike);
      }
      station.add(hardIceGroup);
      this.dioramaParts.hardIceGroup = hardIceGroup;

      const whiskGroup = new THREE.Group();
      whiskGroup.position.set(0, 0.9, 0);
      const whiskShaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.68, 10),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 })
      );
      whiskShaft.position.y = 0.22;
      whiskGroup.add(whiskShaft);
      for (let w = 0; w < 4; w++) {
        const loop = new THREE.Mesh(
          new THREE.TorusGeometry(0.16, 0.015, 6, 16),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 })
        );
        loop.rotation.y = (w * Math.PI) / 4;
        loop.position.y = -0.12;
        whiskGroup.add(loop);
      }
      station.add(whiskGroup);
      this.dioramaParts.whiskGroup = whiskGroup;

      const conesGroup = new THREE.Group();
      const scoopColors = [0xf472b6, 0xfef3c7, 0x34d399];
      [-0.68, 0, 0.68].forEach((cx, idx) => {
        const coneWrap = new THREE.Group();
        coneWrap.position.set(cx, 0.52, 0.25);
        const waffle = new THREE.Mesh(
          new THREE.ConeGeometry(0.21, 0.6, 14),
          new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72 })
        );
        waffle.rotation.x = Math.PI;
        waffle.position.y = -0.14;
        waffle.castShadow = true;
        coneWrap.add(waffle);

        const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 14), new THREE.MeshStandardMaterial({ color: scoopColors[idx], roughness: 0.28 }));
        s1.position.y = 0.24;
        s1.castShadow = true;
        coneWrap.add(s1);

        const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), new THREE.MeshStandardMaterial({ color: scoopColors[(idx + 1) % 3], roughness: 0.28 }));
        s2.position.y = 0.52;
        coneWrap.add(s2);

        const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 10), new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.15 }));
        cherry.position.y = 0.73;
        coneWrap.add(cherry);
        conesGroup.add(coneWrap);
      });
      station.add(conesGroup);
      this.dioramaParts.conesGroup = conesGroup;

      const coldArrows = createVectorArrowsMesh([-0.55, 0.55, 0.25], [-0.88, 0.85, 0.25], 2, "#38bdf8", 0.11, 1.8);
      station.add(coldArrows);
      this.dioramaParts.iceColdArrows = coldArrows;
      this.dioramaParts.curatedVectors = [coldArrows];
      applyInkOutline(station);
      return;
    }

    // C. CURATED KIPAS ANGIN & SLOTTED COPPER STATOR DIORAMA (Exact ref_2.jpg x @kapten.arsitek!)
    if (hero === "fan_blades") {
      const motorGroup = new THREE.Group();
      motorGroup.position.set(0, 0.72, 0.1);
      this.dioramaGroup.add(motorGroup);
      this.dioramaParts.motorGroup = motorGroup;
      this.attachContactShadow(this.dioramaGroup, 0, 0.1, 0.78, 0.56, 0.044, 0.48);

      // Wooden Cradle Mount resting flush on oak workbench
      const stand = new THREE.Mesh(
        createRoundedBoxGeometry(0.96, 0.24, 0.58, 0.04),
        this.createPbrMaterial("wood", 0x9a5b2c, { roughness: 0.65 })
      );
      stand.position.set(0, -0.6, 0);
      stand.castShadow = true;
      motorGroup.add(stand);

      // Multi-lamination Gray Steel Outer Stator Barrel (ref_2.jpg!)
      const steelMat = this.createPbrMaterial("metal", 0x768599, { metalness: 0.72, roughness: 0.32, side: THREE.DoubleSide });
      const darkSteelMat = this.createPbrMaterial("metal", 0x475569, { metalness: 0.76, roughness: 0.30 });
      for (let slice = -2; slice <= 2; slice++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.11, 10, 32), slice % 2 === 0 ? steelMat : darkSteelMat);
        ring.position.z = slice * 0.085;
        ring.castShadow = true;
        motorGroup.add(ring);
      }

      // 16 Radial Inner Steel Stator Teeth + Continuous Enameled Orange Copper Windings!
      const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.72, roughness: 0.22 });
      for (let t = 0; t < 16; t++) {
        const ang = (t / 16) * Math.PI * 2;
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.22, 0.44), darkSteelMat);
        tooth.position.set(Math.cos(ang) * 0.44, Math.sin(ang) * 0.44, 0);
        tooth.rotation.z = ang + Math.PI / 2;
        motorGroup.add(tooth);
      }
      // Front & Back Copper Coil Torus Loops weaving smoothly around teeth!
      [-0.22, 0.22].forEach((cz) => {
        const copperRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 12, 32), copperMat);
        copperRing.position.z = cz;
        copperRing.castShadow = true;
        motorGroup.add(copperRing);
      });

      // Power Cord + White Wall Plug on Left Desk (visible on left of ref_2.jpg!)
      const plug = new THREE.Mesh(
        createRoundedBoxGeometry(0.24, 0.22, 0.24, 0.04),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
      );
      plug.position.set(-1.12, -0.6, 0.18);
      motorGroup.add(plug);
      motorGroup.add(buildCurvedTube([-0.4, -0.45, -0.15], [-1.05, -0.6, 0.12], 0.025, "#18181b", false));

      // Central Shaft & 3-Blade Propeller (Hidden on HOOK empty stator scenes 1-2, spins in CLIMAX!)
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.72, 12),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 })
      );
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = 0.08;
      motorGroup.add(shaft);
      this.dioramaParts.shaft = shaft;

      const rotorPivot = buildFanMesh(0.58, 3, visual.accentColor || "#38bdf8");
      rotorPivot.position.z = 0.36;
      motorGroup.add(rotorPivot);
      this.dioramaParts.rotorPivot = rotorPivot;

      // Crisp 1.5 uF Capacitor Box on right side!
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.52, 0.32),
        new THREE.MeshStandardMaterial({ map: this.capTex, roughness: 0.35 })
      );
      cap.position.set(1.08, -0.46, 0.18);
      cap.castShadow = true;
      motorGroup.add(cap);
      this.dioramaParts.capacitor = cap;

      const capPin = createCalloutPinMesh(0.48, "1,5 µF TORSI", "#f59e0b");
      capPin.position.set(1.08, -0.18, 0.18);
      motorGroup.add(capPin);

      const torqueArrows = createVectorArrowsMesh([1.05, -0.05, 0.2], [0.22, 0.15, 0.2], 3, "#38bdf8", 0.11, 2.0);
      motorGroup.add(torqueArrows);
      this.dioramaParts.torqueArrows = torqueArrows;
      this.dioramaParts.curatedVectors = [torqueArrows];

      applyInkOutline(motorGroup);
      return;
    }

    // D. CURATED ARWANA POND / CUPANG AQUARIUM DIORAMA (Exact ref_1.jpg!)
    if (hero === "arowana_fish" || hero === "betta_fish" || hero === "ornamental_fish" || hero === "catfish") {
      const isCupang = hero === "betta_fish";
      const isPond = envType === "backyard_cutaway";

      const tankGroup = new THREE.Group();
      this.dioramaGroup.add(tankGroup);

      const tw = isCupang ? 1.85 : 2.35;
      const th = isCupang ? 1.1 : 1.0;
      const td = isCupang ? 1.15 : 1.35;

      if (isPond) {
        const concreteMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75 });
        const wallH = 0.44;
        const backWall = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.16, wallH, 0.12), concreteMat);
        backWall.position.set(0, wallH / 2 + 0.02, -td / 2 - 0.02);
        tankGroup.add(backWall);
        [-tw / 2 - 0.02, tw / 2 + 0.02].forEach((wx) => {
          const sw = new THREE.Mesh(new THREE.BoxGeometry(0.12, wallH, td + 0.08), concreteMat);
          sw.position.set(wx, wallH / 2 + 0.02, 0);
          tankGroup.add(sw);
        });

        // Segmented Cream Stone Tile Coping Rim around Pond (ref_1.jpg!)
        const tileMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.65 });
        for (let tx = -tw / 2; tx <= tw / 2; tx += 0.28) {
          const stoneBack = new THREE.Mesh(createRoundedBoxGeometry(0.25, 0.09, 0.18, 0.02), tileMat);
          stoneBack.position.set(tx, wallH + 0.04, -td / 2 - 0.04);
          stoneBack.castShadow = true;
          tankGroup.add(stoneBack);
        }
        for (let tz = -td / 2; tz <= td / 2; tz += 0.28) {
          [-tw / 2 - 0.06, tw / 2 + 0.06].forEach((sideX) => {
            const stoneSide = new THREE.Mesh(createRoundedBoxGeometry(0.18, 0.09, 0.25, 0.02), tileMat);
            stoneSide.position.set(sideX, wallH + 0.04, tz);
            stoneSide.castShadow = true;
            tankGroup.add(stoneSide);
          });
        }

        // Wire Mesh Fence + Steel Corner Posts around Rim (ref_1.jpg!)
        const fenceGroup = new THREE.Group();
        const fenceMat = new THREE.MeshBasicMaterial({ map: this.meshFenceTex, transparent: true, side: THREE.DoubleSide });
        const postMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5 });
        const backFence = new THREE.Mesh(new THREE.PlaneGeometry(tw + 0.16, 0.62), fenceMat);
        backFence.position.set(0, wallH + 0.38, -td / 2 - 0.04);
        fenceGroup.add(backFence);
        [-tw / 2 - 0.06, tw / 2 + 0.06].forEach((fx) => {
          const sideFence = new THREE.Mesh(new THREE.PlaneGeometry(td + 0.12, 0.62), fenceMat);
          sideFence.position.set(fx, wallH + 0.38, 0);
          sideFence.rotation.y = Math.PI / 2;
          fenceGroup.add(sideFence);
          [-td / 2, 0, td / 2].forEach((pz) => {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.68, 6), postMat);
            post.position.set(fx, wallH + 0.4, pz);
            fenceGroup.add(post);
          });
        });
        tankGroup.add(fenceGroup);
        this.dioramaParts.meshFence = fenceGroup;
      }

      const waterYCenter = isPond ? 0.25 : th / 2;
      const waterH = isPond ? 0.4 : th - 0.1;
      const waterW = tw - 0.06;
      const waterD = td - 0.06;
      const waterMat = new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.38,
        roughness: 0.08
      });
      const water = new THREE.Mesh(new THREE.BoxGeometry(waterW, waterH, waterD), waterMat);
      water.position.y = waterYCenter;
      tankGroup.add(water);
      this.dioramaParts.waterMat = waterMat;

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(tw, isPond ? 0.46 : th, td)),
        new THREE.LineBasicMaterial({ color: 0xe0f2fe })
      );
      edges.position.y = waterYCenter;
      tankGroup.add(edges);

      const floorY = 0.04;
      const waterBounds = {
        minX: -waterW / 2,
        maxX: waterW / 2,
        minY: Math.max(floorY + 0.08, waterYCenter - waterH / 2 + 0.06),
        maxY: waterYCenter + waterH / 2 - 0.08,
        minZ: -waterD / 2,
        maxZ: waterD / 2,
        centerY: waterYCenter
      };
      this.dioramaParts.waterBounds = waterBounds;

      const floor = new THREE.Mesh(
        new THREE.BoxGeometry(tw - 0.04, 0.04, td - 0.04),
        new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.9 })
      );
      floor.position.y = floorY;
      floor.receiveShadow = true;
      tankGroup.add(floor);

      // Decorative Smooth River Stones + Dirt Pellets for TAPI
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.85 });
      [[-0.75, -0.35], [-0.45, 0.3], [0.68, 0.22], [0.4, -0.4]].forEach(([sx, sz]) => {
        const pebble = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), stoneMat);
        pebble.scale.set(1.3, 0.4, 1.1);
        pebble.position.set(sx, floorY + 0.03, sz);
        tankGroup.add(pebble);
      });

      const ketapangLeaf = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.02, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 })
      );
      ketapangLeaf.position.set(-0.42, th - 0.14, 0.18);
      ketapangLeaf.rotation.y = 0.4;
      tankGroup.add(ketapangLeaf);
      this.dioramaParts.ketapangLeaf = ketapangLeaf;

      const divider = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, th - 0.06, td - 0.06),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.68 })
      );
      divider.position.set(0, th / 2, 0);
      tankGroup.add(divider);
      this.dioramaParts.divider = divider;

      const fishes = [];
      const count = isCupang ? 2 : 4;
      for (let i = 0; i < count; i++) {
        const fc = isCupang ? (i === 0 ? "#2563eb" : "#e11d48") : visual.accentColor || "#ef4444";
        const f = createFishMesh(isCupang ? "betta" : "arowana", fc, this.arowanaTex);
        const fScale = isCupang ? 0.82 : 0.68;
        f.group.scale.setScalar(fScale);
        const initY = Math.max(
          waterBounds.minY + 0.06,
          Math.min(waterBounds.maxY - 0.06, waterYCenter + ((i % 2) * 2 - 1) * 0.08)
        );
        f.group.position.set(((i - (count - 1) / 2) / Math.max(1, count)) * (waterW * 0.45), initY, 0);
        tankGroup.add(f.group);
        f.shadowDisc.position.set(f.group.position.x, floorY + 0.026, f.group.position.z);
        tankGroup.add(f.shadowDisc);
        fishes.push({
          ...f,
          seed: i * 1.9 + 0.4,
          waterYCenter,
          floorY,
          waterBounds,
          halfLen: (isCupang ? 0.34 : 0.46) * fScale,
          halfH: (isCupang ? 0.16 : 0.11) * fScale
        });
      }
      this.dioramaParts.fishes = fishes;
      this.dioramaParts.isCupang = isCupang;
      return;
    }

    // E. UPGRADED PRODUCTION BOTANICAL RICE FIELD (Replaces legacy cylinder+capsule stalks!)
    // Preserves backward-compatible dioramaParts.stalks & dioramaParts.fishes for all regression tests!
    if (hero === "rice_fish") {
      const riceSpec = planCreativeSceneSpecification(cleanTopic || scene?.narration || "Sawah padi irigasi minapadi", {
        artDirection: "premium_stylized_3d"
      });
      const builtRice = buildBotanicalRiceFieldWorld(THREE, riceSpec);
      this.creativeWorld = builtRice;
      this.dioramaGroup.add(builtRice.root);
      this.dioramaParts.focusTarget = builtRice.root;
      this.dioramaParts.stalks = (builtRice.riceField?.riceClumps || []).map((cl) => ({
        mesh: cl.group,
        seed: cl.seed || 1
      }));
      this.dioramaParts.fishes = (builtRice.livingEntities || []).map((e) => ({
        group: e.rig.root,
        tail: e.rig.tailFinGroup,
        seed: e.seed || 1
      }));
      return;
    }

    // F. CURATED KOLAM IKAN PARI + FILTER 3 SEKAT (@untabiru5!)
    if (hero === "stingray_pond") {
      const pond = new THREE.Group();
      pond.position.set(-0.22, 0, 0);
      this.dioramaGroup.add(pond);

      const wallMat = new THREE.MeshStandardMaterial({ color: 0xb45309, map: this.brickTex, roughness: 0.78 });
      const backW = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.56, 0.14), wallMat);
      backW.position.set(0, 0.28, -0.68);
      pond.add(backW);
      [-1.02, 1.02].forEach((wx) => {
        const sw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 1.42), wallMat);
        sw.position.set(wx, 0.28, 0);
        pond.add(sw);
      });

      const rebarGroup = createRebarPitMesh(1.98, 0.48, 1.24);
      rebarGroup.position.set(0, 0.26, 0);
      pond.add(rebarGroup);
      this.dioramaParts.rebarGroup = rebarGroup;

      const sandBed = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.08, 1.24),
        new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.92 })
      );
      sandBed.position.set(0, 0.06, 0);
      sandBed.receiveShadow = true;
      pond.add(sandBed);
      this.dioramaParts.sandBed = sandBed;

      const waterMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42, roughness: 0.08 });
      const waterBox = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.42, 1.24), waterMat);
      waterBox.position.set(0, 0.28, 0);
      pond.add(waterBox);
      this.dioramaParts.waterMat = waterMat;
      this.dioramaParts.waterBox = waterBox;

      const filterGroup = new THREE.Group();
      const sump = createFilterSumpMesh(0.92, 0.54, 0.74, "#0ea5e9");
      sump.position.set(1.38, 0.28, -0.05);
      filterGroup.add(sump);
      filterGroup.add(buildCurvedTube([0.72, 0.42, -0.15], [1.02, 0.42, -0.15], 0.04, "#38bdf8", false));
      filterGroup.add(buildCurvedTube([1.15, 0.14, 0.25], [0.68, 0.45, 0.22], 0.035, "#10b981", false));
      this.dioramaGroup.add(filterGroup);
      this.dioramaParts.filterGroup = filterGroup;
      this.dioramaParts.sumpMesh = sump;

      // Camel mascot in background yard!
      const camel = createCamelMascot();
      camel.position.set(-1.35, 0.0, -1.35);
      camel.scale.setScalar(0.85);
      this.dioramaGroup.add(camel);

      const rays = [];
      const bellyAlert = visual.problemVisual === "murky_mud";
      for (let i = 0; i < 2; i++) {
        const ray = createStingrayMesh(this.stingrayTex, 0.66 - i * 0.08, bellyAlert);
        ray.group.position.set(-0.22 + (i - 0.5) * 0.65, 0.18, (i - 0.5) * 0.25);
        pond.add(ray.group);
        rays.push({ ...ray, seed: i * 2.1 });
      }
      this.dioramaParts.stingrays = rays;

      const babyRays = [];
      for (let b = 0; b < 2; b++) {
        const baby = createStingrayMesh(this.stingrayTex, 0.34, false);
        baby.group.position.set(-0.15 + b * 0.48, 0.22, 0.18 - b * 0.25);
        pond.add(baby.group);
        babyRays.push({ ...baby, seed: b * 1.4 + 3.0 });
      }
      this.dioramaParts.babyRays = babyRays;
      return;
    }

    // G. CURATED MINING BITCOIN HOUSE + BUNKER + PLTU MINI (@belajar.iai x MaouEdu!)
    if (hero === "bitcoin_bunker") {
      // Upstairs ASIC miner rig on bedroom desk
      const desk = new THREE.Mesh(
        createRoundedBoxGeometry(0.9, 0.42, 0.55, 0.03),
        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.6 })
      );
      desk.position.set(0.75, 0.21, -0.55);
      applyInkOutline(desk);
      this.dioramaGroup.add(desk);

      const roomMiner = createMinerRigMesh(0.58, 0.46, 0.42, "#475569", false);
      roomMiner.position.set(0.75, 0.66, -0.52);
      applyInkOutline(roomMiner);
      this.dioramaGroup.add(roomMiner);
      this.dioramaParts.roomMiner = roomMiner;

      const soundRings = createSoundRingsMesh(0.62, 4, "#ef4444");
      soundRings.position.set(0.75, 0.72, -0.15);
      this.dioramaGroup.add(soundRings);
      this.dioramaParts.soundRings = soundRings;

      // Bunker Underground Miner + Dielectric Immersion Tank
      const bunkerMiner = createMinerRigMesh(0.68, 0.52, 0.48, "#334155", true);
      bunkerMiner.position.set(-0.55, -1.04, -0.25);
      applyInkOutline(bunkerMiner);
      this.dioramaGroup.add(bunkerMiner);
      this.dioramaParts.bunkerMiner = bunkerMiner;

      // @kapten.arsitek Heat Convection Vector Arrows rising from bunker tank + @xirooo4k Overhead Spotlight
      const heatArrows = createVectorArrowsMesh([-0.55, -1.05, 0.12], [-0.55, -0.25, 0.12], 3, "#f97316", 0.12, 1.9);
      this.dioramaGroup.add(heatArrows);
      this.dioramaParts.heatArrows = heatArrows;
      this.dioramaParts.curatedVectors = [heatArrows];

      const bunkerSpot = createSpotlightConeMesh(0.58, 1.15, "#fde047");
      bunkerSpot.position.set(0.28, -0.78, -0.25);
      this.dioramaGroup.add(bunkerSpot);
      this.dioramaParts.bunkerSpot = bunkerSpot;

      // Rooftop Solar Panels (slope right!)
      const solarGroup = new THREE.Group();
      [-0.55, 0.35].forEach((sz) => {
        const sp = new THREE.Mesh(
          createRoundedBoxGeometry(0.95, 0.06, 0.72, 0.02),
          new THREE.MeshStandardMaterial({ map: this.solarTex, metalness: 0.4, roughness: 0.2 })
        );
        sp.position.set(0.92, 1.98, sz);
        sp.rotation.z = -0.44;
        applyInkOutline(sp);
        solarGroup.add(sp);
      });
      this.dioramaGroup.add(solarGroup);
      this.dioramaParts.solarGroup = solarGroup;

      // PLTU Mini (Orange Heat Exchanger Coil + Steam Turbine Generator + Cooling Pipe!)
      const pltuGroup = new THREE.Group();
      const coil = buildHelixCoilMesh(0.24, 0.56, 5, 0.04, "#f97316", true);
      coil.position.set(0.28, -1.04, -0.25);
      pltuGroup.add(coil);

      const turbine = createTurbineGenMesh(0.32, 8, "#e2e8f0", true);
      turbine.position.set(1.05, -0.82, -0.25);
      applyInkOutline(turbine);
      pltuGroup.add(turbine);
      this.dioramaParts.turbine = turbine;

      // Heat fluid pipe -> turbine & cooling return loop -> tank + power wire up to ceiling!
      pltuGroup.add(buildCurvedTube([-0.15, -1.0, -0.25], [0.22, -1.0, -0.25], 0.038, "#ef4444", true));
      pltuGroup.add(buildCurvedTube([0.28, -0.74, -0.25], [0.85, -0.74, -0.25], 0.036, "#f8fafc", false));
      pltuGroup.add(buildCurvedTube([1.05, -1.16, 0.05], [-0.45, -1.35, 0.15], 0.034, "#38bdf8", false));
      pltuGroup.add(buildCurvedTube([1.22, -0.58, -0.25], [1.45, 1.38, -0.3], 0.024, "#facc15", true));
      this.dioramaGroup.add(pltuGroup);
      this.dioramaParts.pltuGroup = pltuGroup;
      return;
    }

    // H. CURATED SR-71 BLACKBIRD + THERMAL EXPANSION PLATES (@dekodaid x @kapten.arsitek!)
    if (hero === "supersonic_jet") {
      const isHeated = visual.solutionVisual === "afterburner_heat" || visual.solutionVisual === "thermal_expand" || visual.solutionVisual === "sealed_jet" || phase === "CLIMAX";
      const jet = createAircraftJetMesh("#1e293b", isHeated);
      jet.position.set(0, 0.42, -0.1);
      jet.scale.setScalar(1.05);
      applyInkOutline(jet, 0x0f172a, 28);
      this.dioramaGroup.add(jet);
      this.dioramaParts.jet = jet;

      // Aerodynamic shock / thermal expansion 3D vectors & callout pin
      const airArrows = createVectorArrowsMesh([1.25, 0.62, 0.18], [-1.25, 0.48, 0.18], 3, isHeated ? "#f97316" : "#38bdf8", 0.12, 2.4);
      this.dioramaGroup.add(airArrows);
      this.dioramaParts.airArrows = airArrows;
      this.dioramaParts.curatedVectors = [airArrows];

      const jetPin = createCalloutPinMesh(0.65, isHeated ? "315°C SEGEL!" : "CELAH DINGIN", isHeated ? "#f97316" : "#38bdf8");
      jetPin.position.set(0.35, 0.52, -0.1);
      this.dioramaGroup.add(jetPin);
      this.dioramaParts.jetPin = jetPin;

      const fuelPuddle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.48, 0.02, 18),
        new THREE.MeshPhysicalMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.78, roughness: 0.15 })
      );
      fuelPuddle.position.set(-0.1, 0.02, 0.25);
      this.dioramaGroup.add(fuelPuddle);
      this.dioramaParts.fuelPuddle = fuelPuddle;

      const plateRig = createThermalPlatesMesh(1.48, 0.98, visual.solutionVisual === "thermal_expand" || phase === "CLIMAX", "#94a3b8");
      plateRig.position.set(0, 0.48, 0.65);
      plateRig.rotation.x = 0.62;
      applyInkOutline(plateRig);
      this.dioramaGroup.add(plateRig);
      this.dioramaParts.plateRig = plateRig;
      return;
    }

    this.buildGeminiCustomObjects([...(s3d.objects || []), ...extraGlbs], worldKey);
  }

  /**
   * Normalizes optional visual.glbModels entries into custom-object glb_model descriptors.
   */
  extractGlbObjectSpecs(visual) {
    if (!Array.isArray(visual?.glbModels) || !visual.glbModels.length) return [];
    return visual.glbModels.map((g) =>
      typeof g === "string" ? { kind: "glb_model", modelUrl: g } : { kind: "glb_model", ...g }
    );
  }

  // ============================================================================
  // 5B. GEMINI COMPOSITE 3D PREFAB, GLB ASSET & ROUNDED BEVEL OBJECT COMPILER
  // ============================================================================
  buildGeminiCustomObjects(objects = [], worldKey = "") {
    const sliced = objects.slice(0, 12);
    const FISH_OBJ_RE = /fish|ikan|arwana|arowana|betta|cupang|barramundi|koi|lele|catfish|nila|gurame|udang|shrimp|stingray|pari/i;

    // Pre-collect any glass_tank water volumes in this scene so fish/aquatic models stay strictly horizontal & inside water!
    const sceneTanks = [];
    for (const o of sliced) {
      if (o?.kind === "glass_tank") {
        const w = o.w || 1.5;
        const h = o.h || 0.9;
        const d = o.d || 0.85;
        const tx = o.x || 0;
        const ty = o.y ?? 0.45;
        const tz = o.z || 0;
        const liqH = h * (o.waterLevel || 0.72);
        const liqCenterY = ty - h / 2 + liqH / 2 + 0.04;
        sceneTanks.push({
          cx: tx,
          cy: liqCenterY,
          cz: tz,
          w: w - 0.08,
          h: liqH,
          d: d - 0.08,
          floorY: ty - h / 2 + 0.04,
          minX: tx - (w - 0.08) / 2,
          maxX: tx + (w - 0.08) / 2,
          minY: liqCenterY - liqH / 2 + 0.05,
          maxY: liqCenterY + liqH / 2 - 0.06,
          minZ: tz - (d - 0.08) / 2,
          maxZ: tz + (d - 0.08) / 2
        });
      }
    }

    sliced.forEach((rawO, idx) => {
      const o = calibratePropSpec(rawO);
      const baseColor = new THREE.Color(o.color || "#38bdf8");
      const pbrType = this.inferPbrMaterialType(o);
      const mat = o.glass
        ? this.createPbrMaterial("ice", baseColor, { glass: true, transparent: true, opacity: 0.38, roughness: 0.1 })
        : this.createPbrMaterial(pbrType, baseColor, {
            emissive: o.glow ? baseColor.clone().multiplyScalar(0.45) : new THREE.Color(0x000000),
            metalness: o.metallic ? 0.72 : undefined,
            roughness: o.metallic ? 0.26 : undefined
          });

      if (o.kind === "glb_model" || o.modelUrl) {
        const cleanUrl = String(o.modelUrl || "").trim();
        const isFishGlb = o.motion === "swim" || FISH_OBJ_RE.test(`${o.assetSlug || ""} ${cleanUrl}`);
        const hostTank = isFishGlb && sceneTanks.length ? sceneTanks[0] : null;
        let targetScale = Math.max(0.15, Math.min(4.5, Number(o.scale ?? o.targetSize) || (isFishGlb ? 0.75 : 1.15)));
        if (hostTank) {
          const maxAllowedInTank = Math.min(hostTank.w * 0.46, hostTank.h * 0.75, hostTank.d * 0.85);
          targetScale = Math.max(0.28, Math.min(targetScale, maxAllowedInTank));
        }
        const wrapper = new THREE.Group();
        const template = cleanUrl ? this.glbCache.get(cleanUrl) : null;

        let halfW = targetScale * 0.5;
        let halfH = targetScale * 0.5;
        let halfD = targetScale * 0.5;
        let bottomGrounded = false;

        if (template) {
          const instance = template.clone(true);
          instance.scale.setScalar(targetScale);
          if (isFishGlb && typeof THREE.Box3 === "function") {
            try {
              instance.updateMatrixWorld?.(true);
              const preBox = new THREE.Box3().setFromObject(instance);
              const preSz = new THREE.Vector3();
              preBox.getSize(preSz);
              // Force aquatic GLB models to lie horizontally with long nose-to-tail axis along +X
              if (preSz.y > Math.max(preSz.x, preSz.z) * 1.2) {
                instance.rotation.z = -Math.PI / 2;
              } else if (preSz.z > preSz.x * 1.18) {
                instance.rotation.y = Math.PI / 2;
              }
              instance.updateMatrixWorld?.(true);
              const postBox = new THREE.Box3().setFromObject(instance);
              const postCtr = new THREE.Vector3();
              postBox.getCenter(postCtr);
              instance.position.sub(postCtr);
            } catch {}
          }
          wrapper.add(instance);
          if (typeof THREE.Box3 === "function") {
            try {
              const box = new THREE.Box3().setFromObject(wrapper);
              const sz = new THREE.Vector3();
              box.getSize(sz);
              if (Number.isFinite(sz.x) && sz.x > 0) halfW = sz.x * 0.5;
              if (Number.isFinite(sz.y) && sz.y > 0) halfH = sz.y * 0.5;
              if (Number.isFinite(sz.z) && sz.z > 0) halfD = sz.z * 0.5;
            } catch {}
          }
          bottomGrounded = !isFishGlb;
        } else if (isFishGlb) {
          // Graceful horizontal fish procedural fallback while GLB loads or if offline
          const procFish = createFishMesh("arowana", o.color || "#38bdf8", this.arowanaTex);
          const fitScale = Math.max(0.35, Math.min(0.82, targetScale * 0.95));
          procFish.group.scale.setScalar(fitScale);
          wrapper.add(procFish.group);
          wrapper.userData.fishTail = procFish.tail;
          halfW = 0.42 * fitScale;
          halfH = 0.12 * fitScale;
          halfD = 0.14 * fitScale;
          bottomGrounded = false;

          if (cleanUrl && !this.glbFailedUrls.has(cleanUrl)) {
            this.loadGlbModel(cleanUrl).then((loadedTpl) => {
              if (loadedTpl && (!worldKey || this.activeKey === worldKey)) {
                this.activeKey = "";
              }
            });
          }
        } else {
          // Non-blocking fallback box while async GLB loads (or if URL fails)
          const fallbackMesh = new THREE.Mesh(
            createRoundedBoxGeometry(targetScale * 0.65, targetScale * 0.65, targetScale * 0.65, 0.06),
            mat
          );
          fallbackMesh.position.y = targetScale * 0.325;
          fallbackMesh.castShadow = true;
          fallbackMesh.receiveShadow = true;
          wrapper.add(fallbackMesh);
          bottomGrounded = true;

          if (cleanUrl && !this.glbFailedUrls.has(cleanUrl)) {
            this.loadGlbModel(cleanUrl).then((loadedTpl) => {
              if (loadedTpl && (!worldKey || this.activeKey === worldKey)) {
                this.activeKey = "";
              }
            });
          }
        }

        let swimBounds = null;
        let baseX = o.x || 0;
        let baseY = o.y ?? 0.0;
        let baseZ = o.z || 0;
        if (isFishGlb) {
          if (hostTank) {
            const mX = Math.min(hostTank.w * 0.36, Math.max(0.12, halfW * 1.05));
            const mY = Math.min(hostTank.h * 0.34, Math.max(0.06, halfH * 1.1));
            const mZ = Math.min(hostTank.d * 0.34, Math.max(0.08, halfD * 1.15));
            swimBounds = {
              minX: hostTank.minX + mX,
              maxX: hostTank.maxX - mX,
              minY: hostTank.minY + mY,
              maxY: hostTank.maxY - mY,
              minZ: hostTank.minZ + mZ,
              maxZ: hostTank.maxZ - mZ,
              floorY: hostTank.floorY
            };
            baseX = (swimBounds.minX + swimBounds.maxX) * 0.5;
            baseY = (swimBounds.minY + swimBounds.maxY) * 0.5;
            baseZ = (swimBounds.minZ + swimBounds.maxZ) * 0.5;
          } else {
            const safeBaseY = Math.max(0.32, baseY || 0.45);
            baseY = safeBaseY;
            swimBounds = {
              minX: baseX - 0.55,
              maxX: baseX + 0.55,
              minY: Math.max(0.2, safeBaseY - 0.08),
              maxY: safeBaseY + 0.08,
              minZ: baseZ - 0.28,
              maxZ: baseZ + 0.28,
              floorY: 0.044
            };
          }
        }

        const safeRx = isFishGlb ? 0 : o.rx || 0;
        const safeRz = isFishGlb ? 0 : o.rz || 0;
        wrapper.position.set(baseX, baseY, baseZ);
        wrapper.rotation.set(safeRx, o.ry || 0, safeRz);
        if (o.inkOutline === true && template) {
          applyInkOutline(wrapper);
        }
        this.dioramaGroup.add(wrapper);

        const glbFloorY = hostTank ? hostTank.floorY + 0.01 : baseY < -0.3 ? -1.41 : 0.044;
        const glbShadow = this.attachContactShadow(
          this.dioramaGroup,
          baseX,
          baseZ,
          Math.max(0.24, halfW * 1.12),
          Math.max(0.18, halfD * 1.08),
          glbFloorY,
          hostTank ? 0.28 : 0.48
        );

        this.customNodes.push({
          mesh: wrapper,
          contactShadow: glbShadow,
          floorY: glbFloorY,
          baseMat: mat,
          baseColor: baseColor.clone(),
          baseX,
          baseY,
          baseZ,
          halfW,
          halfH,
          halfD,
          bottomGrounded,
          isFish: isFishGlb,
          swimBounds,
          baseRx: safeRx,
          baseRy: o.ry || 0,
          baseRz: safeRz,
          kind: "glb_model",
          enter: isFishGlb ? "pop" : o.enter || "pop",
          motion: isFishGlb ? "swim" : o.motion || "none",
          speed: o.speed || 2.5,
          explodeY: isFishGlb ? 0 : o.explodeY || 0,
          thermalGlow: Boolean(o.thermalGlow),
          seed: idx * 0.9 + 0.35
        });
        return;
      }

      if (o.kind === "vector_arrows") {
        const va = createVectorArrowsMesh(o.from, o.to, o.count || 3, o.color || "#ef4444", o.size || 0.14, o.speed || 1.8);
        this.dioramaGroup.add(va);
        this.customVectors.push({ group: va, ...va.userData.vectorArrows });
        return;
      }

      if (o.kind === "flow") {
        const balls = [];
        const bMat = new THREE.MeshBasicMaterial({ color: baseColor });
        const count = o.count || 7;
        for (let b = 0; b < count; b++) {
          const sp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), bMat);
          this.dioramaGroup.add(sp);
          balls.push({ mesh: sp, tOffset: b / count });
        }
        this.customFlows.push({ from: o.from, to: o.to, speed: o.speed || 2.0, balls });
        return;
      }

      if (o.kind === "pipe" || o.kind === "wire_cable") {
        const tube = buildCurvedTube(o.from, o.to, o.radius || 0.04, o.color, o.glow);
        this.dioramaGroup.add(tube);
        return;
      }

      if (o.kind === "particles") {
        const plist = [];
        const pColor =
          o.type === "smoke" ? 0x64748b : o.type === "frost" ? 0xe0f2fe : o.type === "flame" ? 0xf97316 : 0xfde047;
        const pMat = new THREE.MeshBasicMaterial({ color: pColor, transparent: true, opacity: 0.8 });
        for (let p = 0; p < 10; p++) {
          const m = new THREE.Mesh(new THREE.SphereGeometry(0.055 + (p % 3) * 0.02, 7, 7), pMat);
          this.dioramaGroup.add(m);
          plist.push({ mesh: m, seed: p * 0.65 });
        }
        this.customParticles.push({ origin: [o.x, o.y, o.z], type: o.type, items: plist });
        return;
      }

      let mesh = null;
      if (o.kind === "spotlight_cone") {
        mesh = createSpotlightConeMesh(o.radius || 0.65, o.h || 1.65, o.color || "#fde047");
      } else if (o.kind === "explode_stack") {
        mesh = createExplodeStackMesh(
          o.w || 1.15,
          o.d || 0.85,
          o.layers || 4,
          o.color || "#38bdf8",
          o.accentColor || "#f59e0b",
          o.explodeAmount ?? 0.28
        );
      } else if (o.kind === "callout_pin") {
        mesh = createCalloutPinMesh(o.h || 0.8, o.label || "500°C", o.color || "#f59e0b");
      } else if (o.kind === "lathe") {
        const lathePts =
          Array.isArray(o.points) && o.points.length >= 3
            ? o.points
            : [
                [0.01, -0.35],
                [0.32, -0.35],
                [0.38, -0.15],
                [0.28, 0.15],
                [0.36, 0.35],
                [0.01, 0.35]
              ];
        mat.side = THREE.DoubleSide;
        mesh = new THREE.Mesh(createLatheGeo(lathePts, 30), mat);
      } else if (o.kind === "extrude_poly") {
        const polyPts =
          Array.isArray(o.points) && o.points.length >= 3
            ? o.points
            : [
                [-0.35, -0.25],
                [0.35, -0.25],
                [0.42, 0.15],
                [0, 0.36],
                [-0.42, 0.15]
              ];
        mesh = new THREE.Mesh(createExtrudedPolygonGeo(polyPts, o.depth || o.d || 0.18), mat);
      } else if (o.kind === "glass_tank") {
        const g = new THREE.Group();
        const w = o.w || 1.5;
        const h = o.h || 0.9;
        const d = o.d || 0.85;
        const glass = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, d),
          this.createPbrMaterial("ice", 0xe0f2fe, { glass: true, transparent: true, opacity: 0.28, roughness: 0.08 })
        );
        g.add(glass);
        g.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), new THREE.LineBasicMaterial({ color: 0xf8fafc })));
        const liqH = h * (o.waterLevel || 0.72);
        const liq = new THREE.Mesh(
          new THREE.BoxGeometry(w - 0.08, liqH, d - 0.08),
          new THREE.MeshPhysicalMaterial({ color: new THREE.Color(o.murky ? "#855e30" : o.liquidColor || "#38bdf8"), transparent: true, opacity: 0.65, roughness: 0.1 })
        );
        liq.position.y = -h / 2 + liqH / 2 + 0.04;
        g.add(liq);
        mesh = g;
      } else if (o.kind === "battery_cell") {
        const g = new THREE.Group();
        const r = o.radius || 0.45;
        const h = o.h || 1.0;
        const shellGeo = createLatheGeo([
          [0.01, -h / 2], [r * 0.9, -h / 2], [r, -h * 0.44], [r, h * 0.44],
          [r * 0.88, h / 2], [r * 0.36, h / 2], [r * 0.36, h / 2 + 0.1], [0.01, h / 2 + 0.1]
        ], 28);
        const shell = new THREE.Mesh(
          shellGeo,
          this.createPbrMaterial("ice", 0xe2e8f0, { glass: true, transparent: true, opacity: 0.36, roughness: 0.12 })
        );
        g.add(shell);
        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 0.35, r * 0.35, 0.12, 18),
          this.createPbrMaterial("metal", 0x94a3b8, { metalness: 0.82, roughness: 0.24 })
        );
        cap.position.y = h / 2 + 0.06;
        g.add(cap);
        const core = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 0.82, r * 0.82, h * 0.78, 22),
          this.createPbrMaterial("plastic", o.chargeColor || "#38bdf8", { roughness: 0.25 })
        );
        g.add(core);
        if (o.hasSeparator) {
          const sep = new THREE.Mesh(
            createBevelBoxGeo(0.06, h * 0.84, r * 1.64, 0.015),
            new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0x854d0e })
          );
          g.add(sep);
        }
        mesh = g;
      } else if (o.kind === "volcano") {
        const g = new THREE.Group();
        const r = o.radius || 1.1;
        const h = o.h || 1.25;
        const volcanoGeo = createLatheGeo([
          [0.01, -h / 2], [r, -h / 2], [r * 0.78, -h * 0.18], [r * 0.46, h * 0.2],
          [r * 0.28, h * 0.48], [r * 0.18, h * 0.48], [r * 0.13, h * 0.36], [0.01, h * 0.36]
        ], 28);
        const mtn = new THREE.Mesh(
          volcanoGeo,
          this.createPbrMaterial("stone", 0x78350f, { roughness: 0.88, side: THREE.DoubleSide })
        );
        mtn.castShadow = true;
        g.add(mtn);
        const crater = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 0.22, r * 0.16, 0.12, 16),
          new THREE.MeshStandardMaterial({
            color: 0xf97316,
            emissive: o.magmaGlow ? new THREE.Color(0xdc2626) : new THREE.Color(0x000000)
          })
        );
        crater.position.y = h / 2 - 0.09;
        g.add(crater);
        mesh = g;
      } else if (o.kind === "ac_unit") {
        const g = new THREE.Group();
        const w = o.w || 0.95;
        const h = o.h || 0.52;
        const d = o.d || 0.45;
        const body = new THREE.Mesh(
          createRoundedBoxGeometry(w, h, d, 0.06),
          this.createPbrMaterial("plastic", baseColor, { roughness: 0.34 })
        );
        body.castShadow = true;
        g.add(body);
        if (o.isOutdoor) {
          const fan = buildFanMesh(Math.min(w, h) * 0.36, 3, o.bladeColor || "#38bdf8");
          fan.position.z = d / 2 + 0.03;
          g.add(fan);
          g.userData.spinChild = fan;
        } else {
          const vent = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, 0.06, 0.04), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
          vent.position.set(0, -h * 0.28, d / 2 + 0.02);
          g.add(vent);
        }
        mesh = g;
      } else if (o.kind === "cup_mug") {
        const g = new THREE.Group();
        const r = Math.min(0.125, o.radius || 0.082);
        const h = Math.min(0.26, o.h || 0.19);
        const cupGeo = createLatheGeo([
          [0.008, -h / 2], [r * 0.78, -h / 2], [r * 0.86, -h * 0.38], [r * 0.96, h * 0.36],
          [r * 1.04, h * 0.48], [r * 0.95, h * 0.5], [r * 0.88, h * 0.4], [r * 0.82, -h * 0.35]
        ], 30);
        const pbrPlastic = this.pbrSets?.plastic;
        const cupMat =
          typeof THREE.MeshPhysicalMaterial === "function"
            ? new THREE.MeshPhysicalMaterial({
                color: baseColor,
                map: pbrPlastic?.map || null,
                bumpMap: pbrPlastic?.bumpMap || null,
                bumpScale: 0.008,
                roughnessMap: pbrPlastic?.roughnessMap || null,
                roughness: 0.18,
                metalness: 0.04,
                clearcoat: 0.92,
                clearcoatRoughness: 0.07,
                envMapIntensity: 1.35,
                side: THREE.DoubleSide
              })
            : this.createPbrMaterial("plastic", baseColor, { roughness: 0.24, side: THREE.DoubleSide });
        const cup = new THREE.Mesh(cupGeo, cupMat);
        cup.castShadow = true;
        cup.receiveShadow = true;
        g.add(cup);
        const handleTube = Math.max(0.011, Math.min(0.02, h * 0.075));
        const handle = new THREE.Mesh(new THREE.TorusGeometry(h * 0.27, handleTube, 10, 20, Math.PI * 1.15), cupMat);
        handle.rotation.z = -Math.PI * 0.57;
        handle.position.x = r * 0.92;
        handle.castShadow = true;
        g.add(handle);
        const drinkMat =
          typeof THREE.MeshPhysicalMaterial === "function"
            ? new THREE.MeshPhysicalMaterial({
                color: new THREE.Color(o.liquidColor || "#38bdf8"),
                roughness: 0.06,
                metalness: 0.04,
                clearcoat: 1.0,
                clearcoatRoughness: 0.04,
                transparent: true,
                opacity: 0.90,
                envMapIntensity: 1.5
              })
            : new THREE.MeshStandardMaterial({ color: new THREE.Color(o.liquidColor || "#78350f"), roughness: 0.18 });
        const drink = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 0.88, r * 0.88, Math.max(0.018, h * 0.12), 20),
          drinkMat
        );
        drink.position.y = h * 0.34;
        drink.name = "cup_liquid_surface";
        g.userData.liquidMesh = drink;
        g.add(drink);
        if (o.foam) {
          const foam = new THREE.Mesh(
            new THREE.SphereGeometry(r * 0.85, 16, 12),
            new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.5 })
          );
          foam.scale.set(1, 0.32, 1);
          foam.position.y = h * 0.43;
          g.add(foam);
        }
        mesh = g;
      } else if (o.kind === "pot_pan") {
        const g = new THREE.Group();
        const r = o.radius || 0.46;
        const h = o.h || 0.5;
        const potGeo = createLatheGeo([
          [0.01, -h / 2], [r * 0.88, -h / 2], [r, -h * 0.38], [r, h * 0.42],
          [r * 1.08, h * 0.48], [r * 0.95, h * 0.5], [r * 0.92, h * 0.4], [r * 0.9, -h * 0.42]
        ], 32);
        const potMat = this.createPbrMaterial("metal", 0x94a3b8, { metalness: 0.78, roughness: 0.26, side: THREE.DoubleSide });
        const pot = new THREE.Mesh(potGeo, potMat);
        pot.castShadow = true;
        g.add(pot);
        [-1, 1].forEach((sSign) => {
          const ear = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 14, Math.PI), potMat);
          ear.rotation.z = sSign > 0 ? -Math.PI / 2 : Math.PI / 2;
          ear.position.set(sSign * (r + 0.02), h * 0.25, 0);
          g.add(ear);
        });
        const soup = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 0.9, r * 0.9, 0.06, 20),
          new THREE.MeshStandardMaterial({ color: new THREE.Color(o.liquidColor || "#f59e0b"), roughness: 0.22 })
        );
        soup.position.y = h * 0.34;
        g.add(soup);
        if (o.burnerOn) {
          const flame = new THREE.Mesh(
            new THREE.TorusGeometry(r * 0.65, 0.045, 8, 20),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
          );
          flame.rotation.x = Math.PI / 2;
          flame.position.y = -h * 0.52;
          g.add(flame);
        }
        mesh = g;
      } else if (o.kind === "beaker") {
        const g = new THREE.Group();
        const r = o.radius || 0.32;
        const h = o.h || 0.68;
        const beakerGeo = createLatheGeo([
          [0.01, -h / 2], [r * 0.92, -h / 2], [r, -h * 0.44], [r, h * 0.42],
          [r * 1.12, h * 0.5], [r * 1.04, h * 0.52], [r * 0.94, h * 0.42]
        ], 28);
        const glass = new THREE.Mesh(
          beakerGeo,
          this.createPbrMaterial("ice", 0xe0f2fe, { glass: true, transparent: true, opacity: 0.34, roughness: 0.08, side: THREE.DoubleSide })
        );
        g.add(glass);
        const liq = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 0.88, r * 0.88, h * 0.62, 20),
          new THREE.MeshPhysicalMaterial({ color: new THREE.Color(o.liquidColor || "#38bdf8"), transparent: true, opacity: 0.72, roughness: 0.1 })
        );
        liq.position.y = -h * 0.14;
        g.add(liq);
        mesh = g;
      } else if (o.kind === "solar_panel") {
        const g = new THREE.Group();
        const panel = new THREE.Mesh(
          createRoundedBoxGeometry(o.w || 1.35, 0.08, o.d || 0.85, 0.03),
          new THREE.MeshStandardMaterial({ map: this.solarTex, metalness: 0.4, roughness: 0.2 })
        );
        panel.rotation.x = o.tilt || 0.45;
        panel.castShadow = true;
        g.add(panel);
        const stand = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.1, 0.45, 10),
          this.createPbrMaterial("metal", 0x64748b, { metalness: 0.65 })
        );
        stand.position.y = -0.22;
        g.add(stand);
        mesh = g;
      } else if (o.kind === "sound_rings") {
        mesh = createSoundRingsMesh(o.radius || 0.75, o.rings || 4, o.color || "#ef4444");
      } else if (o.kind === "filter_sump") {
        mesh = createFilterSumpMesh(o.w || 1.0, o.h || 0.68, o.d || 0.72, o.color || "#0ea5e9");
      } else if (o.kind === "turbine_gen") {
        mesh = createTurbineGenMesh(o.radius || 0.42, o.blades || 8, o.color || "#e2e8f0", o.glow !== false);
      } else if (o.kind === "rebar_pit") {
        mesh = createRebarPitMesh(o.w || 1.15, o.h || 0.5, o.d || 0.85);
      } else if (o.kind === "stingray") {
        mesh = createStingrayMesh(this.stingrayTex, o.radius ? o.radius * 1.4 : 0.75, o.murky).group;
      } else if (o.kind === "thermal_plates") {
        mesh = createThermalPlatesMesh(o.w || 1.48, o.d || 0.98, Boolean(o.heated), o.color || "#94a3b8");
      } else if (o.kind === "aircraft_jet") {
        mesh = createAircraftJetMesh(o.color || "#1e293b", Boolean(o.heated));
      } else if (o.kind === "miner_rig") {
        mesh = createMinerRigMesh(o.w || 0.88, o.h || 0.68, o.d || 0.58, o.color || "#475569", Boolean(o.immersed));
      } else if (o.kind === "cylinder") {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(o.rTop || 0.35, o.rBottom || 0.4, o.h || 0.7, 24, 1, Boolean(o.openTop)), mat);
        if (o.openTop) mat.side = THREE.DoubleSide;
      } else if (o.kind === "sphere") {
        mesh = new THREE.Mesh(new THREE.SphereGeometry(o.radius || 0.35, 22, 18), mat);
      } else if (o.kind === "cone") {
        mesh = new THREE.Mesh(new THREE.ConeGeometry(o.radius || 0.6, o.h || 1.0, 22), mat);
      } else if (o.kind === "torus") {
        mesh = new THREE.Mesh(new THREE.TorusGeometry(o.radius || 0.45, o.tube || 0.09, 14, 28), mat);
      } else if (o.kind === "coil") {
        mesh = buildHelixCoilMesh(o.radius || 0.32, o.h || 0.65, o.turns || 5, o.tube || 0.04, o.color, o.glow);
      } else if (o.kind === "gear") {
        mesh = buildGearMesh(o.radius || 0.3, o.teeth || 8, o.color, o.metallic !== false);
      } else if (o.kind === "fan") {
        mesh = buildFanMesh(o.radius || 0.45, o.blades || 3, o.color);
      } else if (o.kind === "liquid") {
        const lMat = new THREE.MeshPhysicalMaterial({ color: baseColor, transparent: true, opacity: 0.68, roughness: 0.12 });
        mesh = new THREE.Mesh(new THREE.BoxGeometry(o.w || 1.1, o.h || 0.5, o.d || 0.65), lMat);
      } else {
        mesh = new THREE.Mesh(createRoundedBoxGeometry(o.w || 0.9, o.h || 0.7, o.d || 0.7, 0.07), mat);
      }

      const hw = o.kind === "cup_mug" || o.kind === "beaker" || o.kind === "sphere"
        ? (o.radius || 0.1)
        : (o.w ? o.w / 2 : (o.radius || 0.35));
      const hh = o.kind === "sphere"
        ? (o.radius || 0.115)
        : (o.h ? o.h / 2 : (o.radius || 0.35));
      const hd = o.kind === "cup_mug" || o.kind === "beaker" || o.kind === "sphere"
        ? (o.radius || 0.1)
        : (o.d ? o.d / 2 : (o.radius || 0.35));
      const wantsContactShadow =
        o.kind !== "spotlight_cone" &&
        o.kind !== "sound_rings" &&
        o.kind !== "callout_pin" &&
        o.kind !== "particles";
      const rawObjY = o.y ?? (0.041 + hh);
      const objFloorY = rawObjY < -0.3 ? -1.41 : 0.041;
      const objX = o.x || 0;
      const objY = wantsContactShadow ? Math.max(objFloorY + hh, rawObjY) : rawObjY;
      const objZ = o.z || 0;
      mesh.position.set(objX, objY, objZ);
      mesh.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
      mesh.castShadow = !o.glass && o.kind !== "spotlight_cone";
      mesh.receiveShadow = true;
      if (o.inkOutline !== false && !o.glass && o.kind !== "particles" && o.kind !== "sound_rings" && o.kind !== "spotlight_cone" && o.kind !== "callout_pin") {
        applyInkOutline(mesh);
      }
      this.dioramaGroup.add(mesh);

      const contactShadow = wantsContactShadow
        ? this.attachContactShadow(
            this.dioramaGroup,
            objX,
            objZ,
            Math.max(0.14, hw * 1.32),
            Math.max(0.14, hd * 1.24),
            objFloorY + 0.002,
            0.46
          )
        : null;

      this.customNodes.push({
        id: o.id || `${o.kind}_${idx}`,
        mesh,
        contactShadow,
        floorY: objFloorY,
        baseMat: mat,
        pbrType,
        baseColor: baseColor.clone(),
        baseX: objX,
        baseY: objY,
        baseZ: objZ,
        halfW: hw,
        halfH: hh,
        halfD: hd,
        baseRx: o.rx || 0,
        baseRy: o.ry || 0,
        baseRz: o.rz || 0,
        kind: o.kind,
        enter: o.enter || "none",
        motion: o.motion || "none",
        speed: o.speed || 2.5,
        explodeY: o.explodeY || 0,
        thermalGlow: Boolean(o.thermalGlow),
        seed: idx * 0.9
      });
    });
  }

  computeActiveBounds(visual, hero, envType, shot) {
    if ((hero === "creative_world" || this.creativeWorld) && this.creativeWorld?.cameraBounds) {
      return this.creativeWorld.cameraBounds;
    }
    const isPresetBoundHero =
      hero === "bitcoin_bunker" ||
      hero === "supersonic_jet" ||
      hero === "stingray_pond" ||
      hero === "rice_fish" ||
      hero === "fan_blades" ||
      hero === "ice_cream" ||
      hero === "arowana_fish" ||
      hero === "betta_fish" ||
      hero === "ornamental_fish" ||
      hero === "catfish";
    if (!isPresetBoundHero && (this.customNodes.length > 0 || this.customFlows.length > 0 || this.customVectors.length > 0)) {
      let minX = Infinity, maxX = -Infinity;
      let minY = Infinity, maxY = -Infinity;
      let minZ = Infinity, maxZ = -Infinity;
      for (const n of this.customNodes) {
        const yBot = n.bottomGrounded ? n.baseY : n.baseY - (n.halfH || 0.35);
        const yTop = n.bottomGrounded
          ? n.baseY + (n.halfH || 0.35) * 2 + Math.max(0, n.explodeY || 0)
          : n.baseY + (n.halfH || 0.35) + Math.max(0, n.explodeY || 0);
        minX = Math.min(minX, n.baseX - (n.halfW || 0.4));
        maxX = Math.max(maxX, n.baseX + (n.halfW || 0.4));
        minY = Math.min(minY, yBot);
        maxY = Math.max(maxY, yTop);
        minZ = Math.min(minZ, n.baseZ - (n.halfD || 0.35));
        maxZ = Math.max(maxZ, n.baseZ + (n.halfD || 0.35));
      }
      for (const fl of this.customFlows) {
        minX = Math.min(minX, fl.from[0], fl.to[0]);
        maxX = Math.max(maxX, fl.from[0], fl.to[0]);
        minY = Math.min(minY, fl.from[1], fl.to[1]);
        maxY = Math.max(maxY, fl.from[1], fl.to[1]);
        minZ = Math.min(minZ, fl.from[2], fl.to[2]);
        maxZ = Math.max(maxZ, fl.from[2], fl.to[2]);
      }
      for (const va of this.customVectors) {
        minX = Math.min(minX, va.from.x, va.to.x);
        maxX = Math.max(maxX, va.from.x, va.to.x);
        minY = Math.min(minY, va.from.y, va.to.y);
        maxY = Math.max(maxY, va.from.y, va.to.y);
        minZ = Math.min(minZ, va.from.z, va.to.z);
        maxZ = Math.max(maxZ, va.from.z, va.to.z);
      }
      if (Number.isFinite(minX)) {
        return {
          cx: (minX + maxX) / 2,
          cy: (minY + maxY) / 2,
          cz: (minZ + maxZ) / 2,
          spanW: Math.max(1.15, maxX - minX),
          spanH: Math.max(0.85, maxY - minY),
          spanD: Math.max(0.9, maxZ - minZ)
        };
      }
    }

    if (hero === "bitcoin_bunker") {
      if (shot === "room_closeup") return { cx: 0.15, cy: 0.62, cz: -0.42, spanW: 1.85, spanH: 1.15, spanD: 1.1 };
      if (shot === "bunker_view") return { cx: 0.25, cy: -0.88, cz: -0.25, spanW: 2.25, spanH: 1.15, spanD: 1.0 };
      if (shot === "rooftop_view") return { cx: 0.65, cy: 1.88, cz: -0.22, spanW: 1.85, spanH: 0.95, spanD: 1.2 };
      return { cx: 0.12, cy: 0.25, cz: -0.28, spanW: 3.1, spanH: 3.05, spanD: 1.4 };
    }
    if (hero === "supersonic_jet") {
      if (shot === "macro_plate") return { cx: 0, cy: 0.5, cz: 0.62, spanW: 1.65, spanH: 0.85, spanD: 1.05 };
      return { cx: 0, cy: 0.45, cz: 0.0, spanW: 2.35, spanH: 0.95, spanD: 1.65 };
    }
    if (hero === "stingray_pond") {
      const hasFilter = Boolean(this.dioramaParts.filterGroup?.visible);
      return hasFilter
        ? { cx: 0.22, cy: 0.36, cz: -0.05, spanW: 2.85, spanH: 0.9, spanD: 1.45 }
        : { cx: -0.18, cy: 0.36, cz: -0.05, spanW: 2.25, spanH: 0.85, spanD: 1.45 };
    }
    if (hero === "rice_fish") return { cx: 0, cy: 0.35, cz: -0.45, spanW: 2.1, spanH: 1.1, spanD: 2.0 };
    if (hero === "fan_blades") return { cx: 0.05, cy: 0.65, cz: 0.08, spanW: 2.1, spanH: 1.15, spanD: 1.0 };
    if (hero === "ice_cream") return { cx: 0, cy: 0.58, cz: 0.08, spanW: 1.9, spanH: 1.1, spanD: 1.35 };
    if (hero === "arowana_fish" || hero === "betta_fish" || hero === "ornamental_fish" || hero === "catfish") {
      return { cx: 0, cy: 0.48, cz: 0, spanW: 2.25, spanH: 1.05, spanD: 1.35 };
    }
    return { cx: 0, cy: 0.48, cz: 0, spanW: 1.9, spanH: 1.0, spanD: 1.2 };
  }

  // ============================================================================
  // 6. PER-FRAME 60 FPS TIMELINE + ORGANIC CAMERA + EXPRESSIVE WORKER & PBR
  // ============================================================================
  renderFrame(sceneData, topicText, tSec, sceneElapsedSec = 1.0, voiceEnergy = 0, sceneDurationSec = 4.6, visemeState = null, renderOpts = null) {
    const cleanCinematic = Boolean(renderOpts?.cleanCinematic ?? this.cleanCinematicMode ?? false);
    const visual = sceneData?.visual || {};
    const phase = sceneData?.phase || "HOOK";
    const sceneNum = sceneData?.sceneNumber || 1;
    const hero = visual.heroObject || "custom_stage";
    const skyMode = visual.stage3d?.skyMode || "day";
    const creativeSpecInput = sceneData?.creativeSpec || visual.stage3d?.creativeSpec || null;
    const isCreativeWorldMode = hero === "creative_world" || Boolean(creativeSpecInput) || hero === "rice_fish";
    const creativeWorldId =
      hero === "rice_fish"
        ? "rice_field"
        : creativeSpecInput?.concept?.environmentCategory ||
          visual.stage3d?.creativeWorldId ||
          String(topicText || "world").trim().toLowerCase().slice(0, 48);
    const worldKey = isCreativeWorldMode
      ? `creative::${creativeWorldId}::${creativeSpecInput?.artDirection?.id || visual.stage3d?.artDirection || "std"}`
      : hero === "custom_stage"
        ? `custom::${topicText}::${sceneNum}::${skyMode}`
        : `${hero}::${visual.setting || "std"}::${skyMode}::${visual.solutionVisual || "none"}::${visual.problemVisual || "none"}`;

    this.buildDiorama(worldKey, sceneData, topicText);

    // Evaluate Post-Phase-6 Creative World Natural Action, Progressive Construction & Living Behaviors!
    let creativeActionFrame = null;
    let creativeConstructionTelemetry = null;
    let creativeBehaviorTelemetry = null;
    if (isCreativeWorldMode && this.creativeWorld) {
      const cwSpec = this.creativeWorld.spec;
      const stages = cwSpec?.motionPlan?.stages || [];
      const rawStageIdx = Number.isInteger(sceneData?.creativeStageIndex)
        ? sceneData.creativeStageIndex
        : Number.isInteger(visual.stage3d?.creativeStageIndex)
          ? visual.stage3d.creativeStageIndex
          : Math.min(Math.max(0, stages.length - 1), Math.max(0, sceneNum - 1));
      const activeStage = stages[rawStageIdx] || stages[0] || { action: "walk_inspect_structure" };
      const stageAction =
        sceneData?.creativeAction ||
        visual.stage3d?.creativeAction ||
        activeStage.action ||
        "walk_inspect_structure";
      const effDurCw = Math.max(1.6, Number(sceneDurationSec || activeStage.durationSec) || 3.2);
      const stageP = Math.max(0, Math.min(1, Math.max(0, sceneElapsedSec) / effDurCw));
      const isProg =
        sceneData?.progressiveConstruction !== undefined
          ? Boolean(sceneData.progressiveConstruction)
          : visual.stage3d?.progressiveConstruction !== undefined
            ? Boolean(visual.stage3d.progressiveConstruction)
            : Boolean(cwSpec?.motionPlan?.isProgressiveConstruction);

      creativeActionFrame = evaluateNaturalActionFrame({
        actionType: stageAction,
        stageProgress: stageP,
        tSec,
        spec: cwSpec
      });
      creativeConstructionTelemetry = updateProgressiveConstructionState({
        handles: this.creativeWorld,
        category: cwSpec?.concept?.environmentCategory || "koi_pond",
        isProgressiveConstruction: isProg,
        stageIndex: rawStageIdx,
        stageProgress: stageP,
        actionFrame: creativeActionFrame,
        tSec
      });
      creativeBehaviorTelemetry = updateLivingEnvironmentBehavior({
        handles: this.creativeWorld,
        tSec,
        actionFrame: creativeActionFrame,
        constructionTelemetry: creativeConstructionTelemetry
      });
    }

    // Resolve Character Consistency Lock & AI Motion Intelligence timeline for this frame
    const charLock =
      sceneData?.animationPlan?.characterIdentity ||
      buildCharacterConsistencyLock({ characterId: "ipul_worker", renderMode: "classic_3d", topic: topicText });
    const motionPlan =
      sceneData?.animationPlan?.motionInstructions || planSceneMotionIntelligence(sceneData);
    const effSceneDur = Math.max(1.6, Number(sceneDurationSec || sceneData?.animationPlan?.durationSec) || 4.6);
    const normSceneP = Math.max(0, Math.min(1, Math.max(0, sceneElapsedSec) / effSceneDur));
    const motionState = evaluateMotionTimeline(motionPlan, normSceneP);
    const activity = motionState.activity;
    const dialogueActingPlan =
      sceneData?.motionOverrides || !motionPlan?.dialogueActingPlan
        ? buildDialogueActingPlan(sceneData, { activity, sceneIndex: Math.max(0, sceneNum - 1) })
        : motionPlan.dialogueActingPlan;
    const actingFrame = evaluateDialogueActingFrame(dialogueActingPlan, {
      normSceneP,
      tSec,
      voiceEnergy: Math.max(0, Math.min(1, Number(voiceEnergy) || 0)),
      ikActiveSides: {
        left: activity === "lift_two_hands" || activity === "push_slide",
        right:
          activity === "pickup_drink" ||
          activity === "pickup_inspect" ||
          activity === "lift_two_hands" ||
          activity === "push_slide" ||
          activity === "drop_release" ||
          activity === "character_handoff"
      }
    });

    // Enforce Character Consistency Lock materials on Ipul across all scenes (including sculpted headSkinMat & eyelids!)
    if (this.worker?.materials && charLock?.appearance) {
      const app = charLock.appearance;
      if (app.skinColor) {
        this.worker.materials.skinMat.color.set(app.skinColor);
        if (this.worker.materials.headSkinMat?.color) this.worker.materials.headSkinMat.color.set(app.skinColor);
        if (this.worker.materials.eyelidMat?.color) {
          this.worker.materials.eyelidMat.color.set(app.skinColor);
          this.worker.materials.eyelidMat.emissive?.set?.(app.skinColor);
        }
      }
      if (app.hoodieColor) this.worker.materials.hoodieMat.color.set(app.hoodieColor);
      if (app.hoodieTrimColor) this.worker.materials.hoodieDarkMat.color.set(app.hoodieTrimColor);
      if (app.pantsColor) this.worker.materials.pantsMat.color.set(app.pantsColor);
      if (app.shoeColor) this.worker.materials.shoeMat.color.set(app.shoeColor);
    }

    // Identify interactive 3D prop (if this scene performs hand-object or physics interaction)
    let interactiveNodeIdx = -1;
    const isMultiChar = isMultiCharacterActivity(activity);
    const isInteractiveActivity =
      activity === "pickup_drink" ||
      activity === "pickup_inspect" ||
      activity === "lift_two_hands" ||
      activity === "push_slide" ||
      activity === "drop_release" ||
      activity === "character_handoff";
    if (isInteractiveActivity && this.customNodes.length > 0) {
      const hintedIdx = sceneData?.animationPlan?.objectInteraction?.targetIndex ?? -1;
      if (hintedIdx >= 0 && this.customNodes[hintedIdx] && !this.customNodes[hintedIdx].isFish) {
        interactiveNodeIdx = hintedIdx;
      } else {
        interactiveNodeIdx = this.customNodes.findIndex(
          (n) => !n.isFish && n.kind !== "spotlight_cone" && n.kind !== "callout_pin" && n.kind !== "sound_rings"
        );
      }
    }
    const interactiveNode = interactiveNodeIdx >= 0 ? this.customNodes[interactiveNodeIdx] : null;

    // 1. AUTO-FRAMED CINEMATIC CAMERA INTELLIGENCE (WITH TRACKING, FOV & CONTRASTING SHOTS)
    const u3d = this.engineUpgrades || {};
    const camDyn = Math.max(0.8, Math.min(2.2, Number(u3d.cameraDynamicLevel) || 1.0));
    const motionMul = Math.max(0.8, Math.min(2.2, Number(u3d.motionIntensity) || 1.0));
    const workerEnergy = Math.max(0.8, Math.min(2.0, Number(u3d.workerIdleEnergy) || 1.0));
    const rawShot = visual.stage3d?.cameraShot || sceneData?.animationPlan?.cameraDirection?.shotType || "wide_establishing";
    const shot =
      cleanCinematic && rawShot === "disaster_shake"
        ? "medium_shot"
        : cleanCinematic && rawShot === "low_angle_hazard"
          ? "side_inspection"
          : rawShot;
    const envType = visual.stage3d?.environment || "wood_desk";
    const shakeDecay =
      !cleanCinematic &&
      (phase === "TAPI" || shot === "low_angle_hazard" || shot === "disaster_shake") &&
      sceneElapsedSec < 0.9
        ? Math.pow(1 - sceneElapsedSec / 0.9, 1.4)
        : 0;
    const shakeX = shakeDecay > 0 ? Math.sin(tSec * 52) * 0.085 * camDyn * shakeDecay : 0;
    const shakeY = shakeDecay > 0 ? Math.cos(tSec * 44) * 0.055 * camDyn * shakeDecay : 0;
    const swayScale = cleanCinematic ? 0.42 : 1.0;

    const organicAz =
      (Math.sin(tSec * 0.67) * 0.022 + Math.sin(tSec * 1.43 + 1.1) * 0.009) * camDyn * swayScale;
    const organicElev =
      (Math.cos(tSec * 0.53 + 0.4) * 0.014 + Math.sin(tSec * 1.19 + 2.2) * 0.006) * camDyn * swayScale;
    const organicMicroX = Math.sin(tSec * 0.89 + 0.7) * 0.018 * camDyn * swayScale;
    const organicMicroY = Math.cos(tSec * 1.13 + 0.3) * 0.014 * camDyn * swayScale;

    const targetFov =
      shot === "extreme_closeup" ? 36 : shot === "closeup_drama" ? 42 : shot === "medium_shot" ? 46 : 50;
    if (Math.abs((this.camera.fov || 50) - targetFov) > 0.25) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix?.();
    }

    const bounds = this.computeActiveBounds(visual, hero, envType, shot);
    const camStageFloorY = getEnvironmentFloorY(envType, shot);
    const includeCharacterFrame = hero === "custom_stage" && envType !== "house_bunker";
    const effSpanW = includeCharacterFrame
      ? Math.max(bounds.spanW, isMultiChar ? 2.15 : 1.50)
      : bounds.spanW;
    const effSpanH = includeCharacterFrame
      ? Math.max(bounds.spanH, 1.66)
      : bounds.spanH;
    const vFovRad = (targetFov * Math.PI) / 180;
    const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * (this.width / this.height));
    const distX = (effSpanW * 0.5) / (Math.tan(hFovRad / 2) * 0.78);
    const distY = (effSpanH * 0.5) / (Math.tan(vFovRad / 2) * 0.56);
    let dist = Math.max(2.15, distX, distY, bounds.spanD * 0.65 + 1.35);

    let az = 0.22;
    let elev = 0.44;
    let lookBiasY = 0;
    let shotRollBias = 0;
    const clampedElapsed = Math.max(0, sceneElapsedSec);
    const dollyProgress = easeInOutCubic(Math.min(1, clampedElapsed / 3.8));
    let pushFactor = 1.0 - dollyProgress * Math.min(0.16, 0.095 * camDyn);
    const extraCamOrbit = camDyn > 1.02 ? Math.sin(tSec * 0.65 * camDyn) * 0.14 * (camDyn - 0.85) : 0;
    const extraCamElev = camDyn > 1.02 ? Math.cos(tSec * 0.5 * camDyn) * 0.04 * (camDyn - 0.85) : 0;

    if (shot === "wide_establishing") {
      az = 0.62 - dollyProgress * 0.32 + extraCamOrbit + organicAz;
      elev = 0.54 - dollyProgress * 0.06 + extraCamElev + organicElev;
      dist *= 1.34;
      pushFactor = 1.02 - dollyProgress * 0.06;
    } else if (shot === "medium_shot") {
      az = 0.26 - dollyProgress * 0.16 + extraCamOrbit * 0.6 + organicAz;
      elev = 0.27 + extraCamElev + organicElev;
      dist *= 0.98;
      pushFactor = 1.0 - dollyProgress * 0.10;
    } else if (shot === "tracking_shot") {
      az = 0.24 + Math.sin(normSceneP * Math.PI) * 0.18 + organicAz;
      elev = 0.24 + extraCamElev + organicElev;
      dist *= 0.95;
      pushFactor = 1.0 - dollyProgress * 0.08;
    } else if (shot === "extreme_closeup") {
      const macroP = easeOutCubic(Math.min(1, clampedElapsed / 2.0));
      az = 0.18 - macroP * 0.14 + organicAz * 0.6;
      elev = 0.22 + organicElev * 0.5;
      dist *= 0.66;
      pushFactor = 1.0 - macroP * 0.14;
      lookBiasY = 0.06;
    } else if (shot === "closeup_drama") {
      const rush = easeOutCubic(Math.min(1, clampedElapsed / 2.2));
      az = -0.34 + Math.sin(tSec * 0.72 * camDyn) * 0.07 + extraCamOrbit * 0.6 + organicAz;
      elev = 0.21 + extraCamElev + organicElev;
      dist *= 0.74;
      pushFactor = 1.0 - rush * 0.18;
      shotRollBias = 0.032;
    } else if (shot === "low_angle_hazard") {
      const surge = easeOutCubic(Math.min(1, clampedElapsed / 1.9));
      az = -0.52 + surge * 0.18 + extraCamOrbit * 0.5 + organicAz;
      elev = 0.075 + Math.sin(tSec * 1.8) * 0.018 + organicElev * 0.5;
      dist *= 0.82;
      pushFactor = 1.0 - surge * 0.2;
      lookBiasY = 0.12;
      shotRollBias = -0.028;
    } else if (shot === "orbit_inspect") {
      const orbitP = easeInOutCubic(Math.min(1, clampedElapsed / 4.2));
      az = -0.62 + orbitP * 1.22 + Math.sin(tSec * 0.4) * 0.04 + organicAz;
      elev = 0.31 + Math.sin(orbitP * Math.PI) * 0.06 + extraCamElev + organicElev;
      dist *= 0.96;
      pushFactor = 1.0 - orbitP * 0.08;
    } else if (shot === "hero_climax_push") {
      const riseP = easeInOutCubic(Math.min(1, clampedElapsed / 3.6));
      az = 0.42 - riseP * 0.62 + extraCamOrbit * 0.6 + organicAz;
      elev = 0.11 + riseP * 0.24 + extraCamElev + organicElev;
      dist *= 1.04;
      pushFactor = 1.02 - riseP * 0.22;
      lookBiasY = 0.08;
    } else if (shot === "isometric_cutaway") {
      az = 0.52 + Math.sin(tSec * 0.45 * camDyn) * 0.08 * camDyn + extraCamOrbit + organicAz;
      elev = 0.56 + extraCamElev + organicElev;
      dist *= 1.12;
    } else if (shot === "side_inspection") {
      az = -0.66 + Math.cos(tSec * 0.5 * camDyn) * 0.09 * camDyn + extraCamOrbit + organicAz;
      elev = 0.28 + extraCamElev + organicElev;
      dist *= 0.92;
    } else if (shot === "corridor_view") {
      az = Math.sin(tSec * 0.5 * camDyn) * 0.12 * camDyn + extraCamOrbit + organicAz;
      elev = 0.26 + extraCamElev + organicElev;
      dist *= 1.04;
    } else if (shot === "hero_low") {
      az = Math.sin(tSec * 0.55 * camDyn) * 0.32 * camDyn + extraCamOrbit + organicAz;
      elev = 0.12 + extraCamElev + organicElev;
      dist *= 0.88;
      lookBiasY = 0.08;
    } else if (shot === "disaster_shake") {
      const surge = easeOutCubic(Math.min(1, clampedElapsed / 1.8));
      az = 0.28 - surge * 0.14 + extraCamOrbit * 0.7 + organicAz;
      elev = 0.2 + extraCamElev + organicElev;
      dist *= 0.82;
      pushFactor = 1.0 - surge * 0.16;
      shotRollBias = 0.025;
    } else if (shot === "room_closeup" || shot === "bunker_view") {
      az = 0.18 + Math.sin(tSec * 0.4 * camDyn) * 0.08 * camDyn + extraCamOrbit + organicAz;
      elev = 0.15 + extraCamElev + organicElev;
      dist *= 1.08;
    } else if (shot === "rooftop_view") {
      az = 0.38 + Math.sin(tSec * 0.35 * camDyn) * 0.08 * camDyn + extraCamOrbit + organicAz;
      elev = 0.48 + extraCamElev + organicElev;
      dist *= 1.18;
    } else if (shot === "full_cross_section") {
      az = Math.sin(tSec * 0.35 * camDyn) * 0.08 * camDyn + extraCamOrbit + organicAz;
      elev = 0.13 + extraCamElev + organicElev;
      dist *= 1.24;
    } else if (shot === "macro_plate") {
      az = 0.16 + Math.sin(tSec * 0.55 * camDyn) * 0.08 * camDyn + extraCamOrbit + organicAz;
      elev = 0.48 + extraCamElev + organicElev;
      dist *= 0.86;
    } else {
      az = 0.24 + Math.sin(tSec * 0.48 * camDyn) * 0.08 * camDyn + extraCamOrbit + organicAz;
      elev = 0.25 + extraCamElev + organicElev;
      dist *= 0.88;
    }

    // Phase 2A Framing Guards:
    // 1. On push_slide, never shoot behind the back of the character's head — keep front-three-quarter angle!
    if (activity === "push_slide") {
      az = Math.max(-0.08, Math.min(0.45, az < 0 ? 0.26 + organicAz : az));
      elev = Math.max(0.20, Math.min(0.36, elev));
      dist = Math.max(dist, 3.55);
    }
    // 2. On multi-character social scenes, ensure clean two-shot framing showing both characters head-to-shoe!
    if (isMultiChar) {
      az = Math.max(-0.22, Math.min(0.22, az * 0.35 + organicAz));
      elev = Math.max(0.18, Math.min(0.28, elev));
      dist = Math.max(dist, 4.10);
    }
    // 3. On custom_stage scenes with standing humanoid actor, prevent top-of-head cropping across all camera shots!
    if (includeCharacterFrame && shot !== "extreme_closeup") {
      dist = Math.max(dist, 3.45);
    }

    // Phase 5: Intelligent Cinematic Storytelling Camera Director (dolly/tracking/pan/tilt/controlled zoom + Maou safe-zone framing!)
    const directorMovement =
      sceneData?.cameraOverrides?.movement && sceneData.cameraOverrides.movement !== "auto"
        ? sceneData.cameraOverrides.movement
        : sceneData?.cameraDirection?.movement ||
          (shot === "tracking_shot"
            ? "tracking_follow"
            : shot === "closeup_drama" || shot === "extreme_closeup"
              ? "controlled_zoom"
              : shot === "orbit_inspect"
                ? "orbit_showcase"
                : shot === "hero_climax_push"
                  ? "tilt_up"
                  : shot === "wide_establishing"
                    ? "pan_reveal"
                    : "dolly_in");
    const camDirector = evaluateCinematicDirectorCamera({
      shot,
      movement: directorMovement,
      normSceneP,
      presenterPlacement: sceneData?.presenter?.visible === false ? "hidden" : sceneData?.presenter?.placement || "none",
      aspectRatio: this.width / Math.max(1, this.height),
      baseFov: targetFov
    });
    const maouNarrative = directMaouNarrativeRole(sceneData, Math.max(0, sceneNum - 1), 4);
    az = Math.max(-0.78, Math.min(0.78, az + camDirector.azDelta * 0.42));
    elev = Math.max(0.06, Math.min(0.72, elev + camDirector.elevDelta * 0.45));
    dist *= camDirector.distFactor;
    if (Math.abs((this.camera.fov || targetFov) - camDirector.fov) > 0.15) {
      this.camera.fov = camDirector.fov;
      this.camera.updateProjectionMatrix?.();
    }

    const activeDist = Math.max(2.65, dist * pushFactor * 1.06);
    const horizDist = activeDist * Math.cos(elev);
    const camCenterX = (isMultiChar ? 0.0 : bounds.cx) + camDirector.lookOffsetX;
    const camCenterY =
      (includeCharacterFrame
        ? Math.max(camStageFloorY + 0.78, bounds.cy)
        : isMultiChar
          ? Math.max(0.76, bounds.cy)
          : bounds.cy) + camDirector.lookOffsetY;
    const camCenterZ = isMultiChar ? -0.24 : bounds.cz;
    const camX = camCenterX + Math.sin(az) * horizDist + shakeX + organicMicroX;
    const camY = camCenterY + Math.sin(elev) * activeDist + shakeY + organicMicroY;
    const camZ = camCenterZ + Math.cos(az) * horizDist;

    // Look slightly above center so the 3D subject settles cleanly in the open middle stage, clear of top HUD & bottom subtitles
    const lookYOffset = includeCharacterFrame
      ? Math.min(0.14, Math.max(0.04, lookBiasY * 0.6))
      : Math.min(0.28, Math.max(0.06, bounds.spanH * 0.08)) + lookBiasY;
    this.camPosGoal.set(camX, camY, camZ);
    this.camLookGoal.set(camCenterX + organicMicroX * 0.35, camCenterY + lookYOffset + organicMicroY * 0.35, camCenterZ);

    const curCamSceneKey = `${worldKey}::${sceneNum}::${shot}`;
    if (this.lastCamSceneKey !== curCamSceneKey) {
      const sameTopicSession = this._lastCamTopicText === topicText;
      const hadPreviousShot = Boolean(this.lastCamSceneKey) && sameTopicSession;
      this.lastCamSceneKey = curCamSceneKey;
      this._lastCamTopicText = topicText;
      if (hadPreviousShot && sceneElapsedSec < 0.65) {
        this.camTransitionFromPos = this.camera.position.clone();
        this.camTransitionFromLook = this.cameraTarget.clone();
        this.camTransitionStartSec = sceneElapsedSec;
      } else {
        this.camTransitionFromPos = null;
        this.camTransitionFromLook = null;
        this.camera.position.copy(this.camPosGoal);
        this.cameraTarget.copy(this.camLookGoal);
      }
    }

    if (this.camTransitionFromPos && sceneElapsedSec < 0.65) {
      const transU = easeOutCubic(Math.min(1, Math.max(0, (sceneElapsedSec - this.camTransitionStartSec) / 0.58)));
      this.camera.position.lerpVectors(this.camTransitionFromPos, this.camPosGoal, transU);
      this.cameraTarget.lerpVectors(this.camTransitionFromLook, this.camLookGoal, transU);
      if (transU >= 0.999) {
        this.camTransitionFromPos = null;
        this.camTransitionFromLook = null;
      }
    } else {
      const camDamp = 1 - Math.exp(-0.24 * (0.85 + camDyn * 0.2));
      this.camera.position.lerp(this.camPosGoal, camDamp);
      this.cameraTarget.lerp(this.camLookGoal, camDamp);
    }
    this.camera.lookAt(this.cameraTarget);
    const subtleRoll =
      shotRollBias +
      (phase === "TAPI" ? Math.sin(tSec * 3.8) * 0.018 : Math.sin(tSec * 0.78) * 0.006) * camDyn;
    this.camera.rotation.z += subtleRoll;

    // 2. OPEN UNDERGROUND BUNKER CUTAWAY & ROOF VISIBILITY + ANIMATE "IPUL"
    if ((visual.stage3d?.environment === "house_bunker" || hero === "bitcoin_bunker") && this.dioramaGroup) {
      let cutawayReady = this.dioramaGroup.children.some((c) => c.name === "__maouBunkerCutawayMarker");
      if (!cutawayReady) {
        const marker = new THREE.Group();
        marker.name = "__maouBunkerCutawayMarker";
        this.dioramaGroup.add(marker);
        let soilMat = null;
        const roofs = [];
        const wp = new THREE.Vector3();
        if (typeof this.dioramaGroup.updateMatrixWorld === "function") {
          this.dioramaGroup.updateMatrixWorld(true);
        }
        this.dioramaGroup.traverse((ch) => {
          if (!ch?.isMesh || !ch.geometry?.parameters) return;
          const gp = ch.geometry.parameters;
          if (typeof ch.getWorldPosition === "function") ch.getWorldPosition(wp);
          else wp.copy(ch.position);
          // Solid front soil cube (8.6 x 2 x 5.2 at z=-0.6) buried the underground concrete bunker; open the front mouth
          if ((gp.width || 0) >= 8.0 && (gp.height || 0) >= 1.8 && wp.y < -0.45) {
            ch.visible = false;
            soilMat = ch.material;
          } else if (
            ch.geometry.type === "CylinderGeometry" &&
            Math.abs(wp.x) < 1.85 &&
            wp.z > 0.25 &&
            wp.y > -0.25 &&
            wp.y < 0.08
          ) {
            ch.visible = false;
          } else if (Math.abs(ch.rotation?.z || 0) > 0.35 && wp.y > 1.45 && (gp.depth || 0) > 2.0) {
            roofs.push({ mesh: ch, origZ: ch.position.z });
          }
        });
        if (soilMat) {
          const leftSoil = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.56, 4.4), soilMat);
          leftSoil.position.set(-3.02, -0.82, -0.6);
          const rightSoil = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.56, 4.4), soilMat);
          rightSoil.position.set(3.02, -0.82, -0.6);
          const backSoil = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.56, 0.5), soilMat);
          backSoil.position.set(0, -0.82, -1.58);
          const baseSoil = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.52, 4.8), soilMat);
          baseSoil.position.set(0, -1.80, -0.6);
          this.dioramaGroup.add(leftSoil, rightSoil, backSoil, baseSoil);
        }
        if (typeof THREE.PointLight === "function") {
          const bunkerFill = new THREE.PointLight(0xfef3c7, 0.95, 5.5);
          bunkerFill.position.set(0, -0.42, 0.85);
          this.dioramaGroup.add(bunkerFill);
        }
        this.dioramaGroup.userData.roofSlopes = roofs;
      }
      const showFullRoof = shot === "rooftop_view";
      for (const rf of this.dioramaGroup.userData.roofSlopes || []) {
        rf.mesh.scale.set(1, 1, showFullRoof ? 1 : 0.70);
        rf.mesh.position.z = showFullRoof ? rf.origZ : rf.origZ - 0.36;
      }
    }

    const wk = this.worker;
    const action =
      visual.workerAction ||
      (phase === "TAPI" ? "panic" : phase === "CLIMAX" ? "celebrate" : phase === "JADI" ? "point_explain" : "inspect");
    // STAGE 1: Clean 25-bone rest reset (guarantees zero stale transforms from previous frame/scene!)
    wk.root.scale.setScalar(1);
    wk.root.rotation.set(0, 0, 0);
    if (wk.skeletonBundle) {
      resetHumanoidSkeletonToRestPose(wk.skeletonBundle);
    } else {
      if (wk.leftLeg) wk.leftLeg.rotation.set(0, 0, 0);
      if (wk.rightLeg) wk.rightLeg.rotation.set(0, 0, 0);
      if (wk.leftKnee) wk.leftKnee.rotation.set(0, 0, 0);
      if (wk.rightKnee) wk.rightKnee.rotation.set(0, 0, 0);
      if (wk.leftAnkle) wk.leftAnkle.rotation.set(0, 0, 0);
      if (wk.rightAnkle) wk.rightAnkle.rotation.set(0, 0, 0);
      if (wk.leftHand) wk.leftHand.rotation.set(0, 0, 0);
      if (wk.rightHand) wk.rightHand.rotation.set(0, 0, 0);
    }

    // Exact calibrated floor Y for active environment (FIXES Phase 1 wkBaseY=-0.32 sinking bug!)
    const stageFloorY = getEnvironmentFloorY(envType, shot);
    const BASE_HIPS_Y = wk.baseHipsY || 0.596;
    const THIGH_LEN = wk.thighLen || 0.285;
    const SHIN_LEN = wk.shinLen || 0.285;
    const SOLE_OFF = wk.soleOffset || 0.026;
    const UPPER_ARM_LEN = wk.upperArmLen || 0.24;
    const LOWER_ARM_LEN = wk.lowerArmLen || 0.25;
    const wkMetrics = { baseHipsY: BASE_HIPS_Y, thighLen: THIGH_LEN, shinLen: SHIN_LEN, soleOffset: SOLE_OFF };

    let wkBaseX = 0;
    let wkBaseY = stageFloorY;
    let wkBaseZ = -0.64;
    if (visual.stage3d?.environment === "house_bunker" || hero === "bitcoin_bunker") {
      if (shot === "bunker_view" || shot === "full_cross_section") {
        wkBaseX = -0.92;
        wkBaseY = -1.41;
        wkBaseZ = -0.25;
        wk.root.scale.setScalar(0.82);
      } else {
        wkBaseX = -0.25;
        wkBaseY = 0.0;
        wkBaseZ = -0.58;
      }
    } else if (hero === "supersonic_jet") {
      wkBaseX = 1.15;
      wkBaseY = 0.0;
      wkBaseZ = -0.55;
    }
    if (this.worker.capingHat.visible) {
      wkBaseX = -0.55;
      wkBaseY = stageFloorY;
      wkBaseZ = 0.25;
    }

    wk.flameTip.visible = action === "heat";
    wk.basketRim.visible = action === "long_net" || this.worker.capingHat.visible;
    wk.hips.position.y = BASE_HIPS_Y;

    const wkAmp = workerEnergy * Math.sqrt(motionMul);
    const idleBreath = Math.sin(tSec * 3.1 * workerEnergy) * 0.018 * wkAmp;
    const anticipationSway = Math.sin(tSec * 1.9 * workerEnergy) * 0.09 * wkAmp;
    const vEnergy = Math.max(0, Math.min(1, Number(voiceEnergy) || 0));
    let stretchY = 1.0;
    let wkRecoilZ = 0;
    let wkPoseProfile = "jadi_solution";
    let fingerCurlRight = motionState.fingerCurl ?? 0.25;
    let fingerCurlLeft = 0.25;
    let ikReachedTarget = false;
    let ikLeftReached = false;
    let ikRightReached = false;
    let usedClavicleIk = false;
    let allowAirborne = false;
    let weightLeanComp = 0;
    let gazeTargetWorld = interactiveNode
      ? [interactiveNode.baseX, interactiveNode.baseY, interactiveNode.baseZ]
      : [bounds.cx, bounds.cy + 0.15, bounds.cz];

    // STAGE 6 & 7 helper: Heel + Toe world-space floor contact clamp + GPU skeleton.update()!
    const clampRigFeetToFloor = (rig, floorY, airborneAllowed = false) =>
      finalizeSkinnedRigGroundAndDeformation(THREE, rig, floorY, airborneAllowed);

    // Hide partner rig by default; dynamically enabled ONLY when isMultiChar === true!
    const partnerRig = this.partnerWorker;
    if (partnerRig) {
      partnerRig.root.visible = Boolean(isMultiChar);
      partnerRig.root.scale.setScalar(1);
      partnerRig.root.rotation.set(0, 0, 0);
      if (partnerRig.skeletonBundle) {
        resetHumanoidSkeletonToRestPose(partnerRig.skeletonBundle);
      } else {
        partnerRig.hips.position.y = partnerRig.baseHipsY || BASE_HIPS_Y;
        partnerRig.hips.rotation.set(0, 0, 0);
      }
      partnerRig.toolGroup.visible = false;
    }

    let partnerPoseProfile = "inactive";
    let partnerFootMetrics = null;
    let partnerIkLeftReached = false;
    let partnerIkRightReached = false;
    let partnerFingerCurlLeft = 0.22;
    let partnerFingerCurlRight = 0.22;
    const partnerLeftHandWorldVec = new THREE.Vector3();
    const partnerRightHandWorldVec = new THREE.Vector3();
    let handoffOwner = "ipul_worker";

    // Phase 1 + PART E: Shot-Aware Continuity & Framerate-Independent Animation State Blending!
    const frameDtSec = Number.isFinite(this._lastAnimTSec) ? tSec - this._lastAnimTSec : 0;
    this._lastAnimTSec = tSec;
    const isContinuousFrame = frameDtSec > 0 && frameDtSec <= 0.35;
    const shotKey = `${sceneNum}::${creativeActionFrame?.actionType || activity}::${worldKey}`;
    const isHardCut =
      this._lastShotKey !== undefined &&
      this._lastShotKey !== shotKey &&
      sceneElapsedSec < 0.08;
    const rawTransType = String(sceneData?.transition?.type || "").toLowerCase();
    const shotTransitionType = isHardCut
      ? rawTransType === "fade" || rawTransType === "cross_fade"
        ? "cross_fade"
        : rawTransType === "match" || rawTransType === "match_cut"
          ? "match_cut"
          : "intentional_hard_cut"
      : "continuous_action_shot";
    this._lastShotKey = shotKey;
    if (isHardCut) {
      wk._lastCanonicalPose = null;
    }

    const stateTransitionKey = `${activity}:${motionState.stepId}:${action}:${phase}`;
    if (stateTransitionKey !== this._lastAnimStateKey || isHardCut) {
      this._lastAnimStateKey = stateTransitionKey;
      this._stateBlendTimerSec = 0;
    } else if (isContinuousFrame) {
      this._stateBlendTimerSec = (this._stateBlendTimerSec || 0) + frameDtSec;
    } else {
      this._stateBlendTimerSec = 1.0;
    }
    const animBlendAlpha =
      isHardCut || !isContinuousFrame
        ? 1.0
        : computeTimeConsistentBlendAlpha(frameDtSec, (this._stateBlendTimerSec || 0) < 0.28 ? 0.14 : 0.055);

    let creativeHandToToolErrorM = 0;
    let creativeFullBodyIkInfo = null;

    if (isCreativeWorldMode && this.creativeWorld && creativeActionFrame) {
      // ======================================================================
      // POST-PHASE-6 + PART A/B/C: COORDINATED FULL-BODY REACH IK & GRIP SOLVER
      // ======================================================================
      wkPoseProfile = `creative_${creativeActionFrame.actionType}`;
      usedClavicleIk = creativeActionFrame.ikMode !== "none";
      const cwCat = this.creativeWorld.spec?.concept?.environmentCategory || "";
      const standingOnDeck = cwCat === "koi_pond" && creativeActionFrame.rootPos[0] > 1.15;
      wkBaseX = creativeActionFrame.rootPos[0];
      wkBaseY = standingOnDeck ? 0.14 : 0.0;
      wkBaseZ = creativeActionFrame.rootPos[2];
      wk.root.rotation.y = creativeActionFrame.yaw;
      wk.toolGroup.visible = false;

      if (creativeActionFrame.isWalking) {
        const walkClip = evaluateHumanoidClip("walk", {
          tSec: creativeActionFrame.walkCyclePhase * 0.28,
          stride: 0.72 * Math.max(0.15, creativeActionFrame.walkBlend ?? 1.0),
          metrics: wkMetrics
        });
        applyCanonicalPoseToSkinnedRig(wk, walkClip, { blendAlpha: animBlendAlpha });
      } else {
        const workClip = evaluateHumanoidClip("reach", {
          tSec,
          crouchFactor: Math.max(0, Math.min(1, creativeActionFrame.crouchDepth * 4.5)),
          metrics: wkMetrics
        });
        applyCanonicalPoseToSkinnedRig(wk, workClip, { blendAlpha: animBlendAlpha });
      }
      if (wk.spine) {
        wk.spine.rotation.x += creativeActionFrame.spineLeanX;
        wk.spine.rotation.y += creativeActionFrame.spineYaw;
      }
      wk.root.position.set(wkBaseX, wkBaseY, wkBaseZ);

      // Compute live world coordinates of fixed world mechanism (e.g. sluice gate handle) without EVER moving it!
      let liveFixedHandleWorld = creativeActionFrame.fixedMechanismAnchorWorld || null;
      if (creativeActionFrame.activeTool === "sluice_gate_handle" && this.creativeWorld.riceField?.sluiceHandleAnchor) {
        this.creativeWorld.root.updateMatrixWorld(true);
        const hv = new THREE.Vector3();
        this.creativeWorld.riceField.sluiceHandleAnchor.getWorldPosition(hv);
        liveFixedHandleWorld = [hv.x, hv.y, hv.z];
      }

      if (creativeActionFrame.ikMode !== "none" && (creativeActionFrame.rightHandWorld || creativeActionFrame.leftHandWorld)) {
        const rightTargetW =
          creativeActionFrame.activeTool === "sluice_gate_handle" &&
          (creativeActionFrame.attachmentState === "attached_single" || creativeActionFrame.dualHandState === "primary_hand_holding") &&
          liveFixedHandleWorld
            ? liveFixedHandleWorld
            : creativeActionFrame.rightHandWorld
              ? [
                  creativeActionFrame.rightHandWorld[0],
                  creativeActionFrame.rightHandWorld[1] + wkBaseY,
                  creativeActionFrame.rightHandWorld[2]
                ]
              : null;
        const leftTargetW = creativeActionFrame.leftHandWorld
          ? [
              creativeActionFrame.leftHandWorld[0],
              creativeActionFrame.leftHandWorld[1] + wkBaseY,
              creativeActionFrame.leftHandWorld[2]
            ]
          : null;

        creativeFullBodyIkInfo = solveFullBodyReachAndGripIK(THREE, wk, {
          toolName: creativeActionFrame.activeTool || "none",
          ikMode: creativeActionFrame.ikMode,
          rightPalmTargetWorld: rightTargetW,
          leftPalmTargetWorld: leftTargetW,
          desiredToolEuler: creativeActionFrame.toolRot || null,
          fixedMechanismAxisWorld: creativeActionFrame.fixedMechanismAxisWorld || null,
          dualHandState: creativeActionFrame.dualHandState || null,
          attachmentState: creativeActionFrame.attachmentState || "attached_single",
          upperLen: UPPER_ARM_LEN,
          lowerLen: LOWER_ARM_LEN,
          walkableBoundsXZ: creativeActionFrame.walkableBoundsXZ || null,
          floorY: wkBaseY,
          allowRootStep: !creativeActionFrame.footPlanted,
          footPlanted: Boolean(creativeActionFrame.footPlanted),
          ikBlendAlpha: isHardCut ? 1.0 : (creativeActionFrame.ikBlendAlpha ?? 1.0),
          objectMassKg: 2.2
        });

        // Preserve any grounded full-body root stance step inside walkable bounds!
        wkBaseX = wk.root.position.x;
        wkBaseZ = wk.root.position.z;
        ikLeftReached = Boolean(creativeFullBodyIkInfo.left?.reachedTarget);
        ikRightReached = Boolean(creativeFullBodyIkInfo.right?.reachedTarget);
        ikReachedTarget = Boolean(creativeFullBodyIkInfo.bothReached || ikRightReached);
      }
      fingerCurlLeft = creativeActionFrame.fingerCurlLeft;
      fingerCurlRight = creativeActionFrame.fingerCurlRight;
      gazeTargetWorld = creativeActionFrame.headTargetWorld || [0, 0.5, 0];
    } else if (isMultiChar && partnerRig) {
      // ======================================================================
      // MULTI-CHARACTER INTERACTION ENGINE (Dynamic characterRigCount = 2!)
      // Supports: character_conversation, character_handshake, character_handoff,
      //           character_argument, character_cooperation
      // ======================================================================
      wkPoseProfile = `multi_${activity}`;
      partnerPoseProfile = `partner_${activity}`;
      const partnerLock = sceneData?.animationPlan?.characters?.[1] || null;
      if (partnerLock?.appearance) {
        applyCharacterAppearanceToRig(partnerRig, partnerLock.appearance);
      }

      const stId = motionState.stepId;
      const su = motionState.smoothU;
      const pRole = motionPlan.partnerRole || { startOffset: [0.48, 0, -0.34], endOffset: [0.46, 0, -0.34] };
      const loco = motionPlan.locomotion || { startOffset: [-0.48, 0, -0.34], endOffset: [-0.46, 0, -0.34] };

      const approachU = Math.min(1, normSceneP / 0.28);
      let posA = [
        loco.startOffset[0] + (loco.endOffset[0] - loco.startOffset[0]) * approachU,
        stageFloorY,
        loco.startOffset[2] + (loco.endOffset[2] - loco.startOffset[2]) * approachU
      ];
      let posB = [
        pRole.startOffset[0] + (pRole.endOffset[0] - pRole.startOffset[0]) * approachU,
        stageFloorY,
        pRole.startOffset[2] + (pRole.endOffset[2] - pRole.startOffset[2]) * approachU
      ];

      // Enforce inter-character collision & personal-space separation (>= 0.84m)
      const spaced = resolveMultiCharacterSpacing(posA, posB, activity === "character_handshake" ? 0.82 : 0.88);
      posA = spaced.posA;
      posB = spaced.posB;

      wkBaseX = posA[0];
      wkBaseZ = posA[2];
      wk.root.position.set(wkBaseX, stageFloorY, wkBaseZ);
      partnerRig.root.position.set(posB[0], stageFloorY, posB[2]);

      // Face each other at natural 3/4 front-facing yaw so BOTH faces stay visible to camera!
      const isCoop = activity === "character_cooperation";
      wk.root.rotation.y = isCoop ? 0.42 : 1.08;
      partnerRig.root.rotation.y = isCoop ? -0.42 : -1.08;

      // Subtle weight-shift stance legs for both characters
      if (wk.leftLeg) wk.leftLeg.rotation.x = -0.05;
      if (wk.leftKnee) wk.leftKnee.rotation.x = 0.08;
      if (partnerRig.rightLeg) partnerRig.rightLeg.rotation.x = -0.05;
      if (partnerRig.rightKnee) partnerRig.rightKnee.rotation.x = 0.08;

      wk.hips.position.y = computeFootPlantedHipY({ thighLen: THIGH_LEN, shinLen: SHIN_LEN, soleOffset: SOLE_OFF, leftLeg: { hipRotX: -0.05, kneeRotX: 0.08 }, rightLeg: { hipRotX: 0, kneeRotX: 0 } });
      partnerRig.hips.position.y = computeFootPlantedHipY({ thighLen: THIGH_LEN, shinLen: SHIN_LEN, soleOffset: SOLE_OFF, leftLeg: { hipRotX: 0, kneeRotX: 0 }, rightLeg: { hipRotX: -0.05, kneeRotX: 0.08 } });

      // Eye-contact gaze between characters
      gazeTargetWorld = [posB[0], stageFloorY + 1.24, posB[2]];

      if (activity === "character_handoff") {
        const objPos = interactiveNode
          ? [interactiveNode.baseX, interactiveNode.baseY, interactiveNode.baseZ]
          : [0.0, stageFloorY + 0.12, -0.08];
        const midHandoff = [(posA[0] + posB[0]) * 0.5, stageFloorY + 0.84, (posA[2] + posB[2]) * 0.5 + 0.14];
        const partnerHold = [posB[0] - 0.16, stageFloorY + 0.82, posB[2] + 0.22];

        let targetA = [objPos[0], Math.max(stageFloorY + 0.20, objPos[1]), objPos[2]];
        let targetB = [posB[0] - 0.22, stageFloorY + 0.72, posB[2] + 0.14];

        if (stId === "greet_pickup") {
          handoffOwner = "ipul_worker";
          const reachU = easeInOutCubic(su);
          const pickCrouch = Math.sin(Math.min(1, reachU) * Math.PI * 0.72);
          const pHip = -0.82 * pickCrouch;
          const pKnee = 1.46 * pickCrouch;
          if (wk.leftLeg) wk.leftLeg.rotation.x = pHip;
          if (wk.rightLeg) wk.rightLeg.rotation.x = pHip * 0.88;
          if (wk.leftKnee) wk.leftKnee.rotation.x = pKnee;
          if (wk.rightKnee) wk.rightKnee.rotation.x = pKnee * 0.88;
          if (wk.leftAnkle) wk.leftAnkle.rotation.x = -(pHip + pKnee) * 0.75;
          if (wk.rightAnkle) wk.rightAnkle.rotation.x = -(pHip + pKnee) * 0.65;
          wk.hips.position.y = computeFootPlantedHipY({
            thighLen: THIGH_LEN,
            shinLen: SHIN_LEN,
            soleOffset: SOLE_OFF,
            leftLeg: { hipRotX: pHip, kneeRotX: pKnee },
            rightLeg: { hipRotX: pHip * 0.88, kneeRotX: pKnee * 0.88 }
          });
          targetA = [
            posA[0] + 0.18 + (objPos[0] - (posA[0] + 0.18)) * reachU,
            stageFloorY + 0.62 + (Math.max(stageFloorY + 0.14, objPos[1]) - (stageFloorY + 0.62)) * reachU,
            posA[2] + 0.18 + (objPos[2] - (posA[2] + 0.18)) * reachU
          ];
          fingerCurlRight = 0.20 + reachU * 0.72;
          wk.hips.rotation.set(0.58 * pickCrouch, 0.06, 0);
          partnerRig.hips.rotation.set(0.04, -0.05, 0);
          partnerRig.rightArm.rotation.set(-0.45, 0, 0.22);
          if (partnerRig.rightForearm) partnerRig.rightForearm.rotation.set(-0.78, 0, 0);
          partnerRig.leftArm.rotation.set(-0.28, 0, -0.18);
          if (partnerRig.leftForearm) partnerRig.leftForearm.rotation.set(-0.45, 0, 0);
        } else if (stId === "extend_offer") {
          handoffOwner = "ipul_worker";
          const offerU = easeInOutCubic(su);
          const pickStart = [objPos[0], Math.max(stageFloorY + 0.18, objPos[1]), objPos[2]];
          targetA = [
            pickStart[0] + (midHandoff[0] - pickStart[0]) * offerU,
            pickStart[1] + (midHandoff[1] - pickStart[1]) * offerU,
            pickStart[2] + (midHandoff[2] - pickStart[2]) * offerU
          ];
          targetB = [
            posB[0] - 0.24 + (midHandoff[0] - (posB[0] - 0.24)) * offerU,
            stageFloorY + 0.70 + (midHandoff[1] - (stageFloorY + 0.70)) * offerU,
            posB[2] + 0.14 + (midHandoff[2] - (posB[2] + 0.14)) * offerU
          ];
          fingerCurlRight = 0.94;
          partnerFingerCurlRight = 0.12 + offerU * 0.35;
          wk.hips.rotation.set(0.12 * offerU, 0.05, 0);
          partnerRig.hips.rotation.set(0.10 * offerU, -0.05, 0);
        } else if (stId === "partner_receive_transfer") {
          handoffOwner = "budi_partner";
          const pullU = easeInOutCubic(su);
          targetA = [
            midHandoff[0] - pullU * 0.16,
            midHandoff[1] - pullU * 0.10,
            midHandoff[2] - pullU * 0.04
          ];
          targetB = [
            midHandoff[0] + (partnerHold[0] - midHandoff[0]) * pullU,
            midHandoff[1] + (partnerHold[1] - midHandoff[1]) * pullU,
            midHandoff[2] + (partnerHold[2] - midHandoff[2]) * pullU
          ];
          fingerCurlRight = Math.max(0.12, 0.90 - pullU * 0.78);
          partnerFingerCurlRight = 0.95;
          wk.hips.rotation.set(0.06 * (1 - pullU), 0.02, 0);
          partnerRig.hips.rotation.set(0.08 * (1 - pullU), -0.04, 0);
        } else {
          handoffOwner = "budi_partner";
          targetA = [posA[0] + 0.18, stageFloorY + 0.68, posA[2] + 0.16];
          targetB = [...partnerHold];
          fingerCurlRight = 0.20;
          partnerFingerCurlRight = 0.94;
          wk.hips.rotation.set(0.04, 0, 0);
          partnerRig.hips.rotation.set(0.03, 0, 0);
        }

        // Stage 4: Solve Clavicle-Space IK for Ipul (rightArm) & Budi (rightArm — camera-facing side!)
        usedClavicleIk = true;
        const ikA = solveSkinnedSingleArmIK(THREE, wk, {
          side: "right",
          targetWorld: targetA,
          upperLen: UPPER_ARM_LEN,
          lowerLen: LOWER_ARM_LEN,
          wristEuler: [0.06, 0, 0],
          clavicleFollow: 0.24
        });
        ikRightReached = ikA.reachedTarget;
        ikReachedTarget = ikA.reachedTarget;
        wk.leftArm.rotation.set(-0.34, 0, -0.18);
        if (wk.leftForearm) wk.leftForearm.rotation.set(-0.62, 0, 0.12);

        if (stId !== "greet_pickup") {
          const ikB = solveSkinnedSingleArmIK(THREE, partnerRig, {
            side: "right",
            targetWorld: targetB,
            upperLen: UPPER_ARM_LEN,
            lowerLen: LOWER_ARM_LEN,
            wristEuler: [0.06, 0, 0],
            clavicleFollow: 0.24
          });
          partnerIkRightReached = ikB.reachedTarget;
          partnerRig.leftArm.rotation.set(-0.30, 0, -0.18);
          if (partnerRig.leftForearm) partnerRig.leftForearm.rotation.set(-0.55, 0, 0.10);
        }

        const nod = Math.sin(tSec * 4.2) * 0.08;
        if (wk.neck) wk.neck.rotation.set(0.04, 0.06, 0);
        if (partnerRig.neck) partnerRig.neck.rotation.set(0.04, -0.06, 0);
        wk.head.rotation.set(0.06 + nod, 0.12, 0);
        partnerRig.head.rotation.set(0.06 - nod, -0.12, 0);
      } else if (activity === "character_handshake") {
        usedClavicleIk = true;
        const pumpY = stId === "clasp_shake" ? Math.sin(su * Math.PI * 4) * 0.06 : 0;
        const reachAmt = stId === "step_greet" ? su * 0.45 : stId === "extend_hands" ? 0.45 + su * 0.55 : stId === "clasp_shake" ? 1.0 : 1.0 - su;
        const meetPt = [(posA[0] + posB[0]) * 0.5, stageFloorY + 0.80 + pumpY, (posA[2] + posB[2]) * 0.5 + 0.16];
        const restA = [posA[0] + 0.22, stageFloorY + 0.68, posA[2] + 0.16];
        const restB = [posB[0] - 0.22, stageFloorY + 0.68, posB[2] + 0.16];
        const tA = [restA[0] + (meetPt[0] - restA[0]) * reachAmt, restA[1] + (meetPt[1] - restA[1]) * reachAmt, restA[2] + (meetPt[2] - restA[2]) * reachAmt];
        const tB = [restB[0] + (meetPt[0] - restB[0]) * reachAmt, restB[1] + (meetPt[1] - restB[1]) * reachAmt, restB[2] + (meetPt[2] - restB[2]) * reachAmt];

        const ikA = solveSkinnedSingleArmIK(THREE, wk, { side: "right", targetWorld: tA, upperLen: UPPER_ARM_LEN, lowerLen: LOWER_ARM_LEN, clavicleFollow: 0.24 });
        ikRightReached = ikA.reachedTarget;
        ikReachedTarget = ikA.reachedTarget;
        wk.leftArm.rotation.set(-0.24, 0, -0.18);
        if (wk.leftForearm) wk.leftForearm.rotation.set(-0.48, 0, 0.08);

        const ikB = solveSkinnedSingleArmIK(THREE, partnerRig, { side: "right", targetWorld: tB, upperLen: UPPER_ARM_LEN, lowerLen: LOWER_ARM_LEN, clavicleFollow: 0.24 });
        partnerIkRightReached = ikB.reachedTarget;
        partnerRig.leftArm.rotation.set(-0.24, 0, -0.18);
        if (partnerRig.leftForearm) partnerRig.leftForearm.rotation.set(-0.48, 0, 0.08);

        fingerCurlRight = stId === "clasp_shake" ? 0.90 : 0.16;
        partnerFingerCurlRight = stId === "clasp_shake" ? 0.90 : 0.16;
        wk.head.rotation.set(0.06 + pumpY * 0.8, 0.10, 0);
        partnerRig.head.rotation.set(0.06 + pumpY * 0.8, -0.10, 0);
      } else if (activity === "character_argument") {
        const aActive = stId === "challenge_a";
        const bActive = stId === "counter_b";
        const pulse = Math.sin(tSec * 7.5);
        wk.hips.rotation.set(aActive ? 0.22 : -0.06, 0.08, 0);
        partnerRig.hips.rotation.set(bActive ? 0.22 : -0.08, -0.08, 0);
        wk.rightArm.rotation.set(aActive ? -1.35 + pulse * 0.18 : -0.52, 0.1, 0.18);
        if (wk.rightForearm) wk.rightForearm.rotation.set(aActive ? -0.25 : -0.85, 0, 0);
        wk.leftArm.rotation.set(-0.42, 0, -0.28);
        if (wk.leftForearm) wk.leftForearm.rotation.set(-0.78, 0, 0.15);

        partnerRig.rightArm.rotation.set(bActive ? -1.32 - pulse * 0.18 : -0.58, -0.1, 0.22);
        if (partnerRig.rightForearm) partnerRig.rightForearm.rotation.set(bActive ? -0.28 : -0.82, 0, 0);
        partnerRig.leftArm.rotation.set(bActive ? -0.95 + pulse * 0.14 : -0.45, 0, -0.24);
        if (partnerRig.leftForearm) partnerRig.leftForearm.rotation.set(-0.62, 0, 0.10);
        wk.head.rotation.set(-0.04, 0.16 + pulse * 0.08, 0);
        partnerRig.head.rotation.set(-0.04, -0.16 - pulse * 0.08, 0);
      } else if (activity === "character_cooperation") {
        const workWave = Math.sin(tSec * 4.5);
        wk.hips.rotation.set(0.16, 0.14, 0);
        partnerRig.hips.rotation.set(0.16, -0.14, 0);
        wk.rightArm.rotation.set(-1.12 + workWave * 0.14, 0.12, 0.08);
        if (wk.rightForearm) wk.rightForearm.rotation.set(-0.45, 0, 0);
        wk.leftArm.rotation.set(-0.55, 0, -0.22);
        if (wk.leftForearm) wk.leftForearm.rotation.set(-0.72, 0, 0.12);

        partnerRig.leftArm.rotation.set(-1.08 - workWave * 0.12, -0.12, -0.08);
        if (partnerRig.leftForearm) partnerRig.leftForearm.rotation.set(-0.48, 0, 0);
        partnerRig.rightArm.rotation.set(-0.52, 0, 0.22);
        if (partnerRig.rightForearm) partnerRig.rightForearm.rotation.set(-0.74, 0, -0.12);
        wk.head.rotation.set(0.18, stId === "mutual_success" ? 0.35 : 0.10, 0);
        partnerRig.head.rotation.set(0.18, stId === "mutual_success" ? -0.35 : -0.10, 0);
      } else {
        // character_conversation: turn-taking speech gestures + listening nods
        const aTalk = stId === "speaker_a_explain" || stId === "greet_eye_contact";
        const bTalk = stId === "speaker_b_reply";
        const gA = Math.sin(tSec * 4.6);
        const gB = Math.sin(tSec * 4.1 + 1.2);
        wk.hips.rotation.set(aTalk ? 0.08 : 0.03, aTalk ? 0.08 : 0.02, 0);
        partnerRig.hips.rotation.set(bTalk ? 0.08 : 0.03, bTalk ? -0.08 : -0.02, 0);
        wk.rightArm.rotation.set(aTalk ? -0.92 + gA * 0.18 : -0.32, 0.08, 0.16);
        if (wk.rightForearm) wk.rightForearm.rotation.set(aTalk ? -0.68 + gA * 0.12 : -0.58, 0, 0);
        wk.leftArm.rotation.set(-0.34, 0, -0.18);
        if (wk.leftForearm) wk.leftForearm.rotation.set(-0.55, 0, 0.08);

        partnerRig.rightArm.rotation.set(bTalk ? -0.96 + gB * 0.18 : -0.32, -0.08, 0.16);
        if (partnerRig.rightForearm) partnerRig.rightForearm.rotation.set(bTalk ? -0.66 + gB * 0.12 : -0.58, 0, 0);
        partnerRig.leftArm.rotation.set(-0.34, 0, -0.18);
        if (partnerRig.leftForearm) partnerRig.leftForearm.rotation.set(-0.55, 0, 0.08);

        wk.head.rotation.set(aTalk ? 0.04 + gA * 0.05 : 0.08 + Math.sin(tSec * 3.1) * 0.07, 0.12, 0);
        partnerRig.head.rotation.set(bTalk ? 0.04 + gB * 0.05 : 0.08 + Math.sin(tSec * 2.9) * 0.07, -0.12, 0);
      }

      // Apply partner fingers, eye-contact gaze & strict floor contact clamp!
      if (partnerRig.rightFingers) partnerRig.rightFingers.rotation.x = -0.15 + partnerFingerCurlRight * 1.45;
      if (partnerRig.leftFingers) partnerRig.leftFingers.rotation.x = -0.15 + partnerFingerCurlLeft * 1.45;
      if (partnerRig.rightThumb) partnerRig.rightThumb.rotation.z = 0.65 - partnerFingerCurlRight * 0.48;
      if (partnerRig.leftThumb) partnerRig.leftThumb.rotation.z = -0.65 + partnerFingerCurlLeft * 0.48;
      if (partnerRig.leftIris && partnerRig.rightIris) {
        partnerRig.leftIris.position.set(-0.005, -0.001, 0.022);
        partnerRig.rightIris.position.set(-0.005, -0.001, 0.022);
      }
      // Natural irregular partner blink & expressive mouth
      const pBlinkState = evaluateNaturalBlink(tSec, { emotion: "explaining", seedOffset: 11 });
      if (partnerRig.leftEyelid) partnerRig.leftEyelid.rotation.x = -0.78 + pBlinkState.blinkAmount * 0.90;
      if (partnerRig.rightEyelid) partnerRig.rightEyelid.rotation.x = -0.78 + pBlinkState.blinkAmount * 0.90;
      if (partnerRig.mouthInner) {
        const partnerSpeaking = activity === "character_conversation" && motionState.stepId === "speaker_b_reply" ? 0.55 : 0.12;
        partnerRig.mouthInner.scale.set(1.0, 0.18 + partnerSpeaking * 0.45, 0.42);
      }

      partnerFootMetrics = clampRigFeetToFloor(partnerRig, stageFloorY, false);
      if (partnerRig.leftHandSocket?.getWorldPosition) partnerRig.leftHandSocket.getWorldPosition(partnerLeftHandWorldVec);
      if (partnerRig.rightHandSocket?.getWorldPosition) partnerRig.rightHandSocket.getWorldPosition(partnerRightHandWorldVec);
      wk.toolGroup.visible = false;
    } else if (activity === "walk_approach" || activity === "walk_to_target" || activity === "run_urgent") {
      const isRun = activity === "run_urgent";
      wkPoseProfile = isRun ? "run_locomotion" : "walk_locomotion";
      const loco = motionPlan.locomotion || { startOffset: [-0.66, 0, -0.52], endOffset: [0.10, 0, -0.36], speedNorm: 1.0 };
      const moveStart = 0.10;
      const moveEnd = isRun ? 0.76 : 0.78;
      const moveProgress =
        normSceneP <= moveStart
          ? 0
          : normSceneP >= moveEnd
            ? 1
            : easeInOutCubic((normSceneP - moveStart) / (moveEnd - moveStart));
      const moveEnvelope =
        normSceneP > moveStart && normSceneP < moveEnd
          ? Math.sin(((normSceneP - moveStart) / (moveEnd - moveStart)) * Math.PI) * 0.35 + 0.65
          : 0;

      let curX = loco.startOffset[0] + (loco.endOffset[0] - loco.startOffset[0]) * moveProgress;
      let curZ = loco.startOffset[2] + (loco.endOffset[2] - loco.startOffset[2]) * moveProgress;

      // Avoid walking/running through ANY solid foreground prop (fixes Scenario 2 red-box clipping!)
      for (let ni = 0; ni < this.customNodes.length; ni++) {
        const cn = this.customNodes[ni];
        if (cn.isFish || cn.kind === "spotlight_cone") continue;
        const minClear = Math.max(0.54, Math.max(cn.halfW || 0.2, cn.halfD || 0.2) + 0.36);
        const av = resolveCharacterObstacleAvoidance([curX, wkBaseY, curZ], [cn.baseX, wkBaseY, cn.baseZ], minClear);
        curX = av.pos[0];
        curZ = av.pos[2];
      }
      wkBaseX = curX;
      wkBaseZ = curZ;

      const travelHeading = Math.atan2(loco.endOffset[0] - loco.startOffset[0], loco.endOffset[2] - loco.startOffset[2]);

      const gait = evaluateLocomotionPose({
        phaseRad: tSec * (isRun ? 10.6 : 6.6) * Math.sqrt(workerEnergy),
        speedNorm: moveEnvelope * (loco.speedNorm || 1.0),
        isRunning: isRun
      });

      if (moveEnvelope > 0.05) {
        // STAGE 2: Reusable Humanoid Walk / Run Clip (coordinated pelvic yaw + opposing thoracic chest twist + clavicles + toe roll!)
        wk.root.rotation.y = travelHeading * Math.min(1, moveEnvelope * 1.15);
        const locoClip = evaluateHumanoidClip(isRun ? "run" : "walk", {
          tSec,
          phaseRad: tSec * (isRun ? 10.6 : 6.6) * Math.sqrt(workerEnergy),
          speedNorm: moveEnvelope * (loco.speedNorm || 1.0),
          metrics: wkMetrics
        });
        const layeredLoco = composeLayeredHumanoidPose(locoClip, actingFrame, {
          ikActiveSides: { left: true, right: true },
          upperBodyWeight: 0.35,
          headWeight: 0.55
        });
        applyCanonicalPoseToSkinnedRig(wk, layeredLoco, { blendAlpha: animBlendAlpha });
        allowAirborne = Boolean(locoClip.allowAirborne);
        fingerCurlLeft = locoClip.fingerCurlLeft;
        fingerCurlRight = locoClip.fingerCurlRight;
        wk.head.rotation.y += -wk.root.rotation.y * 0.30;
        stretchY = 1.0 + Math.abs(Math.sin(tSec * (isRun ? 10.6 : 6.6))) * (isRun ? 0.032 : 0.014);
      } else if (isRun && normSceneP >= moveEnd) {
        // STAGE 2: Reusable Deceleration Braking Clip ("stop")
        const brakeU = Math.min(1, (normSceneP - moveEnd) / Math.max(0.05, 1.0 - moveEnd));
        wk.root.rotation.y = travelHeading * (0.72 - brakeU * 0.32);
        const stopClip = evaluateHumanoidClip("stop", { tSec, progress: brakeU, metrics: wkMetrics });
        applyCanonicalPoseToSkinnedRig(wk, stopClip, { blendAlpha: Math.min(animBlendAlpha, 0.55) });
      } else {
        // Settle idle stance at start/end of walk (soft knees, breathing spine/chest, relaxed shoulders!)
        wk.root.rotation.y = normSceneP < moveStart ? travelHeading * 0.55 : 0.14;
        const idleClip = evaluateHumanoidClip("idle", { tSec, intensity: workerEnergy, metrics: wkMetrics });
        applyCanonicalPoseToSkinnedRig(wk, idleClip, { blendAlpha: Math.min(animBlendAlpha, 0.55) });
      }
      wk.toolGroup.visible = false;
    } else if (activity === "squat_hold") {
      // STAGE 2: Dedicated Athletic Squat Clip (deep knee bend, neutral braced spine+chest, dorsiflexed flat feet!)
      wkPoseProfile = "squat_athletic";
      const stId = motionState.stepId;
      const su = motionState.smoothU;
      let squatDepth = 0;
      if (stId === "stance_prepare") squatDepth = 0.20 * su;
      else if (stId === "descend_squat") squatDepth = 0.20 + 0.80 * su;
      else if (stId === "hold_balanced_squat") squatDepth = 1.0;
      else squatDepth = Math.max(0, 1.0 - su);
      wkBaseX = 0.0;
      wkBaseZ = -0.32;
      wk.root.rotation.y = 0.42; // Front-3/4 view showcasing spine curve, knee deformation & flat sneaker soles!
      const squatClip = evaluateHumanoidClip("squat", { tSec, squatDepth, metrics: wkMetrics });
      applyCanonicalPoseToSkinnedRig(wk, squatClip, { blendAlpha: animBlendAlpha });
      fingerCurlLeft = 0.16;
      fingerCurlRight = 0.16;
      wk.toolGroup.visible = false;
    } else if (activity === "jump_leap") {
      wkPoseProfile = "jump_ballistic";
      wkBaseX = -0.22 + normSceneP * 0.44;
      const jumpClip = evaluateHumanoidClip("jump", {
        tSec,
        stepId: motionState.stepId,
        localU: motionState.localU,
        progress: normSceneP,
        metrics: wkMetrics
      });
      applyCanonicalPoseToSkinnedRig(wk, jumpClip, { blendAlpha: animBlendAlpha });
      allowAirborne = Boolean(jumpClip.allowAirborne);
      stretchY = motionState.stepId === "airborne_arc" ? 1.08 : 0.94;
      wk.toolGroup.visible = false;
    } else if (activity === "sit_observe") {
      wkPoseProfile = "sit_observe";
      const sitAmt =
        motionState.stepId === "descend_sit"
          ? motionState.smoothU
          : motionState.stepId === "observe_seated"
            ? 1.0
            : 1.0 - motionState.smoothU;
      const sitClip = evaluateHumanoidClip("sit", { tSec, sitAmt, metrics: wkMetrics });
      applyCanonicalPoseToSkinnedRig(wk, sitClip, { blendAlpha: animBlendAlpha });
      wk.toolGroup.visible = false;
    } else if (isInteractiveActivity && interactiveNode) {
      // PHYSICAL HAND-OBJECT INTERACTION WITH ANALYTICAL SINGLE & SIMULTANEOUS TWO-HAND IK!
      wkPoseProfile = `ik_${activity}`;
      const objBase = [interactiveNode.baseX, interactiveNode.baseY, interactiveNode.baseZ];
      gazeTargetWorld = [...objBase];
      const stId = motionState.stepId;
      const su = motionState.smoothU;
      const gripSpec = getHandGripSpec(interactiveNode.kind, interactiveNode.halfW, interactiveNode.halfH, interactiveNode.halfD);

      if (activity === "lift_two_hands") {
        // ====================================================================
        // STAGE 2 + 4: TRUE SIMULTANEOUS TWO-HAND HEAVY OBJECT LIFTING
        // Full-body squat -> distributed spine posture -> clavicle-space Dual-Arm IK -> posterior carry balance!
        // ====================================================================
        usedClavicleIk = true;
        wkBaseX = objBase[0];
        wkBaseZ = objBase[2] - Math.max(0.28, (interactiveNode.halfD || 0.15) + 0.15);
        wk.root.rotation.y = 0.0;

        let squatAmt = 0;
        let carryAmt = 0;
        let boxTargetY = objBase[1];
        let boxTargetZ = objBase[2];
        const chestCarryY = stageFloorY + 0.80; // Cleanly at chest/sternum — NEVER blocking face!
        const chestCarryZ = wkBaseZ + 0.27;

        if (stId === "approach_align") {
          squatAmt = 0.25 * su;
          fingerCurlLeft = 0.16;
          fingerCurlRight = 0.16;
        } else if (stId === "squat_reach_both") {
          squatAmt = 0.25 + 0.75 * su;
          fingerCurlLeft = 0.10;
          fingerCurlRight = 0.10;
        } else if (stId === "grasp_both") {
          squatAmt = 1.0;
          fingerCurlLeft = 0.15 + 0.80 * su;
          fingerCurlRight = 0.15 + 0.80 * su;
        } else if (stId === "lift_both_stand") {
          const liftEase = easeInOutCubic(su);
          squatAmt = 1.0 - liftEase;
          carryAmt = liftEase;
          boxTargetY = objBase[1] + (chestCarryY - objBase[1]) * liftEase;
          boxTargetZ = objBase[2] + (chestCarryZ - objBase[2]) * liftEase;
          fingerCurlLeft = 0.95;
          fingerCurlRight = 0.95;
        } else if (stId === "hold_carry_balance") {
          squatAmt = 0.05;
          carryAmt = 1.0;
          boxTargetY = chestCarryY + Math.sin(tSec * 2.8) * 0.012;
          boxTargetZ = chestCarryZ;
          fingerCurlLeft = 0.95;
          fingerCurlRight = 0.95;
        } else {
          // lower_place_both
          const lowerEase = easeInOutCubic(su);
          squatAmt = lowerEase < 0.78 ? (lowerEase / 0.78) * 0.98 : (1 - (lowerEase - 0.78) / 0.22) * 0.98;
          carryAmt = Math.max(0, 1 - lowerEase / 0.65);
          const placeP = Math.min(1, lowerEase / 0.78);
          boxTargetY = chestCarryY + (objBase[1] - chestCarryY) * placeP;
          boxTargetZ = chestCarryZ + (objBase[2] - chestCarryZ) * placeP;
          fingerCurlLeft = lowerEase > 0.78 ? 0.15 : 0.92;
          fingerCurlRight = lowerEase > 0.78 ? 0.15 : 0.92;
        }

        // STAGE 2: Coordinated full-body lifting clip (knees, hips, lumbar spine, thoracic chest, clavicles!)
        const liftClip = evaluateHumanoidClip("lift", {
          tSec,
          squatAmt,
          carryAmt,
          objectMassKg: gripSpec.massKg || 3.2,
          metrics: wkMetrics
        });
        const layeredLift = composeLayeredHumanoidPose(liftClip, actingFrame, {
          ikActiveSides: { left: true, right: true },
          upperBodyWeight: 0.22,
          headWeight: 0.50
        });
        applyCanonicalPoseToSkinnedRig(wk, layeredLift, { blendAlpha: animBlendAlpha });
        wk.root.position.set(wkBaseX, wkBaseY, wkBaseZ);

        // STAGE 4: Symmetric Left & Right Clavicle-Space Dual-Arm IK on exact crate side walls!
        const gripSpan = gripSpec.twoHandSpanX;
        const reachLerp = stId === "approach_align" ? 0.35 + su * 0.25 : stId === "squat_reach_both" ? 0.60 + su * 0.40 : 1.0;
        const restLeftW = [wkBaseX - 0.27, wkBaseY + 0.68, wkBaseZ + 0.16];
        const restRightW = [wkBaseX + 0.27, wkBaseY + 0.68, wkBaseZ + 0.16];
        const handleGripLiftY = 0.035 * squatAmt;
        const goalLeftW = [objBase[0] - gripSpan, boxTargetY + handleGripLiftY, boxTargetZ];
        const goalRightW = [objBase[0] + gripSpan, boxTargetY + handleGripLiftY, boxTargetZ];

        const leftTargetWorld = [
          restLeftW[0] + (goalLeftW[0] - restLeftW[0]) * reachLerp,
          restLeftW[1] + (goalLeftW[1] - restLeftW[1]) * reachLerp,
          restLeftW[2] + (goalLeftW[2] - restLeftW[2]) * reachLerp
        ];
        const rightTargetWorld = [
          restRightW[0] + (goalRightW[0] - restRightW[0]) * reachLerp,
          restRightW[1] + (goalRightW[1] - restRightW[1]) * reachLerp,
          restRightW[2] + (goalRightW[2] - restRightW[2]) * reachLerp
        ];

        const dualIk = solveSkinnedDualArmIK(THREE, wk, {
          leftTargetWorld,
          rightTargetWorld,
          upperLen: UPPER_ARM_LEN,
          lowerLen: LOWER_ARM_LEN,
          objectMassKg: gripSpec.massKg || 3.2,
          leftWristEuler: [0, 0.20, -0.18],
          rightWristEuler: [0, -0.20, 0.18],
          clavicleFollow: 0.22,
          ikBlendAlpha: isContinuousFrame && sceneElapsedSec < 0.20 ? Math.max(0.32, animBlendAlpha) : 1.0
        });
        ikLeftReached = dualIk.left.reachedTarget;
        ikRightReached = dualIk.right.reachedTarget;
        ikReachedTarget = dualIk.bothReached;

        gazeTargetWorld = [objBase[0], boxTargetY + 0.08, boxTargetZ];
        wk.toolGroup.visible = false;
      } else if (activity === "push_slide") {
        // STAGE 2 + 4: Front 3/4 Athletic Push Stance + Clavicle-Space Dual-Arm IK + Extended Flat Palms!
        usedClavicleIk = true;
        const boxHalfW = interactiveNode.halfW || 0.18;
        const stepIn = Math.min(1, normSceneP / 0.30);
        const pushAdv = stId === "apply_push" ? su * 0.28 : stId === "follow_through" ? 0.28 : 0;
        wkBaseX = objBase[0] - boxHalfW - 0.32 + stepIn * 0.07 + pushAdv * 0.90;
        wkBaseZ = objBase[2] - 0.10;
        wk.root.rotation.y = 1.16;

        const effort = stId === "apply_push" ? 1.0 : stId === "hand_contact" ? 0.45 + 0.55 * su : stId === "follow_through" ? 0.55 * (1 - su) : 0.32;
        const pushClip = evaluateHumanoidClip("push", { tSec, effort, metrics: wkMetrics });
        applyCanonicalPoseToSkinnedRig(wk, pushClip, { blendAlpha: animBlendAlpha });
        wk.root.position.set(wkBaseX, wkBaseY, wkBaseZ);

        // Press BOTH flat palms squarely onto the -X face of the box!
        const contactX = objBase[0] - boxHalfW - 0.01 + pushAdv;
        const contactY = Math.max(stageFloorY + 0.24, objBase[1] + (interactiveNode.halfH || 0.15) * 0.38);
        const pushDualIk = solveSkinnedDualArmIK(THREE, wk, {
          leftTargetWorld: [contactX, contactY, objBase[2] + 0.10],
          rightTargetWorld: [contactX, contactY, objBase[2] - 0.10],
          upperLen: UPPER_ARM_LEN,
          lowerLen: LOWER_ARM_LEN,
          objectMassKg: 2.8,
          leftWristEuler: [0.76 * effort, 0, 0],
          rightWristEuler: [0.76 * effort, 0, 0],
          clavicleFollow: 0.24
        });
        ikLeftReached = pushDualIk.left.reachedTarget;
        ikRightReached = pushDualIk.right.reachedTarget;
        ikReachedTarget = pushDualIk.bothReached || pushDualIk.right.reachedTarget;
        fingerCurlLeft = 0.06;
        fingerCurlRight = 0.06;
        wk.toolGroup.visible = false;
      } else {
        // STAGE 2 + 4: Single-Hand Calibrated IK (pickup_drink, pickup_inspect, drop_release) with Athletic Low-Reach Squat!
        usedClavicleIk = true;
        const isFloorHeightObj = objBase[1] < stageFloorY + 0.42;
        let crouchFactor = 0;
        if (isFloorHeightObj) {
          if (stId === "reach_hand_ik") crouchFactor = su;
          else if (stId === "open_grasp") crouchFactor = 1.0;
          else if (stId === "lift_object" || stId === "hold_high") crouchFactor = Math.max(0, 1.0 - su);
          else if (stId === "return_place" || stId === "place_back") crouchFactor = su;
        }
        wkBaseX = objBase[0] - 0.16;
        wkBaseZ = objBase[2] - (isFloorHeightObj ? 0.25 : 0.34);
        weightLeanComp = stId === "lift_object" || stId === "bring_to_mouth" || stId === "lift_inspect" ? -0.04 : 0;

        const reachClip = evaluateHumanoidClip("reach", { tSec, crouchFactor, metrics: wkMetrics });
        const layeredReach = composeLayeredHumanoidPose(reachClip, actingFrame, {
          ikActiveSides: { left: false, right: true },
          upperBodyWeight: 0.72,
          headWeight: 0.62
        });
        applyCanonicalPoseToSkinnedRig(wk, layeredReach, { blendAlpha: animBlendAlpha });
        if (wk.spine) wk.spine.rotation.x += weightLeanComp;
        wk.root.position.set(wkBaseX, wkBaseY, wkBaseZ);

        const graspY = Math.max(stageFloorY + 0.12, objBase[1]);
        let handTargetWorld = [objBase[0], graspY, objBase[2] - 0.02];
        let rightWristEuler = [0.04, 0, 0];

        if (stId === "look_at_object") {
          handTargetWorld = buildNaturalReachArc(
            [wkBaseX + 0.24, stageFloorY + 0.62, wkBaseZ + 0.18],
            [objBase[0], stageFloorY + 0.56, objBase[2] - 0.05],
            su * 0.35,
            { arcLiftY: 0.03, arcOutX: 0.025 }
          );
        } else if (stId === "reach_hand_ik") {
          handTargetWorld = buildNaturalReachArc(
            [wkBaseX + 0.24, stageFloorY + 0.56, wkBaseZ + 0.20],
            [objBase[0], graspY, objBase[2] - 0.02],
            su,
            { arcLiftY: 0.07, arcOutX: 0.045, curve: "snappySakuga" }
          );
        } else if (stId === "open_grasp") {
          handTargetWorld = [objBase[0], graspY, objBase[2] - 0.02];
        } else if (stId === "lift_object" || stId === "hold_high") {
          const liftH = activity === "drop_release" ? 0.56 : 0.62 * su;
          handTargetWorld = [objBase[0] - 0.03 * su, graspY + liftH, objBase[2] - 0.04 * su];
        } else if (stId === "bring_to_mouth") {
          // Phase 2 calibrated curved sip arc: lifts smoothly to genuine lower-lip height & holds steady!
          const mouthTarget = [wkBaseX + 0.08, wkBaseY + 1.07, wkBaseZ + 0.26];
          const liftedPos = [objBase[0] - 0.03, graspY + 0.62, objBase[2] - 0.04];
          const drinkArc = Math.min(1, su / 0.32);
          handTargetWorld = buildNaturalReachArc(liftedPos, mouthTarget, drinkArc, {
            arcLiftY: 0.035,
            arcOutX: 0.03,
            curve: "easeOutExpo"
          });
          gazeTargetWorld = [...handTargetWorld];
          rightWristEuler = [-0.46 * drinkArc, 0, 0];
        } else if (stId === "lift_inspect") {
          const eyeInspectTarget = [wkBaseX + 0.10, wkBaseY + 0.90, wkBaseZ + 0.30];
          handTargetWorld = [
            objBase[0] + (eyeInspectTarget[0] - objBase[0]) * su,
            graspY + (eyeInspectTarget[1] - graspY) * su,
            objBase[2] + (eyeInspectTarget[2] - objBase[2]) * su
          ];
          gazeTargetWorld = [...handTargetWorld];
        } else if (stId === "return_place" || stId === "place_back") {
          const fromPos = [wkBaseX + 0.08, wkBaseY + 1.07, wkBaseZ + 0.26];
          handTargetWorld = buildNaturalReachArc(fromPos, [objBase[0], graspY, objBase[2] - 0.02], su, {
            arcLiftY: 0.03,
            arcOutX: 0.02,
            curve: "easeInOutCubic"
          });
        } else if (stId === "open_release" || stId === "watch_fall_bounce") {
          const relaxU = stId === "watch_fall_bounce" ? Math.min(1, su * 1.4) : 0;
          handTargetWorld = [
            objBase[0] + relaxU * 0.08,
            graspY + 0.56 - relaxU * 0.18,
            objBase[2] - 0.04 - relaxU * 0.04
          ];
        }

        const ikRight = solveSkinnedSingleArmIK(THREE, wk, {
          side: "right",
          targetWorld: handTargetWorld,
          upperLen: UPPER_ARM_LEN,
          lowerLen: LOWER_ARM_LEN,
          wristEuler: rightWristEuler,
          clavicleFollow: 0.22,
          ikBlendAlpha: isContinuousFrame && sceneElapsedSec < 0.20 ? Math.max(0.32, animBlendAlpha) : 1.0
        });
        ikRightReached = ikRight.reachedTarget;
        ikReachedTarget = ikRight.reachedTarget;

        const headLookPitch = stId === "watch_fall_bounce" ? 0.24 : stId === "bring_to_mouth" ? -0.15 : 0.14;
        wk.head.rotation.set(headLookPitch, (objBase[0] - wkBaseX) * 0.30, 0);
        wk.toolGroup.visible = false;
      }
    } else if (action === "long_net") {
      wkPoseProfile = "long_net";
      const swing = Math.sin(tSec * 4 * workerEnergy);
      wk.hips.position.y = BASE_HIPS_Y;
      wk.hips.rotation.set(0.14, anticipationSway, 0);
      wk.leftArm.rotation.set(-0.95 + idleBreath * 4, 0, -0.1);
      wk.rightArm.rotation.set(-1.15 + swing * 0.24 * wkAmp, 0, 0.14);
      if (wk.leftForearm) wk.leftForearm.rotation.set(-0.55, 0, 0.12);
      if (wk.rightForearm) wk.rightForearm.rotation.set(-0.48 + swing * 0.2 * wkAmp, 0, -0.08);
      wk.head.rotation.set(0.15 + idleBreath * 2, anticipationSway * 0.8, 0);
      stretchY = 1.0 + Math.cos(tSec * 3.5) * 0.032 * wkAmp;
      wk.toolGroup.visible = true;
    } else if (action === "panic" || action === "cover_ears" || phase === "TAPI") {
      // TAPI / BAHAYA: Coordinated 25-bone panic recoil with smooth state blending!
      wkPoseProfile = "tapi_panic_headgrip";
      const recoilPulse = Math.abs(Math.sin(tSec * 9.5 * Math.sqrt(workerEnergy)));
      wkRecoilZ = -0.14 - recoilPulse * 0.04 * wkAmp;
      const panicClip = evaluateHumanoidClip("panic", { tSec, intensity: workerEnergy, wkAmp, metrics: wkMetrics });
      const layeredPanic = composeLayeredHumanoidPose(panicClip, actingFrame, {
        ikActiveSides: { left: false, right: false },
        upperBodyWeight: 0.55,
        headWeight: 0.65
      });
      applyCanonicalPoseToSkinnedRig(wk, layeredPanic, { blendAlpha: animBlendAlpha });
      fingerCurlLeft = panicClip.fingerCurlLeft;
      fingerCurlRight = panicClip.fingerCurlRight;
      stretchY = 0.94 + recoilPulse * 0.06 * wkAmp;
      wk.toolGroup.visible = false;
    } else if (action === "celebrate" || phase === "CLIMAX") {
      // CLIMAX: Coordinated 25-bone triumphant victory bounce with obstacle avoidance & smooth blending!
      wkPoseProfile = "climax_victory";
      allowAirborne = true;
      for (let ni = 0; ni < this.customNodes.length; ni++) {
        const cn = this.customNodes[ni];
        if (cn.isFish) continue;
        const av = resolveCharacterObstacleAvoidance([wkBaseX, wkBaseY, wkBaseZ], [cn.baseX, wkBaseY, cn.baseZ], 0.62);
        wkBaseX = av.pos[0];
        wkBaseZ = av.pos[2];
      }
      const jumpPhase = tSec * 7.8 * Math.sqrt(workerEnergy);
      const jump = Math.abs(Math.sin(jumpPhase));
      wkRecoilZ = 0.02;
      const celebClip = evaluateHumanoidClip("celebrate", { tSec, intensity: workerEnergy, wkAmp, metrics: wkMetrics });
      const layeredCeleb = composeLayeredHumanoidPose(celebClip, actingFrame, {
        ikActiveSides: { left: false, right: false },
        upperBodyWeight: 0.50,
        headWeight: 0.60
      });
      applyCanonicalPoseToSkinnedRig(wk, layeredCeleb, { blendAlpha: animBlendAlpha });
      fingerCurlLeft = celebClip.fingerCurlLeft;
      fingerCurlRight = celebClip.fingerCurlRight;
      stretchY = 1.0 + (jump - 0.32) * 0.10 * wkAmp;
      wk.toolGroup.visible = false;
    } else if (action === "inspect" || action === "pour" || phase === "HOOK") {
      // HOOK: Coordinated 25-bone curious inspect stance with lateral weight shift & smooth blending!
      wkPoseProfile = "hook_inspect_lean";
      const examine = Math.sin(tSec * 3.2 * workerEnergy);
      wkRecoilZ = 0.09;
      const inspectClip = evaluateHumanoidClip("inspect", { tSec, intensity: workerEnergy, wkAmp, voiceEnergy: vEnergy, metrics: wkMetrics });
      const layeredInspect = composeLayeredHumanoidPose(inspectClip, actingFrame, {
        ikActiveSides: { left: false, right: false },
        upperBodyWeight: 0.72,
        headWeight: 0.70
      });
      applyCanonicalPoseToSkinnedRig(wk, layeredInspect, { blendAlpha: animBlendAlpha });
      fingerCurlLeft = inspectClip.fingerCurlLeft;
      fingerCurlRight = inspectClip.fingerCurlRight;
      stretchY = 1.0 + examine * 0.026 * wkAmp;
      wk.toolGroup.visible = action === "pour" || this.worker.capingHat.visible;
    } else {
      // JADI / SOLUSI: Coordinated 25-bone confident engineer stance with wrist follow-through & lateral weight shift!
      wkPoseProfile = "jadi_point_operate";
      const wAnt = Math.cos(tSec * 5.0 * Math.sqrt(workerEnergy));
      wkRecoilZ = 0.02;
      const pointClip = evaluateHumanoidClip("point_explain", { tSec, intensity: workerEnergy, wkAmp, voiceEnergy: vEnergy, metrics: wkMetrics });
      const layeredPoint = composeLayeredHumanoidPose(pointClip, actingFrame, {
        ikActiveSides: { left: false, right: false },
        upperBodyWeight: 0.72,
        headWeight: 0.70
      });
      applyCanonicalPoseToSkinnedRig(wk, layeredPoint, { blendAlpha: animBlendAlpha });
      fingerCurlLeft = pointClip.fingerCurlLeft;
      fingerCurlRight = pointClip.fingerCurlRight;
      stretchY = 1.0 + wAnt * 0.032 * wkAmp + vEnergy * 0.024 + idleBreath * 0.5;
      wk.toolGroup.visible = action === "stir" || action === "heat" || action === "build" || this.worker.capingHat.visible;
    }

    wk.root.position.set(wkBaseX, wkBaseY, wkBaseZ + wkRecoilZ);

    // Apply articulated finger grasp curl + thumb opposition (only when NOT overridden by dedicated multi-phalanx grip poses!)
    if (!isCreativeWorldMode) {
      if (wk.rightFingers) wk.rightFingers.rotation.x = -(0.12 + fingerCurlRight * 1.15);
      if (wk.leftFingers) wk.leftFingers.rotation.x = -(0.12 + fingerCurlLeft * 1.15);
      if (wk.rightThumb) wk.rightThumb.rotation.z = 0.45 - fingerCurlRight * 0.65;
      if (wk.leftThumb) wk.leftThumb.rotation.z = -0.45 + fingerCurlLeft * 0.65;
    }

    // Phase 1 + 2: Coordinated Dialogue Gaze Mode (target_object / hand_action / audience_camera) + Head-Local 3D Eye Tracking!
    if (actingFrame.gazeMode === "audience_camera" && !isInteractiveActivity) {
      gazeTargetWorld = [this.camera.position.x, wkBaseY + 1.28, this.camera.position.z];
    } else if (actingFrame.gazeMode === "target_object" && dialogueActingPlan?.objectFocus?.objectPos && !isInteractiveActivity) {
      gazeTargetWorld = [...dialogueActingPlan.objectFocus.objectPos];
    }
    wk.root.updateMatrixWorld?.(true);
    const gazeState = evaluateHeadLocalGaze(THREE, wk.head, gazeTargetWorld, tSec);
    const gazeShiftSpeed =
      Number.isFinite(this._lastGazeYaw) && isContinuousFrame
        ? Math.abs(gazeState.yawAngle - this._lastGazeYaw) / Math.max(0.016, frameDtSec)
        : 0;
    this._lastGazeYaw = gazeState.yawAngle;

    if (wk.leftIris && wk.rightIris) {
      wk.leftIris.position.set(gazeState.irisX, -0.002 + gazeState.irisY, 0.022);
      wk.rightIris.position.set(gazeState.irisX, -0.002 + gazeState.irisY, 0.022);
    }

    const activeVisemeState =
      visemeState ||
      evaluateAudioDrivenViseme({
        text: sceneData?.plainNarration || sceneData?.narration || "",
        sceneElapsedSec,
        sceneDurationSec: effSceneDur,
        liveVoiceEnergy: vEnergy,
        emotion: action === "panic" || phase === "TAPI" ? "panic" : action === "celebrate" || phase === "CLIMAX" ? "happy" : phase.toLowerCase()
      });

    // Phase 1 + 2: Unified Smooth Facial Emotion Blending + Natural Irregular Blinking + Dialogue Acting Accents!
    const facialState = evaluateFacialExpressionState({
      prevState: this._lastFacialState,
      dtSec: isContinuousFrame ? frameDtSec : 0,
      tSec,
      phase,
      action,
      explicitEmotion:
        sceneData?.motionOverrides?.emotion ||
        motionPlan?.primaryEmotion ||
        actingFrame.emotion ||
        sceneData?.presenter?.expression ||
        "",
      narration: sceneData?.narration || sceneData?.plainNarration || "",
      sceneElapsedSec,
      sceneDurationSec: effSceneDur,
      visemeState: activeVisemeState,
      gazeShiftSpeed,
      seedOffset: 0
    });
    this._lastFacialState = facialState;

    // STAGE 3: Non-Overwriting Procedural Body Mechanics (breathing + clavicle coupling + eye-leads-head neck/head!)
    if (!usedClavicleIk) {
      applyProceduralBodyAdjustments(wk, {
        tSec,
        workerEnergy,
        wkAmp,
        skipClavicleAuto: false,
        skipBreathing: false,
        headLeadYaw: gazeState.headLeadYaw * 0.45,
        headLeadPitch: gazeState.headLeadPitch * 0.35,
        headTiltBias: facialState.headTiltBias
      });
    }
    if (isMultiChar && partnerRig?.root?.visible && activity !== "character_handoff" && activity !== "character_handshake") {
      applyProceduralBodyAdjustments(partnerRig, { tSec, workerEnergy, wkAmp, skipClavicleAuto: false, skipBreathing: false });
      partnerFootMetrics = clampRigFeetToFloor(partnerRig, stageFloorY, false);
      if (partnerRig.leftHandSocket?.getWorldPosition) partnerRig.leftHandSocket.getWorldPosition(partnerLeftHandWorldVec);
      if (partnerRig.rightHandSocket?.getWorldPosition) partnerRig.rightHandSocket.getWorldPosition(partnerRightHandWorldVec);
    }

    // Coordinated squash-and-stretch distributed across hips + chest (NEVER overwrites chest/spine bone rotations!)
    const clampedStretchY = Math.max(0.90, Math.min(1.12, stretchY));
    const hipsStretchY = 1 + (clampedStretchY - 1) * 0.45;
    const chestStretchY = clampedStretchY / hipsStretchY;
    const hipsXZ = 1 / Math.sqrt(hipsStretchY);
    const chestXZ = 1 / Math.sqrt(chestStretchY);
    wk.hips.scale.set(hipsXZ, hipsStretchY, hipsXZ);
    if (wk.chest) {
      wk.chest.scale.set(chestXZ, chestStretchY, chestXZ);
    }

    // STAGE 6 & 7: Strict post-pose world-space heel+toe ground contact clamp + GPU skeleton.update()!
    const primaryFootMetrics = clampRigFeetToFloor(wk, wkBaseY, allowAirborne);

    // Read exact 3D left & right palm socket world positions for 1-hand & 2-hand object attachment!
    wk.root.updateMatrixWorld?.(true);
    const leftHandWorldVec = new THREE.Vector3();
    const rightHandWorldVec = new THREE.Vector3();
    if (wk.leftHandSocket && typeof wk.leftHandSocket.getWorldPosition === "function") {
      wk.leftHandSocket.getWorldPosition(leftHandWorldVec);
    } else {
      leftHandWorldVec.set(wkBaseX - 0.25, wkBaseY + 0.85, wkBaseZ + 0.25);
    }
    if (wk.rightHandSocket && typeof wk.rightHandSocket.getWorldPosition === "function") {
      wk.rightHandSocket.getWorldPosition(rightHandWorldVec);
    } else {
      rightHandWorldVec.set(wkBaseX + 0.25, wkBaseY + 0.85, wkBaseZ + 0.25);
    }

    // GEOMETRY-AWARE HAND-OBJECT ATTACHMENT & HONEST RAW ACTION-SPECIFIC CONTACT DIAGNOSTICS!
    let creativeContactDiagnostics = null;
    if (isCreativeWorldMode && this.creativeWorld?.tools && creativeActionFrame) {
      const toolsMap = this.creativeWorld.tools;
      const activeToolName = creativeActionFrame.activeTool || "none";
      const attachState =
        creativeActionFrame.attachmentState ||
        (activeToolName === "none" ? "unheld" : creativeActionFrame.ikMode === "dual" ? "attached_dual" : "attached_single");
      const dualState = creativeActionFrame.dualHandState || null;
      const isVisibleTool = activeToolName !== "none" && attachState !== "unheld" && dualState !== "fully_unheld";
      for (const [tName, tMesh] of Object.entries(toolsMap)) {
        tMesh.visible = tName === activeToolName && isVisibleTool;
      }
      const activeMesh = toolsMap[activeToolName] || null;

      if (activeToolName !== "none") {
        let fixedAnchor = creativeActionFrame.fixedMechanismAnchorWorld || null;
        if (activeToolName === "sluice_gate_handle" && this.creativeWorld.riceField?.sluiceHandleAnchor) {
          this.creativeWorld.root.updateMatrixWorld(true);
          const v = new THREE.Vector3();
          this.creativeWorld.riceField.sluiceHandleAnchor.getWorldPosition(v);
          fixedAnchor = [v.x, v.y, v.z];
        }

        solveAndAttachToolGeometry(THREE, {
          toolMesh: activeMesh,
          toolName: activeToolName,
          rig: wk,
          rightPalmWorld: rightHandWorldVec,
          leftPalmWorld: leftHandWorldVec,
          attachmentState: attachState,
          dualHandState: dualState,
          gripStrength: creativeActionFrame.gripStrength ?? 0.92,
          secondaryGripStrength: creativeActionFrame.secondaryGripStrength ?? null,
          desiredWorldEuler: creativeActionFrame.toolRot || null
        });

        wk.root.updateMatrixWorld(true);
        if (activeMesh) activeMesh.updateMatrixWorld(true);

        creativeContactDiagnostics = measureGeometricContactDiagnostics(THREE, {
          toolMesh: activeMesh,
          toolName: activeToolName,
          rig: wk,
          attachmentState: attachState,
          dualHandState: dualState,
          targetSurfaceWorld: creativeActionFrame.targetSurfaceWorld || null,
          expectWorkingTipContact: Boolean(creativeActionFrame.expectWorkingTipContact),
          fixedMechanismAnchorWorld: fixedAnchor,
          fixedMechanismAxisWorld: creativeActionFrame.fixedMechanismAxisWorld || null,
          physicalEvents: creativeActionFrame.physicalEvents || null,
          reachability: creativeFullBodyIkInfo?.reachability || null
        });
        creativeHandToToolErrorM = creativeContactDiagnostics?.primaryPalmToGripDistM ?? 0;
      } else if (typeof wk.applyHandGripPose === "function") {
        wk.applyHandGripPose("right", creativeActionFrame.handPoseOverride || "open_relaxed", creativeActionFrame.handPoseOverride ? 0.92 : 0.25);
        wk.applyHandGripPose("left", "open_relaxed", 0.22);
      }
    }

    // PART H — FULL 7-SHOT ACTION-AWARE UNOBSTRUCTED CAMERA STAGING GRAMMAR
    // Supports: establishing_shot, medium_action, hand_tool_closeup, over_the_shoulder,
    //           side_interaction, reaction_shot, result_reveal — NEVER blocked by foliage or Maou 2D overlay!
    const activeShotGrammar =
      (isCreativeWorldMode && creativeActionFrame?.cameraRecommendedShot) ||
      (shot === "wide_establishing" ? "establishing_shot" : shot);
    const activeActionShot =
      isCreativeWorldMode &&
      creativeActionFrame?.cameraFocusWorld &&
      activeShotGrammar !== "establishing_shot" &&
      shot !== "wide_establishing";

    if (activeActionShot) {
      const fW = creativeActionFrame.cameraFocusWorld;
      const isRightSideWork = fW[0] > 0.25;
      const aspectRatio = this.width / Math.max(1, this.height);
      const isPortrait = aspectRatio < 0.85;

      let safeAz = isRightSideWork ? 0.44 : -0.44;
      let safeElev = 0.27;
      let baseDist = isPortrait ? 3.15 : 2.55;
      let lookYOff = 0.10;

      if (activeShotGrammar === "hand_tool_closeup") {
        safeAz = isRightSideWork ? 0.42 : -0.42;
        safeElev = 0.23;
        baseDist = isPortrait ? 2.18 : 1.78;
        lookYOff = 0.08;
      } else if (activeShotGrammar === "over_the_shoulder") {
        safeAz = isRightSideWork ? 0.86 : -0.86;
        safeElev = 0.30;
        baseDist = isPortrait ? 2.60 : 2.15;
        lookYOff = 0.14;
      } else if (activeShotGrammar === "side_interaction" || activeShotGrammar === "side_inspection") {
        safeAz = isRightSideWork ? 0.62 : -0.62;
        safeElev = 0.26;
        baseDist = isPortrait ? 2.95 : 2.42;
        lookYOff = 0.10;
      } else if (activeShotGrammar === "reaction_shot") {
        safeAz = isRightSideWork ? 0.32 : -0.32;
        safeElev = 0.18;
        baseDist = isPortrait ? 2.42 : 1.98;
        lookYOff = 0.22;
      } else if (activeShotGrammar === "result_reveal") {
        safeAz = -0.30 + Math.sin(tSec * 0.45) * 0.06;
        safeElev = 0.33;
        baseDist = isPortrait ? 4.35 : 3.55;
        lookYOff = 0.06;
      }

      const actDist = baseDist * (1.0 - Math.min(1, sceneElapsedSec / 3.4) * 0.055);
      const horiz = actDist * Math.cos(safeElev);
      // Shift look target slightly so working hands & tool stay cleanly opposite Maou's bottom-right 2D overlay!
      const presenterSafeBiasX = isPortrait ? 0.12 : 0.08;
      this.camLookGoal.set(fW[0] + presenterSafeBiasX, fW[1] + lookYOff, fW[2]);
      this.camPosGoal.set(
        fW[0] + presenterSafeBiasX + Math.sin(safeAz) * horiz + shakeX * 0.35,
        fW[1] + lookYOff + Math.sin(safeElev) * actDist + shakeY * 0.35,
        fW[2] + Math.cos(safeAz) * horiz
      );
      const actDamp = isHardCut || sceneElapsedSec < 0.06 ? 1.0 : 1 - Math.exp(-0.32);
      this.camera.position.lerp(this.camPosGoal, actDamp);
      this.cameraTarget.lerp(this.camLookGoal, actDamp);
      this.camera.lookAt(this.cameraTarget);
    } else if (shot === "tracking_shot" || shot === "extreme_closeup") {
      const focusPoint =
        shot === "extreme_closeup" && interactiveNode
          ? [rightHandWorldVec.x, rightHandWorldVec.y, rightHandWorldVec.z]
          : [wk.root.position.x + 0.08, wk.root.position.y + 0.80, wk.root.position.z + 0.14];
      const trackDist = Math.max(3.35, dist * pushFactor * 1.06);
      const tHoriz = trackDist * Math.cos(elev);
      this.camLookGoal.set(focusPoint[0], focusPoint[1], focusPoint[2]);
      this.camPosGoal.set(
        focusPoint[0] + Math.sin(az) * tHoriz + shakeX,
        focusPoint[1] + Math.sin(elev) * trackDist + shakeY,
        focusPoint[2] + Math.cos(az) * tHoriz
      );
      const trackDamp = sceneElapsedSec < 0.05 ? 1.0 : 1 - Math.exp(-0.34 * (0.85 + camDyn * 0.2));
      this.camera.position.lerp(this.camPosGoal, trackDamp);
      this.cameraTarget.lerp(this.camLookGoal, trackDamp);
      this.camera.lookAt(this.cameraTarget);
    }

    // Expressive Facial Rig: Smoothly-Blended 7 Emotions + Natural Irregular Blink + Duchenne Lower Lid + Asymmetric Brows!
    const isPanicFace = facialState.emotion === "panic" || facialState.emotion === "shock";
    const isHappyFace = facialState.emotion === "happy" || facialState.emotion === "eureka";
    if (wk.leftEyelid) wk.leftEyelid.rotation.x = facialState.finalUpperLidRotX;
    if (wk.rightEyelid) wk.rightEyelid.rotation.x = facialState.finalUpperLidRotX;
    if (wk.leftLowerLid && wk.rightLowerLid) {
      const lowerRotX = 0.44 - facialState.lowerLidSquint * 0.68;
      wk.leftLowerLid.rotation.x = lowerRotX;
      wk.rightLowerLid.rotation.x = lowerRotX;
    }
    if (wk.blushMat) {
      wk.blushMat.opacity = facialState.blushOpacity;
    }

    if (wk.leftBrow && wk.rightBrow) {
      wk.leftBrow.position.y = facialState.leftBrowY;
      wk.rightBrow.position.y = facialState.rightBrowY;
      wk.leftBrow.rotation.z = Math.PI / 2 + facialState.leftBrowTilt;
      wk.rightBrow.rotation.z = Math.PI / 2 + facialState.rightBrowTilt;
    }

    if (wk.mouthInner && wk.mouthSmileBar) {
      const vs = activeVisemeState;
      const isOpenSpeech = vs.isSpeaking || vs.jawOpen > 0.12;
      if (isOpenSpeech) {
        const effW = Math.max(0.48, Math.min(1.48, vs.mouthWidth || 1.0));
        // Guarantee clear vertical separation from silent mouth (0.14) while keeping nose clearance (<= 0.96)
        // and sharp contrast between wide-narrow I, compact puckered U, tall rounded O, and open A!
        const minSpeechH = vEnergy > 0.45 ? 0.42 : 0.24;
        const scaledH = (vs.mouthHeight || 0.45) * (0.76 + Math.min(0.24, vEnergy * 0.26));
        const effH = Math.max(minSpeechH, Math.min(0.96, scaledH));
        const effZ = 0.45 + (vs.lipProtrude || 0) * 0.38;

        wk.mouthInner.visible = true;
        wk.mouthInner.scale.set(effW, effH, effZ);

        if (wk.mouthUpperTeeth) {
          const showTeeth = (vs.teethVisible || 0) > 0.25 && effH >= 0.24;
          wk.mouthUpperTeeth.visible = showTeeth;
          const isWideI = vs.activeViseme === "I";
          wk.mouthUpperTeeth.scale.set(
            Math.max(0.60, effW * (isWideI ? 0.94 : 0.84)),
            isWideI ? 1.02 : 0.80,
            1.0
          );
          wk.mouthUpperTeeth.position.set(0, effH * (isWideI ? 0.010 : 0.020), 0.012 + (vs.lipProtrude || 0) * 0.008);
        }
        if (wk.mouthTongue) {
          const showTongue = (vs.tongueVisible || 0) > 0.25 && effH >= 0.44;
          wk.mouthTongue.visible = showTongue;
          wk.mouthTongue.scale.set(Math.min(1.05, effW * 0.72), Math.min(0.52, effH * 0.48), 0.45);
          wk.mouthTongue.position.set(0, -effH * 0.022, 0.011 + (vs.lipProtrude || 0) * 0.006);
        }
        if (wk.mouthUpperLip && wk.mouthLowerLip) {
          // Place upper & lower semicircle toruses (r=0.036) flush around mouthInner (r=0.040 -> 1.115x) at y=0
          // so lips form one seamless continuous sculpted contour with ZERO gap or nose/chin stretch!
          wk.mouthUpperLip.visible = true;
          wk.mouthLowerLip.visible = true;
          const lipZ = 0.010 + (vs.lipProtrude || 0) * 0.012;
          const lipSX = effW * 1.12;
          const lipSY = effH * 1.12;
          const lipSZ = 0.55 + (vs.lipProtrude || 0) * 0.45;
          wk.mouthUpperLip.scale.set(lipSX, lipSY, lipSZ);
          wk.mouthUpperLip.position.set(0, 0, lipZ);
          wk.mouthLowerLip.scale.set(lipSX, lipSY, lipSZ);
          wk.mouthLowerLip.position.set(0, 0, lipZ);
        }
        wk.mouthSmileBar.visible = false;
      } else if (isPanicFace) {
        const panicH = 0.78 + Math.sin(tSec * 18) * 0.08;
        wk.mouthInner.visible = true;
        wk.mouthInner.scale.set(0.68, panicH, 0.52);
        if (wk.mouthUpperTeeth) wk.mouthUpperTeeth.visible = false;
        if (wk.mouthTongue) {
          wk.mouthTongue.visible = true;
          wk.mouthTongue.scale.set(0.54, 0.38, 0.45);
          wk.mouthTongue.position.set(0, -panicH * 0.022, 0.011);
        }
        if (wk.mouthUpperLip && wk.mouthLowerLip) {
          wk.mouthUpperLip.visible = true;
          wk.mouthLowerLip.visible = true;
          wk.mouthUpperLip.scale.set(0.68 * 1.12, panicH * 1.12, 0.65);
          wk.mouthUpperLip.position.set(0, 0, 0.012);
          wk.mouthLowerLip.scale.set(0.68 * 1.12, panicH * 1.12, 0.65);
          wk.mouthLowerLip.position.set(0, 0, 0.012);
        }
        wk.mouthSmileBar.visible = false;
      } else {
        wk.mouthInner.visible = isHappyFace;
        wk.mouthInner.scale.set(1.12, isHappyFace ? 0.52 : 0.14, 0.45);
        if (wk.mouthUpperTeeth) {
          wk.mouthUpperTeeth.visible = isHappyFace;
          wk.mouthUpperTeeth.position.set(0, 0.011, 0.013);
        }
        if (wk.mouthTongue) wk.mouthTongue.visible = isHappyFace;
        if (wk.mouthUpperLip) wk.mouthUpperLip.visible = false;
        if (wk.mouthLowerLip) wk.mouthLowerLip.visible = false;
        wk.mouthSmileBar.visible = !isHappyFace;
      }
    }

    if (wk.contactShadow) {
      const jumpLift = Math.max(0, wk.hips.position.y - 0.68);
      const shScale = Math.max(0.68, 1 - jumpLift * 1.45);
      wk.contactShadow.scale.set(shScale, shScale, 1);
      if (wk.contactShadow.material) {
        wk.contactShadow.material.opacity = Math.max(0.2, 0.5 * (1 - jumpLift * 2.1));
      }
    }

    // 3. ANIMATE CUSTOM GEMINI 3D TIMELINE OBJECTS (+ VT-INSPIRED VECTORS / SPOTLIGHT / EXPLODE / THERMAL!)
    if (this.rimLight && !isCreativeWorldMode) {
      if (phase === "TAPI") {
        this.rimLight.color.setHex(0xf43f5e);
        this.rimLight.intensity = 1.25 + Math.sin(tSec * 7) * 0.25;
      } else if (phase === "CLIMAX") {
        this.rimLight.color.setHex(0xfbbf24);
        this.rimLight.intensity = 1.2;
      } else if (skyMode === "day") {
        this.rimLight.color.setHex(0xf59e0b);
        this.rimLight.intensity = 0.85;
      }
    }

    let interactedObjectTelemetry = null;
    for (let nodeIdx = 0; nodeIdx < this.customNodes.length; nodeIdx++) {
      const node = this.customNodes[nodeIdx];
      let ex = node.baseX;
      let ey = node.baseY;
      let ez = node.baseZ;
      let scale = 1;

      if (nodeIdx === interactiveNodeIdx && isInteractiveActivity) {
        const stId = motionState.stepId;
        const objHalfH = node.bottomGrounded ? 0.0 : Math.max(0.05, node.halfH || 0.14);
        const baseFloorY = Number.isFinite(node.floorY) ? node.floorY : stageFloorY;
        const restingY = Math.max(baseFloorY + objHalfH, node.baseY);
        const supportSurfaceY = restingY - objHalfH;
        const gripSpec = getHandGripSpec(node.kind, node.halfW, node.halfH, node.halfD);

        if (
          activity === "lift_two_hands" &&
          (stId === "grasp_both" || stId === "lift_both_stand" || stId === "hold_carry_balance" || (stId === "lower_place_both" && motionState.smoothU < 0.78))
        ) {
          // Box stays centered between BOTH left and right hands throughout two-hand lifting & carrying!
          const midX = (leftHandWorldVec.x + rightHandWorldVec.x) * 0.5;
          const midY = Math.max(restingY, (leftHandWorldVec.y + rightHandWorldVec.y) * 0.5);
          const midZ = (leftHandWorldVec.z + rightHandWorldVec.z) * 0.5;
          ex = midX;
          ey = midY;
          ez = midZ;
          this._lastHeldObjectY = ey;
          node.mesh.rotation.set(wk.hips.rotation.x * 0.25, wk.root.rotation.y, 0);

          const expectedLeftEdge = [ex - gripSpec.twoHandSpanX, ey, ez];
          const expectedRightEdge = [ex + gripSpec.twoHandSpanX, ey, ez];
          const leftHandEdgeDist = Math.hypot(
            leftHandWorldVec.x - expectedLeftEdge[0],
            leftHandWorldVec.y - expectedLeftEdge[1],
            leftHandWorldVec.z - expectedLeftEdge[2]
          );
          const rightHandEdgeDist = Math.hypot(
            rightHandWorldVec.x - expectedRightEdge[0],
            rightHandWorldVec.y - expectedRightEdge[1],
            rightHandWorldVec.z - expectedRightEdge[2]
          );
          interactedObjectTelemetry = {
            kind: node.kind,
            reaction: "carried_two_hands",
            ownerCharacterId: "ipul_worker",
            pos: [ex, ey, ez],
            size: [node.halfW * 2, node.halfH * 2, node.halfD * 2],
            supportContactY: restingY,
            grounded: ey <= restingY + 0.015,
            inContactWithHand: true,
            inContactBothHands: true,
            leftHandEdgeDist: Number(leftHandEdgeDist.toFixed(4)),
            rightHandEdgeDist: Number(rightHandEdgeDist.toFixed(4))
          };
        } else if (activity === "character_handoff") {
          const isHeldByBudi = handoffOwner === "budi_partner";
          const isPickedByIpul = stId === "extend_offer" || (stId === "greet_pickup" && motionState.smoothU > 0.65);
          if (isHeldByBudi) {
            ex = partnerRightHandWorldVec.x;
            ey = Math.max(restingY, partnerRightHandWorldVec.y);
            ez = partnerRightHandWorldVec.z;
            node.mesh.rotation.set(0, partnerRig?.root?.rotation?.y || 0, 0);
          } else if (isPickedByIpul) {
            ex = rightHandWorldVec.x;
            ey = Math.max(restingY, rightHandWorldVec.y);
            ez = rightHandWorldVec.z;
            node.mesh.rotation.set(0, wk.root.rotation.y, 0);
          } else {
            ey = restingY;
          }
          interactedObjectTelemetry = {
            kind: node.kind,
            reaction: isHeldByBudi ? "handoff_received" : isPickedByIpul ? "handoff_offered" : "resting",
            ownerCharacterId: isHeldByBudi ? "budi_partner" : "ipul_worker",
            pos: [ex, ey, ez],
            size: [node.halfW * 2, node.halfH * 2, node.halfD * 2],
            supportContactY: restingY,
            grounded: ey <= restingY + 0.015,
            inContactWithHand: isHeldByBudi || isPickedByIpul
          };
        } else if (
          stId === "open_grasp" ||
          stId === "lift_object" ||
          stId === "bring_to_mouth" ||
          stId === "lift_inspect" ||
          stId === "hold_high"
        ) {
          const phys = evaluateObjectPhysicsState({
            interaction: "carried",
            basePos: [node.baseX, restingY, node.baseZ],
            supportY: supportSurfaceY,
            halfHeight: objHalfH,
            massKg: sceneData?.animationPlan?.objectInteraction?.massKg || gripSpec.massKg || 0.6,
            handWorldPos: [rightHandWorldVec.x, rightHandWorldVec.y, rightHandWorldVec.z],
            handYaw: wk.root.rotation.y
          });
          ex = phys.pos[0];
          ey = phys.pos[1];
          ez = phys.pos[2];
          this._lastHeldObjectY = ey;
          if (stId === "bring_to_mouth") {
            node.mesh.rotation.x = -0.52 * Math.min(1, motionState.smoothU * 1.4);
          } else {
            node.mesh.rotation.x = node.baseRx || 0;
          }
          interactedObjectTelemetry = {
            kind: node.kind,
            reaction: "carried",
            ownerCharacterId: "ipul_worker",
            pos: [...phys.pos],
            size: [node.halfW * 2, node.halfH * 2, node.halfD * 2],
            supportContactY: restingY,
            grounded: phys.grounded,
            inContactWithHand: true
          };
        } else if (activity === "push_slide" && (stId === "apply_push" || stId === "follow_through")) {
          const pushElapsed = Math.max(0, (normSceneP - 0.40) * effSceneDur);
          const phys = evaluateObjectPhysicsState({
            interaction: "pushed",
            basePos: [node.baseX, restingY, node.baseZ],
            supportY: supportSurfaceY,
            halfHeight: objHalfH,
            massKg: sceneData?.animationPlan?.objectInteraction?.massKg || 2.5,
            elapsedSec: pushElapsed,
            pushDir: [1, 0, 0],
            pushSpeed: 1.35
          });
          ex = phys.pos[0];
          ey = phys.pos[1];
          ez = phys.pos[2];
          node.mesh.rotation.z = phys.rot[2];
          interactedObjectTelemetry = {
            kind: node.kind,
            reaction: "pushed",
            ownerCharacterId: "ipul_worker",
            pos: [...phys.pos],
            size: [node.halfW * 2, node.halfH * 2, node.halfD * 2],
            supportContactY: restingY,
            grounded: phys.grounded,
            inContactWithHand: stId === "apply_push"
          };
        } else if (activity === "drop_release" && (stId === "open_release" || stId === "watch_fall_bounce")) {
          const dropElapsed = Math.max(0, (normSceneP - 0.36) * effSceneDur);
          const heldStartH = Math.max(0.32, (this._lastHeldObjectY ?? rightHandWorldVec.y) - restingY);
          const phys = evaluateObjectPhysicsState({
            interaction: "dropped",
            basePos: [node.baseX, restingY, node.baseZ],
            supportY: supportSurfaceY,
            halfHeight: objHalfH,
            massKg: sceneData?.animationPlan?.objectInteraction?.massKg || 1.2,
            elapsedSec: dropElapsed,
            dropStartHeight: heldStartH
          });
          ex = phys.pos[0];
          ey = phys.pos[1];
          ez = phys.pos[2];
          node.mesh.rotation.z = phys.rot[2];
          interactedObjectTelemetry = {
            kind: node.kind,
            reaction: "dropped",
            ownerCharacterId: null,
            pos: [...phys.pos],
            size: [node.halfW * 2, node.halfH * 2, node.halfD * 2],
            supportContactY: restingY,
            grounded: phys.grounded,
            inContactWithHand: false
          };
        } else {
          ey = restingY;
          interactedObjectTelemetry = {
            kind: node.kind,
            reaction: "resting",
            ownerCharacterId: null,
            pos: [ex, ey, ez],
            size: [node.halfW * 2, node.halfH * 2, node.halfD * 2],
            supportContactY: restingY,
            grounded: true,
            inContactWithHand: false
          };
        }
        if (node.id) {
          this.sceneObjectStates.set(node.id, { x: ex, y: ey, z: ez, kind: node.kind, restingY });
        }
      } else {
        if (sceneElapsedSec < 0.75 && node.enter !== "none") {
          const p = sceneElapsedSec / 0.75;
          if (node.enter === "drop") ey += (1 - easeOutBack(p)) * 1.45;
          else if (node.enter === "pop") scale = Math.max(0.05, easeOutBack(p));
          else if (node.enter === "slide_left") ex -= (1 - p) * 1.6;
          else if (node.enter === "slide_right") ex += (1 - p) * 1.6;
        }

        if (node.explodeY) {
          const expProgress = Math.min(1, sceneElapsedSec / 0.85);
          ey += node.explodeY * easeOutBack(expProgress);
        }
      }

      if (node.motion === "swim" && node.swimBounds) {
        const sb = node.swimBounds;
        const cx = (sb.minX + sb.maxX) * 0.5;
        const cy = (sb.minY + sb.maxY) * 0.5;
        const cz = (sb.minZ + sb.maxZ) * 0.5;
        const ampX = Math.max(0.04, (sb.maxX - sb.minX) * 0.46);
        const ampY = Math.max(0.01, (sb.maxY - sb.minY) * 0.36);
        const ampZ = Math.max(0.03, (sb.maxZ - sb.minZ) * 0.44);
        const omega = 0.95 * motionMul;
        const u = tSec * omega + node.seed;
        const rawX = cx + Math.sin(u) * ampX;
        const rawZ = cz + Math.sin(u * 2.0 + node.seed) * ampZ * 0.48 + Math.cos(u) * ampZ * 0.52;
        const rawY = cy + Math.sin(u * 1.35 + node.seed * 0.7) * ampY;
        ex = Math.max(sb.minX, Math.min(sb.maxX, rawX));
        ey = Math.max(sb.minY, Math.min(sb.maxY, rawY));
        ez = Math.max(sb.minZ, Math.min(sb.maxZ, rawZ));
        const vx = Math.cos(u) * ampX * omega;
        const vz = (Math.cos(u * 2.0 + node.seed) * 2.0 * ampZ * 0.48 - Math.sin(u) * ampZ * 0.52) * omega;
        const vy = Math.cos(u * 1.35 + node.seed * 0.7) * ampY * 1.35 * omega;
        node.mesh.rotation.x = 0;
        node.mesh.rotation.y = Math.atan2(-vz, vx);
        node.mesh.rotation.z = Math.max(-0.14, Math.min(0.14, vy * 0.55));
        if (node.mesh.userData?.fishTail) {
          node.mesh.userData.fishTail.rotation.y = Math.PI + Math.sin(tSec * 11 + node.seed) * 0.36;
        }
      } else if (node.motion === "float" || node.motion === "bob") {
        ey += Math.sin(tSec * 2.8 * motionMul + node.seed) * 0.09 * motionMul;
      } else if (node.motion === "idle_float") {
        ey += Math.sin(tSec * 2.2 * motionMul + node.seed) * 0.075 * motionMul;
        node.mesh.rotation.y = node.baseRy + Math.sin(tSec * 0.85 * motionMul + node.seed) * 0.16;
      }
      if (node.motion === "shake") {
        ex += Math.sin(tSec * 48 + node.seed) * 0.045 * motionMul;
        ez += Math.cos(tSec * 42 + node.seed) * 0.025 * motionMul;
      }
      if (node.motion === "pulse") scale *= 1 + Math.sin(tSec * 4.5 * motionMul + node.seed) * 0.07 * motionMul;
      // When motionIntensity is upgraded > 1.05 via 3D feedback, add subtle breathing life even to "none" nodes
      if (node.motion === "none" && motionMul > 1.05) {
        const extraBreath = Math.sin(tSec * 2.6 * motionMul + node.seed) * 0.028 * (motionMul - 1.0);
        scale *= 1 + extraBreath;
        node.mesh.rotation.y = node.baseRy + Math.sin(tSec * 1.15 * motionMul + node.seed) * 0.08 * (motionMul - 1.0);
      }

      node.mesh.position.set(ex, ey, ez);
      node.mesh.scale.setScalar(scale);

      // Keep each object's soft contact shadow grounded directly beneath it and responsive to lift!
      if (node.contactShadow) {
        const lift = Math.max(0, ey - node.baseY);
        node.contactShadow.position.set(ex, node.floorY ?? 0.044, ez);
        const sFactor = Math.max(0.45, scale * (1 - lift * 0.42));
        node.contactShadow.scale.set(sFactor, sFactor, 1);
        if (node.contactShadow.material) {
          const baseOp = node.contactShadow.userData?.baseOpacity ?? 0.44;
          node.contactShadow.material.opacity = Math.max(0.1, baseOp * Math.max(0.3, 1 - lift * 0.65));
        }
      }

      // @dekodaid Dynamic Thermal Heat Shift (cool tone -> glowing molten crimson/orange!)
      if (node.thermalGlow && node.baseMat?.emissive) {
        const heatT = Math.min(1, 0.35 + sceneElapsedSec * 0.65);
        node.baseMat.emissive.setRGB?.(heatT * 0.85, heatT * 0.22, 0.02);
      }

      // @xirooo4k Exploded Multi-Layer Hardware Teardown Stack
      if (node.mesh.userData?.explodeStack) {
        const st = node.mesh.userData.explodeStack;
        const expP = Math.min(1, sceneElapsedSec / 0.85);
        const factor = easeOutBack(expP);
        st.layers.forEach((lr) => {
          lr.mesh.position.y = lr.baseLocalY + lr.idx * st.explodeAmount * factor;
        });
      }

      // @xirooo4k Volumetric Overhead Spotlight Cone Breathing
      if (node.mesh.userData?.spotlightCone) {
        const sp = node.mesh.userData.spotlightCone;
        if (sp.coneMat) sp.coneMat.opacity = 0.14 + Math.sin(tSec * 3.5) * 0.05;
        if (sp.floorDisc) sp.floorDisc.scale.setScalar(0.95 + Math.sin(tSec * 4.2) * 0.06);
      }

      // Floating 3D Callout Pin Bob (hidden in clean_cinematic; physical prop-baked labels stay untouched!)
      if (node.mesh.userData?.calloutPin) {
        node.mesh.visible = !cleanCinematic;
        if (!cleanCinematic) {
          const cp = node.mesh.userData.calloutPin;
          cp.placard.position.y = cp.baseY + Math.sin(tSec * 2.6 + node.seed) * 0.03;
        }
      }
      if (node.mesh.userData?.vectorArrows) {
        node.mesh.visible = !cleanCinematic;
      }

      if (node.mesh.userData?.spinChild) {
        node.mesh.userData.spinChild.rotation.z = tSec * (node.speed || 9.5);
      }
      if (Array.isArray(node.mesh.userData?.spinFans)) {
        node.mesh.userData.spinFans.forEach((f) => {
          f.rotation.z = tSec * 12;
        });
      }
      if (Array.isArray(node.mesh.userData?.ringMeshes)) {
        node.mesh.userData.ringMeshes.forEach((rm) => {
          const s = 0.8 + ((tSec * 1.4 + rm.idx * 0.25) % 1) * 0.65;
          rm.mesh.scale.setScalar(s);
        });
      }
      if (Array.isArray(node.mesh.userData?.bioSpheres)) {
        node.mesh.userData.bioSpheres.forEach((b) => {
          b.mesh.position.y = b.baseY + Math.sin(tSec * 3.5 + b.seed) * 0.04;
        });
      }
      if (node.kind === "fan" || node.kind === "gear") {
        node.mesh.rotation.z = tSec * (node.motion === "spin_reverse" ? -Math.abs(node.speed) : node.speed);
      } else if (node.motion === "spin") {
        node.mesh.rotation.y = node.baseRy + tSec * node.speed;
      } else if (node.motion === "spin_reverse") {
        node.mesh.rotation.y = node.baseRy - tSec * Math.abs(node.speed);
      }
    }

    // @kapten.arsitek Pulsing 3D Force/Flow Vector Arrows
    for (const va of this.customVectors) {
      va.arrows.forEach((ar) => {
        const u = (ar.tOffset + tSec * (va.speed || 1.8) * 0.42) % 1;
        ar.mesh.position.set(
          va.from.x + (va.to.x - va.from.x) * u,
          va.from.y + (va.to.y - va.from.y) * u,
          va.from.z + (va.to.z - va.from.z) * u
        );
        const s = 0.85 + Math.sin(u * Math.PI) * 0.35;
        ar.mesh.scale.setScalar(s);
      });
    }

    for (const fl of this.customFlows) {
      for (const b of fl.balls) {
        const u = (b.tOffset + tSec * fl.speed * 0.35) % 1;
        b.mesh.position.set(
          fl.from[0] + (fl.to[0] - fl.from[0]) * u,
          fl.from[1] + (fl.to[1] - fl.from[1]) * u + Math.sin(u * Math.PI * 2 + tSec * 4) * 0.04,
          fl.from[2] + (fl.to[2] - fl.from[2]) * u
        );
      }
    }

    for (const ps of this.customParticles) {
      ps.items.forEach((it, idx) => {
        const u = (tSec * 0.9 + it.seed) % 1;
        const angle = idx * 0.9 + tSec * 1.5;
        const spread = ps.type === "sparks" ? u * 0.65 : Math.sin(angle) * 0.25;
        it.mesh.position.set(
          ps.origin[0] + Math.cos(angle) * spread,
          ps.origin[1] + (ps.type === "frost" ? -u * 0.75 + 0.5 : u * 0.95),
          ps.origin[2] + Math.sin(angle) * spread
        );
      });
    }

    // 4. ANIMATE CURATED SHOWCASE PROPS
    const p = this.dioramaParts;
    if (hero === "ice_cream") {
      const isFrozen = visual.problemVisual === "rock_ice_block" || (phase === "TAPI" && sceneNum <= 2);
      const isDone = phase === "CLIMAX" || visual.solutionVisual === "waffle_cones";
      if (p.hardIceGroup) p.hardIceGroup.visible = isFrozen;
      if (p.conesGroup) {
        p.conesGroup.visible = isDone;
        p.conesGroup.rotation.y = Math.sin(tSec * 1.4 * motionMul) * 0.22 * motionMul;
        p.conesGroup.position.y = Math.sin(tSec * 2.6 * motionMul) * 0.025 * Math.max(0, motionMul - 0.8);
      }
      if (p.iceBucket) p.iceBucket.visible = sceneNum >= 3 || phase === "JADI" || isDone;
      if (p.iceGroup) p.iceGroup.visible = sceneNum >= 3 || phase === "JADI" || isDone;
      if (p.whiskGroup) {
        p.whiskGroup.visible = !isDone && !isFrozen;
        if (phase === "JADI") {
          p.whiskGroup.rotation.y = tSec * 14;
          p.whiskGroup.position.x = Math.cos(tSec * 4) * 0.16;
          p.whiskGroup.position.z = Math.sin(tSec * 4) * 0.16;
        }
      }
      if (p.iceColdArrows) p.iceColdArrows.visible = phase === "JADI" || visual.solutionVisual === "salt_frost_aura";
      if (p.mixMat) p.mixMat.color.set(isFrozen ? "#bae6fd" : visual.accentColor || "#f9a8d4");
    } else if (hero === "fan_blades") {
      const isSpinning = phase === "CLIMAX" || (phase === "JADI" && sceneNum >= 5) || visual.solutionVisual === "sparkle_shield";
      const isHumming = phase === "TAPI" || visual.problemVisual === "motor_vibrating";
      if (p.shaft) p.shaft.visible = sceneNum >= 3;
      if (p.rotorPivot) {
        p.rotorPivot.visible = sceneNum >= 5 || phase === "CLIMAX";
        if (isSpinning) p.rotorPivot.rotation.z -= 0.28;
        else if (isHumming) p.rotorPivot.rotation.z = Math.sin(tSec * 46) * 0.09;
      }
      if (p.motorGroup) p.motorGroup.position.x = isHumming ? Math.sin(tSec * 52) * 0.04 : 0;
      if (p.capacitor) p.capacitor.visible = sceneNum >= 4;
      if (p.torqueArrows) p.torqueArrows.visible = sceneNum >= 4 || isSpinning;
    } else if (hero === "arowana_fish" || hero === "betta_fish" || hero === "ornamental_fish" || hero === "catfish") {
      const isMurky = visual.problemVisual === "murky_mud" || (phase === "TAPI" && sceneNum >= 3);
      const isFighting = visual.problemVisual === "fish_fighting" || (p.isCupang && phase === "TAPI" && sceneNum === 2);
      const isJumping = visual.problemVisual === "fish_jumping";
      if (p.waterMat) p.waterMat.color.setHex(isMurky ? 0x7c582d : 0x38bdf8);
      if (p.divider) p.divider.visible = p.isCupang && sceneNum >= 3;
      if (p.ketapangLeaf) p.ketapangLeaf.visible = p.isCupang && sceneNum >= 4;
      if (p.meshFence) p.meshFence.visible = sceneNum >= 4 || phase === "CLIMAX";

      const wb = p.waterBounds || {
        minX: -0.95,
        maxX: 0.95,
        minY: 0.14,
        maxY: 0.85,
        minZ: -0.5,
        maxZ: 0.5,
        centerY: 0.45
      };

      (p.fishes || []).forEach((f, idx) => {
        const marginX = Math.min(0.42, Math.max(0.18, (f.halfLen || 0.28) * 1.02));
        const marginZ = Math.min(0.28, Math.max(0.14, (f.halfLen || 0.28) * 0.65));
        const marginY = Math.max(0.06, (f.halfH || 0.08) * 1.15);

        let minX = wb.minX + marginX;
        let maxX = wb.maxX - marginX;
        if (p.divider?.visible) {
          if (idx % 2 === 0) maxX = Math.min(maxX, -0.08 - marginX * 0.6);
          else minX = Math.max(minX, 0.08 + marginX * 0.6);
        }
        if (minX > maxX) {
          const mid = (minX + maxX) * 0.5;
          minX = mid - 0.04;
          maxX = mid + 0.04;
        }
        const minZ = Math.min(wb.maxZ - marginZ, wb.minZ + marginZ);
        const maxZ = Math.max(wb.minZ + marginZ, wb.maxZ - marginZ);
        const minY = Math.min(wb.maxY - marginY, wb.minY + marginY);
        const maxY = Math.max(wb.minY + marginY, wb.maxY - marginY);

        const cx = (minX + maxX) * 0.5;
        const cz = (minZ + maxZ) * 0.5;
        const cy = (minY + maxY) * 0.5 + ((idx % 2) * 2 - 1) * Math.min(0.05, (maxY - minY) * 0.2);
        const ampX = Math.max(0.05, (maxX - minX) * 0.46);
        const ampZ = Math.max(0.04, (maxZ - minZ) * 0.44);
        const ampY = Math.max(0.015, (maxY - minY) * 0.34);

        const omega = (p.isCupang && isFighting ? 2.6 : 1.05) * motionMul;
        const u = tSec * omega + f.seed;

        let x;
        let y;
        let z;
        let vx;
        let vy;
        let vz;

        if (p.isCupang && isFighting) {
          // Agile circular sparring strictly inside water volume
          const fightRadX = Math.min(ampX, 0.32);
          const fightRadZ = Math.min(ampZ, 0.22);
          const ang = u + idx * Math.PI;
          x = cx + Math.cos(ang) * fightRadX;
          z = cz + Math.sin(ang) * fightRadZ;
          y = cy + Math.sin(u * 1.4 + idx) * ampY * 0.5;
          vx = -Math.sin(ang) * fightRadX * omega;
          vz = Math.cos(ang) * fightRadZ * omega;
          vy = Math.cos(u * 1.4 + idx) * ampY * 0.5 * 1.4 * omega;
        } else {
          // Smooth organic figure-8 / curved horizontal swim strictly inside water bounds
          const figMix = 0.45;
          x = cx + Math.sin(u) * ampX;
          z = cz + Math.sin(u * 2.0 + f.seed * 0.5) * ampZ * figMix + Math.cos(u) * ampZ * (1 - figMix);
          vx = Math.cos(u) * ampX * omega;
          vz = (Math.cos(u * 2.0 + f.seed * 0.5) * 2.0 * ampZ * figMix - Math.sin(u) * ampZ * (1 - figMix)) * omega;
          if (isJumping && idx === 0) {
            // Shallow agitated surface skim inside tank (never hovering vertically above tank!)
            const skimWave = Math.sin(u * 1.9);
            const breach = skimWave > 0.35 ? (skimWave - 0.35) / 0.65 : 0;
            y = cy + Math.sin(u * 1.4) * ampY * 0.5 + breach * (maxY - cy + 0.08);
            vy = Math.cos(u * 1.9) * 0.22 * omega;
          } else {
            y = cy + Math.sin(u * 1.35 + idx * 1.2) * ampY;
            vy = Math.cos(u * 1.35 + idx * 1.2) * ampY * 1.35 * omega;
          }
        }

        const clampedX = Math.max(minX, Math.min(maxX, x));
        const clampedZ = Math.max(minZ, Math.min(maxZ, z));
        const clampedY = Math.max(minY, Math.min(isJumping && idx === 0 ? wb.maxY + 0.08 : maxY, y));

        f.group.position.set(clampedX, clampedY, clampedZ);
        // Smooth tangent heading (aligning fish +X nose to horizontal velocity vector (vx, vz))
        f.group.rotation.x = 0;
        f.group.rotation.y = Math.atan2(-vz, vx);
        const maxPitch = isJumping && idx === 0 ? 0.22 : 0.14;
        f.group.rotation.z = Math.max(-maxPitch, Math.min(maxPitch, vy * 0.45));

        if (f.shadowDisc) {
          f.shadowDisc.position.set(clampedX, f.floorY + 0.026, clampedZ);
          f.shadowDisc.rotation.y = f.group.rotation.y;
        }
        if (f.tail) {
          f.tail.rotation.y = Math.PI + Math.sin(tSec * (isFighting ? 16 : 11) + idx) * 0.36;
        }
      });
    } else if (hero === "rice_fish") {
      (p.stalks || []).forEach((s) => {
        s.mesh.rotation.z = Math.sin(tSec * 2.2 + s.seed) * 0.1;
      });
      (p.fishes || []).forEach((f, idx) => {
        const zSpan = 4.2;
        const speedZ = 0.65 * motionMul;
        const z = ((tSec * speedZ + f.seed) % zSpan) - 2.2;
        const laneCenter = idx % 2 === 0 ? -0.2 : 0.2;
        const x = Math.max(-0.38, Math.min(0.38, laneCenter + Math.sin(tSec * 2.1 + f.seed) * 0.11));
        const vx = Math.cos(tSec * 2.1 + f.seed) * 0.11 * 2.1;
        f.group.position.set(x, -0.18 + Math.sin(tSec * 2.5 + idx) * 0.02, z);
        f.group.rotation.x = 0;
        f.group.rotation.y = Math.atan2(-speedZ, vx);
        f.group.rotation.z = 0;
        if (f.tail) f.tail.rotation.y = Math.PI + Math.sin(tSec * 12 + idx) * 0.35;
      });
    } else if (hero === "stingray_pond") {
      const isDry = visual.problemVisual === "dry_seep";
      const isMurky = visual.problemVisual === "murky_mud";
      if (p.rebarGroup) p.rebarGroup.visible = visual.solutionVisual === "concrete_rebar" || sceneNum === 3;
      if (p.sandBed) p.sandBed.visible = sceneNum >= 5 || visual.solutionVisual === "sand_bed" || visual.solutionVisual === "baby_stingrays";
      if (p.filterGroup) p.filterGroup.visible = sceneNum >= 6 || visual.solutionVisual === "filter_sump" || visual.solutionVisual === "baby_stingrays";
      if (p.waterMat) p.waterMat.color.setHex(isMurky ? 0x7c582d : 0x38bdf8);
      if (p.waterBox) p.waterBox.scale.y = isDry ? 0.16 : 1;
      if (p.sumpMesh && Array.isArray(p.sumpMesh.userData?.bioSpheres)) {
        p.sumpMesh.userData.bioSpheres.forEach((b) => {
          b.mesh.position.y = b.baseY + Math.sin(tSec * 4 + b.seed) * 0.04;
        });
      }
      const glideList = [...(p.stingrays || [])];
      if (p.babyRays) {
        p.babyRays.forEach((br) => {
          br.group.visible = phase === "CLIMAX" || visual.solutionVisual === "baby_stingrays";
          if (br.group.visible) glideList.push(br);
        });
      }
      glideList.forEach((sr, idx) => {
        const omega = (1.1 + idx * 0.22) * motionMul;
        const ang = tSec * omega + sr.seed;
        const sx = Math.sin(ang) * 0.56;
        const sz = Math.cos(ang) * 0.32;
        const vx = Math.cos(ang) * 0.56 * omega;
        const vz = -Math.sin(ang) * 0.32 * omega;
        sr.group.position.set(sx, isDry ? 0.1 : 0.17 + Math.cos(tSec * 2 + idx) * 0.035, sz);
        sr.group.rotation.x = 0;
        sr.group.rotation.y = Math.atan2(-vz, vx);
        sr.group.rotation.z = 0;
        const flap = Math.sin(tSec * 6.5 + idx) * 0.24;
        if (sr.leftWing) sr.leftWing.rotation.z = flap;
        if (sr.rightWing) sr.rightWing.rotation.z = -flap;
        if (sr.tail) sr.tail.rotation.y = Math.sin(tSec * 8 + idx) * 0.22;
        if (sr.spineTip) sr.spineTip.visible = visual.problemVisual === "venom_tail" || sceneNum === 7;
      });
    } else if (hero === "bitcoin_bunker") {
      if (p.roomMiner) {
        p.roomMiner.visible = sceneNum <= 2;
        (p.roomMiner.userData?.spinFans || []).forEach((f) => { f.rotation.z = tSec * 14; });
      }
      if (p.soundRings) {
        p.soundRings.visible = sceneNum <= 2 || visual.problemVisual === "sound_waves";
        (p.soundRings.userData?.ringMeshes || []).forEach((rm) => {
          rm.mesh.scale.setScalar(0.75 + ((tSec * 1.6 + rm.idx * 0.25) % 1) * 0.75);
        });
      }
      if (p.bunkerMiner) {
        p.bunkerMiner.visible = sceneNum >= 3;
        (p.bunkerMiner.userData?.spinFans || []).forEach((f) => { f.rotation.z = tSec * 12; });
      }
      if (p.heatArrows) p.heatArrows.visible = sceneNum >= 4 && !p.pltuGroup?.visible;
      if (p.bunkerSpot) p.bunkerSpot.visible = sceneNum >= 7 || visual.solutionVisual === "pltu_loop";
      if (p.solarGroup) p.solarGroup.visible = sceneNum >= 5;
      if (p.pltuGroup) p.pltuGroup.visible = sceneNum >= 7 || visual.solutionVisual === "pltu_loop" || visual.solutionVisual === "house_lit";
      if (p.turbine && p.turbine.userData?.spinChild && p.pltuGroup?.visible) {
        p.turbine.userData.spinChild.rotation.z = tSec * 11;
      }
      if (p.roomBulbMat) {
        const isBlackout = visual.problemVisual === "night_outage" || (sceneNum === 5 && skyMode === "night");
        p.roomBulbMat.emissiveIntensity = isBlackout ? 0.0 : phase === "CLIMAX" ? 1.5 : 0.75;
        p.roomBulbMat.color.setHex(isBlackout ? 0x475569 : 0xfef08a);
      }
    } else if (hero === "supersonic_jet") {
      const showMacro = visual.stage3d?.cameraShot === "macro_plate";
      const isExpanded = visual.solutionVisual === "thermal_expand" || visual.solutionVisual === "sealed_jet" || phase === "CLIMAX";
      if (p.jet) {
        p.jet.visible = !showMacro;
        if (visual.solutionVisual === "afterburner_heat" || visual.solutionVisual === "sealed_jet" || phase === "CLIMAX") {
          p.jet.position.y = 0.56 + Math.sin(tSec * 4) * 0.05;
        }
      }
      if (p.airArrows) p.airArrows.visible = !showMacro;
      if (p.jetPin) p.jetPin.visible = !showMacro;
      if (p.fuelPuddle) p.fuelPuddle.visible = !showMacro && (visual.problemVisual === "fuel_leak" || sceneNum === 1);
      if (p.plateRig) {
        p.plateRig.visible = showMacro;
        if (Array.isArray(p.plateRig.userData?.tiles)) {
          const animGap = isExpanded ? THREE.MathUtils.lerp(1.18, 1.01, Math.min(1, sceneElapsedSec * 1.1)) : 1.18;
          p.plateRig.userData.tiles.forEach((t) => {
            t.mesh.position.set(t.col * t.tw * animGap, 0.07, t.row * t.td * animGap);
          });
        }
      }
    }

    // Hide decorative floating 3D callout pins / arrows inside dioramaGroup when clean_cinematic is active
    // (Physical environment effects like water flow/splashes/ripples, steam, foliage wind & baked prop textures stay active!)
    let hiddenDecorative3dCount = 0;
    if (this.dioramaGroup) {
      this.dioramaGroup.traverse((obj) => {
        if (obj?.userData?.calloutPin || obj?.userData?.vectorArrows) {
          if (cleanCinematic) {
            obj.visible = false;
            hiddenDecorative3dCount += 1;
          } else {
            obj.visible = true;
          }
        }
      });
    }
    this.lastCleanCinematicTelemetry = {
      cleanCinematic,
      hiddenDecorative3dCount,
      cameraShakeSuppressed: cleanCinematic,
      physicalEffectsPreserved: true,
      resolvedShot: shot
    };

    // Animate any curated VT vector_arrows (shared across worlds; suppressed when clean_cinematic is active)
    for (const vecGroup of p.curatedVectors || []) {
      const va = vecGroup?.userData?.vectorArrows;
      if (!va || !vecGroup.visible) continue;
      va.arrows.forEach((ar) => {
        const u = (ar.tOffset + tSec * (va.speed || 1.8) * 0.42) % 1;
        ar.mesh.position.set(
          va.from.x + (va.to.x - va.from.x) * u,
          va.from.y + (va.to.y - va.from.y) * u,
          va.from.z + (va.to.z - va.from.z) * u
        );
        ar.mesh.scale.setScalar(0.85 + Math.sin(u * Math.PI) * 0.35);
      });
    }

    const activeCharactersTelemetry = [
      {
        characterId: charLock?.characterId || "ipul_worker",
        identityHash: charLock?.identityHash || "ipul_worker:locked",
        poseProfile: wkPoseProfile,
        rootPos: [wk.root.position.x, wk.root.position.y, wk.root.position.z],
        rootYaw: wk.root.rotation.y,
        floorY: wkBaseY,
        leftFootMinY: primaryFootMetrics.leftFootMinY,
        rightFootMinY: primaryFootMetrics.rightFootMinY,
        ikLeftReached,
        ikRightReached,
        leftHandWorldPos: [leftHandWorldVec.x, leftHandWorldVec.y, leftHandWorldVec.z],
        rightHandWorldPos: [rightHandWorldVec.x, rightHandWorldVec.y, rightHandWorldVec.z]
      },
      ...(isMultiChar && partnerRig?.root?.visible
        ? [
            {
              characterId: sceneData?.animationPlan?.characters?.[1]?.characterId || "budi_partner",
              identityHash: sceneData?.animationPlan?.characters?.[1]?.identityHash || "budi_partner:locked",
              poseProfile: partnerPoseProfile,
              rootPos: [partnerRig.root.position.x, partnerRig.root.position.y, partnerRig.root.position.z],
              rootYaw: partnerRig.root.rotation.y,
              floorY: stageFloorY,
              leftFootMinY: partnerFootMetrics?.leftFootMinY ?? stageFloorY,
              rightFootMinY: partnerFootMetrics?.rightFootMinY ?? stageFloorY,
              ikLeftReached: partnerIkLeftReached,
              ikRightReached: partnerIkRightReached,
              leftHandWorldPos: [partnerLeftHandWorldVec.x, partnerLeftHandWorldVec.y, partnerLeftHandWorldVec.z],
              rightHandWorldPos: [partnerRightHandWorldVec.x, partnerRightHandWorldVec.y, partnerRightHandWorldVec.z]
            }
          ]
        : [])
    ];

    this.lastFrameTelemetry = {
      shot,
      phase,
      activity,
      motionStep: motionState.stepId,
      workerAction: action,
      workerPoseProfile: wkPoseProfile,
      characterIdentityHash: charLock?.identityHash || "ipul_worker:locked",
      characterRigCount: activeCharactersTelemetry.length,
      characters: activeCharactersTelemetry,
      camera: {
        x: this.camera.position.x,
        y: this.camera.position.y,
        z: this.camera.position.z,
        fov: this.camera.fov,
        dist: activeDist,
        az,
        elev
      },
      worker: {
        isSkinnedHumanoid: Boolean(wk.isSkinnedHumanoid),
        boneCount: wk.boneCount || 0,
        skinnedMeshCount: wk.skinnedMeshes?.length || 0,
        rootX: wk.root.position.x,
        rootY: wk.root.position.y,
        rootZ: wk.root.position.z,
        rootYaw: wk.root.rotation.y,
        floorY: wkBaseY,
        leftFootMinY: primaryFootMetrics.leftFootMinY,
        rightFootMinY: primaryFootMetrics.rightFootMinY,
        hipsY: wk.hips.position.y,
        hipsRotX: wk.hips.rotation.x,
        hipsRotY: wk.hips.rotation.y,
        spineRotX: wk.spine?.rotation?.x ?? 0,
        chestRotX: wk.chest?.rotation?.x ?? 0,
        chestRotY: wk.chest?.rotation?.y ?? 0,
        leftClavicleRotZ: wk.leftClavicle?.rotation?.z ?? 0,
        rightClavicleRotZ: wk.rightClavicle?.rotation?.z ?? 0,
        leftLegRotX: wk.leftLeg?.rotation?.x ?? 0,
        rightLegRotX: wk.rightLeg?.rotation?.x ?? 0,
        leftKneeRotX: wk.leftKnee?.rotation?.x ?? 0,
        rightKneeRotX: wk.rightKnee?.rotation?.x ?? 0,
        leftAnkleRotX: wk.leftAnkle?.rotation?.x ?? 0,
        rightAnkleRotX: wk.rightAnkle?.rotation?.x ?? 0,
        leftArmRotX: wk.leftArm.rotation.x,
        leftArmRotZ: wk.leftArm.rotation.z,
        rightArmRotX: wk.rightArm.rotation.x,
        rightArmRotZ: wk.rightArm.rotation.z,
        hipsQuat: [wk.hips.quaternion.x, wk.hips.quaternion.y, wk.hips.quaternion.z, wk.hips.quaternion.w],
        leftArmQuat: [wk.leftArm.quaternion.x, wk.leftArm.quaternion.y, wk.leftArm.quaternion.z, wk.leftArm.quaternion.w],
        rightArmQuat: [wk.rightArm.quaternion.x, wk.rightArm.quaternion.y, wk.rightArm.quaternion.z, wk.rightArm.quaternion.w],
        leftForearmRotX: wk.leftForearm?.rotation?.x ?? 0,
        rightForearmRotX: wk.rightForearm?.rotation?.x ?? 0,
        leftFingerCurl: fingerCurlLeft,
        rightFingerCurl: fingerCurlRight,
        ikLeftReached,
        ikRightReached,
        ikReachedTarget,
        viseme: {
          activeViseme: activeVisemeState.activeViseme,
          jawOpen: activeVisemeState.jawOpen,
          mouthWidth: activeVisemeState.mouthWidth,
          mouthHeight: activeVisemeState.mouthHeight,
          syncSource: activeVisemeState.syncSource
        },
        leftHandWorldPos: [leftHandWorldVec.x, leftHandWorldVec.y, leftHandWorldVec.z],
        handWorldPos: [rightHandWorldVec.x, rightHandWorldVec.y, rightHandWorldVec.z]
      },
      interactedObject: interactedObjectTelemetry,
      footContact: {
        floorY: wkBaseY,
        leftFootMinY: primaryFootMetrics.leftFootMinY,
        rightFootMinY: primaryFootMetrics.rightFootMinY
      },
      ik: {
        leftReached: ikLeftReached,
        rightReached: ikRightReached,
        reachedTarget: ikReachedTarget,
        handToObjectErrorM: interactedObjectTelemetry?.handToObjectDist ?? 0
      },
      facial: {
        emotion: facialState.emotion,
        blinkAmount: facialState.blinkAmount,
        isBlinking: facialState.isBlinking,
        dialogueAccent: facialState.dialogueAccent,
        gazeIrisX: gazeState.irisX,
        gazeIrisY: gazeState.irisY
      },
      motionIntelligence: {
        intent: actingFrame.intent,
        beatId: actingFrame.beatId,
        gestureLayer: actingFrame.gestureLayer,
        gazeMode: actingFrame.gazeMode,
        vocalEmphasis: actingFrame.vocalEmphasis,
        activeCueWord: actingFrame.activeCueWord,
        variationSignature: actingFrame.variationSignature,
        manualLocked: Boolean(dialogueActingPlan?.manualLocked),
        mugMouthDistanceM:
          interactedObjectTelemetry?.kind === "cup_mug"
            ? Number(
                Math.hypot(
                  (interactedObjectTelemetry.pos?.[0] ?? 0) - (wk.root.position.x + 0.08),
                  (interactedObjectTelemetry.pos?.[1] ?? 0) - (wk.root.position.y + 1.07),
                  (interactedObjectTelemetry.pos?.[2] ?? 0) - (wk.root.position.z + 0.26)
                ).toFixed(4)
              )
            : null
      },
      fishes: [
        ...(p.fishes || []).map((f) => ({
          source: "curated",
          x: f.group.position.x,
          y: f.group.position.y,
          z: f.group.position.z,
          rx: f.group.rotation.x,
          ry: f.group.rotation.y,
          rz: f.group.rotation.z,
          bounds: p.waterBounds || null
        })),
        ...this.customNodes
          .filter((n) => n.isFish || n.motion === "swim")
          .map((n) => ({
            source: "custom_glb",
            x: n.mesh.position.x,
            y: n.mesh.position.y,
            z: n.mesh.position.z,
            rx: n.mesh.rotation.x,
            ry: n.mesh.rotation.y,
            rz: n.mesh.rotation.z,
            bounds: n.swimBounds || null
          }))
      ]
    };

    this.updateAmbientParticles(tSec, phase);

    // Phase 4: Deterministic Secondary Motion (Hair Bangs, Hoodie Drawstrings, Liquid Slosh) + Environmental VFX!
    const prevPos = this._prevWorkerPos || [wk.root.position.x, wk.root.position.y, wk.root.position.z];
    const dtPhys = isContinuousFrame ? Math.max(0.016, frameDtSec) : 0.033;
    const hSpeed = isContinuousFrame
      ? Math.hypot(wk.root.position.x - prevPos[0], wk.root.position.z - prevPos[2]) / dtPhys
      : 0;
    const vVel = isContinuousFrame ? (wk.root.position.y - prevPos[1]) / dtPhys : 0;
    this._prevWorkerPos = [wk.root.position.x, wk.root.position.y, wk.root.position.z];

    const secMotionState = evaluateSecondaryMotionState({
      tSec,
      activity,
      voiceEnergy: vEnergy,
      verticalVel: vVel,
      horizontalSpeed: hSpeed,
      headYaw: wk.head?.rotation?.y || 0,
      headPitch: wk.head?.rotation?.x || 0,
      carriedAccelX: isInteractiveActivity ? Math.sin(tSec * 4.5) * 0.65 : 0,
      carriedAccelY: isInteractiveActivity ? Math.cos(tSec * 3.8) * 0.45 : 0
    });
    applyRigSecondaryMotion(wk, secMotionState);
    const envVfxCounts = this.envVfx
      ? this.envVfx.update({
          tSec,
          sceneElapsedSec,
          phase,
          activity,
          skyMode,
          stageFloorY,
          workerPos: [wk.root.position.x, wk.root.position.y, wk.root.position.z],
          customNodes: this.customNodes,
          secondaryState: secMotionState
        })
      : { steam: 0, water: 0, fire: 0, dust: 0 };

    const frameRenderStartMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    const activeDofAperture =
      shot === "extreme_closeup" ? 0.44 : shot === "closeup_drama" ? 0.34 : shot === "wide_establishing" ? 0.12 : 0.22;
    const postResult = this.postPipeline
      ? this.postPipeline.render(this.scene, this.camera, { dofAperture: activeDofAperture, phase })
      : (this.renderer.render(this.scene, this.camera), { postApplied: false, preset: "direct" });
    const frameRenderMs = Number(((typeof performance !== "undefined" ? performance.now() : Date.now()) - frameRenderStartMs).toFixed(2));
    if (this.lastFrameTelemetry) {
      const matStats = getMaterialSystemStats();
      this.lastFrameTelemetry.rendering = {
        backend: "webgl2",
        webgpuExperimentalAvailable: Boolean(this.webgpuProbe?.webgpuExperimentalAvailable),
        qualityPreset: this.renderQualityPreset,
        executionQualityProfile: this.executionQualityProfile,
        lightingPlanId: this.activeLightingPlanId,
        skyDomeActive: Boolean(this.dioramaParts?.skyDome),
        postApplied: Boolean(postResult?.postApplied),
        dofAmount: postResult?.dofAmount ?? 0,
        physicalPbrActive: Boolean(this.worker?.isCinematicPBR),
        shadowMapEnabled: Boolean(this.renderer?.shadowMap?.enabled),
        toneMappingExposure: this.renderer?.toneMappingExposure ?? 1.16,
        worldBuildMs: this.lastWorldBuildMs || 0,
        frameRenderMs,
        materialStats: matStats,
        styleValidation: this.lastStyleValidation || null,
        rigContractValid: Boolean(this.workerRigContract?.valid),
        visualAssetPlanSummary: this.lastVisualAssetPlan?.summary || null
      };
      this.lastFrameTelemetry.physics = {
        deterministic: true,
        secondaryMotion: secMotionState,
        envVfx: envVfxCounts
      };
      this.lastFrameTelemetry.cinematicDirector = {
        shot,
        movement: camDirector.movement,
        fov: camDirector.fov,
        lookOffsetX: camDirector.lookOffsetX,
        maouRole: maouNarrative.role,
        stageAxisClamped: camDirector.stageAxisClamped
      };
      if (isCreativeWorldMode && this.creativeWorld) {
        // Project active hand contact point to screen-space [0..1] to verify ZERO Maou 2D overlay obstruction!
        let contactScreenPos = null;
        let contactClearOfMaouOverlay = true;
        if (rightHandWorldVec) {
          this.camera.updateMatrixWorld(true);
          const proj = rightHandWorldVec.clone().project(this.camera);
          const sx = (proj.x + 1) * 0.5;
          const sy = (1 - proj.y) * 0.5;
          contactScreenPos = [Number(sx.toFixed(3)), Number(sy.toFixed(3))];
          // Maou 2D presenter occupies bottom-right (x > 0.68 && y > 0.62) and subtitle bar sits at y > 0.89
          contactClearOfMaouOverlay = !(sx > 0.68 && sy > 0.62) && sy < 0.89 && sx >= 0.04 && sx <= 0.96 && sy >= 0.05;
        }
        this.lastFrameTelemetry.creativeWorld = {
          category: this.creativeWorld.spec?.concept?.environmentCategory || "unknown",
          isSynthesizedNovel: Boolean(this.creativeWorld.spec?.concept?.isSynthesizedNovel),
          artDirection: this.creativeWorld.spec?.artDirection?.id || "premium_stylized_3d",
          validationScore: this.creativeWorld.spec?.validation?.semanticCompletenessScore ?? 0,
          validationPassed: Boolean(this.creativeWorld.spec?.validation?.valid),
          actionType: creativeActionFrame?.actionType || "idle",
          lifecycleStage: creativeActionFrame?.lifecycleStage || "idle",
          shotTransitionType,
          shotKey,
          activeShotGrammar,
          footPlanted: Boolean(creativeActionFrame?.footPlanted),
          activeTool: creativeActionFrame?.activeTool || "none",
          dualHandState: creativeContactDiagnostics?.dualHandState || creativeActionFrame?.dualHandState || "fully_unheld",
          anatomicallyReachable: creativeFullBodyIkInfo ? Boolean(creativeFullBodyIkInfo.anatomicallyReachable) : true,
          reachability: creativeFullBodyIkInfo?.reachability || null,
          handToToolErrorM: creativeHandToToolErrorM,
          contact: creativeContactDiagnostics,
          contactScreenPos,
          contactClearOfMaouOverlay,
          cameraCompositionSafe: Boolean(
            (activeActionShot ||
              activeShotGrammar === "establishing_shot" ||
              activeShotGrammar === "medium_action" ||
              activeShotGrammar === "result_reveal" ||
              shot === "wide_establishing" ||
              shot === "side_inspection" ||
              shot === "medium_shot") &&
              contactClearOfMaouOverlay
          ),
          construction: creativeConstructionTelemetry,
          livingBehavior: creativeBehaviorTelemetry
        };
      }
    }

    // Project active 3D hero/interacted object world coordinates into real screen-space [0..1, 0..1]
    // so Maou Virtual Presenter's Dynamic Focus Pointer tracks the exact 3D subject across 9:16, 1:1 & 16:9!
    this.lastFocusScreenPoint = this.computeActiveFocusScreenPoint(interactiveNode, sceneData, wk);
    if (this.lastFrameTelemetry) {
      this.lastFrameTelemetry.focusScreenPoint = this.lastFocusScreenPoint;
      this.lastFrameTelemetry.backWallWidth =
        this.dioramaParts?.backWall?.geometry?.parameters?.width ?? null;
      if (this.renderer?.info) {
        this.lastFrameTelemetry.rendererInfo = {
          drawCalls: postResult?.sceneDrawCalls ?? this.renderer.info.render?.calls ?? 0,
          triangles: postResult?.sceneTriangles ?? this.renderer.info.render?.triangles ?? 0,
          geometries: this.renderer.info.memory?.geometries ?? 0,
          textures: this.renderer.info.memory?.textures ?? 0
        };
      }
    }
  }

  /**
   * Computes live 3D -> 2D screen-space normalized coordinates [0..1, 0..1] of the active 3D subject
   * for Maou Virtual Presenter's Dynamic Focus Pointer.
   */
  computeActiveFocusScreenPoint(interactiveNode = null, sceneData = null, wk = null) {
    try {
      this.camera.updateMatrixWorld(true);
      this.scene.updateMatrixWorld(true);
      const targetWorld = new THREE.Vector3();
      let source = "diorama_center";
      let label = String(sceneData?.presenter?.focusTargetLabel || sceneData?.componentLabel || "").trim();

      const pickMeshCenter = (mesh) => {
        const box = new THREE.Box3().setFromObject(mesh);
        if (!box.isEmpty()) {
          box.getCenter(targetWorld);
          return true;
        }
        mesh.getWorldPosition(targetWorld);
        return true;
      };

      if (interactiveNode?.mesh && interactiveNode.mesh.visible) {
        pickMeshCenter(interactiveNode.mesh);
        source = "interacted_3d_object";
        if (!label) {
          label = String(interactiveNode.label || interactiveNode.kind || "OBJEK 3D")
            .replace(/_/g, " ")
            .toUpperCase()
            .slice(0, 24);
        }
      } else {
        const heroCustom = (this.customNodes || []).find((n) => n?.mesh?.visible && !n.isFloor);
        if (heroCustom?.mesh) {
          pickMeshCenter(heroCustom.mesh);
          source = "custom_3d_node";
          if (!label) {
            label = String(heroCustom.label || heroCustom.kind || "MODEL 3D")
              .replace(/_/g, " ")
              .toUpperCase()
              .slice(0, 24);
          }
        } else if (this.dioramaParts?.focusTarget?.isObject3D) {
          pickMeshCenter(this.dioramaParts.focusTarget);
          source = "diorama_target";
        } else if (wk?.chest) {
          wk.chest.getWorldPosition(targetWorld);
          targetWorld.x += 0.25;
          source = "worker_subject";
        } else {
          targetWorld.set(0, 0.45, 0);
        }
      }

      const ndc = targetWorld.clone().project(this.camera);
      const inView = ndc.z >= -1 && ndc.z <= 1 && Math.abs(ndc.x) <= 1.2 && Math.abs(ndc.y) <= 1.2;
      const normX = Math.max(0.12, Math.min(0.88, (ndc.x + 1) * 0.5));
      const normY = Math.max(0.14, Math.min(0.78, (1 - ndc.y) * 0.5));

      return {
        normX: Number(normX.toFixed(4)),
        normY: Number(normY.toFixed(4)),
        inView,
        label: label.slice(0, 26),
        source,
        worldPos: [
          Number(targetWorld.x.toFixed(3)),
          Number(targetWorld.y.toFixed(3)),
          Number(targetWorld.z.toFixed(3))
        ]
      };
    } catch {
      return null;
    }
  }

  getActiveFocusScreenPoint() {
    return this.lastFocusScreenPoint || null;
  }
}
