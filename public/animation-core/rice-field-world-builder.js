// MaouEdu — High-Craft Stylized Botanical Rice-Field World & Agricultural Tool Builder
// Replaces primitive cylinder+capsule rice stalks and flat neon-green slabs with:
//  - Varied multi-tiller arched rice clumps (curved stems, ribbon leaf blades, compound grain panicles, basal roots)
//  - Distinct PBR dry clay bunds vs glossy wet dark paddy mud vs reflective flooded water & stone-lined irrigation canal
//  - Real functional Wooden & Stone Sluice Gate (pintu air) with iron lift handle & rising water response
//  - Prepared Soil pH / Dolomite Amendment patch, Transplanting Mud Rows with planted seedlings, Pest Clump + Ladybugs
//  - Traditional Saung Sawah bamboo shelter, arched pinnate coconut palms & camera-safe foreground sightlines
//  - 7 dedicated high-craft agricultural tools calibrated to exact INTERACTIVE_OBJECT_CONTACT_SPECS local grip anchors!

import { createBevelBoxGeo } from "../video-engine/procedural-rig-builder.js";
import { buildArticulatedKoiFish } from "./procedural-world-builder.js";
import { summarizeSculptedPipelineStatus } from "./sculpted-glb-asset-pipeline.js";
import { createCalibratedPbrMaterial } from "./premium-pbr-material-system.js";
import { resolveQualityExecutionProfile } from "./art-direction-system.js";

function h2(x, y, s = 1) {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

const RICE_KIND_TO_PRESET = Object.freeze({
  dry_bund_clay: "soil_dry_bund_clay",
  wet_paddy_mud: "soil_wet_paddy_mud",
  canal_stone: "stone_river_masonry",
  woven_bamboo: "wood_bamboo_woven",
  thatch_roof: "thatch_roof",
  palm_bark: "wood_oak_bark",
  lush_grass_edge: "grass_meadow"
});

function makePbrMat(THREE, { kind = null, color = 0xffffff, roughness, metalness, rx = 2, ry = 2, side = THREE.FrontSide, transparent = false, opacity = 1, qualityProfile = "production", artDirectionId = "premium_stylized_3d" } = {}) {
  const preset = RICE_KIND_TO_PRESET[kind] || kind || "soil_dry_bund_clay";
  const overrides = {
    color,
    texKind: kind || preset,
    repeatX: rx,
    repeatY: ry,
    side,
    transparent,
    opacity,
    qualityProfile,
    artDirectionId
  };
  if (roughness !== undefined) overrides.roughness = roughness;
  if (metalness !== undefined) overrides.metalness = metalness;
  return createCalibratedPbrMaterial(THREE, preset, overrides);
}

// ============================================================================
// 1. BOTANICALLY VARIED RICE CLUMP BUILDER (ZERO CYLINDER+CAPSULE REPETITION!)
// ============================================================================

// Shared curved ribbon leaf geometry (arched tapering rice blade)
let SHARED_LEAF_GEO = null;
function getCurvedRiceLeafGeo(THREE) {
  if (SHARED_LEAF_GEO) return SHARED_LEAF_GEO;
  const segs = 6;
  const positions = [];
  const uvs = [];
  const indices = [];
  const length = 0.42;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const width = Math.sin(Math.pow(u, 0.75) * Math.PI) * 0.024 + (1 - u) * 0.008;
    // Graceful botanical arch: rises steeply then curves outward and droops at tip!
    const y = Math.sin(u * Math.PI * 0.72) * length * 0.82;
    const z = Math.pow(u, 1.35) * length * 0.72;
    const midLift = 0.004 * (1 - u);
    positions.push(-width, y, z, width, y + midLift, z);
    uvs.push(0, u, 1, u);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2, b = i * 2 + 1, c = i * 2 + 2, d = i * 2 + 3;
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  SHARED_LEAF_GEO = geo;
  return geo;
}

/**
 * Builds a single organic, multi-tiller botanical rice clump with controlled deterministic
 * variation in height, tiller spread, ribbon leaf orientation, drooping compound grain panicles,
 * basal mud roots, and natural color variation!
 */
export function buildBotanicalRiceClump(THREE, {
  seed = 1,
  maturity = 0.85,
  scale = 1.0,
  isHeroInspectClump = false
} = {}) {
  const clump = new THREE.Group();
  const r1 = h2(seed, 1, 5);
  const r2 = h2(seed, 2, 5);
  const r3 = h2(seed, 3, 5);

  const heightVar = (0.56 + r1 * 0.24) * scale;
  const tillerCount = isHeroInspectClump ? 8 : 5 + Math.floor(r2 * 3);

  // Subtle organic palette variation per clump (never flat uniform neon green!)
  const stemHue = 0.24 + (r1 - 0.5) * 0.040;
  const stemColor = new THREE.Color().setHSL(stemHue, 0.46, 0.28 + r2 * 0.06);
  const leafColor = new THREE.Color().setHSL(stemHue + 0.018, 0.50, 0.33 + r3 * 0.08);
  const grainBaseColor = new THREE.Color().setHSL(0.155 + (r2 - 0.5) * 0.02, 0.58, 0.44 + r1 * 0.06);
  const grainTipColor = new THREE.Color().setHSL(0.112 + (r2 - 0.5) * 0.02, 0.76, 0.54 + r1 * 0.08);

  const stemMat = new THREE.MeshStandardMaterial({ color: stemColor, roughness: 0.76 });
  const leafMat = createCalibratedPbrMaterial(THREE, "foliage_leaf_vein", {
    color: leafColor,
    roughness: 0.60,
    repeatX: 1,
    repeatY: 2,
    side: THREE.DoubleSide
  });
  const sheathLeafColor = stemColor.clone().multiplyScalar(0.84);
  const sheathLeafMat = createCalibratedPbrMaterial(THREE, "foliage_leaf_vein", {
    color: sheathLeafColor,
    roughness: 0.66,
    repeatX: 1,
    repeatY: 1,
    side: THREE.DoubleSide
  });
  const grainMat = new THREE.MeshStandardMaterial({ color: grainTipColor, roughness: 0.58 });
  const grainBaseMat = new THREE.MeshStandardMaterial({ color: grainBaseColor, roughness: 0.64 });
  const rootMat = new THREE.MeshStandardMaterial({ color: 0x433020, roughness: 0.92 });

  // Basal root crown emerging cleanly from dark wet mud
  const rootCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * scale, 0.068 * scale, 0.075, 8), rootMat);
  rootCrown.position.y = 0.022;
  clump.add(rootCrown);

  const leafGeo = getCurvedRiceLeafGeo(THREE);
  const panicleGeo = new THREE.OctahedronGeometry(0.0135 * scale, 0);
  panicleGeo.scale(0.68, 1.45, 0.68);

  for (let t = 0; t < tillerCount; t++) {
    const u = t / tillerCount;
    const az = u * Math.PI * 2 + h2(seed, t + 10, 7) * 0.65;
    const tiltOut = 0.14 + h2(seed, t + 20, 7) * 0.22;
    const h = heightVar * (0.78 + h2(seed, t + 30, 7) * 0.30);

    const tillerGrp = new THREE.Group();
    tillerGrp.rotation.y = az;
    tillerGrp.position.set(Math.cos(az) * 0.022, 0.03, Math.sin(az) * 0.022);

    // 2-segment curved hollow culm stalk (bends naturally under panicle weight!)
    const seg1H = h * 0.54;
    const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0085 * scale, 0.0125 * scale, seg1H, 6), stemMat);
    seg1.position.set(0, seg1H * 0.5, 0.02);
    seg1.rotation.x = tiltOut;
    tillerGrp.add(seg1);

    const upperPivot = new THREE.Group();
    upperPivot.position.set(0, Math.cos(tiltOut) * seg1H, Math.sin(tiltOut) * seg1H + 0.02);
    upperPivot.rotation.x = tiltOut + 0.22 + maturity * 0.18;

    const seg2H = h * 0.46;
    const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.005 * scale, 0.0082 * scale, seg2H, 5), stemMat);
    seg2.position.y = seg2H * 0.5;
    upperPivot.add(seg2);

    // 3-layer organic leaf tiers: darker basal sheath leaf + mid arching ribbon leaf + upper flag leaf!
    if (t % 2 === 0) {
      const basalLeaf = new THREE.Mesh(leafGeo, sheathLeafMat);
      basalLeaf.position.set(0, seg1H * 0.14, 0.015);
      basalLeaf.rotation.set(0.36 + h2(seed, t + 36, 7) * 0.22, (t % 2 ? -0.75 : 0.75), 0);
      basalLeaf.scale.setScalar((0.58 + h2(seed, t + 38, 7) * 0.24) * scale);
      tillerGrp.add(basalLeaf);
    }

    const leaf1 = new THREE.Mesh(leafGeo, leafMat);
    leaf1.position.set(0, seg1H * 0.36, 0.01);
    leaf1.rotation.set(0.18 + h2(seed, t + 40, 7) * 0.28, (t % 2 ? 0.5 : -0.5), 0);
    leaf1.scale.setScalar((0.74 + h2(seed, t + 45, 7) * 0.38) * scale);
    tillerGrp.add(leaf1);

    if (t % 2 === 0 || isHeroInspectClump) {
      const flagLeaf = new THREE.Mesh(leafGeo, leafMat);
      flagLeaf.position.set(0, seg2H * 0.36, 0);
      flagLeaf.rotation.set(0.30, (t % 3 - 1) * 0.85, 0);
      flagLeaf.scale.setScalar(0.64 * scale);
      upperPivot.add(flagLeaf);
    }

    // Compound drooping golden-green grain panicle (clustered small grains cascading along curve!)
    if (maturity > 0.35) {
      const panPivot = new THREE.Group();
      panPivot.position.set(0, seg2H, 0);
      const grainCount = isHeroInspectClump ? 10 : 7;
      for (let g = 0; g < grainCount; g++) {
        const gu = g / (grainCount - 1);
        const dropZ = gu * 0.148 * scale;
        const dropY = Math.sin(gu * Math.PI * 0.65) * 0.048 * scale - gu * gu * 0.118 * scale;
        const sideJit = ((g % 2 === 0 ? 1 : -1) * 0.015 + (h2(seed, t * 13 + g, 11) - 0.5) * 0.011) * scale;
        const grain = new THREE.Mesh(panicleGeo, gu < 0.35 ? grainBaseMat : grainMat);
        grain.position.set(sideJit, dropY, dropZ);
        grain.rotation.set(0.45 + gu * 0.92, g * 0.52, sideJit * 14);
        panPivot.add(grain);
      }
      upperPivot.add(panPivot);
    }

    tillerGrp.add(upperPivot);
    clump.add(tillerGrp);
  }

  // Batch static sub-meshes per material inside this clump (~75 draw calls -> 5 draw calls, 100% identical geometry & wind sway!)
  if (typeof THREE.BufferGeometry === "function" && typeof THREE.Float32BufferAttribute === "function") {
    clump.updateMatrixWorld(true);
    const byMat = new Map();
    const toRemove = [];
    clump.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry?.attributes?.position) return;
      const mat = obj.material;
      if (!byMat.has(mat)) byMat.set(mat, []);
      byMat.get(mat).push(obj);
      toRemove.push(obj);
    });
    const mergedMeshes = [];
    for (const [mat, list] of byMat.entries()) {
      let totalVerts = 0;
      const baked = [];
      for (const m of list) {
        const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        g.applyMatrix4(m.matrixWorld);
        if (!g.attributes.normal) g.computeVertexNormals();
        const pos = g.attributes.position;
        if (!pos) continue;
        totalVerts += pos.count;
        baked.push(g);
      }
      if (totalVerts === 0) continue;
      const posArr = new Float32Array(totalVerts * 3);
      const normArr = new Float32Array(totalVerts * 3);
      const uvArr = new Float32Array(totalVerts * 2);
      let vOff = 0;
      for (const g of baked) {
        const c = g.attributes.position.count;
        posArr.set(g.attributes.position.array, vOff * 3);
        if (g.attributes.normal) normArr.set(g.attributes.normal.array, vOff * 3);
        if (g.attributes.uv) uvArr.set(g.attributes.uv.array, vOff * 2);
        vOff += c;
        g.dispose?.();
      }
      const mergedGeo = new THREE.BufferGeometry();
      mergedGeo.setAttribute("position", new THREE.Float32BufferAttribute(posArr, 3));
      mergedGeo.setAttribute("normal", new THREE.Float32BufferAttribute(normArr, 3));
      mergedGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvArr, 2));
      const mm = new THREE.Mesh(mergedGeo, mat);
      mm.castShadow = true;
      mm.receiveShadow = true;
      mergedMeshes.push(mm);
    }
    if (mergedMeshes.length > 0) {
      while (clump.children.length > 0) clump.remove(clump.children[0]);
      for (const mm of mergedMeshes) clump.add(mm);
    }
  }

  let pestCluster = null;
  let predatorInsects = null;
  if (isHeroInspectClump) {
    // Realistic tiny brown planthopper (wereng) pest cluster clinging to lower stems!
    pestCluster = new THREE.Group();
    const pestMat = new THREE.MeshStandardMaterial({ color: 0x3f230e, roughness: 0.45 });
    for (let p = 0; p < 12; p++) {
      const bug = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), pestMat);
      bug.scale.set(0.75, 0.65, 1.55);
      const a = (p / 12) * Math.PI * 2;
      bug.position.set(Math.cos(a) * 0.065, 0.22 + (p % 4) * 0.075, Math.sin(a) * 0.065);
      pestCluster.add(bug);
    }
    pestCluster.visible = false;
    clump.add(pestCluster);

    // Beneficial crimson ladybugs (predator alami) arriving during biological pest control!
    predatorInsects = new THREE.Group();
    const ladyMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.28 });
    const dotMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 });
    for (let l = 0; l < 4; l++) {
      const lb = new THREE.Group();
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), ladyMat);
      shell.scale.set(0.95, 0.62, 1.15);
      lb.add(shell);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), dotMat);
      head.position.set(0, -0.002, 0.015);
      lb.add(head);
      lb.position.set((l - 1.5) * 0.07, 0.42 + (l % 2) * 0.12, 0.08 + (l % 2) * 0.04);
      predatorInsects.add(lb);
    }
    predatorInsects.visible = false;
    clump.add(predatorInsects);
  }

  return { group: clump, leafMat, stemMat, grainMat, pestCluster, predatorInsects, seed };
}

/**
 * Curved segmented tropical coconut palm with arched pinnate leaf fronds (ZERO low-poly cones!).
 */
function buildCurvedCoconutPalm(THREE, x, z, scale = 1.0, seed = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const barkMat = makePbrMat(THREE, { kind: "palm_bark", roughness: 0.90, rx: 1, ry: 4 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x356e28, roughness: 0.66, side: THREE.DoubleSide });
  const nutMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.78 });

  // 7 tapered curved trunk rings leaning organically
  const segs = 7;
  let curX = 0, curY = 0;
  const leanDir = seed % 2 === 0 ? 1 : -1;
  for (let i = 0; i < segs; i++) {
    const u = i / segs;
    const segH = 0.34 * scale;
    const rBot = (0.12 - u * 0.048) * scale;
    const rTop = (0.11 - u * 0.048) * scale;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH + 0.02, 9), barkMat);
    const tilt = leanDir * (0.04 + u * 0.18);
    seg.position.set(curX + Math.sin(tilt) * segH * 0.5, curY + segH * 0.5, 0);
    seg.rotation.z = -tilt;
    seg.castShadow = true;
    g.add(seg);
    curX += Math.sin(tilt) * segH;
    curY += Math.cos(tilt) * segH;
  }

  const crown = new THREE.Group();
  crown.position.set(curX, curY, 0);
  // Coconut cluster under crown
  for (let c = 0; c < 3; c++) {
    const a = (c / 3) * Math.PI * 2;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.068 * scale, 8, 8), nutMat);
    nut.position.set(Math.cos(a) * 0.07 * scale, -0.06 * scale, Math.sin(a) * 0.07 * scale);
    crown.add(nut);
  }
  // 8 gracefully arching curved fronds built with multi-segment drooping leaf arcs!
  const frondGeo = getCurvedRiceLeafGeo(THREE);
  for (let f = 0; f < 8; f++) {
    const a = (f / 8) * Math.PI * 2 + (seed * 0.4);
    const fr = new THREE.Group();
    fr.rotation.y = a;
    for (const s of [-1, 0, 1]) {
      const blade = new THREE.Mesh(frondGeo, frondMat);
      blade.scale.set((s === 0 ? 3.2 : 1.8) * scale, 2.4 * scale, 2.6 * scale);
      blade.rotation.set(0.28 + (f % 2) * 0.16, s * 0.24, s * 0.35);
      fr.add(blade);
    }
    crown.add(fr);
  }
  g.add(crown);
  return { group: g, crown };
}

/**
 * Traditional Indonesian Saung Sawah (elevated timber + woven bamboo shelter with thatch overhang).
 */
function buildSaungSawahShelter(THREE, x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const woodMat = makePbrMat(THREE, { kind: "palm_bark", color: 0x8b5e34, roughness: 0.80, rx: 1, ry: 2 });
  const bambooMat = makePbrMat(THREE, { kind: "woven_bamboo", roughness: 0.78, rx: 2, ry: 1 });
  const thatchMat = makePbrMat(THREE, { kind: "thatch_roof", roughness: 0.92, rx: 3, ry: 2 });

  // 4 corner timber stilts with grounded river-stone footings (ZERO floating posts!)
  const stoneFootMat = makePbrMat(THREE, { kind: "canal_stone", roughness: 0.88, rx: 1, ry: 1 });
  for (const px of [-0.68, 0.68]) {
    for (const pz of [-0.52, 0.52]) {
      const footing = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.105, 0.12, 8), stoneFootMat);
      footing.position.set(px, 0.02, pz);
      footing.receiveShadow = true;
      g.add(footing);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 1.55, 8), woodMat);
      post.position.set(px, 0.77, pz);
      post.castShadow = true;
      g.add(post);
    }
  }
  // Raised bamboo deck, side safety rail & wooden farm tool crate
  const deck = new THREE.Mesh(createBevelBoxGeo(1.52, 0.10, 1.18, 0.015), bambooMat);
  deck.position.y = 0.42;
  deck.castShadow = true; deck.receiveShadow = true;
  g.add(deck);
  const backWall = new THREE.Mesh(createBevelBoxGeo(1.44, 0.85, 0.06, 0.01), bambooMat);
  backWall.position.set(0, 0.88, -0.52);
  g.add(backWall);

  const sideRailL = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.02, 8), bambooMat);
  sideRailL.rotation.x = Math.PI / 2;
  sideRailL.position.set(-0.68, 0.74, 0);
  g.add(sideRailL);

  const crate = new THREE.Mesh(createBevelBoxGeo(0.28, 0.18, 0.22, 0.012), woodMat);
  crate.position.set(0.36, 0.56, -0.18);
  crate.rotation.y = -0.18;
  crate.castShadow = true;
  g.add(crate);

  // Overhanging pitched thatch gable roof
  const rL = new THREE.Mesh(createBevelBoxGeo(1.18, 0.10, 1.56, 0.02), thatchMat);
  rL.position.set(-0.46, 1.66, 0); rL.rotation.z = 0.44; rL.castShadow = true;
  g.add(rL);
  const rR = new THREE.Mesh(createBevelBoxGeo(1.18, 0.10, 1.56, 0.02), thatchMat);
  rR.position.set(0.46, 1.66, 0); rR.rotation.z = -0.44; rR.castShadow = true;
  g.add(rR);

  // Stored woven jute burlap fertilizer sack with tied neck resting cleanly on Saung deck
  const sackMat = makePbrMat(THREE, { kind: "woven_bamboo", color: 0xb89b6e, roughness: 0.92, rx: 1, ry: 1 });
  const sack = new THREE.Mesh(createBevelBoxGeo(0.28, 0.22, 0.20, 0.05), sackMat);
  sack.position.set(-0.42, 0.58, -0.18);
  sack.rotation.y = 0.25;
  g.add(sack);
  const sackTie = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.06, 8), new THREE.MeshStandardMaterial({ color: 0x784920, roughness: 0.9 }));
  sackTie.position.set(-0.42, 0.71, -0.18);
  g.add(sackTie);

  return g;
}

// ============================================================================
// 2. HIGH-CRAFT AGRICULTURAL INTERACTIVE TOOL BUILDERS (CALIBRATED LOCAL GRIPS!)
// ============================================================================
export function buildAgriculturalToolMesh(THREE, toolName) {
  const g = new THREE.Group();
  g.userData = { toolName };
  const woodMat = createCalibratedPbrMaterial(THREE, "wood_cedar_plank", { color: 0xa66d38, repeatX: 1, repeatY: 2 });
  const steelMat = createCalibratedPbrMaterial(THREE, "metal_brushed_steel", { color: 0xd1d5db, repeatX: 1, repeatY: 1 });
  const darkIronMat = createCalibratedPbrMaterial(THREE, "metal_forged_iron", { color: 0x384556, repeatX: 1, repeatY: 1 });
  const brassMat = createCalibratedPbrMaterial(THREE, "metal_aged_brass", { color: 0xd99b26, repeatX: 1, repeatY: 1 });

  if (toolName === "soil_ph_meter") {
    // Primary grip at [0, 0.03, 0]; dual stainless probes descend cleanly to workingTip [0, -0.25, 0]!
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.42, metalness: 0.12 });
    const body = new THREE.Mesh(createBevelBoxGeo(0.068, 0.145, 0.038, 0.010), bodyMat);
    body.position.set(0, 0.03, 0);
    g.add(body);

    // Dynamic LCD readout face (updates from pH 5.2 Acidic -> pH 6.8 Optimal!)
    let lcdTex = null;
    let lcdCanvas = null;
    if (typeof document !== "undefined") {
      lcdCanvas = document.createElement("canvas");
      lcdCanvas.width = 128; lcdCanvas.height = 64;
      const lctx = lcdCanvas.getContext("2d");
      lctx.fillStyle = "#14532d"; lctx.fillRect(0, 0, 128, 64);
      lctx.fillStyle = "#fde047"; lctx.font = "bold 28px monospace";
      lctx.fillText("pH 5.2", 14, 42);
      lcdTex = new THREE.CanvasTexture(lcdCanvas);
    }
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.052, 0.034),
      new THREE.MeshStandardMaterial({ color: 0xffffff, map: lcdTex, emissive: 0x22c55e, emissiveIntensity: 0.35, roughness: 0.2 })
    );
    screen.position.set(0, 0.062, 0.020);
    g.add(screen);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.03, 10), brassMat);
    collar.position.set(0, -0.055, 0);
    g.add(collar);
    // Dual metallic soil sensor probes reaching exact workingTipLocal [0, -0.25, 0]
    for (const px of [-0.008, 0.008]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0025, 0.19, 8), steelMat);
      rod.position.set(px, -0.155, 0);
      g.add(rod);
    }
    g.userData.lcdCanvas = lcdCanvas;
    g.userData.lcdTex = lcdTex;
  } else if (toolName === "dolomite_scoop") {
    // Primary grip handle at [0, 0, -0.095]; front lip workingTip at [0, -0.015, 0.14]
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.14, 10), woodMat);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0, 0, -0.09);
    g.add(handle);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.17, 14, 1, false, 0, Math.PI * 1.4), steelMat);
    bowl.rotation.x = Math.PI / 2;
    bowl.position.set(0, 0.005, 0.055);
    g.add(bowl);
    const limePile = new THREE.Mesh(
      new THREE.SphereGeometry(0.058, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.92 })
    );
    limePile.scale.set(0.95, 0.52, 1.05);
    limePile.position.set(0, 0.022, 0.06);
    g.add(limePile);
    g.userData.limePile = limePile;
  } else if (toolName === "hoe") {
    // Two-handed cangkul: shaft along Y with grips at +0.22 and -0.18, forged blade at [0, -0.58, 0.16]
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 1.02, 10), woodMat);
    shaft.position.set(0, -0.04, 0);
    g.add(shaft);
    const collar = new THREE.Mesh(createBevelBoxGeo(0.052, 0.055, 0.052, 0.006), darkIronMat);
    collar.position.set(0, -0.54, 0);
    g.add(collar);
    const blade = new THREE.Mesh(createBevelBoxGeo(0.20, 0.018, 0.22, 0.004), darkIronMat);
    blade.position.set(0, -0.56, 0.11);
    blade.rotation.x = 0.24;
    g.add(blade);
  } else if (toolName === "watering_can") {
    // Primary grip on arched top handle [0, 0.17, -0.02]; spout rose tip at [0, 0.12, 0.34]
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.21, 16), steelMat);
    body.position.set(0, 0.0, 0);
    g.add(body);
    const handleArch = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.014, 8, 18, Math.PI), darkIronMat);
    handleArch.rotation.y = Math.PI / 2;
    handleArch.position.set(0, 0.08, -0.02);
    g.add(handleArch);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.028, 0.29, 10), steelMat);
    spout.rotation.x = 1.08;
    spout.position.set(0, 0.04, 0.20);
    g.add(spout);
    const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.018, 0.036, 12), brassMat);
    rose.rotation.x = 1.15;
    rose.position.set(0, 0.115, 0.335);
    g.add(rose);
  } else if (toolName === "pest_sprayer") {
    // Grip on ergonomic neck [0, 0.055, -0.02]; nozzle tip at [0, 0.135, 0.145]
    const bottleMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.35, transparent: true, opacity: 0.88 });
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.062, 0.15, 14), bottleMat);
    tank.position.set(0, -0.04, 0);
    g.add(tank);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.036, 0.08, 12), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 }));
    neck.position.set(0, 0.065, -0.01);
    g.add(neck);
    const nozzleHead = new THREE.Mesh(createBevelBoxGeo(0.036, 0.038, 0.14, 0.008), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38 }));
    nozzleHead.position.set(0, 0.135, 0.045);
    g.add(nozzleHead);
    const trigger = new THREE.Mesh(createBevelBoxGeo(0.014, 0.052, 0.018, 0.004), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }));
    trigger.position.set(0, 0.095, 0.045);
    trigger.rotation.x = -0.35;
    g.add(trigger);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.028, 8), brassMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(0, 0.135, 0.13);
    g.add(tip);
  } else if (toolName === "rice_seedling_bundle") {
    // Primary pinch grip around raffia tie [0, 0.045, 0]; root base at [0, -0.095, 0]
    const rootMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1d, roughness: 0.94 });
    const shootMat = new THREE.MeshStandardMaterial({ color: 0x4d9a1c, roughness: 0.60, side: THREE.DoubleSide });
    const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.026, 10), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85 }));
    tie.position.set(0, 0.045, 0);
    g.add(tie);
    const rootClump = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), rootMat);
    rootClump.scale.set(1.0, 1.45, 1.0);
    rootClump.position.set(0, -0.048, 0);
    g.add(rootClump);
    // Lush unmistakable tuft of 9 young emerald shoots rising clearly ABOVE the pinched fingers!
    const leafGeo = getCurvedRiceLeafGeo(THREE);
    for (let i = 0; i < 9; i++) {
      const blade = new THREE.Mesh(leafGeo, shootMat);
      blade.scale.setScalar(0.72 + (i % 3) * 0.12);
      blade.position.set(0, 0.055, 0);
      blade.rotation.set(-0.08 + (i % 2) * 0.12, (i / 9) * Math.PI * 2, 0.08);
      g.add(blade);
    }
  } else if (toolName === "magnifying_glass") {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.14, 10), woodMat);
    handle.position.set(0, -0.09, 0);
    g.add(handle);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.010, 8, 22), brassMat);
    rim.position.set(0, 0.055, 0);
    g.add(rim);
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.064, 0.064, 0.008, 20),
      new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.42 })
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.055, 0);
    g.add(lens);
  }

  g.traverse((ch) => { if (ch.isMesh) { ch.castShadow = true; ch.receiveShadow = false; } });
  return g;
}

// ============================================================================
// 3. COMPLETE PRODUCTION RICE-FIELD WORLD BUILDER
// ============================================================================
export function buildBotanicalRiceFieldWorld(THREE, spec = null, options = {}) {
  const artDirectionId = spec?.artDirection?.id || options.artDirectionId || "premium_stylized_3d";
  const qualityProfile = options.qualityProfile || "production";
  const qp = resolveQualityExecutionProfile(qualityProfile);
  const root = new THREE.Group();
  root.userData = { creativeWorld: true, category: "rice_field", artDirection: artDirectionId, qualityProfile: qp.id };

  const handles = {
    root,
    spec,
    structures: new Map(),
    livingEntities: [],
    windSwayNodes: [],
    ropeBridgeNodes: [],
    lanternPendulums: [],
    rotatingGears: [],
    conveyorItems: [],
    steamVents: [],
    emissivePulses: [],
    animatedWaterMaterials: [],
    tools: {},
    riceField: {}
  };

  const clayMat = makePbrMat(THREE, { kind: "dry_bund_clay", roughness: 0.92, rx: 3, ry: 4, qualityProfile: qp.id, artDirectionId });
  const mudMat = makePbrMat(THREE, { kind: "wet_paddy_mud", roughness: 0.26, metalness: 0.04, rx: 3, ry: 3, qualityProfile: qp.id, artDirectionId });
  const grassEdgeMat = makePbrMat(THREE, { kind: "lush_grass_edge", roughness: 0.86, rx: 4, ry: 4, qualityProfile: qp.id, artDirectionId });
  const stoneMat = makePbrMat(THREE, { kind: "canal_stone", roughness: 0.84, rx: 3, ry: 1, qualityProfile: qp.id, artDirectionId });
  const woodMat = createCalibratedPbrMaterial(THREE, "wood_weathered_timber", { color: 0x8b5a2b, repeatX: 2, repeatY: 1, qualityProfile: qp.id, artDirectionId });
  const ironMat = createCalibratedPbrMaterial(THREE, "metal_forged_iron", { color: 0x334155, repeatX: 1, repeatY: 1, qualityProfile: qp.id, artDirectionId });

  // 1. Cutaway Layered Earth Foundation Slab
  const baseSoil = new THREE.Mesh(
    createBevelBoxGeo(6.4, 0.78, 5.4, 0.03),
    makePbrMat(THREE, { kind: "wet_paddy_mud", color: 0x6b472b, roughness: 0.94, rx: 3, ry: 1 })
  );
  baseSoil.position.set(0, -0.52, -0.2);
  baseSoil.receiveShadow = true;
  root.add(baseSoil);

  // 2. Central Walkable Earthen Paddy Bund (Pematang Sawah — DRY packed clay walkway at exact Y = 0.000!)
  // Farmer walks and works cleanly along this central bund with crystal-clear foreground camera visibility!
  const centerBund = new THREE.Mesh(createBevelBoxGeo(1.12, 0.24, 4.8, 0.035), clayMat);
  centerBund.position.set(0.0, -0.12, -0.15);
  centerBund.receiveShadow = true;
  root.add(centerBund);

  // Subtle grassy shoulders + damp wet-soil capillary transition band bordering the dry bund!
  const dampEdgeMat = makePbrMat(THREE, { kind: "wet_paddy_mud", color: 0x523b28, roughness: 0.38, bumpScale: 0.032, rx: 2, ry: 6 });
  for (const sx of [-0.52, 0.52]) {
    const turf = new THREE.Mesh(createBevelBoxGeo(0.20, 0.16, 4.75, 0.025), grassEdgeMat);
    turf.position.set(sx, -0.10, -0.15);
    turf.receiveShadow = true;
    root.add(turf);
  }
  const wetShoulderL = new THREE.Mesh(createBevelBoxGeo(0.18, 0.10, 4.68, 0.02), dampEdgeMat);
  wetShoulderL.position.set(-0.62, -0.125, -0.15);
  wetShoulderL.receiveShadow = true;
  root.add(wetShoulderL);

  // Subtle flat stepping stones embedded flush on the dry earthen walkway (y <= 0.002, zero tripping/blocking!)
  for (const [stX, stZ, stR] of [[0.04, 1.05, 0.16], [-0.08, 0.74, 0.14], [0.06, 0.20, 0.15], [-0.05, -0.35, 0.15]]) {
    const stepStone = new THREE.Mesh(new THREE.CylinderGeometry(stR, stR * 1.08, 0.022, 9), stoneMat);
    stepStone.scale.set(1.15, 1.0, 0.85);
    stepStone.position.set(stX, -0.006, stZ);
    stepStone.receiveShadow = true;
    root.add(stepStone);
  }

  // 3. LEFT FLOODED RICE PADDY TERRACE (Wet glossy dark mud + shallow reflective mirror water!)
  const leftMudBed = new THREE.Mesh(createBevelBoxGeo(2.25, 0.16, 4.6, 0.02), mudMat);
  leftMudBed.position.set(-1.68, -0.18, -0.15);
  leftMudBed.receiveShadow = true;
  root.add(leftMudBed);

  const paddyWaterMat = createCalibratedPbrMaterial(THREE, "water_paddy_canal", {
    color: 0x52a8c8,
    roughness: 0.07,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.58,
    repeatX: 3,
    repeatY: 5,
    qualityProfile: qp.id,
    artDirectionId
  });
  handles.animatedWaterMaterials.push({ mat: paddyWaterMat, vx: 0.014, vy: 0.026 });
  const leftPaddyWater = new THREE.Mesh(new THREE.PlaneGeometry(2.16, 4.48, 12, 16), paddyWaterMat);
  leftPaddyWater.rotation.x = -Math.PI / 2;
  leftPaddyWater.position.set(-1.68, -0.075, -0.15);
  leftPaddyWater.receiveShadow = true;
  root.add(leftPaddyWater);

  // 4. PREPARED SOIL pH & DOLOMITE AMENDMENT PATCH (right next to farmer on left paddy shoulder!)
  const soilPatchMat = new THREE.MeshStandardMaterial({
    color: 0x5c3821, // acidic reddish-brown soil -> lightens & gets dusted with dolomite lime!
    roughness: 0.72
  });
  const soilTestPatch = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.50, 0.08, 18), soilPatchMat);
  soilTestPatch.position.set(-0.78, -0.05, 0.52);
  soilTestPatch.receiveShadow = true;
  root.add(soilTestPatch);

  // White Dolomite Lime Dusting Overlay (grows visibly as dolomite particles strike the soil patch!)
  const dolomiteDustMat = new THREE.MeshStandardMaterial({
    color: 0xf5f5f4,
    roughness: 0.92,
    transparent: true,
    opacity: 0.0
  });
  const dolomiteDustPatch = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.016, 18), dolomiteDustMat);
  dolomiteDustPatch.position.set(-0.78, -0.006, 0.52);
  root.add(dolomiteDustPatch);

  // Falling Dolomite Mineral Particle Pool
  const dolomiteParticles = [];
  const doloPartMat = new THREE.MeshStandardMaterial({ color: 0xfafaf9, roughness: 0.88 });
  for (let i = 0; i < 18; i++) {
    const p = new THREE.Mesh(new THREE.DodecahedronGeometry(0.014, 0), doloPartMat);
    p.visible = false;
    root.add(p);
    dolomiteParticles.push(p);
  }

  // 5. RIGHT IRRIGATION CANAL + STONE BANKS + TRANSPLANTING MUD BED!
  // Dressed stone canal walls framing clear flowing irrigation water
  const canalWaterMat = createCalibratedPbrMaterial(THREE, "water_paddy_canal", {
    color: 0x2289b8,
    roughness: 0.09,
    metalness: 0.06,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.74,
    repeatX: 1.5,
    repeatY: 6,
    qualityProfile: qp.id,
    artDirectionId
  });
  handles.animatedWaterMaterials.push({ mat: canalWaterMat, vx: 0.0, vy: -0.095 });
  const canalBed = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 4.6), stoneMat);
  canalBed.position.set(0.98, -0.34, -0.15);
  root.add(canalBed);

  for (const cx of [0.58, 1.38]) {
    const wall = new THREE.Mesh(createBevelBoxGeo(0.14, 0.34, 4.6, 0.015), stoneMat);
    wall.position.set(cx, -0.19, -0.15);
    wall.receiveShadow = true;
    root.add(wall);
  }
  const canalWater = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 4.56), canalWaterMat);
  canalWater.position.set(0.98, -0.18, -0.15);
  root.add(canalWater);

  // FUNCTIONAL WOODEN & STONE IRRIGATION SLUICE GATE (PINTU AIR) at [0.98, 0, -0.58]
  // Handcrafted stone headwalls, timber guide rails, weathered cedar gate plank, waterline moss & forged iron yoke!
  const sluiceGroup = new THREE.Group();
  sluiceGroup.position.set(0.98, 0.0, -0.58);
  for (const gx of [-0.40, 0.40]) {
    const stonePier = new THREE.Mesh(createBevelBoxGeo(0.18, 0.42, 0.24, 0.018), stoneMat);
    stonePier.position.set(gx, -0.08, 0);
    stonePier.castShadow = true;
    stonePier.receiveShadow = true;
    sluiceGroup.add(stonePier);

    const post = new THREE.Mesh(createBevelBoxGeo(0.10, 0.92, 0.12, 0.012), woodMat);
    post.position.set(gx, 0.28, 0);
    post.castShadow = true;
    sluiceGroup.add(post);

    // Forged iron corner bracket bolting timber post to crossbeam
    const bracket = new THREE.Mesh(createBevelBoxGeo(0.12, 0.10, 0.145, 0.008), ironMat);
    bracket.position.set(gx, 0.68, 0);
    sluiceGroup.add(bracket);
  }
  const topBeam = new THREE.Mesh(createBevelBoxGeo(0.98, 0.095, 0.15, 0.012), woodMat);
  topBeam.position.set(0, 0.72, 0);
  topBeam.castShadow = true;
  sluiceGroup.add(topBeam);

  // Vertically Sliding Sluice Gate Board + Mossy Waterline + Iron Lift Handle (FIXED IN WORLD — NEVER FAKED!)
  const sluiceBoard = new THREE.Group();
  sluiceBoard.position.set(0, 0.0, 0);
  const plank = new THREE.Mesh(createBevelBoxGeo(0.72, 0.44, 0.055, 0.008), woodMat);
  plank.position.set(0, -0.06, 0);
  plank.castShadow = true;
  sluiceBoard.add(plank);

  const mossBand = new THREE.Mesh(
    createBevelBoxGeo(0.726, 0.12, 0.059, 0.004),
    new THREE.MeshStandardMaterial({ color: 0x3b5228, roughness: 0.82 })
  );
  mossBand.position.set(0, -0.21, 0);
  sluiceBoard.add(mossBand);

  const plankBrace = new THREE.Mesh(createBevelBoxGeo(0.70, 0.045, 0.072, 0.005), ironMat);
  plankBrace.position.set(0, 0.08, 0);
  sluiceBoard.add(plankBrace);

  // Forged Iron Lift Handle on left side (anchored at exact world [0.76, 0.50 + lift, -0.55]!)
  const liftRod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 10), ironMat);
  liftRod.position.set(-0.22, 0.28, 0.03);
  sluiceBoard.add(liftRod);
  const handleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.036, 10), ironMat);
  handleCollar.position.set(-0.22, 0.48, 0.03);
  sluiceBoard.add(handleCollar);
  const ironHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 12), ironMat);
  ironHandle.rotation.z = Math.PI / 2;
  ironHandle.position.set(-0.22, 0.50, 0.03);
  sluiceBoard.add(ironHandle);
  const sluiceHandleAnchor = new THREE.Object3D();
  sluiceHandleAnchor.position.set(-0.22, 0.50, 0.03);
  sluiceBoard.add(sluiceHandleAnchor);
  sluiceGroup.add(sluiceBoard);

  // Animated Irrigation Surge Stream rushing under the raised sluice gate!
  const irrigationSurge = new THREE.Mesh(
    new THREE.BoxGeometry(0.64, 0.14, 1.35),
    new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 0.25, transparent: true, opacity: 0.78, roughness: 0.08 })
  );
  irrigationSurge.position.set(0, -0.14, 0.65);
  irrigationSurge.visible = false;
  sluiceGroup.add(irrigationSurge);
  root.add(sluiceGroup);

  // Right-side Prepared Wet Mud Transplanting Bed (for Sequence 8 planting & Sequence 9 watering!)
  const rightMudBed = new THREE.Mesh(createBevelBoxGeo(1.52, 0.18, 4.6, 0.02), mudMat);
  rightMudBed.position.set(2.18, -0.15, -0.15);
  rightMudBed.receiveShadow = true;
  root.add(rightMudBed);

  // 4 Planted Young Rice Seedlings appearing cleanly in prepared mud beside the farmer's bund (x=-0.78, z=-0.05..-0.55)
  const plantedSeedlings = [];
  const seedlingCoords = [[-0.82, -0.06, 0.15], [-0.95, -0.06, -0.05], [-0.76, -0.06, -0.25], [-0.98, -0.06, -0.45]];
  for (let s = 0; s < seedlingCoords.length; s++) {
    const youngClump = buildBotanicalRiceClump(THREE, { seed: 90 + s, maturity: 0.18, scale: 0.48 });
    youngClump.group.position.set(...seedlingCoords[s]);
    youngClump.group.visible = false; // becomes visible ONLY upon explicit seedling planting release!
    root.add(youngClump.group);
    plantedSeedlings.push(youngClump);
  }

  // 6. BOTANICAL VARIED RICE PADDY ROWS (CAMERA-SAFE SIGHTLINE: foreground z > 0.85 kept open!)
  const riceClumps = [];
  // Hero Inspection Clump positioned right next to farmer's left-front reach (`[-0.78, -0.08, -0.68]`) for leaf & pest interaction!
  const heroInspectClump = buildBotanicalRiceClump(THREE, { seed: 42, maturity: 0.92, scale: 1.02, isHeroInspectClump: true });
  heroInspectClump.group.position.set(-0.82, -0.08, -0.66);
  root.add(heroInspectClump.group);
  riceClumps.push(heroInspectClump);
  handles.windSwayNodes.push({ node: heroInspectClump.group, amp: 0.032, speed: 1.55, phase: 0.2 });

  // Left paddy botanical terrace rows (rich height, azimuth & grain color variation; zero foreground camera blockers!)
  const leftRows = [
    [-1.42, 0.55], [-2.05, 0.45], [-2.52, 0.32],
    [-1.48, -0.15], [-2.10, -0.22], [-2.55, -0.35],
    [-1.42, -0.85], [-2.05, -0.95], [-2.52, -1.05],
    [-0.95, -1.45], [-1.58, -1.55], [-2.22, -1.62],
    [-1.08, -2.05], [-1.75, -2.10], [-2.40, -2.08]
  ];
  leftRows.forEach(([rx, rz], idx) => {
    const cl = buildBotanicalRiceClump(THREE, {
      seed: 100 + idx * 7,
      maturity: 0.78 + h2(idx, 2, 13) * 0.20,
      scale: 0.86 + h2(idx, 3, 13) * 0.26
    });
    cl.group.position.set(rx, -0.09, rz);
    root.add(cl.group);
    riceClumps.push(cl);
    handles.windSwayNodes.push({ node: cl.group, amp: 0.042, speed: 1.45 + (idx % 4) * 0.22, phase: idx * 0.73 });
  });

  // Right terrace mature rice rows (behind/beside canal, keeping right-front clear for wide/side shots!)
  const rightRows = [
    [1.75, 0.35], [2.32, 0.22],
    [1.72, -0.32], [2.30, -0.45],
    [1.76, -1.02], [2.35, -1.15],
    [1.78, -1.72], [2.35, -1.82]
  ];
  rightRows.forEach(([rx, rz], idx) => {
    const cl = buildBotanicalRiceClump(THREE, {
      seed: 240 + idx * 9,
      maturity: 0.82 + h2(idx, 5, 19) * 0.16,
      scale: 0.88 + h2(idx, 6, 19) * 0.24
    });
    cl.group.position.set(rx, -0.07, rz);
    root.add(cl.group);
    riceClumps.push(cl);
    handles.windSwayNodes.push({ node: cl.group, amp: 0.038, speed: 1.50 + (idx % 3) * 0.2, phase: idx * 0.91 });
  });

  // 7. ANIMATED WATER RIPPLES, SPRAY MIST PLUME & WATERING DROPLETS!
  const waterRipples = [];
  for (let r = 0; r < 6; r++) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.05, 0.078, 22),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.52, roughness: 0.1, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(r < 3 ? 0.98 : -1.55, r < 3 ? -0.085 : -0.07, -0.25 + (r % 3) * 0.65);
    root.add(ring);
    waterRipples.push(ring);
  }

  const sprayMistPuffs = [];
  const mistMat = new THREE.MeshStandardMaterial({ color: 0xd9f99d, emissive: 0x84cc16, emissiveIntensity: 0.22, transparent: true, opacity: 0.48, roughness: 0.9 });
  for (let m = 0; m < 8; m++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.045 + m * 0.008, 8, 6), mistMat);
    puff.visible = false;
    root.add(puff);
    sprayMistPuffs.push(puff);
  }

  const waterArcDrops = [];
  const dropMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 0.25, transparent: true, opacity: 0.82 });
  for (let d = 0; d < 12; d++) {
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), dropMat);
    drop.scale.set(0.7, 1.5, 0.7);
    drop.visible = false;
    root.add(drop);
    waterArcDrops.push(drop);
  }

  // 8. MINAPADI ARTICULATED KOI / TILAPIA FISH SWIMMING IN CLEAR IRRIGATION CANAL!
  const canalFishVariants = ["kohaku_red_white", "yamabuki_gold", "river_trout"];
  for (let f = 0; f < 3; f++) {
    const fish = buildArticulatedKoiFish(THREE, canalFishVariants[f], 0.72);
    fish.root.position.set(0.98, -0.18, 0.85 - f * 0.72);
    root.add(fish.root);
    handles.livingEntities.push({
      id: `minapadi_fish_${f + 1}`,
      species: "koi_fish",
      variant: canalFishVariants[f],
      rig: fish,
      basePos: [0.98, -0.18, 0.85 - f * 0.72],
      bounds: { minX: 0.72, maxX: 1.24, minY: -0.25, maxY: -0.13, minZ: -1.8, maxZ: 1.7 },
      seed: f * 1.9 + 0.4
    });
  }

  // 9. AUTHENTIC RURAL BACKDROP (Stepped Upper Rice Terrace + Saung Sawah + Curved Coconut Palms + Grounded River Rocks!)
  // Stepped upper retaining terrace at z = -2.55 adds authentic terraced Indonesian sawah elevation!
  const upperTerraceWall = new THREE.Mesh(createBevelBoxGeo(6.0, 0.42, 0.95, 0.03), grassEdgeMat);
  upperTerraceWall.position.set(0.0, 0.06, -2.55);
  upperTerraceWall.receiveShadow = true;
  root.add(upperTerraceWall);

  const upperTerraceStone = new THREE.Mesh(createBevelBoxGeo(5.85, 0.24, 0.16, 0.02), stoneMat);
  upperTerraceStone.position.set(0.0, 0.0, -2.10);
  upperTerraceStone.receiveShadow = true;
  root.add(upperTerraceStone);

  // Varied upper-terrace rice clumps framing the elevated horizon cleanly behind character!
  [[-0.75, -2.50], [0.45, -2.52], [1.22, -2.48], [-2.55, -2.55]].forEach(([ux, uz], ui) => {
    const ucl = buildBotanicalRiceClump(THREE, { seed: 400 + ui * 17, maturity: 0.88, scale: 0.92 + (ui % 2) * 0.14 });
    ucl.group.position.set(ux, 0.24, uz);
    root.add(ucl.group);
    riceClumps.push(ucl);
    handles.windSwayNodes.push({ node: ucl.group, amp: 0.034, speed: 1.4 + ui * 0.15, phase: ui * 1.1 });
  });

  // Grounded mossy canal bank rocks & edge grass tufts (strictly outside foreground camera-to-hand sightlines!)
  for (const [rx, rz, rs] of [[0.52, -1.35, 0.11], [1.46, -0.95, 0.13], [1.44, 0.65, 0.12], [-0.56, -1.65, 0.11]]) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 1), stoneMat);
    rock.scale.set(1.2, 0.68, 1.0);
    rock.position.set(rx, -0.02, rz);
    rock.receiveShadow = true;
    root.add(rock);
  }

  const saung = buildSaungSawahShelter(THREE, -1.95, -2.25);
  root.add(saung);

  // Traditional bamboo terrace irrigation culvert pouring gentle water arc into upper left paddy!
  const bambooCulvertMat = createCalibratedPbrMaterial(THREE, "wood_bamboo_woven", { color: 0x7c9343, repeatX: 2, repeatY: 1, qualityProfile: qp.id, artDirectionId });
  const culvertPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.62, 10), bambooCulvertMat);
  culvertPipe.rotation.x = Math.PI * 0.44;
  culvertPipe.position.set(-0.92, 0.14, -2.02);
  culvertPipe.castShadow = true;
  root.add(culvertPipe);
  const culvertStream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.028, 0.28, 8),
    new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 0.16, transparent: true, opacity: 0.76, roughness: 0.08 })
  );
  culvertStream.position.set(-0.92, 0.01, -1.72);
  culvertStream.rotation.x = 0.24;
  root.add(culvertStream);

  // InstancedMesh wild bund grass tufts along earthen edges (strictly behind foreground camera zone z < 1.15!)
  if (typeof THREE.InstancedMesh === "function") {
    const tuftCount = Math.max(24, Math.round(64 * (qp.foliageDensityScale ?? 1.0)));
    const tuftMat = createCalibratedPbrMaterial(THREE, "foliage_leaf_vein", { color: 0x568736, roughness: 0.68, side: THREE.DoubleSide, qualityProfile: qp.id, artDirectionId });
    const tuftMesh = new THREE.InstancedMesh(getCurvedRiceLeafGeo(THREE), tuftMat, tuftCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < tuftCount; i++) {
      const side = i % 2 === 0 ? -0.52 : 0.52;
      const gx = side + (h2(i, 1, 73) - 0.5) * 0.18;
      const gz = -2.0 + (i / tuftCount) * 3.05;
      dummy.position.set(gx, -0.04, gz);
      dummy.rotation.set(0.22 + h2(i, 2, 73) * 0.25, h2(i, 3, 73) * Math.PI * 2, 0);
      const s = 0.28 + h2(i, 4, 73) * 0.24;
      dummy.scale.set(s * 1.2, s * 0.75, s);
      dummy.updateMatrix();
      tuftMesh.setMatrixAt(i, dummy.matrix);
    }
    tuftMesh.instanceMatrix.needsUpdate = true;
    root.add(tuftMesh);
  }

  const palmL = buildCurvedCoconutPalm(THREE, -0.18, -2.72, 1.18, 2);
  const palmR = buildCurvedCoconutPalm(THREE, 2.28, -2.55, 1.08, 5);
  root.add(palmL.group);
  root.add(palmR.group);
  handles.windSwayNodes.push(
    { node: palmL.crown, amp: 0.036, speed: 1.18, phase: 0.4 },
    { node: palmR.crown, amp: 0.034, speed: 1.25, phase: 1.6 }
  );

  // Soft layered atmospheric rolling hills & distant tropical mountain ridges (depth & horizon perspective!)
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x5a854b, roughness: 0.94 });
  const farHillMat = new THREE.MeshStandardMaterial({ color: 0x769f79, roughness: 0.96 });
  const distantMountainMat = new THREE.MeshStandardMaterial({ color: 0x93b5c4, roughness: 0.98 });
  for (const [hx, hz, hr, hsy, tier] of [
    [-2.4, -3.5, 2.2, 0.48, 0], [0.6, -3.7, 2.6, 0.56, 0], [3.1, -3.4, 2.0, 0.42, 0],
    [-0.6, -4.6, 3.6, 0.62, 1], [2.4, -4.9, 3.2, 0.58, 1],
    [-2.8, -6.2, 4.5, 0.85, 2], [1.6, -6.6, 5.2, 0.92, 2]
  ]) {
    const mat = tier === 2 ? distantMountainMat : tier === 1 ? farHillMat : hillMat;
    const hill = new THREE.Mesh(new THREE.SphereGeometry(hr, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mat);
    hill.scale.set(1.45, hsy, 0.72);
    hill.position.set(hx, -0.44, hz);
    root.add(hill);
  }

  // 10. Pre-build ALL 7 Agricultural Tools + attach cleanly to world root
  for (const tName of ["soil_ph_meter", "dolomite_scoop", "hoe", "watering_can", "pest_sprayer", "rice_seedling_bundle", "magnifying_glass"]) {
    const mesh = buildAgriculturalToolMesh(THREE, tName);
    mesh.visible = false;
    root.add(mesh);
    handles.tools[tName] = mesh;
  }

  handles.riceField = {
    soilTestPatch,
    soilPatchMat,
    dolomiteDustPatch,
    dolomiteDustMat,
    dolomiteParticles,
    leftPaddyWater,
    canalWater,
    sluiceGroup,
    sluiceBoard,
    sluiceHandleAnchor,
    irrigationSurge,
    heroInspectClump,
    plantedSeedlings,
    riceClumps,
    waterRipples,
    sprayMistPuffs,
    waterArcDrops,
    sculptedAssetPipeline: summarizeSculptedPipelineStatus([])
  };

  handles.cameraBounds = {
    cx: -0.15,
    cy: 0.72,
    cz: -0.05,
    spanW: 3.1,
    spanH: 1.95,
    spanD: 2.8
  };

  return handles;
}
