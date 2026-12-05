// MaouEdu — Visual Asset Intelligence & Quality Profile Execution Planner (Part 8 & Part 11)
// Analyzes every validated Scene Specification to determine asset importance (hero / supporting / backdrop),
// visual prominence, LOD tier, licensed external GLB vs stylized procedural PBR source, calibrated material
// profile, lighting requirements, interaction grip/anchor contracts, animation requirements, and
// rendering optimizations (instancing, frustum culling, shadow casting).

import {
  resolveArtDirectionProfile,
  resolveQualityExecutionProfile,
  resolveSceneLightingPlan
} from "./art-direction-system.js";
import { getSculptedAssetSlot } from "./sculpted-glb-asset-pipeline.js";
import { getContactSpec } from "./hand-object-contact-engine.js";

function inferPrioritySlotForAsset(asset = {}, category = "") {
  const txt = `${asset.id || ""} ${asset.assetType || ""} ${asset.species || ""} ${asset.role || ""}`.toLowerCase();
  if (/human|farmer|worker|character/.test(txt)) return "hero_humanoid_character";
  if (/hand/.test(txt)) return "articulated_hands_sculpt";
  if (/shovel|brick|wrench|net|scoop|hammer|sprayer|watering|ph_meter|magnif|seedling|tool/.test(txt)) {
    return "agricultural_tools_pack";
  }
  if (/rice|padi|seedling|crop/.test(txt) || (category === "rice_field" && /foliage|plant/.test(txt))) {
    return "botanical_rice_plants_pack";
  }
  if (/chicken|rooster|hen|poultry/.test(txt)) return "farm_chicken_models_pack";
  if (/koi|fish|arowana/.test(txt)) return "ornamental_koi_models_pack";
  if (/tree|oak|bamboo|palm|bush|grass|lily|reed|vine|forest|canopy/.test(txt)) {
    return "trees_and_vegetation_pack";
  }
  if (/treehouse|cabin|coop|house|sluice|bridge|observatory|dome|school|lab|factory|building|wall/.test(txt)) {
    return "treehouse_and_architecture_pack";
  }
  if (/filter|feeder|nest|dispenser|lantern|sign|bench|desk|prop|crate/.test(txt)) {
    return "educational_props_pack";
  }
  return "environment_details_pack";
}

function inferMaterialProfileForAsset(asset = {}, category = "") {
  const txt = `${asset.id || ""} ${asset.assetType || ""} ${asset.species || ""}`.toLowerCase();
  if (/chicken|rooster|hen/.test(txt)) return "feather_plumage";
  if (/koi|fish/.test(txt)) return "koi_scales_wet";
  if (/water|pond|canal|waterfall|stream/.test(txt)) return "water_clear_pond";
  if (/rice|leaf|bamboo|palm|oak|tree|grass|lily|reed|botanical/.test(txt)) return "foliage_leaf_vein";
  if (/brick|terracotta/.test(txt)) return "brick_terracotta";
  if (/stone|rock|boulder|pebble/.test(txt)) return "stone_river_masonry";
  if (/wood|coop|cabin|treehouse|bridge|fence|sluice|plank/.test(txt)) return "wood_cedar_plank";
  if (/metal|iron|steel|pipe|wrench|observatory|dome|gear/.test(txt)) return "metal_forged_iron";
  if (/mud|soil|terrain|bund|ground/.test(txt)) return category === "rice_field" ? "soil_wet_paddy_mud" : "soil_dry_bund_clay";
  if (/straw|nest|thatch/.test(txt)) return "straw_golden";
  return "wood_cedar_plank";
}

/**
 * Produces a complete Visual Asset Intelligence plan for any Scene Specification.
 * Never silently downgrades `production` or `standard` profiles to `preview`.
 */
export function planVisualAssetIntelligence(sceneSpec = {}, options = {}) {
  const requestedQuality = String(options.qualityProfile || sceneSpec?.qualityProfile || "production").toLowerCase();
  const qualityProfile = resolveQualityExecutionProfile(requestedQuality);
  const artDirection = resolveArtDirectionProfile(
    options.artDirectionId || sceneSpec?.artDirection?.id || sceneSpec?.artDirection || "premium_stylized_3d"
  );
  const category = sceneSpec?.concept?.environmentCategory || sceneSpec?.category || "generic_world";
  const lightingPlan = resolveSceneLightingPlan(sceneSpec?.lighting?.mood || category, category);
  const installedGlbSet = new Set(options.installedGlbSlotIds || []);
  const focusIds = new Set(
    (sceneSpec?.motionPlan?.stages || [])
      .map((st) => st?.targetObjectId)
      .filter(Boolean)
  );
  const activeTools = new Set(
    (sceneSpec?.motionPlan?.stages || [])
      .map((st) => st?.tool)
      .filter((t) => t && t !== "none")
  );

  const assets = [];
  const fallbackLog = [];

  const registerAsset = ({
    id,
    label,
    assetType,
    importance,
    visualProminence,
    placement = [0, 0, 0],
    scale = 1.0,
    interactive = false,
    toolName = null,
    animated = false,
    instancedCandidate = false,
    species = null
  }) => {
    const slotId = inferPrioritySlotForAsset({ id, assetType, species, role: importance }, category);
    const slot = getSculptedAssetSlot(slotId);
    const hasExternalGlb = installedGlbSet.has(slotId);
    const assetSource = hasExternalGlb ? "external_sculpted_glb" : "stylized_procedural_pbr";
    const requiredDetailLevel =
      importance === "hero"
        ? "LOD0"
        : importance === "supporting"
          ? qualityProfile.id === "preview"
            ? "LOD1"
            : "LOD0"
          : qualityProfile.id === "production"
            ? "LOD1"
            : "LOD2";

    const contactSpec = toolName ? getContactSpec(toolName) : null;
    if (!hasExternalGlb && importance === "hero") {
      fallbackLog.push({
        assetId: id,
        slotId,
        expectedGlbPath: slot?.localGlbPath || null,
        activeSource: "stylized_procedural_pbr",
        reason: "Local licensed external GLB not installed; upgraded Sobel normal-mapped stylized procedural PBR asset active."
      });
    }

    assets.push({
      id,
      label: label || id,
      assetType: assetType || "stylized_prop",
      importance,
      visualProminence: Number(Math.max(0, Math.min(1, visualProminence)).toFixed(2)),
      requiredDetailLevel,
      assetSource,
      prioritySlotId: slotId,
      materialProfile: inferMaterialProfileForAsset({ id, assetType, species }, category),
      scale: Number(scale) || 1.0,
      spatialPlacement: Array.isArray(placement) ? placement : [0, 0, 0],
      lightingRequirements: {
        lightingPlanId: lightingPlan.id,
        envMood: lightingPlan.envMood,
        castShadow: importance !== "backdrop",
        receiveShadow: true,
        needsRimSeparation: importance === "hero"
      },
      interactionRequirements: interactive
        ? {
            interactive: true,
            toolName: toolName || id,
            gripProfile: contactSpec?.gripProfile || "tool_handle",
            contactSemantics: contactSpec?.contactSemantics?.mode || "held_object_contact",
            anchors: slot?.interactionAnchors || null
          }
        : { interactive: false, gripProfile: null, contactSemantics: "static_or_ambient", anchors: slot?.interactionAnchors || null },
      animationRequirements: {
        animated: Boolean(animated),
        rigCompatibility: slot?.rigCompatibility || "static_pbr",
        windSway: /tree|palm|bamboo|rice|grass|lantern|bridge/.test(`${id} ${assetType}`.toLowerCase())
      },
      optimization: {
        instancedCandidate: Boolean(instancedCandidate),
        frustumCulled: importance !== "hero",
        textureResolutionPx: qualityProfile.textureResolution,
        normalMapsEnabled: qualityProfile.enableNormalMaps
      }
    });
  };

  // 1. Hero Character & Articulated Hands (always LOD0 hero prominence!)
  registerAsset({
    id: "hero_educator_character",
    label: "Hero 25-Bone Stylized 3D Character & Articulated Hands",
    assetType: "humanoid_skinned_character",
    importance: "hero",
    visualProminence: 1.0,
    placement: [0, 0, 0],
    interactive: true,
    animated: true
  });

  // 2. Main Structures (Hero / High Prominence)
  for (const st of sceneSpec?.mainStructures || []) {
    const isCameraFocus = focusIds.has(st.id);
    registerAsset({
      id: st.id,
      label: st.label || st.id,
      assetType: st.assetType || "main_structure",
      importance: "hero",
      visualProminence: isCameraFocus ? 0.96 : 0.86,
      placement: st.position || [0, 0, 0],
      scale: st.scale || 1.0,
      interactive: isCameraFocus || /sluice|pond|coop|cabin/.test(`${st.id} ${st.assetType}`.toLowerCase()),
      animated: Boolean(sceneSpec?.motionPlan?.isProgressiveConstruction)
    });
  }

  // 3. Interactive Tools used in Motion Stages (Hero contact fidelity!)
  for (const toolName of activeTools) {
    registerAsset({
      id: `interactive_tool_${toolName}`,
      label: `Interactive Tool (${toolName})`,
      assetType: `tool_${toolName}`,
      importance: "hero",
      visualProminence: 0.94,
      interactive: true,
      toolName,
      animated: true
    });
  }

  // 4. Living Fauna / Entities (Hero/Supporting animated creatures)
  for (const lv of sceneSpec?.livingElements || []) {
    const sp = lv.species || lv.id || "creature";
    registerAsset({
      id: lv.id || sp,
      label: lv.label || sp,
      assetType: sp,
      species: sp,
      importance: /koi|chicken|fish/.test(sp.toLowerCase()) ? "hero" : "supporting",
      visualProminence: /koi|chicken|fish/.test(sp.toLowerCase()) ? 0.90 : 0.72,
      interactive: /koi|chicken/.test(sp.toLowerCase()),
      animated: true
    });
  }

  // 5. Supporting & Backdrop Structures
  for (const sup of sceneSpec?.supportingStructures || []) {
    const txt = `${sup.id || ""} ${sup.assetType || ""}`.toLowerCase();
    const isBackdrop = /hill|mountain|horizon|sky|distant|background|grove/.test(txt);
    const isInstanced = /grass|tuft|reed|rice|pebble|flower|foliage|bamboo/.test(txt);
    registerAsset({
      id: sup.id,
      label: sup.label || sup.id,
      assetType: sup.assetType || "supporting_prop",
      importance: isBackdrop ? "backdrop" : "supporting",
      visualProminence: isBackdrop ? 0.38 : focusIds.has(sup.id) ? 0.80 : 0.62,
      placement: sup.position || [0, 0, 0],
      scale: sup.scale || 1.0,
      interactive: focusIds.has(sup.id),
      animated: /bridge|lantern|wind|water|waterfall|filter|bamboo|tree|palm/.test(txt),
      instancedCandidate: isInstanced
    });
  }

  const heroAssets = assets.filter((a) => a.importance === "hero");
  const supportingAssets = assets.filter((a) => a.importance === "supporting");
  const backdropAssets = assets.filter((a) => a.importance === "backdrop");

  return {
    version: "1.0.0",
    category,
    qualityProfile: qualityProfile.id,
    qualityConfig: qualityProfile,
    artDirectionId: artDirection.id,
    lightingPlanId: lightingPlan.id,
    envMood: lightingPlan.envMood,
    assets,
    heroAssets: heroAssets.map((a) => a.id),
    supportingAssets: supportingAssets.map((a) => a.id),
    backdropAssets: backdropAssets.map((a) => a.id),
    summary: {
      totalPlannedAssets: assets.length,
      heroCount: heroAssets.length,
      supportingCount: supportingAssets.length,
      backdropCount: backdropAssets.length,
      externalGlbCount: assets.filter((a) => a.assetSource === "external_sculpted_glb").length,
      proceduralFallbackCount: assets.filter((a) => a.assetSource === "stylized_procedural_pbr").length,
      instancedCandidateCount: assets.filter((a) => a.optimization.instancedCandidate).length,
      silentFallbackToPreviewAllowed: Boolean(qualityProfile.allowFallbackToPreview)
    },
    fallbackLog
  };
}
