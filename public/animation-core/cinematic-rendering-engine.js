// MaouEdu Animation Evolution — Phase 3 + Premium Art Direction Cinematic Rendering Engine
// Provides scene-specific HDR PMREM environment maps, stylized atmospheric sky domes,
// Sobel normal-mapped MeshPhysicalMaterial character PBR, tuned soft shadows,
// preview/standard/production execution presets, and native zero-dependency WebGL2 post-processing
// (selective bloom, shot-aware subtle DoF, filmic ACES color grading, vignette).

import { getPremiumPbrTextureSet } from "./premium-pbr-material-system.js";

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export const RENDER_QUALITY_PRESETS = Object.freeze({
  production: Object.freeze({
    id: "production",
    label: "Production Film Export (30 FPS)",
    enablePostPass: true,
    enablePhysicalPBR: true,
    bloomStrength: 0.18,
    bloomThreshold: 0.86,
    dofStrength: 0.36,
    contrastBoost: 1.06,
    saturationBoost: 1.05,
    vignetteStrength: 0.14,
    shadowMapSize: 2048,
    shadowRadius: 3.2,
    envIntensity: 0.94
  }),
  standard: Object.freeze({
    id: "standard",
    label: "Standard Studio",
    enablePostPass: true,
    enablePhysicalPBR: true,
    bloomStrength: 0.14,
    bloomThreshold: 0.88,
    dofStrength: 0.24,
    contrastBoost: 1.04,
    saturationBoost: 1.03,
    vignetteStrength: 0.12,
    shadowMapSize: 1024,
    shadowRadius: 2.6,
    envIntensity: 0.88
  }),
  preview: Object.freeze({
    id: "preview",
    label: "Preview (Fast Interactive)",
    enablePostPass: false,
    enablePhysicalPBR: true,
    bloomStrength: 0.0,
    bloomThreshold: 1.0,
    dofStrength: 0.0,
    contrastBoost: 1.0,
    saturationBoost: 1.0,
    vignetteStrength: 0.0,
    shadowMapSize: 1024,
    shadowRadius: 2.0,
    envIntensity: 0.82
  }),
  cinematic: Object.freeze({
    id: "cinematic",
    label: "Cinematic Studio (Default)",
    enablePostPass: true,
    enablePhysicalPBR: true,
    bloomStrength: 0.20,
    bloomThreshold: 0.85,
    dofStrength: 0.38,
    contrastBoost: 1.06,
    saturationBoost: 1.05,
    vignetteStrength: 0.15,
    shadowMapSize: 2048,
    shadowRadius: 3.0,
    envIntensity: 0.92
  }),
  balanced: Object.freeze({
    id: "balanced",
    label: "Balanced Studio",
    enablePostPass: true,
    enablePhysicalPBR: true,
    bloomStrength: 0.14,
    bloomThreshold: 0.88,
    dofStrength: 0.22,
    contrastBoost: 1.04,
    saturationBoost: 1.03,
    vignetteStrength: 0.12,
    shadowMapSize: 1024,
    shadowRadius: 2.2,
    envIntensity: 0.85
  }),
  legacy_compat: Object.freeze({
    id: "legacy_compat",
    label: "Legacy Direct WebGL2",
    enablePostPass: false,
    enablePhysicalPBR: false,
    bloomStrength: 0,
    bloomThreshold: 1.0,
    dofStrength: 0,
    contrastBoost: 1.0,
    saturationBoost: 1.0,
    vignetteStrength: 0,
    shadowMapSize: 2048,
    shadowRadius: 2.0,
    envIntensity: 0.85
  })
});

/**
 * Isolated experimental WebGPU capability probe.
 * NEVER replaces WebGL2 automatically — strictly reports compatibility telemetry for engineering benchmarks.
 */
export function probeExperimentalWebGPU() {
  const hasNav = typeof navigator !== "undefined" && Boolean(navigator);
  const hasGpu = hasNav && Boolean(navigator.gpu && typeof navigator.gpu.requestAdapter === "function");
  return {
    productionBackend: "webgl2",
    webgpuExperimentalAvailable: hasGpu,
    webgpuActive: false,
    note: hasGpu
      ? "WebGPU API detected (isolated experimental probe only; WebGL2 remains production renderer for deterministic MP4)"
      : "WebGL2 production renderer active (WebGPU unavailable in current environment)"
  };
}

/**
 * Scene-Specific Procedural HDR PMREM Environment Map Builder.
 * Builds calibrated sky-dome / studio reflection boxes tailored per environment mood so water,
 * wet koi scales, forged iron, skin sheen, and timber pick up authentic scene-matched reflections!
 * Zero external HDR downloads — 100% deterministic offline and online!
 */
export function createCinematicStudioEnvMap(THREE, renderer, envMood = "studio_day") {
  if (!THREE || !renderer || typeof THREE.PMREMGenerator !== "function") return null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader?.();
    const envScene = new THREE.Scene();

    const addPanel = (w, h, colorHex, pos, rot) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide })
      );
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.set(rot[0], rot[1], rot[2]);
      envScene.add(m);
    };

    if (envMood === "morning_farm" || envMood === "chicken_morning") {
      // Warm Tropical Morning Sky + Golden Sun Disc + Cool Cerulean Fill + Warm Earth/Foliage Bounce
      envScene.background = new THREE.Color(0x7cc0f0);
      addPanel(16, 16, 0x9bd6fb, [0, 8.2, 0], [Math.PI / 2, 0, 0]);
      addPanel(7.5, 7.5, 0xfff5d4, [7.8, 6.2, 5.2], [0.32, -Math.PI * 0.34, 0]);
      addPanel(11, 6.5, 0xfef0d0, [0, 2.2, -9.2], [0, 0, 0]); // warm sunlit horizon band
      addPanel(9.5, 6.0, 0xa8dcfb, [-8.4, 4.2, 3.0], [0, Math.PI * 0.44, 0]);
      addPanel(18, 18, envMood === "chicken_morning" ? 0x8b6b42 : 0x5c6b3a, [0, -6.4, 0], [-Math.PI / 2, 0, 0]);
    } else if (envMood === "day_garden") {
      // Japanese Garden Courtyard Daylight: crisp sky + warm sun + shimmering aquatic cyan-emerald bounce
      envScene.background = new THREE.Color(0x6fb5e8);
      addPanel(15, 15, 0xbfe4fc, [0, 8.0, 0], [Math.PI / 2, 0, 0]);
      addPanel(7.0, 6.5, 0xfff9e6, [7.2, 5.8, 5.4], [0.25, -Math.PI * 0.35, 0]);
      addPanel(9.5, 5.5, 0xcceeff, [-8.0, 3.8, 2.8], [0, Math.PI * 0.42, 0]);
      addPanel(8.0, 4.0, 0xfde68a, [-3.0, 3.5, -7.8], [0.18, 0.32, 0]);
      addPanel(18, 18, 0x4f7568, [0, -6.2, 0], [-Math.PI / 2, 0, 0]);
    } else if (envMood === "forest_canopy") {
      // Sunlit Dappled Woodland: rich emerald canopy bounce + golden sun shafts + warm mossy floor
      envScene.background = new THREE.Color(0x4d8a6e);
      addPanel(14, 14, 0x98d8b4, [0, 8.2, 0], [Math.PI / 2, 0, 0]);
      addPanel(6.8, 6.2, 0xfff0c2, [7.4, 5.6, 4.8], [0.28, -Math.PI * 0.36, 0]);
      addPanel(9.0, 5.8, 0x7bc298, [-8.0, 3.6, 3.2], [0, Math.PI * 0.44, 0]);
      addPanel(8.5, 4.5, 0xf5c86b, [-3.2, 4.2, -7.5], [0.22, 0.36, 0]);
      addPanel(18, 18, 0x4a5b32, [0, -6.2, 0], [-Math.PI / 2, 0, 0]);
    } else if (envMood === "geothermal_glow" || envMood === "aquarium_glow") {
      // Atmospheric Bioluminescent / Aquatic Twilight: deep indigo sky + cyan & emerald glow + warm geothermal floor
      const isAqua = envMood === "aquarium_glow";
      envScene.background = new THREE.Color(isAqua ? 0x132b48 : 0x162038);
      addPanel(12, 10, isAqua ? 0x67e8f9 : 0x5eead4, [0, 7.8, 0.8], [Math.PI / 2, 0, 0]);
      addPanel(8.0, 6.0, isAqua ? 0xbae6fd : 0x99f6e4, [7.2, 4.5, 4.6], [0, -Math.PI * 0.36, 0]);
      addPanel(8.5, 5.5, isAqua ? 0x38bdf8 : 0x22d3ee, [-7.6, 3.4, 3.0], [0, Math.PI * 0.42, 0]);
      addPanel(7.0, 3.8, isAqua ? 0xf59e0b : 0xfb923c, [-2.8, 3.2, -7.4], [0.2, 0.35, 0]);
      addPanel(16, 16, isAqua ? 0x1e3a5f : 0x432a24, [0, -6.2, 0], [-Math.PI / 2, 0, 0]);
    } else {
      // Classic MaouEdu High-Contrast Cinematic Studio Softbox
      envScene.background = new THREE.Color(0x162033);
      addPanel(11, 9, 0xfff8eb, [0, 7.5, 1.0], [Math.PI / 2, 0, 0]);
      addPanel(8, 6.5, 0xfef3c7, [7.2, 4.2, 4.8], [0, -Math.PI * 0.36, 0]);
      addPanel(9, 6.0, 0x7dd3fc, [-7.8, 3.4, 3.2], [0, Math.PI * 0.42, 0]);
      addPanel(7.5, 3.6, 0xf59e0b, [-3.6, 4.0, -7.2], [0.22, 0.38, 0]);
      addPanel(5.5, 2.2, 0x9f1239, [4.6, 1.6, -7.0], [0, -0.45, 0]);
      addPanel(16, 16, 0x6b533b, [0, -6.2, 0], [-Math.PI / 2, 0, 0]);
    }

    const rt = pmrem.fromScene(envScene, 0.035);
    pmrem.dispose();
    envScene.traverse((c) => {
      if (c.isMesh) {
        c.geometry?.dispose?.();
        c.material?.dispose?.();
      }
    });
    return rt.texture;
  } catch {
    return null;
  }
}

/**
 * Builds a Stylized Animated-Film Atmospheric Sky Dome (BackSide sphere) painted directly from
 * a SCENE_LIGHTING_PLANS entry: smooth zenith -> mid-sky -> warm sunlit horizon -> ground bounce,
 * soft sun glow disc, and subtle painterly stylized clouds for outdoor daylight environments!
 */
export function buildAtmosphericSkyDome(THREE, lightingPlan = {}) {
  if (typeof document === "undefined" || !THREE?.CanvasTexture || !THREE?.SphereGeometry) return null;
  try {
    const w = 512;
    const h = 256;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");

    const hexCss = (hex, fb) => {
      if (typeof hex === "string") return hex;
      if (typeof hex === "number") return "#" + hex.toString(16).padStart(6, "0");
      return fb;
    };

    const zenith = hexCss(lightingPlan.skyZenith, "#5ca7e8");
    const mid = hexCss(lightingPlan.skyMid, "#99d1f6");
    const horizon = hexCss(lightingPlan.skyHorizon, "#fef0d4");
    const ground = hexCss(lightingPlan.groundBounce, "#6f5a3e");

    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, zenith);
    grad.addColorStop(0.32, mid);
    grad.addColorStop(0.50, horizon);
    grad.addColorStop(0.58, ground);
    grad.addColorStop(1.0, ground);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);

    const isDarkMood =
      lightingPlan.envMood === "geothermal_glow" ||
      lightingPlan.envMood === "aquarium_glow" ||
      lightingPlan.envMood === "studio_lab";

    if (!isDarkMood) {
      // Soft golden atmospheric sun halo near horizon/upper-right
      const sunGrad = g.createRadialGradient(w * 0.68, h * 0.34, 4, w * 0.68, h * 0.34, 72);
      sunGrad.addColorStop(0.0, "rgba(255, 251, 232, 0.92)");
      sunGrad.addColorStop(0.28, "rgba(255, 240, 198, 0.42)");
      sunGrad.addColorStop(1.0, "rgba(255, 240, 198, 0.0)");
      g.fillStyle = sunGrad;
      g.fillRect(0, 0, w, h * 0.56);

      // Soft painterly animated-film stylized cloud wisps along mid-sky band
      for (let i = 0; i < 16; i++) {
        const cx = ((i * 89 + 42) % (w - 40)) + 20;
        const cy = h * (0.24 + ((i * 19) % 18) * 0.011);
        const rx = 28 + (i % 4) * 14;
        const ry = 7 + (i % 3) * 4;
        const cg = g.createRadialGradient(cx, cy, 2, cx, cy, rx);
        cg.addColorStop(0.0, "rgba(255, 253, 248, 0.48)");
        cg.addColorStop(0.6, "rgba(255, 250, 242, 0.20)");
        cg.addColorStop(1.0, "rgba(255, 250, 242, 0.0)");
        g.save();
        g.translate(cx, cy);
        g.scale(1.0, ry / rx);
        g.fillStyle = cg;
        g.beginPath();
        g.arc(0, 0, rx, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    } else if (lightingPlan.envMood === "geothermal_glow") {
      // Subtle bioluminescent aurora-teal twilight mist + soft star points
      const glow = g.createRadialGradient(w * 0.5, h * 0.42, 12, w * 0.5, h * 0.42, 130);
      glow.addColorStop(0.0, "rgba(45, 212, 191, 0.24)");
      glow.addColorStop(0.55, "rgba(56, 189, 248, 0.12)");
      glow.addColorStop(1.0, "rgba(15, 23, 42, 0.0)");
      g.fillStyle = glow;
      g.fillRect(0, 0, w, h * 0.6);
      g.fillStyle = "rgba(226, 242, 255, 0.62)";
      for (let s = 0; s < 42; s++) {
        const sx = (s * 127 + 31) % w;
        const sy = (s * 43 + 11) % Math.floor(h * 0.42);
        g.fillRect(sx, sy, 1.5, 1.5);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    if ("colorSpace" in tex && THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(34, 24, 16),
      new THREE.MeshBasicMaterial({
        map: tex,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false
      })
    );
    dome.name = "__maouAtmosphericSkyDome";
    dome.renderOrder = -10;
    dome.userData.isSkyDome = true;
    return dome;
  } catch {
    return null;
  }
}

/**
 * Generates deterministic Sobel normal-mapped procedural micro-textures for character PBR materials:
 * - Woven cotton fabric normal & roughness (hoodie/shirt)
 * - Twill denim normal & roughness (trousers)
 * - Stylized hair strand normal & roughness
 * - Layered stylized radial iris depth texture
 */
export function createCharacterPbrTextures(THREE, qualityProfile = "production") {
  if (typeof document === "undefined" || !THREE?.CanvasTexture) return null;
  try {
    const cottonSet = getPremiumPbrTextureSet(THREE, "fabric_woven_cotton", {
      qualityProfile,
      repeatX: 6,
      repeatY: 6
    });
    const twillSet = getPremiumPbrTextureSet(THREE, "fabric_twill_denim", {
      qualityProfile,
      repeatX: 6,
      repeatY: 6
    });
    const hairSet = getPremiumPbrTextureSet(THREE, "hair_stylized", {
      qualityProfile,
      repeatX: 3,
      repeatY: 3
    });

    // Stylized Layered Iris Radial Depth Map (256x256 with limbal ring + warm radial fibers!)
    const iSize = 256;
    const cIris = document.createElement("canvas");
    cIris.width = cIris.height = iSize;
    const gI = cIris.getContext("2d");
    const cx = iSize * 0.5;
    const grad = gI.createRadialGradient(cx, cx, 14, cx, cx, cx);
    grad.addColorStop(0.0, "#05070c");
    grad.addColorStop(0.32, "#0d1320");
    grad.addColorStop(0.56, "#1f2e47");
    grad.addColorStop(0.80, "#385073");
    grad.addColorStop(0.92, "#151e2e");
    grad.addColorStop(1.0, "#090d16");
    gI.fillStyle = grad;
    gI.fillRect(0, 0, iSize, iSize);

    // Subtle radial iris fibers for animated-film eye liveliness
    gI.strokeStyle = "rgba(148, 197, 255, 0.16)";
    gI.lineWidth = 2;
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      gI.beginPath();
      gI.moveTo(cx + Math.cos(a) * 44, cx + Math.sin(a) * 44);
      gI.lineTo(cx + Math.cos(a) * 108, cx + Math.sin(a) * 108);
      gI.stroke();
    }

    const irisMap = new THREE.CanvasTexture(cIris);
    if ("colorSpace" in irisMap && THREE.SRGBColorSpace) {
      irisMap.colorSpace = THREE.SRGBColorSpace;
    }
    irisMap.needsUpdate = true;

    return {
      fabricNormalMap: cottonSet?.normalMap || null,
      fabricBumpMap: cottonSet?.normalMap || null,
      fabricRoughMap: cottonSet?.roughnessMap || null,
      twillNormalMap: twillSet?.normalMap || null,
      twillRoughMap: twillSet?.roughnessMap || null,
      hairNormalMap: hairSet?.normalMap || null,
      hairRoughMap: hairSet?.roughnessMap || null,
      irisMap
    };
  } catch {
    return null;
  }
}

/**
 * Upgrades a 25-bone SkinnedHumanoidRig's materials to studio MeshPhysicalMaterial PBR:
 * - Warm velvety skin sheen on BOTH `skinMat` (neck/ears/hands) AND `headSkinMat` (preserving facial texture!)
 * - Seamless matched eyelids (eliminates harsh lower-lid shadow!)
 * - Glossy wet clearcoat sclera & deep specular layered iris
 * - Satin Sobel-strand rim-catching hair
 * - Tactile Sobel normal-mapped woven cotton hoodie & twill pants vs sculpted sneakers
 * Preserves ALL `rig.materials.*` references so Character Consistency Lock continues working!
 */
export function upgradeRigToCinematicPBR(THREE, rig, textures = null) {
  if (!THREE || !rig?.root || !rig?.materials) return false;
  const usePhysical = typeof THREE.MeshPhysicalMaterial === "function";
  const MatCtor = usePhysical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  if (typeof MatCtor !== "function") return false;

  const swapMaterial = (oldMat, newMat) => {
    if (!oldMat || !newMat) return oldMat;
    rig.root.traverse?.((obj) => {
      if (!obj?.isMesh && !obj?.isSkinnedMesh) return;
      if (Array.isArray(obj.material)) {
        for (let i = 0; i < obj.material.length; i++) {
          if (obj.material[i] === oldMat) obj.material[i] = newMat;
        }
      } else if (obj.material === oldMat) {
        obj.material = newMat;
      }
    });
    return newMat;
  };

  const m = rig.materials;
  const skinColor = m.skinMat?.color?.clone ? m.skinMat.color.clone() : 0xeeb88c;
  const hoodieColor = m.hoodieMat?.color?.clone ? m.hoodieMat.color.clone() : 0x14b8a6;
  const hoodieDarkColor = m.hoodieDarkMat?.color?.clone ? m.hoodieDarkMat.color.clone() : 0x0f766e;
  const pantsColor = m.pantsMat?.color?.clone ? m.pantsMat.color.clone() : 0x1e293b;
  const shoeColor = m.shoeMat?.color?.clone ? m.shoeMat.color.clone() : 0xf8fafc;
  const hairColor = m.hairMat?.color?.clone ? m.hairMat.color.clone() : 0x18181b;

  const sharedSkinProps = {
    color: skinColor,
    roughness: 0.72,
    metalness: 0.0,
    envMapIntensity: 0.28,
    ...(usePhysical
      ? { sheen: 0.08, sheenColor: new THREE.Color(0xd98a64), sheenRoughness: 0.86, clearcoat: 0.0 }
      : {})
  };
  const oldSkin = m.skinMat;
  const oldHeadSkin = m.headSkinMat;
  const newSkin = new MatCtor(sharedSkinProps);
  m.skinMat = swapMaterial(oldSkin, newSkin);

  if (oldHeadSkin && oldHeadSkin !== oldSkin) {
    const newHeadSkin = new MatCtor({
      ...sharedSkinProps,
      map: oldHeadSkin.map || null,
      roughness: 0.58
    });
    m.headSkinMat = swapMaterial(oldHeadSkin, newHeadSkin);
  } else {
    m.headSkinMat = m.skinMat;
  }

  // Seamless skin-matched eyelids with calibrated warm skin fill so lower-lid smile cushions blend smoothly!
  if (m.eyelidMat) {
    const newEyelid = new MatCtor({
      color: skinColor,
      emissive: skinColor,
      emissiveIntensity: 0.22,
      roughness: 0.58,
      metalness: 0.0,
      envMapIntensity: 0.48,
      ...(usePhysical
        ? { sheen: 0.26, sheenColor: new THREE.Color(0xffd6be), sheenRoughness: 0.78 }
        : {})
    });
    m.eyelidMat = swapMaterial(m.eyelidMat, newEyelid);
  }

  const normalScaleCloth = THREE.Vector2 ? new THREE.Vector2(0.55, 0.55) : undefined;
  const normalScaleTwill = THREE.Vector2 ? new THREE.Vector2(0.65, 0.65) : undefined;
  const normalScaleHair = THREE.Vector2 ? new THREE.Vector2(0.45, 0.45) : undefined;

  const newHoodie = new MatCtor({
    color: hoodieColor,
    roughness: 0.80,
    metalness: 0.01,
    normalMap: textures?.fabricNormalMap || null,
    ...(normalScaleCloth ? { normalScale: normalScaleCloth } : {}),
    roughnessMap: textures?.fabricRoughMap || null,
    envMapIntensity: 0.56,
    ...(usePhysical
      ? { sheen: 0.52, sheenColor: new THREE.Color(0xd8faf4), sheenRoughness: 0.86 }
      : {})
  });
  m.hoodieMat = swapMaterial(m.hoodieMat, newHoodie);

  const newHoodieDark = new MatCtor({
    color: hoodieDarkColor,
    roughness: 0.84,
    metalness: 0.01,
    normalMap: textures?.fabricNormalMap || null,
    ...(normalScaleCloth ? { normalScale: normalScaleCloth } : {}),
    roughnessMap: textures?.fabricRoughMap || null,
    envMapIntensity: 0.52,
    ...(usePhysical
      ? { sheen: 0.42, sheenColor: new THREE.Color(0x99f6e4), sheenRoughness: 0.88 }
      : {})
  });
  m.hoodieDarkMat = swapMaterial(m.hoodieDarkMat, newHoodieDark);

  const newPants = new MatCtor({
    color: pantsColor,
    roughness: 0.86,
    metalness: 0.01,
    normalMap: textures?.twillNormalMap || textures?.fabricNormalMap || null,
    ...(normalScaleTwill ? { normalScale: normalScaleTwill } : {}),
    roughnessMap: textures?.twillRoughMap || textures?.fabricRoughMap || null,
    envMapIntensity: 0.48,
    ...(usePhysical
      ? { sheen: 0.36, sheenColor: new THREE.Color(0x64748b), sheenRoughness: 0.90 }
      : {})
  });
  m.pantsMat = swapMaterial(m.pantsMat, newPants);

  const newShoe = new MatCtor({
    color: shoeColor,
    roughness: 0.42,
    metalness: 0.03,
    envMapIntensity: 0.82,
    ...(usePhysical ? { clearcoat: 0.16, clearcoatRoughness: 0.36 } : {})
  });
  m.shoeMat = swapMaterial(m.shoeMat, newShoe);

  const newHair = new MatCtor({
    color: hairColor,
    roughness: 0.46,
    metalness: 0.06,
    normalMap: textures?.hairNormalMap || null,
    ...(normalScaleHair ? { normalScale: normalScaleHair } : {}),
    roughnessMap: textures?.hairRoughMap || null,
    envMapIntensity: 0.82,
    ...(usePhysical
      ? { sheen: 0.46, sheenColor: new THREE.Color(0x94a3b8), sheenRoughness: 0.56, clearcoat: 0.12, clearcoatRoughness: 0.42 }
      : {})
  });
  m.hairMat = swapMaterial(m.hairMat, newHair);

  // Upgrade eyes to glossy wet cornea + sculpted physical layered iris!
  const glossySclera = new MatCtor({
    color: 0xffffff,
    roughness: 0.08,
    metalness: 0.0,
    envMapIntensity: 1.30,
    ...(usePhysical ? { clearcoat: 1.0, clearcoatRoughness: 0.04 } : {})
  });
  const glossyIris = new MatCtor({
    color: 0xffffff,
    map: textures?.irisMap || null,
    roughness: 0.10,
    metalness: 0.04,
    envMapIntensity: 1.35,
    ...(usePhysical ? { clearcoat: 1.0, clearcoatRoughness: 0.03 } : {})
  });

  for (const irisMesh of [rig.leftIris, rig.rightIris]) {
    if (!irisMesh) continue;
    irisMesh.material = glossyIris;
    const eyeGrp = irisMesh.parent;
    if (eyeGrp?.children) {
      for (const ch of eyeGrp.children) {
        if (
          ch !== irisMesh &&
          ch !== rig.leftEyelid &&
          ch !== rig.rightEyelid &&
          ch !== rig.leftLowerLid &&
          ch !== rig.rightLowerLid &&
          ch.isMesh &&
          !(ch.geometry?.type === "SphereGeometry" && ch.geometry?.parameters?.radius < 0.015) &&
          !(ch.geometry?.type === "TorusGeometry")
        ) {
          ch.material = glossySclera;
        }
      }
    }
  }

  rig.isCinematicPBR = true;
  return true;
}

/**
 * Native Zero-Dependency WebGL2 Cinematic Post-Processing Pipeline:
 * - Selective high-luminance studio bloom (gold accents, glossy highlights)
 * - Subtle shot-aware peripheral depth-of-field bokeh falloff
 * - Filmic S-curve color grading (obsidian depth + warm highlight / cool shadow harmony)
 * - Soft optical lens vignette
 * Falls back cleanly to direct `renderer.render(scene, camera)` when RenderTarget/ShaderMaterial is unavailable.
 */
export class CinematicPostPipeline {
  constructor(THREE, renderer, width = 540, height = 960, qualityPreset = "cinematic") {
    this.THREE = THREE;
    this.renderer = renderer;
    this.width = Math.max(1, Math.round(width));
    this.height = Math.max(1, Math.round(height));
    this.preset = RENDER_QUALITY_PRESETS[qualityPreset] || RENDER_QUALITY_PRESETS.cinematic;
    this.enabled = false;
    this.rt = null;
    this.postScene = null;
    this.postCamera = null;
    this.postMat = null;

    this._init();
  }

  _init() {
    const THREE = this.THREE;
    if (
      !THREE ||
      !this.renderer ||
      typeof THREE.WebGLRenderTarget !== "function" ||
      typeof THREE.ShaderMaterial !== "function" ||
      typeof THREE.OrthographicCamera !== "function" ||
      typeof this.renderer.setRenderTarget !== "function"
    ) {
      this.enabled = false;
      return;
    }
    try {
      const isWebGL2 = Boolean(this.renderer.capabilities?.isWebGL2);
      let isSoftwareRenderer = false;
      try {
        const gl = this.renderer.getContext?.();
        const dbg = gl?.getExtension?.("WEBGL_debug_renderer_info");
        const rStr = String(
          (dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl?.getParameter?.(gl.RENDERER)) || ""
        );
        isSoftwareRenderer = /swiftshader|llvmpipe|software|angle.*swiftshader/i.test(rStr);
      } catch {}
      const rtOpts = {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: isWebGL2 && THREE.HalfFloatType ? THREE.HalfFloatType : THREE.UnsignedByteType,
        depthBuffer: true,
        stencilBuffer: false,
        samples: isWebGL2 && !isSoftwareRenderer ? 4 : 0
      };
      this.rt = new THREE.WebGLRenderTarget(this.width, this.height, rtOpts);
      this.postScene = new THREE.Scene();
      this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

      this.postMat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          tDiffuse: { value: this.rt.texture },
          uResolution: { value: new THREE.Vector2(this.width, this.height) },
          uExposure: { value: 1.16 },
          uBloomStrength: { value: this.preset.bloomStrength },
          uBloomThreshold: { value: this.preset.bloomThreshold },
          uDofAmount: { value: 0.16 },
          uContrast: { value: this.preset.contrastBoost },
          uSaturation: { value: this.preset.saturationBoost },
          uVignette: { value: this.preset.vignetteStrength },
          uWarmTint: { value: new THREE.Vector3(1.015, 1.004, 0.985) },
          uShadowTint: { value: new THREE.Vector3(0.98, 0.992, 1.025) }
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = vec4(position.xy, 0.0, 1.0);
          }
        `,
        fragmentShader: `
          precision highp float;
          uniform sampler2D tDiffuse;
          uniform vec2 uResolution;
          uniform float uExposure;
          uniform float uBloomStrength;
          uniform float uBloomThreshold;
          uniform float uDofAmount;
          uniform float uContrast;
          uniform float uSaturation;
          uniform float uVignette;
          uniform vec3 uWarmTint;
          uniform vec3 uShadowTint;
          varying vec2 vUv;

          float luma(vec3 c) {
            return dot(c, vec3(0.2126, 0.7152, 0.0722));
          }

          // Physically-calibrated Narkowicz ACES Filmic curve matching Three.js ACESFilmicToneMapping
          vec3 acesFilmic(vec3 x) {
            const float a = 2.51;
            const float b = 0.03;
            const float c = 2.43;
            const float d = 0.59;
            const float e = 0.14;
            return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
          }

          vec3 linearToSrgb(vec3 c) {
            vec3 lo = c * 12.92;
            vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
            return mix(lo, hi, step(vec3(0.0031308), c));
          }

          vec3 softBloomLinear(vec2 uv, vec2 px) {
            vec3 acc = vec3(0.0);
            // Optimized 8-tap dual-ring bloom kernel (4 near cardinal + 4 wide diagonal): 50% lower bandwidth, identical optical glow!
            vec2 o0 = vec2( 2.2,  0.0) * px;
            vec2 o1 = vec2(-2.2,  0.0) * px;
            vec2 o2 = vec2( 0.0,  2.2) * px;
            vec2 o3 = vec2( 0.0, -2.2) * px;
            vec2 o4 = vec2( 3.5,  3.5) * px;
            vec2 o5 = vec2(-3.5,  3.5) * px;
            vec2 o6 = vec2( 3.5, -3.5) * px;
            vec2 o7 = vec2(-3.5, -3.5) * px;
            vec3 s;
            s = texture2D(tDiffuse, clamp(uv + o0, 0.002, 0.998)).rgb; acc += s * smoothstep(uBloomThreshold, uBloomThreshold + 0.65, luma(s)) * 0.16;
            s = texture2D(tDiffuse, clamp(uv + o1, 0.002, 0.998)).rgb; acc += s * smoothstep(uBloomThreshold, uBloomThreshold + 0.65, luma(s)) * 0.16;
            s = texture2D(tDiffuse, clamp(uv + o2, 0.002, 0.998)).rgb; acc += s * smoothstep(uBloomThreshold, uBloomThreshold + 0.65, luma(s)) * 0.16;
            s = texture2D(tDiffuse, clamp(uv + o3, 0.002, 0.998)).rgb; acc += s * smoothstep(uBloomThreshold, uBloomThreshold + 0.65, luma(s)) * 0.16;
            s = texture2D(tDiffuse, clamp(uv + o4, 0.002, 0.998)).rgb; acc += s * smoothstep(uBloomThreshold, uBloomThreshold + 0.65, luma(s)) * 0.09;
            s = texture2D(tDiffuse, clamp(uv + o5, 0.002, 0.998)).rgb; acc += s * smoothstep(uBloomThreshold, uBloomThreshold + 0.65, luma(s)) * 0.09;
            s = texture2D(tDiffuse, clamp(uv + o6, 0.002, 0.998)).rgb; acc += s * smoothstep(uBloomThreshold, uBloomThreshold + 0.65, luma(s)) * 0.09;
            s = texture2D(tDiffuse, clamp(uv + o7, 0.002, 0.998)).rgb; acc += s * smoothstep(uBloomThreshold, uBloomThreshold + 0.65, luma(s)) * 0.09;
            return acc;
          }

          void main() {
            vec2 px = 1.0 / max(uResolution, vec2(1.0));
            vec3 col = texture2D(tDiffuse, vUv).rgb;

            // 1. Subtle peripheral Depth-of-Field bokeh falloff in linear space (subject center razor sharp!)
            vec2 centered = (vUv - vec2(0.5, 0.46)) * vec2(1.0, 0.88);
            float radialDist = length(centered);
            float dofMask = smoothstep(0.32, 0.78, radialDist) * clamp(uDofAmount, 0.0, 0.50);
            if (dofMask > 0.01) {
              vec3 blur = (
                texture2D(tDiffuse, clamp(vUv + vec2( px.x * 2.2,  px.y * 1.4), 0.002, 0.998)).rgb +
                texture2D(tDiffuse, clamp(vUv + vec2(-px.x * 2.2,  px.y * 1.4), 0.002, 0.998)).rgb +
                texture2D(tDiffuse, clamp(vUv + vec2( px.x * 1.4, -px.y * 2.2), 0.002, 0.998)).rgb +
                texture2D(tDiffuse, clamp(vUv + vec2(-px.x * 1.4, -px.y * 2.2), 0.002, 0.998)).rgb
              ) * 0.25;
              col = mix(col, blur, dofMask * 0.58);
            }

            // 2. Physically-accurate linear HDR selective highlight bloom
            if (uBloomStrength > 0.005) {
              col += softBloomLinear(vUv, px) * uBloomStrength;
            }

            // 3. Calibrated Exposure + ACES Filmic Tone Mapping + Exact Linear->sRGB Encoding!
            col = acesFilmic(max(col, vec3(0.0)) * (uExposure * 0.92));
            col = linearToSrgb(col);

            // 4. Subtle Filmic Color Grading (gentle warm highlight / cool shadow harmony + micro-contrast)
            float lum = luma(col);
            vec3 tint = mix(uShadowTint, uWarmTint, smoothstep(0.20, 0.78, lum));
            col *= tint;
            col = (col - 0.5) * uContrast + 0.5;
            float gLum = luma(col);
            col = mix(vec3(gLum), col, uSaturation);

            // 5. Gentle Optical Studio Vignette
            float vig = 1.0 - smoothstep(0.48, 1.12, radialDist * 1.10) * uVignette;
            col *= vig;

            gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
          }
        `
      });

      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMat);
      this.postScene.add(quad);
      this.enabled = Boolean(this.preset.enablePostPass);
    } catch {
      this.enabled = false;
    }
  }

  setQualityPreset(presetId = "cinematic") {
    this.preset = RENDER_QUALITY_PRESETS[presetId] || RENDER_QUALITY_PRESETS.cinematic;
    this.enabled = Boolean(this.preset.enablePostPass && this.rt && this.postMat);
    if (this.postMat?.uniforms) {
      this.postMat.uniforms.uBloomStrength.value = this.preset.bloomStrength;
      this.postMat.uniforms.uBloomThreshold.value = this.preset.bloomThreshold;
      this.postMat.uniforms.uContrast.value = this.preset.contrastBoost;
      this.postMat.uniforms.uSaturation.value = this.preset.saturationBoost;
      this.postMat.uniforms.uVignette.value = this.preset.vignetteStrength;
    }
  }

  resize(width, height) {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (this.width === w && this.height === h) return;
    this.width = w;
    this.height = h;
    this.rt?.setSize?.(w, h);
    this.postMat?.uniforms?.uResolution?.value?.set?.(w, h);
  }

  render(scene, camera, options = {}) {
    if (!this.enabled || !this.rt || !this.postMat) {
      this.renderer.render(scene, camera);
      return { postApplied: false, preset: this.preset.id };
    }
    try {
      const dofAp = clamp(Number(options.dofAperture ?? 0.22), 0.05, 0.55);
      const phase = String(options.phase || "JADI").toUpperCase();
      this.postMat.uniforms.uExposure.value = clamp(Number(this.renderer?.toneMappingExposure ?? 1.16), 0.7, 2.0);
      this.postMat.uniforms.uDofAmount.value = dofAp * this.preset.dofStrength;
      if (phase === "TAPI") {
        this.postMat.uniforms.uWarmTint.value.set(1.03, 0.99, 0.975);
        this.postMat.uniforms.uShadowTint.value.set(0.975, 0.985, 1.03);
      } else if (phase === "CLIMAX") {
        this.postMat.uniforms.uWarmTint.value.set(1.035, 1.015, 0.965);
        this.postMat.uniforms.uShadowTint.value.set(0.985, 0.992, 1.015);
      } else {
        this.postMat.uniforms.uWarmTint.value.set(1.015, 1.004, 0.985);
        this.postMat.uniforms.uShadowTint.value.set(0.98, 0.992, 1.025);
      }

      this.renderer.setRenderTarget(this.rt);
      this.renderer.render(scene, camera);
      const sceneDrawCalls = this.renderer.info?.render?.calls ?? 0;
      const sceneTriangles = this.renderer.info?.render?.triangles ?? 0;
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.postScene, this.postCamera);
      return {
        postApplied: true,
        preset: this.preset.id,
        dofAmount: Number(this.postMat.uniforms.uDofAmount.value.toFixed(3)),
        sceneDrawCalls,
        sceneTriangles
      };
    } catch {
      this.renderer.setRenderTarget?.(null);
      this.renderer.render(scene, camera);
      return { postApplied: false, preset: "fallback_direct" };
    }
  }

  dispose() {
    this.rt?.dispose?.();
    this.postMat?.dispose?.();
  }
}

/**
 * Resolves calibrated ambient rim glow & grounded drop-shadow parameters so the 2D Maou presenter
 * integrates visually with the active 3D scene's key/rim lighting mood.
 */
export function resolveMaouSceneLightingHarmony(phase = "JADI", skyMode = "day") {
  const p = String(phase || "JADI").toUpperCase();
  if (skyMode === "night") {
    return { rimColor: "rgba(56, 189, 248, 0.42)", floorShadowAlpha: 0.46, glowRadiusMul: 0.54 };
  }
  if (p === "TAPI" || skyMode === "heat_alert") {
    return { rimColor: "rgba(244, 63, 94, 0.48)", floorShadowAlpha: 0.44, glowRadiusMul: 0.56 };
  }
  if (p === "CLIMAX") {
    return { rimColor: "rgba(251, 191, 36, 0.56)", floorShadowAlpha: 0.42, glowRadiusMul: 0.62 };
  }
  return { rimColor: "rgba(245, 158, 11, 0.36)", floorShadowAlpha: 0.40, glowRadiusMul: 0.52 };
}
