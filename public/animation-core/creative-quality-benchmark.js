// MaouEdu Post-Phase-6 — 10 Creative Scenarios + 10 Natural Action Scenarios Benchmark Suite
// Validates Creative World Intelligence, Spatial Validation, Semantic Asset Registry,
// 10-stage Natural Action Lifecycle, Progressive Construction, Living Animal Simulation,
// Feedback Memory Governance, and Generalization to Unseen Prompts!

import { planCreativeSceneSpecification } from "./creative-world-intelligence.js";
import { validateAssetInventoryAgainstRegistry } from "./semantic-asset-registry.js";
import { evaluateNaturalActionFrame, ACTION_LIFECYCLE_STAGES } from "./natural-action-director.js";
import { CreativeFeedbackMemory, getHonestAiTrainingAudit } from "./creative-feedback-memory.js";

export const CREATIVE_BENCHMARK_SCENARIOS = Object.freeze([
  {
    id: "c01_koi_pond",
    title: "1. Koi Pond & Biological Filter",
    prompt: "Kolam ikan koi dengan sistem filtrasi biologis menara filter tetes dan air terjun batu",
    expectedCategory: "koi_pond",
    artDirection: "realistic_educational_diorama",
    cameraShot: "wide_establishing"
  },
  {
    id: "c02_chicken_farm",
    title: "2. Educational Chicken Farm",
    prompt: "Peternakan ayam edukatif dengan kandang kayu, pagar, tempat pakan, dispenser air, dan kotak telur jerami",
    expectedCategory: "chicken_farm",
    artDirection: "premium_stylized_3d",
    cameraShot: "wide_establishing"
  },
  {
    id: "c03_treehouse",
    title: "3. Supported Forest Treehouse",
    prompt: "Rumah pohon kayu kokoh dengan balok penopang miring, pagar, tangga dari tanah, jembatan tali, dan lentera",
    expectedCategory: "treehouse",
    artDirection: "premium_stylized_3d",
    cameraShot: "wide_establishing"
  },
  {
    id: "c04_modern_school",
    title: "4. Modern School Campus",
    prompt: "Sekolah modern bertingkat dengan plaza bendera, bangku belajar, dan pepohonan kampus",
    expectedCategory: "modern_school",
    artDirection: "premium_stylized_3d",
    cameraShot: "wide_establishing"
  },
  {
    id: "c05_science_lab",
    title: "5. Science Chemistry Lab",
    prompt: "Laboratorium sains kimia dengan meja eksperimen, perangkat distilasi kaca uap, dan monitor panel",
    expectedCategory: "science_lab",
    artDirection: "semi_realistic_3d",
    cameraShot: "medium_shot"
  },
  {
    id: "c06_forest_ecosystem",
    title: "6. Tropical Forest Ecosystem",
    prompt: "Ekosistem hutan tropis alami dengan pohon kanopi raksasa, sungai berbatu, dan ikan sungai",
    expectedCategory: "forest_ecosystem",
    artDirection: "premium_stylized_3d",
    cameraShot: "wide_establishing"
  },
  {
    id: "c07_aquarium",
    title: "7. Panoramic Glass Aquarium",
    prompt: "Akuarium kaca panoramik edukasi dengan lampu LED, tanaman air, pipa sump, dan ikan koi",
    expectedCategory: "aquarium",
    artDirection: "semi_realistic_3d",
    cameraShot: "medium_shot"
  },
  {
    id: "c08_small_village",
    title: "8. Nusantara Small Village",
    prompt: "Desa Nusantara kecil dengan rumah kayu atap genteng, sumur batu komunitas, pagar, dan ayam kampung",
    expectedCategory: "small_village",
    artDirection: "premium_stylized_3d",
    cameraShot: "wide_establishing"
  },
  {
    id: "c09_mechanical_factory",
    title: "9. Mechanical Gear Factory",
    prompt: "Pabrik mekanis otomatis dengan conveyor ban berjalan, turbin roda gigi berputar, dan ketel uap",
    expectedCategory: "mechanical_factory",
    artDirection: "semi_realistic_3d",
    cameraShot: "wide_establishing"
  },
  {
    id: "c10_unseen_geothermal_observatory",
    title: "10. UNSEEN: Geothermal Observatory",
    prompt: "Observatorium rumah kaca hidroponik panas bumi bioluminesensi dengan kubah kaca, turbin uap, aliran air dan ikan",
    expectedCategory: "novel_synthesized_world",
    artDirection: "semi_realistic_3d",
    cameraShot: "wide_establishing",
    isUnseenGeneralizationTest: true
  }
]);

export const ACTION_BENCHMARK_SCENARIOS = Object.freeze([
  {
    id: "a01_dig_pond_basin",
    title: "A1. Shovel Digging Pond Pit",
    prompt: "Cara membuat dan membangun kolam ikan koi dari nol sampai jadi",
    progressiveConstruction: true,
    stageIndex: 0,
    action: "dig_pond_basin",
    cameraShot: "side_inspection"
  },
  {
    id: "a02_lay_brick_wall",
    title: "A2. Laying Brick Courses",
    prompt: "Cara membuat dan membangun kolam ikan koi dari nol sampai jadi",
    progressiveConstruction: true,
    stageIndex: 1,
    action: "lay_brick_wall",
    cameraShot: "side_inspection"
  },
  {
    id: "a03_install_filter_pipes",
    title: "A3. Installing Trickle Filter",
    prompt: "Cara membuat dan membangun kolam ikan koi dari nol sampai jadi",
    progressiveConstruction: true,
    stageIndex: 2,
    action: "install_filter_pipes",
    cameraShot: "medium_shot"
  },
  {
    id: "a04_fill_pond_water",
    title: "A4. Filling Clear Pond Water",
    prompt: "Cara membuat dan membangun kolam ikan koi dari nol sampai jadi",
    progressiveConstruction: true,
    stageIndex: 3,
    action: "fill_pond_water",
    cameraShot: "medium_shot"
  },
  {
    id: "a05_transfer_koi_net",
    title: "A5. Net Koi Release (Zero Teleport)",
    prompt: "Cara membuat dan membangun kolam ikan koi dari nol sampai jadi",
    progressiveConstruction: true,
    stageIndex: 4,
    action: "transfer_koi_net",
    cameraShot: "side_inspection"
  },
  {
    id: "a06_living_koi_swimming",
    title: "A6. Living Undulating Koi Pond",
    prompt: "Cara membuat dan membangun kolam ikan koi dari nol sampai jadi",
    progressiveConstruction: true,
    stageIndex: 5,
    action: "inspect_and_feed_koi",
    cameraShot: "wide_establishing"
  },
  {
    id: "a07_chicken_feeding",
    title: "A7. Pouring Chicken Feed & Pecking",
    prompt: "Peternakan ayam edukatif dengan kandang kayu, tempat pakan, dan ayam mematuk",
    progressiveConstruction: false,
    stageIndex: 1,
    action: "pour_chicken_feed",
    cameraShot: "medium_shot"
  },
  {
    id: "a08_chicken_scratching",
    title: "A8. Chickens Scratching & Roosting",
    prompt: "Peternakan ayam edukatif dengan kandang kayu, tempat pakan, dan ayam bertengger",
    progressiveConstruction: false,
    stageIndex: 2,
    action: "inspect_egg_nest",
    cameraShot: "wide_establishing"
  },
  {
    id: "a09_treehouse_construction",
    title: "A9. Treehouse Timber Assembly",
    prompt: "Bangun rumah pohon kayu bertahap dengan penopang miring, dinding, atap dan tangga",
    progressiveConstruction: true,
    stageIndex: 1,
    action: "assemble_wooden_beams",
    cameraShot: "wide_establishing"
  },
  {
    id: "a10_unseen_novel_construction",
    title: "A10. UNSEEN: Build Geothermal Dome",
    prompt: "Bangun observatorium rumah kaca hidroponik panas bumi bioluminesensi dengan kubah kaca dan pipa uap",
    progressiveConstruction: true,
    stageIndex: 1,
    action: "assemble_wooden_beams",
    cameraShot: "wide_establishing",
    isUnseenGeneralizationTest: true
  }
]);

/**
 * Pure deterministic Node/Browser audit covering all 10 Creative Specs,
 * Semantic Asset Registry resolution, 10-Stage Action Lifecycle coverage,
 * Feedback Memory approval/retrieval/rollback/JSONL export, and Honest AI Training Audit.
 */
export function runDeterministicCreativePlanningAudit() {
  const creativeResults = [];
  for (const sc of CREATIVE_BENCHMARK_SCENARIOS) {
    const spec = planCreativeSceneSpecification(sc.prompt, { artDirection: sc.artDirection });
    const regCheck = validateAssetInventoryAgainstRegistry(spec);
    creativeResults.push({
      id: sc.id,
      title: sc.title,
      category: spec.concept.environmentCategory,
      matchedExpectedCategory: spec.concept.environmentCategory === sc.expectedCategory,
      isSynthesizedNovel: spec.concept.isSynthesizedNovel,
      artDirection: spec.artDirection.id,
      validationPassed: spec.validation.valid,
      completenessScore: spec.validation.semanticCompletenessScore,
      allAssetsRegistered: regCheck.allRegistered,
      missingAssets: regCheck.missingAssetTypes,
      structureCount: spec.mainStructures.length + spec.supportingStructures.length,
      livingEntityCount: spec.livingEntities.length
    });
  }

  // Verify ALL 10 canonical Action Lifecycle stages fire cleanly across a dig cycle
  const stagesHit = new Set();
  const koiSpec = planCreativeSceneSpecification("Bangun kolam ikan koi dari nol", { forceConstructionSequence: true });
  for (let i = 0; i <= 60; i++) {
    const frame = evaluateNaturalActionFrame({
      actionType: "dig_pond_basin",
      stageProgress: i / 60,
      tSec: i * 0.05,
      spec: koiSpec
    });
    stagesHit.add(frame.lifecycleStage);
  }

  // Verify Creative Feedback Memory governance: unapproved rejected, approved stored, retrieval works, rollback works, JSONL valid!
  const mem = new CreativeFeedbackMemory({ storage: null });
  const unapprovedRes = mem.recordApprovedCreativeExample({
    projectId: "audit_proj",
    requestPrompt: "Kolam ikan koi",
    sceneSpec: koiSpec,
    approved: false
  });
  const approvedRes = mem.recordApprovedCreativeExample({
    projectId: "audit_proj",
    requestPrompt: "Kolam ikan koi taman",
    sceneSpec: koiSpec,
    qcReport: { passed: true, overallScore: 96 },
    approved: true,
    approvedBy: "studio_director",
    corrections: {
      artDirection: "semi_realistic_3d",
      addedStructures: [{ id: "extra_lantern", assetType: "zen_stone_lantern", pos: [1.65, 0, 1.25], size: [0.32, 0.65, 0.32], role: "garden_accent" }],
      notes: "Prefer warm semi-realistic garden finish with second stone lantern."
    }
  });
  const retrieved = mem.retrieveCreativeCorrectionsForPrompt("kolam ikan koi baru", "koi_pond", { projectId: "audit_proj" });
  const replanned = planCreativeSceneSpecification("Kolam ikan koi baru", { retrievedCorrections: retrieved });
  const jsonlOut = mem.exportApprovedTrainingJsonl();
  const rollbackRes = mem.rollbackToVersion(0);

  const allCreativeOk = creativeResults.every(
    (r) => r.matchedExpectedCategory && r.validationPassed && r.allAssetsRegistered && r.completenessScore >= 90
  );
  const allLifecycleOk = ACTION_LIFECYCLE_STAGES.every((st) => stagesHit.has(st));
  const memoryGovernanceOk =
    unapprovedRes.stored === false &&
    approvedRes.stored === true &&
    retrieved.length === 1 &&
    replanned.artDirection.id === "semi_realistic_3d" &&
    replanned.supportingStructures.some((s) => s.id === "extra_lantern") &&
    jsonlOut.recordCount === 1 &&
    rollbackRes.remainingCount === 0;

  return {
    passed: allCreativeOk && allLifecycleOk && memoryGovernanceOk,
    creativeScenarioCount: creativeResults.length,
    allCreativeOk,
    allLifecycleStagesObserved: Array.from(stagesHit),
    allLifecycleOk,
    memoryGovernanceOk,
    honestTrainingAudit: getHonestAiTrainingAudit(),
    creativeResults
  };
}
