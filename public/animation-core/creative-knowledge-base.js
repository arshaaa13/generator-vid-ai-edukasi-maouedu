// MaouEdu Post-Phase-6 — Creative Knowledge Base & Semantic Environment Grammar
// Provides reusable domain blueprints, art direction profiles, spatial construction constraints,
// material palettes, animal/environment activity recipes, and compositional generalization grammar
// so MaouEdu can design coherent 3D worlds for BOTH benchmark domains AND unseen novel requests!

import { PREMIUM_ART_DIRECTION_PROFILES } from "./art-direction-system.js";

export const ART_DIRECTION_PROFILES = PREMIUM_ART_DIRECTION_PROFILES;

// Reusable Spatial Construction Constraints enforced by scene-specification-engine.js
export const SPATIAL_CONSTRUCTION_RULES = Object.freeze([
  { id: "grounded_foundation", desc: "All non-elevated structures must rest on terrain surface without floating." },
  { id: "supported_elevation", desc: "Elevated platforms (treehouse, mezzanine, deck) MUST bind to supporting trunk or angled beams." },
  { id: "ladder_access_reach", desc: "Ladders and stairs must span continuously from ground Y to elevated platform entrance." },
  { id: "perimeter_railings", desc: "Elevated walkable platforms require perimeter railings along exposed boundaries." },
  { id: "water_basin_containment", desc: "Water surfaces must sit inside a stone/brick/glass containment basin below rim height." },
  { id: "walkable_character_clearance", desc: "Character spawn and locomotion waypoints must remain outside solid structure AABBs." },
  { id: "coherent_scale_ratio", desc: "Prop and animal scales must stay anatomically proportional to the 1.56m humanoid actor." }
]);

// Rich reusable domain blueprints (3 primary benchmarks + 6 diverse general domains!)
export const CREATIVE_ENVIRONMENT_BLUEPRINTS = Object.freeze({
  rice_field: {
    category: "rice_field",
    label: "Sawah Padi Edukatif, Irigasi & Pengendalian Hama",
    artDirection: "premium_stylized_3d",
    terrain: { type: "terraced_rice_paddy", size: [6.4, 0.78, 5.4], soilDepth: 0.68, grassColor: "#527d32", soilColor: "#5c3821" },
    lightingMood: "morning_farm",
    supportsConstructionSequence: true,
    mainStructures: [
      { id: "paddy_terrace_left", assetType: "botanical_rice_paddy_terrace", pos: [-1.68, 0.0, -0.15], size: [2.25, 0.95, 4.6], role: "crop_cultivation" },
      { id: "irrigation_sluice", assetType: "irrigation_sluice_gate", pos: [0.98, 0.0, -0.58], size: [0.96, 0.92, 0.42], role: "water_management" },
      { id: "soil_test_zone", assetType: "prepared_soil_amendment_bed", pos: [-0.78, 0.0, 0.52], size: [0.95, 0.12, 0.95], role: "soil_testing" }
    ],
    supportingStructures: [
      { id: "saung_shelter", assetType: "saung_sawah_shelter", pos: [-1.95, 0.0, -2.25], size: [1.55, 1.78, 1.25], role: "rural_shelter" },
      { id: "curved_palms", assetType: "curved_coconut_palm_grove", pos: [0.0, 0.0, -2.5], size: [3.2, 2.8, 1.2], role: "tropical_backdrop" }
    ],
    livingEntities: [
      { id: "minapadi_fish_1", species: "koi_fish", variant: "kohaku_red_white", pos: [0.98, -0.18, 0.85], bounds: { minX: 0.72, maxX: 1.24, minY: -0.25, maxY: -0.13, minZ: -1.8, maxZ: 1.7 } },
      { id: "minapadi_fish_2", species: "koi_fish", variant: "yamabuki_gold", pos: [0.98, -0.18, 0.12], bounds: { minX: 0.72, maxX: 1.24, minY: -0.25, maxY: -0.13, minZ: -1.8, maxZ: 1.7 } },
      { id: "minapadi_fish_3", species: "koi_fish", variant: "river_trout", pos: [0.98, -0.18, -0.60], bounds: { minX: 0.72, maxX: 1.24, minY: -0.25, maxY: -0.13, minZ: -1.8, maxZ: 1.7 } }
    ],
    environmentalActivities: ["wind_foliage_sway", "water_ripple_propagation", "koi_school_swimming", "irrigation_flow"],
    characterPlacement: { spawnPos: [0.05, 0.0, 1.15], workPos: [-0.08, 0.0, 0.55], facingYaw: -Math.PI * 0.42 },
    cameraPlan: [
      { shot: "wide_establishing", movement: "pan_reveal", focus: "paddy_terrace_left", purpose: "Establish terraced rice field & irrigation canal" },
      { shot: "side_interaction", movement: "dolly_in", focus: "soil_test_zone", purpose: "Show hand gripping soil pH meter contacting wet soil" },
      { shot: "hand_tool_closeup", movement: "controlled_zoom", focus: "irrigation_sluice", purpose: "Show hand lifting sluice handle & rising water flow" },
      { shot: "medium_action", movement: "tracking_follow", focus: "paddy_terrace_left", purpose: "Show natural pest control, seedling planting & watering" },
      { shot: "orbit_inspect", movement: "orbit_showcase", focus: "paddy_terrace_left", purpose: "Final cinematic reveal of thriving golden rice terraces" }
    ]
  },

  koi_pond: {
    category: "koi_pond",
    label: "Kolam Ikan Koi & Filtrasi Biologis",
    artDirection: "realistic_educational_diorama",
    terrain: { type: "cutaway_garden_lawn", size: [5.4, 1.45, 4.2], soilDepth: 1.35, grassColor: "#6da34d", soilColor: "#6f472b" },
    lightingMood: "day_garden",
    supportsConstructionSequence: true,
    mainStructures: [
      { id: "pond_basin", assetType: "koi_pond_cutaway_basin", pos: [0.0, 0.0, 0.25], size: [2.55, 0.85, 1.85], role: "water_containment" },
      { id: "trickle_filter", assetType: "trickle_filter_tower", pos: [-1.72, 0.0, -0.35], size: [0.72, 1.35, 0.58], role: "water_filtration" },
      { id: "viewing_deck", assetType: "timber_viewing_deck", pos: [1.75, 0.0, 0.35], size: [1.05, 0.16, 1.65], role: "character_platform" }
    ],
    supportingStructures: [
      { id: "garden_wall", assetType: "courtyard_brick_house", pos: [0.0, 0.0, -1.78], size: [4.8, 2.25, 0.55], role: "architectural_backdrop" },
      { id: "waterfall_rock", assetType: "waterfall_stone_cascade", pos: [-1.18, 0.0, -0.32], size: [0.68, 0.92, 0.65], role: "aeration_waterfall" },
      { id: "pond_piping", assetType: "pvc_filter_piping", pos: [-1.35, 0.18, 0.05], size: [0.9, 0.6, 0.4], role: "plumbing_circulation" },
      { id: "garden_lamp_l", assetType: "zen_stone_lantern", pos: [-1.85, 0.0, 1.25], size: [0.34, 0.68, 0.34], role: "garden_accent" },
      { id: "bamboo_clump", assetType: "japanese_bamboo_grove", pos: [1.95, 0.0, -1.05], size: [0.75, 2.0, 0.65], role: "foliage_framing" },
      { id: "pond_reeds", assetType: "aquatic_lily_and_reeds", pos: [0.62, 0.02, -0.35], size: [1.2, 0.45, 0.9], role: "aquatic_flora" }
    ],
    livingEntities: [
      { id: "koi_kohaku_1", species: "koi_fish", variant: "kohaku_red_white", pos: [-0.45, -0.28, 0.15], bounds: { minX: -0.95, maxX: 0.95, minY: -0.58, maxY: -0.14, minZ: -0.45, maxZ: 0.92 } },
      { id: "koi_sanke_2", species: "koi_fish", variant: "sanke_tricolor", pos: [0.35, -0.36, 0.42], bounds: { minX: -0.95, maxX: 0.95, minY: -0.58, maxY: -0.14, minZ: -0.45, maxZ: 0.92 } },
      { id: "koi_yamabuki_3", species: "koi_fish", variant: "yamabuki_gold", pos: [0.05, -0.42, -0.05], bounds: { minX: -0.95, maxX: 0.95, minY: -0.58, maxY: -0.14, minZ: -0.45, maxZ: 0.92 } },
      { id: "koi_showa_4", species: "koi_fish", variant: "showa_obsidian_red", pos: [-0.20, -0.24, 0.62], bounds: { minX: -0.95, maxX: 0.95, minY: -0.58, maxY: -0.14, minZ: -0.45, maxZ: 0.92 } }
    ],
    environmentalActivities: ["koi_school_swimming", "water_ripple_propagation", "waterfall_flow", "trickle_filter_droplets", "aquatic_plant_sway"],
    characterPlacement: { spawnPos: [1.58, 0.0, 0.45], workPos: [1.46, 0.0, 0.25], facingYaw: -Math.PI * 0.55 },
    cameraPlan: [
      { shot: "wide_establishing", movement: "pan_reveal", focus: "pond_basin", purpose: "Establish garden courtyard & pond area" },
      { shot: "side_inspection", movement: "dolly_in", focus: "character_work", purpose: "Show digging, brick lining & piping clearly" },
      { shot: "closeup_drama", movement: "controlled_zoom", focus: "trickle_filter", purpose: "Explain biological filter droplets & circulation" },
      { shot: "orbit_inspect", movement: "orbit_showcase", focus: "pond_basin", purpose: "Reveal swimming koi & living pond ecosystem" }
    ]
  },

  chicken_farm: {
    category: "chicken_farm",
    label: "Peternakan Ayam Edukatif & Biosekuriti",
    artDirection: "premium_stylized_3d",
    terrain: { type: "farm_meadow_yard", size: [5.8, 0.7, 4.6], soilDepth: 0.55, grassColor: "#78a942", soilColor: "#8b643b" },
    lightingMood: "morning_farm",
    supportsConstructionSequence: false,
    mainStructures: [
      { id: "chicken_coop", assetType: "wooden_chicken_coop", pos: [-1.35, 0.0, -0.85], size: [1.75, 1.65, 1.35], role: "shelter_nesting" },
      { id: "feeder_station", assetType: "farm_grain_feeder", pos: [0.35, 0.0, 0.55], size: [0.68, 0.32, 0.34], role: "feeding_zone" },
      { id: "water_dispenser", assetType: "poultry_water_dispenser", pos: [1.05, 0.0, 0.25], size: [0.36, 0.42, 0.36], role: "hydration_zone" }
    ],
    supportingStructures: [
      { id: "farm_fence", assetType: "wooden_farm_fence_perimeter", pos: [0.0, 0.0, 0.0], size: [4.8, 0.78, 3.8], role: "enclosure_boundary" },
      { id: "nesting_straw", assetType: "straw_nest_with_eggs", pos: [-0.82, 0.0, -0.08], size: [0.62, 0.22, 0.52], role: "egg_laying_area" },
      { id: "roost_perch", assetType: "wooden_roosting_perch", pos: [-1.45, 0.0, 0.65], size: [0.95, 0.55, 0.42], role: "roosting_area" },
      { id: "storage_shed", assetType: "farm_feed_shed", pos: [1.85, 0.0, -1.15], size: [1.25, 1.65, 1.15], role: "feed_storage" },
      { id: "hay_bales", assetType: "stacked_hay_bales", pos: [1.72, 0.0, 0.85], size: [0.85, 0.58, 0.62], role: "bedding_supply" },
      { id: "farm_trees", assetType: "stylized_farm_oak_trees", pos: [0.25, 0.0, -1.75], size: [1.2, 2.4, 1.1], role: "shade_canopy" }
    ],
    livingEntities: [
      { id: "hen_white_1", species: "chicken", variant: "white_leghorn", pos: [0.12, 0.0, 0.72], targetFeeder: [0.35, 0.0, 0.55], coopPos: [-1.15, 0.0, -0.35], bounds: { minX: -2.0, maxX: 1.9, minZ: -1.3, maxZ: 1.45 } },
      { id: "hen_brown_2", species: "chicken", variant: "rhode_island_red", pos: [0.85, 0.0, 0.45], targetFeeder: [1.05, 0.0, 0.25], coopPos: [-1.15, 0.0, -0.35], bounds: { minX: -2.0, maxX: 1.9, minZ: -1.3, maxZ: 1.45 } },
      { id: "rooster_3", species: "chicken", variant: "kampung_rooster", pos: [-0.55, 0.0, 0.52], targetFeeder: [0.35, 0.0, 0.55], coopPos: [-1.15, 0.0, -0.35], bounds: { minX: -2.0, maxX: 1.9, minZ: -1.3, maxZ: 1.45 } },
      { id: "hen_perch_4", species: "chicken", variant: "golden_buff", pos: [-1.45, 0.42, 0.65], perched: true, bounds: { minX: -2.0, maxX: 1.9, minZ: -1.3, maxZ: 1.45 } }
    ],
    environmentalActivities: ["chicken_pecking_and_scratching", "chicken_feeding_drinking", "grass_wind_sway", "floating_farm_dust_motes"],
    characterPlacement: { spawnPos: [0.95, 0.0, 1.18], workPos: [0.55, 0.0, 0.92], facingYaw: -0.45 },
    cameraPlan: [
      { shot: "wide_establishing", movement: "pan_reveal", focus: "chicken_coop", purpose: "Establish functional farm layout" },
      { shot: "medium_shot", movement: "dolly_in", focus: "feeder_station", purpose: "Show chickens pecking, scratching & feeding" },
      { shot: "closeup_drama", movement: "controlled_zoom", focus: "nesting_straw", purpose: "Detail nesting boxes & egg collection" },
      { shot: "orbit_inspect", movement: "orbit_showcase", focus: "chicken_coop", purpose: "Connect coop, flock & farmer care" }
    ]
  },

  treehouse: {
    category: "treehouse",
    label: "Rumah Pohon Konstruksi Kayu & Hutan",
    artDirection: "premium_stylized_3d",
    terrain: { type: "forest_clearing", size: [6.0, 0.7, 4.8], soilDepth: 0.55, grassColor: "#4f8a43", soilColor: "#5c4028" },
    lightingMood: "sunlit_forest",
    supportsConstructionSequence: true,
    mainStructures: [
      { id: "giant_oak", assetType: "giant_supporting_oak_tree", pos: [0.0, 0.0, -0.35], size: [2.6, 4.4, 2.4], role: "primary_structural_support" },
      { id: "treehouse_cabin", assetType: "supported_wooden_treehouse", pos: [0.0, 1.42, -0.18], size: [2.15, 1.55, 1.85], supportedBy: "giant_oak", role: "elevated_habitat" },
      { id: "access_ladder", assetType: "grounded_wooden_ladder", pos: [0.58, 0.0, 0.72], targetY: 1.42, size: [0.46, 1.48, 0.22], role: "vertical_access" }
    ],
    supportingStructures: [
      { id: "rope_bridge", assetType: "suspension_rope_bridge", pos: [-1.62, 1.42, -0.12], size: [1.45, 0.55, 0.62], supportedBy: "giant_oak", role: "secondary_walkway" },
      { id: "hanging_lantern", assetType: "swaying_warm_lantern", pos: [0.92, 2.25, 0.65], size: [0.18, 0.34, 0.18], role: "warm_accent_light" },
      { id: "forest_backdrop", assetType: "surrounding_pine_forest", pos: [0.0, 0.0, -1.85], size: [5.4, 3.6, 1.6], role: "forest_enclosure" },
      { id: "mossy_rocks", assetType: "mossy_forest_boulders", pos: [-1.45, 0.0, 0.95], size: [1.1, 0.45, 0.85], role: "ground_detail" }
    ],
    livingEntities: [],
    environmentalActivities: ["wind_foliage_sway", "rope_bridge_wind_oscillation", "hanging_lantern_swing", "dappled_forest_light_motes"],
    characterPlacement: { spawnPos: [0.95, 0.0, 1.25], workPos: [0.58, 0.0, 0.96], facingYaw: -0.32 },
    cameraPlan: [
      { shot: "wide_establishing", movement: "tilt_up", focus: "giant_oak", purpose: "Establish giant tree & forest canopy" },
      { shot: "side_inspection", movement: "dolly_in", focus: "treehouse_cabin", purpose: "Inspect structural knee-braces & platform beams" },
      { shot: "medium_shot", movement: "tracking_follow", focus: "access_ladder", purpose: "Show ladder access & cabin entry" },
      { shot: "orbit_inspect", movement: "orbit_showcase", focus: "treehouse_cabin", purpose: "Reveal cozy treehouse, swaying rope bridge & foliage" }
    ]
  },

  modern_school: {
    category: "modern_school",
    label: "Sekolah Modern & Ruang Belajar Interaktif",
    artDirection: "premium_stylized_3d",
    terrain: { type: "campus_courtyard", size: [5.8, 0.6, 4.4], grassColor: "#65a34e", soilColor: "#64748b" },
    lightingMood: "day_campus",
    mainStructures: [
      { id: "school_building", assetType: "modern_school_building", pos: [0.0, 0.0, -0.95], size: [3.6, 2.2, 1.45], role: "educational_building" },
      { id: "flagpole_plaza", assetType: "campus_flagpole_plaza", pos: [-1.55, 0.0, 0.65], size: [0.55, 2.5, 0.55], role: "landmark" }
    ],
    supportingStructures: [
      { id: "courtyard_benches", assetType: "campus_study_benches", pos: [1.35, 0.0, 0.72], size: [1.1, 0.55, 0.65], role: "student_seating" },
      { id: "campus_trees", assetType: "stylized_farm_oak_trees", pos: [2.05, 0.0, -0.35], size: [1.0, 2.2, 1.0], role: "campus_greenery" }
    ],
    livingEntities: [],
    environmentalActivities: ["flag_wind_wave", "wind_foliage_sway"],
    characterPlacement: { spawnPos: [-0.35, 0.0, 0.85], workPos: [0.15, 0.0, 0.65], facingYaw: 0.12 },
    cameraPlan: [
      { shot: "wide_establishing", movement: "pan_reveal", focus: "school_building", purpose: "Establish school courtyard" },
      { shot: "medium_shot", movement: "dolly_in", focus: "character_work", purpose: "Explain school architecture & learning spaces" }
    ]
  },

  science_lab: {
    category: "science_lab",
    label: "Laboratorium Sains & Eksperimen Presisi",
    artDirection: "semi_realistic_3d",
    terrain: { type: "lab_tile_floor", size: [5.4, 0.5, 4.2], grassColor: "#64748b", soilColor: "#334155" },
    lightingMood: "studio_lab",
    mainStructures: [
      { id: "lab_bench", assetType: "science_experiment_bench", pos: [0.0, 0.0, -0.25], size: [2.6, 0.92, 1.1], role: "experiment_station" },
      { id: "glass_beaker_rig", assetType: "chemistry_distillation_rig", pos: [0.25, 0.92, -0.22], size: [1.2, 0.85, 0.55], role: "scientific_apparatus" }
    ],
    supportingStructures: [
      { id: "lab_wall", assetType: "laboratory_console_wall", pos: [0.0, 0.0, -1.65], size: [4.6, 2.4, 0.4], role: "equipment_backdrop" }
    ],
    livingEntities: [],
    environmentalActivities: ["lab_vapor_steam", "liquid_bubbling"],
    characterPlacement: { spawnPos: [-0.72, 0.0, 0.68], workPos: [-0.32, 0.0, 0.52], facingYaw: 0.35 },
    cameraPlan: [
      { shot: "wide_establishing", movement: "dolly_in", focus: "lab_bench", purpose: "Establish laboratory equipment" },
      { shot: "closeup_drama", movement: "controlled_zoom", focus: "glass_beaker_rig", purpose: "Inspect reaction flasks & thermal steam" }
    ]
  },

  forest_ecosystem: {
    category: "forest_ecosystem",
    label: "Ekosistem Hutan Tropis & Sungai Alami",
    artDirection: "premium_stylized_3d",
    terrain: { type: "forest_stream_valley", size: [6.0, 0.8, 4.8], grassColor: "#3f7d3a", soilColor: "#4e3620" },
    lightingMood: "sunlit_forest",
    mainStructures: [
      { id: "canopy_tree_main", assetType: "giant_supporting_oak_tree", pos: [-1.15, 0.0, -0.65], size: [2.2, 4.0, 2.0], role: "canopy_producer" },
      { id: "forest_stream", assetType: "natural_forest_stream", pos: [0.55, 0.0, 0.25], size: [1.65, 0.45, 3.6], role: "freshwater_corridor" }
    ],
    supportingStructures: [
      { id: "pine_cluster", assetType: "surrounding_pine_forest", pos: [0.45, 0.0, -1.75], size: [5.2, 3.4, 1.4], role: "ecosystem_canopy" },
      { id: "moss_boulders", assetType: "mossy_forest_boulders", pos: [-0.35, 0.0, 0.65], size: [1.1, 0.48, 0.9], role: "mineral_habitat" }
    ],
    livingEntities: [
      { id: "stream_fish_1", species: "koi_fish", variant: "river_trout", pos: [0.55, 0.06, 0.10], bounds: { minX: 0.15, maxX: 0.95, minY: 0.04, maxY: 0.08, minZ: -1.0, maxZ: 1.2 } }
    ],
    environmentalActivities: ["wind_foliage_sway", "water_ripple_propagation", "dappled_forest_light_motes"],
    characterPlacement: { spawnPos: [-0.85, 0.0, 1.05], workPos: [-0.42, 0.0, 0.78], facingYaw: 0.55 },
    cameraPlan: [
      { shot: "wide_establishing", movement: "pan_reveal", focus: "forest_stream", purpose: "Establish forest ecosystem layers" },
      { shot: "orbit_inspect", movement: "orbit_showcase", focus: "canopy_tree_main", purpose: "Connect flora, stream & wildlife" }
    ]
  },

  aquarium: {
    category: "aquarium",
    label: "Akuarium Edukasi Kaca & Filtrasi Sump",
    artDirection: "semi_realistic_3d",
    terrain: { type: "studio_showroom_floor", size: [5.4, 0.5, 4.2], grassColor: "#475569", soilColor: "#1e293b" },
    lightingMood: "aquarium_glow",
    mainStructures: [
      { id: "glass_aquarium", assetType: "panoramic_glass_aquarium", pos: [0.0, 0.0, -0.15], size: [2.6, 1.75, 1.15], role: "aquatic_exhibit" },
      { id: "aquatic_flora", assetType: "aquatic_lily_and_reeds", pos: [-0.55, 0.85, -0.15], size: [1.1, 0.55, 0.6], role: "aquascape" }
    ],
    supportingStructures: [
      { id: "sump_pipes", assetType: "pvc_filter_piping", pos: [1.45, 0.25, -0.15], size: [0.65, 0.95, 0.55], role: "filtration_loop" }
    ],
    livingEntities: [
      { id: "aq_fish_1", species: "koi_fish", variant: "kohaku_red_white", pos: [-0.45, 1.25, -0.12], bounds: { minX: -1.05, maxX: 1.05, minY: 0.92, maxY: 1.52, minZ: -0.52, maxZ: 0.22 } },
      { id: "aq_fish_2", species: "koi_fish", variant: "yamabuki_gold", pos: [0.42, 1.15, -0.18], bounds: { minX: -1.05, maxX: 1.05, minY: 0.92, maxY: 1.52, minZ: -0.52, maxZ: 0.22 } }
    ],
    environmentalActivities: ["koi_school_swimming", "water_ripple_propagation", "aquarium_bubbles"],
    characterPlacement: { spawnPos: [-1.45, 0.0, 0.92], workPos: [-1.18, 0.0, 0.72], facingYaw: 0.62 },
    cameraPlan: [
      { shot: "wide_establishing", movement: "dolly_in", focus: "glass_aquarium", purpose: "Reveal illuminated panoramic tank" },
      { shot: "closeup_drama", movement: "controlled_zoom", focus: "glass_aquarium", purpose: "Inspect swimming fish & aquascape" }
    ]
  },

  small_village: {
    category: "small_village",
    label: "Desa Nusantara & Kehidupan Komunitas",
    artDirection: "premium_stylized_3d",
    terrain: { type: "village_green_path", size: [6.2, 0.65, 4.8], grassColor: "#6ea145", soilColor: "#7c5836" },
    lightingMood: "day_garden",
    mainStructures: [
      { id: "village_house_1", assetType: "village_timber_cottage", pos: [-1.35, 0.0, -0.85], size: [1.85, 1.85, 1.45], role: "residential_home" },
      { id: "village_house_2", assetType: "village_timber_cottage", pos: [1.45, 0.0, -0.95], size: [1.65, 1.72, 1.35], role: "neighbor_home" },
      { id: "village_well", assetType: "stone_village_well", pos: [0.05, 0.0, 0.35], size: [0.78, 1.25, 0.78], role: "community_water" }
    ],
    supportingStructures: [
      { id: "village_trees", assetType: "stylized_farm_oak_trees", pos: [0.0, 0.0, -1.75], size: [1.2, 2.3, 1.1], role: "shade_tree" },
      { id: "village_fence", assetType: "wooden_farm_fence_perimeter", pos: [0.0, 0.0, 0.0], size: [5.2, 0.65, 4.0], role: "yard_border" }
    ],
    livingEntities: [
      { id: "village_hen_1", species: "chicken", variant: "kampung_rooster", pos: [-0.65, 0.0, 0.82], targetFeeder: [0.05, 0.0, 0.35], coopPos: [-1.35, 0.0, -0.25], bounds: { minX: -2.0, maxX: 2.0, minZ: -0.6, maxZ: 1.5 } }
    ],
    environmentalActivities: ["chicken_pecking_and_scratching", "wind_foliage_sway", "chimney_smoke_wisps"],
    characterPlacement: { spawnPos: [0.92, 0.0, 0.95], workPos: [0.58, 0.0, 0.62], facingYaw: -0.58 },
    cameraPlan: [
      { shot: "wide_establishing", movement: "pan_reveal", focus: "village_well", purpose: "Establish village homes & path" },
      { shot: "orbit_inspect", movement: "orbit_showcase", focus: "village_well", purpose: "Show community square & daily life" }
    ]
  },

  mechanical_factory: {
    category: "mechanical_factory",
    label: "Pabrik Mekanis & Lini Produksi Otomatis",
    artDirection: "semi_realistic_3d",
    terrain: { type: "industrial_concrete_floor", size: [5.8, 0.5, 4.4], grassColor: "#64748b", soilColor: "#334155" },
    lightingMood: "industrial_warm",
    mainStructures: [
      { id: "conveyor_line", assetType: "industrial_conveyor_assembly", pos: [0.0, 0.0, 0.05], size: [3.2, 0.92, 0.95], role: "assembly_line" },
      { id: "gear_turbine", assetType: "mechanical_gear_drive", pos: [-1.45, 0.0, -0.95], size: [1.15, 1.55, 0.95], role: "power_transmission" }
    ],
    supportingStructures: [
      { id: "factory_wall", assetType: "laboratory_console_wall", pos: [0.0, 0.0, -1.72], size: [5.0, 2.5, 0.42], role: "control_wall" },
      { id: "steam_boiler", assetType: "industrial_thermal_boiler", pos: [1.58, 0.0, -0.92], size: [0.95, 1.75, 0.95], role: "thermal_power" }
    ],
    livingEntities: [],
    environmentalActivities: ["mechanical_gear_rotation", "conveyor_motion", "industrial_steam_vent"],
    characterPlacement: { spawnPos: [0.42, 0.0, 1.02], workPos: [0.15, 0.0, 0.82], facingYaw: -0.15 },
    cameraPlan: [
      { shot: "wide_establishing", movement: "pan_reveal", focus: "conveyor_line", purpose: "Establish industrial production floor" },
      { shot: "closeup_drama", movement: "controlled_zoom", focus: "gear_turbine", purpose: "Show rotating gear mechanics & steam boiler" }
    ]
  }
});

/**
 * Compositional Semantic Grammar for UNSEEN Creative Environments!
 * Decomposes arbitrary novel prompts (not present in the 9 predefined blueprints) into
 * coherent terrain, primary architecture, energy/water/flora modules, lighting, and activities.
 */
export function synthesizeNovelEnvironmentBlueprint(promptText = "") {
  const txt = String(promptText || "").toLowerCase();

  // 1. Detect biome/terrain family
  let terrainType = "cutaway_garden_lawn";
  let grassColor = "#5a8f49";
  let soilColor = "#5c4028";
  let lightingMood = "day_garden";
  let artDirection = "premium_stylized_3d";

  if (/volcan|geotherm|lava|magma|gunung berapi|panas bumi/i.test(txt)) {
    terrainType = "volcanic_basalt_terrace";
    grassColor = "#3f3f46";
    soilColor = "#27272a";
    lightingMood = "geothermal_glow";
    artDirection = "semi_realistic_3d";
  } else if (/space|planet|mars|lunar|bulan|antariksa|orbit|stasiun luar angkasa/i.test(txt)) {
    terrainType = "lunar_regolith_pad";
    grassColor = "#475569";
    soilColor = "#1e293b";
    lightingMood = "space_station";
    artDirection = "semi_realistic_3d";
  } else if (/underwater|laut|bawah laut|coral|terumbu|kelp|samudra|ocean/i.test(txt)) {
    terrainType = "seabed_reef_floor";
    grassColor = "#0e7490";
    soilColor = "#164e63";
    lightingMood = "aquarium_glow";
    artDirection = "premium_stylized_3d";
  } else if (/desert|gurun|pasir|oasis|piramida|solar/i.test(txt)) {
    terrainType = "sandstone_terrace";
    grassColor = "#d9a05b";
    soilColor = "#92400e";
    lightingMood = "morning_farm";
  } else if (/hospital|rumah sakit|klinik|medis|kitchen|dapur|kota|city/i.test(txt)) {
    terrainType = "lab_tile_floor";
    grassColor = "#cbd5e1";
    soilColor = "#475569";
    lightingMood = "studio_lab";
  }

  // 2. Compose structurally coherent main & supporting structures from semantic cues!
  const mainStructures = [];
  const supportingStructures = [];
  const livingEntities = [];
  const environmentalActivities = [];

  if (/greenhouse|rumah kaca|hidroponik|hydroponic|observator|kubah|dome|botani/i.test(txt)) {
    mainStructures.push({
      id: "glass_dome_pavilion",
      assetType: "geodesic_glass_observatory",
      pos: [0.0, 0.0, -0.25],
      size: [2.5, 2.05, 2.1],
      role: "primary_enclosure"
    });
    supportingStructures.push({
      id: "hydro_planter_racks",
      assetType: "aquatic_lily_and_reeds",
      pos: [0.0, 0.12, -0.25],
      size: [1.5, 0.55, 1.1],
      role: "botanical_cultivation"
    });
    environmentalActivities.push("wind_foliage_sway", "bioluminescent_glow_pulse");
  }
  if (/geotherm|thermal|steam|uap|energi|turbin|power|generator|pembangkit|solar/i.test(txt)) {
    mainStructures.push({
      id: "energy_core_unit",
      assetType: /solar|surya/i.test(txt) ? "solar_array_tower" : "industrial_thermal_boiler",
      pos: [-1.52, 0.0, -0.45],
      size: [1.05, 1.75, 0.95],
      role: "energy_generation"
    });
    supportingStructures.push({
      id: "conduit_pipes",
      assetType: "pvc_filter_piping",
      pos: [-0.85, 0.20, -0.35],
      size: [0.95, 0.65, 0.45],
      role: "energy_conduit"
    });
    environmentalActivities.push("industrial_steam_vent", "mechanical_gear_rotation");
  }
  if (/water|air|kolam|hydro|sungai|fountain|aquapon|ocean|laut|kelp/i.test(txt)) {
    mainStructures.push({
      id: "water_channel",
      assetType: "natural_forest_stream",
      pos: [1.28, 0.0, 0.25],
      size: [1.25, 0.35, 2.6],
      role: "water_circulation"
    });
    environmentalActivities.push("water_ripple_propagation");
  }
  if (/fish|ikan|reef|aquatic|biolum/i.test(txt)) {
    livingEntities.push({
      id: "novel_fish_1",
      species: "koi_fish",
      variant: "yamabuki_gold",
      pos: [1.28, 0.06, 0.22],
      bounds: { minX: 0.95, maxX: 1.62, minY: 0.04, maxY: 0.08, minZ: -0.75, maxZ: 1.05 }
    });
    environmentalActivities.push("koi_school_swimming");
  }
  if (/lab|riset|research|sains|kontrol|console|monitor|observ/i.test(txt)) {
    supportingStructures.push({
      id: "research_console",
      assetType: "science_experiment_bench",
      pos: [1.35, 0.0, -0.85],
      size: [1.35, 0.88, 0.72],
      role: "scientific_station"
    });
  }

  // Ensure every novel world always has a solid focal structure + architectural framing (never empty!)
  if (mainStructures.length === 0) {
    mainStructures.push({
      id: "custom_pavilion",
      assetType: "geodesic_glass_observatory",
      pos: [0.0, 0.0, -0.25],
      size: [2.2, 1.9, 1.8],
      role: "primary_landmark"
    });
  }
  if (supportingStructures.length === 0) {
    supportingStructures.push(
      { id: "env_boulders", assetType: "mossy_forest_boulders", pos: [-1.6, 0.0, 0.85], size: [1.0, 0.48, 0.82], role: "ground_detail" },
      { id: "env_lantern", assetType: "zen_stone_lantern", pos: [1.65, 0.0, 0.85], size: [0.35, 0.72, 0.35], role: "accent_lighting" }
    );
  }
  if (environmentalActivities.length === 0) {
    environmentalActivities.push("dappled_forest_light_motes", "wind_foliage_sway");
  }

  return {
    category: "novel_synthesized_world",
    label: String(promptText || "Lingkungan Kreatif Baru").trim().slice(0, 56),
    isSynthesizedNovel: true,
    artDirection,
    terrain: { type: terrainType, size: [5.8, 0.75, 4.6], soilDepth: 0.65, grassColor, soilColor },
    lightingMood,
    supportsConstructionSequence: true,
    mainStructures,
    supportingStructures,
    livingEntities,
    environmentalActivities: Array.from(new Set(environmentalActivities)),
    characterPlacement: { spawnPos: [-0.45, 0.0, 1.18], workPos: [0.0, 0.0, 0.96], facingYaw: 0.05 },
    cameraPlan: [
      { shot: "wide_establishing", movement: "pan_reveal", focus: mainStructures[0].id, purpose: "Establish novel synthesized world" },
      { shot: "medium_shot", movement: "dolly_in", focus: "character_work", purpose: "Guide viewer through core components" },
      { shot: "orbit_inspect", movement: "orbit_showcase", focus: mainStructures[0].id, purpose: "Showcase complete spatial & atmospheric unity" }
    ]
  };
}
