// MaouEdu Post-Phase-6 — Semantic 3D Asset Registry
// Declares typed semantic metadata for every architectural structure, prop, handheld tool,
// and living creature instantiated by procedural-world-builder.js and controlled by
// natural-action-director.js / construction-sequence-engine.js / environment-behavior-engine.js.
// Ensures no untyped raw primitive placeholders are used as finished assets.

export const SEMANTIC_ASSET_REGISTRY = Object.freeze({
  // =========================================================================
  // 0. BOTANICAL RICE FIELD & AGRICULTURAL INFRASTRUCTURE
  // =========================================================================
  botanical_rice_paddy_terrace: Object.freeze({
    assetType: "botanical_rice_paddy_terrace",
    category: "agricultural_environment",
    label: "Terraced Wet-Mud Rice Paddy with Multi-Tiller Botanical Clumps",
    defaultDimensions: [2.25, 0.95, 4.6],
    materials: ["wet_paddy_mud", "reflective_water", "botanical_rice_foliage", "golden_grain_panicles"],
    collision: { shape: "crop_terrace", walkableInterior: false },
    anchorPoints: { base: [0, 0, 0], heroInspectPlant: [-0.82, 0.35, -0.66] },
    interactionPoints: { inspectStandPos: [-0.14, 0, -0.58] },
    animationCapabilities: ["wind_foliage_sway", "pest_cluster_toggle", "predator_insects", "water_level_rise"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),
  irrigation_sluice_gate: Object.freeze({
    assetType: "irrigation_sluice_gate",
    category: "agricultural_infrastructure",
    label: "Timber & Stone Irrigation Sluice Gate with Forged Iron Handle",
    defaultDimensions: [0.96, 0.92, 0.42],
    materials: ["canal_stone", "weathered_cedar_plank", "forged_iron", "reflective_water"],
    collision: { shape: "aabb", walkableInterior: false },
    anchorPoints: { base: [0, 0, 0], liftHandle: [0.76, 0.50, -0.55] },
    interactionPoints: { operateStandPos: [0.32, 0, -0.45] },
    animationCapabilities: ["vertical_gate_lift", "irrigation_water_surge"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),
  prepared_soil_amendment_bed: Object.freeze({
    assetType: "prepared_soil_amendment_bed",
    category: "agricultural_terrain",
    label: "Prepared Wet Soil Testing & Seedling Transplanting Bed",
    defaultDimensions: [0.95, 0.12, 0.95],
    materials: ["wet_paddy_mud", "dolomite_mineral_dust"],
    collision: { shape: "ground_patch" },
    anchorPoints: { base: [0, 0, 0], soilContactSurface: [-0.78, -0.01, 0.52] },
    interactionPoints: { workStandPos: [-0.18, 0, 0.52] },
    animationCapabilities: ["dolomite_coating_progress", "seedling_planting_slots"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),
  saung_sawah_shelter: Object.freeze({
    assetType: "saung_sawah_shelter",
    category: "rural_architecture",
    label: "Traditional Elevated Bamboo & Thatch Saung Sawah Shelter",
    defaultDimensions: [1.55, 1.78, 1.25],
    materials: ["woven_bamboo", "thatch_roof", "natural_timber_slats"],
    collision: { shape: "aabb" },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["static_architecture"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),
  curved_coconut_palm_grove: Object.freeze({
    assetType: "curved_coconut_palm_grove",
    category: "foliage",
    label: "Segmented Curved Coconut Palms with Arched Pinnate Fronds",
    defaultDimensions: [3.2, 2.8, 1.2],
    materials: ["palm_bark", "botanical_palm_fronds"],
    collision: { shape: "backdrop" },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["wind_foliage_sway"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  // =========================================================================
  // 1. KOI POND & AQUATIC ARCHITECTURE
  // =========================================================================
  koi_pond_cutaway_basin: Object.freeze({
    assetType: "koi_pond_cutaway_basin",
    category: "water_architecture",
    label: "Cutaway Brick-Lined Koi Pond Basin",
    defaultDimensions: [2.55, 0.85, 1.85],
    materials: ["terracotta_brick", "cement_plaster", "river_pebbles", "translucent_water", "wet_soil"],
    collision: { shape: "hollow_basin", rimThickness: 0.14, walkableInterior: false },
    anchorPoints: {
      base: [0, 0, 0],
      waterSurfaceFull: [0, -0.06, 0],
      inletPipe: [-1.18, 0.12, -0.22],
      overflowPipe: [1.18, -0.04, -0.35],
      digCenter: [0.10, -0.38, 0.10],
      soilMound: [1.55, 0.0, -0.78]
    },
    interactionPoints: {
      digWorkPos: [1.46, 0.0, 0.25],
      brickWorkPos: [1.42, 0.0, 0.28],
      netReleasePos: [1.38, 0.0, 0.32],
      feedSpot: [0.35, -0.06, 0.28]
    },
    animationCapabilities: ["progressive_pit_excavation", "progressive_brick_courses", "water_level_fill", "surface_ripples"],
    artDirectionSupport: ["realistic_educational_diorama", "semi_realistic_3d", "premium_stylized_3d"]
  }),

  trickle_filter_tower: Object.freeze({
    assetType: "trickle_filter_tower",
    category: "filtration_equipment",
    label: "Multi-Tier Biological Trickle Filter Tower",
    defaultDimensions: [0.72, 1.35, 0.58],
    materials: ["cobalt_polymer", "galvanized_steel", "bio_ceramic_media", "translucent_water"],
    collision: { shape: "aabb", walkableInterior: false },
    anchorPoints: { base: [0, 0, 0], topInlet: [0, 1.24, 0], bottomOutlet: [0.36, 0.18, 0] },
    interactionPoints: { installWorkPos: [-1.05, 0.0, 0.35] },
    animationCapabilities: ["progressive_tier_assembly", "falling_water_droplets", "bio_media_aeration"],
    artDirectionSupport: ["realistic_educational_diorama", "semi_realistic_3d", "premium_stylized_3d"]
  }),

  timber_viewing_deck: Object.freeze({
    assetType: "timber_viewing_deck",
    category: "walkable_platform",
    label: "Slatted Cedar Pond Viewing Deck",
    defaultDimensions: [1.05, 0.16, 1.65],
    materials: ["weathered_cedar_plank", "dark_timber_joist"],
    collision: { shape: "walkable_deck", topSurfaceY: 0.14 },
    anchorPoints: { base: [0, 0, 0], topCenter: [0, 0.14, 0] },
    interactionPoints: { standSpot: [0, 0.14, 0] },
    animationCapabilities: ["static_support"],
    artDirectionSupport: ["realistic_educational_diorama", "semi_realistic_3d", "premium_stylized_3d"]
  }),

  courtyard_brick_house: Object.freeze({
    assetType: "courtyard_brick_house",
    category: "architectural_backdrop",
    label: "Garden Courtyard Brick House & Terracotta Roof",
    defaultDimensions: [4.8, 2.25, 0.55],
    materials: ["stucco_plaster", "terracotta_brick", "clay_roof_tile", "framed_glass", "timber_trim"],
    collision: { shape: "aabb", walkableInterior: false },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["warm_window_glow"],
    artDirectionSupport: ["realistic_educational_diorama", "semi_realistic_3d", "premium_stylized_3d"]
  }),

  waterfall_stone_cascade: Object.freeze({
    assetType: "waterfall_stone_cascade",
    category: "natural_water_feature",
    label: "Stacked Slate Waterfall Cascade",
    defaultDimensions: [0.68, 0.92, 0.65],
    materials: ["mossy_slate_stone", "foam_water_sheet"],
    collision: { shape: "aabb", walkableInterior: false },
    anchorPoints: { base: [0, 0, 0], spoutLip: [0.28, 0.58, 0.12] },
    interactionPoints: {},
    animationCapabilities: ["waterfall_flow_stream", "splash_mist"],
    artDirectionSupport: ["realistic_educational_diorama", "semi_realistic_3d", "premium_stylized_3d"]
  }),

  pvc_filter_piping: Object.freeze({
    assetType: "pvc_filter_piping",
    category: "plumbing_infrastructure",
    label: "Elbow-Jointed PVC Circulation Piping & Valves",
    defaultDimensions: [0.9, 0.6, 0.4],
    materials: ["industrial_pvc_grey", "crimson_valve_wheel", "brass_coupling"],
    collision: { shape: "non_blocking_detail" },
    anchorPoints: { base: [0, 0, 0], valveCenter: [0.15, 0.34, 0.08] },
    interactionPoints: { wrenchPoint: [0.15, 0.34, 0.16] },
    animationCapabilities: ["progressive_pipe_connection", "valve_turn"],
    artDirectionSupport: ["realistic_educational_diorama", "semi_realistic_3d", "premium_stylized_3d"]
  }),

  zen_stone_lantern: Object.freeze({
    assetType: "zen_stone_lantern",
    category: "garden_prop",
    label: "Carved Granite Toro Garden Lantern",
    defaultDimensions: [0.34, 0.68, 0.34],
    materials: ["carved_granite", "warm_lantern_core"],
    collision: { shape: "cylinder", radius: 0.18 },
    anchorPoints: { base: [0, 0, 0], lampCenter: [0, 0.46, 0] },
    interactionPoints: {},
    animationCapabilities: ["warm_candle_flicker"],
    artDirectionSupport: ["realistic_educational_diorama", "semi_realistic_3d", "premium_stylized_3d"]
  }),

  japanese_bamboo_grove: Object.freeze({
    assetType: "japanese_bamboo_grove",
    category: "foliage",
    label: "Segmented Green Bamboo Culm Cluster",
    defaultDimensions: [0.75, 2.0, 0.65],
    materials: ["segmented_bamboo", "emerald_leaf_clusters"],
    collision: { shape: "cylinder", radius: 0.36 },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["wind_foliage_sway"],
    artDirectionSupport: ["realistic_educational_diorama", "semi_realistic_3d", "premium_stylized_3d"]
  }),

  aquatic_lily_and_reeds: Object.freeze({
    assetType: "aquatic_lily_and_reeds",
    category: "aquatic_flora",
    label: "Water Lily Pads, Lotus Blossoms & Swaying Reeds",
    defaultDimensions: [1.2, 0.45, 0.9],
    materials: ["wax_lily_leaf", "pink_lotus_petal", "marsh_reed_stalk"],
    collision: { shape: "non_blocking_detail" },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["water_bob", "aquatic_plant_sway"],
    artDirectionSupport: ["realistic_educational_diorama", "semi_realistic_3d", "premium_stylized_3d"]
  }),

  // =========================================================================
  // 2. CHICKEN FARM & RURAL ARCHITECTURE
  // =========================================================================
  wooden_chicken_coop: Object.freeze({
    assetType: "wooden_chicken_coop",
    category: "farm_architecture",
    label: "Slatted Timber Chicken Coop with Ramp & Nesting Door",
    defaultDimensions: [1.75, 1.65, 1.35],
    materials: ["painted_barn_wood", "natural_timber_slats", "corrugated_roof_terracotta", "wire_mesh"],
    collision: { shape: "aabb", walkableInterior: false },
    anchorPoints: { base: [0, 0, 0], rampBottom: [0.42, 0, 0.78], doorway: [0.42, 0.38, 0.56] },
    interactionPoints: { inspectPos: [0.65, 0, 1.05] },
    animationCapabilities: ["static_architecture"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  farm_grain_feeder: Object.freeze({
    assetType: "farm_grain_feeder",
    category: "farm_equipment",
    label: "Galvanized Poultry Grain Trough & Corn Pile",
    defaultDimensions: [0.68, 0.32, 0.34],
    materials: ["galvanized_steel", "golden_corn_grain", "crimson_cap"],
    collision: { shape: "aabb", walkableInterior: false },
    anchorPoints: { base: [0, 0, 0], pourTarget: [0, 0.24, 0] },
    interactionPoints: { peckPerimeterRadius: 0.42, pourStandPos: [0.22, 0, 0.42] },
    animationCapabilities: ["grain_fill_level", "falling_grain_particles"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  poultry_water_dispenser: Object.freeze({
    assetType: "poultry_water_dispenser",
    category: "farm_equipment",
    label: "Bell-Jar Poultry Waterer with Rim Basin",
    defaultDimensions: [0.36, 0.42, 0.36],
    materials: ["translucent_water", "crimson_polymer", "white_polymer"],
    collision: { shape: "cylinder", radius: 0.20 },
    anchorPoints: { base: [0, 0, 0], drinkRimY: 0.08 },
    interactionPoints: { drinkPerimeterRadius: 0.32 },
    animationCapabilities: ["water_shimmer"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  wooden_farm_fence_perimeter: Object.freeze({
    assetType: "wooden_farm_fence_perimeter",
    category: "enclosure_structure",
    label: "Post-and-Rail Wooden Perimeter Fence with Front Gate",
    defaultDimensions: [4.8, 0.78, 3.8],
    materials: ["weathered_cedar_plank", "iron_latch"],
    collision: { shape: "perimeter_wall" },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["static_enclosure"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  straw_nest_with_eggs: Object.freeze({
    assetType: "straw_nest_with_eggs",
    category: "farm_prop",
    label: "Wooden Nest Box with Golden Straw & Fresh Eggs",
    defaultDimensions: [0.62, 0.22, 0.52],
    materials: ["natural_timber_slats", "golden_straw", "warm_eggshell"],
    collision: { shape: "aabb" },
    anchorPoints: { base: [0, 0, 0], eggCluster: [0, 0.14, 0] },
    interactionPoints: { inspectPos: [0.35, 0, 0.45] },
    animationCapabilities: ["static_prop"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  wooden_roosting_perch: Object.freeze({
    assetType: "wooden_roosting_perch",
    category: "farm_prop",
    label: "A-Frame Timber Chicken Roosting Perch",
    defaultDimensions: [0.95, 0.55, 0.42],
    materials: ["natural_timber_slats", "dark_timber_joist"],
    collision: { shape: "aabb" },
    anchorPoints: { base: [0, 0, 0], perchBarTop: [0, 0.42, 0] },
    interactionPoints: { perchSpot: [0, 0.42, 0] },
    animationCapabilities: ["static_support"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  farm_feed_shed: Object.freeze({
    assetType: "farm_feed_shed",
    category: "farm_architecture",
    label: "Timber Feed & Grain Storage Shed",
    defaultDimensions: [1.25, 1.65, 1.15],
    materials: ["painted_barn_wood", "corrugated_roof_terracotta", "iron_latch"],
    collision: { shape: "aabb" },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["static_architecture"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  stacked_hay_bales: Object.freeze({
    assetType: "stacked_hay_bales",
    category: "farm_prop",
    label: "Twine-Bound Stacked Hay Bales",
    defaultDimensions: [0.85, 0.58, 0.62],
    materials: ["golden_straw", "hemp_rope"],
    collision: { shape: "aabb" },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["static_prop"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  stylized_farm_oak_trees: Object.freeze({
    assetType: "stylized_farm_oak_trees",
    category: "foliage",
    label: "Layered Crown Shade Oak Tree",
    defaultDimensions: [1.2, 2.4, 1.1],
    materials: ["rough_oak_bark", "layered_leaf_canopy"],
    collision: { shape: "cylinder", radius: 0.24 },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["wind_foliage_sway"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  // =========================================================================
  // 3. TREEHOUSE & FOREST ARCHITECTURE
  // =========================================================================
  giant_supporting_oak_tree: Object.freeze({
    assetType: "giant_supporting_oak_tree",
    category: "structural_nature",
    label: "Gnarled Giant Supporting Oak Tree with Buttress Roots & Branches",
    defaultDimensions: [2.6, 4.4, 2.4],
    materials: ["rough_oak_bark", "layered_leaf_canopy", "forest_moss"],
    collision: { shape: "cylinder", radius: 0.42 },
    anchorPoints: { base: [0, 0, 0], platformSupportY: 1.42, mainCrotch: [0, 1.38, 0] },
    interactionPoints: {},
    animationCapabilities: ["wind_foliage_sway", "branch_flex"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  supported_wooden_treehouse: Object.freeze({
    assetType: "supported_wooden_treehouse",
    category: "elevated_architecture",
    label: "Knee-Braced Wooden Treehouse Cabin with Railings, Windows & Shingled Roof",
    defaultDimensions: [2.15, 1.55, 1.85],
    materials: ["weathered_cedar_plank", "dark_timber_joist", "shingled_wood_roof", "warm_window_glass"],
    collision: { shape: "elevated_platform", deckY: 1.42 },
    anchorPoints: { base: [0, 0, 0], ladderDock: [0.58, 0, 0.90], bridgeAnchor: [-1.05, 0, 0.05] },
    interactionPoints: { hammerBeamPos: [0.45, 0, 0.92] },
    animationCapabilities: ["progressive_cabin_assembly", "warm_window_glow"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  grounded_wooden_ladder: Object.freeze({
    assetType: "grounded_wooden_ladder",
    category: "vertical_access",
    label: "Grounded Timber Access Ladder",
    defaultDimensions: [0.46, 1.48, 0.22],
    materials: ["natural_timber_slats", "dark_timber_joist"],
    collision: { shape: "climbable" },
    anchorPoints: { base: [0, 0, 0], topHook: [0, 1.42, -0.14] },
    interactionPoints: { climbStartPos: [0, 0, 0.32] },
    animationCapabilities: ["progressive_ladder_placement"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  suspension_rope_bridge: Object.freeze({
    assetType: "suspension_rope_bridge",
    category: "elevated_walkway",
    label: "Catenary Plank & Hemp-Rope Suspension Bridge",
    defaultDimensions: [1.45, 0.55, 0.62],
    materials: ["weathered_cedar_plank", "hemp_rope"],
    collision: { shape: "walkable_bridge" },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["rope_bridge_wind_oscillation"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  swaying_warm_lantern: Object.freeze({
    assetType: "swaying_warm_lantern",
    category: "lighting_prop",
    label: "Hanging Iron & Amber Glass Cabin Lantern",
    defaultDimensions: [0.18, 0.34, 0.18],
    materials: ["forged_iron", "warm_lantern_core"],
    collision: { shape: "non_blocking_detail" },
    anchorPoints: { hookTop: [0, 0.18, 0] },
    interactionPoints: {},
    animationCapabilities: ["hanging_lantern_swing", "warm_candle_flicker"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  surrounding_pine_forest: Object.freeze({
    assetType: "surrounding_pine_forest",
    category: "foliage",
    label: "Multi-Tier Pine & Conifer Forest Backdrop",
    defaultDimensions: [5.4, 3.6, 1.6],
    materials: ["rough_oak_bark", "pine_needle_tiers"],
    collision: { shape: "backdrop" },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["wind_foliage_sway"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  mossy_forest_boulders: Object.freeze({
    assetType: "mossy_forest_boulders",
    category: "terrain_detail",
    label: "Faceted Moss-Capped Forest Boulders & Ferns",
    defaultDimensions: [1.1, 0.45, 0.85],
    materials: ["mossy_slate_stone", "forest_moss", "emerald_leaf_clusters"],
    collision: { shape: "aabb" },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["wind_foliage_sway"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  // =========================================================================
  // 4. GENERALIZED WORLDS (SCHOOL, LAB, FOREST, AQUARIUM, VILLAGE, FACTORY, NOVEL)
  // =========================================================================
  modern_school_building: Object.freeze({
    assetType: "modern_school_building",
    category: "civic_architecture",
    label: "Two-Story Modern Educational School Campus",
    defaultDimensions: [3.6, 2.2, 1.45],
    materials: ["stucco_plaster", "terracotta_brick", "framed_glass", "crimson_accent_trim"],
    collision: { shape: "aabb" },
    anchorPoints: { base: [0, 0, 0], entrance: [0, 0, 0.75] },
    interactionPoints: {},
    animationCapabilities: ["clock_tick"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  campus_flagpole_plaza: Object.freeze({
    assetType: "campus_flagpole_plaza",
    category: "civic_prop",
    label: "Stepped Stone Flagpole Pedestal with Waving Pennant",
    defaultDimensions: [0.55, 2.5, 0.55],
    materials: ["carved_granite", "galvanized_steel", "crimson_fabric"],
    collision: { shape: "cylinder", radius: 0.28 },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["flag_wind_wave"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  campus_study_benches: Object.freeze({
    assetType: "campus_study_benches",
    category: "civic_prop",
    label: "Slatted Timber & Cast-Iron Study Bench Set",
    defaultDimensions: [1.1, 0.55, 0.65],
    materials: ["weathered_cedar_plank", "forged_iron"],
    collision: { shape: "aabb" },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["static_prop"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  science_experiment_bench: Object.freeze({
    assetType: "science_experiment_bench",
    category: "laboratory_furniture",
    label: "Epoxy-Topped Laboratory Experiment Workbench",
    defaultDimensions: [2.6, 0.92, 1.1],
    materials: ["slate_epoxy_top", "brushed_steel", "cobalt_polymer"],
    collision: { shape: "aabb" },
    anchorPoints: { base: [0, 0, 0], topSurface: [0, 0.92, 0] },
    interactionPoints: { workStandPos: [0, 0, 0.76] },
    animationCapabilities: ["static_furniture"],
    artDirectionSupport: ["semi_realistic_3d", "realistic_educational_diorama", "premium_stylized_3d"]
  }),

  chemistry_distillation_rig: Object.freeze({
    assetType: "chemistry_distillation_rig",
    category: "scientific_apparatus",
    label: "Glass Distillation Flasks, Condenser Coil & Retort Stand",
    defaultDimensions: [1.2, 0.85, 0.55],
    materials: ["borosilicate_glass", "glowing_cyan_reagent", "brushed_steel", "amber_reagent"],
    collision: { shape: "aabb" },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["lab_vapor_steam", "liquid_bubbling"],
    artDirectionSupport: ["semi_realistic_3d", "realistic_educational_diorama", "premium_stylized_3d"]
  }),

  laboratory_console_wall: Object.freeze({
    assetType: "laboratory_console_wall",
    category: "architectural_backdrop",
    label: "Backlit Telemetry Console & Instrument Wall",
    defaultDimensions: [4.6, 2.4, 0.4],
    materials: ["dark_slate_panel", "emissive_telemetry_screen", "brushed_steel"],
    collision: { shape: "aabb" },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["screen_pulse"],
    artDirectionSupport: ["semi_realistic_3d", "realistic_educational_diorama", "premium_stylized_3d"]
  }),

  natural_forest_stream: Object.freeze({
    assetType: "natural_forest_stream",
    category: "water_architecture",
    label: "Pebble-Bedded Forest Stream with Mossy Banks",
    defaultDimensions: [1.65, 0.45, 3.6],
    materials: ["river_pebbles", "translucent_water", "mossy_slate_stone"],
    collision: { shape: "water_channel" },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["water_ripple_propagation"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  panoramic_glass_aquarium: Object.freeze({
    assetType: "panoramic_glass_aquarium",
    category: "water_architecture",
    label: "Cabinet-Mounted Panoramic Glass Aquarium with LED Canopy",
    defaultDimensions: [2.6, 1.75, 1.15],
    materials: ["dark_slate_panel", "borosilicate_glass", "translucent_water", "river_pebbles"],
    collision: { shape: "aabb" },
    anchorPoints: { base: [0, 0, 0], tankInteriorCenter: [0, 1.24, 0] },
    interactionPoints: {},
    animationCapabilities: ["aquarium_bubbles", "water_ripple_propagation"],
    artDirectionSupport: ["semi_realistic_3d", "realistic_educational_diorama", "premium_stylized_3d"]
  }),

  village_timber_cottage: Object.freeze({
    assetType: "village_timber_cottage",
    category: "residential_architecture",
    label: "Nusantara Timber & Terracotta Roof Village Cottage",
    defaultDimensions: [1.85, 1.85, 1.45],
    materials: ["stucco_plaster", "weathered_cedar_plank", "clay_roof_tile", "warm_window_glass"],
    collision: { shape: "aabb" },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["chimney_smoke_wisps", "warm_window_glow"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  stone_village_well: Object.freeze({
    assetType: "stone_village_well",
    category: "civic_prop",
    label: "Cobblestone Community Well with Timber Roof & Bucket Crank",
    defaultDimensions: [0.78, 1.25, 0.78],
    materials: ["carved_granite", "weathered_cedar_plank", "clay_roof_tile", "hemp_rope"],
    collision: { shape: "cylinder", radius: 0.42 },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["static_prop"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  industrial_conveyor_assembly: Object.freeze({
    assetType: "industrial_conveyor_assembly",
    category: "industrial_machinery",
    label: "Motorized Roller Conveyor Belt & Assembly Crates",
    defaultDimensions: [3.2, 0.92, 0.95],
    materials: ["brushed_steel", "rubber_belt", "safety_amber_trim"],
    collision: { shape: "aabb" },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["conveyor_motion"],
    artDirectionSupport: ["semi_realistic_3d", "realistic_educational_diorama", "premium_stylized_3d"]
  }),

  mechanical_gear_drive: Object.freeze({
    assetType: "mechanical_gear_drive",
    category: "industrial_machinery",
    label: "Interlocking Toothed Brass & Steel Gear Turbine Assembly",
    defaultDimensions: [1.15, 1.55, 0.95],
    materials: ["brushed_steel", "machined_brass", "forged_iron"],
    collision: { shape: "aabb" },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["mechanical_gear_rotation"],
    artDirectionSupport: ["semi_realistic_3d", "realistic_educational_diorama", "premium_stylized_3d"]
  }),

  industrial_thermal_boiler: Object.freeze({
    assetType: "industrial_thermal_boiler",
    category: "energy_machinery",
    label: "Riveted Copper & Steel Geothermal Steam Boiler",
    defaultDimensions: [0.95, 1.75, 0.95],
    materials: ["brushed_steel", "machined_brass", "emissive_amber_core"],
    collision: { shape: "cylinder", radius: 0.48 },
    anchorPoints: { base: [0, 0, 0], ventTop: [0, 1.72, 0] },
    interactionPoints: {},
    animationCapabilities: ["industrial_steam_vent", "progressive_unit_install"],
    artDirectionSupport: ["semi_realistic_3d", "realistic_educational_diorama", "premium_stylized_3d"]
  }),

  geodesic_glass_observatory: Object.freeze({
    assetType: "geodesic_glass_observatory",
    category: "novel_architecture",
    label: "Geodesic Glass & Steel Botanical Observatory Dome with Bioluminescent Core",
    defaultDimensions: [2.5, 2.05, 2.1],
    materials: ["brushed_steel", "borosilicate_glass", "bioluminescent_cyan", "mossy_slate_stone"],
    collision: { shape: "cylinder", radius: 1.08 },
    anchorPoints: { base: [0, 0, 0], coreCenter: [0, 0.65, 0] },
    interactionPoints: { workPos: [0.0, 0.0, 1.25] },
    animationCapabilities: ["progressive_dome_assembly", "bioluminescent_glow_pulse"],
    artDirectionSupport: ["semi_realistic_3d", "premium_stylized_3d", "realistic_educational_diorama"]
  }),

  solar_array_tower: Object.freeze({
    assetType: "solar_array_tower",
    category: "energy_machinery",
    label: "Dual-Axis Photovoltaic Solar Array Tower",
    defaultDimensions: [1.05, 1.75, 0.95],
    materials: ["brushed_steel", "photovoltaic_indigo", "machined_brass"],
    collision: { shape: "cylinder", radius: 0.45 },
    anchorPoints: { base: [0, 0, 0] },
    interactionPoints: {},
    animationCapabilities: ["solar_panel_track", "progressive_unit_install"],
    artDirectionSupport: ["semi_realistic_3d", "premium_stylized_3d", "realistic_educational_diorama"]
  }),

  // =========================================================================
  // 5. HANDHELD TOOLS & INTERACTIVE PROPS (EXACT GRIP METADATA)
  // =========================================================================
  tool_shovel: Object.freeze({
    assetType: "tool_shovel",
    category: "handheld_tool",
    label: "Hardwood-Shaft Forged Steel Digging Shovel",
    defaultDimensions: [0.22, 1.18, 0.08],
    materials: ["natural_timber_slats", "forged_iron"],
    collision: { shape: "non_blocking_tool" },
    gripPoints: { rightHandLocal: [0, 0.24, 0], leftHandLocal: [0, -0.18, 0], bladeTipLocal: [0, -0.62, 0] },
    animationCapabilities: ["two_hand_dig_arc"],
    artDirectionSupport: ["realistic_educational_diorama", "semi_realistic_3d", "premium_stylized_3d"]
  }),

  tool_brick: Object.freeze({
    assetType: "tool_brick",
    category: "handheld_tool",
    label: "Red Clay Masonry Brick",
    defaultDimensions: [0.22, 0.08, 0.11],
    materials: ["terracotta_brick"],
    collision: { shape: "non_blocking_tool" },
    gripPoints: { rightHandLocal: [0, 0, 0] },
    animationCapabilities: ["pick_place_course"],
    artDirectionSupport: ["realistic_educational_diorama", "semi_realistic_3d", "premium_stylized_3d"]
  }),

  tool_pipe_wrench: Object.freeze({
    assetType: "tool_pipe_wrench",
    category: "handheld_tool",
    label: "Heavy Forged Pipe Wrench",
    defaultDimensions: [0.09, 0.36, 0.04],
    materials: ["crimson_accent_trim", "forged_iron"],
    collision: { shape: "non_blocking_tool" },
    gripPoints: { rightHandLocal: [0, -0.10, 0] },
    animationCapabilities: ["torque_tighten"],
    artDirectionSupport: ["realistic_educational_diorama", "semi_realistic_3d", "premium_stylized_3d"]
  }),

  tool_fish_net: Object.freeze({
    assetType: "tool_fish_net",
    category: "handheld_tool",
    label: "Long-Handled Koi Transfer Scoop Net",
    defaultDimensions: [0.28, 1.24, 0.28],
    materials: ["galvanized_steel", "cobalt_mesh"],
    collision: { shape: "non_blocking_tool" },
    gripPoints: { rightHandLocal: [0, 0.26, 0], leftHandLocal: [0, -0.12, 0], netBasketLocal: [0, -0.64, 0.06] },
    animationCapabilities: ["gentle_water_release"],
    artDirectionSupport: ["realistic_educational_diorama", "semi_realistic_3d", "premium_stylized_3d"]
  }),

  tool_feed_scoop: Object.freeze({
    assetType: "tool_feed_scoop",
    category: "handheld_tool",
    label: "Metal Grain Feed Scoop with Corn Kernels",
    defaultDimensions: [0.16, 0.22, 0.24],
    materials: ["galvanized_steel", "golden_corn_grain"],
    collision: { shape: "non_blocking_tool" },
    gripPoints: { rightHandLocal: [0, 0, -0.09] },
    animationCapabilities: ["pour_grain_arc"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  tool_hammer: Object.freeze({
    assetType: "tool_hammer",
    category: "handheld_tool",
    label: "Carpenter Claw Hammer",
    defaultDimensions: [0.14, 0.34, 0.05],
    materials: ["natural_timber_slats", "forged_iron"],
    collision: { shape: "non_blocking_tool" },
    gripPoints: { rightHandLocal: [0, -0.11, 0] },
    animationCapabilities: ["strike_beam_arc"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  }),

  // =========================================================================
  // 6. ARTICULATED LIVING CREATURES
  // =========================================================================
  koi_fish: Object.freeze({
    assetType: "koi_fish",
    category: "living_creature",
    label: "Multi-Segment Articulated Ornamental Koi Fish",
    defaultDimensions: [0.10, 0.09, 0.32],
    materials: ["koi_calico_scales", "translucent_fin_membrane"],
    collision: { shape: "capsule", radius: 0.06 },
    anchorPoints: { head: [0, 0, 0.14], midBody: [0, 0, 0], tailBase: [0, 0, -0.12] },
    animationCapabilities: ["multi_segment_spine_undulation", "pectoral_fin_flutter", "boids_steering_avoidance", "feeding_gather"],
    artDirectionSupport: ["realistic_educational_diorama", "semi_realistic_3d", "premium_stylized_3d"]
  }),

  chicken: Object.freeze({
    assetType: "chicken",
    category: "living_creature",
    label: "Articulated Domestic Farm Chicken (Head/Neck/Wings/Legs/Tail)",
    defaultDimensions: [0.22, 0.34, 0.34],
    materials: ["plumage_feathers", "crimson_comb", "golden_beak"],
    collision: { shape: "capsule", radius: 0.14 },
    anchorPoints: { base: [0, 0, 0], beakTip: [0, 0.25, 0.19] },
    animationCapabilities: ["alternating_leg_walk", "head_bob_peck", "soil_scratch", "wing_rustle", "roost_perch"],
    artDirectionSupport: ["premium_stylized_3d", "semi_realistic_3d", "realistic_educational_diorama"]
  })
});

export function getSemanticAssetDefinition(assetType) {
  return SEMANTIC_ASSET_REGISTRY[String(assetType || "")] || null;
}

export function listSemanticAssetsByCategory(category) {
  return Object.values(SEMANTIC_ASSET_REGISTRY).filter((a) => !category || a.category === category);
}

/**
 * Verifies every structure & entity inside a validated Scene Specification resolves to a registered
 * semantic asset definition (zero raw untyped fallback boxes).
 */
export function validateAssetInventoryAgainstRegistry(sceneSpec) {
  const structures = [
    ...(sceneSpec?.mainStructures || []),
    ...(sceneSpec?.supportingStructures || [])
  ];
  const entities = sceneSpec?.livingEntities || [];
  const missing = [];
  const resolved = [];

  for (const s of structures) {
    const def = getSemanticAssetDefinition(s.assetType);
    if (!def) missing.push(s.assetType);
    else resolved.push({ id: s.id, assetType: s.assetType, category: def.category, materials: def.materials });
  }
  for (const e of entities) {
    const def = getSemanticAssetDefinition(e.species);
    if (!def) missing.push(e.species);
    else resolved.push({ id: e.id, assetType: e.species, category: def.category, materials: def.materials });
  }

  return {
    allRegistered: missing.length === 0,
    totalCount: structures.length + entities.length,
    resolvedCount: resolved.length,
    missingAssetTypes: missing,
    resolved
  };
}
