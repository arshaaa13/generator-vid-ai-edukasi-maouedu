// MaouEdu — Premium Calibrated PBR Material System (Part 6)
// Generates and caches deterministic paired 512x512 (or 256x256 in preview) PBR texture maps:
//   - Albedo (sRGB with subtle crevice AO baked in)
//   - Tangent-Space Normal Map (computed via 3x3 Sobel filter from height field!)
//   - Roughness Map (physically differentiated per material class)
//   - Metallic calibration & MeshPhysicalMaterial sheen/clearcoat where physically meaningful
// Differentiates Skin, Fabric, Wood, Metal, Wet/Dry Soil, Water + Caustics, Vegetation,
// Stone, Brick, Shingle, Thatch, Straw, Feathers, Hair, and Koi Scales.

import { resolveArtDirectionProfile, resolveQualityExecutionProfile } from "./art-direction-system.js";

const PBR_BASE_CANVAS_CACHE = new Map();
const PBR_SET_CACHE = new Map();
let TOTAL_TEXTURES_CREATED = 0;
let TOTAL_TEXTURE_BYTES_EST = 0;

function h2(x, y, s = 1) {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Converts a greyscale height canvas into a true tangent-space RGB Normal Map via 3x3 Sobel operator.
 * Runs once per cached texture kind so runtime cost during 30 FPS rendering is zero!
 */
export function buildSobelNormalCanvas(heightCanvas, strength = 2.4) {
  if (typeof document === "undefined" || !heightCanvas) return null;
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext("2d");
  if (!hCtx) return null;

  const src = hCtx.getImageData(0, 0, w, h).data;
  const outCanvas = document.createElement("canvas");
  outCanvas.width = w;
  outCanvas.height = h;
  const oCtx = outCanvas.getContext("2d");
  const outImg = oCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      dst[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
      dst[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      dst[idx + 3] = 255;
    }
  }
  oCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

export const MATERIAL_CLASS_SPECS = Object.freeze({
  skin_stylized: Object.freeze({ class: "skin", roughness: 0.56, metalness: 0.0, sheen: 0.34, sheenColor: 0xffb38a, sheenRoughness: 0.74, clearcoat: 0.03, clearcoatRoughness: 0.68, normalScale: 0.32, envMapIntensity: 0.72 }),
  hair_stylized: Object.freeze({ class: "hair", roughness: 0.42, metalness: 0.04, sheen: 0.52, sheenColor: 0x94a3b8, sheenRoughness: 0.48, clearcoat: 0.14, clearcoatRoughness: 0.42, normalScale: 0.55, envMapIntensity: 0.88 }),
  fabric_woven_cotton: Object.freeze({ class: "fabric", roughness: 0.82, metalness: 0.01, sheen: 0.54, sheenColor: 0xe2f5f2, sheenRoughness: 0.84, clearcoat: 0.0, normalScale: 0.58, envMapIntensity: 0.58 }),
  fabric_twill_denim: Object.freeze({ class: "fabric", roughness: 0.86, metalness: 0.01, sheen: 0.44, sheenColor: 0x94a3b8, sheenRoughness: 0.88, clearcoat: 0.0, normalScale: 0.66, envMapIntensity: 0.52 }),
  wood_cedar_plank: Object.freeze({ class: "wood", roughness: 0.70, metalness: 0.02, sheen: 0.06, clearcoat: 0.04, clearcoatRoughness: 0.65, normalScale: 0.78, envMapIntensity: 0.68 }),
  wood_weathered_timber: Object.freeze({ class: "wood", roughness: 0.80, metalness: 0.02, sheen: 0.04, clearcoat: 0.0, normalScale: 0.86, envMapIntensity: 0.58 }),
  wood_oak_bark: Object.freeze({ class: "wood", roughness: 0.90, metalness: 0.01, sheen: 0.0, clearcoat: 0.0, normalScale: 1.05, envMapIntensity: 0.48 }),
  wood_bamboo_woven: Object.freeze({ class: "wood", roughness: 0.76, metalness: 0.02, sheen: 0.08, clearcoat: 0.06, clearcoatRoughness: 0.58, normalScale: 0.82, envMapIntensity: 0.66 }),
  metal_forged_iron: Object.freeze({ class: "metal", roughness: 0.38, metalness: 0.84, sheen: 0.0, clearcoat: 0.06, clearcoatRoughness: 0.42, normalScale: 0.54, envMapIntensity: 1.15 }),
  metal_brushed_steel: Object.freeze({ class: "metal", roughness: 0.28, metalness: 0.88, sheen: 0.0, clearcoat: 0.12, clearcoatRoughness: 0.28, normalScale: 0.46, envMapIntensity: 1.24 }),
  metal_aged_brass: Object.freeze({ class: "metal", roughness: 0.30, metalness: 0.86, sheen: 0.0, clearcoat: 0.14, clearcoatRoughness: 0.30, normalScale: 0.42, envMapIntensity: 1.20 }),
  soil_wet_paddy_mud: Object.freeze({ class: "soil_wet", roughness: 0.34, metalness: 0.02, sheen: 0.0, clearcoat: 0.18, clearcoatRoughness: 0.34, normalScale: 0.68, envMapIntensity: 0.64 }),
  soil_dry_bund_clay: Object.freeze({ class: "soil_dry", roughness: 0.92, metalness: 0.01, sheen: 0.0, clearcoat: 0.0, normalScale: 0.86, envMapIntensity: 0.45 }),
  soil_cutaway_strata: Object.freeze({ class: "soil_dry", roughness: 0.91, metalness: 0.01, sheen: 0.0, clearcoat: 0.0, normalScale: 0.84, envMapIntensity: 0.48 }),
  water_clear_pond: Object.freeze({ class: "water", roughness: 0.07, metalness: 0.06, sheen: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.05, normalScale: 0.45, envMapIntensity: 1.40, transparent: true, opacity: 0.64 }),
  water_paddy_canal: Object.freeze({ class: "water", roughness: 0.08, metalness: 0.06, sheen: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.06, normalScale: 0.48, envMapIntensity: 1.38, transparent: true, opacity: 0.72 }),
  foliage_leaf_vein: Object.freeze({ class: "vegetation", roughness: 0.60, metalness: 0.0, sheen: 0.20, sheenColor: 0xbef264, sheenRoughness: 0.72, clearcoat: 0.06, clearcoatRoughness: 0.56, normalScale: 0.55, envMapIntensity: 0.72 }),
  grass_meadow: Object.freeze({ class: "vegetation", roughness: 0.86, metalness: 0.0, sheen: 0.16, sheenColor: 0xa3e635, sheenRoughness: 0.85, clearcoat: 0.0, normalScale: 0.76, envMapIntensity: 0.55 }),
  stone_river_masonry: Object.freeze({ class: "stone", roughness: 0.84, metalness: 0.02, sheen: 0.0, clearcoat: 0.0, normalScale: 0.94, envMapIntensity: 0.58 }),
  brick_terracotta: Object.freeze({ class: "stone", roughness: 0.82, metalness: 0.02, sheen: 0.0, clearcoat: 0.0, normalScale: 0.96, envMapIntensity: 0.56 }),
  roof_shingle_clay: Object.freeze({ class: "stone", roughness: 0.72, metalness: 0.02, sheen: 0.0, clearcoat: 0.04, clearcoatRoughness: 0.62, normalScale: 0.88, envMapIntensity: 0.64 }),
  thatch_roof: Object.freeze({ class: "vegetation", roughness: 0.92, metalness: 0.0, sheen: 0.08, clearcoat: 0.0, normalScale: 0.92, envMapIntensity: 0.46 }),
  straw_golden: Object.freeze({ class: "vegetation", roughness: 0.88, metalness: 0.0, sheen: 0.12, clearcoat: 0.0, normalScale: 0.78, envMapIntensity: 0.52 }),
  feather_plumage: Object.freeze({ class: "animal", roughness: 0.74, metalness: 0.0, sheen: 0.32, sheenColor: 0xfef3c7, sheenRoughness: 0.72, clearcoat: 0.0, normalScale: 0.62, envMapIntensity: 0.62 }),
  koi_scales_wet: Object.freeze({ class: "aquatic_animal", roughness: 0.24, metalness: 0.08, sheen: 0.18, clearcoat: 0.82, clearcoatRoughness: 0.12, normalScale: 0.48, envMapIntensity: 1.18 }),
  pebble_riverbed: Object.freeze({ class: "stone", roughness: 0.80, metalness: 0.02, sheen: 0.0, clearcoat: 0.08, clearcoatRoughness: 0.45, normalScale: 0.95, envMapIntensity: 0.64 }),
  tile_architectural: Object.freeze({ class: "stone", roughness: 0.36, metalness: 0.08, sheen: 0.0, clearcoat: 0.22, clearcoatRoughness: 0.28, normalScale: 0.52, envMapIntensity: 0.88 })
});

/**
 * Generates and caches a paired PBR texture pack (map, normalMap, roughnessMap) at 512px (or 256px preview).
 */
export function getPremiumPbrTextureSet(THREE, kind, options = {}) {
  const {
    tint = "#ffffff",
    repeatX = 2,
    repeatY = 2,
    qualityProfile = "production"
  } = options;
  const qp = resolveQualityExecutionProfile(qualityProfile);
  const size = qp.textureResolution || 512;
  const enableNormals = qp.enableNormalMaps !== false;
  const baseKey = `${kind}|${tint}|${size}|${enableNormals ? "n1" : "n0"}`;
  const key = `${baseKey}|${repeatX}|${repeatY}`;
  if (PBR_SET_CACHE.has(key)) return PBR_SET_CACHE.get(key);
  if (typeof document === "undefined" || !THREE?.CanvasTexture) {
    return { map: null, normalMap: null, roughnessMap: null, bumpMap: null, size };
  }

  const wrap = (canvas, isColor) => {
    if (!canvas) return null;
    const tex = new THREE.CanvasTexture(canvas);
    if (THREE.RepeatWrapping !== undefined) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
    }
    tex.repeat?.set?.(repeatX, repeatY);
    if (isColor && "colorSpace" in tex && THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
  };

  if (PBR_BASE_CANVAS_CACHE.has(baseKey)) {
    const cached = PBR_BASE_CANVAS_CACHE.get(baseKey);
    const out = {
      map: wrap(cached.cMap, true),
      normalMap: wrap(cached.normalCanvas, false),
      roughnessMap: wrap(cached.cRough, false),
      bumpMap: enableNormals ? null : wrap(cached.cHeight, false),
      size
    };
    PBR_SET_CACHE.set(key, out);
    return out;
  }

  const cMap = document.createElement("canvas");
  const cHeight = document.createElement("canvas");
  const cRough = document.createElement("canvas");
  cMap.width = cHeight.width = cRough.width = size;
  cMap.height = cHeight.height = cRough.height = size;
  const gM = cMap.getContext("2d");
  const gH = cHeight.getContext("2d");
  const gR = cRough.getContext("2d");

  const sc = size / 512;
  let sobelStrength = 2.4;

  // Fill defaults
  gM.fillStyle = tint || "#b4b4b4";
  gM.fillRect(0, 0, size, size);
  gH.fillStyle = "#808080";
  gH.fillRect(0, 0, size, size);
  gR.fillStyle = "#c8c8c8";
  gR.fillRect(0, 0, size, size);

  if (kind === "fabric_woven_cotton" || kind === "fabric_twill_denim") {
    const isTwill = kind === "fabric_twill_denim";
    sobelStrength = isTwill ? 2.2 : 1.8;
    gM.fillStyle = "#ffffff";
    gM.fillRect(0, 0, size, size);
    gR.fillStyle = isTwill ? "#dedede" : "#d4d4d4";
    gR.fillRect(0, 0, size, size);
    const step = Math.max(3, Math.round(4 * sc));
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const diag = isTwill ? ((Math.floor(x / step) + Math.floor(y / step)) % 3 === 0 ? 1 : 0) : ((Math.floor(x / step) + Math.floor(y / step)) & 1);
        const n = (h2(x, y, 5) - 0.5) * 16;
        const mTone = Math.round((diag ? 248 : 230) + n * 0.4);
        const hTone = Math.round((diag ? 156 : 106) + n);
        const rTone = Math.round((diag ? 222 : 196) + n * 0.6);
        gM.fillStyle = `rgb(${mTone},${mTone},${mTone})`;
        gM.fillRect(x, y, step, step);
        gH.fillStyle = `rgb(${hTone},${hTone},${hTone})`;
        gH.fillRect(x, y, step, step);
        gR.fillStyle = `rgb(${rTone},${rTone},${rTone})`;
        gR.fillRect(x, y, step, step);
      }
    }
    // Subtle garment stitched seam accent
    gH.fillStyle = "#525252";
    gH.fillRect(0, Math.round(size * 0.5), size, Math.max(2, Math.round(3 * sc)));
  } else if (kind === "hair_stylized") {
    sobelStrength = 2.6;
    gM.fillStyle = "#ececec";
    gM.fillRect(0, 0, size, size);
    gR.fillStyle = "#7c7c7c";
    gR.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += Math.max(2, Math.round(3 * sc))) {
      const n = h2(x, 3, 19);
      const tone = Math.round(215 + n * 40);
      const hVal = Math.round(88 + n * 95);
      const rVal = Math.round(96 + (1 - n) * 58);
      gM.fillStyle = `rgb(${tone},${tone},${tone})`;
      gM.fillRect(x, 0, Math.max(2, Math.round(3 * sc)), size);
      gH.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
      gH.fillRect(x, 0, Math.max(2, Math.round(3 * sc)), size);
      gR.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      gR.fillRect(x, 0, Math.max(2, Math.round(3 * sc)), size);
    }
  } else if (kind === "skin_stylized") {
    sobelStrength = 0.8;
    gM.fillStyle = "#ffffff";
    gM.fillRect(0, 0, size, size);
    gR.fillStyle = "#989898";
    gR.fillRect(0, 0, size, size);
    for (let i = 0; i < Math.round(520 * sc); i++) {
      const x = h2(i, 1, 41) * size;
      const y = h2(i, 2, 41) * size;
      const rad = (1.5 + h2(i, 3, 41) * 3.5) * sc;
      const bv = Math.round(122 + h2(i, 4, 41) * 14);
      gH.fillStyle = `rgba(${bv},${bv},${bv},0.45)`;
      gH.beginPath(); gH.arc(x, y, rad, 0, Math.PI * 2); gH.fill();
    }
  } else if (kind === "wood_cedar_plank" || kind === "wood_weathered_timber" || kind === "wood") {
    const weathered = kind === "wood_weathered_timber";
    sobelStrength = weathered ? 3.2 : 2.6;
    gM.fillStyle = tint !== "#ffffff" ? tint : weathered ? "#7a5234" : "#b87a45";
    gM.fillRect(0, 0, size, size);
    gR.fillStyle = weathered ? "#d0d0d0" : "#b4b4b4";
    gR.fillRect(0, 0, size, size);
    const step = Math.max(2, Math.round(3 * sc));
    for (let y = 0; y < size; y += step) {
      const wave = Math.sin(y * 0.04 / sc) * 14 + Math.cos(y * 0.11 / sc) * 5;
      const band = Math.sin((y / sc + wave) * 0.15);
      const a = 0.08 + Math.abs(band) * 0.18;
      gM.fillStyle = band > 0 ? `rgba(54,26,10,${a.toFixed(3)})` : `rgba(255,226,184,${(a * 0.6).toFixed(3)})`;
      gM.fillRect(0, y, size, step);
      const hv = Math.round(128 + band * 34);
      gH.fillStyle = `rgb(${hv},${hv},${hv})`;
      gH.fillRect(0, y, size, step);
      const rv = Math.round((weathered ? 204 : 178) - band * 24);
      gR.fillStyle = `rgb(${rv},${rv},${rv})`;
      gR.fillRect(0, y, size, step);
    }
    // Plank bevel seams & subtle edge wear highlights
    for (let p = 1; p < 4; p++) {
      const py = Math.round(p * (size / 4));
      gM.fillStyle = "rgba(38,18,6,0.52)";
      gM.fillRect(0, py - 2, size, 4);
      gM.fillStyle = "rgba(255,232,196,0.18)";
      gM.fillRect(0, py + 2, size, 3);
      gH.fillStyle = "#1c1c1c";
      gH.fillRect(0, py - 2, size, 4);
      gR.fillStyle = "#e8e8e8";
      gR.fillRect(0, py - 2, size, 4);
    }
    for (let k = 0; k < 5; k++) {
      const kx = (75 + ((k * 107) % 360)) * sc;
      const ky = (52 + ((k * 97) % 410)) * sc;
      gM.strokeStyle = "rgba(62,28,10,0.34)";
      gM.lineWidth = 2.5 * sc;
      gM.beginPath(); gM.ellipse?.(kx, ky, 26 * sc, 10 * sc, 0.05, 0, Math.PI * 2); gM.stroke();
      gH.strokeStyle = "#484848";
      gH.beginPath(); gH.ellipse?.(kx, ky, 26 * sc, 10 * sc, 0.05, 0, Math.PI * 2); gH.stroke();
    }
  } else if (kind === "wood_oak_bark" || kind === "bark" || kind === "palm_bark") {
    sobelStrength = 3.8;
    const isPalm = kind === "palm_bark";
    gM.fillStyle = isPalm ? "#6c4b30" : "#563822";
    gM.fillRect(0, 0, size, size);
    gR.fillStyle = "#dcdcdc";
    gR.fillRect(0, 0, size, size);
    if (isPalm) {
      for (let y = 0; y < size; y += Math.round(14 * sc)) {
        gM.fillStyle = "rgba(36,22,11,0.58)";
        gM.fillRect(0, y, size, Math.round(5 * sc));
        gH.fillStyle = "#323232";
        gH.fillRect(0, y, size, Math.round(5 * sc));
      }
    } else {
      for (let x = 0; x < size; x += Math.max(4, Math.round(7 * sc))) {
        const v = h2(x, 4, 31);
        const w = (3 + v * 5) * sc;
        gM.fillStyle = v > 0.5 ? "rgba(28,16,9,0.52)" : "rgba(132,96,64,0.30)";
        gM.fillRect(x, 0, w, size);
        const hv = Math.round(54 + v * 145);
        gH.fillStyle = `rgb(${hv},${hv},${hv})`;
        gH.fillRect(x, 0, w, size);
      }
      // Subtle mossy bark flecks
      for (let m = 0; m < 60; m++) {
        const mx = h2(m, 1, 77) * size;
        const my = h2(m, 2, 77) * size;
        gM.fillStyle = "rgba(86,118,46,0.22)";
        gM.beginPath(); gM.arc(mx, my, (4 + h2(m, 3, 77) * 9) * sc, 0, Math.PI * 2); gM.fill();
      }
    }
  } else if (kind === "wood_bamboo_woven" || kind === "woven_bamboo") {
    sobelStrength = 2.8;
    gM.fillStyle = "#c8a363";
    gM.fillRect(0, 0, size, size);
    gR.fillStyle = "#c4c4c4";
    gR.fillRect(0, 0, size, size);
    const step = Math.round(16 * sc);
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const odd = ((Math.round(x / step) + Math.round(y / step)) & 1);
        gM.fillStyle = odd ? "#b08444" : "#dab978";
        gM.fillRect(x + 1, y + 1, step - 2, step - 2);
        gH.fillStyle = odd ? "#5c5c5c" : "#b8b8b8";
        gH.fillRect(x + 1, y + 1, step - 2, step - 2);
      }
    }
  } else if (kind === "soil_wet_paddy_mud" || kind === "wet_paddy_mud") {
    sobelStrength = 2.2;
    gM.fillStyle = "#48301e";
    gM.fillRect(0, 0, size, size);
    gH.fillStyle = "#7e7e7e";
    gH.fillRect(0, 0, size, size);
    gR.fillStyle = "#6e6e6e"; // moist dark loamy paddy mud
    gR.fillRect(0, 0, size, size);
    // Organic irregular wet mud clods, footprints & damp silt hollows (zero straight metallic stripes!)
    for (let i = 0; i < 380; i++) {
      const x = h2(i, 1, 9) * size;
      const y = h2(i, 2, 9) * size;
      const rx = (5 + h2(i, 3, 9) * 22) * sc;
      const ry = (4 + h2(i, 5, 9) * 14) * sc;
      const ang = h2(i, 6, 9) * Math.PI;
      const wetPocket = h2(i, 4, 9) < 0.35;
      gM.fillStyle = wetPocket ? "rgba(38,23,13,0.46)" : h2(i, 7, 9) > 0.5 ? "rgba(92,63,38,0.34)" : "rgba(56,37,22,0.40)";
      gM.beginPath(); gM.ellipse?.(x, y, rx, ry, ang, 0, Math.PI * 2); gM.fill();
      gH.fillStyle = wetPocket ? "rgba(52,52,52,0.55)" : "rgba(168,168,168,0.45)";
      gH.beginPath(); gH.ellipse?.(x, y, rx * 0.85, ry * 0.85, ang, 0, Math.PI * 2); gH.fill();
      gR.fillStyle = wetPocket ? "rgba(48,48,48,0.55)" : "rgba(136,136,136,0.45)";
      gR.beginPath(); gR.ellipse?.(x, y, rx * 0.9, ry * 0.9, ang, 0, Math.PI * 2); gR.fill();
    }
  } else if (kind === "soil_dry_bund_clay" || kind === "dry_bund_clay" || kind === "soil_cutaway_strata" || kind === "soil") {
    sobelStrength = 2.9;
    const isStrata = kind === "soil_cutaway_strata" || kind === "soil";
    if (isStrata) {
      const grad = gM.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, "#4c3220");
      grad.addColorStop(0.28, "#72492c");
      grad.addColorStop(0.68, "#5d3a22");
      grad.addColorStop(1, "#3c2416");
      gM.fillStyle = grad;
    } else {
      gM.fillStyle = "#8a6d4b";
    }
    gM.fillRect(0, 0, size, size);
    gR.fillStyle = "#eaeaea"; // matte dry soil
    gR.fillRect(0, 0, size, size);
    for (let i = 0; i < 480; i++) {
      const x = h2(i, 1, 13) * size;
      const y = h2(i, 2, 13) * size;
      const r = (2 + h2(i, 3, 13) * 7) * sc;
      const v = h2(i, 4, 13);
      gM.fillStyle = !isStrata && v > 0.78 ? "rgba(104,136,56,0.34)" : v > 0.42 ? "rgba(116,86,56,0.36)" : "rgba(164,134,98,0.34)";
      gM.beginPath(); gM.arc(x, y, r, 0, Math.PI * 2); gM.fill();
      const bv = Math.round(82 + v * 105);
      gH.fillStyle = `rgba(${bv},${bv},${bv},0.60)`;
      gH.beginPath(); gH.arc(x, y, r * 0.85, 0, Math.PI * 2); gH.fill();
    }
    if (isStrata) {
      gM.strokeStyle = "rgba(182,145,94,0.38)";
      gM.lineWidth = 2 * sc;
      for (let r = 0; r < 16; r++) {
        const rx = h2(r, 9, 19) * size;
        gM.beginPath();
        gM.moveTo(rx, 0);
        gM.quadraticCurveTo(rx + (h2(r, 2, 19) - 0.5) * 48 * sc, 54 * sc, rx + (h2(r, 3, 19) - 0.5) * 64 * sc, 118 * sc);
        gM.stroke();
      }
    }
  } else if (kind === "grass_meadow" || kind === "grass" || kind === "lush_grass_edge") {
    sobelStrength = 2.2;
    gM.fillStyle = tint !== "#ffffff" ? tint : kind === "lush_grass_edge" ? "#4e7a31" : "#629442";
    gM.fillRect(0, 0, size, size);
    gR.fillStyle = "#dcdcdc";
    gR.fillRect(0, 0, size, size);
    for (let i = 0; i < 680; i++) {
      const x = h2(i, 1, 31) * size;
      const y = h2(i, 2, 31) * size;
      const v = h2(i, 3, 31);
      gM.fillStyle = v > 0.66 ? "rgba(148,192,82,0.32)" : v > 0.28 ? "rgba(48,86,28,0.34)" : "rgba(116,92,52,0.22)";
      gM.fillRect(x, y, Math.max(2, Math.round(3 * sc)), (9 + v * 11) * sc);
      const hv = Math.round(92 + v * 96);
      gH.fillStyle = `rgb(${hv},${hv},${hv})`;
      gH.fillRect(x, y, Math.max(2, Math.round(3 * sc)), (8 + v * 9) * sc);
    }
  } else if (kind === "foliage_leaf_vein") {
    sobelStrength = 2.4;
    gM.fillStyle = "#ffffff";
    gM.fillRect(0, 0, size, size);
    gR.fillStyle = "#a6a6a6";
    gR.fillRect(0, 0, size, size);
    // Central midrib + parallel botanical veins!
    gM.fillStyle = "rgba(215,245,180,0.45)";
    gM.fillRect(Math.round(size * 0.48), 0, Math.round(size * 0.04), size);
    gH.fillStyle = "#d8d8d8";
    gH.fillRect(Math.round(size * 0.48), 0, Math.round(size * 0.04), size);
    for (let x = 0; x < size; x += Math.round(14 * sc)) {
      gH.fillStyle = "#9e9e9e";
      gH.fillRect(x, 0, Math.round(3 * sc), size);
      gM.fillStyle = "rgba(0,0,0,0.06)";
      gM.fillRect(x, 0, Math.round(2 * sc), size);
    }
  } else if (kind === "water_clear_pond" || kind === "water_paddy_canal") {
    sobelStrength = 2.0;
    gM.fillStyle = kind === "water_paddy_canal" ? "#4b8b8e" : "#2e9cc7";
    gM.fillRect(0, 0, size, size);
    gR.fillStyle = "#181818"; // crisp reflective water
    gR.fillRect(0, 0, size, size);
    // Multi-directional organic wave height field for Sobel normal map!
    const step = Math.max(4, Math.round(4 * sc));
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const u = (x / size) * Math.PI * 2;
        const v = (y / size) * Math.PI * 2;
        const w =
          Math.sin(u * 3 + v * 2) * 0.40 +
          Math.cos(u * 5 - v * 4) * 0.30 +
          Math.sin((u + v) * 7) * 0.18 +
          Math.cos(u * 2 + v * 6) * 0.12;
        const hv = Math.round(128 + w * 68);
        gH.fillStyle = `rgb(${hv},${hv},${hv})`;
        gH.fillRect(x, y, step, step);
      }
    }
  } else if (kind === "water_caustics") {
    sobelStrength = 1.0;
    gM.fillStyle = "#000000";
    gM.fillRect(0, 0, size, size);
    gM.strokeStyle = "rgba(186, 240, 255, 0.72)";
    gM.lineWidth = 3.2 * sc;
    for (let i = 0; i < 42; i++) {
      const cx = h2(i, 1, 88) * size;
      const cy = h2(i, 2, 88) * size;
      const rx = (28 + h2(i, 3, 88) * 52) * sc;
      const ry = (20 + h2(i, 4, 88) * 44) * sc;
      gM.beginPath();
      gM.ellipse?.(cx, cy, rx, ry, h2(i, 5, 88) * Math.PI, 0, Math.PI * 2);
      gM.stroke();
    }
  } else if (kind === "stone_river_masonry" || kind === "canal_stone") {
    sobelStrength = 3.4;
    gM.fillStyle = "#6e736c";
    gM.fillRect(0, 0, size, size);
    gH.fillStyle = "#363636"; // recessed mortar joints!
    gH.fillRect(0, 0, size, size);
    gR.fillStyle = "#d8d8d8";
    gR.fillRect(0, 0, size, size);
    const rows = 6, cols = 4;
    const rh = size / rows, cw = size / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const v = h2(c + 4, r + 2, 17);
        const s = Math.round(98 + v * 58);
        gM.fillStyle = v > 0.74 ? `rgb(${s - 10},${s + 8},${s - 14})` : `rgb(${s},${s - 2},${s - 6})`;
        gM.fillRect(c * cw + off + 4 * sc, r * rh + 4 * sc, cw - 8 * sc, rh - 8 * sc);
        gH.fillStyle = `rgb(${Math.round(150 + v * 58)},${Math.round(150 + v * 58)},${Math.round(150 + v * 58)})`;
        gH.fillRect(c * cw + off + 4 * sc, r * rh + 4 * sc, cw - 8 * sc, rh - 8 * sc);
      }
    }
  } else if (kind === "brick_terracotta" || kind === "brick") {
    sobelStrength = 3.5;
    gM.fillStyle = "#c4b6a4";
    gM.fillRect(0, 0, size, size);
    gH.fillStyle = "#303030";
    gH.fillRect(0, 0, size, size);
    gR.fillStyle = "#dadada";
    gR.fillRect(0, 0, size, size);
    const rows = 8, cols = 4;
    const rh = size / rows, cw = size / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const h = h2(c + 10, r + 5, 3);
        const red = Math.round(156 + h * 42);
        const grn = Math.round(70 + h * 24);
        const blu = Math.round(48 + h * 18);
        gM.fillStyle = `rgb(${red},${grn},${blu})`;
        gM.fillRect(c * cw + offset + 3 * sc, r * rh + 3 * sc, cw - 6 * sc, rh - 6 * sc);
        gH.fillStyle = `rgb(${Math.round(165 + h * 48)},${Math.round(165 + h * 48)},${Math.round(165 + h * 48)})`;
        gH.fillRect(c * cw + offset + 3 * sc, r * rh + 3 * sc, cw - 6 * sc, rh - 6 * sc);
      }
    }
  } else if (kind === "roof_shingle_clay" || kind === "shingle") {
    sobelStrength = 3.2;
    gM.fillStyle = tint !== "#ffffff" ? tint : "#a8462c";
    gM.fillRect(0, 0, size, size);
    gR.fillStyle = "#b8b8b8";
    gR.fillRect(0, 0, size, size);
    const rows = 8, cols = 6;
    const rh = size / rows, cw = size / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = (h2(c + 5, r + 3, 41) - 0.5) * 32;
        gM.fillStyle = shade > 0 ? "rgba(255,220,185,0.16)" : "rgba(35,12,6,0.26)";
        gM.fillRect(c * cw + off + 2 * sc, r * rh + 2 * sc, cw - 4 * sc, rh - 5 * sc);
        gH.fillStyle = "#b4b4b4";
        gH.fillRect(c * cw + off + 2 * sc, r * rh + 2 * sc, cw - 4 * sc, rh - 6 * sc);
        gH.fillStyle = "#282828";
        gH.fillRect(c * cw + off, (r + 1) * rh - 4 * sc, cw, 4 * sc);
      }
    }
  } else if (kind === "thatch_roof" || kind === "straw_golden" || kind === "straw") {
    sobelStrength = 2.8;
    const isThatch = kind === "thatch_roof";
    gM.fillStyle = isThatch ? "#8a5a32" : "#d8a842";
    gM.fillRect(0, 0, size, size);
    gR.fillStyle = "#e2e2e2";
    gR.fillRect(0, 0, size, size);
    for (let i = 0; i < 480; i++) {
      const x = h2(i, 1, 61) * size;
      const y = h2(i, 2, 61) * size;
      const ang = isThatch ? Math.PI * 0.5 + (h2(i, 3, 61) - 0.5) * 0.25 : h2(i, 3, 61) * Math.PI;
      const len = (22 + h2(i, 4, 61) * 24) * sc;
      gM.strokeStyle = h2(i, 5, 61) > 0.5
        ? (isThatch ? "rgba(182,134,76,0.48)" : "rgba(255,235,155,0.48)")
        : (isThatch ? "rgba(68,38,16,0.48)" : "rgba(138,94,22,0.44)");
      gM.lineWidth = 2.6 * sc;
      gM.beginPath(); gM.moveTo(x, y); gM.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); gM.stroke();
      gH.strokeStyle = h2(i, 5, 61) > 0.5 ? "#c8c8c8" : "#4a4a4a";
      gH.lineWidth = 2.4 * sc;
      gH.beginPath(); gH.moveTo(x, y); gH.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); gH.stroke();
    }
  } else if (kind === "pebble_riverbed" || kind === "pebble") {
    sobelStrength = 3.4;
    gM.fillStyle = "#56534b";
    gM.fillRect(0, 0, size, size);
    gH.fillStyle = "#3c3c3c";
    gH.fillRect(0, 0, size, size);
    gR.fillStyle = "#c8c8c8";
    gR.fillRect(0, 0, size, size);
    for (let i = 0; i < 240; i++) {
      const x = h2(i, 1, 53) * size;
      const y = h2(i, 2, 53) * size;
      const rx = (8 + h2(i, 3, 53) * 18) * sc;
      const ry = (6 + h2(i, 4, 53) * 13) * sc;
      const rot = h2(i, 6, 53) * Math.PI;
      const tone = Math.round(92 + h2(i, 5, 53) * 95);
      gM.fillStyle = `rgb(${tone},${tone - 4},${tone - 10})`;
      gM.beginPath(); gM.ellipse?.(x, y, rx, ry, rot, 0, Math.PI * 2); gM.fill();
      gM.strokeStyle = "rgba(28,26,22,0.45)"; gM.lineWidth = 1.5 * sc; gM.stroke();
      gH.fillStyle = `rgb(${Math.round(145 + h2(i, 5, 53) * 85)},${Math.round(145 + h2(i, 5, 53) * 85)},${Math.round(145 + h2(i, 5, 53) * 85)})`;
      gH.beginPath(); gH.ellipse?.(x, y, rx * 0.92, ry * 0.92, rot, 0, Math.PI * 2); gH.fill();
    }
  } else if (kind === "feather_plumage") {
    sobelStrength = 2.4;
    gM.fillStyle = "#ffffff";
    gM.fillRect(0, 0, size, size);
    gR.fillStyle = "#c4c4c4";
    gR.fillRect(0, 0, size, size);
    const stepY = Math.round(28 * sc), stepX = Math.round(32 * sc);
    for (let y = 0; y < size + stepY; y += stepY) {
      for (let x = 0; x < size + stepX; x += stepX) {
        const ox = x + ((Math.round(y / stepY) % 2) * stepX * 0.5);
        gM.fillStyle = "rgba(255,255,255,0.22)";
        gM.strokeStyle = "rgba(40,30,20,0.22)";
        gM.lineWidth = 2 * sc;
        gM.beginPath(); gM.arc(ox, y, stepX * 0.52, 0.15, Math.PI - 0.15); gM.fill(); gM.stroke();
        gH.fillStyle = "#b8b8b8";
        gH.strokeStyle = "#4c4c4c";
        gH.beginPath(); gH.arc(ox, y, stepX * 0.50, 0.15, Math.PI - 0.15); gH.fill(); gH.stroke();
      }
    }
  } else if (kind.startsWith("koi_")) {
    sobelStrength = 2.0;
    const isGold = kind.includes("yamabuki");
    const isShowa = kind.includes("showa");
    const isSanke = kind.includes("sanke");
    const isTrout = kind.includes("trout");
    gM.fillStyle = isGold ? "#facc15" : isShowa ? "#1e1b24" : isTrout ? "#64748b" : "#faf8f4";
    gM.fillRect(0, 0, size, size);
    gR.fillStyle = "#3c3c3c"; // glossy wet scale shimmer
    gR.fillRect(0, 0, size, size);
    if (!isGold && !isTrout) {
      gM.fillStyle = "#e6391c";
      for (const [px, py, rx, ry] of [
        [0.50, 0.20, 0.19, 0.14],
        [0.50, 0.50, 0.22, 0.17],
        [0.50, 0.80, 0.16, 0.12]
      ]) {
        gM.beginPath(); gM.ellipse?.(px * size, py * size, rx * size, ry * size, 0.12, 0, Math.PI * 2); gM.fill();
      }
      if (isSanke || isShowa) {
        gM.fillStyle = isShowa ? "#f8fafc" : "#111827";
        gM.beginPath(); gM.ellipse?.(0.36 * size, 0.38 * size, 0.095 * size, 0.075 * size, -0.2, 0, Math.PI * 2); gM.fill();
        gM.beginPath(); gM.ellipse?.(0.64 * size, 0.66 * size, 0.088 * size, 0.068 * size, 0.3, 0, Math.PI * 2); gM.fill();
      }
    } else if (isTrout) {
      gM.fillStyle = "#94a3b8";
      gM.fillRect(0, size * 0.45, size, size * 0.55);
      gM.fillStyle = "#38bdf8";
      for (let i = 0; i < 28; i++) {
        gM.beginPath(); gM.arc(h2(i, 1, 71) * size, h2(i, 2, 71) * size * 0.6, 8 * sc, 0, Math.PI * 2); gM.fill();
      }
    }
    // Overlapping ornamental fish scales into BOTH albedo shimmer and Sobel heightmap!
    const syStep = Math.round(24 * sc), sxStep = Math.round(28 * sc);
    gM.strokeStyle = "rgba(255,255,255,0.22)";
    gM.lineWidth = 1.6 * sc;
    gH.strokeStyle = "#484848";
    gH.lineWidth = 2.0 * sc;
    for (let y = syStep; y < size; y += syStep) {
      for (let x = sxStep * 0.5; x < size; x += sxStep) {
        const ox = x + ((Math.round(y / syStep) % 2) * sxStep * 0.5);
        gM.beginPath(); gM.arc(ox, y, sxStep * 0.45, 0, Math.PI); gM.stroke();
        gH.beginPath(); gH.arc(ox, y, sxStep * 0.45, 0, Math.PI); gH.stroke();
      }
    }
  } else if (kind === "metal_forged_iron" || kind === "metal_brushed_steel" || kind === "metal_aged_brass") {
    sobelStrength = 2.0;
    gM.fillStyle = kind === "metal_aged_brass" ? "#d4a23c" : kind === "metal_forged_iron" ? "#4b5563" : "#cbd5e1";
    gM.fillRect(0, 0, size, size);
    gR.fillStyle = kind === "metal_forged_iron" ? "#6c6c6c" : "#4c4c4c";
    gR.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += Math.max(2, Math.round(3 * sc))) {
      const v = h2(y, 11, 3);
      gM.fillStyle = v > 0.5 ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.10)";
      gM.fillRect(0, y, size, Math.max(2, Math.round(3 * sc)));
      const hv = Math.round(112 + v * 36);
      gH.fillStyle = `rgb(${hv},${hv},${hv})`;
      gH.fillRect(0, y, size, Math.max(2, Math.round(3 * sc)));
    }
  } else if (kind === "tile_architectural" || kind === "tile") {
    sobelStrength = 2.4;
    gM.fillStyle = tint !== "#ffffff" ? tint : "#475569";
    gM.fillRect(0, 0, size, size);
    gH.fillStyle = "#b0b0b0";
    gH.fillRect(0, 0, size, size);
    gR.fillStyle = "#626262";
    gR.fillRect(0, 0, size, size);
    const step = Math.round(128 * sc);
    gM.strokeStyle = "rgba(15,23,42,0.42)";
    gM.lineWidth = 4 * sc;
    gH.strokeStyle = "#282828";
    gH.lineWidth = 5 * sc;
    for (let i = 0; i <= size; i += step) {
      gM.beginPath(); gM.moveTo(i, 0); gM.lineTo(i, size); gM.stroke();
      gM.beginPath(); gM.moveTo(0, i); gM.lineTo(size, i); gM.stroke();
      gH.beginPath(); gH.moveTo(i, 0); gH.lineTo(i, size); gH.stroke();
      gH.beginPath(); gH.moveTo(0, i); gH.lineTo(size, i); gH.stroke();
    }
  }

  const normalCanvas = enableNormals ? buildSobelNormalCanvas(cHeight, sobelStrength) : null;
  PBR_BASE_CANVAS_CACHE.set(baseKey, { cMap, normalCanvas, cRough, cHeight });
  const uniqueMapCount = 2 + (normalCanvas ? 1 : 1);
  TOTAL_TEXTURES_CREATED += uniqueMapCount;
  TOTAL_TEXTURE_BYTES_EST += size * size * 4 * uniqueMapCount;

  const out = {
    map: wrap(cMap, true),
    normalMap: wrap(normalCanvas, false),
    roughnessMap: wrap(cRough, false),
    bumpMap: enableNormals ? null : wrap(cHeight, false),
    size
  };
  PBR_SET_CACHE.set(key, out);
  return out;
}

/**
 * Creates a physically calibrated stylized PBR material (MeshPhysicalMaterial when available).
 * Guarantees distinct material responses across Skin, Fabric, Wood, Metal, Soil, Water, and Vegetation.
 */
export function createCalibratedPbrMaterial(THREE, materialPreset = "wood_cedar_plank", overrides = {}) {
  const spec = MATERIAL_CLASS_SPECS[materialPreset] || MATERIAL_CLASS_SPECS.wood_cedar_plank;
  const artDir = resolveArtDirectionProfile(overrides.artDirectionId || "premium_stylized_3d");
  const qp = resolveQualityExecutionProfile(overrides.qualityProfile || "production");
  const usePhysical = qp.enablePhysicalPBR && typeof THREE.MeshPhysicalMaterial === "function";
  const MatCtor = usePhysical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;

  const texKind = overrides.texKind !== undefined ? overrides.texKind : materialPreset;
  const pair = texKind
    ? getPremiumPbrTextureSet(THREE, texKind, {
        tint: overrides.texTint || "#ffffff",
        repeatX: overrides.repeatX ?? 2,
        repeatY: overrides.repeatY ?? 2,
        qualityProfile: qp.id
      })
    : { map: null, normalMap: null, roughnessMap: null, bumpMap: null };

  const normalStr = (overrides.normalScale ?? spec.normalScale ?? 0.65) * (artDir.surfaceDetail?.normalStrength ?? 0.8);
  const matParams = {
    name: overrides.name || materialPreset,
    color: overrides.color ?? 0xffffff,
    map: overrides.map !== undefined ? overrides.map : pair.map,
    normalMap: overrides.normalMap !== undefined ? overrides.normalMap : pair.normalMap,
    normalScale: pair.normalMap && typeof THREE.Vector2 === "function" ? new THREE.Vector2(normalStr, normalStr) : undefined,
    bumpMap: !pair.normalMap ? pair.bumpMap : null,
    bumpScale: !pair.normalMap && pair.bumpMap ? 0.025 : 0,
    roughnessMap: overrides.roughnessMap !== undefined ? overrides.roughnessMap : pair.roughnessMap,
    roughness: overrides.roughness ?? spec.roughness ?? 0.72,
    metalness: overrides.metalness ?? spec.metalness ?? 0.02,
    envMapIntensity: overrides.envMapIntensity ?? spec.envMapIntensity ?? 0.72,
    transparent: overrides.transparent ?? Boolean(spec.transparent),
    opacity: overrides.opacity ?? spec.opacity ?? 1.0,
    side: overrides.side ?? THREE.FrontSide
  };
  if (overrides.emissive !== undefined) {
    matParams.emissive = overrides.emissive;
    matParams.emissiveIntensity = overrides.emissiveIntensity ?? 0.5;
  }
  if (usePhysical) {
    if (spec.sheen || overrides.sheen) {
      matParams.sheen = overrides.sheen ?? spec.sheen ?? 0;
      matParams.sheenColor = new THREE.Color(overrides.sheenColor ?? spec.sheenColor ?? 0xffffff);
      matParams.sheenRoughness = overrides.sheenRoughness ?? spec.sheenRoughness ?? 0.78;
    }
    if (spec.clearcoat || overrides.clearcoat) {
      matParams.clearcoat = overrides.clearcoat ?? spec.clearcoat ?? 0;
      matParams.clearcoatRoughness = overrides.clearcoatRoughness ?? spec.clearcoatRoughness ?? 0.35;
    }
  }

  const mat = new MatCtor(matParams);
  mat.userData = { ...(mat.userData || {}), materialPreset, materialClass: spec.class, artDirectionId: artDir.id };
  return mat;
}

/**
 * Generates a subtle warm stylized facial skin gradient texture (warm cheek blush, nose tip warmth,
 * gentle under-chin/eye-socket ambient shading) mapped cleanly onto the sculpted UV head!
 */
export function createStylizedFaceSkinTexture(THREE, baseSkinHex = "#eeb88c") {
  if (typeof document === "undefined" || !THREE?.CanvasTexture) return null;
  const key = `face_skin_grad|${baseSkinHex}`;
  if (PBR_SET_CACHE.has(key)) return PBR_SET_CACHE.get(key);
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size; c.height = size;
  const g = c.getContext("2d");

  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, size, size);

  // Subtle vertical ambient shading (warm crown -> soft brow -> gentle under-chin shadow)
  const vGrad = g.createLinearGradient(0, 0, 0, size);
  vGrad.addColorStop(0.0, "rgba(255,248,240,1.0)");
  vGrad.addColorStop(0.42, "rgba(255,252,248,1.0)");
  vGrad.addColorStop(0.76, "rgba(248,236,226,1.0)");
  vGrad.addColorStop(1.0, "rgba(222,196,178,1.0)");
  g.fillStyle = vGrad;
  g.fillRect(0, 0, size, size);

  // Front face maps near u = 0.25 (Three.js sphere/loft UV where +Z is at theta=PI/2 -> u=0.25)
  const fx = size * 0.25;
  // Soft warm rosy cheekbones & nose-bridge warmth
  for (const cx of [fx - 42, fx + 42]) {
    const cg = g.createRadialGradient(cx, size * 0.56, 4, cx, size * 0.56, 42);
    cg.addColorStop(0, "rgba(244, 145, 130, 0.26)");
    cg.addColorStop(1, "rgba(244, 145, 130, 0.0)");
    g.fillStyle = cg;
    g.fillRect(cx - 46, size * 0.44, 92, 92);
  }
  const ng = g.createRadialGradient(fx, size * 0.54, 2, fx, size * 0.54, 24);
  ng.addColorStop(0, "rgba(242, 162, 138, 0.20)");
  ng.addColorStop(1, "rgba(242, 162, 138, 0.0)");
  g.fillStyle = ng;
  g.fillRect(fx - 26, size * 0.46, 52, 52);

  // Subtle soft orbital shadow around upper eye sockets for film-style eye depth
  for (const ex of [fx - 30, fx + 30]) {
    const eg = g.createRadialGradient(ex, size * 0.47, 4, ex, size * 0.47, 26);
    eg.addColorStop(0, "rgba(182, 138, 114, 0.16)");
    eg.addColorStop(1, "rgba(182, 138, 114, 0.0)");
    g.fillStyle = eg;
    g.fillRect(ex - 28, size * 0.40, 56, 56);
  }

  const tex = new THREE.CanvasTexture(c);
  if ("colorSpace" in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  TOTAL_TEXTURES_CREATED++;
  TOTAL_TEXTURE_BYTES_EST += size * size * 4;
  PBR_SET_CACHE.set(key, tex);
  return tex;
}

export function getMaterialSystemStats() {
  return {
    cachedTextureSets: PBR_SET_CACHE.size,
    totalTexturesCreated: TOTAL_TEXTURES_CREATED,
    estimatedTextureMemoryMB: Number((TOTAL_TEXTURE_BYTES_EST / (1024 * 1024)).toFixed(2))
  };
}
