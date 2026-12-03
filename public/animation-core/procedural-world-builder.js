// MaouEdu Post-Phase-6 — High-Craft Procedural 3D World & Semantic Asset Builder
// Builds rich, multi-part, beveled, textured Three.js environments directly from validated
// Scene Specifications (scene-specification-engine.js) + Semantic Asset Registry metadata.
// Supports progressive construction mutation handles, articulated living creatures (multi-segment
// koi fish & articulated chickens), wind-animated foliage/bridges/lanterns, and unseen novel worlds!

import { createBevelBoxGeo, createLatheGeo } from "../video-engine/procedural-rig-builder.js";

// ============================================================================
// 1. SHARED CACHED PROCEDURAL PBR TEXTURE GENERATOR (FAST ON WEBGPU / WEBGL2 / SWIFTSHADER)
// ============================================================================
const TEXTURE_CACHE = new Map();

function hash2(x, y, s = 1) {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function getProceduralTexture(THREE, kind, tint = "#ffffff", repeatX = 1, repeatY = 1) {
  const key = `${kind}|${tint}|${repeatX}|${repeatY}`;
  if (TEXTURE_CACHE.has(key)) return TEXTURE_CACHE.get(key);
  if (typeof document === "undefined") return null;

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (kind === "brick") {
    ctx.fillStyle = "#c8b9a6"; // mortar
    ctx.fillRect(0, 0, size, size);
    const rows = 8;
    const cols = 4;
    const rh = size / rows;
    const cw = size / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const h = hash2(c + 10, r + 5, 3);
        const red = Math.round(166 + h * 34);
        const grn = Math.round(74 + h * 24);
        const blu = Math.round(52 + h * 18);
        ctx.fillStyle = `rgb(${red},${grn},${blu})`;
        ctx.fillRect(c * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
        ctx.fillStyle = "rgba(255,220,190,0.12)";
        ctx.fillRect(c * cw + offset + 2, r * rh + 2, cw - 4, 4);
      }
    }
  } else if (kind === "grass") {
    ctx.fillStyle = tint || "#68a047";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 480; i++) {
      const x = hash2(i, 1, 7) * size;
      const y = hash2(i, 2, 7) * size;
      const bright = hash2(i, 3, 7) > 0.45;
      ctx.fillStyle = bright ? "rgba(175,235,115,0.22)" : "rgba(38,78,24,0.22)";
      ctx.fillRect(x, y, 3, 9 + hash2(i, 4, 7) * 8);
    }
  } else if (kind === "soil") {
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, "#4e3422");
    grad.addColorStop(0.28, "#6f472b");
    grad.addColorStop(0.70, "#5c3922");
    grad.addColorStop(1, "#3f2617");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    // Geological strata + pebbles + root wisps
    for (let i = 0; i < 320; i++) {
      const x = hash2(i, 1, 13) * size;
      const y = hash2(i, 2, 13) * size;
      const r = 1.5 + hash2(i, 3, 13) * 4.5;
      const v = hash2(i, 4, 13);
      ctx.fillStyle = v > 0.65 ? "rgba(165,132,98,0.38)" : "rgba(36,20,10,0.34)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(182,145,94,0.35)";
    ctx.lineWidth = 1.5;
    for (let r = 0; r < 14; r++) {
      const rx = hash2(r, 9, 19) * size;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.quadraticCurveTo(rx + (hash2(r, 2, 19) - 0.5) * 32, 34, rx + (hash2(r, 3, 19) - 0.5) * 44, 72);
      ctx.stroke();
    }
  } else if (kind === "wood") {
    ctx.fillStyle = tint || "#b47843";
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 3) {
      const wave = Math.sin(y * 0.09) * 0.5 + 0.5;
      ctx.fillStyle = wave > 0.5 ? "rgba(74,38,14,0.16)" : "rgba(255,228,185,0.12)";
      ctx.fillRect(0, y, size, 3);
    }
    ctx.fillStyle = "rgba(52,25,8,0.42)";
    for (let p = 1; p < 4; p++) {
      ctx.fillRect(0, p * (size / 4) - 2, size, 3);
    }
  } else if (kind === "bark") {
    ctx.fillStyle = "#5c3d28";
    ctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 6) {
      const h = hash2(x, 4, 31);
      ctx.fillStyle = h > 0.5 ? "rgba(34,20,12,0.45)" : "rgba(128,92,62,0.28)";
      ctx.fillRect(x, 0, 3 + h * 4, size);
    }
  } else if (kind === "shingle") {
    ctx.fillStyle = tint || "#a8442a";
    ctx.fillRect(0, 0, size, size);
    const rows = 8;
    const cols = 6;
    const rh = size / rows;
    const cw = size / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = (hash2(c + 5, r + 3, 41) - 0.5) * 28;
        ctx.fillStyle = shade > 0 ? "rgba(255,220,185,0.14)" : "rgba(35,12,6,0.22)";
        ctx.fillRect(c * cw + off + 1, r * rh + 1, cw - 2, rh - 3);
        ctx.fillStyle = "rgba(24,10,5,0.35)";
        ctx.fillRect(c * cw + off, (r + 1) * rh - 3, cw, 3);
      }
    }
  } else if (kind === "pebble") {
    ctx.fillStyle = "#5a574f";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 180; i++) {
      const x = hash2(i, 1, 53) * size;
      const y = hash2(i, 2, 53) * size;
      const rx = 5 + hash2(i, 3, 53) * 11;
      const ry = 4 + hash2(i, 4, 53) * 8;
      const tone = Math.round(92 + hash2(i, 5, 53) * 95);
      ctx.fillStyle = `rgb(${tone},${tone - 4},${tone - 10})`;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, hash2(i, 6, 53) * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(30,28,24,0.45)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  } else if (kind === "straw") {
    ctx.fillStyle = "#d9a944";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 360; i++) {
      const x = hash2(i, 1, 61) * size;
      const y = hash2(i, 2, 61) * size;
      const ang = hash2(i, 3, 61) * Math.PI;
      ctx.strokeStyle = hash2(i, 4, 61) > 0.5 ? "rgba(255,235,155,0.45)" : "rgba(138,94,22,0.42)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * 24, y + Math.sin(ang) * 24);
      ctx.stroke();
    }
  } else if (kind === "tile") {
    ctx.fillStyle = tint || "#475569";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(15,23,42,0.38)";
    ctx.lineWidth = 3;
    const step = 64;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  } else if (kind.startsWith("koi_")) {
    const isGold = kind.includes("yamabuki");
    const isShowa = kind.includes("showa");
    const isSanke = kind.includes("sanke");
    const isTrout = kind.includes("trout");
    ctx.fillStyle = isGold ? "#facc15" : isShowa ? "#1e1b24" : isTrout ? "#64748b" : "#f8fafc";
    ctx.fillRect(0, 0, size, size);
    if (!isGold && !isTrout) {
      // Distinctive Japanese Koi dorsal calico patches!
      ctx.fillStyle = "#ea381c";
      const patches = [
        [size * 0.5, size * 0.22, 48, 36],
        [size * 0.5, size * 0.52, 54, 44],
        [size * 0.5, size * 0.80, 38, 28]
      ];
      for (const [px, py, rx, ry] of patches) {
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
      if (isSanke || isShowa) {
        ctx.fillStyle = isShowa ? "#f8fafc" : "#111827";
        ctx.beginPath();
        ctx.ellipse(size * 0.36, size * 0.38, 24, 18, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(size * 0.64, size * 0.66, 22, 16, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (isTrout) {
      ctx.fillStyle = "#94a3b8";
      ctx.fillRect(0, size * 0.45, size, size * 0.55);
      ctx.fillStyle = "#38bdf8";
      for (let i = 0; i < 24; i++) {
        ctx.beginPath();
        ctx.arc(hash2(i, 1, 71) * size, hash2(i, 2, 71) * size * 0.6, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Fine fish scale shimmer
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 1;
    for (let y = 12; y < size; y += 16) {
      for (let x = 8; x < size; x += 18) {
        ctx.beginPath();
        ctx.arc(x + ((y / 16) % 2) * 9, y, 7, 0, Math.PI);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if ("colorSpace" in tex && THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  TEXTURE_CACHE.set(key, tex);
  return tex;
}

function makeMat(THREE, opts = {}) {
  const {
    color = 0xffffff,
    roughness = 0.65,
    metalness = 0.05,
    texKind = null,
    texTint = null,
    repeatX = 1,
    repeatY = 1,
    transparent = false,
    opacity = 1,
    emissive = 0x000000,
    emissiveIntensity = 0,
    side = THREE.FrontSide
  } = opts;
  const map = texKind ? getProceduralTexture(THREE, texKind, texTint || "#ffffff", repeatX, repeatY) : null;
  return new THREE.MeshStandardMaterial({
    color,
    map,
    roughness,
    metalness,
    transparent,
    opacity,
    emissive,
    emissiveIntensity,
    side
  });
}

function enableShadows(obj, cast = true, receive = true) {
  obj.traverse?.((ch) => {
    if (ch.isMesh) {
      ch.castShadow = cast;
      ch.receiveShadow = receive;
    }
  });
  return obj;
}

// ============================================================================
// 2. ARTICULATED LIVING CREATURE BUILDERS (ZERO RIGID LOGS OR SPHERES!)
// ============================================================================

/**
 * Multi-Segment Articulated Ornamental Koi Fish:
 * headGroup (+ barbels + eyes + pectoral fins) -> midBodyGroup (+ dorsal fin)
 * -> peduncleGroup -> tailFinGroup (translucent forked caudal tail fin).
 */
export function buildArticulatedKoiFish(THREE, variant = "kohaku_red_white", scale = 1.0) {
  const root = new THREE.Group();
  root.userData = { species: "koi_fish", variant };

  const bodyMat = makeMat(THREE, {
    color: 0xffffff,
    texKind: `koi_${variant}`,
    roughness: 0.24,
    metalness: 0.08
  });
  const finColor =
    variant === "yamabuki_gold"
      ? 0xfef08a
      : variant === "showa_obsidian_red"
        ? 0xfca5a5
        : variant === "river_trout"
          ? 0xcbd5e1
          : 0xfff7ed;
  const finMat = makeMat(THREE, {
    color: finColor,
    roughness: 0.28,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide
  });
  const eyeMat = makeMat(THREE, { color: 0x0f172a, roughness: 0.12, metalness: 0.2 });

  // Segment 1: Sculpted Torpedo Head (+Z forward!)
  const headGroup = new THREE.Group();
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 12), bodyMat);
  headMesh.scale.set(0.86, 0.92, 1.48);
  headMesh.position.z = 0.045;
  headGroup.add(headMesh);

  // Glossy Eyes & Subtle Koi Barbels
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), eyeMat);
    eye.position.set(side * 0.036, 0.014, 0.088);
    headGroup.add(eye);

    const barbel = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.001, 0.026, 5), finMat);
    barbel.position.set(side * 0.018, -0.015, 0.122);
    barbel.rotation.set(0.55, 0, side * 0.48);
    headGroup.add(barbel);
  }

  // Articulated Pectoral Fins
  const leftPecPivot = new THREE.Group();
  leftPecPivot.position.set(-0.042, -0.022, 0.028);
  const pecGeo = new THREE.ConeGeometry(0.034, 0.082, 4);
  pecGeo.scale(0.18, 1, 0.72);
  const leftPec = new THREE.Mesh(pecGeo, finMat);
  leftPec.rotation.set(0.4, 0.2, 1.15);
  leftPec.position.set(-0.028, -0.008, -0.012);
  leftPecPivot.add(leftPec);
  headGroup.add(leftPecPivot);

  const rightPecPivot = new THREE.Group();
  rightPecPivot.position.set(0.042, -0.022, 0.028);
  const rightPec = new THREE.Mesh(pecGeo, finMat);
  rightPec.rotation.set(0.4, -0.2, -1.15);
  rightPec.position.set(0.028, -0.008, -0.012);
  rightPecPivot.add(rightPec);
  headGroup.add(rightPecPivot);

  root.add(headGroup);

  // Segment 2: Mid-Body + Dorsal Fin (pivots behind head)
  const midBodyGroup = new THREE.Group();
  midBodyGroup.position.set(0, 0, -0.015);
  const midMesh = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 10), bodyMat);
  midMesh.scale.set(0.76, 0.88, 1.55);
  midMesh.position.z = -0.042;
  midBodyGroup.add(midMesh);

  const dorsalFin = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.068, 4), finMat);
  dorsalFin.scale.set(0.14, 1, 1.35);
  dorsalFin.position.set(0, 0.056, -0.038);
  dorsalFin.rotation.x = -0.35;
  midBodyGroup.add(dorsalFin);
  headGroup.add(midBodyGroup);

  // Segment 3: Tail Peduncle (pivots behind mid-body)
  const peduncleGroup = new THREE.Group();
  peduncleGroup.position.set(0, 0, -0.095);
  const pedMesh = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.11, 10), bodyMat);
  pedMesh.rotation.x = -Math.PI / 2;
  pedMesh.scale.set(0.68, 1, 0.92);
  pedMesh.position.z = -0.042;
  peduncleGroup.add(pedMesh);
  midBodyGroup.add(peduncleGroup);

  // Segment 4: Forked Translucent Caudal Tail Fin
  const tailFinGroup = new THREE.Group();
  tailFinGroup.position.set(0, 0, -0.092);
  for (const s of [-1, 1]) {
    const lobe = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.095, 4), finMat);
    lobe.scale.set(0.14, 1, 0.72);
    lobe.rotation.x = -Math.PI / 2 + s * 0.42;
    lobe.position.set(0, s * 0.022, -0.038);
    tailFinGroup.add(lobe);
  }
  peduncleGroup.add(tailFinGroup);

  root.scale.setScalar(scale);
  enableShadows(root, true, false);
  return {
    root,
    headGroup,
    midBodyGroup,
    peduncleGroup,
    tailFinGroup,
    leftPecPivot,
    rightPecPivot
  };
}

/**
 * Multi-Part Articulated Farm Chicken:
 * bodyGroup + neckPivot (head, comb, wattle, golden beak, eyes) +
 * leftWingPivot / rightWingPivot + alternating leftLegPivot / rightLegPivot + fanned tailPivot.
 */
export function buildArticulatedChicken(THREE, variant = "white_leghorn") {
  const root = new THREE.Group();
  root.userData = { species: "chicken", variant };

  const palette =
    variant === "rhode_island_red"
      ? { body: 0x9a3412, wing: 0x7c2d12, tail: 0x431407, comb: 0xdc2626, scale: 1.0 }
      : variant === "kampung_rooster"
        ? { body: 0xb45309, wing: 0x1e293b, tail: 0x064e3b, comb: 0xef4444, scale: 1.14 }
        : variant === "golden_buff"
          ? { body: 0xeab308, wing: 0xca8a04, tail: 0xa16207, comb: 0xdc2626, scale: 0.96 }
          : { body: 0xf8fafc, wing: 0xe2e8f0, tail: 0xcbd5e1, comb: 0xef4444, scale: 1.0 };

  const bodyMat = makeMat(THREE, { color: palette.body, roughness: 0.78 });
  const wingMat = makeMat(THREE, { color: palette.wing, roughness: 0.75 });
  const tailMat = makeMat(THREE, { color: palette.tail, roughness: 0.72 });
  const combMat = makeMat(THREE, { color: palette.comb, roughness: 0.45 });
  const beakMat = makeMat(THREE, { color: 0xf59e0b, roughness: 0.42 });
  const eyeMat = makeMat(THREE, { color: 0x0f172a, roughness: 0.15 });

  // Body pivot lifted cleanly by articulated legs (hip height ~0.16m)
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.165, 0);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), bodyMat);
  torso.scale.set(0.84, 0.88, 1.24);
  bodyGroup.add(torso);

  // Breast puff
  const breast = new THREE.Mesh(new THREE.SphereGeometry(0.078, 12, 10), bodyMat);
  breast.position.set(0, -0.01, 0.088);
  bodyGroup.add(breast);

  // Neck + Head Pivot (enables realistic pecking & head-bobbing!)
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.068, 0.105);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.052, 0.095, 10), bodyMat);
  neck.position.set(0, 0.038, 0.01);
  neck.rotation.x = 0.22;
  neckPivot.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), bodyMat);
  head.position.set(0, 0.095, 0.025);
  neckPivot.add(head);

  // Crimson scalloped comb + wattle
  for (let c = 0; c < 3; c++) {
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.017 - c * 0.002, 8, 8), combMat);
    lobe.scale.set(0.55, 1.25, 0.9);
    lobe.position.set(0, 0.145 - c * 0.005, 0.038 - c * 0.022);
    neckPivot.add(lobe);
  }
  const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), combMat);
  wattle.scale.set(0.6, 1.3, 0.7);
  wattle.position.set(0, 0.062, 0.062);
  neckPivot.add(wattle);

  // Beak & Eyes
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.048, 6), beakMat);
  beak.rotation.x = Math.PI / 2 + 0.12;
  beak.position.set(0, 0.090, 0.086);
  neckPivot.add(beak);

  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), eyeMat);
    eye.position.set(s * 0.036, 0.105, 0.052);
    neckPivot.add(eye);
  }
  bodyGroup.add(neckPivot);

  // Articulated Left & Right Folded Wings
  const wingGeo = new THREE.SphereGeometry(0.082, 10, 8);
  wingGeo.scale(0.32, 0.65, 1.18);
  const leftWingPivot = new THREE.Group();
  leftWingPivot.position.set(-0.088, 0.015, 0.01);
  const lWing = new THREE.Mesh(wingGeo, wingMat);
  lWing.position.set(-0.012, -0.015, -0.025);
  leftWingPivot.add(lWing);
  bodyGroup.add(leftWingPivot);

  const rightWingPivot = new THREE.Group();
  rightWingPivot.position.set(0.088, 0.015, 0.01);
  const rWing = new THREE.Mesh(wingGeo, wingMat);
  rWing.position.set(0.012, -0.015, -0.025);
  rightWingPivot.add(rWing);
  bodyGroup.add(rightWingPivot);

  // Fanned Tail Feathers
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.035, -0.125);
  const featherCount = variant === "kampung_rooster" ? 5 : 3;
  for (let f = 0; f < featherCount; f++) {
    const fMesh = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.13 + (variant === "kampung_rooster" ? 0.05 : 0), 5), tailMat);
    fMesh.scale.set(0.32, 1, 0.9);
    const fan = (f - (featherCount - 1) / 2) * 0.22;
    fMesh.rotation.set(-0.68 - Math.abs(fan) * 0.3, fan, fan * 0.5);
    fMesh.position.set(fan * 0.08, 0.055, -0.045);
    tailPivot.add(fMesh);
  }
  bodyGroup.add(tailPivot);

  // Articulated Left & Right Legs with 3-Toed Feet (grounded cleanly at Y = 0!)
  const makeLeg = (side) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.046, 0.115, -0.005);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.007, 0.112, 6), beakMat);
    shin.position.y = -0.056;
    legPivot.add(shin);
    for (let t = -1; t <= 1; t++) {
      const toe = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.007, 0.044), beakMat);
      toe.position.set(t * 0.012, -0.111, 0.016);
      toe.rotation.y = t * 0.36;
      legPivot.add(toe);
    }
    return legPivot;
  };
  const leftLegPivot = makeLeg(-1);
  const rightLegPivot = makeLeg(1);
  root.add(leftLegPivot);
  root.add(rightLegPivot);
  root.add(bodyGroup);

  root.scale.setScalar(palette.scale * 1.24);
  enableShadows(root, true, true);
  return {
    root,
    bodyGroup,
    neckPivot,
    leftWingPivot,
    rightWingPivot,
    leftLegPivot,
    rightLegPivot,
    tailPivot
  };
}

// ============================================================================
// 3. HANDHELD CONSTRUCTION & FARM CARE TOOLS
// ============================================================================
export function buildCreativeToolMesh(THREE, toolName = "shovel") {
  const group = new THREE.Group();
  group.userData = { toolName };
  const woodMat = makeMat(THREE, { color: 0xb0723b, texKind: "wood", roughness: 0.62 });
  const ironMat = makeMat(THREE, { color: 0x475569, roughness: 0.36, metalness: 0.78 });
  const steelMat = makeMat(THREE, { color: 0xcbd5e1, roughness: 0.28, metalness: 0.82 });

  if (toolName === "shovel") {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.96, 10), woodMat);
    shaft.position.y = 0.02;
    group.add(shaft);
    // D-grip handle at top
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.14, 8), woodMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.y = 0.50;
    group.add(topBar);
    // Forged steel spade blade with collar
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.11, 8), ironMat);
    collar.position.y = -0.45;
    group.add(collar);
    const blade = new THREE.Mesh(createBevelBoxGeo(0.22, 0.24, 0.022, 0.008), ironMat);
    blade.position.set(0, -0.58, 0.015);
    blade.rotation.x = 0.16;
    group.add(blade);
  } else if (toolName === "brick") {
    const brickMat = makeMat(THREE, { color: 0xb94a30, texKind: "brick", roughness: 0.85 });
    const mesh = new THREE.Mesh(createBevelBoxGeo(0.21, 0.085, 0.105, 0.008), brickMat);
    group.add(mesh);
  } else if (toolName === "pipe_wrench") {
    const redMat = makeMat(THREE, { color: 0xdc2626, roughness: 0.42, metalness: 0.35 });
    const handle = new THREE.Mesh(createBevelBoxGeo(0.034, 0.32, 0.022, 0.005), redMat);
    handle.position.y = 0.04;
    group.add(handle);
    const jawFixed = new THREE.Mesh(createBevelBoxGeo(0.09, 0.045, 0.028, 0.005), ironMat);
    jawFixed.position.set(0.025, 0.20, 0);
    group.add(jawFixed);
    const jawMove = new THREE.Mesh(createBevelBoxGeo(0.08, 0.032, 0.026, 0.005), steelMat);
    jawMove.position.set(0.028, 0.14, 0);
    group.add(jawMove);
  } else if (toolName === "fish_net") {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.016, 1.02, 8), steelMat);
    pole.position.y = 0.02;
    group.add(pole);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.011, 8, 20), makeMat(THREE, { color: 0x0284c7, roughness: 0.38 }));
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(0, -0.56, 0.08);
    group.add(hoop);
    const meshBag = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135, 0.09, 0.17, 14, 1, true),
      makeMat(THREE, { color: 0x38bdf8, transparent: true, opacity: 0.48, roughness: 0.7, side: THREE.DoubleSide })
    );
    meshBag.position.set(0, -0.64, 0.08);
    group.add(meshBag);
    // Optional captive koi inside net during transfer stage!
    const captiveKoi = buildArticulatedKoiFish(THREE, "kohaku_red_white", 0.78);
    captiveKoi.root.position.set(0, -0.63, 0.08);
    captiveKoi.root.rotation.y = Math.PI / 2;
    captiveKoi.root.visible = false;
    group.add(captiveKoi.root);
    group.userData.captiveKoi = captiveKoi;
  } else if (toolName === "feed_scoop") {
    const scoopBody = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.17, 12, 1, false, 0, Math.PI * 1.4), steelMat);
    scoopBody.rotation.x = Math.PI / 2;
    scoopBody.position.z = 0.08;
    group.add(scoopBody);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.11, 8), woodMat);
    grip.rotation.x = Math.PI / 2;
    grip.position.z = -0.05;
    group.add(grip);
    const corn = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 10, 8),
      makeMat(THREE, { color: 0xfacc15, texKind: "straw", roughness: 0.72 })
    );
    corn.scale.set(0.95, 0.52, 1.05);
    corn.position.set(0, 0.02, 0.09);
    group.add(corn);
    group.userData.cornMound = corn;
  } else if (toolName === "hammer") {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.34, 8), woodMat);
    shaft.position.y = 0.04;
    group.add(shaft);
    const head = new THREE.Mesh(createBevelBoxGeo(0.13, 0.042, 0.042, 0.006), ironMat);
    head.position.set(0.01, 0.21, 0);
    group.add(head);
  }

  enableShadows(group, true, false);
  return group;
}

// ============================================================================
// 4. TERRAIN & ARCHITECTURE BUILDERS
// ============================================================================
function buildTerrainBase(THREE, spec) {
  const terrainGroup = new THREE.Group();
  const [w, h, d] = spec.terrain.size || [5.6, 0.75, 4.4];
  const soilDepth = spec.terrain.soilDepth || 0.65;
  const type = spec.terrain.type || "cutaway_garden_lawn";

  if (type === "cutaway_garden_lawn" && spec.concept?.environmentCategory === "koi_pond") {
    // Cutaway garden slab WITH a real recessed pond opening in the center!
    const grassMat = makeMat(THREE, { color: 0xffffff, texKind: "grass", texTint: spec.terrain.grassColor, repeatX: 4, repeatY: 3, roughness: 0.86 });
    const soilMat = makeMat(THREE, { color: 0xffffff, texKind: "soil", repeatX: 3, repeatY: 1, roughness: 0.92 });
    const basin = spec.mainStructures.find((s) => s.assetType === "koi_pond_cutaway_basin");
    const bx = basin?.pos?.[0] ?? 0;
    const bz = basin?.pos?.[2] ?? 0.25;
    const bw = basin?.size?.[0] ?? 2.55;
    const bd = basin?.size?.[2] ?? 1.85;

    const addLawnSlab = (cx, cz, sw, sd) => {
      if (sw <= 0.05 || sd <= 0.05) return;
      const top = new THREE.Mesh(createBevelBoxGeo(sw, 0.08, sd, 0.015), grassMat);
      top.position.set(cx, -0.04, cz);
      terrainGroup.add(top);
      const earth = new THREE.Mesh(new THREE.BoxGeometry(sw - 0.01, soilDepth, sd - 0.01), soilMat);
      earth.position.set(cx, -0.08 - soilDepth * 0.5, cz);
      terrainGroup.add(earth);
    };

    const leftW = (w * 0.5) + (bx - bw * 0.5);
    const rightW = (w * 0.5) - (bx + bw * 0.5);
    const backD = (d * 0.5) + (bz - bd * 0.5);
    const frontD = (d * 0.5) - (bz + bd * 0.5);

    addLawnSlab(-w * 0.5 + leftW * 0.5, 0, leftW, d);
    addLawnSlab(w * 0.5 - rightW * 0.5, 0, rightW, d);
    addLawnSlab(bx, -d * 0.5 + backD * 0.5, bw, backD);
    addLawnSlab(bx, d * 0.5 - frontD * 0.5, bw, frontD);

    // Solid bottom earth bedrock plate beneath entire diorama cutaway
    const bedrock = new THREE.Mesh(new THREE.BoxGeometry(w, 0.26, d), soilMat);
    bedrock.position.set(0, -0.08 - soilDepth - 0.13, 0);
    terrainGroup.add(bedrock);

    // Stepping stone walkway leading to viewing deck
    const stoneMat = makeMat(THREE, { color: 0xcbd5e1, texKind: "pebble", roughness: 0.78 });
    for (let i = 0; i < 4; i++) {
      const step = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.04, 8), stoneMat);
      step.position.set(1.68 + (i % 2) * 0.14, 0.01, 1.38 - i * 0.36);
      terrainGroup.add(step);
    }
  } else {
    const isTile = type === "lab_tile_floor" || type === "studio_showroom_floor" || type === "industrial_concrete_floor";
    const isSand = type === "sandstone_terrace";
    const isVolcanic = type === "volcanic_basalt_terrace";
    const topTex = isTile ? "tile" : isSand || isVolcanic ? "pebble" : "grass";
    const topMat = makeMat(THREE, {
      color: isTile || isSand || isVolcanic ? spec.terrain.grassColor : 0xffffff,
      texKind: topTex,
      texTint: spec.terrain.grassColor,
      repeatX: 4,
      repeatY: 3,
      roughness: isTile ? 0.38 : 0.86,
      metalness: isTile ? 0.12 : 0.02
    });
    const soilMat = makeMat(THREE, {
      color: isTile ? 0x1e293b : 0xffffff,
      texKind: isTile ? "tile" : "soil",
      repeatX: 3,
      repeatY: 1,
      roughness: 0.9
    });
    const topSlab = new THREE.Mesh(createBevelBoxGeo(w, 0.10, d, 0.02), topMat);
    topSlab.position.set(0, -0.05, 0);
    terrainGroup.add(topSlab);
    const subSlab = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, soilDepth, d - 0.04), soilMat);
    subSlab.position.set(0, -0.10 - soilDepth * 0.5, 0);
    terrainGroup.add(subSlab);

    // Dirt footpath accent on farm / village / forest terrains
    if (type === "farm_meadow_yard" || type === "village_green_path") {
      const pathMat = makeMat(THREE, { color: 0xb68b5a, texKind: "soil", roughness: 0.92 });
      const path = new THREE.Mesh(createBevelBoxGeo(1.25, 0.025, d * 0.86, 0.01), pathMat);
      path.position.set(0.25, 0.008, 0.15);
      terrainGroup.add(path);
    }
    // Glowing geothermal fissure cracks on volcanic novel worlds!
    if (isVolcanic) {
      const lavaMat = makeMat(THREE, { color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.4, roughness: 0.3 });
      for (let i = 0; i < 3; i++) {
        const crack = new THREE.Mesh(new THREE.BoxGeometry(1.1 + i * 0.4, 0.015, 0.05), lavaMat);
        crack.position.set(-1.1 + i * 1.1, 0.006, 0.85 - i * 0.55);
        crack.rotation.y = 0.35 - i * 0.4;
        terrainGroup.add(crack);
      }
    }
  }

  enableShadows(terrainGroup, false, true);
  return terrainGroup;
}

function buildStructureByAssetType(THREE, item, handles) {
  const group = new THREE.Group();
  group.position.set(item.pos[0], item.pos[1], item.pos[2]);
  group.userData = { id: item.id, assetType: item.assetType, role: item.role };
  const [sx, sy, sz] = item.size;

  const woodMat = makeMat(THREE, { color: 0xc2854c, texKind: "wood", repeatX: 2, repeatY: 1, roughness: 0.65 });
  const darkWoodMat = makeMat(THREE, { color: 0x6b4226, texKind: "wood", roughness: 0.74 });
  const brickMat = makeMat(THREE, { color: 0xffffff, texKind: "brick", repeatX: 2, repeatY: 1, roughness: 0.84 });
  const roofMat = makeMat(THREE, { color: 0xc45335, texKind: "shingle", repeatX: 3, repeatY: 2, roughness: 0.72 });
  const stoneMat = makeMat(THREE, { color: 0x94a3b8, texKind: "pebble", roughness: 0.82 });
  const steelMat = makeMat(THREE, { color: 0x94a3b8, roughness: 0.32, metalness: 0.78 });
  const glassMat = makeMat(THREE, { color: 0xbae6fd, roughness: 0.10, metalness: 0.15, transparent: true, opacity: 0.36 });
  const warmWindowMat = makeMat(THREE, { color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0.75, roughness: 0.25 });

  switch (item.assetType) {
    // =======================================================================
    // KOI POND CUTAWAY BASIN (PROGRESSIVE CONSTRUCTION READY!)
    // =======================================================================
    case "koi_pond_cutaway_basin": {
      const innerW = sx - 0.24;
      const innerD = sz - 0.24;
      const depth = sy;

      // 1. Riverbed pebble floor
      const pebbleFloor = new THREE.Mesh(
        new THREE.BoxGeometry(innerW, 0.08, innerD),
        makeMat(THREE, { color: 0xffffff, texKind: "pebble", repeatX: 3, repeatY: 2, roughness: 0.88 })
      );
      pebbleFloor.position.y = -depth + 0.04;
      group.add(pebbleFloor);

      // 2. Excavatable Soil Plug (sinks progressively during Stage 1 digging!)
      const soilPlug = new THREE.Mesh(
        new THREE.BoxGeometry(sx - 0.04, depth, sz - 0.04),
        makeMat(THREE, { color: 0xffffff, texKind: "soil", repeatX: 2, repeatY: 1, roughness: 0.94 })
      );
      soilPlug.position.y = -depth * 0.5;
      soilPlug.visible = false; // default finished state: excavated! Construction engine controls it.
      group.add(soilPlug);

      // 3. Soil Mound beside pit on clear front-left garden grass (grows monotonically as pit deepens!)
      const soilMound = new THREE.Group();
      soilMound.position.set(-sx * 0.5 - 0.56, 0.0, sz * 0.34);
      const moundMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        makeMat(THREE, { color: 0x6f472b, texKind: "soil", roughness: 0.95 })
      );
      moundMesh.scale.set(1.25, 0.85, 1.05);
      soilMound.add(moundMesh);
      soilMound.visible = false;
      group.add(soilMound);

      // 4. Flying Soil Clods Pool (burst upward on every shovel contact!)
      const soilClods = [];
      const clodMat = makeMat(THREE, { color: 0x5c3922, roughness: 0.95 });
      for (let i = 0; i < 8; i++) {
        const clod = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055, 0), clodMat);
        clod.visible = false;
        group.add(clod);
        soilClods.push(clod);
      }

      // 5. Progressive 5-Course Masonry Brick Basin Walls (Back, Left, Right + Front Low Retaining Lip!)
      const brickCourses = [];
      const numCourses = 5;
      const courseH = depth / numCourses;
      for (let c = 0; c < numCourses; c++) {
        const cGroup = new THREE.Group();
        const cy = -depth + courseH * (c + 0.5);
        const backWall = new THREE.Mesh(createBevelBoxGeo(sx, courseH - 0.008, 0.14, 0.01), brickMat);
        backWall.position.set(0, cy, -sz * 0.5 + 0.07);
        cGroup.add(backWall);

        const leftWall = new THREE.Mesh(createBevelBoxGeo(0.14, courseH - 0.008, sz - 0.14, 0.01), brickMat);
        leftWall.position.set(-sx * 0.5 + 0.07, cy, 0);
        cGroup.add(leftWall);

        const rightWall = new THREE.Mesh(createBevelBoxGeo(0.14, courseH - 0.008, sz - 0.14, 0.01), brickMat);
        rightWall.position.set(sx * 0.5 - 0.07, cy, 0);
        cGroup.add(rightWall);

        // Front wall stays low (cutaway inspection window on top 3 courses!)
        if (c < 2) {
          const frontLow = new THREE.Mesh(createBevelBoxGeo(sx, courseH - 0.008, 0.12, 0.01), brickMat);
          frontLow.position.set(0, cy, sz * 0.5 - 0.06);
          cGroup.add(frontLow);
        }
        group.add(cGroup);
        brickCourses.push(cGroup);
      }

      // Cutaway clear tempered viewing glass on front edge so swimming koi are clearly visible!
      const cutawayGlass = new THREE.Mesh(new THREE.BoxGeometry(innerW, depth * 0.62, 0.03), glassMat);
      cutawayGlass.position.set(0, -depth * 0.30, sz * 0.5 - 0.05);
      group.add(cutawayGlass);

      // Dressed stone coping rim framing the finished pond
      const copingRim = new THREE.Group();
      const copingMat = makeMat(THREE, { color: 0xd6d3d1, texKind: "pebble", roughness: 0.72 });
      const rimBack = new THREE.Mesh(createBevelBoxGeo(sx + 0.14, 0.08, 0.22, 0.016), copingMat);
      rimBack.position.set(0, 0.04, -sz * 0.5 + 0.06);
      copingRim.add(rimBack);
      const rimL = new THREE.Mesh(createBevelBoxGeo(0.22, 0.08, sz + 0.06, 0.016), copingMat);
      rimL.position.set(-sx * 0.5 + 0.05, 0.04, 0);
      copingRim.add(rimL);
      const rimR = new THREE.Mesh(createBevelBoxGeo(0.22, 0.08, sz + 0.06, 0.016), copingMat);
      rimR.position.set(sx * 0.5 - 0.05, 0.04, 0);
      copingRim.add(rimR);
      group.add(copingRim);

      // 6. Rising Translucent Water Surface + Underwater Volume + Concentric Ripple Rings!
      const waterGroup = new THREE.Group();
      const waterSurface = new THREE.Mesh(
        new THREE.PlaneGeometry(innerW - 0.02, innerD - 0.02, 16, 12),
        makeMat(THREE, {
          color: 0x38bdf8,
          roughness: 0.10,
          metalness: 0.18,
          transparent: true,
          opacity: 0.62,
          side: THREE.DoubleSide
        })
      );
      waterSurface.rotation.x = -Math.PI / 2;
      waterSurface.position.y = -0.06;
      waterGroup.add(waterSurface);

      const waterVolume = new THREE.Mesh(
        new THREE.BoxGeometry(innerW - 0.03, depth - 0.12, innerD - 0.03),
        makeMat(THREE, { color: 0x0ea5e9, roughness: 0.18, transparent: true, opacity: 0.24 })
      );
      waterVolume.position.y = -depth * 0.52;
      waterGroup.add(waterVolume);

      const rippleRings = [];
      for (let r = 0; r < 5; r++) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.06, 0.09, 24),
          makeMat(THREE, { color: 0xe0f2fe, transparent: true, opacity: 0.55, roughness: 0.1, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set((r - 2) * 0.32, -0.052, (r % 2 ? 0.25 : -0.18));
        waterGroup.add(ring);
        rippleRings.push(ring);
      }
      group.add(waterGroup);

      // Decorative submerged river boulders
      for (let b = 0; b < 5; b++) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11 + (b % 3) * 0.035, 1), stoneMat);
        rock.scale.set(1.2, 0.65, 1.0);
        rock.position.set(-0.78 + b * 0.38, -depth + 0.11, (b % 2 ? -0.45 : 0.42));
        group.add(rock);
      }

      handles.pondBasin = {
        group,
        depth,
        soilPlug,
        soilMound,
        soilClods,
        brickCourses,
        copingRim,
        cutawayGlass,
        waterGroup,
        waterSurface,
        waterVolume,
        rippleRings
      };
      break;
    }

    case "trickle_filter_tower": {
      const frameMat = makeMat(THREE, { color: 0x334155, roughness: 0.4, metalness: 0.72 });
      const trayMat = makeMat(THREE, { color: 0x0284c7, roughness: 0.34, metalness: 0.15 });
      const mediaMat = makeMat(THREE, { color: 0xe2e8f0, roughness: 0.85 });
      // 4 steel support corner posts
      for (const lx of [-sx * 0.44, sx * 0.44]) {
        for (const lz of [-sz * 0.44, sz * 0.44]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, sy, 8), frameMat);
          leg.position.set(lx, sy * 0.5, lz);
          group.add(leg);
        }
      }
      // 3 stacked biological trickle trays + bio ceramic rings + falling water droplets
      const tiers = [];
      const droplets = [];
      const dropMat = makeMat(THREE, { color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 0.3, transparent: true, opacity: 0.82 });
      for (let t = 0; t < 3; t++) {
        const tier = new THREE.Group();
        const ty = 0.24 + t * 0.39;
        const box = new THREE.Mesh(createBevelBoxGeo(sx, 0.24, sz, 0.018), trayMat);
        box.position.y = ty;
        tier.add(box);
        const mediaBed = new THREE.Mesh(new THREE.BoxGeometry(sx - 0.08, 0.07, sz - 0.08), mediaMat);
        mediaBed.position.y = ty + 0.10;
        tier.add(mediaBed);
        for (let d = 0; d < 4; d++) {
          const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.13, 6), dropMat);
          drop.position.set((d - 1.5) * 0.13, ty - 0.18, (d % 2 ? 0.08 : -0.08));
          tier.add(drop);
          droplets.push({ mesh: drop, baseY: ty - 0.15, phase: d * 1.1 + t * 0.7 });
        }
        group.add(tier);
        tiers.push(tier);
      }
      handles.trickleFilter = { group, tiers, droplets };
      break;
    }

    case "timber_viewing_deck": {
      const joistL = new THREE.Mesh(new THREE.BoxGeometry(sx - 0.08, 0.08, 0.10), darkWoodMat);
      joistL.position.set(0, 0.04, -sz * 0.40);
      group.add(joistL);
      const joistR = joistL.clone();
      joistR.position.z = sz * 0.40;
      group.add(joistR);
      const plankCount = 9;
      const plankD = sz / plankCount;
      for (let p = 0; p < plankCount; p++) {
        const plank = new THREE.Mesh(createBevelBoxGeo(sx, 0.055, plankD - 0.025, 0.008), woodMat);
        plank.position.set(0, 0.11, -sz * 0.5 + plankD * (p + 0.5));
        group.add(plank);
      }
      break;
    }

    case "courtyard_brick_house": {
      const wallStucco = makeMat(THREE, { color: 0xf1e7d5, roughness: 0.85 });
      const lowerBase = new THREE.Mesh(createBevelBoxGeo(sx, 0.58, sz, 0.02), brickMat);
      lowerBase.position.y = 0.29;
      group.add(lowerBase);
      const upperWall = new THREE.Mesh(createBevelBoxGeo(sx - 0.04, sy - 0.92, sz - 0.04, 0.02), wallStucco);
      upperWall.position.y = 0.58 + (sy - 0.92) * 0.5;
      group.add(upperWall);
      // Slanted clay roof overhang
      const roof = new THREE.Mesh(createBevelBoxGeo(sx + 0.36, 0.18, sz + 0.52, 0.02), roofMat);
      roof.position.set(0, sy - 0.24, 0.14);
      roof.rotation.x = 0.22;
      group.add(roof);
      // Framed windows & front timber door
      for (const wx of [-1.45, 0.0, 1.45]) {
        const frame = new THREE.Mesh(createBevelBoxGeo(0.68, 0.62, 0.08, 0.01), darkWoodMat);
        frame.position.set(wx, 1.18, sz * 0.5 + 0.01);
        group.add(frame);
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.50, 0.05), warmWindowMat);
        pane.position.set(wx, 1.18, sz * 0.5 + 0.035);
        group.add(pane);
      }
      break;
    }

    case "waterfall_stone_cascade": {
      const mossMat = makeMat(THREE, { color: 0x4d7c0f, roughness: 0.9 });
      for (let i = 0; i < 4; i++) {
        const tierW = sx * (1 - i * 0.14);
        const rock = new THREE.Mesh(createBevelBoxGeo(tierW, 0.22, sz * (1 - i * 0.12), 0.04), stoneMat);
        rock.position.set(-i * 0.04, 0.11 + i * 0.20, -i * 0.03);
        rock.rotation.y = i * 0.18;
        group.add(rock);
      }
      const mossCap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mossMat);
      mossCap.scale.set(1.4, 0.45, 1.1);
      mossCap.position.set(-0.08, 0.86, -0.05);
      group.add(mossCap);

      // Animated cascading water stream + splash foam
      const cascadeSheet = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.72, 0.06),
        makeMat(THREE, { color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 0.28, transparent: true, opacity: 0.76, roughness: 0.12 })
      );
      cascadeSheet.position.set(0.24, 0.36, 0.16);
      cascadeSheet.rotation.z = -0.32;
      group.add(cascadeSheet);

      const foam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.22, 0.04, 12),
        makeMat(THREE, { color: 0xf0f9ff, transparent: true, opacity: 0.75, roughness: 0.4 })
      );
      foam.position.set(0.38, 0.02, 0.22);
      group.add(foam);
      handles.waterfall = { group, cascadeSheet, foam };
      break;
    }

    case "pvc_filter_piping": {
      const pvcMat = makeMat(THREE, { color: 0x94a3b8, roughness: 0.36, metalness: 0.22 });
      const valveMat = makeMat(THREE, { color: 0xdc2626, roughness: 0.4 });
      const horiz = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, sx, 10), pvcMat);
      horiz.rotation.z = Math.PI / 2;
      horiz.position.set(0, 0.34, 0);
      group.add(horiz);
      const vertL = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, sy * 0.75, 10), pvcMat);
      vertL.position.set(-sx * 0.44, 0.16, 0);
      group.add(vertL);
      const vertR = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, sy * 0.55, 10), pvcMat);
      vertR.position.set(sx * 0.44, 0.18, 0);
      group.add(vertR);
      const valve = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.015, 8, 16), valveMat);
      valve.position.set(0.05, 0.42, 0.05);
      group.add(valve);
      handles.piping = { group, valve };
      break;
    }

    case "zen_stone_lantern": {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 0.10, 6), stoneMat);
      base.position.y = 0.05;
      group.add(base);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.078, 0.28, 6), stoneMat);
      pillar.position.y = 0.24;
      group.add(pillar);
      const lampCore = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.14, 0.11),
        makeMat(THREE, { color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.4, roughness: 0.2 })
      );
      lampCore.position.y = 0.45;
      group.add(lampCore);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.15, 6), stoneMat);
      roof.position.y = 0.59;
      group.add(roof);
      handles.emissivePulses.push({ mesh: lampCore, baseIntensity: 1.35, speed: 3.2 });
      break;
    }

    case "japanese_bamboo_grove": {
      const bamMat = makeMat(THREE, { color: 0x4d8b31, roughness: 0.48 });
      const leafMat = makeMat(THREE, { color: 0x2f7d32, roughness: 0.68 });
      for (let i = 0; i < 6; i++) {
        const culmPivot = new THREE.Group();
        const ox = ((i % 3) - 1) * 0.22;
        const oz = Math.floor(i / 3) * 0.24 - 0.12;
        culmPivot.position.set(ox, 0, oz);
        const h = sy * (0.72 + (i % 3) * 0.14);
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, h, 8), bamMat);
        stalk.position.y = h * 0.5;
        culmPivot.add(stalk);
        for (let k = 0; k < 3; k++) {
          const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.18 - k * 0.02, 8, 6), leafMat);
          leaf.scale.set(1.3, 0.45, 0.9);
          leaf.position.set((k - 1) * 0.10, h * (0.68 + k * 0.14), (k % 2 ? 0.08 : -0.06));
          culmPivot.add(leaf);
        }
        group.add(culmPivot);
        handles.windSwayNodes.push({ node: culmPivot, amp: 0.045, speed: 1.65 + i * 0.22, phase: i * 0.9 });
      }
      break;
    }

    case "aquatic_lily_and_reeds": {
      const lilyMat = makeMat(THREE, { color: 0x2e7d32, roughness: 0.52 });
      const lotusMat = makeMat(THREE, { color: 0xf472b6, emissive: 0xbe185d, emissiveIntensity: 0.18, roughness: 0.42 });
      const reedMat = makeMat(THREE, { color: 0x3f6212, roughness: 0.72 });
      for (let i = 0; i < 5; i++) {
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.13 + (i % 2) * 0.04, 0.13, 0.015, 14, 1, false, 0.2, Math.PI * 1.85), lilyMat);
        pad.position.set(-0.42 + i * 0.22, -0.055, (i % 2 ? 0.22 : -0.15));
        group.add(pad);
        if (i === 1 || i === 3) {
          const lotus = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.08, 7), lotusMat);
          lotus.rotation.x = Math.PI;
          lotus.position.set(pad.position.x, -0.015, pad.position.z);
          group.add(lotus);
        }
      }
      for (let r = 0; r < 7; r++) {
        const reedPivot = new THREE.Group();
        reedPivot.position.set(-0.48 + r * 0.16, -0.08, -0.28 + (r % 2) * 0.10);
        const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.015, 0.44 + (r % 3) * 0.09, 6), reedMat);
        blade.position.y = 0.22;
        reedPivot.add(blade);
        group.add(reedPivot);
        handles.windSwayNodes.push({ node: reedPivot, amp: 0.08, speed: 2.1 + r * 0.18, phase: r * 0.7 });
      }
      handles.aquaticFlora = group;
      break;
    }

    // =======================================================================
    // CHICKEN FARM ASSETS
    // =======================================================================
    case "wooden_chicken_coop": {
      const barnMat = makeMat(THREE, { color: 0xb94a30, texKind: "wood", repeatX: 2, repeatY: 2, roughness: 0.74 });
      // Raised stilts + deck floor
      for (const lx of [-sx * 0.42, sx * 0.42]) {
        for (const lz of [-sz * 0.40, sz * 0.40]) {
          const stilt = new THREE.Mesh(createBevelBoxGeo(0.10, 0.36, 0.10, 0.01), darkWoodMat);
          stilt.position.set(lx, 0.18, lz);
          group.add(stilt);
        }
      }
      const cabin = new THREE.Mesh(createBevelBoxGeo(sx, sy * 0.56, sz, 0.025), barnMat);
      cabin.position.y = 0.36 + sy * 0.28;
      group.add(cabin);
      // Gabled pitched terracotta roof
      const roofL = new THREE.Mesh(createBevelBoxGeo(sx * 0.62, 0.09, sz + 0.26, 0.015), roofMat);
      roofL.position.set(-sx * 0.25, 0.36 + sy * 0.64, 0);
      roofL.rotation.z = 0.42;
      group.add(roofL);
      const roofR = new THREE.Mesh(createBevelBoxGeo(sx * 0.62, 0.09, sz + 0.26, 0.015), roofMat);
      roofR.position.set(sx * 0.25, 0.36 + sy * 0.64, 0);
      roofR.rotation.z = -0.42;
      group.add(roofR);
      // Doorway frame + dark interior recess + cleated wooden chicken ramp grounded to Y=0!
      const doorRecess = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.08), makeMat(THREE, { color: 0x1c1917, roughness: 0.95 }));
      doorRecess.position.set(0.28, 0.58, sz * 0.5 - 0.01);
      group.add(doorRecess);
      const ramp = new THREE.Mesh(createBevelBoxGeo(0.34, 0.05, 0.68, 0.008), woodMat);
      ramp.position.set(0.28, 0.19, sz * 0.5 + 0.28);
      ramp.rotation.x = 0.56;
      group.add(ramp);
      // Side wire-mesh ventilation window + side nesting box
      const win = new THREE.Mesh(createBevelBoxGeo(0.42, 0.32, 0.06, 0.008), warmWindowMat);
      win.position.set(-0.32, 0.82, sz * 0.5 + 0.01);
      group.add(win);
      const sideNest = new THREE.Mesh(createBevelBoxGeo(0.36, 0.36, 0.58, 0.015), woodMat);
      sideNest.position.set(sx * 0.5 + 0.16, 0.56, 0);
      group.add(sideNest);
      break;
    }

    case "farm_grain_feeder": {
      const trough = new THREE.Mesh(createBevelBoxGeo(sx, 0.14, sz, 0.015), steelMat);
      trough.position.y = 0.07;
      group.add(trough);
      const grainPile = new THREE.Mesh(
        new THREE.SphereGeometry(sx * 0.38, 12, 8),
        makeMat(THREE, { color: 0xfacc15, texKind: "straw", roughness: 0.72 })
      );
      grainPile.scale.set(1.1, 0.32, 0.48);
      grainPile.position.y = 0.14;
      group.add(grainPile);
      // Overhead divider bar
      const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, sx, 8), makeMat(THREE, { color: 0xdc2626, roughness: 0.4 }));
      topBar.rotation.z = Math.PI / 2;
      topBar.position.y = 0.26;
      group.add(topBar);
      // Falling feed particle pool for feed-pouring action!
      const grainParticles = [];
      const kernelMat = makeMat(THREE, { color: 0xfde047, roughness: 0.65 });
      for (let i = 0; i < 12; i++) {
        const k = new THREE.Mesh(new THREE.SphereGeometry(0.014, 5, 5), kernelMat);
        k.visible = false;
        group.add(k);
        grainParticles.push(k);
      }
      handles.grainFeeder = { group, grainPile, grainParticles };
      break;
    }

    case "poultry_water_dispenser": {
      const redMat = makeMat(THREE, { color: 0xdc2626, roughness: 0.38 });
      const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.06, 16), redMat);
      saucer.position.y = 0.03;
      group.add(saucer);
      const waterRim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.165, 0.165, 0.015, 16),
        makeMat(THREE, { color: 0x38bdf8, roughness: 0.12, transparent: true, opacity: 0.8 })
      );
      waterRim.position.y = 0.062;
      group.add(waterRim);
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.125, 0.28, 16),
        makeMat(THREE, { color: 0xe0f2fe, roughness: 0.15, transparent: true, opacity: 0.72 })
      );
      tank.position.y = 0.21;
      group.add(tank);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.115, 0.06, 14), redMat);
      cap.position.y = 0.37;
      group.add(cap);
      break;
    }

    case "wooden_farm_fence_perimeter": {
      const halfW = sx * 0.5;
      const halfD = sz * 0.5;
      const addFenceSegment = (x1, z1, x2, z2) => {
        const len = Math.hypot(x2 - x1, z2 - z1);
        const ang = Math.atan2(x2 - x1, z2 - z1);
        const posts = Math.max(2, Math.round(len / 0.85) + 1);
        for (let i = 0; i < posts; i++) {
          const u = i / (posts - 1);
          const post = new THREE.Mesh(createBevelBoxGeo(0.08, sy, 0.08, 0.01), darkWoodMat);
          post.position.set(x1 + (x2 - x1) * u, sy * 0.5, z1 + (z2 - z1) * u);
          group.add(post);
        }
        for (const ry of [sy * 0.34, sy * 0.72]) {
          const rail = new THREE.Mesh(createBevelBoxGeo(0.045, 0.075, len, 0.008), woodMat);
          rail.position.set((x1 + x2) * 0.5, ry, (z1 + z2) * 0.5);
          rail.rotation.y = ang;
          group.add(rail);
        }
      };
      // Back, Left, and Right fence walls (front kept open so camera never gets obstructed!)
      addFenceSegment(-halfW, -halfD, halfW, -halfD);
      addFenceSegment(-halfW, -halfD, -halfW, halfD * 0.85);
      addFenceSegment(halfW, -halfD, halfW, halfD * 0.85);
      break;
    }

    case "straw_nest_with_eggs": {
      const crate = new THREE.Mesh(createBevelBoxGeo(sx, 0.14, sz, 0.012), woodMat);
      crate.position.y = 0.07;
      group.add(crate);
      const strawRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.065, 8, 16),
        makeMat(THREE, { color: 0xeab308, texKind: "straw", roughness: 0.92 })
      );
      strawRing.rotation.x = Math.PI / 2;
      strawRing.position.y = 0.14;
      group.add(strawRing);
      const eggMat = makeMat(THREE, { color: 0xfef3c7, roughness: 0.35 });
      const eggCoords = [[-0.06, -0.04], [0.06, -0.02], [-0.01, 0.06], [0.07, 0.05]];
      for (const [ex, ez] of eggCoords) {
        const egg = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), eggMat);
        egg.scale.set(0.82, 1.18, 0.82);
        egg.position.set(ex, 0.16, ez);
        group.add(egg);
      }
      break;
    }

    case "wooden_roosting_perch": {
      for (const lx of [-sx * 0.42, sx * 0.42]) {
        const legF = new THREE.Mesh(createBevelBoxGeo(0.055, 0.48, 0.055, 0.008), darkWoodMat);
        legF.position.set(lx, 0.22, 0.10);
        legF.rotation.x = -0.28;
        group.add(legF);
        const legB = new THREE.Mesh(createBevelBoxGeo(0.055, 0.48, 0.055, 0.008), darkWoodMat);
        legB.position.set(lx, 0.22, -0.10);
        legB.rotation.x = 0.28;
        group.add(legB);
      }
      const perchBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, sx, 10), woodMat);
      perchBar.rotation.z = Math.PI / 2;
      perchBar.position.y = 0.41;
      group.add(perchBar);
      break;
    }

    case "farm_feed_shed": {
      const shedMat = makeMat(THREE, { color: 0x92400e, texKind: "wood", roughness: 0.78 });
      const body = new THREE.Mesh(createBevelBoxGeo(sx, sy * 0.74, sz, 0.02), shedMat);
      body.position.y = sy * 0.37;
      group.add(body);
      const roof = new THREE.Mesh(createBevelBoxGeo(sx + 0.24, 0.12, sz + 0.26, 0.015), roofMat);
      roof.position.y = sy * 0.80;
      roof.rotation.x = 0.18;
      group.add(roof);
      const door = new THREE.Mesh(createBevelBoxGeo(0.48, 0.92, 0.05, 0.01), darkWoodMat);
      door.position.set(0, 0.48, sz * 0.5 + 0.015);
      group.add(door);
      break;
    }

    case "stacked_hay_bales": {
      const hayMat = makeMat(THREE, { color: 0xdead43, texKind: "straw", roughness: 0.92 });
      const bale1 = new THREE.Mesh(createBevelBoxGeo(0.56, 0.28, 0.36, 0.03), hayMat);
      bale1.position.set(-0.14, 0.14, 0.06);
      group.add(bale1);
      const bale2 = new THREE.Mesh(createBevelBoxGeo(0.56, 0.28, 0.36, 0.03), hayMat);
      bale2.position.set(0.18, 0.14, -0.14);
      bale2.rotation.y = 0.32;
      group.add(bale2);
      const bale3 = new THREE.Mesh(createBevelBoxGeo(0.54, 0.26, 0.34, 0.03), hayMat);
      bale3.position.set(0.0, 0.40, -0.02);
      bale3.rotation.y = -0.18;
      group.add(bale3);
      break;
    }

    case "stylized_farm_oak_trees": {
      const barkMat = makeMat(THREE, { color: 0x6b4226, texKind: "bark", roughness: 0.9 });
      const leafMat = makeMat(THREE, { color: 0x3b7a2f, roughness: 0.78 });
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, sy * 0.56, 10), barkMat);
      trunk.position.y = sy * 0.28;
      group.add(trunk);
      const canopyPivot = new THREE.Group();
      canopyPivot.position.y = sy * 0.58;
      const puffs = [[0, 0.28, 0, 0.56], [-0.36, 0.06, 0.15, 0.42], [0.38, 0.10, -0.10, 0.44], [0.02, 0.02, 0.32, 0.38]];
      for (const [px, py, pz, r] of puffs) {
        const blob = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), leafMat);
        blob.position.set(px, py, pz);
        canopyPivot.add(blob);
      }
      group.add(canopyPivot);
      handles.windSwayNodes.push({ node: canopyPivot, amp: 0.038, speed: 1.35, phase: item.pos[0] });
      break;
    }

    // =======================================================================
    // TREEHOUSE & FOREST ASSETS (EXPLICIT STRUCTURAL SUPPORT!)
    // =======================================================================
    case "giant_supporting_oak_tree": {
      const barkMat = makeMat(THREE, { color: 0x5c3a21, texKind: "bark", repeatX: 2, repeatY: 3, roughness: 0.92 });
      const leafDark = makeMat(THREE, { color: 0x2f6b29, roughness: 0.80 });
      const leafBright = makeMat(THREE, { color: 0x4d9437, roughness: 0.76 });

      // Flared buttress roots anchoring tree into forest soil
      for (let r = 0; r < 6; r++) {
        const ang = (r / 6) * Math.PI * 2;
        const rootMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.24, 0.82, 8), barkMat);
        rootMesh.position.set(Math.cos(ang) * 0.42, 0.28, Math.sin(ang) * 0.42);
        rootMesh.rotation.set(Math.sin(ang) * 0.65, 0, -Math.cos(ang) * 0.65);
        group.add(rootMesh);
      }
      // Massive central structural oak trunk
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.52, sy * 0.66, 14), barkMat);
      trunk.position.y = sy * 0.33;
      group.add(trunk);

      // Thick supporting primary branches reaching under & around cabin canopy
      const branchDirs = [[-0.65, 1.35, 0.25], [0.68, 1.38, -0.18], [-0.45, 2.75, -0.35], [0.55, 2.85, 0.28], [0.0, 3.05, -0.15]];
      for (const [bx, by, bz] of branchDirs) {
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 1.15, 8), barkMat);
        br.position.set(bx * 0.5, by, bz * 0.5);
        br.rotation.set(bz * 0.75, 0, -bx * 0.85);
        group.add(br);
      }

      // Expansive layered upper canopy (sways gently in wind!)
      const crownPivot = new THREE.Group();
      crownPivot.position.y = sy * 0.74;
      const crownPuffs = [
        [0, 0.45, -0.15, 0.92, leafBright],
        [-0.85, 0.12, 0.12, 0.76, leafDark],
        [0.88, 0.16, 0.08, 0.78, leafDark],
        [-0.38, 0.28, -0.65, 0.72, leafDark],
        [0.42, 0.32, 0.52, 0.68, leafBright],
        [-0.45, 0.55, 0.38, 0.62, leafBright]
      ];
      for (const [px, py, pz, r, mat] of crownPuffs) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat);
        puff.scale.set(1.15, 0.78, 1.05);
        puff.position.set(px, py, pz);
        crownPivot.add(puff);
      }
      group.add(crownPivot);
      handles.windSwayNodes.push({ node: crownPivot, amp: 0.032, speed: 1.15, phase: 0.4 });
      break;
    }

    case "supported_wooden_treehouse": {
      // 1. FOUR ANGLED STRUCTURAL KNEE-BRACES bolted from tree trunk below up into deck!
      const supportStage = new THREE.Group();
      for (const [kx, kz, rz, rx] of [
        [-0.64, 0.35, -0.62, 0.22],
        [0.64, 0.35, 0.62, 0.22],
        [-0.64, -0.45, -0.62, -0.22],
        [0.64, -0.45, 0.62, -0.22]
      ]) {
        const brace = new THREE.Mesh(createBevelBoxGeo(0.11, 0.96, 0.11, 0.012), darkWoodMat);
        brace.position.set(kx * 0.62, -0.38, kz * 0.62);
        brace.rotation.set(rx, 0, rz);
        supportStage.add(brace);
      }
      // Heavy deck joists + slatted plank platform
      const deck = new THREE.Mesh(createBevelBoxGeo(sx, 0.12, sz, 0.015), woodMat);
      deck.position.y = 0.0;
      supportStage.add(deck);
      group.add(supportStage);

      // 2. Cabin Walls, Windows, Doorway & Safety Perimeter Railings!
      const wallsStage = new THREE.Group();
      const cabinW = sx * 0.68;
      const cabinH = sy * 0.64;
      const cabinD = sz * 0.62;
      const cabinBody = new THREE.Mesh(createBevelBoxGeo(cabinW, cabinH, cabinD, 0.02), woodMat);
      cabinBody.position.set(-0.14, 0.06 + cabinH * 0.5, -0.12);
      wallsStage.add(cabinBody);

      // Warm glowing windows + timber frames + arched cabin door
      const winF = new THREE.Mesh(createBevelBoxGeo(0.42, 0.36, 0.06, 0.008), warmWindowMat);
      winF.position.set(-0.42, 0.56, -0.12 + cabinD * 0.5 + 0.01);
      wallsStage.add(winF);
      const door = new THREE.Mesh(createBevelBoxGeo(0.36, 0.68, 0.06, 0.01), darkWoodMat);
      door.position.set(0.16, 0.42, -0.12 + cabinD * 0.5 + 0.01);
      wallsStage.add(door);

      // Perimeter safety railing posts & top rails (leaving clean ladder gap at +X/+Z!)
      const addRail = (x1, z1, x2, z2) => {
        const len = Math.hypot(x2 - x1, z2 - z1);
        const ang = Math.atan2(x2 - x1, z2 - z1);
        const topRail = new THREE.Mesh(createBevelBoxGeo(0.055, 0.055, len, 0.008), darkWoodMat);
        topRail.position.set((x1 + x2) * 0.5, 0.42, (z1 + z2) * 0.5);
        topRail.rotation.y = ang;
        wallsStage.add(topRail);
        const posts = Math.max(2, Math.round(len / 0.36) + 1);
        for (let p = 0; p < posts; p++) {
          const u = p / (posts - 1);
          const bal = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.38, 0.038), woodMat);
          bal.position.set(x1 + (x2 - x1) * u, 0.22, z1 + (z2 - z1) * u);
          wallsStage.add(bal);
        }
      };
      addRail(-sx * 0.48, sz * 0.46, 0.26, sz * 0.46); // front-left rail (gap at 0.26..0.85 for ladder!)
      addRail(sx * 0.48, sz * 0.46, sx * 0.48, -sz * 0.46); // right rail
      addRail(-sx * 0.48, -sz * 0.46, sx * 0.48, -sz * 0.46); // back rail
      group.add(wallsStage);

      // 3. Overhanging Pitched Shingled Roof
      const roofStage = new THREE.Group();
      const roofL = new THREE.Mesh(createBevelBoxGeo(cabinW * 0.72, 0.09, cabinD + 0.42, 0.015), roofMat);
      roofL.position.set(-0.14 - cabinW * 0.28, 0.06 + cabinH + 0.14, -0.12);
      roofL.rotation.z = 0.48;
      roofStage.add(roofL);
      const roofR = new THREE.Mesh(createBevelBoxGeo(cabinW * 0.72, 0.09, cabinD + 0.42, 0.015), roofMat);
      roofR.position.set(-0.14 + cabinW * 0.28, 0.06 + cabinH + 0.14, -0.12);
      roofR.rotation.z = -0.48;
      roofStage.add(roofR);
      group.add(roofStage);

      handles.treehouseCabin = { group, supportStage, wallsStage, roofStage };
      break;
    }

    case "grounded_wooden_ladder": {
      const h = Math.max(sy, item.targetY || 1.44);
      const tilt = -0.18;
      const ladderPivot = new THREE.Group();
      ladderPivot.rotation.x = tilt;
      for (const rx of [-sx * 0.42, sx * 0.42]) {
        const rail = new THREE.Mesh(createBevelBoxGeo(0.055, h + 0.08, 0.055, 0.008), darkWoodMat);
        rail.position.set(rx, h * 0.5, 0);
        ladderPivot.add(rail);
      }
      const rungs = 7;
      for (let r = 0; r < rungs; r++) {
        const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, sx * 0.88, 8), woodMat);
        rung.rotation.z = Math.PI / 2;
        rung.position.set(0, 0.16 + r * ((h - 0.24) / (rungs - 1)), 0);
        ladderPivot.add(rung);
      }
      group.add(ladderPivot);
      handles.treehouseLadder = group;
      break;
    }

    case "suspension_rope_bridge": {
      const ropeMat = makeMat(THREE, { color: 0xc29b61, roughness: 0.9 });
      const bridgePivot = new THREE.Group();
      const plankCount = 7;
      for (let i = 0; i < plankCount; i++) {
        const u = i / (plankCount - 1);
        const px = -sx * 0.5 + u * sx;
        const sag = -Math.sin(u * Math.PI) * 0.16;
        const plank = new THREE.Mesh(createBevelBoxGeo(0.16, 0.045, sz * 0.85, 0.008), woodMat);
        plank.position.set(px, sag, 0);
        bridgePivot.add(plank);
        // Side rope vertical ties
        for (const rz of [-sz * 0.42, sz * 0.42]) {
          const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.42, 6), ropeMat);
          tie.position.set(px, sag + 0.21, rz);
          bridgePivot.add(tie);
        }
      }
      // Side hemp handrails + far support anchor post
      for (const rz of [-sz * 0.42, sz * 0.42]) {
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, sx, 8), ropeMat);
        rope.rotation.z = Math.PI / 2;
        rope.position.set(0, 0.34, rz);
        bridgePivot.add(rope);
      }
      const farPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.0, 8), makeMat(THREE, { color: 0x5c3a21, texKind: "bark", roughness: 0.9 }));
      farPost.position.set(-sx * 0.52, -0.45, 0);
      group.add(farPost);
      group.add(bridgePivot);
      handles.ropeBridgeNodes.push({ node: bridgePivot, amp: 0.045, speed: 1.45 });
      break;
    }

    case "swaying_warm_lantern": {
      const ironMat = makeMat(THREE, { color: 0x1e293b, roughness: 0.38, metalness: 0.8 });
      const amberMat = makeMat(THREE, { color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.8, roughness: 0.18 });
      const pendulum = new THREE.Group();
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6), ironMat);
      chain.position.y = -0.11;
      pendulum.add(chain);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.07, 6), ironMat);
      cap.position.y = -0.23;
      pendulum.add(cap);
      const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.06, 0.13, 8), amberMat);
      glow.position.y = -0.32;
      pendulum.add(glow);
      const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.03, 8), ironMat);
      bottom.position.y = -0.40;
      pendulum.add(bottom);
      group.add(pendulum);
      handles.lanternPendulums.push({ node: pendulum, amp: 0.14, speed: 1.85 });
      handles.emissivePulses.push({ mesh: glow, baseIntensity: 1.75, speed: 3.6 });
      break;
    }

    case "surrounding_pine_forest": {
      const barkMat = makeMat(THREE, { color: 0x5c3a21, texKind: "bark", roughness: 0.9 });
      const pineMat = makeMat(THREE, { color: 0x1e5631, roughness: 0.82 });
      const xs = [-2.2, -1.25, 1.35, 2.25];
      for (let i = 0; i < xs.length; i++) {
        const tree = new THREE.Group();
        tree.position.set(xs[i], 0, (i % 2 ? 0.22 : -0.15));
        const h = 2.4 + (i % 2) * 0.55;
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.15, h * 0.45, 7), barkMat);
        tr.position.y = h * 0.22;
        tree.add(tr);
        for (let t = 0; t < 3; t++) {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.62 - t * 0.14, 0.92, 8), pineMat);
          cone.position.y = h * 0.42 + t * 0.55;
          tree.add(cone);
        }
        group.add(tree);
        handles.windSwayNodes.push({ node: tree, amp: 0.025, speed: 1.1 + i * 0.18, phase: i * 1.1 });
      }
      break;
    }

    case "mossy_forest_boulders": {
      const mossMat = makeMat(THREE, { color: 0x4d7c0f, roughness: 0.88 });
      const specs = [[-0.25, 0.18, 0.08, 0.28], [0.22, 0.14, -0.12, 0.22], [0.05, 0.11, 0.24, 0.18]];
      for (const [bx, by, bz, r] of specs) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), stoneMat);
        rock.scale.set(1.25, 0.72, 1.05);
        rock.position.set(bx, by, bz);
        group.add(rock);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(r * 0.72, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.45), mossMat);
        cap.position.set(bx, by + r * 0.26, bz);
        group.add(cap);
      }
      break;
    }

    // =======================================================================
    // GENERALIZED & UNSEEN NOVEL WORLD ASSETS
    // =======================================================================
    case "modern_school_building": {
      const stucco = makeMat(THREE, { color: 0xf8fafc, roughness: 0.72 });
      const crimsonTrim = makeMat(THREE, { color: 0xb91c1c, roughness: 0.48 });
      const mainBlock = new THREE.Mesh(createBevelBoxGeo(sx, sy * 0.86, sz, 0.03), stucco);
      mainBlock.position.y = sy * 0.43;
      group.add(mainBlock);
      const roofFascia = new THREE.Mesh(createBevelBoxGeo(sx + 0.18, 0.16, sz + 0.18, 0.02), crimsonTrim);
      roofFascia.position.y = sy * 0.90;
      group.add(roofFascia);
      // Central entrance portico + clock medallion + 2 floors of glass classroom windows
      const portico = new THREE.Mesh(createBevelBoxGeo(1.05, 0.14, 0.48, 0.015), crimsonTrim);
      portico.position.set(0, 0.92, sz * 0.5 + 0.22);
      group.add(portico);
      for (const floorY of [0.58, 1.38]) {
        for (const wx of [-1.25, -0.62, 0.62, 1.25]) {
          const win = new THREE.Mesh(createBevelBoxGeo(0.46, 0.42, 0.06, 0.008), makeMat(THREE, { color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.22, roughness: 0.15 }));
          win.position.set(wx, floorY, sz * 0.5 + 0.02);
          group.add(win);
        }
      }
      break;
    }

    case "campus_flagpole_plaza": {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 0.22, 8), stoneMat);
      ped.position.y = 0.11;
      group.add(ped);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.034, sy, 10), steelMat);
      pole.position.y = sy * 0.5 + 0.12;
      group.add(pole);
      const flagPivot = new THREE.Group();
      flagPivot.position.set(0.02, sy - 0.14, 0);
      const redHalf = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.02), makeMat(THREE, { color: 0xdc2626, roughness: 0.7 }));
      redHalf.position.set(0.28, 0.09, 0);
      flagPivot.add(redHalf);
      const whiteHalf = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.02), makeMat(THREE, { color: 0xf8fafc, roughness: 0.7 }));
      whiteHalf.position.set(0.28, -0.09, 0);
      flagPivot.add(whiteHalf);
      group.add(flagPivot);
      handles.windSwayNodes.push({ node: flagPivot, amp: 0.16, speed: 3.1, phase: 0.2, axis: "y" });
      break;
    }

    case "campus_study_benches": {
      const ironMat = makeMat(THREE, { color: 0x1e293b, roughness: 0.4, metalness: 0.75 });
      const seat = new THREE.Mesh(createBevelBoxGeo(sx, 0.06, 0.38, 0.01), woodMat);
      seat.position.y = 0.36;
      group.add(seat);
      const back = new THREE.Mesh(createBevelBoxGeo(sx, 0.24, 0.05, 0.01), woodMat);
      back.position.set(0, 0.54, -0.18);
      back.rotation.x = -0.15;
      group.add(back);
      for (const lx of [-sx * 0.40, sx * 0.40]) {
        const leg = new THREE.Mesh(createBevelBoxGeo(0.06, 0.36, 0.34, 0.008), ironMat);
        leg.position.set(lx, 0.18, 0);
        group.add(leg);
      }
      break;
    }

    case "science_experiment_bench": {
      const cabMat = makeMat(THREE, { color: 0x1e293b, roughness: 0.48, metalness: 0.3 });
      const topMat = makeMat(THREE, { color: 0x0f172a, roughness: 0.24, metalness: 0.18 });
      const base = new THREE.Mesh(createBevelBoxGeo(sx - 0.12, sy - 0.10, sz - 0.12, 0.015), cabMat);
      base.position.y = (sy - 0.10) * 0.5;
      group.add(base);
      const countertop = new THREE.Mesh(createBevelBoxGeo(sx, 0.10, sz, 0.015), topMat);
      countertop.position.y = sy - 0.05;
      group.add(countertop);
      break;
    }

    case "chemistry_distillation_rig": {
      const cyanReagent = makeMat(THREE, { color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.65, transparent: true, opacity: 0.85 });
      const amberReagent = makeMat(THREE, { color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.55, transparent: true, opacity: 0.85 });
      // Retort stand
      const standRod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.72, 8), steelMat);
      standRod.position.set(-0.34, 0.36, 0);
      group.add(standRod);
      // Boiling Erlenmeyer flask + round flask + connecting glass condenser tube
      const flaskL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 14), glassMat);
      flaskL.position.set(-0.24, 0.16, 0);
      group.add(flaskL);
      const liqL = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.14, 14), cyanReagent);
      liqL.position.set(-0.24, 0.09, 0);
      group.add(liqL);
      const flaskR = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), glassMat);
      flaskR.position.set(0.28, 0.14, 0);
      group.add(flaskR);
      const liqR = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), amberReagent);
      liqR.position.set(0.28, 0.12, 0);
      group.add(liqR);
      const condenser = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.58, 10), glassMat);
      condenser.position.set(0.02, 0.32, 0);
      condenser.rotation.z = -1.28;
      group.add(condenser);
      // Rising steam puffs
      const puffs = [];
      const steamMat = makeMat(THREE, { color: 0xe0f2fe, transparent: true, opacity: 0.45, roughness: 0.9 });
      for (let i = 0; i < 5; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.042 + i * 0.008, 8, 6), steamMat);
        p.position.set(-0.24, 0.34 + i * 0.10, 0);
        group.add(p);
        puffs.push({ mesh: p, baseY: 0.34, phase: i * 0.8 });
      }
      handles.steamVents.push(...puffs);
      handles.emissivePulses.push({ mesh: liqL, baseIntensity: 0.65, speed: 2.4 });
      break;
    }

    case "laboratory_console_wall": {
      const panelMat = makeMat(THREE, { color: 0x1e293b, roughness: 0.45, metalness: 0.42 });
      const wall = new THREE.Mesh(createBevelBoxGeo(sx, sy, sz, 0.02), panelMat);
      wall.position.y = sy * 0.5;
      group.add(wall);
      const screenMat = makeMat(THREE, { color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.9, roughness: 0.15 });
      for (const mx of [-1.25, 0.0, 1.25]) {
        const mon = new THREE.Mesh(createBevelBoxGeo(0.95, 0.56, 0.06, 0.01), screenMat);
        mon.position.set(mx, 1.48, sz * 0.5 + 0.02);
        group.add(mon);
        handles.emissivePulses.push({ mesh: mon, baseIntensity: 0.85, speed: 1.9 + mx });
      }
      break;
    }

    case "natural_forest_stream": {
      const bed = new THREE.Mesh(
        new THREE.BoxGeometry(sx, 0.04, sz),
        makeMat(THREE, { color: 0xffffff, texKind: "pebble", repeatX: 2, repeatY: 4, roughness: 0.88 })
      );
      bed.position.y = 0.015;
      group.add(bed);
      const water = new THREE.Mesh(
        new THREE.BoxGeometry(sx - 0.14, 0.055, sz - 0.04),
        makeMat(THREE, { color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.18, transparent: true, opacity: 0.78, roughness: 0.08 })
      );
      water.position.y = 0.052;
      group.add(water);
      // Riverbank stones flanking the sparkling blue stream
      for (let i = 0; i < 8; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 1), stoneMat);
        st.scale.set(1.2, 0.65, 1.1);
        st.position.set(side * (sx * 0.48), 0.06, -sz * 0.42 + (i * sz * 0.12));
        group.add(st);
      }
      break;
    }

    case "panoramic_glass_aquarium": {
      const cabMat = makeMat(THREE, { color: 0x0f172a, roughness: 0.42, metalness: 0.35 });
      const stand = new THREE.Mesh(createBevelBoxGeo(sx, 0.82, sz, 0.02), cabMat);
      stand.position.y = 0.41;
      group.add(stand);
      const gravel = new THREE.Mesh(
        new THREE.BoxGeometry(sx - 0.10, 0.08, sz - 0.10),
        makeMat(THREE, { color: 0xffffff, texKind: "pebble", repeatX: 3, repeatY: 1, roughness: 0.88 })
      );
      gravel.position.y = 0.86;
      group.add(gravel);
      const tankWater = new THREE.Mesh(
        new THREE.BoxGeometry(sx - 0.08, 0.78, sz - 0.08),
        makeMat(THREE, { color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.18, transparent: true, opacity: 0.34, roughness: 0.08 })
      );
      tankWater.position.y = 1.26;
      group.add(tankWater);
      const glassOuter = new THREE.Mesh(createBevelBoxGeo(sx, 0.84, sz, 0.015), glassMat);
      glassOuter.position.y = 1.25;
      group.add(glassOuter);
      const ledHood = new THREE.Mesh(createBevelBoxGeo(sx + 0.04, 0.10, sz + 0.04, 0.015), cabMat);
      ledHood.position.y = 1.72;
      group.add(ledHood);
      const ledStrip = new THREE.Mesh(
        new THREE.BoxGeometry(sx - 0.24, 0.025, 0.18),
        makeMat(THREE, { color: 0xe0f2fe, emissive: 0x7dd3fc, emissiveIntensity: 1.5 })
      );
      ledStrip.position.y = 1.66;
      group.add(ledStrip);
      break;
    }

    case "village_timber_cottage": {
      const creamMat = makeMat(THREE, { color: 0xfef3c7, roughness: 0.82 });
      const walls = new THREE.Mesh(createBevelBoxGeo(sx, sy * 0.58, sz, 0.025), creamMat);
      walls.position.y = sy * 0.29;
      group.add(walls);
      // Traditional hipped terracotta roof
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(sx, sz) * 0.82, sy * 0.50, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = sy * 0.58 + sy * 0.24;
      group.add(roof);
      const door = new THREE.Mesh(createBevelBoxGeo(0.42, 0.74, 0.06, 0.01), darkWoodMat);
      door.position.set(0, 0.38, sz * 0.5 + 0.015);
      group.add(door);
      for (const wx of [-0.52, 0.52]) {
        const win = new THREE.Mesh(createBevelBoxGeo(0.34, 0.34, 0.06, 0.008), warmWindowMat);
        win.position.set(wx, 0.62, sz * 0.5 + 0.015);
        group.add(win);
      }
      break;
    }

    case "stone_village_well": {
      const wellRing = new THREE.Mesh(new THREE.CylinderGeometry(sx * 0.46, sx * 0.49, 0.52, 14), stoneMat);
      wellRing.position.y = 0.26;
      group.add(wellRing);
      const wellWater = new THREE.Mesh(
        new THREE.CylinderGeometry(sx * 0.36, sx * 0.36, 0.04, 12),
        makeMat(THREE, { color: 0x0284c7, roughness: 0.12 })
      );
      wellWater.position.y = 0.46;
      group.add(wellWater);
      for (const px of [-sx * 0.42, sx * 0.42]) {
        const post = new THREE.Mesh(createBevelBoxGeo(0.065, 0.78, 0.065, 0.008), darkWoodMat);
        post.position.set(px, 0.82, 0);
        group.add(post);
      }
      const roof = new THREE.Mesh(new THREE.ConeGeometry(sx * 0.68, 0.36, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 1.28;
      group.add(roof);
      break;
    }

    case "industrial_conveyor_assembly": {
      const beltMat = makeMat(THREE, { color: 0x1e293b, roughness: 0.85 });
      const amberMat = makeMat(THREE, { color: 0xf59e0b, roughness: 0.42 });
      const frame = new THREE.Mesh(createBevelBoxGeo(sx, 0.16, sz, 0.015), steelMat);
      frame.position.y = 0.62;
      group.add(frame);
      const belt = new THREE.Mesh(new THREE.BoxGeometry(sx - 0.14, 0.04, sz - 0.14), beltMat);
      belt.position.y = 0.72;
      group.add(belt);
      for (const lx of [-sx * 0.44, 0, sx * 0.44]) {
        const leg = new THREE.Mesh(createBevelBoxGeo(0.09, 0.62, sz - 0.16, 0.01), steelMat);
        leg.position.set(lx, 0.31, 0);
        group.add(leg);
      }
      const movingCrates = [];
      for (let c = 0; c < 4; c++) {
        const crate = new THREE.Mesh(createBevelBoxGeo(0.32, 0.24, 0.32, 0.015), c % 2 === 0 ? amberMat : woodMat);
        crate.position.set(-sx * 0.38 + c * (sx * 0.25), 0.86, 0);
        group.add(crate);
        movingCrates.push({ mesh: crate, minX: -sx * 0.42, maxX: sx * 0.42, offset: c / 4 });
      }
      handles.conveyorItems.push(...movingCrates);
      break;
    }

    case "mechanical_gear_drive": {
      const brassMat = makeMat(THREE, { color: 0xd97706, roughness: 0.28, metalness: 0.85 });
      const housing = new THREE.Mesh(createBevelBoxGeo(sx, sy * 0.42, sz * 0.72, 0.02), makeMat(THREE, { color: 0x334155, roughness: 0.48, metalness: 0.6 }));
      housing.position.y = sy * 0.21;
      group.add(housing);

      const makeGear = (radius, teeth, mat) => {
        const g = new THREE.Group();
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.12, 16), mat);
        hub.rotation.x = Math.PI / 2;
        g.add(hub);
        for (let t = 0; t < teeth; t++) {
          const ang = (t / teeth) * Math.PI * 2;
          const tooth = new THREE.Mesh(createBevelBoxGeo(0.07, 0.11, 0.12, 0.008), mat);
          tooth.position.set(Math.cos(ang) * (radius + 0.04), Math.sin(ang) * (radius + 0.04), 0);
          tooth.rotation.z = ang;
          g.add(tooth);
        }
        return g;
      };
      const gearA = makeGear(0.34, 12, brassMat);
      gearA.position.set(-0.22, 1.02, 0.18);
      group.add(gearA);
      const gearB = makeGear(0.24, 8, steelMat);
      gearB.position.set(0.38, 1.08, 0.18);
      group.add(gearB);
      handles.rotatingGears.push({ node: gearA, speed: 1.6 }, { node: gearB, speed: -2.4 });
      break;
    }

    case "industrial_thermal_boiler": {
      const copperMat = makeMat(THREE, { color: 0xb45309, roughness: 0.34, metalness: 0.76 });
      const coreGlow = makeMat(THREE, { color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.4, roughness: 0.2 });
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(sx * 0.42, sx * 0.44, sy * 0.76, 16), copperMat);
      drum.position.y = sy * 0.40;
      group.add(drum);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(sx * 0.42, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), steelMat);
      dome.position.y = sy * 0.78;
      group.add(dome);
      const furnaceWindow = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 12), coreGlow);
      furnaceWindow.rotation.x = Math.PI / 2;
      furnaceWindow.position.set(0, 0.46, sx * 0.42);
      group.add(furnaceWindow);
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.42, 10), steelMat);
      chimney.position.set(0, sy * 0.96, 0);
      group.add(chimney);
      const steamMat = makeMat(THREE, { color: 0xf1f5f9, transparent: true, opacity: 0.48, roughness: 0.9 });
      for (let i = 0; i < 4; i++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.08 + i * 0.02, 8, 6), steamMat);
        puff.position.set(0, sy + 0.16 + i * 0.14, 0);
        group.add(puff);
        handles.steamVents.push({ mesh: puff, baseY: sy + 0.14, phase: i * 0.95 });
      }
      handles.emissivePulses.push({ mesh: furnaceWindow, baseIntensity: 1.4, speed: 2.8 });
      break;
    }

    case "geodesic_glass_observatory": {
      // Unseen Novel World Showcase: Translucent Geodesic Steel-Ribbed Conservatory + Glowing Bioluminescent Flora!
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(sx * 0.46, sx * 0.50, 0.24, 16), stoneMat);
      plinth.position.y = 0.12;
      group.add(plinth);
      const domeRadius = Math.min(sx, sz) * 0.44;
      const domeGlass = new THREE.Mesh(
        new THREE.IcosahedronGeometry(domeRadius, 1),
        makeMat(THREE, { color: 0x7dd3fc, roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.30 })
      );
      domeGlass.scale.set(1, 0.92, 1);
      domeGlass.position.y = 0.24 + domeRadius * 0.58;
      group.add(domeGlass);

      const domeWire = new THREE.Mesh(
        new THREE.IcosahedronGeometry(domeRadius + 0.015, 1),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.3, wireframe: true })
      );
      domeWire.scale.set(1, 0.92, 1);
      domeWire.position.copy(domeGlass.position);
      group.add(domeWire);

      // Glowing Bioluminescent Crystal Botanical Core inside the dome!
      const bioCyan = makeMat(THREE, { color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.5, roughness: 0.2 });
      const bioEmerald = makeMat(THREE, { color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 1.35, roughness: 0.22 });
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.58 + (i % 2) * 0.24, 6), i % 2 === 0 ? bioCyan : bioEmerald);
        crystal.position.set(Math.cos(ang) * 0.34, 0.48, Math.sin(ang) * 0.34);
        crystal.rotation.set(Math.sin(ang) * 0.22, 0, -Math.cos(ang) * 0.22);
        group.add(crystal);
        handles.emissivePulses.push({ mesh: crystal, baseIntensity: 1.4, speed: 2.2 + i * 0.35 });
      }
      handles.novelDome = { group, plinth, domeGlass, domeWire };
      break;
    }

    case "solar_array_tower": {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, sy * 0.72, 10), steelMat);
      mast.position.y = sy * 0.36;
      group.add(mast);
      const panelGroup = new THREE.Group();
      panelGroup.position.set(0, sy * 0.74, 0);
      panelGroup.rotation.x = 0.42;
      const pvMat = makeMat(THREE, { color: 0x1d4ed8, emissive: 0x1e40af, emissiveIntensity: 0.35, roughness: 0.18, metalness: 0.65 });
      const wing = new THREE.Mesh(createBevelBoxGeo(sx * 1.15, 0.06, sz * 0.72, 0.01), pvMat);
      panelGroup.add(wing);
      group.add(panelGroup);
      handles.windSwayNodes.push({ node: panelGroup, amp: 0.06, speed: 0.65, phase: 0.1, axis: "y" });
      break;
    }

    default: {
      // Safe beveled pavilion fallback (still multi-part, never a raw primitive cube!)
      const plinth = new THREE.Mesh(createBevelBoxGeo(sx, 0.18, sz, 0.02), stoneMat);
      plinth.position.y = 0.09;
      group.add(plinth);
      const body = new THREE.Mesh(createBevelBoxGeo(sx * 0.85, sy * 0.72, sz * 0.85, 0.02), woodMat);
      body.position.y = 0.18 + sy * 0.36;
      group.add(body);
      break;
    }
  }

  enableShadows(group, true, true);
  return group;
}

// ============================================================================
// 5. MAIN ENTRYPOINT: BUILD COMPLETE CREATIVE 3D WORLD FROM VALIDATED SPEC
// ============================================================================
export function buildCreativeWorldFromSpec(THREE, validatedSpec) {
  const root = new THREE.Group();
  root.userData = {
    creativeWorld: true,
    category: validatedSpec?.concept?.environmentCategory || "unknown",
    artDirection: validatedSpec?.artDirection?.id || "premium_stylized_3d"
  };

  const handles = {
    root,
    spec: validatedSpec,
    structures: new Map(),
    livingEntities: [],
    windSwayNodes: [],
    ropeBridgeNodes: [],
    lanternPendulums: [],
    rotatingGears: [],
    conveyorItems: [],
    steamVents: [],
    emissivePulses: [],
    pondBasin: null,
    trickleFilter: null,
    waterfall: null,
    piping: null,
    grainFeeder: null,
    treehouseCabin: null,
    treehouseLadder: null,
    novelDome: null,
    tools: {}
  };

  // 1. Terrain base
  const terrain = buildTerrainBase(THREE, validatedSpec);
  root.add(terrain);
  handles.terrain = terrain;

  // 2. Main + Supporting Structures
  const allStructures = [
    ...(validatedSpec.mainStructures || []),
    ...(validatedSpec.supportingStructures || [])
  ];
  for (const st of allStructures) {
    const built = buildStructureByAssetType(THREE, st, handles);
    root.add(built);
    handles.structures.set(st.id, { spec: st, group: built });
  }

  // 3. Articulated Living Entities (Multi-Segment Koi Fish & Chickens)
  for (let i = 0; i < (validatedSpec.livingEntities || []).length; i++) {
    const ent = validatedSpec.livingEntities[i];
    if (ent.species === "koi_fish") {
      const koi = buildArticulatedKoiFish(THREE, ent.variant, 0.96 + (i % 3) * 0.09);
      koi.root.position.set(ent.pos[0], ent.pos[1], ent.pos[2]);
      root.add(koi.root);
      handles.livingEntities.push({
        id: ent.id,
        species: "koi_fish",
        variant: ent.variant,
        rig: koi,
        basePos: [...ent.pos],
        bounds: ent.bounds,
        seed: i * 1.73 + 0.5
      });
    } else if (ent.species === "chicken") {
      const chicken = buildArticulatedChicken(THREE, ent.variant);
      chicken.root.position.set(ent.pos[0], ent.pos[1], ent.pos[2]);
      root.add(chicken.root);
      handles.livingEntities.push({
        id: ent.id,
        species: "chicken",
        variant: ent.variant,
        rig: chicken,
        basePos: [...ent.pos],
        perched: Boolean(ent.perched),
        targetFeeder: ent.targetFeeder || [0.35, 0, 0.55],
        coopPos: ent.coopPos || [-1.15, 0, -0.35],
        bounds: ent.bounds,
        seed: i * 2.17 + 0.8
      });
    }
  }

  // 4. Pre-build reusable handheld tools for zero-allocation action transitions
  for (const toolName of ["shovel", "brick", "pipe_wrench", "fish_net", "feed_scoop", "hammer"]) {
    const mesh = buildCreativeToolMesh(THREE, toolName);
    mesh.visible = false;
    root.add(mesh);
    handles.tools[toolName] = mesh;
  }

  // Compute accurate world bounding box for intelligent camera framing
  const dims = validatedSpec.worldLayout?.dimensions || [5.6, 0.75, 4.4];
  handles.cameraBounds = {
    cx: 0,
    cy: validatedSpec.concept?.environmentCategory === "treehouse" ? 1.35 : 0.65,
    cz: 0.05,
    spanW: dims[0] * 0.76,
    spanH: validatedSpec.concept?.environmentCategory === "treehouse" ? 3.1 : 2.0,
    spanD: dims[2] * 0.72
  };

  return handles;
}
