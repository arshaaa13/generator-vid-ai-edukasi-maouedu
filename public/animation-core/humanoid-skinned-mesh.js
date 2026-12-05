// MaouEdu Animation Core — Unified THREE.SkinnedMesh Humanoid Character Rig (Phase 2B.2)
// Builds a watertight, zero-ball-joint, multi-bone skinned humanoid body:
//  1) Unified Hoodie SkinnedMesh: torso + ribbed waist hem + sloping trapezius + collar + seamless
//     watertight branched deltoid shoulders + continuous sleeves + 3-loop elbows + forearms + cuffs.
//  2) Unified Pants SkinnedMesh: contoured pelvis + smooth hip transition + continuous thighs +
//     3-loop anatomical knees + tapered shins + ankle cuffs.
//  3) Unified Neck SkinnedMesh: smooth Chest -> Neck -> Head skin deformation.
//  4) Sculpted articulated Head (preserving 100% of facial rig controls), Hands (wrist-to-palm + fingers),
//     and two-segment Sneakers (heel + flexing forefoot toes) with exact y = 0.000 floor calibration.

import {
  HUMANOID_BONE_INDEX,
  computeBindWorldPositions,
  createHumanoidSkeleton
} from "./humanoid-skeleton.js";
import { createStylizedFaceSkinTexture } from "./premium-pbr-material-system.js";

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Helper to create a clean indexed BufferGeometry with normalized 4-bone skin weights.
 */
function createSkinnedBuilder() {
  const positions = [];
  const uvs = [];
  const skinIndices = [];
  const skinWeights = [];
  const groupIndices = [[], []]; // group 0 = primary material, group 1 = trim/accent material

  function addVertex(x, y, z, u, v, weightsList) {
    positions.push(x, y, z);
    uvs.push(u, v);

    // Normalize up to 4 bone influences so sum === 1.0 exactly
    const sorted = (weightsList || [[0, 1]])
      .filter((w) => w && w[1] > 1e-5)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    if (sorted.length === 0) sorted.push([0, 1]);
    let sum = 0;
    for (const w of sorted) sum += w[1];
    const inv = sum > 1e-6 ? 1 / sum : 1;
    while (sorted.length < 4) sorted.push([sorted[0][0], 0]);

    for (let i = 0; i < 4; i++) {
      skinIndices.push(sorted[i][0]);
      skinWeights.push(sorted[i][1] * inv);
    }
    return positions.length / 3 - 1;
  }

  function addTri(a, b, c, matGroup = 0) {
    groupIndices[matGroup].push(a, b, c);
  }

  function addQuad(a, b, c, d, matGroup = 0) {
    // Outward winding for (a,b,c,d): two triangles (a,b,c) and (a,c,d)
    groupIndices[matGroup].push(a, b, c, a, c, d);
  }

  function buildGeometry(THREE) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(skinWeights, 4));

    const mergedIndices = [];
    let offset = 0;
    for (let g = 0; g < groupIndices.length; g++) {
      const arr = groupIndices[g];
      if (arr.length > 0) {
        for (let i = 0; i < arr.length; i++) mergedIndices.push(arr[i]);
        geo.addGroup(offset, arr.length, g);
        offset += arr.length;
      }
    }
    geo.setIndex(mergedIndices);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  return { addVertex, addTri, addQuad, buildGeometry, getVertexCount: () => positions.length / 3 };
}

/**
 * Builds the SINGLE WATERTIGHT Hoodie SkinnedMesh:
 * Torso (24 radial x 16 height rings) with left & right 14-vertex armhole openings seamlessly
 * stitched to 14-sided curved deltoid -> upper arm -> 3-loop elbow -> forearm -> ribbed cuff sleeves.
 */
export function buildUnifiedHoodieGeometry(THREE, bindInfo) {
  const { world: W, metrics: M } = bindInfo;
  const B = HUMANOID_BONE_INDEX;
  const b = createSkinnedBuilder();

  const hipsY = W.hips[1];      // 0.596
  const spineY = W.spine[1];    // 0.736
  const chestY = W.chest[1];    // 0.926
  const neckY = W.neck[1];      // 1.136
  const shoulderX = W.rightUpperArm[0]; // ~0.252
  const shoulderY = W.rightUpperArm[1]; // ~1.056
  const elbowY = W.rightLowerArm[1];    // ~0.816
  const wristY = W.rightHand[1];        // ~0.566

  const N_RAD = 24;
  // 16 anatomical torso cross-sections from hip hem up to hoodie collar
  const torsoRings = [
    { y: hipsY - 0.030, rx: 0.165, rz: 0.120, trim: true, zOff: 0.00 },  // 0: inner bottom hem tuck
    { y: hipsY - 0.010, rx: 0.194, rz: 0.144, trim: true, zOff: 0.00 },  // 1: ribbed waist hem bottom
    { y: hipsY + 0.032, rx: 0.200, rz: 0.148, trim: false, zOff: 0.00 }, // 2: ribbed waist hem top
    { y: hipsY + 0.085, rx: 0.194, rz: 0.144, trim: false, zOff: 0.002 },// 3: lower waist taper
    { y: spineY + 0.005, rx: 0.190, rz: 0.142, trim: false, zOff: 0.004 },// 4: spine level
    { y: spineY + 0.070, rx: 0.202, rz: 0.150, trim: false, zOff: 0.005 },// 5: mid torso ribcage
    { y: chestY - 0.055, rx: 0.214, rz: 0.158, trim: false, zOff: 0.006 },// 6: lower chest
    { y: chestY + 0.010, rx: 0.222, rz: 0.162, trim: false, zOff: 0.005 },// 7: armpit lower border (armhole bottom)
    { y: chestY + 0.062, rx: 0.222, rz: 0.160, trim: false, zOff: 0.003 },// 8: armhole lower-mid
    { y: chestY + 0.108, rx: 0.214, rz: 0.152, trim: false, zOff: 0.001 },// 9: armhole upper-mid
    { y: chestY + 0.146, rx: 0.186, rz: 0.136, trim: false, zOff: -0.002 },// 10: rounded upper shoulder slope
    { y: neckY - 0.018, rx: 0.146, rz: 0.120, trim: false, zOff: -0.004 },// 11: smooth trapezius slope
    { y: neckY + 0.004, rx: 0.118, rz: 0.112, trim: true, zOff: -0.004 }, // 12: collar base
    { y: neckY + 0.032, rx: 0.124, rz: 0.116, trim: true, zOff: -0.003 }, // 13: collar outer rim
    { y: neckY + 0.034, rx: 0.094, rz: 0.092, trim: true, zOff: -0.003 }, // 14: collar inner lip
    { y: neckY - 0.002, rx: 0.082, rz: 0.080, trim: true, zOff: -0.002 }  // 15: collar inner tuck
  ];

  // Smooth anatomical spine/chest/clavicle weights for every torso vertex
  function computeTorsoWeights(x, y, z) {
    const tSpine = smoothstep(hipsY - 0.02, spineY + 0.06, y);
    const tChest = smoothstep(spineY - 0.02, chestY + 0.03, y);
    const tNeck = smoothstep(neckY - 0.035, neckY + 0.038, y);

    let wHips = (1 - tSpine) * 0.85;
    let wSpine = tSpine * (1 - tChest) + (1 - tSpine) * 0.15;
    let wChest = tChest * (1 - tNeck * 0.45);
    let wNeck = tChest * tNeck * 0.45;

    // Lateral shoulder vertices smoothly share weight with Left/Right Clavicle so shoulder shrug deforms naturally!
    const absX = Math.abs(x);
    const clavZoneY = smoothstep(chestY + 0.01, chestY + 0.10, y) * (1 - smoothstep(neckY - 0.01, neckY + 0.025, y));
    const clavZoneX = smoothstep(0.10, 0.215, absX);
    const wClav = clavZoneY * clavZoneX * 0.52;
    const clavBone = x >= 0 ? B.rightClavicle : B.leftClavicle;

    const chestRemain = Math.max(0.05, wChest * (1 - wClav));
    const out = [
      [B.hips, wHips],
      [B.spine, wSpine],
      [B.chest, chestRemain]
    ];
    if (wClav > 0.01) out.push([clavBone, wChest * wClav]);
    else if (wNeck > 0.01) out.push([B.neck, wNeck]);
    return out;
  }

  // Build torso vertex grid [v][u]
  const grid = [];
  for (let v = 0; v < torsoRings.length; v++) {
    const r = torsoRings[v];
    const row = [];
    for (let u = 0; u < N_RAD; u++) {
      const theta = (u / N_RAD) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      // Subtle athletic chest fullness in front (+Z), soft shoulder blade contour in back, and gentle waist fabric folds!
      const chestFactor = smoothstep(spineY, chestY + 0.05, r.y);
      const waistFold = (v >= 2 && v <= 4) ? Math.sin(theta * 6 + v * 1.4) * 0.0032 : 0;
      const frontShape = sinT > 0 ? 1.0 + 0.052 * sinT * chestFactor : 1.0 - 0.025 * Math.abs(sinT) * (1 - chestFactor);
      const x = r.rx * cosT + waistFold * cosT;
      const z = r.rz * sinT * frontShape + r.zOff + waistFold * sinT;
      const idx = b.addVertex(x, r.y, z, u / N_RAD, v / (torsoRings.length - 1), computeTorsoWeights(x, r.y, z));
      row.push({ idx, x, y: r.y, z });
    }
    grid.push(row);
  }

  // Close bottom hip hem cleanly so no hollow view from below
  const bottomCenter = b.addVertex(0, hipsY - 0.028, 0, 0.5, 0, [[B.hips, 1.0]]);
  for (let u = 0; u < N_RAD; u++) {
    const uNext = (u + 1) % N_RAD;
    // Facing -Y (downward)
    b.addTri(bottomCenter, grid[0][u].idx, grid[0][uNext].idx, 1);
  }

  // Emit torso quads, skipping the 4x3 armhole openings on Right (+X: u=22,23,0,1) and Left (-X: u=10,11,12,13) for v=7,8,9
  const isRightArmholeQuad = (u, v) => v >= 7 && v <= 9 && (u === 22 || u === 23 || u === 0 || u === 1);
  const isLeftArmholeQuad = (u, v) => v >= 7 && v <= 9 && (u >= 10 && u <= 13);

  for (let v = 0; v < torsoRings.length - 1; v++) {
    const isTrimBand = (v === 0 || v === 1) || (v >= 12);
    const matGroup = isTrimBand ? 1 : 0;
    for (let u = 0; u < N_RAD; u++) {
      if (isRightArmholeQuad(u, v) || isLeftArmholeQuad(u, v)) continue;
      const uNext = (u + 1) % N_RAD;
      const a = grid[v][u].idx;
      const d = grid[v + 1][u].idx;
      const c = grid[v + 1][uNext].idx;
      const bb = grid[v][uNext].idx;
      // Verified outward normal: (d - a) x (c - a) = T_v x T_u = +radial!
      b.addQuad(a, d, c, bb, matGroup);
    }
  }

  // ==========================================================================
  // SEAMLESS WATERTIGHT BRANCHED SLEEVE LOFT (Left & Right)
  // Stitches directly onto the exact 14 armhole boundary vertices of the torso!
  // ==========================================================================
  const buildBranchedSleeve = (sideSign) => {
    const isRight = sideSign > 0;
    const clavB = isRight ? B.rightClavicle : B.leftClavicle;
    const upB = isRight ? B.rightUpperArm : B.leftUpperArm;
    const lowB = isRight ? B.rightLowerArm : B.leftLowerArm;
    const handB = isRight ? B.rightHand : B.leftHand;

    // Exact 14-vertex CCW boundary loop viewed from outside the armhole (+X or -X)
    const loopCoords = isRight
      ? [
          [22, 7], [22, 8], [22, 9], [22, 10],
          [23, 10], [0, 10], [1, 10], [2, 10],
          [2, 9], [2, 8], [2, 7],
          [1, 7], [0, 7], [23, 7]
        ]
      : [
          [10, 7], [10, 8], [10, 9], [10, 10],
          [11, 10], [12, 10], [13, 10], [14, 10],
          [14, 9], [14, 8], [14, 7],
          [13, 7], [12, 7], [11, 7]
        ];

    const ring0 = loopCoords.map(([u, v]) => grid[v][u]);
    const nLoop = ring0.length; // 14

    // Compute exact angular parameter phi_i for each of the 14 loop vertices in the (U, V) armhole plane
    // Right: U = +Z, V = +Y; Left: U = -Z, V = +Y -> guarantees ZERO twist along the entire sleeve!
    const holeCenterY = (torsoRings[7].y + torsoRings[10].y) * 0.5;
    const holeCenterZ = 0.002;
    const loopAngles = ring0.map((pt) => {
      const uVal = isRight ? (pt.z - holeCenterZ) : -(pt.z - holeCenterZ);
      const vVal = pt.y - holeCenterY;
      return Math.atan2(vVal, uVal);
    });

    // Sleeve loft stations from deltoid shoulder curve -> upper arm -> 3-loop elbow -> forearm -> ribbed cuff!
    const armX = sideSign * shoulderX;
    const stations = [
      // k=1: smooth rounded deltoid slope curving organically from trapezius into upper arm
      {
        cx: sideSign * (shoulderX - 0.020), cy: shoulderY - 0.024, cz: 0,
        tx: sideSign * 0.62, ty: -0.785, rU: 0.069, rV: 0.064, trim: false,
        weights: [[B.chest, 0.28], [clavB, 0.42], [upB, 0.30]]
      },
      // k=2: rounded deltoid cap transitioning smoothly into upper sleeve
      {
        cx: armX, cy: shoulderY - 0.064, cz: 0,
        tx: sideSign * 0.20, ty: -0.980, rU: 0.066, rV: 0.065, trim: false,
        weights: [[clavB, 0.28], [upB, 0.72]]
      },
      // k=3: upper arm top
      {
        cx: armX, cy: shoulderY - 0.102, cz: 0,
        tx: 0, ty: -1, rU: 0.064, rV: 0.064, trim: false,
        weights: [[clavB, 0.08], [upB, 0.92]]
      },
      // k=4: upper arm mid
      {
        cx: armX, cy: (shoulderY + elbowY) * 0.5 - 0.015, cz: 0,
        tx: 0, ty: -1, rU: 0.062, rV: 0.062, trim: false,
        weights: [[upB, 1.0]]
      },
      // k=5: ELBOW LOOP 1 (upper crease guard)
      {
        cx: armX, cy: elbowY + 0.032, cz: 0,
        tx: 0, ty: -1, rU: 0.060, rV: 0.060, trim: false,
        weights: [[upB, 0.82], [lowB, 0.18]]
      },
      // k=6: ELBOW LOOP 2 (exact hinge center — 50/50 smooth volume preservation!)
      {
        cx: armX, cy: elbowY, cz: -0.002,
        tx: 0, ty: -1, rU: 0.060, rV: 0.059, trim: false,
        weights: [[upB, 0.50], [lowB, 0.50]]
      },
      // k=7: ELBOW LOOP 3 (lower crease guard)
      {
        cx: armX, cy: elbowY - 0.032, cz: 0,
        tx: 0, ty: -1, rU: 0.058, rV: 0.058, trim: false,
        weights: [[upB, 0.18], [lowB, 0.82]]
      },
      // k=8: forearm upper-mid
      {
        cx: armX, cy: (elbowY + wristY) * 0.5 + 0.025, cz: 0,
        tx: 0, ty: -1, rU: 0.057, rV: 0.057, trim: false,
        weights: [[lowB, 1.0]]
      },
      // k=9: forearm lower
      {
        cx: armX, cy: wristY + 0.072, cz: 0,
        tx: 0, ty: -1, rU: 0.053, rV: 0.053, trim: false,
        weights: [[lowB, 0.96], [handB, 0.04]]
      },
      // k=10: ribbed cuff start (dark trim)
      {
        cx: armX, cy: wristY + 0.044, cz: 0,
        tx: 0, ty: -1, rU: 0.051, rV: 0.051, trim: true,
        weights: [[lowB, 0.90], [handB, 0.10]]
      },
      // k=11: ribbed cuff rim outer
      {
        cx: armX, cy: wristY + 0.018, cz: 0,
        tx: 0, ty: -1, rU: 0.048, rV: 0.048, trim: true,
        weights: [[lowB, 0.78], [handB, 0.22]]
      },
      // k=12: ribbed cuff inner tuck around wrist
      {
        cx: armX, cy: wristY + 0.016, cz: 0,
        tx: 0, ty: -1, rU: 0.035, rV: 0.035, trim: true,
        weights: [[lowB, 0.55], [handB, 0.45]]
      },
      // k=13: wrist cuff seal inside sleeve
      {
        cx: armX, cy: wristY + 0.042, cz: 0,
        tx: 0, ty: -1, rU: 0.026, rV: 0.026, trim: true,
        weights: [[lowB, 0.55], [handB, 0.45]]
      }
    ];

    const sleeveRings = [ring0.map((p) => p.idx)];
    for (let s = 0; s < stations.length; s++) {
      const st = stations[s];
      const tLen = Math.hypot(st.tx, st.ty) || 1;
      const tx = st.tx / tLen;
      const ty = st.ty / tLen;
      // Exact zero-twist orthonormal cross-section frame (U along ±Z, V in XY plane perpendicular to T)
      const uZ = isRight ? 1 : -1;
      const vX = isRight ? -ty : ty;
      const vY = isRight ? tx : -tx;

      const curRing = [];
      for (let i = 0; i < nLoop; i++) {
        const phi = loopAngles[i];
        const cP = Math.cos(phi);
        const sP = Math.sin(phi);
        const px = st.cx + vX * (sP * st.rV);
        const py = st.cy + vY * (sP * st.rV);
        const pz = st.cz + uZ * (cP * st.rU);

        // Give top deltoid vertices slightly stronger clavicle pull & underarm vertices slightly stronger chest pull!
        let vWeights = st.weights;
        if (s === 0) {
          const isUpperDeltoid = sP > 0;
          vWeights = isUpperDeltoid
            ? [[B.chest, 0.22], [clavB, 0.50], [upB, 0.28]]
            : [[B.chest, 0.46], [clavB, 0.24], [upB, 0.30]];
        }
        const idx = b.addVertex(px, py, pz, i / nLoop, (s + 1) / stations.length, vWeights);
        curRing.push(idx);
      }
      sleeveRings.push(curRing);
    }

    // Stitch consecutive sleeve rings with verified outward winding: (a, b, c, d)
    for (let r = 0; r < sleeveRings.length - 1; r++) {
      const matGroup = r >= 9 ? 1 : 0; // cuffs use trim material
      const ringA = sleeveRings[r];
      const ringB = sleeveRings[r + 1];
      for (let i = 0; i < nLoop; i++) {
        const iNext = (i + 1) % nLoop;
        b.addQuad(ringA[i], ringA[iNext], ringB[iNext], ringB[i], matGroup);
      }
    }
  };

  buildBranchedSleeve(1);
  buildBranchedSleeve(-1);

  return b.buildGeometry(THREE);
}

/**
 * Builds the SINGLE WATERTIGHT Lower-Body Pants SkinnedMesh:
 * Contoured pelvis saddle + smooth left & right continuous trouser legs with 3-loop knees
 * and tapered ankle cuffs tucked cleanly into the sneaker collars.
 */
export function buildUnifiedPantsGeometry(THREE, bindInfo) {
  const { world: W } = bindInfo;
  const B = HUMANOID_BONE_INDEX;
  const b = createSkinnedBuilder();

  const hipsY = W.hips[1];           // 0.596
  const kneeY = W.leftLowerLeg[1];   // 0.311
  const ankleY = W.leftFoot[1];      // 0.026
  const legX = W.rightUpperLeg[0];   // 0.106

  // 1. Sculpted Pelvis / Hip Block (smoothly weighted to Hips + Left/Right UpperLeg so zero hip tear!)
  const N_PELVIS = 20;
  const pelvisRings = [
    { y: hipsY + 0.048, rx: 0.172, rz: 0.128 }, // tucked neatly inside hoodie hem
    { y: hipsY + 0.015, rx: 0.184, rz: 0.136 }, // full hip band
    { y: hipsY - 0.025, rx: 0.182, rz: 0.134 }, // mid pelvis
    { y: hipsY - 0.062, rx: 0.162, rz: 0.118 }, // lower pelvis saddle
    { y: hipsY - 0.088, rx: 0.102, rz: 0.082 }  // crotch taper
  ];

  const pGrid = [];
  for (let v = 0; v < pelvisRings.length; v++) {
    const pr = pelvisRings[v];
    const row = [];
    const legBlend = smoothstep(hipsY + 0.01, hipsY - 0.08, pr.y);
    for (let u = 0; u < N_PELVIS; u++) {
      const th = (u / N_PELVIS) * Math.PI * 2;
      const x = pr.rx * Math.cos(th);
      const z = pr.rz * Math.sin(th);
      const sideRight = smoothstep(-0.04, 0.04, x);
      const sideLeft = 1 - sideRight;
      const wLeg = legBlend * 0.42;
      const weights = [
        [B.hips, 1 - wLeg],
        [B.rightUpperLeg, wLeg * sideRight],
        [B.leftUpperLeg, wLeg * sideLeft]
      ];
      row.push(b.addVertex(x, pr.y, z, u / N_PELVIS, v / (pelvisRings.length - 1), weights));
    }
    pGrid.push(row);
  }
  for (let v = 0; v < pelvisRings.length - 1; v++) {
    for (let u = 0; u < N_PELVIS; u++) {
      const uNext = (u + 1) % N_PELVIS;
      // Same verified outward winding (a, d, c, b) where v goes DOWN: wait — here y DECREASES as v increases!
      // T_v points -Y, T_u at theta=0 points +Z -> T_u x T_v = (0,0,1) x (0,-1,0) = (+1, 0, 0) = OUTWARD!
      // So (a, b, c, d) where b=(u+1,v), c=(u+1,v+1), d=(u,v+1) gives (b-a) x (d-a) = T_u x T_v = OUTWARD!
      b.addQuad(pGrid[v][u], pGrid[v][uNext], pGrid[v + 1][uNext], pGrid[v + 1][u], 0);
    }
  }
  // Close crotch bottom cleanly
  const crotchCenter = b.addVertex(0, hipsY - 0.094, 0, 0.5, 1, [[B.hips, 1.0]]);
  const lastP = pGrid[pGrid.length - 1];
  for (let u = 0; u < N_PELVIS; u++) {
    const uNext = (u + 1) % N_PELVIS;
    b.addTri(crotchCenter, lastP[u], lastP[uNext], 0);
  }

  // 2. Continuous Sculpted Left & Right Trouser Legs with 3-Loop Anatomical Knees!
  const N_LEG = 14;
  const buildSkinnedLeg = (sideSign) => {
    const upB = sideSign > 0 ? B.rightUpperLeg : B.leftUpperLeg;
    const lowB = sideSign > 0 ? B.rightLowerLeg : B.leftLowerLeg;
    const footB = sideSign > 0 ? B.rightFoot : B.leftFoot;
    const cx = sideSign * legX;

    const legStations = [
      // Top of trouser blends seamlessly into pelvis saddle with matched Hips/UpperLeg weights!
      { y: hipsY + 0.008, rx: 0.074, rz: 0.076, cz: 0.0, weights: [[B.hips, 0.68], [upB, 0.32]] },
      { y: hipsY - 0.042, rx: 0.074, rz: 0.078, cz: 0.0, weights: [[B.hips, 0.32], [upB, 0.68]] },
      { y: hipsY - 0.098, rx: 0.071, rz: 0.074, cz: 0.002, weights: [[B.hips, 0.08], [upB, 0.92]] },
      { y: (hipsY + kneeY) * 0.5 - 0.01, rx: 0.068, rz: 0.070, cz: 0.003, weights: [[upB, 1.0]] },
      // 3-LOOP ANATOMICAL KNEE (smooth deep squat & sprint bend without knee collapse!)
      { y: kneeY + 0.036, rx: 0.065, rz: 0.068, cz: 0.004, weights: [[upB, 0.80], [lowB, 0.20]] },
      { y: kneeY,         rx: 0.064, rz: 0.068, cz: 0.006, weights: [[upB, 0.50], [lowB, 0.50]] },
      { y: kneeY - 0.036, rx: 0.062, rz: 0.064, cz: 0.002, weights: [[upB, 0.20], [lowB, 0.80]] },
      // Tapered calf / shin
      { y: (kneeY + ankleY) * 0.5 + 0.02, rx: 0.060, rz: 0.063, cz: -0.003, weights: [[lowB, 1.0]] },
      { y: ankleY + 0.095, rx: 0.056, rz: 0.058, cz: 0.0, weights: [[lowB, 0.96], [footB, 0.04]] },
      // Ankle trouser cuff tucked neatly into sneaker collar
      { y: ankleY + 0.052, rx: 0.054, rz: 0.056, cz: 0.004, weights: [[lowB, 0.85], [footB, 0.15]] },
      { y: ankleY + 0.030, rx: 0.044, rz: 0.046, cz: 0.004, weights: [[lowB, 0.45], [footB, 0.55]] }
    ];

    const lGrid = [];
    for (let s = 0; s < legStations.length; s++) {
      const st = legStations[s];
      const row = [];
      for (let u = 0; u < N_LEG; u++) {
        const th = (u / N_LEG) * Math.PI * 2;
        const x = cx + st.rx * Math.cos(th);
        const z = st.cz + st.rz * Math.sin(th);
        row.push(b.addVertex(x, st.y, z, u / N_LEG, s / (legStations.length - 1), st.weights));
      }
      lGrid.push(row);
    }

    // y decreases with s -> outward winding is (a, b, c, d)
    for (let s = 0; s < legStations.length - 1; s++) {
      for (let u = 0; u < N_LEG; u++) {
        const uNext = (u + 1) % N_LEG;
        b.addQuad(lGrid[s][u], lGrid[s][uNext], lGrid[s + 1][uNext], lGrid[s + 1][u], 0);
      }
    }
  };

  buildSkinnedLeg(-1);
  buildSkinnedLeg(1);

  return b.buildGeometry(THREE);
}

/**
 * Builds the smooth Skinned Neck connecting Chest -> Neck -> Head.
 */
export function buildUnifiedNeckGeometry(THREE, bindInfo) {
  const { world: W } = bindInfo;
  const B = HUMANOID_BONE_INDEX;
  const b = createSkinnedBuilder();

  const neckY = W.neck[1]; // 1.136
  const N_RAD = 14;
  const rings = [
    { y: neckY - 0.025, r: 0.072, weights: [[B.chest, 0.70], [B.neck, 0.30]] },
    { y: neckY + 0.015, r: 0.066, weights: [[B.chest, 0.25], [B.neck, 0.65], [B.head, 0.10]] },
    { y: neckY + 0.055, r: 0.064, weights: [[B.neck, 0.55], [B.head, 0.45]] },
    { y: neckY + 0.095, r: 0.068, weights: [[B.neck, 0.15], [B.head, 0.85]] }
  ];

  const rows = [];
  for (let v = 0; v < rings.length; v++) {
    const r = rings[v];
    const row = [];
    for (let u = 0; u < N_RAD; u++) {
      const th = (u / N_RAD) * Math.PI * 2;
      row.push(b.addVertex(r.r * Math.cos(th), r.y, r.r * Math.sin(th), u / N_RAD, v / (rings.length - 1), r.weights));
    }
    rows.push(row);
  }
  for (let v = 0; v < rings.length - 1; v++) {
    for (let u = 0; u < N_RAD; u++) {
      const uNext = (u + 1) % N_RAD;
      // y increases with v -> outward winding (a, d, c, b)
      b.addQuad(rows[v][u], rows[v + 1][u], rows[v + 1][uNext], rows[v][uNext], 0);
    }
  }
  return b.buildGeometry(THREE);
}

/**
 * Helper rounded bevel box for sculpted sneakers & clothing details.
 */
function createRoundedBevelBox(THREE, w, h, d, r = 0.02) {
  const rr = Math.min(r, w * 0.4, h * 0.4, d * 0.4);
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  shape.moveTo(x + rr, y);
  shape.lineTo(x + w - rr, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + rr);
  shape.lineTo(x + w, y + h - rr);
  shape.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  shape.lineTo(x + rr, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - rr);
  shape.lineTo(x, y + rr);
  shape.quadraticCurveTo(x, y, x + rr, y);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, d - rr * 2),
    bevelEnabled: true,
    bevelThickness: rr,
    bevelSize: rr,
    bevelSegments: 2
  });
  geo.center();
  return geo;
}

/**
 * Builds a SINGLE seamless sculpted animated-film Head BufferGeometry:
 * Refined cranium, soft orbital eye recesses, natural zygomatic cheekbones, tapered jawline,
 * defined chin, and gentle lip plane (ZERO overlapping sphere seams!).
 */
function buildSculptedStylizedHeadGeometry(THREE) {
  const segU = 36;
  const segV = 26;
  const geo = new THREE.SphereGeometry(0.202, segU, segV);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const r = Math.hypot(x, y, z) || 1;
    const nx = x / r;
    const ny = y / r;
    const nz = z / r;

    // 1. Stylized proportions: slightly slender width, gently elongated cranium-to-chin vertical profile
    x *= 0.94;
    y *= 1.07;
    z *= 0.97;

    // 2. Tapered anatomical jawline & soft sculpted chin (ny < 0)
    if (ny < 0.05) {
      const jawT = smoothstep(0.05, -0.78, ny);
      const sideTaper = 1.0 - jawT * 0.23;
      x *= sideTaper;
      // Subtle chin prominence in front (+Z) & clean under-jaw taper in back (-Z)
      if (nz > 0.15) {
        const chinCenter = Math.exp(-Math.pow(nx / 0.36, 2)) * smoothstep(-0.15, -0.68, ny) * smoothstep(0.15, 0.85, nz);
        z += chinCenter * 0.022;
        y -= chinCenter * 0.014;
      } else {
        z *= 1.0 - jawT * 0.14;
      }
    }

    // 3. Soft zygomatic cheekbones (adds warm animated-film facial appeal in 3/4 view!)
    if (nz > 0.25) {
      const cheekL = Math.exp(-(Math.pow((nx + 0.44) / 0.24, 2) + Math.pow((ny + 0.10) / 0.22, 2)));
      const cheekR = Math.exp(-(Math.pow((nx - 0.44) / 0.24, 2) + Math.pow((ny + 0.10) / 0.22, 2)));
      const cheekBoost = (cheekL + cheekR) * smoothstep(0.25, 0.72, nz);
      x += Math.sign(x || 1) * cheekBoost * 0.011;
      z += cheekBoost * 0.010;
    }

    // 4. Gentle brow ridge fullness & subtle orbital eye recesses so glossy eyes sit naturally inside face!
    if (nz > 0.45) {
      const eyeRecL = Math.exp(-(Math.pow((nx + 0.34) / 0.19, 2) + Math.pow((ny - 0.06) / 0.16, 2)));
      const eyeRecR = Math.exp(-(Math.pow((nx - 0.34) / 0.19, 2) + Math.pow((ny - 0.06) / 0.16, 2)));
      z -= (eyeRecL + eyeRecR) * 0.014;

      const browRidge = Math.exp(-Math.pow((ny - 0.26) / 0.13, 2)) * Math.exp(-Math.pow(nx / 0.58, 2));
      z += browRidge * 0.008;
    }

    // 5. Subtle back-of-cranium occiput fullness
    if (nz < -0.35 && ny > -0.15) {
      const occiput = smoothstep(-0.35, -0.85, nz) * Math.exp(-Math.pow((ny - 0.16) / 0.42, 2));
      z -= occiput * 0.012;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds a curved 3D tapered stylized hair lock along a quadratic arc (ZERO flat straight cones!).
 */
function buildCurvedHairLockGeometry(THREE, {
  length = 0.16,
  widthBase = 0.048,
  thickBase = 0.024,
  curveDropZ = 0.032,
  curveSweepX = 0.026,
  segs = 8
} = {}) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const nCross = 6; // smooth lenticular-oval hair strand cross section

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    // Fuller near 22% root-body, graceful sharp stylized taper at tip
    const profile = Math.sin(Math.pow(u, 0.72) * Math.PI * 0.96) * 0.92 + (1 - u) * 0.16;
    const w = widthBase * Math.max(0.03, profile);
    const t = thickBase * Math.max(0.03, profile);

    const cx = curveSweepX * Math.pow(u, 1.55);
    const cy = -length * u;
    const cz = Math.sin(u * Math.PI * 0.78) * curveDropZ;

    for (let k = 0; k < nCross; k++) {
      const a = (k / nCross) * Math.PI * 2;
      const lx = Math.cos(a) * w;
      const lz = Math.sin(a) * t;
      positions.push(cx + lx, cy, cz + lz);
      uvs.push(k / nCross, u);
    }
  }

  for (let i = 0; i < segs; i++) {
    for (let k = 0; k < nCross; k++) {
      const kNext = (k + 1) % nCross;
      const a = i * nCross + k;
      const b = i * nCross + kNext;
      const c = (i + 1) * nCross + kNext;
      const d = (i + 1) * nCross + k;
      indices.push(a, d, c, a, c, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  // Pre-rotate -PI/2 around Z so scene3d.js's `rotation.z = PI/2 + browTilt` aligns the curved arch cleanly HORIZONTAL!
  geo.rotateZ(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a curved tapered stylized eyebrow arch (replaces rigid straight capsules).
 */
function buildSculptedEyebrowGeometry(THREE, sideSign = 1) {
  const segs = 7;
  const nCross = 6;
  const positions = [];
  const uvs = [];
  const indices = [];
  const halfSpan = 0.036;

  for (let i = 0; i <= segs; i++) {
    const u = i / segs; // 0 = inner nose side, 1 = outer temple tail
    const sx = sideSign * (-halfSpan + u * halfSpan * 2);
    const archY = Math.sin(u * Math.PI * 0.85) * 0.0085 - u * 0.002;
    const curveZ = -Math.pow(u - 0.32, 2) * 0.012;
    const rad = (0.0098 * (1 - u * 0.45)) * (0.72 + Math.sin(u * Math.PI) * 0.35);

    for (let k = 0; k < nCross; k++) {
      const a = (k / nCross) * Math.PI * 2;
      positions.push(sx, archY + Math.sin(a) * rad * 0.85, curveZ + Math.cos(a) * rad * 0.72);
      uvs.push(u, k / nCross);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let k = 0; k < nCross; k++) {
      const kNext = (k + 1) % nCross;
      const a = i * nCross + k;
      const b = i * nCross + kNext;
      const c = (i + 1) * nCross + kNext;
      const d = (i + 1) * nCross + k;
      if (sideSign > 0) indices.push(a, b, c, a, c, d);
      else indices.push(a, c, b, a, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  // Pre-rotate -PI/2 around Z so scene3d.js's `rotation.z = PI/2 + browTilt` aligns the curved arch cleanly HORIZONTAL!
  geo.rotateZ(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Validates that a skinned humanoid rig satisfies the MaouEdu 25-bone compatibility contract:
 * skeleton count, bone names, normalized skin weights (sum === 1), finite geometry, & hand sockets.
 */
export function validateSkinnedRigContract(rig) {
  const issues = [];
  if (!rig?.root || !rig?.skeleton) {
    return { valid: false, issues: ["MISSING_RIG_OR_SKELETON"], stats: null };
  }
  const boneCount = rig.boneArray?.length || rig.skeleton.bones?.length || 0;
  if (boneCount !== 25) issues.push(`INVALID_BONE_COUNT_${boneCount}_EXPECTED_25`);

  const requiredBones = [
    "hips", "spine", "chest", "neck", "head",
    "leftClavicle", "leftUpperArm", "leftLowerArm", "leftHand", "leftFingers", "leftThumb",
    "rightClavicle", "rightUpperArm", "rightLowerArm", "rightHand", "rightFingers", "rightThumb",
    "leftUpperLeg", "leftLowerLeg", "leftFoot", "leftToes",
    "rightUpperLeg", "rightLowerLeg", "rightFoot", "rightToes"
  ];
  for (const b of requiredBones) {
    if (!rig.bones?.[b]) issues.push(`MISSING_CANONICAL_BONE_${b}`);
  }

  let totalVertices = 0;
  let unnormalizedWeights = 0;
  let nanPositions = 0;
  for (const sm of rig.skinnedMeshes || []) {
    const geo = sm?.geometry;
    const pos = geo?.attributes?.position;
    const sw = geo?.attributes?.skinWeight;
    if (!pos || !sw) {
      issues.push(`SKINNED_MESH_MISSING_ATTRS_${sm?.name || "unnamed"}`);
      continue;
    }
    totalVertices += pos.count;
    for (let i = 0; i < pos.count; i++) {
      if (!Number.isFinite(pos.getX(i)) || !Number.isFinite(pos.getY(i)) || !Number.isFinite(pos.getZ(i))) {
        nanPositions++;
      }
      const sum = sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i);
      if (Math.abs(sum - 1.0) > 0.005) unnormalizedWeights++;
    }
  }

  if (nanPositions > 0) issues.push(`NAN_VERTEX_POSITIONS_${nanPositions}`);
  if (unnormalizedWeights > 0) issues.push(`UNNORMALIZED_SKIN_WEIGHTS_${unnormalizedWeights}`);
  if (!rig.rightHandSocket || !rig.leftHandSocket) issues.push("MISSING_HAND_GRIP_SOCKETS");
  if ((rig.rightFingerTipRefs?.length || 0) < 4 || !rig.rightThumbTipRef) issues.push("MISSING_DISTAL_FINGER_PROBES");
  if (typeof rig.applyHandGripPose !== "function") issues.push("MISSING_APPLY_HAND_GRIP_POSE");

  return {
    valid: issues.length === 0,
    issues,
    stats: {
      boneCount,
      skinnedMeshCount: (rig.skinnedMeshes || []).length,
      totalSkinnedVertices: totalVertices,
      unnormalizedWeights,
      nanPositions,
      hasHandSockets: Boolean(rig.rightHandSocket && rig.leftHandSocket),
      fingerProbeCount: (rig.rightFingerTipRefs?.length || 0) + (rig.leftFingerTipRefs?.length || 0)
    }
  };
}

/**
 * Creates a complete Phase 2B Unified SkinnedMesh Humanoid Character Rig.
 * Maintains 100% API compatibility with Phase 1 / Phase 2A scene3d.js rig fields AND exposes
 * standardized 25-bone skeleton, SkinnedMesh array, clavicle/spine/toe bones, and retarget hooks.
 */
export function createSkinnedHumanoidRig(THREE, options = {}) {
  const {
    contactShadowTex = null,
    appearanceOverride = null,
    proportions = {},
    characterId = "ipul_worker"
  } = options;

  const app = appearanceOverride || {};
  // Calibrated non-plastic PBR responses: velvety matte skin (0.64), woven cotton fabric (0.78),
  // dark twill trousers (0.82), satin hair (0.52), matte rubber soles (0.78)
  const skinMat = new THREE.MeshStandardMaterial({ color: app.skinColor || 0xeeb88c, roughness: 0.64, metalness: 0.0 });
  const blushMat = new THREE.MeshStandardMaterial({ color: app.blushColor || 0xfb7185, roughness: 0.72, transparent: true, opacity: 0.28 });
  const hoodieMat = new THREE.MeshStandardMaterial({ color: app.hoodieColor || 0x14b8a6, roughness: 0.78, metalness: 0.02 });
  const hoodieDarkMat = new THREE.MeshStandardMaterial({ color: app.hoodieTrimColor || 0x0f766e, roughness: 0.82, metalness: 0.02 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: app.pantsColor || 0x1e293b, roughness: 0.84, metalness: 0.02 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: app.shoeColor || 0xf8fafc, roughness: 0.46, metalness: 0.04 });
  const shoeSoleMat = new THREE.MeshStandardMaterial({ color: app.shoeSoleColor || 0xef4444, roughness: 0.82, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: app.hairColor || 0x18181b, roughness: 0.52, metalness: 0.08 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.62, metalness: 0.08 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.30, metalness: 0.82 });

  const skelBundle = createHumanoidSkeleton(THREE, { proportions, characterId });
  const { root, bones, boneArray, skeleton, metrics, offsets } = skelBundle;
  const bindInfo = computeBindWorldPositions(proportions);

  // Soft Ground Contact Shadow strictly flush at floor plane (y = 0.003 in root space)
  let contactShadow = null;
  if (contactShadowTex) {
    contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.72),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.52,
        depthWrite: false
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.003, 0.02);
    contactShadow.userData.isContactShadow = true;
    root.add(contactShadow);
  }

  // Ensure bind matrices are computed from exact calibrated rest pose before binding SkinnedMeshes!
  root.updateMatrixWorld(true);

  // 1. Unified Hoodie SkinnedMesh (Torso + Deltoid Shoulders + Sleeves + 3-Loop Elbows + Forearms + Cuffs + Collar)
  const hoodieGeo = buildUnifiedHoodieGeometry(THREE, bindInfo);
  const hoodieSkinned = new THREE.SkinnedMesh(hoodieGeo, [hoodieMat, hoodieDarkMat]);
  hoodieSkinned.name = `${characterId}_hoodie_skinned`;
  hoodieSkinned.castShadow = true;
  hoodieSkinned.receiveShadow = true;
  hoodieSkinned.frustumCulled = false;
  hoodieSkinned.bind(skeleton);
  root.add(hoodieSkinned);

  // 2. Unified Pants SkinnedMesh (Contoured Pelvis + Continuous Thighs + 3-Loop Knees + Shins + Ankle Cuffs)
  const pantsGeo = buildUnifiedPantsGeometry(THREE, bindInfo);
  const pantsSkinned = new THREE.SkinnedMesh(pantsGeo, pantsMat);
  pantsSkinned.name = `${characterId}_pants_skinned`;
  pantsSkinned.castShadow = true;
  pantsSkinned.receiveShadow = true;
  pantsSkinned.frustumCulled = false;
  pantsSkinned.bind(skeleton);
  root.add(pantsSkinned);

  // 3. Unified Skinned Neck (Chest -> Neck -> Head smooth deformation)
  const neckGeo = buildUnifiedNeckGeometry(THREE, bindInfo);
  const neckSkinned = new THREE.SkinnedMesh(neckGeo, skinMat);
  neckSkinned.name = `${characterId}_neck_skinned`;
  neckSkinned.castShadow = true;
  neckSkinned.frustumCulled = false;
  neckSkinned.bind(skeleton);
  root.add(neckSkinned);

  // Subtle Clothing & Workwear Details mounted cleanly to Hips, Spine & Chest so they deform organically
  const pocket = new THREE.Mesh(createRoundedBevelBox(THREE, 0.24, 0.11, 0.032, 0.012), hoodieDarkMat);
  pocket.position.set(0, 0.03, 0.146);
  pocket.castShadow = true;
  bones.spine.add(pocket);

  // Sculpted utility waist belt + brass buckle (adds clothing silhouette & grounded waist landmark!)
  const beltBand = new THREE.Mesh(new THREE.CylinderGeometry(0.198, 0.200, 0.036, 20), leatherMat);
  beltBand.scale.set(1.0, 1.0, 0.76);
  beltBand.position.set(0, 0.012, 0.002);
  bones.hips.add(beltBand);
  const beltBuckle = new THREE.Mesh(createRoundedBevelBox(THREE, 0.056, 0.044, 0.018, 0.006), brassMat);
  beltBuckle.position.set(0, 0.012, 0.154);
  bones.hips.add(beltBuckle);

  // Subtle tailored workwear folded collar, stitched center placket with matte buttons, shoulder yoke & pocket (seated flush!)
  const placket = new THREE.Mesh(createRoundedBevelBox(THREE, 0.024, 0.19, 0.010, 0.004), hoodieDarkMat);
  placket.position.set(0, 0.072, 0.128);
  bones.chest.add(placket);

  const buttonMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.52, metalness: 0.08 });
  for (let bi = 0; bi < 4; bi++) {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.0056, 0.0056, 0.005, 10), buttonMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0, 0.136 - bi * 0.042, 0.134);
    bones.chest.add(btn);
  }

  // Curved folded work-shirt collar hugging neck cleanly from front lapels around to back nape
  const collarCurve = new THREE.Mesh(
    new THREE.TorusGeometry(0.098, 0.019, 8, 22, Math.PI * 1.55),
    hoodieDarkMat
  );
  collarCurve.rotation.set(Math.PI / 2 + 0.18, 0, Math.PI * 0.725);
  collarCurve.scale.set(1.06, 0.96, 1.0);
  collarCurve.position.set(0, 0.186, -0.008);
  collarCurve.castShadow = true;
  bones.chest.add(collarCurve);

  const collarLeft = new THREE.Mesh(createRoundedBevelBox(THREE, 0.056, 0.030, 0.022, 0.008), hoodieDarkMat);
  collarLeft.position.set(-0.048, 0.180, 0.092);
  collarLeft.rotation.set(0.24, 0.26, -0.32);
  bones.chest.add(collarLeft);

  const collarRight = new THREE.Mesh(createRoundedBevelBox(THREE, 0.056, 0.030, 0.022, 0.008), hoodieDarkMat);
  collarRight.position.set(0.048, 0.180, 0.092);
  collarRight.rotation.set(0.24, -0.26, 0.32);
  bones.chest.add(collarRight);

  const chestPocket = new THREE.Mesh(createRoundedBevelBox(THREE, 0.074, 0.074, 0.012, 0.005), hoodieDarkMat);
  chestPocket.position.set(0.086, 0.074, 0.116);
  chestPocket.rotation.y = 0.26;
  bones.chest.add(chestPocket);

  const pocketFlap = new THREE.Mesh(createRoundedBevelBox(THREE, 0.078, 0.022, 0.014, 0.005), hoodieMat);
  pocketFlap.position.set(0.087, 0.104, 0.118);
  pocketFlap.rotation.y = 0.26;
  bones.chest.add(pocketFlap);

  const pocketBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.006, 10), brassMat);
  pocketBtn.rotation.x = Math.PI / 2;
  pocketBtn.position.set(0.088, 0.102, 0.126);
  bones.chest.add(pocketBtn);

  // Subtle rolled sleeve cuffs with double-band fabric thickness at both wrists
  [-1, 1].forEach((sideSign) => {
    const forearmBone = sideSign > 0 ? bones.rightLowerArm : bones.leftLowerArm;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.053, 0.044, 16), hoodieDarkMat);
    cuff.position.set(0, -metrics.lowerArmLen + 0.046, 0);
    cuff.castShadow = true;
    forearmBone.add(cuff);
    const cuffRim = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.007, 6, 16), hoodieMat);
    cuffRim.rotation.x = Math.PI / 2;
    cuffRim.position.set(0, -metrics.lowerArmLen + 0.068, 0);
    forearmBone.add(cuffRim);
  });

  const hoodBack = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hoodieDarkMat);
  hoodBack.scale.set(1.10, 0.58, 0.82);
  hoodBack.position.set(0, 0.172, -0.105);
  hoodBack.rotation.x = -0.35;
  bones.chest.add(hoodBack);

  const stringMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.78 });
  const secondaryCords = [];
  [-0.040, 0.040].forEach((sx) => {
    const cord = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.072, 4, 8), stringMat);
    cord.position.set(sx, 0.126, 0.133);
    const baseRz = sx > 0 ? -0.05 : 0.05;
    cord.rotation.z = baseRz;
    bones.chest.add(cord);
    secondaryCords.push({ mesh: cord, baseRz });
  });

  // 4. Sculpted Expressive Head — Single Seamless Animated-Film Sculpted Cranium, Cheekbones & Jaw!
  const head = bones.head;
  const faceTex = createStylizedFaceSkinTexture(THREE, app.skinColor || "#eeb88c");
  const headSkinMat = faceTex
    ? new THREE.MeshStandardMaterial({ color: app.skinColor || 0xeeb88c, map: faceTex, roughness: 0.60, metalness: 0.0 })
    : skinMat;
  const headMesh = new THREE.Mesh(buildSculptedStylizedHeadGeometry(THREE), headSkinMat);
  headMesh.name = `${characterId}_sculpted_head`;
  headMesh.position.set(0, 0.012, 0.004);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  head.add(headMesh);

  // Sculpted Ears with Outer Helix Rim, Inner Concha Shadow Recess & Natural 14-deg Tilt!
  const earRecessMat = new THREE.MeshStandardMaterial({ color: 0xc98f6c, roughness: 0.72, metalness: 0.0 });
  [-1, 1].forEach((es) => {
    const earGrp = new THREE.Group();
    earGrp.position.set(es * 0.188, 0.006, -0.010);
    earGrp.rotation.set(0.06, -es * 0.24, -es * 0.08);
    const earOuter = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 12), skinMat);
    earOuter.scale.set(0.44, 1.12, 0.78);
    earOuter.castShadow = true;
    earGrp.add(earOuter);
    const earHelix = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0075, 6, 14, Math.PI * 1.45), skinMat);
    earHelix.rotation.y = es * Math.PI * 0.5;
    earHelix.rotation.z = -0.35;
    earHelix.position.set(es * 0.005, 0.004, 0.002);
    earGrp.add(earHelix);
    const earConcha = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), earRecessMat);
    earConcha.scale.set(0.35, 0.92, 0.68);
    earConcha.position.set(es * 0.009, -0.002, 0.004);
    earGrp.add(earConcha);
    head.add(earGrp);
  });

  // Designed Layered Stylized Hair Cap + 11 Curved Tapered 3D Hair Locks (ZERO straight cones!)
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.208, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.50), hairMat);
  hairCap.scale.set(0.97, 1.08, 1.01);
  hairCap.position.set(0, 0.048, -0.012);
  hairCap.rotation.x = -0.24;
  hairCap.castShadow = true;
  head.add(hairCap);

  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.206, 22, 14, 0, Math.PI * 2, Math.PI * 0.20, Math.PI * 0.48), hairMat);
  hairBack.scale.set(0.98, 1.04, 1.02);
  hairBack.position.set(0, 0.018, -0.026);
  hairBack.castShadow = true;
  head.add(hairBack);

  // Curved tapered temple sideburns framing cheeks organically
  [-1, 1].forEach((side) => {
    const sbGeo = buildCurvedHairLockGeometry(THREE, { length: 0.115, widthBase: 0.026, thickBase: 0.018, curveDropZ: 0.018, curveSweepX: -side * 0.016, segs: 6 });
    const sb = new THREE.Mesh(sbGeo, hairMat);
    sb.position.set(side * 0.172, 0.095, 0.056);
    sb.rotation.set(-0.08, side * 0.22, side * 0.08);
    sb.castShadow = true;
    head.add(sb);
  });

  // Layered swept forehead bangs built from curved 3D locks (preserving secondaryParts.bangs!)
  const bangCenter = new THREE.Mesh(
    buildCurvedHairLockGeometry(THREE, { length: 0.145, widthBase: 0.054, thickBase: 0.026, curveDropZ: 0.036, curveSweepX: -0.032, segs: 8 }),
    hairMat
  );
  bangCenter.position.set(0.024, 0.214, 0.132);
  bangCenter.rotation.set(-0.18, 0.12, -0.14);
  bangCenter.castShadow = true;
  head.add(bangCenter);

  const bangSideL = new THREE.Mesh(
    buildCurvedHairLockGeometry(THREE, { length: 0.142, widthBase: 0.044, thickBase: 0.022, curveDropZ: 0.032, curveSweepX: -0.028, segs: 8 }),
    hairMat
  );
  bangSideL.position.set(-0.088, 0.202, 0.116);
  bangSideL.rotation.set(-0.14, -0.32, 0.22);
  bangSideL.castShadow = true;
  head.add(bangSideL);

  const bangSideR = new THREE.Mesh(
    buildCurvedHairLockGeometry(THREE, { length: 0.138, widthBase: 0.044, thickBase: 0.022, curveDropZ: 0.030, curveSweepX: 0.026, segs: 8 }),
    hairMat
  );
  bangSideR.position.set(0.098, 0.204, 0.112);
  bangSideR.rotation.set(-0.14, 0.32, -0.22);
  bangSideR.castShadow = true;
  head.add(bangSideR);

  // Subtle layered crown volume locks + back nape locks (breaks bowling-ball top silhouette!)
  const crownLocks = [
    { pos: [-0.03, 0.236, 0.052], rot: [-0.65, -0.18, 0.25], len: 0.12, w: 0.038, sw: -0.022 },
    { pos: [0.055, 0.232, 0.042], rot: [-0.72, 0.24, -0.28], len: 0.11, w: 0.034, sw: 0.020 },
    { pos: [-0.11, 0.06, -0.165], rot: [0.35, -0.45, 0.15], len: 0.12, w: 0.042, sw: -0.015 },
    { pos: [0.0, 0.05, -0.186], rot: [0.42, 0.0, 0.0], len: 0.13, w: 0.046, sw: 0.008 },
    { pos: [0.11, 0.06, -0.165], rot: [0.35, 0.45, -0.15], len: 0.12, w: 0.042, sw: 0.015 }
  ];
  for (const cl of crownLocks) {
    const lk = new THREE.Mesh(
      buildCurvedHairLockGeometry(THREE, { length: cl.len, widthBase: cl.w, thickBase: 0.020, curveDropZ: 0.024, curveSweepX: cl.sw, segs: 6 }),
      hairMat
    );
    lk.position.set(...cl.pos);
    lk.rotation.set(...cl.rot);
    lk.castShadow = true;
    head.add(lk);
  }

  // Expressive Eyes with Sclera, Detailed Iris, Dual Catchlights, Upper Lash Rim, Upper Blink Lid, and Lower Duchenne Smile Lid!
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12 });
  const irisMat = new THREE.MeshBasicMaterial({ color: app.eyeIrisColor || 0x18181b });
  const specMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lashMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.45 });
  const eyelidMat = new THREE.MeshStandardMaterial({ color: app.skinColor || 0xeeb88c, roughness: 0.60, metalness: 0.0 });

  const buildEyeUnit = (xPos) => {
    const side = xPos >= 0 ? 1 : -1;
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(xPos, 0.030, 0.178);
    head.add(eyeGrp);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.040, 18, 14), scleraMat);
    sclera.scale.set(1.02, 1.08, 0.58);
    sclera.userData.noOutline = true;
    eyeGrp.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0255, 16, 12), irisMat);
    iris.scale.set(1.0, 1.06, 0.54);
    iris.position.set(0, -0.002, 0.019);
    iris.userData.noOutline = true;
    eyeGrp.add(iris);

    const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.0082, 8, 8), specMat);
    catchlight.position.set(0.0095, 0.010, 0.0145);
    catchlight.userData.noOutline = true;
    iris.add(catchlight);

    const catchlightSub = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 6, 6), specMat);
    catchlightSub.position.set(-0.0075, -0.008, 0.0140);
    catchlightSub.userData.noOutline = true;
    iris.add(catchlightSub);

    // Sculpted subtle upper eyelash arch framing eye cleanly!
    const lashRim = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.0042, 6, 16, Math.PI * 0.86), lashMat);
    lashRim.rotation.z = Math.PI * 0.07 - side * 0.04;
    lashRim.position.set(0, 0.004, 0.018);
    lashRim.scale.set(1.04, 1.08, 0.65);
    lashRim.userData.noOutline = true;
    eyeGrp.add(lashRim);

    const eyelid = new THREE.Mesh(
      new THREE.SphereGeometry(0.0435, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      eyelidMat
    );
    eyelid.scale.set(1.04, 1.12, 0.66);
    eyelid.rotation.x = -0.78;
    eyelid.userData.noOutline = true;
    eyeGrp.add(eyelid);

    const lowerLid = new THREE.Mesh(
      new THREE.SphereGeometry(0.0435, 16, 8, 0, Math.PI * 2, Math.PI * 0.64, Math.PI * 0.36),
      eyelidMat
    );
    lowerLid.scale.set(1.04, 1.08, 0.66);
    lowerLid.rotation.x = 0.42;
    lowerLid.position.set(0, -0.004, 0.002);
    lowerLid.userData.noOutline = true;
    eyeGrp.add(lowerLid);

    return { eyeGrp, iris, eyelid, lowerLid };
  };
  const leftEyeUnit = buildEyeUnit(-0.070);
  const rightEyeUnit = buildEyeUnit(0.070);

  // Expressive Arched Tapered Stylized Eyebrows (replaces straight capsules!)
  const browMat = new THREE.MeshStandardMaterial({ color: app.hairColor || 0x18181b, roughness: 0.56 });
  const leftBrow = new THREE.Mesh(buildSculptedEyebrowGeometry(THREE, -1), browMat);
  leftBrow.position.set(-0.070, 0.088, 0.188);
  leftBrow.rotation.z = Math.PI / 2;
  leftBrow.userData.noOutline = true;
  head.add(leftBrow);

  const rightBrow = new THREE.Mesh(buildSculptedEyebrowGeometry(THREE, 1), browMat);
  rightBrow.position.set(0.070, 0.088, 0.188);
  rightBrow.rotation.z = Math.PI / 2;
  rightBrow.userData.noOutline = true;
  head.add(rightBrow);

  // Sculpted Contoured Nose Bridge + Soft Rounded Tip + Subtle Nostril Wings (ZERO sharp cone!)
  const noseGrp = new THREE.Group();
  noseGrp.position.set(0, -0.004, 0.194);
  const noseBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.0092, 0.032, 6, 10), skinMat);
  noseBridge.scale.set(0.95, 1.0, 1.15);
  noseBridge.rotation.x = -0.28;
  noseBridge.position.set(0, 0.008, 0.005);
  noseGrp.add(noseBridge);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.0138, 12, 10), skinMat);
  noseTip.scale.set(1.05, 0.86, 1.12);
  noseTip.position.set(0, -0.011, 0.014);
  noseGrp.add(noseTip);
  for (const ns of [-1, 1]) {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.0088, 8, 8), skinMat);
    nostril.scale.set(0.95, 0.78, 0.85);
    nostril.position.set(ns * 0.0105, -0.014, 0.008);
    noseGrp.add(nostril);
  }
  head.add(noseGrp);

  [-0.104, 0.104].forEach((bx) => {
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), blushMat);
    blush.scale.set(1.2, 0.56, 0.28);
    blush.position.set(bx, -0.026, 0.175);
    blush.userData.noOutline = true;
    head.add(blush);
  });

  // Articulated 3D Viseme Mouth Assembly (A, I, U, E, O, closed)
  const mouth = new THREE.Group();
  mouth.position.set(0, -0.076, 0.190);
  head.add(mouth);

  const mouthInner = new THREE.Mesh(
    new THREE.SphereGeometry(0.040, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0x4c0d1f, roughness: 0.52 })
  );
  mouthInner.scale.set(1.0, 0.14, 0.45);
  mouthInner.userData.noOutline = true;
  mouth.add(mouthInner);

  const mouthUpperTeeth = new THREE.Mesh(
    new THREE.BoxGeometry(0.056, 0.015, 0.016),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22 })
  );
  mouthUpperTeeth.position.set(0, 0.014, 0.012);
  mouthUpperTeeth.visible = false;
  mouthUpperTeeth.userData.noOutline = true;
  mouth.add(mouthUpperTeeth);

  const mouthTongue = new THREE.Mesh(
    new THREE.SphereGeometry(0.024, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.40 })
  );
  mouthTongue.position.set(0, -0.014, 0.010);
  mouthTongue.scale.set(1.0, 0.44, 0.45);
  mouthTongue.userData.noOutline = true;
  mouth.add(mouthTongue);

  const lipMat = new THREE.MeshStandardMaterial({ color: 0xce8c78, roughness: 0.48 });
  const mouthUpperLip = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0068, 6, 16, Math.PI), lipMat);
  mouthUpperLip.position.set(0, 0.006, 0.015);
  mouthUpperLip.visible = false;
  mouthUpperLip.userData.noOutline = true;
  mouth.add(mouthUpperLip);

  const mouthLowerLip = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0072, 6, 16, Math.PI), lipMat);
  mouthLowerLip.rotation.z = Math.PI;
  mouthLowerLip.position.set(0, -0.006, 0.015);
  mouthLowerLip.visible = false;
  mouthLowerLip.userData.noOutline = true;
  mouth.add(mouthLowerLip);

  const mouthSmileBar = new THREE.Mesh(
    new THREE.TorusGeometry(0.036, 0.0075, 6, 14, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0x3f1d1d })
  );
  mouthSmileBar.rotation.z = Math.PI;
  mouthSmileBar.position.set(0, 0.01, 0.016);
  mouthSmileBar.userData.noOutline = true;
  mouth.add(mouthSmileBar);

  // Switchable Hats: Proportionate Woven Bamboo Farmer Caping (NEVER eclipses eyes/face!) & Chef Hat
  const capingGroup = new THREE.Group();
  let capingTex = null;
  if (typeof document !== "undefined") {
    const cc = document.createElement("canvas");
    cc.width = 128; cc.height = 128;
    const cg = cc.getContext("2d");
    cg.fillStyle = "#c99a4b";
    cg.fillRect(0, 0, 128, 128);
    // Woven radial & concentric bamboo strips
    cg.strokeStyle = "rgba(110,68,20,0.45)";
    cg.lineWidth = 2;
    for (let y = 0; y < 128; y += 8) {
      cg.beginPath(); cg.moveTo(0, y); cg.lineTo(128, y); cg.stroke();
    }
    cg.strokeStyle = "rgba(250,225,155,0.35)";
    for (let x = 0; x < 128; x += 10) {
      cg.beginPath(); cg.moveTo(x, 0); cg.lineTo(x, 128); cg.stroke();
    }
    capingTex = new THREE.CanvasTexture(cc);
    capingTex.wrapS = THREE.RepeatWrapping;
    capingTex.wrapT = THREE.RepeatWrapping;
    capingTex.repeat.set(3, 2);
  }
  const capingMat = new THREE.MeshStandardMaterial({
    color: 0xd9ad5b,
    map: capingTex,
    roughness: 0.84,
    metalness: 0.02,
    side: THREE.DoubleSide
  });
  // Sculpted gently curved traditional bamboo caping (r=0.34m, tilted slightly back so face/eyes stay clear!)
  const capingPts = [
    new THREE.Vector2(0.005, 0.165),
    new THREE.Vector2(0.085, 0.135),
    new THREE.Vector2(0.185, 0.082),
    new THREE.Vector2(0.285, 0.032),
    new THREE.Vector2(0.345, 0.002)
  ];
  const capingCone = new THREE.Mesh(
    typeof THREE.LatheGeometry === "function" ? new THREE.LatheGeometry(capingPts, 24) : new THREE.ConeGeometry(0.34, 0.16, 20),
    capingMat
  );
  capingCone.castShadow = true;
  capingGroup.add(capingCone);
  const capingRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.344, 0.012, 8, 28),
    new THREE.MeshStandardMaterial({ color: 0x784920, roughness: 0.88 })
  );
  capingRim.rotation.x = Math.PI / 2;
  capingRim.position.y = 0.002;
  capingGroup.add(capingRim);
  // Subtle braided dark peak cap at apex + woven under-brim band
  const capingPeak = new THREE.Mesh(
    new THREE.ConeGeometry(0.048, 0.038, 12),
    new THREE.MeshStandardMaterial({ color: 0x5c3718, roughness: 0.86 })
  );
  capingPeak.position.y = 0.165;
  capingGroup.add(capingPeak);

  const capingInnerCrown = new THREE.Mesh(
    new THREE.TorusGeometry(0.185, 0.011, 8, 22),
    new THREE.MeshStandardMaterial({ color: 0x6b411c, roughness: 0.88 })
  );
  capingInnerCrown.rotation.x = Math.PI / 2;
  capingInnerCrown.position.y = 0.016;
  capingGroup.add(capingInnerCrown);

  capingGroup.position.set(0, 0.195, -0.024);
  capingGroup.rotation.x = -0.18; // Slight jaunty tilt back so face, brows & eyes are ALWAYS visible!
  capingGroup.visible = false;
  head.add(capingGroup);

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

  // 5. Sculpted Multi-Phalanx Articulated Hands + Opposable Thumb (REAL VISUAL WRAPPING AROUND HANDLES!)
  const attachSculptedHand = (sideSign) => {
    const handBone = sideSign > 0 ? bones.rightHand : bones.leftHand;
    const fingersBone = sideSign > 0 ? bones.rightFingers : bones.leftFingers;
    const thumbBone = sideSign > 0 ? bones.rightThumb : bones.leftThumb;

    // Wrist bridge extending smoothly inside ribbed sleeve cuff so wrist flexion NEVER exposes a gap!
    const wristStem = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.034, 0.068, 12), skinMat);
    wristStem.position.set(0, 0.030, 0);
    wristStem.castShadow = true;
    handBone.add(wristStem);

    // Sculpted metacarpal palm (anatomical wrist-to-knuckle taper + dorsal knuckle arch + thenar/hypothenar cushions!)
    const palm = new THREE.Mesh(createRoundedBevelBox(THREE, 0.092, 0.088, 0.040, 0.017), skinMat);
    palm.position.set(0, -0.012, 0.001);
    palm.castShadow = true;
    handBone.add(palm);

    const dorsalArch = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 8), skinMat);
    dorsalArch.scale.set(1.06, 0.72, 0.42);
    dorsalArch.position.set(0, -0.024, -0.012);
    handBone.add(dorsalArch);

    const thenarPad = new THREE.Mesh(new THREE.SphereGeometry(0.027, 10, 8), skinMat);
    thenarPad.scale.set(0.96, 1.16, 0.70);
    thenarPad.position.set(-sideSign * 0.028, -0.014, 0.015);
    handBone.add(thenarPad);

    const hypoPad = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 8), skinMat);
    hypoPad.scale.set(0.86, 1.12, 0.68);
    hypoPad.position.set(sideSign * 0.028, -0.016, 0.011);
    handBone.add(hypoPad);

    const nailMat = new THREE.MeshStandardMaterial({ color: 0xf7d8c4, roughness: 0.36, metalness: 0.02 });

    // Two-Segment Opposable Thumb (proximal + tapered distal tip + subtle nail plate!)
    const thumbProx = new THREE.Mesh(new THREE.CapsuleGeometry(0.0148, 0.026, 6, 8), skinMat);
    thumbProx.position.set(0, -0.014, 0.008);
    thumbProx.castShadow = true;
    thumbBone.add(thumbProx);

    const thumbDistPivot = new THREE.Group();
    thumbDistPivot.position.set(0, -0.032, 0.014);
    const thumbDist = new THREE.Mesh(new THREE.CapsuleGeometry(0.0128, 0.022, 6, 8), skinMat);
    thumbDist.position.set(0, -0.014, 0.004);
    thumbDist.castShadow = true;
    thumbDistPivot.add(thumbDist);

    const thumbNail = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.012, 0.004), nailMat);
    thumbNail.position.set(0, -0.018, -0.008);
    thumbDistPivot.add(thumbNail);

    const thumbTipRef = new THREE.Object3D();
    thumbTipRef.position.set(0, -0.028, 0.008);
    thumbDistPivot.add(thumbTipRef);
    thumbBone.add(thumbDistPivot);

    // Four Two-Phalanx Articulated Fingers (natural taper, knuckle caps, PIP joint cues, subtle fingernails & distal probes!)
    const fingerSpecs = [
      { name: "index",  fx: -sideSign * 0.031, pLen: 0.030, dLen: 0.024, rad: 0.0112 },
      { name: "middle", fx: -sideSign * 0.010, pLen: 0.034, dLen: 0.026, rad: 0.0116 },
      { name: "ring",   fx:  sideSign * 0.011, pLen: 0.031, dLen: 0.024, rad: 0.0108 },
      { name: "pinky",  fx:  sideSign * 0.030, pLen: 0.024, dLen: 0.019, rad: 0.0096 }
    ];
    const fingerRig = [];
    for (const fs of fingerSpecs) {
      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(fs.rad * 1.12, 8, 8), skinMat);
      knuckle.position.set(fs.fx, -0.002, -0.006);
      fingersBone.add(knuckle);

      const proxPivot = new THREE.Group();
      proxPivot.position.set(fs.fx, 0.0, 0.0);
      const proxMesh = new THREE.Mesh(new THREE.CapsuleGeometry(fs.rad, fs.pLen, 6, 8), skinMat);
      proxMesh.position.set(0, -(fs.pLen * 0.5 + 0.006), 0);
      proxMesh.castShadow = true;
      proxPivot.add(proxMesh);

      const distPivot = new THREE.Group();
      distPivot.position.set(0, -(fs.pLen + 0.012), 0);
      const distMesh = new THREE.Mesh(new THREE.CapsuleGeometry(fs.rad * 0.84, fs.dLen, 6, 8), skinMat);
      distMesh.position.set(0, -(fs.dLen * 0.5 + 0.004), 0);
      distMesh.castShadow = true;
      distPivot.add(distMesh);

      const fNail = new THREE.Mesh(new THREE.BoxGeometry(fs.rad * 1.15, fs.dLen * 0.42, 0.0035), nailMat);
      fNail.position.set(0, -(fs.dLen * 0.72 + 0.004), -fs.rad * 0.72);
      distPivot.add(fNail);

      const tipRef = new THREE.Object3D();
      tipRef.position.set(0, -(fs.dLen + 0.008), 0.004);
      distPivot.add(tipRef);

      proxPivot.add(distPivot);
      fingersBone.add(proxPivot);
      fingerRig.push({ name: fs.name, proxPivot, distPivot, tipRef });
    }

    // Calibrated Palm Grip Socket right inside the curled finger-thumb enclosure cavity!
    const handSocketLocalOffset = [0, -0.034, 0.038];
    const handSocket = new THREE.Group();
    handSocket.position.set(...handSocketLocalOffset);
    handBone.add(handSocket);

    return {
      handSocket,
      handSocketLocalOffset,
      fingerRig,
      fingerTipRefs: fingerRig.map((f) => f.tipRef),
      thumbTipRef,
      thumbDistPivot,
      handBone,
      fingersBone,
      thumbBone,
      sideSign
    };
  };
  const leftHandPack = attachSculptedHand(-1);
  const rightHandPack = attachSculptedHand(1);

  /**
   * Applies dedicated handle-diameter-calibrated anatomically-wrapping grip poses onto Left or Right
   * articulated two-phalanx hand! Covers every object class (probes, shovels, scoops, watering cans,
   * spray bottles, gate handles, seedlings, nets, bricks, hammers, pipe wrenches, magnifiers).
   */
  const applyHandGripPose = (side = "right", profile = "open_relaxed", amount = 1.0, opts = {}) => {
    const pack = side === "left" ? leftHandPack : rightHandPack;
    if (!pack) return;
    const s = Math.max(0, Math.min(1, Number(amount) || 0));
    const sign = pack.sideSign;
    const handleDiamM = Number.isFinite(opts?.handleDiameterM) ? Number(opts.handleDiameterM) : 0.036;
    // Diameter adaptation: thinner bars (<3.2cm) curl slightly tighter; wider bodies (>4.2cm) open wrap cleanly!
    const diamDelta = Math.max(-0.28, Math.min(0.18, (0.036 - handleDiamM) * 7.5));

    // Default open relaxed pose
    let baseCurl = 0.22;
    let perFingerProx = [0.16, 0.20, 0.24, 0.28];
    let perFingerDist = [0.18, 0.22, 0.25, 0.28];
    let perFingerSpread = [0.06, 0.02, -0.02, -0.06];
    let thumbRot = [0.22, sign * 0.15, sign * 0.42];
    let thumbDistX = -0.18;

    if (profile === "cylinder_power" || profile === "shovel_power") {
      // Shovel & hoe: firm 4-finger cylinder wrap + opposable thumb locking over hardwood shaft!
      baseCurl = 1.02 + diamDelta * 0.45;
      perFingerProx = [0.36, 0.42, 0.44, 0.40].map((v) => v + diamDelta * 0.35);
      perFingerDist = [1.08, 1.16, 1.18, 1.10].map((v) => v + diamDelta * 0.65);
      perFingerSpread = [0.04, 0.01, -0.01, -0.03];
      thumbRot = [-0.64, -sign * 0.54, -sign * 0.26];
      thumbDistX = -0.80;
    } else if (profile === "net_pole_grip") {
      // Long fish net pole: slightly lighter balanced wrap on slim pole
      baseCurl = 0.94 + diamDelta * 0.45;
      perFingerProx = [0.30, 0.38, 0.42, 0.38].map((v) => v + diamDelta * 0.35);
      perFingerDist = [1.04, 1.14, 1.16, 1.08].map((v) => v + diamDelta * 0.60);
      perFingerSpread = [0.05, 0.01, -0.02, -0.05];
      thumbRot = [-0.58, -sign * 0.48, -sign * 0.24];
      thumbDistX = -0.72;
    } else if (profile === "hammer_power" || profile === "pipe_wrench_grip") {
      // Heavy forged hammer or pipe wrench: braced index + tight lower 3 fingers + thumb bracing handle spine
      baseCurl = 1.06 + diamDelta * 0.40;
      perFingerProx = [0.32, 0.44, 0.48, 0.46].map((v) => v + diamDelta * 0.30);
      perFingerDist = [1.02, 1.18, 1.22, 1.16].map((v) => v + diamDelta * 0.55);
      perFingerSpread = [0.03, 0.0, -0.01, -0.02];
      thumbRot = [-0.56, -sign * 0.58, -sign * 0.20];
      thumbDistX = -0.76;
    } else if (profile === "handle_loop" || profile === "watering_loop") {
      // Watering can arched top loop: strong hook wrap inside handle arch
      baseCurl = 0.96 + diamDelta * 0.45;
      perFingerProx = [0.34, 0.40, 0.42, 0.36].map((v) => v + diamDelta * 0.35);
      perFingerDist = [1.18, 1.24, 1.22, 1.12].map((v) => v + diamDelta * 0.55);
      perFingerSpread = [0.04, 0.01, -0.01, -0.04];
      thumbRot = [-0.50, -sign * 0.36, -sign * 0.16];
      thumbDistX = -0.66;
    } else if (profile === "gate_handle_hook") {
      // Fixed world sluice gate horizontal iron bar: deep underhand/overhand hook pull!
      baseCurl = 1.02 + diamDelta * 0.40;
      perFingerProx = [0.38, 0.44, 0.44, 0.38].map((v) => v + diamDelta * 0.35);
      perFingerDist = [1.22, 1.28, 1.26, 1.16].map((v) => v + diamDelta * 0.50);
      perFingerSpread = [0.02, 0.0, -0.01, -0.03];
      thumbRot = [-0.62, -sign * 0.42, -sign * 0.22];
      thumbDistX = -0.78;
    } else if (profile === "probe_precision") {
      // Soil pH meter: precision tripod wrap around wider rectangular meter housing (leaves LCD unobstructed!)
      baseCurl = 0.76 + diamDelta * 0.35;
      perFingerProx = [0.22, 0.34, 0.42, 0.48].map((v) => v + diamDelta * 0.25);
      perFingerDist = [0.74, 0.94, 1.10, 1.14].map((v) => v + diamDelta * 0.40);
      perFingerSpread = [0.07, 0.02, -0.02, -0.05];
      thumbRot = [-0.52, -sign * 0.62, -sign * 0.34];
      thumbDistX = -0.50;
    } else if (profile === "magnifier_precision") {
      // Brass magnifying glass: slender handle precision grip
      baseCurl = 0.88 + diamDelta * 0.40;
      perFingerProx = [0.28, 0.38, 0.44, 0.48].map((v) => v + diamDelta * 0.30);
      perFingerDist = [0.92, 1.08, 1.14, 1.12].map((v) => v + diamDelta * 0.45);
      perFingerSpread = [0.05, 0.01, -0.02, -0.04];
      thumbRot = [-0.56, -sign * 0.56, -sign * 0.30];
      thumbDistX = -0.60;
    } else if (profile === "scoop_cup") {
      // Dolomite / grain scoop handle wrap with thumb bracing along handle top
      baseCurl = 0.94 + diamDelta * 0.40;
      perFingerProx = [0.30, 0.38, 0.42, 0.44].map((v) => v + diamDelta * 0.30);
      perFingerDist = [0.98, 1.08, 1.12, 1.06].map((v) => v + diamDelta * 0.45);
      perFingerSpread = [0.04, 0.01, -0.01, -0.04];
      thumbRot = [-0.50, -sign * 0.42, -sign * 0.20];
      thumbDistX = -0.58;
    } else if (profile === "brick_bilateral") {
      // Clay brick two-handed lateral flat-palm grip: fingers cupped over brick edges, NEVER piercing solid clay!
      baseCurl = 0.48;
      perFingerProx = [0.24, 0.26, 0.28, 0.30];
      perFingerDist = [0.56, 0.58, 0.60, 0.58];
      perFingerSpread = [0.08, 0.02, -0.02, -0.07];
      thumbRot = [-0.36, -sign * 0.44, -sign * 0.14];
      thumbDistX = -0.34;
    } else if (profile === "trigger_spray") {
      // Pest spray bottle: index finger extends onto spray trigger while middle/ring/pinky wrap bottle neck!
      baseCurl = 0.64 + diamDelta * 0.30;
      perFingerProx = [-0.42, 0.48, 0.56, 0.58];
      perFingerDist = [0.62, 1.14, 1.20, 1.16];
      perFingerSpread = [0.09, 0.0, -0.02, -0.04];
      thumbRot = [-0.52, -sign * 0.48, -sign * 0.24];
      thumbDistX = -0.58;
    } else if (profile === "seedling_pinch") {
      // Delicate rice seedling bundle pinch (index + middle oppose thumb; ring + pinky softly curl)
      baseCurl = 0.66;
      perFingerProx = [0.24, 0.28, 0.48, 0.54];
      perFingerDist = [0.68, 0.72, 1.04, 1.08];
      perFingerSpread = [0.04, 0.01, -0.03, -0.06];
      thumbRot = [-0.68, -sign * 0.65, -sign * 0.40];
      thumbDistX = -0.62;
    } else if (profile === "pointing_inspect") {
      // Leaf inspection / pointing: index finger extended straight, other 3 curled neatly!
      baseCurl = 0.32;
      perFingerProx = [-0.30, 0.82, 0.92, 0.96];
      perFingerDist = [0.06, 1.12, 1.16, 1.14];
      perFingerSpread = [0.04, 0.0, -0.02, -0.04];
      thumbRot = [-0.35, -sign * 0.35, -sign * 0.15];
      thumbDistX = -0.45;
    }

    // Local bone orientation: fingers point -Y and curl FORWARD (+Z) with NEGATIVE rotation.x!
    pack.fingersBone.rotation.x = -(0.18 + (baseCurl - 0.18) * s);
    pack.fingerRig.forEach((f, idx) => {
      f.proxPivot.rotation.x = -(perFingerProx[idx] * s);
      f.proxPivot.rotation.z = sign * perFingerSpread[idx] * s;
      f.distPivot.rotation.x = -(perFingerDist[idx] * s);
    });
    pack.thumbBone.rotation.set(
      thumbRot[0] * s + 0.12 * (1 - s),
      thumbRot[1] * s,
      thumbRot[2] * s + sign * 0.35 * (1 - s)
    );
    pack.thumbDistPivot.rotation.x = thumbDistX * s;
  };

  // Switchable Tool Group mounted on rightLowerArm (backward compatible with curated worlds)
  const toolGroup = new THREE.Group();
  toolGroup.position.set(0, -0.23, 0.06);
  bones.rightLowerArm.add(toolGroup);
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

  // 6. Sculpted Two-Part Sneakers (Heel/Midfoot on Foot bone + Flexing Toe Box on Toes bone, exact sole y = 0.000!)
  const attachSculptedSneaker = (sideSign) => {
    const footBone = sideSign > 0 ? bones.rightFoot : bones.leftFoot;
    const toesBone = sideSign > 0 ? bones.rightToes : bones.leftToes;

    // Ankle collar sock tucking smoothly into trouser cuff
    const ankleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.058, 12), shoeMat);
    ankleCollar.position.set(0, 0.045, 0.005);
    ankleCollar.castShadow = true;
    footBone.add(ankleCollar);

    // Heel + midfoot sneaker upper + tongue & lacing detail (sits strictly above sole!)
    const heelUpper = new THREE.Mesh(createRoundedBevelBox(THREE, 0.126, 0.076, 0.152, 0.024), shoeMat);
    heelUpper.position.set(0, 0.026, 0.018);
    heelUpper.castShadow = true;
    footBone.add(heelUpper);

    const laceMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.72 });
    for (let li = 0; li < 3; li++) {
      const lace = new THREE.Mesh(new THREE.CapsuleGeometry(0.0045, 0.044, 4, 6), laceMat);
      lace.rotation.z = Math.PI / 2;
      lace.position.set(0, 0.064 - li * 0.006, 0.042 + li * 0.024);
      footBone.add(lace);
    }

    // Heel + midfoot rubber sole (bottom at exact y = -0.026 in foot space = 0.000 in root space!)
    const heelSole = new THREE.Mesh(createRoundedBevelBox(THREE, 0.136, 0.026, 0.162, 0.008), shoeSoleMat);
    heelSole.position.set(0, -0.013, 0.018);
    heelSole.castShadow = true;
    footBone.add(heelSole);

    // Forefoot flexing toe box mounted on toesBone (offset [0, -0.012, 0.118] in footBone!)
    const toeUpper = new THREE.Mesh(createRoundedBevelBox(THREE, 0.118, 0.056, 0.088, 0.022), shoeMat);
    toeUpper.position.set(0, 0.024, 0.020);
    toeUpper.castShadow = true;
    toesBone.add(toeUpper);

    const toeSole = new THREE.Mesh(createRoundedBevelBox(THREE, 0.128, 0.026, 0.094, 0.008), shoeSoleMat);
    toeSole.position.set(0, -0.001, 0.020); // -0.012 + (-0.001 - 0.013) = -0.026 exact!
    toeSole.castShadow = true;
    toesBone.add(toeSole);

    // Exact world-space ground contact probes at heel and toe sole bottoms!
    const heelSoleRef = new THREE.Object3D();
    heelSoleRef.position.set(0, -metrics.soleOffset, -0.025);
    footBone.add(heelSoleRef);

    const toeSoleRef = new THREE.Object3D();
    toeSoleRef.position.set(0, -(metrics.soleOffset - 0.012), 0.048);
    toesBone.add(toeSoleRef);

    return { heelSoleRef, toeSoleRef };
  };
  const leftShoePack = attachSculptedSneaker(-1);
  const rightShoePack = attachSculptedSneaker(1);

  return {
    // Phase 2B Standardized Humanoid Skinned Architecture
    isSkinnedHumanoid: true,
    characterId,
    root,
    skeleton,
    bones,
    boneArray,
    offsets,
    skeletonBundle: skelBundle,
    skinnedMeshes: [hoodieSkinned, pantsSkinned, neckSkinned],
    boneCount: boneArray.length,

    // Full Backward-Compatible Rig Aliases for Phase 1 / Phase 2A callers & regression tests!
    hips: bones.hips,
    spine: bones.spine,
    chest: bones.chest,
    neck: bones.neck,
    head: bones.head,
    leftClavicle: bones.leftClavicle,
    rightClavicle: bones.rightClavicle,
    leftArm: bones.leftUpperArm,
    rightArm: bones.rightUpperArm,
    leftForearm: bones.leftLowerArm,
    rightForearm: bones.rightLowerArm,
    leftHand: bones.leftHand,
    rightHand: bones.rightHand,
    leftFingers: bones.leftFingers,
    rightFingers: bones.rightFingers,
    leftThumb: bones.leftThumb,
    rightThumb: bones.rightThumb,
    leftHandSocket: leftHandPack.handSocket,
    rightHandSocket: rightHandPack.handSocket,
    handSocketLocalOffset: rightHandPack.handSocketLocalOffset,
    leftHandRig: leftHandPack,
    rightHandRig: rightHandPack,
    leftFingerTipRefs: leftHandPack.fingerTipRefs,
    rightFingerTipRefs: rightHandPack.fingerTipRefs,
    leftThumbTipRef: leftHandPack.thumbTipRef,
    rightThumbTipRef: rightHandPack.thumbTipRef,
    applyHandGripPose,
    leftLeg: bones.leftUpperLeg,
    rightLeg: bones.rightUpperLeg,
    leftKnee: bones.leftLowerLeg,
    rightKnee: bones.rightLowerLeg,
    leftAnkle: bones.leftFoot,
    rightAnkle: bones.rightFoot,
    leftToes: bones.leftToes,
    rightToes: bones.rightToes,
    leftSoleRef: leftShoePack.heelSoleRef,
    rightSoleRef: rightShoePack.heelSoleRef,
    leftToeSoleRef: leftShoePack.toeSoleRef,
    rightToeSoleRef: rightShoePack.toeSoleRef,

    // Exact Calibrated Metrics
    baseHipsY: metrics.baseHipsY,
    thighLen: metrics.thighLen,
    shinLen: metrics.shinLen,
    soleOffset: metrics.soleOffset,
    upperArmLen: metrics.upperArmLen,
    lowerArmLen: metrics.lowerArmLen,

    // Expressive Facial Rig & Props
    leftEye: leftEyeUnit.eyeGrp,
    rightEye: rightEyeUnit.eyeGrp,
    leftIris: leftEyeUnit.iris,
    rightIris: rightEyeUnit.iris,
    leftEyelid: leftEyeUnit.eyelid,
    rightEyelid: rightEyeUnit.eyelid,
    leftLowerLid: leftEyeUnit.lowerLid,
    rightLowerLid: rightEyeUnit.lowerLid,
    leftBrow,
    rightBrow,
    blushMat,
    mouth,
    mouthInner,
    mouthUpperTeeth,
    mouthTongue,
    mouthUpperLip,
    mouthLowerLip,
    mouthSmileBar,
    contactShadow,
    toolGroup,
    basketRim,
    flameTip,
    capingHat: capingGroup,
    chefHat,
    secondaryParts: {
      bangs: [
        { mesh: bangCenter, baseY: 0.214, baseRx: -0.18, baseRz: -0.14 },
        { mesh: bangSideL, baseY: 0.202, baseRx: -0.14, baseRz: 0.22 },
        { mesh: bangSideR, baseY: 0.204, baseRx: -0.14, baseRz: -0.22 }
      ],
      cords: secondaryCords,
      hoodBack: { mesh: hoodBack, baseRx: -0.35 }
    },
    materials: {
      skinMat,
      headSkinMat,
      eyelidMat,
      hoodieMat,
      hoodieDarkMat,
      pantsMat,
      shoeMat,
      shoeSoleMat,
      hairMat
    }
  };
}
