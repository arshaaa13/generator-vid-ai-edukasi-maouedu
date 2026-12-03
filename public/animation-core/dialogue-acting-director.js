// MaouEdu Animation Evolution — Phase 2: Dialogue-Driven Motion Intelligence & Layered Acting Director
// Deterministically parses dialogue, educational objects, emphasis keywords, and narrative phase
// into structured acting beats with non-conflicting bone-ownership layers, controlled procedural
// variation, anticipation/follow-through timing, and strict protection for manual timeline overrides.

import { CANONICAL_HUMANOID_BONES } from "./humanoid-skeleton.js";
import { clampCanonicalBoneLimits } from "./character-animation-foundation.js";

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic 32-bit FNV-1a + Mulberry hash -> [0, 1).
 * Guarantees reproducible animation variation across live preview and 30 FPS MP4 export.
 */
export function deterministicUnitHash(seedInput = "") {
  const str = String(seedInput || "maou_seed");
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h += 0x6d2b79f5;
  let t = Math.imul(h ^ (h >>> 15), 1 | h);
  t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// Strict non-overlapping bone ownership masks so locomotion, upper-body gestures,
// head/gaze tracking, and Stage 4 IK NEVER fight over the same bone channels.
export const BONE_LAYER_MASKS = Object.freeze({
  locomotion_base: Object.freeze([
    "hips",
    "pelvis",
    "leftUpperLeg",
    "leftLowerLeg",
    "leftFoot",
    "rightUpperLeg",
    "rightLowerLeg",
    "rightFoot",
    "spine"
  ]),
  upper_body_torso: Object.freeze(["chest"]),
  left_arm_gesture: Object.freeze([
    "leftClavicle",
    "leftUpperArm",
    "leftLowerArm",
    "leftHand"
  ]),
  right_arm_gesture: Object.freeze([
    "rightClavicle",
    "rightUpperArm",
    "rightLowerArm",
    "rightHand"
  ]),
  head_gaze: Object.freeze(["neck", "head"])
});

export const ACTING_INTENTS = Object.freeze([
  "introduce_concept",
  "question_inquiry",
  "demonstrate_process",
  "manipulate_object",
  "warn_contrast",
  "emphasize_mechanism",
  "celebrate_takeaway",
  "return_to_audience"
]);

export const ACTING_GESTURE_LAYERS = Object.freeze([
  "auto",
  "open_palm_present",
  "index_point_object",
  "two_hand_frame",
  "chin_think",
  "warning_halt",
  "emphasis_chop",
  "counter_balance_assist",
  "triumph_raise",
  "audience_welcome"
]);

export const ACTING_GAZE_MODES = Object.freeze([
  "auto",
  "target_object",
  "hand_action",
  "audience_camera",
  "object_then_audience"
]);

/**
 * Extracts timed spoken emphasis cues from narration brackets `[keyword]`, `?`, `!`,
 * and strong Indonesian/English pedagogical verbs so gestures peak right on vocal emphasis.
 */
export function extractDialogueEmphasisCues(rawNarration = "") {
  const text = String(rawNarration || "").trim();
  if (!text) return [];
  const words = text.split(/\s+/).filter(Boolean);
  const total = Math.max(1, words.length);
  const cues = [];
  let inBracket = false;

  const emphasisVerbRe = /^(perhatikan|lihat|angkat|dorong|tuang|coba|tapi|namun|bahaya|awas|karena|jadi|selamat|kuasai|seimbang|tekanan|gaya|energi|fokus|rahasia|kuncinya|watch|look|lift|push|warning|because|therefore|congrats)$/i;

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const startsBracket = w.includes("[");
    const endsBracket = w.includes("]");
    if (startsBracket) inBracket = true;

    const clean = w.replace(/[\[\],.!?;:]/g, "");
    const hasQuestion = w.includes("?");
    const hasExclaim = w.includes("!");
    const isBracketed = inBracket || startsBracket || endsBracket;
    const isStrongWord = emphasisVerbRe.test(clean);

    if (isBracketed || hasQuestion || hasExclaim || isStrongWord) {
      const centerPct = clamp((i + 0.5) / total, 0.08, 0.92);
      const strength = isBracketed ? 1.0 : hasExclaim ? 0.9 : hasQuestion ? 0.85 : 0.7;
      const cueType = hasQuestion
        ? "question"
        : hasExclaim
          ? "exclaim"
          : isBracketed
            ? "keyword"
            : "pedagogical_verb";
      cues.push({
        word: clean || w,
        wordIndex: i,
        centerPct: Number(centerPct.toFixed(3)),
        startPct: Number(clamp(centerPct - 0.09, 0, 0.94).toFixed(3)),
        endPct: Number(clamp(centerPct + 0.11, 0.06, 1).toFixed(3)),
        strength,
        cueType
      });
    }
    if (endsBracket) inBracket = false;
  }

  // Coalesce closely adjacent bracketed words into a single crisp emphasis beat
  const merged = [];
  for (const cue of cues) {
    const prev = merged[merged.length - 1];
    if (prev && cue.centerPct - prev.centerPct < 0.11 && prev.cueType === cue.cueType) {
      prev.word = `${prev.word} ${cue.word}`;
      prev.endPct = Math.max(prev.endPct, cue.endPct);
      prev.centerPct = Number(((prev.startPct + prev.endPct) * 0.5).toFixed(3));
      prev.strength = Math.max(prev.strength, cue.strength);
    } else {
      merged.push({ ...cue });
    }
  }
  return merged;
}

/**
 * Matches educational nouns in dialogue against actual 3D scene objects so character gaze,
 * pointing direction, and Maou presenter focus align to the exact referenced object.
 */
export function resolveDialogueObjectFocus(scene = {}) {
  const objects = Array.isArray(scene?.visual?.stage3d?.objects) ? scene.visual.stage3d.objects : [];
  const text = `${scene?.narration || ""} ${scene?.plainNarration || ""} ${scene?.componentLabel || ""}`.toLowerCase();

  let matchedIndex = -1;
  let matchedReason = "none";

  for (let i = 0; i < objects.length; i++) {
    const o = objects[i];
    if (!o) continue;
    const lbl = String(o.label || o.assetSlug || o.kind || "").toLowerCase();
    const tokens = lbl.split(/[\s_-]+/).filter((t) => t.length >= 3);
    if (tokens.some((tok) => text.includes(tok))) {
      matchedIndex = i;
      matchedReason = "label_match";
      break;
    }
    if ((o.kind === "cup_mug" || o.kind === "beaker") && /\b(gelas|air|cangkir|minum|kopi|teh|fluida|cairan|cup|mug)\b/.test(text)) {
      matchedIndex = i;
      matchedReason = "kind_liquid_container";
      break;
    }
    if (o.kind === "box" && /\b(kotak|beban|peti|massa|berat|box|crate)\b/.test(text)) {
      matchedIndex = i;
      matchedReason = "kind_heavy_box";
      break;
    }
  }

  if (matchedIndex < 0 && objects.length > 0) {
    matchedIndex = objects.findIndex((o) => o?.interactive) >= 0
      ? objects.findIndex((o) => o?.interactive)
      : 0;
    matchedReason = "primary_scene_object";
  }

  const obj = matchedIndex >= 0 ? objects[matchedIndex] : null;
  return {
    objectIndex: matchedIndex,
    objectKind: obj?.kind || null,
    objectLabel: obj?.label || scene?.componentLabel || "",
    objectPos: obj ? [Number(obj.x) || 0, Number(obj.y ?? 0.2), Number(obj.z) || 0] : null,
    matchedReason
  };
}

/**
 * Infers structured intent, emotion curve, gesture profile, and gaze plan from dialogue + scene context.
 * Respects manual timeline overrides (`scene.motionOverrides`) so AI NEVER silently overwrites user edits!
 */
export function buildDialogueActingPlan(scene = {}, context = {}) {
  const sceneIndex = Number(context.sceneIndex ?? ((scene?.sceneNumber || 1) - 1)) || 0;
  const totalScenes = Math.max(1, Number(context.totalScenes) || 4);
  const characterId = String(context.characterId || "ipul_worker");
  const activity = String(context.activity || scene?.visual?.motionPlan?.activity || "explain_present");
  const phase = String(scene?.phase || "JADI").toUpperCase();
  const rawNarration = String(scene?.narration || scene?.plainNarration || "");
  const lower = rawNarration.toLowerCase();

  const manual = scene?.motionOverrides && typeof scene.motionOverrides === "object" ? scene.motionOverrides : null;
  const manualLocked = Boolean(manual?.locked || scene?.timeline?.manualEdited && manual);

  const emphasisCues = extractDialogueEmphasisCues(rawNarration);
  const objectFocus = resolveDialogueObjectFocus(scene);
  const hasQuestion = rawNarration.includes("?") || /\b(kenapa|mengapa|bagaimana|apa yang|apakah)\b/.test(lower);
  const hasDanger = /\b(bahaya|awas|meledak|panik|gagal|rusak|fatal|tapi|namun|hati-hati|peringatan)\b/.test(lower);
  const hasManipulate =
    activity === "pickup_drink" ||
    activity === "pickup_inspect" ||
    activity === "lift_two_hands" ||
    activity === "push_slide" ||
    activity === "drop_release" ||
    activity === "pour_mix";
  const hasCelebrate = activity === "celebrate_victory" || phase === "CLIMAX" || /\b(selamat|berhasil|kuasai|hebat|mantap|sukses)\b/.test(lower);

  let primaryIntent = "emphasize_mechanism";
  if (hasCelebrate) {
    primaryIntent = sceneIndex === totalScenes - 1 ? "celebrate_takeaway" : "celebrate_takeaway";
  } else if (hasManipulate) {
    primaryIntent = "manipulate_object";
  } else if (phase === "TAPI" || hasDanger) {
    primaryIntent = "warn_contrast";
  } else if (hasQuestion) {
    primaryIntent = "question_inquiry";
  } else if (phase === "HOOK" || sceneIndex === 0) {
    primaryIntent = "introduce_concept";
  } else if (activity === "operate_build" || activity === "walk_approach" || activity === "walk_to_target") {
    primaryIntent = "demonstrate_process";
  }

  let defaultEmotion = "explaining";
  if (primaryIntent === "celebrate_takeaway") defaultEmotion = "eureka";
  else if (primaryIntent === "warn_contrast") defaultEmotion = /\b(bahaya|meledak|panik)\b/.test(lower) ? "shock" : "serious";
  else if (primaryIntent === "question_inquiry" || primaryIntent === "introduce_concept") defaultEmotion = "thinking";
  else if (scene?.visual?.motionPlan?.primaryEmotion) defaultEmotion = scene.visual.motionPlan.primaryEmotion;

  let defaultGesture = "open_palm_present";
  if (primaryIntent === "celebrate_takeaway") defaultGesture = "triumph_raise";
  else if (primaryIntent === "warn_contrast") defaultGesture = "warning_halt";
  else if (primaryIntent === "question_inquiry") defaultGesture = "chin_think";
  else if (primaryIntent === "manipulate_object") defaultGesture = "counter_balance_assist";
  else if (primaryIntent === "introduce_concept" && objectFocus.objectIndex >= 0) defaultGesture = "index_point_object";
  else if (emphasisCues.length >= 2) defaultGesture = "emphasis_chop";
  else defaultGesture = "two_hand_frame";

  let defaultGazeMode = "object_then_audience";
  if (primaryIntent === "celebrate_takeaway") defaultGazeMode = "audience_camera";
  else if (primaryIntent === "manipulate_object") defaultGazeMode = "hand_action";
  else if (objectFocus.objectIndex >= 0) defaultGazeMode = "object_then_audience";
  else defaultGazeMode = "audience_camera";

  // Honor manual overrides without destructive loss!
  const effectiveIntent =
    manual?.intent && ACTING_INTENTS.includes(manual.intent) ? manual.intent : primaryIntent;
  const effectiveGesture =
    manual?.gestureLayer && manual.gestureLayer !== "auto" && ACTING_GESTURE_LAYERS.includes(manual.gestureLayer)
      ? manual.gestureLayer
      : defaultGesture;
  const effectiveGazeMode =
    manual?.gazeMode && manual.gazeMode !== "auto" && ACTING_GAZE_MODES.includes(manual.gazeMode)
      ? manual.gazeMode
      : defaultGazeMode;
  const effectiveEmotion = manual?.emotion && manual.emotion !== "auto" ? manual.emotion : defaultEmotion;
  const variationSeed = Number.isFinite(Number(manual?.variationSeed))
    ? Number(manual.variationSeed)
    : Math.floor(deterministicUnitHash(`${characterId}::s${sceneIndex}::${activity}::${rawNarration.slice(0, 32)}`) * 10000);

  // Build 3 coherent narrative beats across the scene (Intro/Anticipation -> Core Action/Emphasis -> Follow-Through/Audience Connect)
  const h1 = deterministicUnitHash(`${variationSeed}::b0`);
  const h2 = deterministicUnitHash(`${variationSeed}::b1`);
  const h3 = deterministicUnitHash(`${variationSeed}::b2`);

  // Controlled variation prevents identical gesture rhythm between consecutive scenes!
  const dominantHand = h1 > 0.42 ? "right" : "left";
  const headTiltSign = h2 > 0.5 ? 1 : -1;
  const gestureSpeedMul = Number((0.88 + h3 * 0.26).toFixed(3));
  const gestureAmpMul = Number((0.86 + h1 * 0.28).toFixed(3));

  const beat1End = emphasisCues.length ? clamp(emphasisCues[0].startPct, 0.16, 0.34) : 0.26;
  const beat2End = emphasisCues.length ? clamp(emphasisCues[emphasisCues.length - 1].endPct, 0.62, 0.84) : 0.78;

  const beats = [
    {
      id: "beat_establish",
      label: "Antisipasi & Arah Fokus",
      startPct: 0.0,
      endPct: Number(beat1End.toFixed(3)),
      intent: effectiveIntent === "celebrate_takeaway" ? "celebrate_takeaway" : "introduce_concept",
      emotion: effectiveIntent === "warn_contrast" ? "thinking" : effectiveEmotion,
      gestureLayer: effectiveIntent === "manipulate_object" ? "counter_balance_assist" : effectiveGesture,
      gazeMode: effectiveGazeMode === "audience_camera" ? "audience_camera" : "target_object",
      anticipationSec: 0.18,
      followThroughSec: 0.14,
      emphasisWeight: 0.45
    },
    {
      id: "beat_core_acting",
      label: "Aksi Inti & Penekanan Dialog",
      startPct: Number(beat1End.toFixed(3)),
      endPct: Number(beat2End.toFixed(3)),
      intent: effectiveIntent,
      emotion: effectiveEmotion,
      gestureLayer: effectiveGesture,
      gazeMode: effectiveGazeMode === "object_then_audience" ? "target_object" : effectiveGazeMode,
      anticipationSec: 0.14,
      followThroughSec: 0.22,
      emphasisWeight: 1.0
    },
    {
      id: "beat_resolve_audience",
      label: "Follow-Through & Kontak Audiens",
      startPct: Number(beat2End.toFixed(3)),
      endPct: 1.0,
      intent: effectiveIntent === "celebrate_takeaway" ? "celebrate_takeaway" : "return_to_audience",
      emotion: effectiveIntent === "warn_contrast" ? "serious" : effectiveIntent === "question_inquiry" ? "thinking" : effectiveEmotion,
      gestureLayer:
        effectiveIntent === "celebrate_takeaway"
          ? "triumph_raise"
          : effectiveIntent === "manipulate_object"
            ? "counter_balance_assist"
            : "audience_welcome",
      gazeMode: effectiveGazeMode === "hand_action" ? "hand_action" : "audience_camera",
      anticipationSec: 0.10,
      followThroughSec: 0.25,
      emphasisWeight: 0.72
    }
  ];

  // Signature hash for anti-repetition QC inspection across scenes
  const motionSignature = `${effectiveIntent}:${effectiveGesture}:${dominantHand}:${Math.round(gestureAmpMul * 100)}:${variationSeed % 97}`;

  return {
    version: 2,
    sceneIndex,
    characterId,
    activity,
    primaryIntent: effectiveIntent,
    primaryEmotion: effectiveEmotion,
    gestureLayer: effectiveGesture,
    gazeMode: effectiveGazeMode,
    manualLocked,
    objectFocus,
    emphasisCues,
    variation: {
      seed: variationSeed,
      dominantHand,
      headTiltSign,
      gestureSpeedMul,
      gestureAmpMul,
      phaseOffsetRad: Number(((h2 - 0.5) * 1.4).toFixed(3)),
      motionSignature
    },
    beats
  };
}

/**
 * Evaluates the active acting beat, spoken emphasis impulse (with anticipation & follow-through),
 * coordinated gaze mode, and upper-body gesture delta pose at `(normSceneP, tSec, voiceEnergy)`.
 */
export function evaluateDialogueActingFrame(actingPlan, options = {}) {
  const plan = actingPlan || buildDialogueActingPlan({});
  const p = clamp(Number(options.normSceneP) || 0, 0, 1);
  const tSec = Number(options.tSec) || 0;
  const voiceEnergy = clamp(Number(options.voiceEnergy) || 0, 0, 1);
  const ikActiveSides = options.ikActiveSides || { left: false, right: false };

  const beats = Array.isArray(plan.beats) && plan.beats.length ? plan.beats : [];
  let activeBeat = beats[beats.length - 1] || {
    id: "beat_core_acting",
    startPct: 0,
    endPct: 1,
    intent: plan.primaryIntent || "emphasize_mechanism",
    emotion: plan.primaryEmotion || "explaining",
    gestureLayer: plan.gestureLayer || "open_palm_present",
    gazeMode: plan.gazeMode || "target_object",
    emphasisWeight: 0.8
  };
  let beatIndex = Math.max(0, beats.length - 1);

  for (let i = 0; i < beats.length; i++) {
    if (p >= beats[i].startPct && p <= beats[i].endPct) {
      activeBeat = beats[i];
      beatIndex = i;
      break;
    }
  }

  const beatSpan = Math.max(0.01, activeBeat.endPct - activeBeat.startPct);
  const beatU = clamp((p - activeBeat.startPct) / beatSpan, 0, 1);

  // Anticipation dip [0..0.16] -> Expressive Peak [0.16..0.78] -> Follow-Through settle [0.78..1.0]
  const anticipationCurve = beatU < 0.16 ? -Math.sin((beatU / 0.16) * Math.PI) * 0.24 : 0;
  const followThroughCurve = beatU > 0.78 ? Math.sin(((beatU - 0.78) / 0.22) * Math.PI) * 0.14 : 0;
  const beatEnvelope = smoothstep(0.0, 0.18, beatU) * (1 - 0.22 * smoothstep(0.84, 1.0, beatU));

  // Spoken emphasis impulse from dialogue cues + live audio voice energy
  let cueImpulse = 0;
  let activeCueWord = "";
  let activeCueType = "";
  for (const cue of plan.emphasisCues || []) {
    if (p >= cue.startPct && p <= cue.endPct) {
      const dist = Math.abs(p - cue.centerPct) / Math.max(0.04, (cue.endPct - cue.startPct) * 0.5);
      const val = Math.max(0, 1 - dist * dist) * cue.strength;
      if (val > cueImpulse) {
        cueImpulse = val;
        activeCueWord = cue.word;
        activeCueType = cue.cueType;
      }
    }
  }
  const vocalEmphasis = clamp(cueImpulse * 0.68 + voiceEnergy * 0.52, 0, 1);

  const v = plan.variation || {
    dominantHand: "right",
    headTiltSign: 1,
    gestureSpeedMul: 1.0,
    gestureAmpMul: 1.0,
    phaseOffsetRad: 0
  };
  const wave = Math.sin(tSec * 4.4 * v.gestureSpeedMul + v.phaseOffsetRad);
  const wave2 = Math.cos(tSec * 3.1 * v.gestureSpeedMul + v.phaseOffsetRad * 0.7);
  const amp = v.gestureAmpMul * (0.65 + vocalEmphasis * 0.55) * beatEnvelope;
  const gesture = activeBeat.gestureLayer || plan.gestureLayer || "open_palm_present";

  // Build ADDITIVE bone-delta layers (strictly respecting bone ownership masks!)
  const upperBodyDeltas = {};
  const addDelta = (bone, rx, ry, rz) => {
    upperBodyDeltas[bone] = [rx, ry, rz];
  };

  // Subtle torso engagement & weight communication
  const torsoPitch = anticipationCurve * 0.12 + vocalEmphasis * 0.045 + followThroughCurve * 0.06;
  const torsoYaw = wave2 * 0.055 * amp * (v.dominantHand === "right" ? 1 : -1);
  addDelta("chest", torsoPitch, torsoYaw, v.headTiltSign * 0.02 * amp);

  // Gesture-specific arm deltas (applied ONLY to arms NOT currently owned by Stage 4 IK!)
  if (gesture === "counter_balance_assist") {
    // When right hand lifts a cup, left arm naturally counter-balances cleanly outward & slightly raised!
    if (!ikActiveSides.left) {
      addDelta("leftClavicle", 0, 0.04 * amp, -0.05 * amp);
      addDelta("leftUpperArm", -0.18 * amp + anticipationCurve * 0.14, 0.06 * amp, -0.22 * amp - vocalEmphasis * 0.08);
      addDelta("leftLowerArm", -0.42 * amp + wave * 0.08 * amp, 0, 0.05);
      addDelta("leftHand", 0.08 * amp, 0.05 * wave, -0.10 * amp);
    }
  } else if (gesture === "index_point_object") {
    addDelta("rightClavicle", 0, -0.06 * amp, 0.06 * amp);
    addDelta("rightUpperArm", -0.26 * amp + anticipationCurve * 0.18, -0.10 * amp, 0.14 * amp);
    addDelta("rightLowerArm", -0.18 * amp - vocalEmphasis * 0.14, 0, 0);
    addDelta("rightHand", -0.08 * vocalEmphasis, 0, 0.06 * wave);
    addDelta("leftUpperArm", -0.08 * amp, 0.04, -0.08 * amp);
    addDelta("leftLowerArm", -0.18 * amp, 0, 0);
  } else if (gesture === "chin_think") {
    addDelta("leftUpperArm", -0.22 * amp, 0.12 * amp, -0.10 * amp);
    addDelta("leftLowerArm", -0.32 * amp + wave2 * 0.06, 0, 0.08);
    addDelta("rightUpperArm", -0.10 * amp, -0.04, 0.08 * amp);
  } else if (gesture === "warning_halt") {
    const haltPulse = 0.75 + vocalEmphasis * 0.4;
    addDelta("leftUpperArm", -0.24 * amp * haltPulse, 0.08, -0.16 * amp);
    addDelta("leftLowerArm", -0.26 * amp, 0, 0.06);
    addDelta("rightUpperArm", -0.24 * amp * haltPulse, -0.08, 0.16 * amp);
    addDelta("rightLowerArm", -0.26 * amp, 0, -0.06);
  } else if (gesture === "emphasis_chop") {
    const chop = Math.sin(tSec * 6.4 * v.gestureSpeedMul + v.phaseOffsetRad) * vocalEmphasis;
    const armKey = v.dominantHand === "right" ? "right" : "left";
    const s = armKey === "right" ? 1 : -1;
    addDelta(`${armKey}UpperArm`, -0.22 * amp + chop * 0.16, -s * 0.06, s * 0.12 * amp);
    addDelta(`${armKey}LowerArm`, -0.24 * amp - Math.abs(chop) * 0.14, 0, 0);
    addDelta(`${armKey}Hand`, chop * 0.18, 0, s * 0.06);
  } else if (gesture === "two_hand_frame" || gesture === "audience_welcome") {
    const open = (gesture === "audience_welcome" ? 0.24 : 0.18) * amp;
    addDelta("leftUpperArm", -0.18 * amp + anticipationCurve * 0.1, 0.10 * amp, -open);
    addDelta("leftLowerArm", -0.22 * amp - vocalEmphasis * 0.08, 0, 0.08);
    addDelta("rightUpperArm", -0.18 * amp + anticipationCurve * 0.1, -0.10 * amp, open);
    addDelta("rightLowerArm", -0.22 * amp - vocalEmphasis * 0.08, 0, -0.08);
  } else if (gesture === "triumph_raise") {
    addDelta("leftUpperArm", -0.14 * amp, 0, -0.12 * amp);
    addDelta("rightUpperArm", -0.14 * amp, 0, 0.12 * amp);
  } else {
    // open_palm_present
    const s = v.dominantHand === "right" ? 1 : -1;
    const armKey = v.dominantHand === "right" ? "right" : "left";
    addDelta(`${armKey}UpperArm`, -0.16 * amp + wave * 0.08 * amp, -s * 0.06 * amp, s * 0.14 * amp);
    addDelta(`${armKey}LowerArm`, -0.22 * amp - vocalEmphasis * 0.10, 0, 0);
  }

  // Head & neck acting layer (nod on emphasis, curious tilt on questions, audience turn on resolve)
  const headNodPitch = vocalEmphasis * 0.095 + anticipationCurve * 0.08 - (activeCueType === "question" ? 0.06 : 0);
  const headTiltRoll =
    (activeBeat.emotion === "thinking" || activeCueType === "question" ? 0.11 : 0.045) *
    v.headTiltSign *
    beatEnvelope;
  const headEmphasisYaw =
    activeBeat.gazeMode === "audience_camera" ? 0 : wave2 * 0.05 * amp;

  return {
    beatId: activeBeat.id,
    beatIndex,
    beatLabel: activeBeat.label,
    beatU: Number(beatU.toFixed(3)),
    intent: activeBeat.intent,
    emotion: activeBeat.emotion,
    gestureLayer: gesture,
    gazeMode: activeBeat.gazeMode,
    vocalEmphasis: Number(vocalEmphasis.toFixed(3)),
    activeCueWord,
    activeCueType,
    anticipation: Number(anticipationCurve.toFixed(3)),
    followThrough: Number(followThroughCurve.toFixed(3)),
    upperBodyDeltas,
    headLayer: {
      pitch: Number(headNodPitch.toFixed(4)),
      yaw: Number(headEmphasisYaw.toFixed(4)),
      roll: Number(headTiltRoll.toFixed(4))
    },
    facialAccent: {
      browEmphasisLift: Number((vocalEmphasis * 0.012 + (activeCueType === "question" ? 0.01 : 0)).toFixed(4)),
      smileBoost: activeBeat.intent === "celebrate_takeaway" || activeBeat.intent === "return_to_audience" ? 0.25 : 0
    },
    variationSignature: plan.variation?.motionSignature || ""
  };
}

/**
 * Non-conflicting Bone-Ownership Layer Compositor.
 * Composites upper-body acting deltas and head-gaze deltas onto a canonical 25-bone pose
 * WITHOUT touching locomotion legs/hips OR any arm currently owned by Stage 4 IK!
 */
export function composeLayeredHumanoidPose(basePose, actingFrame, options = {}) {
  if (!basePose || !actingFrame) return basePose;
  const ikActiveSides = options.ikActiveSides || { left: false, right: false };
  const upperBodyWeight = clamp(Number(options.upperBodyWeight ?? 0.85), 0, 1);
  const headWeight = clamp(Number(options.headWeight ?? 0.75), 0, 1);

  const out = {};
  for (const name of CANONICAL_HUMANOID_BONES) {
    const src = basePose[name];
    out[name] = src ? [src[0] || 0, src[1] || 0, src[2] || 0] : [0, 0, 0];
  }
  if (basePose.hipsOffset) out.hipsOffset = [...basePose.hipsOffset];
  if (Number.isFinite(basePose.fingerCurlLeft)) out.fingerCurlLeft = basePose.fingerCurlLeft;
  if (Number.isFinite(basePose.fingerCurlRight)) out.fingerCurlRight = basePose.fingerCurlRight;

  const deltas = actingFrame.upperBodyDeltas || {};
  const allowedBones = new Set([...BONE_LAYER_MASKS.upper_body_torso]);
  if (!ikActiveSides.left) {
    for (const b of BONE_LAYER_MASKS.left_arm_gesture) allowedBones.add(b);
  }
  if (!ikActiveSides.right) {
    for (const b of BONE_LAYER_MASKS.right_arm_gesture) allowedBones.add(b);
  }

  for (const boneName of allowedBones) {
    const d = deltas[boneName];
    if (!d) continue;
    out[boneName][0] += (d[0] || 0) * upperBodyWeight;
    out[boneName][1] += (d[1] || 0) * upperBodyWeight;
    out[boneName][2] += (d[2] || 0) * upperBodyWeight;
  }

  // Head & neck layer (owns ONLY neck/head, cleanly additive before eye-leads-head coupling)
  if (actingFrame.headLayer && headWeight > 0) {
    const hl = actingFrame.headLayer;
    out.neck[0] += (hl.pitch || 0) * 0.40 * headWeight;
    out.neck[1] += (hl.yaw || 0) * 0.35 * headWeight;
    out.head[0] += (hl.pitch || 0) * 0.60 * headWeight;
    out.head[1] += (hl.yaw || 0) * 0.65 * headWeight;
    out.head[2] += (hl.roll || 0) * headWeight;
  }

  return clampCanonicalBoneLimits(out);
}
