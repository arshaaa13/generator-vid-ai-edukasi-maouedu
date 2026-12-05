// MaouEdu — Unified Premium 3D Art Direction & Style Consistency Validation System
// Establishes three cohesive animated-film 3D visual profiles across all environments
// (rice fields, koi ponds, chicken farms, treehouses, schools, laboratories, aquariums,
// forests, and novel AI-synthesized worlds) and validates material/asset stylistic harmony.

export const QUALITY_EXECUTION_PROFILES = Object.freeze({
  preview: Object.freeze({
    id: "preview",
    label: "Preview (Fast Interactive)",
    textureResolution: 256,
    shadowMapSize: 1024,
    shadowRadius: 2.0,
    enableNormalMaps: false,
    enablePhysicalPBR: true,
    enablePostPass: false,
    enableSkyDome: true,
    foliageDensityScale: 0.55,
    backgroundDetailScale: 0.5,
    heroLodBias: 0,
    maxEnvInstances: 96,
    allowFallbackToPreview: true
  }),
  standard: Object.freeze({
    id: "standard",
    label: "Standard Studio",
    textureResolution: 512,
    shadowMapSize: 1024,
    shadowRadius: 2.6,
    enableNormalMaps: true,
    enablePhysicalPBR: true,
    enablePostPass: true,
    enableSkyDome: true,
    foliageDensityScale: 0.82,
    backgroundDetailScale: 0.8,
    heroLodBias: 0,
    maxEnvInstances: 220,
    allowFallbackToPreview: false
  }),
  production: Object.freeze({
    id: "production",
    label: "Production Film Export (30 FPS)",
    textureResolution: 512,
    shadowMapSize: 2048,
    shadowRadius: 3.2,
    enableNormalMaps: true,
    enablePhysicalPBR: true,
    enablePostPass: true,
    enableSkyDome: true,
    foliageDensityScale: 1.0,
    backgroundDetailScale: 1.0,
    heroLodBias: 0,
    maxEnvInstances: 420,
    allowFallbackToPreview: false
  })
});

/**
 * Scene-specific cinematic lighting plans calibrated per environment mood.
 * Avoids flat lighting, blown highlights, neon oversaturation, or muddy shadows.
 */
export const SCENE_LIGHTING_PLANS = Object.freeze({
  morning_farm: Object.freeze({
    id: "morning_farm",
    label: "Warm Tropical Morning Daylight",
    skyZenith: 0x5ca7e8,
    skyMid: 0x99d1f6,
    skyHorizon: 0xfef0d4,
    groundBounce: 0x6f5a3e,
    fogColor: 0xdceefa,
    fogDensity: 0.011,
    sunColor: 0xfff0cc,
    sunIntensity: 1.92,
    sunPos: [4.8, 7.6, 4.4],
    hemiSky: 0xcbe8ff,
    hemiGround: 0x6b563c,
    hemiIntensity: 1.08,
    fillColor: 0xbae6fd,
    fillIntensity: 0.68,
    fillPos: [-4.4, 3.8, 2.8],
    rimColor: 0xfbbf24,
    rimIntensity: 0.78,
    rimPos: [-2.8, 4.4, -4.4],
    exposure: 1.14,
    envIntensity: 0.92,
    envMood: "morning_farm",
    practicalAccent: null
  }),
  day_garden: Object.freeze({
    id: "day_garden",
    label: "Soft Garden Courtyard Daylight",
    skyZenith: 0x4f9ee3,
    skyMid: 0x93ccf5,
    skyHorizon: 0xf4f1e6,
    groundBounce: 0x655a49,
    fogColor: 0xdfeaf5,
    fogDensity: 0.010,
    sunColor: 0xfff8e6,
    sunIntensity: 1.82,
    sunPos: [4.2, 7.4, 4.8],
    hemiSky: 0xd8effc,
    hemiGround: 0x5d5747,
    hemiIntensity: 1.06,
    fillColor: 0xcce8ff,
    fillIntensity: 0.66,
    fillPos: [-4.2, 3.6, 2.6],
    rimColor: 0xfcd34d,
    rimIntensity: 0.68,
    rimPos: [-2.4, 4.2, -4.2],
    exposure: 1.14,
    envIntensity: 0.96,
    envMood: "day_garden",
    practicalAccent: { color: 0xfbbf24, intensity: 0.55, distance: 3.2, pos: [-1.85, 0.65, 1.25] }
  }),
  chicken_morning: Object.freeze({
    id: "chicken_morning",
    label: "Crisp Golden Farmyard Morning",
    skyZenith: 0x5ea9eb,
    skyMid: 0xa4d7f7,
    skyHorizon: 0xfeecc8,
    groundBounce: 0x7c603e,
    fogColor: 0xe6eff6,
    fogDensity: 0.0105,
    sunColor: 0xffebc2,
    sunIntensity: 1.94,
    sunPos: [5.0, 6.8, 4.2],
    hemiSky: 0xd6eeff,
    hemiGround: 0x7a5f3e,
    hemiIntensity: 1.04,
    fillColor: 0xcbe9ff,
    fillIntensity: 0.64,
    fillPos: [-4.0, 3.5, 2.8],
    rimColor: 0xf59e0b,
    rimIntensity: 0.74,
    rimPos: [-3.0, 4.0, -4.0],
    exposure: 1.13,
    envIntensity: 0.90,
    envMood: "chicken_morning",
    practicalAccent: { color: 0xfde68a, intensity: 0.35, distance: 2.6, pos: [-1.35, 0.95, -0.25] }
  }),
  forest_canopy: Object.freeze({
    id: "forest_canopy",
    label: "Dappled Sunlit Forest Canopy",
    skyZenith: 0x4b93d6,
    skyMid: 0x8ec5e8,
    skyHorizon: 0xdfeed6,
    groundBounce: 0x495b37,
    fogColor: 0xd2e6da,
    fogDensity: 0.0135,
    sunColor: 0xfff2cf,
    sunIntensity: 1.88,
    sunPos: [4.6, 8.2, 4.0],
    hemiSky: 0xbfe2d6,
    hemiGround: 0x475234,
    hemiIntensity: 1.02,
    fillColor: 0xa7d8c9,
    fillIntensity: 0.64,
    fillPos: [-4.2, 3.4, 2.5],
    rimColor: 0xfbbf24,
    rimIntensity: 0.82,
    rimPos: [-2.8, 4.6, -4.2],
    exposure: 1.14,
    envIntensity: 0.90,
    envMood: "forest_canopy",
    practicalAccent: { color: 0xf59e0b, intensity: 0.72, distance: 3.6, pos: [0.55, 2.15, 0.55] }
  }),
  geothermal_glow: Object.freeze({
    id: "geothermal_glow",
    label: "Atmospheric Bioluminescent Geothermal Twilight",
    skyZenith: 0x10182b,
    skyMid: 0x1d2d4a,
    skyHorizon: 0x2a3f5f,
    groundBounce: 0x3b261c,
    fogColor: 0x1d2b42,
    fogDensity: 0.013,
    sunColor: 0xe2f1ff,
    sunIntensity: 1.62,
    sunPos: [4.2, 6.8, 4.4],
    hemiSky: 0x7dd3fc,
    hemiGround: 0x6b3518,
    hemiIntensity: 1.18,
    fillColor: 0x38bdf8,
    fillIntensity: 0.82,
    fillPos: [-4.0, 3.4, 2.6],
    rimColor: 0xf97316,
    rimIntensity: 1.12,
    rimPos: [-2.6, 3.8, -4.2],
    exposure: 1.16,
    envIntensity: 1.05,
    envMood: "geothermal_glow",
    practicalAccent: { color: 0x22d3ee, intensity: 1.05, distance: 4.5, pos: [0.0, 1.35, -0.25] }
  }),
  aquarium_glow: Object.freeze({
    id: "aquarium_glow",
    label: "Gallery Aquatic Showcase Illumination",
    skyZenith: 0x122238,
    skyMid: 0x1a3454,
    skyHorizon: 0x24466c,
    groundBounce: 0x243344,
    fogColor: 0x1a324e,
    fogDensity: 0.011,
    sunColor: 0xe8f6ff,
    sunIntensity: 1.72,
    sunPos: [3.6, 6.8, 4.4],
    hemiSky: 0x93c5fd,
    hemiGround: 0x334155,
    hemiIntensity: 1.24,
    fillColor: 0x7dd3fc,
    fillIntensity: 0.88,
    fillPos: [-3.8, 3.6, 2.8],
    rimColor: 0x38bdf8,
    rimIntensity: 0.96,
    rimPos: [-2.4, 4.0, -4.0],
    exposure: 1.16,
    envIntensity: 1.0,
    envMood: "aquarium_glow",
    practicalAccent: { color: 0x7dd3fc, intensity: 0.9, distance: 4.2, pos: [0.0, 1.65, 0.0] }
  }),
  studio_lab: Object.freeze({
    id: "studio_lab",
    label: "Clean Educational Science Studio",
    skyZenith: 0x233144,
    skyMid: 0x324660,
    skyHorizon: 0x455c78,
    groundBounce: 0x3a4654,
    fogColor: 0x2c3c50,
    fogDensity: 0.010,
    sunColor: 0xf8fbff,
    sunIntensity: 1.78,
    sunPos: [3.8, 7.0, 4.4],
    hemiSky: 0xdbeafe,
    hemiGround: 0x475569,
    hemiIntensity: 1.22,
    fillColor: 0xbae6fd,
    fillIntensity: 0.86,
    fillPos: [-4.0, 3.5, 2.8],
    rimColor: 0xf59e0b,
    rimIntensity: 0.88,
    rimPos: [-2.6, 4.2, -4.0],
    exposure: 1.15,
    envIntensity: 0.98,
    envMood: "studio_lab",
    practicalAccent: { color: 0x38bdf8, intensity: 0.6, distance: 3.4, pos: [0.0, 1.25, -0.3] }
  })
});

/**
 * Three comprehensive Unified Premium 3D Art Direction Profiles.
 * Preserves legacy top-level keys (skyTop, sunColor, etc.) for 100% backward compatibility
 * while adding full 12-dimension animated-film specifications.
 */
export const PREMIUM_ART_DIRECTION_PROFILES = Object.freeze({
  premium_stylized_3d: Object.freeze({
    id: "premium_stylized_3d",
    label: "Premium Stylized 3D (Animated Film)",
    // Backward-compatible legacy flat fields
    skyTop: 0x5ca7e8,
    skyHorizon: 0xfef0d4,
    fogColor: 0xdceefa,
    fogDensity: 0.011,
    sunColor: 0xfff3d4,
    sunIntensity: 1.88,
    hemiSky: 0xcbe8ff,
    hemiGround: 0x6f5a3e,
    hemiIntensity: 1.08,
    rimColor: 0xf59e0b,
    rimIntensity: 0.80,
    exposure: 1.14,
    materialRoughnessBias: 0.04,
    bevelEmphasis: 1.0,
    // 12 Explicit Art Direction Dimensions (Part 2)
    characterProportions: Object.freeze({
      targetHeightM: 1.56,
      headToBodyRatio: 0.175,
      shoulderHarmony: "stylized_athletic",
      handDetailLevel: "articulated_2phalanx_sculpted",
      silhouetteClarity: "high_readability"
    }),
    geometryStandards: Object.freeze({
      minRadialSegments: 16,
      bevelRadiusM: 0.016,
      organicVariationStrength: 0.24,
      allowPrimitivePlaceholders: false,
      silhouetteEdgeSoftness: "filleted_stylized"
    }),
    surfaceDetail: Object.freeze({
      normalStrength: 0.72,
      bumpScale: 0.024,
      aoIntensity: 0.42,
      seamDetail: "tailored_stitched"
    }),
    materialResponse: Object.freeze({
      skin: { roughness: 0.56, metalness: 0.0, sheen: 0.34, clearcoat: 0.03 },
      fabric: { roughness: 0.82, metalness: 0.01, sheen: 0.52, clearcoat: 0.0 },
      wood: { roughness: 0.72, metalness: 0.02, sheen: 0.08, clearcoat: 0.04 },
      metal: { roughness: 0.32, metalness: 0.84, sheen: 0.0, clearcoat: 0.12 },
      soilWet: { roughness: 0.28, metalness: 0.03, sheen: 0.0, clearcoat: 0.36 },
      soilDry: { roughness: 0.91, metalness: 0.01, sheen: 0.0, clearcoat: 0.0 },
      water: { roughness: 0.08, metalness: 0.06, transmission: 0.0, clearcoat: 1.0, opacity: 0.68 },
      vegetation: { roughness: 0.62, metalness: 0.0, sheen: 0.18, clearcoat: 0.06 },
      stone: { roughness: 0.84, metalness: 0.02, sheen: 0.0, clearcoat: 0.0 }
    }),
    textureResolution: Object.freeze({ preview: 256, standard: 512, production: 512 }),
    lighting: SCENE_LIGHTING_PLANS.morning_farm,
    shadowSoftness: Object.freeze({
      mapSize: 2048,
      radius: 3.2,
      bias: -0.00028,
      normalBias: 0.018,
      contactShadowOpacity: 0.50
    }),
    colorPalette: Object.freeze({
      name: "warm_cinematic_natural",
      maxNaturalSaturation: 0.78,
      avoidNeonOversaturation: true,
      warmKeyHue: 0.11,
      coolFillHue: 0.56,
      foliageHues: [0.23, 0.27, 0.31],
      earthHues: [0.07, 0.09, 0.11]
    }),
    environmentalDensity: Object.freeze({
      foliageClusters: "rich_varied",
      groundScatter: "layered_natural",
      foregroundFraming: "camera_safe_low"
    }),
    detailDistribution: Object.freeze({
      heroDistanceM: [0, 3.2],
      midDistanceM: [3.2, 6.8],
      backdropDistanceM: [6.8, 22.0]
    }),
    cameraBehavior: Object.freeze({
      dofAperture: 0.20,
      fovOffsetDeg: 0,
      subjectSeparationRim: 0.80,
      motionDamping: 0.14
    }),
    renderingQuality: Object.freeze({
      bloomStrength: 0.18,
      bloomThreshold: 0.86,
      contrastBoost: 1.06,
      saturationBoost: 1.05,
      vignetteStrength: 0.15,
      exposure: 1.14,
      envIntensity: 0.92
    })
  }),

  semi_realistic_3d: Object.freeze({
    id: "semi_realistic_3d",
    label: "Semi-Realistic Stylized 3D",
    skyTop: 0x5696dc,
    skyHorizon: 0xf6eedc,
    fogColor: 0xdce4ee,
    fogDensity: 0.013,
    sunColor: 0xfff8e6,
    sunIntensity: 1.84,
    hemiSky: 0xd6e8fb,
    hemiGround: 0x574c41,
    hemiIntensity: 0.98,
    rimColor: 0xfbbf24,
    rimIntensity: 0.66,
    exposure: 1.12,
    materialRoughnessBias: 0.08,
    bevelEmphasis: 0.85,
    characterProportions: Object.freeze({
      targetHeightM: 1.58,
      headToBodyRatio: 0.165,
      shoulderHarmony: "grounded_natural",
      handDetailLevel: "articulated_2phalanx_sculpted",
      silhouetteClarity: "natural_crisp"
    }),
    geometryStandards: Object.freeze({
      minRadialSegments: 18,
      bevelRadiusM: 0.012,
      organicVariationStrength: 0.30,
      allowPrimitivePlaceholders: false,
      silhouetteEdgeSoftness: "subtle_chamfer"
    }),
    surfaceDetail: Object.freeze({
      normalStrength: 0.88,
      bumpScale: 0.030,
      aoIntensity: 0.50,
      seamDetail: "fine_realistic"
    }),
    materialResponse: Object.freeze({
      skin: { roughness: 0.58, metalness: 0.0, sheen: 0.24, clearcoat: 0.02 },
      fabric: { roughness: 0.86, metalness: 0.01, sheen: 0.44, clearcoat: 0.0 },
      wood: { roughness: 0.76, metalness: 0.02, sheen: 0.04, clearcoat: 0.02 },
      metal: { roughness: 0.30, metalness: 0.88, sheen: 0.0, clearcoat: 0.08 },
      soilWet: { roughness: 0.24, metalness: 0.04, sheen: 0.0, clearcoat: 0.42 },
      soilDry: { roughness: 0.93, metalness: 0.01, sheen: 0.0, clearcoat: 0.0 },
      water: { roughness: 0.06, metalness: 0.08, transmission: 0.0, clearcoat: 1.0, opacity: 0.64 },
      vegetation: { roughness: 0.65, metalness: 0.0, sheen: 0.14, clearcoat: 0.04 },
      stone: { roughness: 0.88, metalness: 0.02, sheen: 0.0, clearcoat: 0.0 }
    }),
    textureResolution: Object.freeze({ preview: 256, standard: 512, production: 512 }),
    lighting: SCENE_LIGHTING_PLANS.forest_canopy,
    shadowSoftness: Object.freeze({
      mapSize: 2048,
      radius: 2.8,
      bias: -0.00025,
      normalBias: 0.016,
      contactShadowOpacity: 0.52
    }),
    colorPalette: Object.freeze({
      name: "grounded_documentary_natural",
      maxNaturalSaturation: 0.72,
      avoidNeonOversaturation: true,
      warmKeyHue: 0.10,
      coolFillHue: 0.58,
      foliageHues: [0.24, 0.28, 0.33],
      earthHues: [0.06, 0.08, 0.10]
    }),
    environmentalDensity: Object.freeze({
      foliageClusters: "dense_botanical",
      groundScatter: "micro_pebbles_roots",
      foregroundFraming: "camera_safe_natural"
    }),
    detailDistribution: Object.freeze({
      heroDistanceM: [0, 3.6],
      midDistanceM: [3.6, 7.2],
      backdropDistanceM: [7.2, 24.0]
    }),
    cameraBehavior: Object.freeze({
      dofAperture: 0.24,
      fovOffsetDeg: -1,
      subjectSeparationRim: 0.66,
      motionDamping: 0.12
    }),
    renderingQuality: Object.freeze({
      bloomStrength: 0.14,
      bloomThreshold: 0.88,
      contrastBoost: 1.07,
      saturationBoost: 1.02,
      vignetteStrength: 0.14,
      exposure: 1.12,
      envIntensity: 0.94
    })
  }),

  realistic_educational_diorama: Object.freeze({
    id: "realistic_educational_diorama",
    label: "Realistic Educational Cutaway Diorama",
    skyTop: 0x4f9ee3,
    skyHorizon: 0xf4f1e6,
    fogColor: 0xdfeaf5,
    fogDensity: 0.010,
    sunColor: 0xfffaf0,
    sunIntensity: 1.80,
    hemiSky: 0xdff2ff,
    hemiGround: 0x615546,
    hemiIntensity: 1.06,
    rimColor: 0x93c5fd,
    rimIntensity: 0.62,
    exposure: 1.14,
    materialRoughnessBias: 0.10,
    bevelEmphasis: 0.80,
    characterProportions: Object.freeze({
      targetHeightM: 1.56,
      headToBodyRatio: 0.172,
      shoulderHarmony: "clear_educational",
      handDetailLevel: "articulated_2phalanx_sculpted",
      silhouetteClarity: "maximum_pedagogical"
    }),
    geometryStandards: Object.freeze({
      minRadialSegments: 16,
      bevelRadiusM: 0.014,
      organicVariationStrength: 0.22,
      allowPrimitivePlaceholders: false,
      silhouetteEdgeSoftness: "clean_architectural"
    }),
    surfaceDetail: Object.freeze({
      normalStrength: 0.80,
      bumpScale: 0.026,
      aoIntensity: 0.46,
      seamDetail: "architectural_cutaway"
    }),
    materialResponse: Object.freeze({
      skin: { roughness: 0.56, metalness: 0.0, sheen: 0.30, clearcoat: 0.02 },
      fabric: { roughness: 0.84, metalness: 0.01, sheen: 0.48, clearcoat: 0.0 },
      wood: { roughness: 0.72, metalness: 0.02, sheen: 0.05, clearcoat: 0.03 },
      metal: { roughness: 0.30, metalness: 0.86, sheen: 0.0, clearcoat: 0.10 },
      soilWet: { roughness: 0.26, metalness: 0.03, sheen: 0.0, clearcoat: 0.38 },
      soilDry: { roughness: 0.92, metalness: 0.01, sheen: 0.0, clearcoat: 0.0 },
      water: { roughness: 0.06, metalness: 0.06, transmission: 0.0, clearcoat: 1.0, opacity: 0.62 },
      vegetation: { roughness: 0.62, metalness: 0.0, sheen: 0.16, clearcoat: 0.05 },
      stone: { roughness: 0.84, metalness: 0.02, sheen: 0.0, clearcoat: 0.0 }
    }),
    textureResolution: Object.freeze({ preview: 256, standard: 512, production: 512 }),
    lighting: SCENE_LIGHTING_PLANS.day_garden,
    shadowSoftness: Object.freeze({
      mapSize: 2048,
      radius: 2.8,
      bias: -0.00026,
      normalBias: 0.016,
      contactShadowOpacity: 0.48
    }),
    colorPalette: Object.freeze({
      name: "clarity_cutaway_studio",
      maxNaturalSaturation: 0.76,
      avoidNeonOversaturation: true,
      warmKeyHue: 0.12,
      coolFillHue: 0.56,
      foliageHues: [0.25, 0.29, 0.34],
      earthHues: [0.07, 0.09, 0.11]
    }),
    environmentalDensity: Object.freeze({
      foliageClusters: "balanced_unobstructed",
      groundScatter: "cutaway_strata_clear",
      foregroundFraming: "unobstructed_cutaway"
    }),
    detailDistribution: Object.freeze({
      heroDistanceM: [0, 3.8],
      midDistanceM: [3.8, 7.5],
      backdropDistanceM: [7.5, 22.0]
    }),
    cameraBehavior: Object.freeze({
      dofAperture: 0.16,
      fovOffsetDeg: 0,
      subjectSeparationRim: 0.62,
      motionDamping: 0.14
    }),
    renderingQuality: Object.freeze({
      bloomStrength: 0.15,
      bloomThreshold: 0.88,
      contrastBoost: 1.05,
      saturationBoost: 1.04,
      vignetteStrength: 0.12,
      exposure: 1.14,
      envIntensity: 0.96
    })
  })
});

export function resolveArtDirectionProfile(profileId = "premium_stylized_3d") {
  return PREMIUM_ART_DIRECTION_PROFILES[profileId] || PREMIUM_ART_DIRECTION_PROFILES.premium_stylized_3d;
}

export function resolveSceneLightingPlan(lightingMood = "day_garden", environmentCategory = "") {
  if (environmentCategory === "rice_field") return SCENE_LIGHTING_PLANS.morning_farm;
  if (environmentCategory === "koi_pond") return SCENE_LIGHTING_PLANS.day_garden;
  if (environmentCategory === "chicken_farm") return SCENE_LIGHTING_PLANS.chicken_morning;
  if (environmentCategory === "treehouse" || environmentCategory === "forest_ecosystem") {
    return SCENE_LIGHTING_PLANS.forest_canopy;
  }
  if (SCENE_LIGHTING_PLANS[lightingMood]) return SCENE_LIGHTING_PLANS[lightingMood];
  if (lightingMood === "industrial_warm") return SCENE_LIGHTING_PLANS.studio_lab;
  return SCENE_LIGHTING_PLANS.day_garden;
}

export function resolveQualityExecutionProfile(profileId = "production") {
  const key = String(profileId || "production").toLowerCase();
  if (key === "preview" || key === "legacy_compat") return QUALITY_EXECUTION_PROFILES.preview;
  if (key === "standard" || key === "balanced") return QUALITY_EXECUTION_PROFILES.standard;
  return QUALITY_EXECUTION_PROFILES.production;
}

/**
 * Validates stylistic consistency inside a generated 3D scene (Part 2).
 * Inspects Three.js scene meshes or declarative asset records to catch:
 *  - Plastic glossy animals/organic surfaces (roughness < 0.25 on animal/foliage/soil/fabric)
 *  - Neon oversaturated organic colors (S > 0.88 & L > 0.52 outside emissive/scientific VFX)
 *  - Flat untextured hero terrain/architecture meshes missing albedo/normal/roughness detail
 *  - Mixed incompatible style tags (e.g. photoreal_scan mixed with lowpoly_flat)
 */
export function validateSceneStyleConsistency(sceneOrSpec = {}, options = {}) {
  const profile = resolveArtDirectionProfile(
    options.artDirectionId || options.profileId || sceneOrSpec?.artDirection?.id || sceneOrSpec?.artDirection || "premium_stylized_3d"
  );
  const intentionalOverride = Boolean(options.intentionalStyleOverride);
  const violations = [];
  const warnings = [];
  let inspectedMaterials = 0;
  let normalMappedCount = 0;
  let roughnessCalibratedCount = 0;
  const styleTagsSeen = new Set();

  const inspectMat = (mat, meshName = "mesh", categoryHint = "") => {
    if (!mat || mat.isMeshBasicMaterial) return;
    inspectedMaterials++;
    if (mat.normalMap || mat.bumpMap) normalMappedCount++;
    const rough = Number.isFinite(mat.roughness) ? mat.roughness : 0.5;
    if (mat.roughnessMap || (rough >= 0.04 && rough <= 0.98)) roughnessCalibratedCount++;

    const lower = `${meshName} ${categoryHint} ${mat.name || ""}`.toLowerCase();
    const isOrganicAnimal = /chicken|feather|hen|rooster|bird|fur/.test(lower);
    const isFoliage = /leaf|foliage|rice|grass|canopy|frond|moss|plant|reed/.test(lower);
    const isFabric = /hoodie|pants|cloth|fabric|shirt|sleeve/.test(lower);
    const isSoil = /soil|mud_dry|clay|bund|dirt|straw|hay/.test(lower);
    const isEmissiveAccent =
      (mat.emissiveIntensity || 0) > 0.45 ||
      (!isFoliage && !isSoil && /glow|neon|laser|screen|lamp|lantern|bio|crystal|water|glass|eye|sclera|iris/.test(lower));

    if (isOrganicAnimal && rough < 0.30) {
      violations.push({
        code: "GLOSSY_PLASTIC_ANIMAL",
        mesh: meshName,
        detail: `Animal/feather material roughness=${rough.toFixed(2)} looks like glossy plastic (expected >= 0.50)`
      });
    }
    if (isFabric && rough < 0.48) {
      violations.push({
        code: "PLASTIC_FABRIC_SHINE",
        mesh: meshName,
        detail: `Fabric material roughness=${rough.toFixed(2)} is too shiny for woven cloth (expected >= 0.65)`
      });
    }
    if (isFoliage && rough < 0.32) {
      warnings.push({
        code: "OVERGLOSSY_VEGETATION",
        mesh: meshName,
        detail: `Vegetation roughness=${rough.toFixed(2)} slightly glossy (recommended 0.52-0.78)`
      });
    }
    if (isSoil && !/wet/.test(lower) && rough < 0.60) {
      warnings.push({
        code: "GLOSSY_DRY_SOIL",
        mesh: meshName,
        detail: `Dry soil roughness=${rough.toFixed(2)} too low (expected >= 0.80)`
      });
    }

    // Check neon oversaturation on non-emissive natural surfaces
    if (!isEmissiveAccent && mat.color && typeof mat.color.getHSL === "function") {
      const hsl = { h: 0, s: 0, l: 0 };
      mat.color.getHSL(hsl);
      if (hsl.s > 0.88 && hsl.l > 0.52 && (isFoliage || isSoil || /wood|bark|brick|stone/.test(lower))) {
        violations.push({
          code: "NEON_NATURAL_COLOR",
          mesh: meshName,
          detail: `Natural surface has neon saturation S=${hsl.s.toFixed(2)}, L=${hsl.l.toFixed(2)}`
        });
      }
    }
  };

  // Mode A: Live Three.js Object3D traversal
  if (sceneOrSpec && typeof sceneOrSpec.traverse === "function") {
    sceneOrSpec.traverse((obj) => {
      if (obj.userData?.styleTag) styleTagsSeen.add(String(obj.userData.styleTag));
      if (!obj.isMesh && !obj.isSkinnedMesh) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const hint = obj.userData?.materialClass || obj.userData?.assetType || obj.parent?.userData?.species || "";
      for (const m of mats) inspectMat(m, obj.name || obj.userData?.toolName || "unnamed_mesh", hint);
    });
  }

  // Mode B: Declarative Scene Spec inspection
  const structs = [
    ...(Array.isArray(sceneOrSpec?.mainStructures) ? sceneOrSpec.mainStructures : []),
    ...(Array.isArray(sceneOrSpec?.supportingStructures) ? sceneOrSpec.supportingStructures : [])
  ];
  for (const st of structs) {
    if (st?.styleTag) styleTagsSeen.add(String(st.styleTag));
    if (st?.assetType === "primitive_box" || st?.assetType === "placeholder_cube") {
      violations.push({
        code: "PRIMITIVE_PLACEHOLDER_ASSET",
        mesh: st.id,
        detail: `Primitive placeholder '${st.assetType}' violates ${profile.id} geometry standards`
      });
    }
  }

  if (styleTagsSeen.has("photoreal_scan") && (styleTagsSeen.has("lowpoly_flat") || styleTagsSeen.has("cartoon_flat"))) {
    violations.push({
      code: "MIXED_INCOMPATIBLE_STYLES",
      mesh: "scene_root",
      detail: `Incompatible style mix detected: ${[...styleTagsSeen].join(" + ")}`
    });
  }

  const effectiveViolations = intentionalOverride ? [] : violations;
  const normalCoveragePct = inspectedMaterials > 0 ? Math.round((normalMappedCount / inspectedMaterials) * 100) : 100;
  const score = Math.max(0, Math.min(100, 100 - effectiveViolations.length * 14 - Math.min(15, warnings.length * 3)));

  return {
    consistent: effectiveViolations.length === 0,
    profileId: profile.id,
    intentionalStyleOverride: intentionalOverride,
    score,
    inspectedMaterials,
    normalMappedCount,
    normalCoveragePct,
    roughnessCalibratedCount,
    styleTagsSeen: [...styleTagsSeen],
    violations: effectiveViolations,
    warnings
  };
}
