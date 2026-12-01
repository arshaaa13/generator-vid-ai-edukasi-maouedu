// MaouEdu Animation Core — Structured AI Animation Director Scene Schema & Pre-Production Validator
// Guarantees every scene carries validated, complete animation metadata before hitting 2D or 3D Production Engines:
// sceneDescription, characterIdentity, characterAction, motionInstructions, objectInteraction,
// facialExpression, cameraDirection, environment, lighting, durationSec, transition, voiceSync.

import { buildCharacterConsistencyLock, validateCharacterIdentity } from "./character-consistency.js";
import { isMultiCharacterActivity, planSceneMotionIntelligence } from "./motion-intelligence.js";
import { planCinematicCamera } from "./camera-intelligence.js";

const EMOTION_BY_PHASE = Object.freeze({
  HOOK: { emotion: "curious_focused", gazeTarget: "object", blinkRateHz: 0.30, lipSyncStrength: 1.0, browIntensity: 0.45 },
  TAPI: { emotion: "alarmed_panic", gazeTarget: "hazard", blinkRateHz: 0.55, lipSyncStrength: 1.15, browIntensity: 0.95 },
  JADI: { emotion: "confident_explaining", gazeTarget: "object", blinkRateHz: 0.28, lipSyncStrength: 1.05, browIntensity: 0.60 },
  CLIMAX: { emotion: "triumphant_joy", gazeTarget: "camera", blinkRateHz: 0.24, lipSyncStrength: 1.10, browIntensity: 0.80 }
});

const LIGHTING_BY_PHASE = Object.freeze({
  HOOK: { mood: "studio_clean_key", skyMode: "day", rimColor: "#f59e0b", keyIntensity: 1.15, shadowSoftness: 0.85 },
  TAPI: { mood: "hazard_crimson_rim", skyMode: "heat_alert", rimColor: "#f43f5e", keyIntensity: 1.25, shadowSoftness: 0.78 },
  JADI: { mood: "clarity_cyan_studio", skyMode: "day", rimColor: "#38bdf8", keyIntensity: 1.18, shadowSoftness: 0.88 },
  CLIMAX: { mood: "golden_victory_rim", skyMode: "day", rimColor: "#fbbf24", keyIntensity: 1.32, shadowSoftness: 0.84 }
});

const TRANSITION_BY_PHASE = Object.freeze({
  HOOK: "smooth_dolly_cut",
  TAPI: "whip_impact_cut",
  JADI: "orbit_bridge_cut",
  CLIMAX: "hero_zoom_punch"
});

function estimateDurationSec(scene = {}) {
  const words = String(scene?.plainNarration || scene?.narration || "")
    .replace(/\[[^\]]+\]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Number(Math.max(2.8, Math.min(10.5, words / 2.7 + 0.65)).toFixed(2));
}

function inferFacialExpression(scene = {}, activity = "explain_present") {
  const phase = String(scene?.phase || "HOOK").toUpperCase();
  const base = EMOTION_BY_PHASE[phase] || EMOTION_BY_PHASE.HOOK;
  const custom = scene?.animationPlan?.facialExpression || {};

  let gazeTarget = custom.gazeTarget || base.gazeTarget;
  if (activity === "pickup_drink" || activity === "pickup_inspect" || activity === "push_slide" || activity === "drop_release") {
    gazeTarget = "interaction_object";
  } else if (activity === "walk_approach" || activity === "run_urgent") {
    gazeTarget = "path_ahead";
  } else if (activity === "celebrate_victory") {
    gazeTarget = "camera";
  }

  return {
    emotion: String(custom.emotion || base.emotion),
    gazeTarget,
    blinkRateHz: Number(custom.blinkRateHz ?? base.blinkRateHz),
    lipSyncStrength: Number(custom.lipSyncStrength ?? base.lipSyncStrength),
    browIntensity: Number(custom.browIntensity ?? base.browIntensity)
  };
}

/**
 * Validates and enriches a single scene into a guaranteed production-ready `animationPlan` JSON block.
 */
export function validateAndRepairScenePlan(scene = {}, idx = 0, prevScene = null, characterLock = null, renderMode = "classic_3d") {
  const errors = [];
  const phase = String(scene?.phase || (idx === 0 ? "HOOK" : "JADI")).toUpperCase();
  const lock = characterLock || buildCharacterConsistencyLock({ renderMode });

  const prevPlan = prevScene?.animationPlan || null;
  const motion = planSceneMotionIntelligence(scene, prevPlan);
  const existingShot = scene?.animationPlan?.cameraDirection?.shotType || scene?.visual?.stage3d?.cameraShot || "";
  const prevShot = prevPlan?.cameraDirection?.shotType || prevScene?.visual?.stage3d?.cameraShot || "";

  const camera = planCinematicCamera({
    phase,
    activity: motion.activity,
    existingShot,
    prevShot,
    sceneIndex: idx
  });

  const facial = inferFacialExpression(scene, motion.activity);
  const lightBase = LIGHTING_BY_PHASE[phase] || LIGHTING_BY_PHASE.JADI;
  const durationSec = Number(scene?.animationPlan?.durationSec) > 1.2
    ? Number(scene.animationPlan.durationSec)
    : estimateDurationSec(scene);

  const envName =
    scene?.animationPlan?.environment ||
    scene?.visual?.stage3d?.environment ||
    scene?.visual?.setting ||
    "wood_desk";

  const phrases = Array.isArray(scene?.subtitlePhrases) ? scene.subtitlePhrases : [];
  const isMultiChar = isMultiCharacterActivity(motion.activity);
  const partnerLock = isMultiChar
    ? buildCharacterConsistencyLock({
        characterId: "budi_partner",
        renderMode,
        topic: String(scene?.componentLabel || envName || "partner")
      })
    : null;
  const characterRoster = [
    {
      characterId: lock.characterId,
      displayName: lock.displayName,
      role: lock.role,
      identityHash: lock.identityHash,
      deterministicSeed: lock.deterministicSeed,
      canonicalAnchor: lock.canonicalAnchor,
      proportions: { ...lock.proportions },
      appearance: { ...lock.appearance },
      accessories: { ...lock.accessories }
    },
    ...(partnerLock
      ? [
          {
            characterId: partnerLock.characterId,
            displayName: partnerLock.displayName,
            role: partnerLock.role,
            identityHash: partnerLock.identityHash,
            deterministicSeed: partnerLock.deterministicSeed,
            canonicalAnchor: partnerLock.canonicalAnchor,
            proportions: { ...partnerLock.proportions },
            appearance: { ...partnerLock.appearance },
            accessories: { ...partnerLock.accessories }
          }
        ]
      : [])
  ];

  const animationPlan = {
    schemaVersion: 2,
    sceneNumber: idx + 1,
    sceneDescription:
      String(scene?.animationPlan?.sceneDescription || "").trim() ||
      `${scene?.componentLabel || phase}: ${motion.summary}`,
    characterIdentity: characterRoster[0],
    characters: characterRoster,
    characterRigCount: characterRoster.length,
    partnerMotionPlan: isMultiChar
      ? {
          characterId: partnerLock.characterId,
          identityHash: partnerLock.identityHash,
          activity: motion.activity,
          roleAction: motion.partnerRole?.action || "social_respond",
          startOffset: motion.partnerRole?.startOffset || [0.5, 0, -0.32],
          endOffset: motion.partnerRole?.endOffset || [0.46, 0, -0.32]
        }
      : null,
    characterAction: {
      primaryActivity: motion.activity,
      workerAction: scene?.visual?.workerAction || (phase === "TAPI" ? "panic" : phase === "CLIMAX" ? "celebrate" : "inspect"),
      secondarySupport:
        motion.activity === "lift_two_hands"
          ? "dual_arm_ik_knee_squat_and_torso_counterbalance"
          : isMultiChar
            ? "multi_character_eye_contact_and_shared_coordinates"
            : motion.activity === "pickup_drink" || motion.activity === "pickup_inspect"
              ? "eye_gaze_tracking_and_torso_weight_balance"
              : motion.activity === "walk_approach" || motion.activity === "run_urgent"
                ? "counter_arm_swing_and_pelvic_bob"
                : "breathing_and_expressive_head_motion"
    },
    motionInstructions: {
      activity: motion.activity,
      summary: motion.summary,
      isMultiCharacter: isMultiChar,
      partnerRole: motion.partnerRole,
      locomotion: motion.locomotion,
      steps: motion.steps,
      continuityFromPrev: motion.continuityFromPrev
    },
    objectInteraction: motion.objectInteraction,
    facialExpression: facial,
    cameraDirection: camera,
    environment: String(envName),
    lighting: {
      mood: scene?.animationPlan?.lighting?.mood || lightBase.mood,
      skyMode: scene?.visual?.stage3d?.skyMode || lightBase.skyMode,
      rimColor: lightBase.rimColor,
      keyIntensity: lightBase.keyIntensity,
      shadowSoftness: lightBase.shadowSoftness
    },
    durationSec,
    transition: String(scene?.animationPlan?.transition || TRANSITION_BY_PHASE[phase] || "smooth_dolly_cut"),
    voiceSync: {
      estimatedDurationSec: durationSec,
      phraseCount: phrases.length,
      peakEmphasisPhase: phase === "TAPI" || phase === "CLIMAX" ? "high" : "normal",
      lipSyncEnabled: true
    }
  };

  const idCheck = validateCharacterIdentity(animationPlan.characterIdentity, lock);
  if (!idCheck.consistent) {
    errors.push(...idCheck.driftIssues);
  }
  if (!Array.isArray(animationPlan.motionInstructions.steps) || animationPlan.motionInstructions.steps.length < 2) {
    errors.push("motionInstructions.steps must have >= 2 ordered micro-actions");
  }
  if (!(animationPlan.durationSec >= 1.5 && animationPlan.durationSec <= 20)) {
    errors.push(`durationSec out of valid range: ${animationPlan.durationSec}`);
  }
  if (!animationPlan.cameraDirection?.shotType) {
    errors.push("cameraDirection.shotType missing");
  }

  return {
    valid: errors.length === 0,
    errors,
    animationPlan
  };
}

/**
 * Validates and upgrades an entire script's scene list with shared Character Consistency Lock
 * and cross-scene motion/camera continuity.
 */
export function buildAndValidateScriptAnimationPlans(scriptObj, { renderMode = "classic_3d", topic = "" } = {}) {
  const cleanTopic = topic || scriptObj?.topic || scriptObj?.title || "MaouEdu";
  const lock3d = buildCharacterConsistencyLock({
    characterId: "ipul_worker",
    renderMode: "classic_3d",
    topic: cleanTopic
  });
  const lock2d = buildCharacterConsistencyLock({
    characterId: "maou_overlord",
    renderMode: "anime_mappa",
    topic: cleanTopic
  });
  const activeLock = renderMode === "anime_mappa" ? lock2d : lock3d;

  const scenes = Array.isArray(scriptObj?.scenes) ? scriptObj.scenes : [];
  const allErrors = [];
  let prevScene = null;

  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const res = validateAndRepairScenePlan(sc, i, prevScene, activeLock, renderMode);
    sc.animationPlan = res.animationPlan;
    if (!res.valid) {
      allErrors.push({ sceneIndex: i, errors: res.errors });
    }
    prevScene = sc;
  }

  return {
    valid: allErrors.length === 0,
    errors: allErrors,
    characterLocks: {
      classic_3d: lock3d,
      anime_mappa: lock2d
    },
    activeCharacterLock: activeLock
  };
}
