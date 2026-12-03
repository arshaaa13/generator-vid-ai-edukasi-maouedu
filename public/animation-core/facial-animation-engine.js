// MaouEdu Evolution Phase 1 — Unified Expressive Facial Animation Engine (3D Rig + 2D Maou)
// Eliminates metronomic 3.4s blinking and binary 3-mood snapping by providing:
// 1. Deterministic irregular human/anime blink cadence + occasional double-blinks + fast-close/smooth-open curve
// 2. Smooth 6-emotion facial blending (neutral, explaining, thinking/curious, serious, shock/panic, eureka/happy, smirk)
// 3. Asymmetric expressive eyebrows + dialogue-driven micro-punctuation (questions, emphasis brackets, vocal peaks)
// 4. True head-local 3D eye tracking + subtle micro-saccades + eye-leads-head neck/head gaze coupling

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Deterministic hash in [0, 1) for reproducible MP4 exports (zero Math.random() flicker!)
function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// ============================================================================
// 1. NATURAL IRREGULAR BLINKING (WITH ASYMMETRIC LID VELOCITY & DOUBLE-BLINKS)
// ============================================================================

/**
 * Evaluates natural physiological blink closure in [0, 1] at deterministic timestamp `tSec`.
 * - Irregular intervals between 2.2s and 4.7s (never mechanical fixed 3.4s!)
 * - ~20% natural double-blinks (quick 0.24s second flutter)
 * - Asymmetric eyelid curve: fast snap shut (~55ms) + smooth controlled open (~115ms)
 * - Suppresses full blinks during wide-eyed panic/shock while keeping subtle flutter
 */
export function evaluateNaturalBlink(tSec = 0, {
  emotion = "explaining",
  gazeShiftSpeed = 0,
  seedOffset = 0
} = {}) {
  const t = Math.max(0, Number(tSec) || 0);
  if (emotion === "panic" || emotion === "shock") {
    return { blinkAmount: 0, isBlinking: false, blinkPhase: "open" };
  }

  // Walk deterministic irregular blink schedule up to t
  let cursor = 1.35 + hash01(1 + seedOffset) * 1.1;
  let idx = 1;
  while (cursor + 5.2 < t && idx < 400) {
    cursor += 2.25 + hash01(idx * 3.17 + seedOffset) * 2.45;
    idx++;
  }

  let bestClosure = 0;
  for (let k = 0; k < 4; k++) {
    const interval = 2.25 + hash01((idx + k) * 3.17 + seedOffset) * 2.45;
    const blinkStart = k === 0 ? cursor : cursor + interval;
    if (k > 0) cursor = blinkStart;

    const evalSingleBlink = (startSec) => {
      const dt = t - startSec;
      const closeDur = 0.058;
      const holdDur = 0.018;
      const openDur = 0.118;
      const total = closeDur + holdDur + openDur;
      if (dt < 0 || dt > total) return 0;
      if (dt < closeDur) {
        const u = dt / closeDur;
        return u * u * (3 - 2 * u);
      }
      if (dt < closeDur + holdDur) return 1.0;
      const u = (dt - closeDur - holdDur) / openDur;
      return Math.pow(1 - u, 1.75);
    };

    bestClosure = Math.max(bestClosure, evalSingleBlink(blinkStart));
    // Natural ~22% double-blink (classic expressive anime/human acting beat!)
    if (hash01((idx + k) * 7.31 + seedOffset) > 0.78) {
      bestClosure = Math.max(bestClosure, evalSingleBlink(blinkStart + 0.25) * 0.92);
    }
  }

  // Turn-triggered reflexive blink when gaze darts rapidly
  if (gazeShiftSpeed > 1.6) {
    bestClosure = Math.max(bestClosure, clamp((gazeShiftSpeed - 1.6) * 0.45, 0, 0.85));
  }

  const blinkAmount = clamp(bestClosure, 0, 1);
  return {
    blinkAmount,
    isBlinking: blinkAmount > 0.42,
    blinkPhase: blinkAmount > 0.82 ? "closed" : blinkAmount > 0.20 ? "half" : "open"
  };
}

// ============================================================================
// 2. EXPRESSIVE 7-EMOTION PROFILES & SMOOTH EMOTION BLENDING
// ============================================================================

export const FACIAL_EMOTION_PRESETS = Object.freeze({
  neutral: {
    leftBrowY: 0.088, rightBrowY: 0.088,
    leftBrowTilt: -0.06, rightBrowTilt: 0.06,
    upperLidOffset: -0.78, lowerLidSquint: 0.0,
    blushOpacity: 0.28, headTiltBias: 0.0
  },
  explaining: {
    leftBrowY: 0.094, rightBrowY: 0.096,
    leftBrowTilt: 0.06, rightBrowTilt: -0.08,
    upperLidOffset: -0.80, lowerLidSquint: 0.05,
    blushOpacity: 0.30, headTiltBias: 0.03
  },
  curious: {
    // Classic expressive asymmetric raised brow for curiosity / thinking!
    leftBrowY: 0.085, rightBrowY: 0.104,
    leftBrowTilt: -0.14, rightBrowTilt: -0.18,
    upperLidOffset: -0.76, lowerLidSquint: 0.06,
    blushOpacity: 0.28, headTiltBias: 0.10
  },
  thinking: {
    leftBrowY: 0.084, rightBrowY: 0.103,
    leftBrowTilt: -0.15, rightBrowTilt: -0.17,
    upperLidOffset: -0.74, lowerLidSquint: 0.08,
    blushOpacity: 0.26, headTiltBias: 0.11
  },
  smirk: {
    leftBrowY: 0.086, rightBrowY: 0.098,
    leftBrowTilt: -0.16, rightBrowTilt: -0.06,
    upperLidOffset: -0.70, lowerLidSquint: 0.16,
    blushOpacity: 0.28, headTiltBias: -0.06
  },
  serious: {
    leftBrowY: 0.081, rightBrowY: 0.081,
    leftBrowTilt: -0.24, rightBrowTilt: 0.24,
    upperLidOffset: -0.70, lowerLidSquint: 0.12,
    blushOpacity: 0.22, headTiltBias: -0.03
  },
  panic: {
    leftBrowY: 0.105, rightBrowY: 0.105,
    leftBrowTilt: 0.34, rightBrowTilt: -0.34,
    upperLidOffset: -0.94, lowerLidSquint: 0.0,
    blushOpacity: 0.18, headTiltBias: 0.0
  },
  shock: {
    leftBrowY: 0.106, rightBrowY: 0.106,
    leftBrowTilt: 0.36, rightBrowTilt: -0.36,
    upperLidOffset: -0.95, lowerLidSquint: 0.0,
    blushOpacity: 0.18, headTiltBias: 0.0
  },
  happy: {
    leftBrowY: 0.102, rightBrowY: 0.102,
    leftBrowTilt: 0.14, rightBrowTilt: -0.14,
    upperLidOffset: -0.72, lowerLidSquint: 0.26,
    blushOpacity: 0.42, headTiltBias: 0.04
  },
  eureka: {
    leftBrowY: 0.104, rightBrowY: 0.104,
    leftBrowTilt: 0.16, rightBrowTilt: -0.16,
    upperLidOffset: -0.74, lowerLidSquint: 0.24,
    blushOpacity: 0.40, headTiltBias: 0.02
  }
});

/**
 * Infers rich contextual dialogue-driven emotion & micro-accent from scene metadata + narration text!
 */
export function resolveDialogueFacialIntent({
  phase = "JADI",
  action = "",
  explicitEmotion = "",
  narration = "",
  sceneElapsedSec = 0,
  sceneDurationSec = 4.0,
  visemeState = null
} = {}) {
  const txt = String(narration || "");
  const raw = String(explicitEmotion || "").trim().toLowerCase();
  let targetEmotion = "explaining";

  if (raw && FACIAL_EMOTION_PRESETS[raw]) {
    targetEmotion = raw;
  } else if (action === "panic" || action === "cover_ears" || phase === "TAPI") {
    targetEmotion = /\b(bahaya|meledak|bocor|panik|awas|gagal|rusak)\b/i.test(txt) ? "panic" : "serious";
  } else if (action === "celebrate" || phase === "CLIMAX") {
    targetEmotion = "happy";
  } else if (/\?|kenapa|mengapa|bagaimana|apa yang/i.test(txt)) {
    targetEmotion = "curious";
  } else if (phase === "HOOK") {
    targetEmotion = "smirk";
  } else {
    targetEmotion = "explaining";
  }

  // Dialogue-driven punctuation pulse: raises brows subtly when speaking emphasized [bracket] words or questions!
  const p = clamp(sceneElapsedSec / Math.max(0.5, sceneDurationSec), 0, 1);
  let highlightBoost = 0;
  const brMatch = txt.match(/\[[^\]]+\]/);
  if (brMatch && txt.length > 4) {
    const brCenter = (brMatch.index + brMatch[0].length * 0.5) / txt.length;
    const dist = Math.abs(p - brCenter);
    if (dist < 0.18) {
      highlightBoost = Math.cos((dist / 0.18) * Math.PI * 0.5);
    }
  }
  const questionLift = txt.includes("?") && p > 0.55 ? Math.sin(((p - 0.55) / 0.45) * Math.PI) * 0.65 : 0;
  const vocalPulse = clamp((visemeState?.jawOpen || 0) * 0.65 + (visemeState?.voiceEnergy || 0) * 0.45, 0, 1);

  return {
    emotion: targetEmotion,
    dialogueAccent: clamp(highlightBoost * 0.8 + questionLift * 0.6 + vocalPulse * 0.4, 0, 1.25),
    isQuestionBeat: questionLift > 0.2,
    isEmphasisBeat: highlightBoost > 0.35
  };
}

/**
 * Evaluates smoothly-blended 3D/2D facial parameters across frames so emotion changes
 * interpolate organically instead of popping instantaneously.
 */
export function evaluateFacialExpressionState({
  prevState = null,
  dtSec = 0.033,
  tSec = 0,
  phase = "JADI",
  action = "",
  explicitEmotion = "",
  narration = "",
  sceneElapsedSec = 0,
  sceneDurationSec = 4.0,
  visemeState = null,
  gazeShiftSpeed = 0,
  seedOffset = 0
} = {}) {
  const intent = resolveDialogueFacialIntent({
    phase,
    action,
    explicitEmotion,
    narration,
    sceneElapsedSec,
    sceneDurationSec,
    visemeState
  });
  const target = FACIAL_EMOTION_PRESETS[intent.emotion] || FACIAL_EMOTION_PRESETS.explaining;

  // Time-consistent exponential emotion blend (instant snap on seek/unit jump, buttery 0.16s blend during playback!)
  const alpha = !prevState || !Number.isFinite(dtSec) || dtSec <= 0 || dtSec > 0.35 ? 1.0 : clamp(1 - Math.exp(-dtSec / 0.16), 0.14, 1.0);
  const blendField = (k) => (prevState && Number.isFinite(prevState[k]) ? lerp(prevState[k], target[k], alpha) : target[k]);

  const blink = evaluateNaturalBlink(tSec, {
    emotion: intent.emotion,
    gazeShiftSpeed,
    seedOffset
  });

  const browPunctuation = intent.dialogueAccent * 0.011 + Math.sin(tSec * 2.4) * 0.0015;
  const leftBrowY = blendField("leftBrowY") + browPunctuation;
  const rightBrowY = blendField("rightBrowY") + browPunctuation * (intent.isQuestionBeat ? 1.35 : 1.0);
  const leftBrowTilt = blendField("leftBrowTilt") + (intent.isEmphasisBeat ? 0.06 : 0);
  const rightBrowTilt = blendField("rightBrowTilt") - (intent.isEmphasisBeat ? 0.06 : 0);
  const upperLidOffset = blendField("upperLidOffset");
  const lowerLidSquint = blendField("lowerLidSquint") + (intent.emotion === "happy" || intent.emotion === "eureka" ? (visemeState?.voiceEnergy || 0) * 0.06 : 0);
  const blushOpacity = blendField("blushOpacity");
  const headTiltBias = blendField("headTiltBias");

  const finalUpperLidRotX = upperLidOffset + lowerLidSquint * 0.38 + blink.blinkAmount * 0.92;

  return {
    emotion: intent.emotion,
    dialogueAccent: Number(intent.dialogueAccent.toFixed(3)),
    isQuestionBeat: intent.isQuestionBeat,
    isEmphasisBeat: intent.isEmphasisBeat,
    blinkAmount: Number(blink.blinkAmount.toFixed(4)),
    isBlinking: blink.isBlinking,
    blinkPhase: blink.blinkPhase,
    leftBrowY,
    rightBrowY,
    leftBrowTilt,
    rightBrowTilt,
    upperLidOffset,
    lowerLidSquint,
    finalUpperLidRotX,
    blushOpacity,
    headTiltBias
  };
}

// ============================================================================
// 3. TRUE HEAD-LOCAL 3D EYE TRACKING & NATURAL MICRO-SACCADES
// ============================================================================

/**
 * Projects a 3D world-space gaze target into the character's exact posed HEAD local space!
 * Fixes cross-eyed / wrong-direction pupil shifts whenever the character turns 45°–180°.
 * Also adds deterministic physiological micro-saccades and returns subtle head/neck follow deltas.
 */
export function evaluateHeadLocalGaze(THREE, headObj, gazeTargetWorld = [0, 1.0, 2.0], tSec = 0) {
  let localX = 0;
  let localY = 0;
  let localZ = 1.5;

  if (headObj && typeof headObj.worldToLocal === "function" && Array.isArray(gazeTargetWorld)) {
    const v = new THREE.Vector3(gazeTargetWorld[0], gazeTargetWorld[1], gazeTargetWorld[2]);
    headObj.worldToLocal(v);
    localX = v.x;
    localY = v.y;
    localZ = v.z;
  }

  // Deterministic subtle human micro-saccades (~every 1.4s tiny eye dart so gaze feels alive!)
  const saccBucket = Math.floor(tSec / 1.45);
  const saccX = (hash01(saccBucket * 5.71) - 0.5) * 0.0028;
  const saccY = (hash01(saccBucket * 9.13) - 0.5) * 0.0018;

  const forwardDist = Math.max(0.28, Math.abs(localZ));
  const yawAngle = Math.atan2(localX, forwardDist);
  const pitchAngle = Math.atan2(localY, forwardDist);

  // Calibrated iris socket travel inside sclera sphere (prevents pupil clipping into eyelid!)
  const irisX = clamp(yawAngle * 0.015 + saccX, -0.0105, 0.0105);
  const irisY = clamp(pitchAngle * 0.012 + saccY, -0.0075, 0.0075);

  // Eye-leads-head natural neck/head turn suggestion (gentle fraction so gaze leads body naturally)
  const headLeadYaw = clamp(yawAngle * 0.24, -0.34, 0.34);
  const headLeadPitch = clamp(-pitchAngle * 0.18, -0.22, 0.24);

  return {
    irisX,
    irisY,
    yawAngle,
    pitchAngle,
    headLeadYaw,
    headLeadPitch
  };
}
