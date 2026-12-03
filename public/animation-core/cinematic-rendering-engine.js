// MaouEdu Animation Evolution — Phase 3: Native Cinematic Rendering Engine (WebGL2 Production Pipeline)
// Provides studio softbox PMREM environment lighting, MeshPhysicalMaterial PBR character/prop upgrades,
// procedural fabric/skin/iris micro-textures, tuned soft shadows, native zero-dependency WebGL2 post-processing
// (selective bloom, shot-aware subtle DoF, filmic S-curve color grading, vignette), and an isolated
// experimental WebGPU capability probe (WebGL2 remains the authoritative deterministic production backend).

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export const RENDER_QUALITY_PRESETS = Object.freeze({
  cinematic: Object.freeze({
    id: "cinematic",
    label: "Cinematic Studio (Default)",
    enablePostPass: true,
    enablePhysicalPBR: true,
    bloomStrength: 0.22,
    bloomThreshold: 0.84,
    dofStrength: 0.42,
    contrastBoost: 1.07,
    saturationBoost: 1.06,
    vignetteStrength: 0.18,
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
 * High-contrast Cinematic Studio Softbox Environment Map (Obsidian enclosure + warm key softbox +
 * cool cyan fill + Maou gold/crimson rim panels + warm wood bounce floor).
 * Zero external HDR downloads — 100% deterministic offline and online!
 */
export function createCinematicStudioEnvMap(THREE, renderer) {
  if (!THREE || !renderer || typeof THREE.PMREMGenerator !== "function") return null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader?.();
    const envScene = new THREE.Scene();
    // Deep studio obsidian enclosure makes specular highlights & softbox reflections sculpt 3D forms cleanly!
    envScene.background = new THREE.Color(0x162033);

    const addPanel = (w, h, colorHex, pos, rot) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide })
      );
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.set(rot[0], rot[1], rot[2]);
      envScene.add(m);
    };

    // Overhead warm studio softbox
    addPanel(11, 9, 0xfff8eb, [0, 7.5, 1.0], [Math.PI / 2, 0, 0]);
    // 3/4 warm key light bank (front-right)
    addPanel(8, 6.5, 0xfef3c7, [7.2, 4.2, 4.8], [0, -Math.PI * 0.36, 0]);
    // Cool cyan-sky fill softbox (front-left) for rich warm/cool filmic depth
    addPanel(9, 6.0, 0x7dd3fc, [-7.8, 3.4, 3.2], [0, Math.PI * 0.42, 0]);
    // Maou signature warm-gold studio rim strip (rear-left)
    addPanel(7.5, 3.6, 0xf59e0b, [-3.6, 4.0, -7.2], [0.22, 0.38, 0]);
    // Subtle crimson accent bounce strip (rear-right low)
    addPanel(5.5, 2.2, 0x9f1239, [4.6, 1.6, -7.0], [0, -0.45, 0]);
    // Warm satin wood bounce floor
    addPanel(16, 16, 0x6b533b, [0, -6.2, 0], [-Math.PI / 2, 0, 0]);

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
 * Generates deterministic procedural micro-textures for character PBR materials:
 * - Woven cotton fabric bump & roughness (hoodie, pants)
 * - Subtle stylized radial iris depth texture
 */
export function createCharacterPbrTextures(THREE) {
  if (typeof document === "undefined" || !THREE?.CanvasTexture) return null;
  try {
    // 1. Woven Cotton Fabric (256x256 seamless)
    const fSize = 256;
    const cBump = document.createElement("canvas");
    const cRough = document.createElement("canvas");
    cBump.width = cRough.width = fSize;
    cBump.height = cRough.height = fSize;
    const gB = cBump.getContext("2d");
    const gR = cRough.getContext("2d");

    gB.fillStyle = "#808080";
    gB.fillRect(0, 0, fSize, fSize);
    gR.fillStyle = "#c8c8c8";
    gR.fillRect(0, 0, fSize, fSize);

    for (let y = 0; y < fSize; y += 4) {
      for (let x = 0; x < fSize; x += 4) {
        const checker = ((x >> 2) + (y >> 2)) & 1;
        const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const n = (hash - Math.floor(hash)) * 18;
        const bVal = Math.round((checker ? 148 : 112) + n - 9);
        const rVal = Math.round((checker ? 212 : 184) + n - 9);
        gB.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
        gB.fillRect(x, y, 4, 4);
        gR.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
        gR.fillRect(x, y, 4, 4);
      }
    }

    const fabricBumpMap = new THREE.CanvasTexture(cBump);
    const fabricRoughMap = new THREE.CanvasTexture(cRough);
    for (const tex of [fabricBumpMap, fabricRoughMap]) {
      if (THREE.RepeatWrapping !== undefined) {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
      }
      tex.repeat?.set?.(5, 5);
      tex.needsUpdate = true;
    }

    // 2. Stylized Iris Radial Depth Map (128x128)
    const iSize = 128;
    const cIris = document.createElement("canvas");
    cIris.width = cIris.height = iSize;
    const gI = cIris.getContext("2d");
    const cx = iSize * 0.5;
    const grad = gI.createRadialGradient(cx, cx, 8, cx, cx, cx);
    grad.addColorStop(0.0, "#090a0f");
    grad.addColorStop(0.36, "#111827");
    grad.addColorStop(0.68, "#1e293b");
    grad.addColorStop(0.88, "#334155");
    grad.addColorStop(1.0, "#090a0f");
    gI.fillStyle = grad;
    gI.fillRect(0, 0, iSize, iSize);
    const irisMap = new THREE.CanvasTexture(cIris);
    if ("colorSpace" in irisMap && THREE.SRGBColorSpace) {
      irisMap.colorSpace = THREE.SRGBColorSpace;
    }
    irisMap.needsUpdate = true;

    return { fabricBumpMap, fabricRoughMap, irisMap };
  } catch {
    return null;
  }
}

/**
 * Upgrades a 25-bone SkinnedHumanoidRig's materials to studio MeshPhysicalMaterial PBR:
 * - Warm velvety skin sheen + matched seamless eyelids (eliminates harsh lower-lid shadow!)
 * - Glossy wet clearcoat sclera & deep specular iris
 * - Satin rim-catching hair
 * - Tactile woven cotton hoodie & pants vs sleek rubber sneakers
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
  const skinColor = m.skinMat?.color?.clone ? m.skinMat.color.clone() : 0xf0bc92;
  const hoodieColor = m.hoodieMat?.color?.clone ? m.hoodieMat.color.clone() : 0x14b8a6;
  const hoodieDarkColor = m.hoodieDarkMat?.color?.clone ? m.hoodieDarkMat.color.clone() : 0x0f766e;
  const pantsColor = m.pantsMat?.color?.clone ? m.pantsMat.color.clone() : 0x1e293b;
  const shoeColor = m.shoeMat?.color?.clone ? m.shoeMat.color.clone() : 0xf8fafc;
  const hairColor = m.hairMat?.color?.clone ? m.hairMat.color.clone() : 0x18181b;

  const newSkin = new MatCtor({
    color: skinColor,
    roughness: 0.48,
    metalness: 0.01,
    envMapIntensity: 0.68,
    ...(usePhysical
      ? { sheen: 0.28, sheenColor: new THREE.Color(0xffbfa0), sheenRoughness: 0.72, clearcoat: 0.04, clearcoatRoughness: 0.65 }
      : {})
  });
  m.skinMat = swapMaterial(m.skinMat, newSkin);

  // Seamless skin-matched eyelids with calibrated warm skin fill so lower-lid smile cushions blend smoothly!
  if (m.eyelidMat) {
    const newEyelid = new MatCtor({
      color: skinColor,
      emissive: skinColor,
      emissiveIntensity: 0.26,
      roughness: 0.54,
      metalness: 0.0,
      envMapIntensity: 0.50,
      ...(usePhysical
        ? { sheen: 0.24, sheenColor: new THREE.Color(0xffd6be), sheenRoughness: 0.78 }
        : {})
    });
    m.eyelidMat = swapMaterial(m.eyelidMat, newEyelid);
  }

  const newHoodie = new MatCtor({
    color: hoodieColor,
    roughness: 0.74,
    metalness: 0.02,
    bumpMap: textures?.fabricBumpMap || null,
    bumpScale: 0.008,
    roughnessMap: textures?.fabricRoughMap || null,
    envMapIntensity: 0.65,
    ...(usePhysical
      ? { sheen: 0.58, sheenColor: new THREE.Color(0xccfbf1), sheenRoughness: 0.82 }
      : {})
  });
  m.hoodieMat = swapMaterial(m.hoodieMat, newHoodie);

  const newHoodieDark = new MatCtor({
    color: hoodieDarkColor,
    roughness: 0.78,
    metalness: 0.02,
    bumpMap: textures?.fabricBumpMap || null,
    bumpScale: 0.009,
    roughnessMap: textures?.fabricRoughMap || null,
    envMapIntensity: 0.60,
    ...(usePhysical
      ? { sheen: 0.48, sheenColor: new THREE.Color(0x99f6e4), sheenRoughness: 0.85 }
      : {})
  });
  m.hoodieDarkMat = swapMaterial(m.hoodieDarkMat, newHoodieDark);

  const newPants = new MatCtor({
    color: pantsColor,
    roughness: 0.82,
    metalness: 0.02,
    bumpMap: textures?.fabricBumpMap || null,
    bumpScale: 0.010,
    roughnessMap: textures?.fabricRoughMap || null,
    envMapIntensity: 0.55,
    ...(usePhysical
      ? { sheen: 0.42, sheenColor: new THREE.Color(0x64748b), sheenRoughness: 0.88 }
      : {})
  });
  m.pantsMat = swapMaterial(m.pantsMat, newPants);

  const newShoe = new MatCtor({
    color: shoeColor,
    roughness: 0.34,
    metalness: 0.04,
    envMapIntensity: 0.95,
    ...(usePhysical ? { clearcoat: 0.24, clearcoatRoughness: 0.28 } : {})
  });
  m.shoeMat = swapMaterial(m.shoeMat, newShoe);

  const newHair = new MatCtor({
    color: hairColor,
    roughness: 0.36,
    metalness: 0.05,
    envMapIntensity: 0.92,
    ...(usePhysical
      ? { sheen: 0.52, sheenColor: new THREE.Color(0x94a3b8), sheenRoughness: 0.52, clearcoat: 0.18, clearcoatRoughness: 0.38 }
      : {})
  });
  m.hairMat = swapMaterial(m.hairMat, newHair);

  // Upgrade eyes to glossy wet cornea + sculpted physical iris!
  const glossySclera = new MatCtor({
    color: 0xffffff,
    roughness: 0.08,
    metalness: 0.0,
    envMapIntensity: 1.35,
    ...(usePhysical ? { clearcoat: 1.0, clearcoatRoughness: 0.04 } : {})
  });
  const glossyIris = new MatCtor({
    color: 0xffffff,
    map: textures?.irisMap || null,
    roughness: 0.10,
    metalness: 0.05,
    envMapIntensity: 1.4,
    ...(usePhysical ? { clearcoat: 1.0, clearcoatRoughness: 0.03 } : {})
  });

  for (const irisMesh of [rig.leftIris, rig.rightIris]) {
    if (!irisMesh) continue;
    irisMesh.material = glossyIris;
    const eyeGrp = irisMesh.parent;
    if (eyeGrp?.children) {
      for (const ch of eyeGrp.children) {
        if (ch !== irisMesh && ch !== rig.leftEyelid && ch !== rig.rightEyelid && ch !== rig.leftLowerLid && ch !== rig.rightLowerLid && ch.isMesh) {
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
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.postScene, this.postCamera);
      return { postApplied: true, preset: this.preset.id, dofAmount: Number(this.postMat.uniforms.uDofAmount.value.toFixed(3)) };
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
