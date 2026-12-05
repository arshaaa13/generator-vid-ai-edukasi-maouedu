// MaouEdu Post-Phase-6 — Creative World Intelligence Engine
// Understands WHAT the user wants to create, WHY the environment exists, HOW its structures relate,
// and WHAT natural character & environmental actions should occur inside it across all 15 creative dimensions.
// Integrates with Creative Knowledge Base + Approved Feedback Memory (retrieval-augmented planning)
// and always outputs a validated Scene Specification via scene-specification-engine.js.

import {
  CREATIVE_ENVIRONMENT_BLUEPRINTS,
  ART_DIRECTION_PROFILES,
  synthesizeNovelEnvironmentBlueprint
} from "./creative-knowledge-base.js";
import { validateAndNormalizeSceneSpec } from "./scene-specification-engine.js";
import { planVisualAssetIntelligence } from "./visual-asset-intelligence.js";

/**
 * Classifies an arbitrary Indonesian/English user request into either a rich domain blueprint
 * or delegates to the compositional semantic synthesizer for genuinely unseen novel environments!
 */
export function classifyCreativeEnvironmentCategory(promptText = "") {
  const txt = String(promptText || "").toLowerCase();

  // Check unseen/novel composite science/fantasy/geothermal/space prompts FIRST so they don't get lazily hijacked!
  if (/geotherm|volcan|biolumines|hydroponic|observatory|panas bumi|kubah kaca|space station|mars|lunar|antariksa|underwater research/i.test(txt)) {
    return { category: "novel_synthesized_world", matchedBlueprint: false };
  }
  // Check explicit indoor glass aquarium BEFORE koi_pond so "akuarium ikan koi" builds an Aquarium!
  if (/\b(akuarium|aquarium|aquascape|tank kaca)\b/i.test(txt)) {
    return { category: "aquarium", matchedBlueprint: true };
  }
  if (/\b(sawah|padi|minapadi|irigasi|dolomit|wereng|rice field|rice paddy|paddy field)\b/i.test(txt)) {
    return { category: "rice_field", matchedBlueprint: true };
  }
  if (/\b(kolam|koi|arwana|ikan hias|pond|fish pond|filter tetes)\b/i.test(txt)) {
    return { category: "koi_pond", matchedBlueprint: true };
  }
  if (/\b(peternakan ayam|kandang ayam|chicken farm|chicken coop|ayam bertelur|poultry)\b/i.test(txt)) {
    return { category: "chicken_farm", matchedBlueprint: true };
  }
  if (/\b(rumah pohon|treehouse|tree house|kabin pohon)\b/i.test(txt)) {
    return { category: "treehouse", matchedBlueprint: true };
  }
  if (/\b(sekolah|school|kampus|classroom|kelas modern)\b/i.test(txt)) {
    return { category: "modern_school", matchedBlueprint: true };
  }
  if (/\b(laboratorium|science lab|lab kimia|eksperimen lab|laboratory)\b/i.test(txt)) {
    return { category: "science_lab", matchedBlueprint: true };
  }
  if (/\b(ekosistem hutan|forest ecosystem|hutan tropis|sungai hutan|woodland)\b/i.test(txt)) {
    return { category: "forest_ecosystem", matchedBlueprint: true };
  }
  if (/\b(akuarium|aquarium|aquascape|tank kaca)\b/i.test(txt)) {
    return { category: "aquarium", matchedBlueprint: true };
  }
  if (/\b(desa|village|kampung|pedesaan|sumur desa)\b/i.test(txt)) {
    return { category: "small_village", matchedBlueprint: true };
  }
  if (/\b(pabrik|factory|mekanis|conveyor|turbin|mesin industri|assembly line)\b/i.test(txt)) {
    return { category: "mechanical_factory", matchedBlueprint: true };
  }

  return { category: "novel_synthesized_world", matchedBlueprint: false };
}

/**
 * Generates a complete, validated Scene Specification analyzing all 15 creative dimensions:
 * intention, educational purpose, category, layout, main/supporting structures, character placement,
 * object relationships, physical constraints, living activities, lighting, art direction, camera,
 * animation sequence, and narrative progression.
 */
export function planCreativeSceneSpecification(promptText = "", options = {}) {
  const prompt = String(promptText || "").trim() || "Kolam ikan koi dengan sistem filtrasi biologis";
  const lower = prompt.toLowerCase();
  const { category, matchedBlueprint } = classifyCreativeEnvironmentCategory(prompt);

  const baseBlueprint = matchedBlueprint && CREATIVE_ENVIRONMENT_BLUEPRINTS[category]
    ? structuredClone(CREATIVE_ENVIRONMENT_BLUEPRINTS[category])
    : synthesizeNovelEnvironmentBlueprint(prompt);

  // Explicit art direction selection (respects user option or infers coherent profile)
  if (options.artDirection && ART_DIRECTION_PROFILES[options.artDirection]) {
    baseBlueprint.artDirection = options.artDirection;
  }

  // Apply approved retrieval-augmented feedback memory adjustments when provided!
  const retrievedCorrections = Array.isArray(options.retrievedCorrections) ? options.retrievedCorrections : [];
  for (const corr of retrievedCorrections) {
    if (corr?.artDirection && ART_DIRECTION_PROFILES[corr.artDirection]) {
      baseBlueprint.artDirection = corr.artDirection;
    }
    if (Array.isArray(corr?.addedStructures)) {
      for (const st of corr.addedStructures) {
        if (!baseBlueprint.supportingStructures.some((x) => x.id === st.id)) {
          baseBlueprint.supportingStructures.push({ ...st });
        }
      }
    }
    if (Array.isArray(corr?.removedStructureIds)) {
      const rem = new Set(corr.removedStructureIds);
      baseBlueprint.supportingStructures = baseBlueprint.supportingStructures.filter((x) => !rem.has(x.id));
    }
  }

  // Infer user intention & construction mode (does the user want to BUILD it progressively or EXPLORE it?)
  const wantsConstruction =
    /\b(buat|bikin|bangun|membangun|konstruksi|gali|pasang|cara membuat|build|construct|dig)\b/i.test(lower) ||
    Boolean(options.forceConstructionSequence);

  const userIntention = wantsConstruction
    ? "progressive_construction_education"
    : /\b(cara kerja|mekanisme|ekosistem|bagaimana|explain|how)\b/i.test(lower)
      ? "mechanism_and_ecosystem_explanation"
      : "interactive_world_showcase";

  // Build goal-driven action stages tailored to the environment & user intention!
  const motionStages = buildDomainActionStages(baseBlueprint, wantsConstruction);

  // Build coherent educational narrative beats paired to camera & motion stages
  const educationalNarrative = {
    title: baseBlueprint.label,
    intention: userIntention,
    beats: motionStages.map((st, i) => ({
      beatIndex: i,
      stageId: st.id,
      phase: i === 0 ? "HOOK" : i === motionStages.length - 1 ? "CLIMAX" : i === Math.floor(motionStages.length / 2) ? "TAPI" : "JADI",
      focusTarget: st.targetObjectId || baseBlueprint.mainStructures[0]?.id || "stage_center",
      narrationGoal: st.educationalGoal
    }))
  };

  const rawSpec = {
    ...baseBlueprint,
    supportsConstructionSequence: Boolean(baseBlueprint.supportsConstructionSequence && wantsConstruction),
    concept: {
      prompt,
      summary: `${baseBlueprint.label} — ${wantsConstruction ? "simulasi konstruksi bertahap sebab-akibat" : "diorama edukatif hidup & interaktif"}`,
      userIntention,
      educationalPurpose: `Menjelaskan struktur, interaksi fisik, dan aktivitas alami pada ${baseBlueprint.label} secara visual dan logis.`,
      environmentCategory: baseBlueprint.category,
      isSynthesizedNovel: Boolean(baseBlueprint.isSynthesizedNovel)
    },
    motionPlan: {
      isProgressiveConstruction: Boolean(baseBlueprint.supportsConstructionSequence && wantsConstruction),
      stages: motionStages
    },
    educationalNarrative
  };

  const normalized = validateAndNormalizeSceneSpec(rawSpec);
  normalized.qualityProfile = String(options.qualityProfile || "production").toLowerCase();
  normalized.visualAssetPlan = planVisualAssetIntelligence(normalized, {
    qualityProfile: normalized.qualityProfile,
    artDirectionId: normalized.artDirection?.id || "premium_stylized_3d",
    installedGlbSlotIds: options.installedGlbSlotIds || []
  });
  return normalized;
}

function buildDomainActionStages(bp, wantsConstruction) {
  if (bp.category === "rice_field") {
    return [
      { id: "rice_1_inspect_field", action: "rice_inspect_field", tool: "none", targetObjectId: "paddy_terrace_left", durationSec: 2.8, educationalGoal: "Petani berjalan menyusuri pematang dan memeriksa kondisi lahan sawah secara menyeluruh." },
      { id: "rice_2_check_soil_ph", action: "rice_check_soil_ph", tool: "soil_ph_meter", targetObjectId: "soil_test_zone", durationSec: 3.2, educationalGoal: "Menusukkan probe soil pH meter langsung ke tanah basah dan membaca tingkat keasaman (pH 5.2)." },
      { id: "rice_3_spread_dolomite", action: "rice_spread_dolomite", tool: "dolomite_scoop", targetObjectId: "soil_test_zone", durationSec: 3.2, educationalGoal: "Menaburkan kapur dolomit secara merata ke tanah asam hingga lapisan mineral melapisi tanah." },
      { id: "rice_4_manage_irrigation", action: "rice_manage_irrigation", tool: "sluice_gate_handle", targetObjectId: "irrigation_sluice", durationSec: 3.2, educationalGoal: "Menggenggam gagang pintu air irigasi dan mengangkatnya hingga air mengalir deras masuk petak sawah." },
      { id: "rice_5_inspect_growth", action: "rice_inspect_growth", tool: "magnifying_glass", targetObjectId: "paddy_terrace_left", durationSec: 2.8, educationalGoal: "Memeriksa pertumbuhan anakan padi dan bulir malai secara dekat dengan kaca pembesar." },
      { id: "rice_6_pest_problem", action: "rice_pest_problem", tool: "none", targetObjectId: "paddy_terrace_left", durationSec: 2.8, educationalGoal: "Menemukan koloni hama wereng pada pangkal batang padi dan gejala daun menguning." },
      { id: "rice_7_natural_pest_control", action: "rice_natural_pest_control", tool: "pest_sprayer", targetObjectId: "paddy_terrace_left", durationSec: 3.2, educationalGoal: "Menyemprotkan pestisida nabati alami langsung ke batang padi sehingga wereng hilang dan kumbang predator aktif." },
      { id: "rice_8_plant_seedlings", action: "rice_plant_seedlings", tool: "rice_seedling_bundle", targetObjectId: "soil_test_zone", durationSec: 3.2, educationalGoal: "Menggenggam bibit padi muda, menancapkannya ke lumpur basah, dan melepaskannya tertanam rapi." },
      { id: "rice_9_tending_watering", action: "rice_tending_watering", tool: "watering_can", targetObjectId: "soil_test_zone", durationSec: 3.0, educationalGoal: "Menyiram bibit padi baru tanam dengan gembor air hingga permukaan tanah basah segar." },
      { id: "rice_10_cinematic_reveal", action: "rice_cinematic_reveal", tool: "none", targetObjectId: "paddy_terrace_left", durationSec: 3.0, educationalGoal: "Menampilkan hasil akhir ekosistem sawah sehat: padi menguning subur, irigasi jernih, dan ikan minapadi berenang." }
    ];
  }
  if (bp.category === "koi_pond" && wantsConstruction) {
    return [
      { id: "stage_1_dig_basin", action: "dig_pond_basin", tool: "shovel", targetObjectId: "pond_basin", durationSec: 3.4, educationalGoal: "Menggali cekungan kolam secara bertahap dengan cangkul/sekop sehingga tanah terbuka dan gundukan tanah terbentuk." },
      { id: "stage_2_build_wall", action: "lay_brick_wall", tool: "brick", targetObjectId: "pond_basin", durationSec: 3.4, educationalGoal: "Menyusun batu bata dan plester dinding kolam satu per satu agar air tidak merembes dan keruh." },
      { id: "stage_3_install_filter", action: "install_filter_pipes", tool: "pipe_wrench", targetObjectId: "trickle_filter", durationSec: 3.2, educationalGoal: "Memasang menara filter tetes biologis dan menyambung pipa sirkulasi air." },
      { id: "stage_4_fill_water", action: "fill_pond_water", tool: "none", targetObjectId: "pond_basin", durationSec: 3.0, educationalGoal: "Mengalirkan air bersih dari pipa/air terjun sehingga permukaan air kolam naik perlahan dengan riak alami." },
      { id: "stage_5_transfer_koi", action: "transfer_koi_net", tool: "fish_net", targetObjectId: "pond_basin", durationSec: 3.2, educationalGoal: "Memindahkan ikan koi dengan serokan secara halus ke air kolam lalu mulai berenang bebas." },
      { id: "stage_6_living_reveal", action: "inspect_and_feed_koi", tool: "none", targetObjectId: "pond_basin", durationSec: 3.2, educationalGoal: "Menampilkan filter bekerja, air bersirkulasi jernih, dan kawanan koi berenang alami di kolam jadi." }
    ];
  }
  if (bp.category === "chicken_farm") {
    return [
      { id: "farm_1_establish", action: "walk_inspect_farm", tool: "none", targetObjectId: "chicken_coop", durationSec: 3.0, educationalGoal: "Memperkenalkan tata letak kandang, pagar, tempat pakan, dan area bersarang." },
      { id: "farm_2_feed_chickens", action: "pour_chicken_feed", tool: "feed_scoop", targetObjectId: "feeder_station", durationSec: 3.2, educationalGoal: "Menaburkan pakan ke wadah sehingga ayam berjalan mendekat, mematuk, dan mengais tanah alami." },
      { id: "farm_3_check_nest", action: "inspect_egg_nest", tool: "none", targetObjectId: "nesting_straw", durationSec: 3.0, educationalGoal: "Memeriksa kotak jerami telur, dispenser air minum, dan ayam yang bertengger di tangkringan." }
    ];
  }
  if (bp.category === "treehouse") {
    return [
      { id: "tree_1_inspect_trunk", action: "walk_inspect_structure", tool: "none", targetObjectId: "giant_oak", durationSec: 3.0, educationalGoal: "Memperkenalkan pohon besar, akar kuat, dan penopang balok miring yang menumpu dek rumah pohon." },
      { id: "tree_2_assemble_frame", action: "assemble_wooden_beams", tool: "hammer", targetObjectId: "treehouse_cabin", durationSec: 3.2, educationalGoal: "Menunjukkan sambungan dinding kayu, pagar pengaman, tangga mencapai pintu, dan atap pelindung." },
      { id: "tree_3_living_canopy", action: "inspect_elevated_cabin", tool: "none", targetObjectId: "treehouse_cabin", durationSec: 3.0, educationalGoal: "Menampilkan rumah pohon kokoh dengan dedaunan, jembatan tali, dan lentera bergoyang ditiup angin." }
    ];
  }
  if (bp.category === "novel_synthesized_world" && wantsConstruction) {
    const mainId = bp.mainStructures?.[0]?.id || "glass_dome_pavilion";
    const energyId = bp.mainStructures?.[1]?.id || mainId;
    return [
      { id: "novel_1_prepare_site", action: "dig_pond_basin", tool: "shovel", targetObjectId: mainId, durationSec: 3.0, educationalGoal: `Menyiapkan fondasi lahan dan saluran dasar untuk ${bp.label}.` },
      { id: "novel_2_assemble_frame", action: "assemble_wooden_beams", tool: "hammer", targetObjectId: mainId, durationSec: 3.2, educationalGoal: `Merakit rangka utama dan modul kubah struktural ${bp.label} secara bertahap.` },
      { id: "novel_3_connect_conduits", action: "install_filter_pipes", tool: "pipe_wrench", targetObjectId: energyId, durationSec: 3.0, educationalGoal: `Menyambung pipa energi, sirkulasi air, dan sistem kendali ${bp.label}.` },
      { id: "novel_4_activate_world", action: "celebrate_takeaway", tool: "none", targetObjectId: mainId, durationSec: 3.0, educationalGoal: `Mengaktifkan seluruh ekosistem dan menampilkan hasil utuh ${bp.label}.` }
    ];
  }
  return [
    { id: "gen_1_establish", action: "walk_inspect_structure", tool: "none", targetObjectId: bp.mainStructures?.[0]?.id || "stage_center", durationSec: 3.0, educationalGoal: `Memperkenalkan tata letak dan fungsi utama ${bp.label}.` },
    { id: "gen_2_demonstrate", action: "operate_and_explain", tool: "none", targetObjectId: bp.mainStructures?.[0]?.id || "stage_center", durationSec: 3.0, educationalGoal: `Mendemonstrasikan interaksi komponen dan aktivitas lingkungan pada ${bp.label}.` },
    { id: "gen_3_reveal", action: "celebrate_takeaway", tool: "none", targetObjectId: bp.mainStructures?.[0]?.id || "stage_center", durationSec: 2.8, educationalGoal: `Menyimpulkan keseluruhan cara kerja ${bp.label} kembali ke audiens.` }
  ];
}
