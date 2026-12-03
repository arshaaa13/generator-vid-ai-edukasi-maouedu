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
      // Subtle athletic chest fullness in front (+Z) & slight lumbar curve in back (-Z)
      const frontShape = sinT > 0 ? 1.0 + 0.045 * sinT * smoothstep(spineY, chestY + 0.05, r.y) : 1.0;
      const x = r.rx * cosT;
      const z = r.rz * sinT * frontShape + r.zOff;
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
 * Helper rounded bevel box for sculpted sneakers & hoodie pocket details.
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
  const skinMat = new THREE.MeshStandardMaterial({ color: app.skinColor || 0xf0bc92, roughness: 0.44, metalness: 0.02 });
  const blushMat = new THREE.MeshStandardMaterial({ color: app.blushColor || 0xfb7185, roughness: 0.65, transparent: true, opacity: 0.34 });
  const hoodieMat = new THREE.MeshStandardMaterial({ color: app.hoodieColor || 0x14b8a6, roughness: 0.50, metalness: 0.04 });
  const hoodieDarkMat = new THREE.MeshStandardMaterial({ color: app.hoodieTrimColor || 0x0f766e, roughness: 0.56 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: app.pantsColor || 0x1e293b, roughness: 0.64 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: app.shoeColor || 0xf8fafc, roughness: 0.36 });
  const shoeSoleMat = new THREE.MeshStandardMaterial({ color: app.shoeSoleColor || 0xef4444, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: app.hairColor || 0x18181b, roughness: 0.66 });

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

  // Subtle Hoodie Details mounted cleanly to Chest & Spine so they move organically with torso deformation
  const pocket = new THREE.Mesh(createRoundedBevelBox(THREE, 0.24, 0.11, 0.032, 0.012), hoodieDarkMat);
  pocket.position.set(0, 0.03, 0.146);
  pocket.castShadow = true;
  bones.spine.add(pocket);

  const hoodBack = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), hoodieDarkMat);
  hoodBack.scale.set(1.12, 0.62, 0.85);
  hoodBack.position.set(0, 0.175, -0.105);
  hoodBack.rotation.x = -0.35;
  bones.chest.add(hoodBack);

  const stringMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const secondaryCords = [];
  [-0.044, 0.044].forEach((sx) => {
    const cord = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.10, 4, 8), stringMat);
    cord.position.set(sx, 0.115, 0.155);
    const baseRz = sx > 0 ? -0.06 : 0.06;
    cord.rotation.z = baseRz;
    bones.chest.add(cord);
    secondaryCords.push({ mesh: cord, baseRz });
  });

  // 4. Sculpted Expressive Head (mounted on bones.head; preserves ALL Phase 1/2A & future 2C face controls!)
  const head = bones.head;
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.228, 26, 20), skinMat);
  headMesh.scale.set(1.01, 1.03, 0.99);
  headMesh.castShadow = true;
  head.add(headMesh);

  // Stylized Ears
  [-0.224, 0.224].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), skinMat);
    ear.scale.set(0.55, 1.05, 0.78);
    ear.position.set(ex, -0.012, -0.008);
    head.add(ear);
  });

  // Layered Stylized Hair Cap + Sculpted Front Bangs (Calibrated hairline cleanly ABOVE brow/eye zone!)
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.240, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.43), hairMat);
  hairCap.position.set(0, 0.044, -0.012);
  hairCap.rotation.x = -0.26; // Wraps snugly behind the cranium while exposing warm skin forehead & eyebrows in front!
  hairCap.castShadow = true;
  head.add(hairCap);

  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.236, 18, 12, 0, Math.PI * 2, Math.PI * 0.24, Math.PI * 0.44), hairMat);
  hairBack.position.set(0, 0.010, -0.032);
  head.add(hairBack);

  // Smooth sculpted swept-bangs framing the upper forehead cleanly ABOVE the eyebrows!
  const bangCenter = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), hairMat);
  bangCenter.scale.set(1.38, 0.48, 0.62);
  bangCenter.position.set(0.022, 0.168, 0.145);
  bangCenter.rotation.set(0.18, 0.10, -0.14);
  head.add(bangCenter);

  const bangSideL = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 10), hairMat);
  bangSideL.scale.set(1.02, 0.56, 0.62);
  bangSideL.position.set(-0.118, 0.146, 0.125);
  bangSideL.rotation.set(0.12, -0.35, 0.22);
  head.add(bangSideL);

  const bangSideR = new THREE.Mesh(new THREE.SphereGeometry(0.080, 14, 10), hairMat);
  bangSideR.scale.set(1.00, 0.54, 0.60);
  bangSideR.position.set(0.128, 0.148, 0.118);
  bangSideR.rotation.set(0.12, 0.35, -0.22);
  head.add(bangSideR);

  // Expressive Eyes with Sclera, Dark Iris, Catchlight, Upper Blink Lid, and Lower Duchenne Smile Lid!
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18 });
  const irisMat = new THREE.MeshBasicMaterial({ color: app.eyeIrisColor || 0x18181b });
  const specMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const eyelidMat = new THREE.MeshStandardMaterial({ color: app.skinColor || 0xf0bc92, roughness: 0.44, metalness: 0.02 });

  const buildEyeUnit = (xPos) => {
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(xPos, 0.026, 0.206);
    head.add(eyeGrp);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.044, 16, 14), scleraMat);
    sclera.scale.set(1.0, 1.12, 0.62);
    sclera.userData.noOutline = true;
    eyeGrp.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.027, 14, 12), irisMat);
    iris.scale.set(1.0, 1.08, 0.55);
    iris.position.set(0, -0.002, 0.022);
    iris.userData.noOutline = true;
    eyeGrp.add(iris);

    const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), specMat);
    catchlight.position.set(0.011, 0.011, 0.016);
    catchlight.userData.noOutline = true;
    iris.add(catchlight);

    const eyelid = new THREE.Mesh(
      new THREE.SphereGeometry(0.047, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      eyelidMat
    );
    eyelid.scale.set(1.04, 1.14, 0.68);
    eyelid.rotation.x = -0.78;
    eyelid.userData.noOutline = true;
    eyeGrp.add(eyelid);

    // Subtle lower-eyelid cheek cushion for warm Duchenne smile squints & expressive tension
    const lowerLid = new THREE.Mesh(
      new THREE.SphereGeometry(0.047, 14, 8, 0, Math.PI * 2, Math.PI * 0.64, Math.PI * 0.36),
      eyelidMat
    );
    lowerLid.scale.set(1.04, 1.10, 0.68);
    lowerLid.rotation.x = 0.42;
    lowerLid.position.set(0, -0.004, 0.002);
    lowerLid.userData.noOutline = true;
    eyeGrp.add(lowerLid);

    return { eyeGrp, iris, eyelid, lowerLid };
  };
  const leftEyeUnit = buildEyeUnit(-0.082);
  const rightEyeUnit = buildEyeUnit(0.082);

  // Expressive Eyebrows
  const browMat = new THREE.MeshStandardMaterial({ color: app.hairColor || 0x18181b, roughness: 0.6 });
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

  // Nose & Cheek Blushes
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.023, 10, 10), skinMat);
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

  // Articulated 3D Viseme Mouth Assembly (A, I, U, E, O, closed: oral cavity + upper teeth + tongue + sculpted lips + smile bar)
  const mouth = new THREE.Group();
  mouth.position.set(0, -0.088, 0.215);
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

  // Switchable Hats (Farmer Caping & Chef Hat)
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

  // 5. Sculpted Hands + Articulated Fingers & Opposable Thumb mounted on Hand Bones (tucked seamlessly into ribbed cuff!)
  const attachSculptedHand = (sideSign) => {
    const handBone = sideSign > 0 ? bones.rightHand : bones.leftHand;
    const fingersBone = sideSign > 0 ? bones.rightFingers : bones.leftFingers;
    const thumbBone = sideSign > 0 ? bones.rightThumb : bones.leftThumb;

    // Wrist bridge extending smoothly inside ribbed sleeve cuff so wrist flexion NEVER exposes a gap!
    const wristStem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.068, 12), skinMat);
    wristStem.position.set(0, 0.030, 0);
    wristStem.castShadow = true;
    handBone.add(wristStem);

    const palm = new THREE.Mesh(createRoundedBevelBox(THREE, 0.102, 0.092, 0.056, 0.022), skinMat);
    palm.position.set(0, -0.012, 0.004);
    palm.castShadow = true;
    handBone.add(palm);

    const thumbMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.038, 6, 8), skinMat);
    thumbMesh.position.set(0, -0.010, 0.008);
    thumbMesh.rotation.set(0.32, 0, sideSign * 0.48);
    thumbMesh.castShadow = true;
    thumbBone.add(thumbMesh);

    [-0.032, -0.010, 0.012, 0.033].forEach((fx, fi) => {
      const len = fi === 1 || fi === 2 ? 0.044 : 0.036;
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, len, 6, 8), skinMat);
      finger.position.set(fx, -0.028, 0.006);
      finger.castShadow = true;
      fingersBone.add(finger);
    });

    const handSocket = new THREE.Group();
    handSocket.position.set(0, -0.022, 0.052);
    handBone.add(handSocket);

    return { handSocket };
  };
  const leftHandPack = attachSculptedHand(-1);
  const rightHandPack = attachSculptedHand(1);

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

    // Heel + midfoot sneaker upper (sits strictly above sole!)
    const heelUpper = new THREE.Mesh(createRoundedBevelBox(THREE, 0.126, 0.076, 0.152, 0.024), shoeMat);
    heelUpper.position.set(0, 0.026, 0.018);
    heelUpper.castShadow = true;
    footBone.add(heelUpper);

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
        { mesh: bangCenter, baseY: 0.168, baseRx: 0.18, baseRz: -0.14 },
        { mesh: bangSideL, baseY: 0.146, baseRx: 0.12, baseRz: 0.22 },
        { mesh: bangSideR, baseY: 0.148, baseRx: 0.12, baseRz: -0.22 }
      ],
      cords: secondaryCords,
      hoodBack: { mesh: hoodBack, baseRx: -0.35 }
    },
    materials: {
      skinMat,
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
