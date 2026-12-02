// MaouEdu Animation Core — Real Audio-Driven Phoneme & Viseme Lip-Sync Engine (Sprint 1)
// Extracts real per-frame speech RMS loudness & spectral zero-crossing rate (ZCR) directly from
// synthesized AudioBuffers (ElevenLabs / 91% Algenib + DSP / Piper / gTTS) and fuses them with
// an Indonesian/English phoneme-to-viseme timeline for smooth A, I, U, E, O, closed mouth shapes.
// Honest fallback: explicitly labels `syncSource` when no AudioBuffer is present yet.

export const VISEME_KEYS = Object.freeze(["closed", "A", "I", "U", "E", "O"]);

export const VISEME_SHAPES = Object.freeze({
  closed: Object.freeze({
    jawOpen: 0.0,
    mouthWidth: 0.92,
    mouthHeight: 0.08,
    lipRound: 0.0,
    lipProtrude: 0.0,
    teethVisible: 0.0,
    tongueVisible: 0.0
  }),
  A: Object.freeze({
    jawOpen: 1.0,
    mouthWidth: 1.12,
    mouthHeight: 1.05,
    lipRound: 0.22,
    lipProtrude: 0.06,
    teethVisible: 0.62,
    tongueVisible: 0.96
  }),
  I: Object.freeze({
    jawOpen: 0.36,
    mouthWidth: 1.48,
    mouthHeight: 0.36,
    lipRound: 0.0,
    lipProtrude: 0.0,
    teethVisible: 1.0,
    tongueVisible: 0.14
  }),
  U: Object.freeze({
    jawOpen: 0.44,
    mouthWidth: 0.56,
    mouthHeight: 0.52,
    lipRound: 1.0,
    lipProtrude: 0.85,
    teethVisible: 0.0,
    tongueVisible: 0.10
  }),
  E: Object.freeze({
    jawOpen: 0.64,
    mouthWidth: 1.32,
    mouthHeight: 0.62,
    lipRound: 0.06,
    lipProtrude: 0.0,
    teethVisible: 0.84,
    tongueVisible: 0.45
  }),
  O: Object.freeze({
    jawOpen: 0.84,
    mouthWidth: 0.72,
    mouthHeight: 0.92,
    lipRound: 0.92,
    lipProtrude: 0.58,
    teethVisible: 0.16,
    tongueVisible: 0.55
  })
});

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

const audioEnvelopeCache = new WeakMap();
const textTimelineCache = new Map();

/**
 * Normalizes Indonesian/English script text into pronounceable phonetic characters for viseme mapping.
 */
export function normalizeTextForVisemes(rawText = "") {
  return String(rawText || "")
    .replace(/\[([^\]]+)\]/g, "$1")
    .replace(/\bmg\/l\b/gi, "miligram per liter")
    .replace(/\bph\b/gi, "peha")
    .replace(/\bmm\b/gi, "milimeter")
    .replace(/\bcm\b/gi, "sentimeter")
    .replace(/\bkm\b/gi, "kilometer")
    .replace(/%/g, " persen ")
    .replace(/°c/gi, " derajat selsius ")
    .replace(/\d+/g, (num) => {
      const map = { "0": "nol", "1": "satu", "2": "dua", "3": "tiga", "4": "empat", "5": "lima", "6": "enam", "7": "tujuh", "8": "delapan", "9": "sembilan" };
      return num.split("").map((d) => map[d] || "").join(" ");
    })
    .toLowerCase()
    .replace(/[^a-z\s.,!?;:\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Analyzes an actual Web Audio API AudioBuffer (or PCM Float32Array + sampleRate) once and caches
 * a 60 Hz real-speech RMS loudness + spectral Zero-Crossing Rate (ZCR) envelope.
 * Used identically for real-time preview AND deterministic 30 FPS offline MP4 export (ZERO fake sine waves!).
 */
export function analyzeAudioBufferEnvelope(audioBuffer, sampleFps = 60) {
  if (!audioBuffer) return null;
  if (typeof audioBuffer === "object" && audioEnvelopeCache.has(audioBuffer)) {
    return audioEnvelopeCache.get(audioBuffer);
  }

  let pcm = null;
  let sampleRate = 48000;
  let durationSec = 0;

  if (typeof audioBuffer.getChannelData === "function") {
    const chCount = Math.max(1, audioBuffer.numberOfChannels || 1);
    sampleRate = audioBuffer.sampleRate || 48000;
    const len = audioBuffer.length || 0;
    durationSec = audioBuffer.duration || len / sampleRate;
    if (chCount === 1) {
      pcm = audioBuffer.getChannelData(0);
    } else {
      const ch0 = audioBuffer.getChannelData(0);
      const ch1 = audioBuffer.getChannelData(1);
      pcm = new Float32Array(len);
      for (let i = 0; i < len; i++) pcm[i] = (ch0[i] + ch1[i]) * 0.5;
    }
  } else if (audioBuffer.pcm instanceof Float32Array) {
    pcm = audioBuffer.pcm;
    sampleRate = audioBuffer.sampleRate || 48000;
    durationSec = audioBuffer.durationSec || pcm.length / sampleRate;
  }

  if (!pcm || pcm.length === 0 || !Number.isFinite(durationSec) || durationSec <= 0) {
    return null;
  }

  const fps = Math.max(30, Math.min(120, Math.round(sampleFps)));
  const frameCount = Math.max(1, Math.ceil(durationSec * fps));
  const samplesPerFrame = Math.max(1, Math.floor(sampleRate / fps));
  const rawRms = new Float32Array(frameCount);
  const zcr = new Float32Array(frameCount);

  for (let f = 0; f < frameCount; f++) {
    const start = Math.min(pcm.length - 1, Math.floor((f / fps) * sampleRate));
    const end = Math.min(pcm.length, start + samplesPerFrame);
    const n = Math.max(1, end - start);
    let sumSq = 0;
    let crossings = 0;
    let prev = pcm[start];
    for (let i = start; i < end; i++) {
      const v = pcm[i];
      sumSq += v * v;
      if ((v >= 0 && prev < 0) || (v < 0 && prev >= 0)) crossings++;
      prev = v;
    }
    rawRms[f] = Math.sqrt(sumSq / n);
    // Normalize ZCR (speech vowels typically 0.01..0.09 crossings/sample; fricatives/sibilants 0.14..0.38)
    zcr[f] = clamp((crossings / n) / 0.28, 0, 1);
  }

  // Adaptive 95th-percentile loudness calibration so quiet ElevenLabs takes & loud Algenib takes normalize cleanly
  const sorted = Array.from(rawRms).sort((a, b) => a - b);
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] || 0.08;
  const normScale = p95 > 0.008 ? 1 / p95 : 1;

  const rms = new Float32Array(frameCount);
  let activeStartIdx = -1;
  let activeEndIdx = -1;
  let activeFrames = 0;
  let prevSmoothed = 0;

  for (let f = 0; f < frameCount; f++) {
    const normalized = clamp(rawRms[f] * normScale, 0, 1.15);
    // Asymmetric attack/release smoothing: snappy mouth opening (0.58), smooth natural closing (0.34)
    const alpha = normalized >= prevSmoothed ? 0.58 : 0.34;
    const sm = prevSmoothed + (Math.min(1, normalized) - prevSmoothed) * alpha;
    prevSmoothed = sm;
    rms[f] = sm;
    if (sm >= 0.065) {
      if (activeStartIdx < 0) activeStartIdx = f;
      activeEndIdx = f;
      activeFrames++;
    }
  }

  const result = {
    fps,
    frameCount,
    durationSec,
    rms,
    zcr,
    activeStartSec: activeStartIdx >= 0 ? activeStartIdx / fps : 0,
    activeEndSec: activeEndIdx >= 0 ? Math.min(durationSec, (activeEndIdx + 1) / fps) : durationSec,
    speechFrameRatio: Number((activeFrames / frameCount).toFixed(3))
  };

  if (typeof audioBuffer === "object") {
    audioEnvelopeCache.set(audioBuffer, result);
  }
  return result;
}

/**
 * Samples the real analyzed AudioBuffer RMS & ZCR at exact playback time `tSec`.
 */
export function sampleAudioEnvelopeAtTime(envelope, tSec = 0) {
  if (!envelope || !envelope.rms?.length) {
    return { rms: 0, zcr: 0, inRange: false };
  }
  if (tSec < 0 || tSec > envelope.durationSec + 0.02) {
    return { rms: 0, zcr: 0, inRange: false };
  }
  const fPos = clamp(tSec * envelope.fps, 0, envelope.frameCount - 1);
  const i0 = Math.floor(fPos);
  const i1 = Math.min(envelope.frameCount - 1, i0 + 1);
  const frac = fPos - i0;
  return {
    rms: lerp(envelope.rms[i0], envelope.rms[i1], frac),
    zcr: lerp(envelope.zcr[i0], envelope.zcr[i1], frac),
    inRange: true
  };
}

/**
 * Compiles Indonesian/English narration text into a timed sequence of canonical visemes
 * (`closed`, `A`, `I`, `U`, `E`, `O`) mapped strictly onto `[activeStartSec, activeEndSec]`.
 */
export function compileTextVisemeTimeline(rawText = "", durationSec = 4.0, activeStartSec = 0, activeEndSec = null) {
  const clean = normalizeTextForVisemes(rawText);
  const effEnd = Number.isFinite(activeEndSec) && activeEndSec > activeStartSec + 0.08 ? activeEndSec : Math.max(0.2, durationSec);
  const cacheKey = `${clean}::${activeStartSec.toFixed(2)}::${effEnd.toFixed(2)}`;
  if (textTimelineCache.has(cacheKey)) {
    return textTimelineCache.get(cacheKey);
  }

  const tokens = [];
  let i = 0;
  while (i < clean.length) {
    const ch = clean[i];
    const next = clean[i + 1] || "";
    const pair = ch + next;

    if (pair === "ai" || pair === "ay") {
      tokens.push({ viseme: "A", weight: 1.05, isVowel: true });
      tokens.push({ viseme: "I", weight: 0.75, isVowel: true });
      i += 2;
      continue;
    }
    if (pair === "au" || pair === "aw") {
      tokens.push({ viseme: "A", weight: 0.95, isVowel: true });
      tokens.push({ viseme: "U", weight: 0.85, isVowel: true });
      i += 2;
      continue;
    }
    if (pair === "oi" || pair === "oy") {
      tokens.push({ viseme: "O", weight: 0.95, isVowel: true });
      tokens.push({ viseme: "I", weight: 0.75, isVowel: true });
      i += 2;
      continue;
    }
    if (pair === "ee" || pair === "ea") {
      tokens.push({ viseme: "I", weight: 1.25, isVowel: true });
      i += 2;
      continue;
    }
    if (pair === "oo" || pair === "ou") {
      tokens.push({ viseme: "U", weight: 1.2, isVowel: true });
      i += 2;
      continue;
    }

    if (ch === "a") {
      tokens.push({ viseme: "A", weight: 1.25, isVowel: true });
    } else if (ch === "i" || ch === "y") {
      tokens.push({ viseme: "I", weight: 1.15, isVowel: true });
    } else if (ch === "u" || ch === "w") {
      tokens.push({ viseme: "U", weight: 1.2, isVowel: true });
    } else if (ch === "e") {
      tokens.push({ viseme: "E", weight: 1.15, isVowel: true });
    } else if (ch === "o") {
      tokens.push({ viseme: "O", weight: 1.25, isVowel: true });
    } else if (ch === "p" || ch === "b" || ch === "m") {
      // Bilabial lip closure
      tokens.push({ viseme: "closed", weight: 0.45, isBilabial: true });
    } else if (ch === "f" || ch === "v") {
      tokens.push({ viseme: "I", weight: 0.40, isFricative: true });
    } else if (ch === "," || ch === ";" || ch === ":") {
      tokens.push({ viseme: "closed", weight: 1.6, isPause: true });
    } else if (ch === "." || ch === "!" || ch === "?") {
      tokens.push({ viseme: "closed", weight: 2.4, isPause: true });
    } else if (ch === " ") {
      tokens.push({ viseme: "closed", weight: 0.32, isSpace: true });
    } else if (/[a-z]/.test(ch)) {
      // Anticipatory coarticulation: look ahead 1-2 letters for upcoming vowel
      const look = clean.slice(i + 1, i + 3);
      const upcoming = look.includes("a")
        ? "A"
        : look.includes("o")
          ? "O"
          : look.includes("u")
            ? "U"
            : look.includes("i")
              ? "I"
              : look.includes("e")
                ? "E"
                : "E";
      tokens.push({ viseme: upcoming, weight: 0.36, isConsonant: true });
    }
    i++;
  }

  if (tokens.length === 0) {
    // Fallback neutral syllabic cadence when text is empty
    tokens.push(
      { viseme: "A", weight: 1.0, isVowel: true },
      { viseme: "E", weight: 1.0, isVowel: true },
      { viseme: "I", weight: 1.0, isVowel: true },
      { viseme: "O", weight: 1.0, isVowel: true },
      { viseme: "U", weight: 1.0, isVowel: true }
    );
  }

  const totalWeight = tokens.reduce((acc, t) => acc + t.weight, 0) || 1;
  const span = Math.max(0.12, effEnd - activeStartSec);
  const segments = [];
  let cursor = activeStartSec;
  for (const tok of tokens) {
    const dur = (tok.weight / totalWeight) * span;
    segments.push({
      viseme: tok.viseme,
      startSec: cursor,
      endSec: cursor + dur,
      isPause: Boolean(tok.isPause),
      isBilabial: Boolean(tok.isBilabial),
      isVowel: Boolean(tok.isVowel)
    });
    cursor += dur;
  }

  if (textTimelineCache.size > 160) {
    const firstKey = textTimelineCache.keys().next().value;
    textTimelineCache.delete(firstKey);
  }
  textTimelineCache.set(cacheKey, segments);
  return segments;
}

/**
 * Evaluates smooth blended viseme weights & anatomical mouth morph parameters by fusing:
 *  1) Real AudioBuffer speech RMS & ZCR (primary source during offline MP4 export & synced playback), OR
 *  2) Live Web Audio Analyser energy + script phoneme timeline, OR
 *  3) Explicitly-labeled `script_phoneme_fallback` when no audio is active yet.
 */
export function evaluateAudioDrivenViseme({
  text = "",
  audioBuffer = null,
  audioEnvelope = null,
  sceneElapsedSec = 0,
  sceneDurationSec = 4.2,
  playbackRate = 1.0,
  liveVoiceEnergy = null,
  emotion = "neutral"
} = {}) {
  const rate = Number.isFinite(playbackRate) && playbackRate > 0.25 ? playbackRate : 1.0;
  const env = audioEnvelope || (audioBuffer ? analyzeAudioBufferEnvelope(audioBuffer) : null);

  let syncSource = "script_phoneme_fallback";
  let voiceEnergy = 0;
  let spectralZcr = 0.25;
  let activeStartSec = 0;
  let activeEndSec = Math.max(0.25, sceneDurationSec);

  if (env) {
    const audioSampleT = Math.max(0, sceneElapsedSec * rate);
    const sampled = sampleAudioEnvelopeAtTime(env, audioSampleT);
    voiceEnergy = sampled.rms;
    spectralZcr = sampled.zcr;
    activeStartSec = env.activeStartSec / rate;
    activeEndSec = env.activeEndSec / rate;
    syncSource = "audio_buffer_phoneme_fused";
  } else if (Number.isFinite(liveVoiceEnergy)) {
    voiceEnergy = clamp(liveVoiceEnergy, 0, 1);
    syncSource = voiceEnergy > 0.03 ? "live_analyser_phoneme_fused" : "live_analyser_silent";
  } else {
    // Explicit fallback when neither AudioBuffer nor live analyser is supplied
    voiceEnergy = 0;
    syncSource = "script_phoneme_fallback";
  }

  const segments = compileTextVisemeTimeline(text, sceneDurationSec, activeStartSec, activeEndSec);
  const t = Math.max(0, sceneElapsedSec);

  // Locate current & adjacent phoneme segment for smooth coarticulated transitions
  let segIdx = segments.length - 1;
  for (let i = 0; i < segments.length; i++) {
    if (t <= segments[i].endSec) {
      segIdx = i;
      break;
    }
  }
  const curSeg = segments[segIdx] || { viseme: "closed", startSec: 0, endSec: 0.1 };
  const nextSeg = segments[Math.min(segments.length - 1, segIdx + 1)] || curSeg;
  const segDur = Math.max(0.02, curSeg.endSec - curSeg.startSec);
  const segU = clamp((t - curSeg.startSec) / segDur, 0, 1);

  const weights = { closed: 0, A: 0, I: 0, U: 0, E: 0, O: 0 };
  const speechThreshold = env ? 0.055 : 0.035;
  const isSpeaking = voiceEnergy >= speechThreshold;

  if (!isSpeaking) {
    weights.closed = 1.0;
  } else {
    // Cross-fade into next viseme in the final 30% of each phoneme segment for smooth mouth transitions
    const blendNext = segU > 0.70 ? (segU - 0.70) / 0.30 : 0;
    let primaryV = curSeg.viseme;
    let secondaryV = nextSeg.viseme;

    // If audio is strongly loud right across a space/punctuation misalignment, use ZCR to pick natural vowel instead of freezing shut!
    if (primaryV === "closed" && !curSeg.isBilabial && voiceEnergy > 0.22) {
      primaryV = spectralZcr > 0.48 ? "I" : spectralZcr > 0.28 ? "E" : voiceEnergy > 0.55 ? "A" : "O";
    }
    if (secondaryV === "closed" && !nextSeg.isBilabial && voiceEnergy > 0.22) {
      secondaryV = primaryV;
    }

    const openDrive = clamp((voiceEnergy - speechThreshold) / (0.82 - speechThreshold), 0.18, 1.0);
    const wPrimary = (1 - blendNext) * openDrive;
    const wSecondary = blendNext * openDrive;
    weights[primaryV] = (weights[primaryV] || 0) + wPrimary;
    weights[secondaryV] = (weights[secondaryV] || 0) + wSecondary;
    weights.closed = Math.max(0, 1 - (wPrimary + wSecondary));

    // Normalize weights to sum = 1.0
    const wSum = Object.values(weights).reduce((a, b) => a + b, 0) || 1;
    for (const k of VISEME_KEYS) weights[k] = Number((weights[k] / wSum).toFixed(4));
  }

  // Blend anatomical mouth morph targets from viseme weights
  let jawOpen = 0;
  let mouthWidth = 0;
  let mouthHeight = 0;
  let lipRound = 0;
  let lipProtrude = 0;
  let teethVisible = 0;
  let tongueVisible = 0;
  let activeViseme = "closed";
  let bestW = -1;

  for (const k of VISEME_KEYS) {
    const w = weights[k] || 0;
    if (w > bestW) {
      bestW = w;
      activeViseme = k;
    }
    const sh = VISEME_SHAPES[k];
    jawOpen += sh.jawOpen * w;
    mouthWidth += sh.mouthWidth * w;
    mouthHeight += sh.mouthHeight * w;
    lipRound += sh.lipRound * w;
    lipProtrude += sh.lipProtrude * w;
    teethVisible += sh.teethVisible * w;
    tongueVisible += sh.tongueVisible * w;
  }

  // Emotion-dependent modulation (smile corner lift, panic vertical stretch, sarcastic asymmetry)
  const emo = String(emotion || "neutral").toLowerCase();
  let cornerSmile = 0.12;
  let smirkSkew = 0;
  if (emo === "panic" || emo === "shock" || emo === "tapi") {
    jawOpen = Math.max(jawOpen, isSpeaking ? jawOpen * 1.12 : 0.42);
    mouthHeight = Math.max(mouthHeight, isSpeaking ? mouthHeight * 1.14 : 0.56);
    mouthWidth *= 0.86;
    cornerSmile = -0.35;
  } else if (emo === "happy" || emo === "celebrate" || emo === "climax" || emo === "eureka") {
    mouthWidth *= 1.08;
    cornerSmile = 0.55;
  } else if (emo === "sarcastic" || emo === "smirk") {
    mouthWidth *= 1.04;
    cornerSmile = 0.34;
    smirkSkew = 0.28;
  } else if (emo === "explaining" || emo === "jadi") {
    cornerSmile = 0.18;
  }

  return {
    activeViseme,
    weights,
    jawOpen: Number(clamp(jawOpen, 0, 1.15).toFixed(4)),
    mouthWidth: Number(clamp(mouthWidth, 0.48, 1.60).toFixed(4)),
    mouthHeight: Number(clamp(mouthHeight, 0.06, 1.25).toFixed(4)),
    lipRound: Number(clamp(lipRound, 0, 1).toFixed(4)),
    lipProtrude: Number(clamp(lipProtrude, 0, 1).toFixed(4)),
    teethVisible: Number(clamp(teethVisible, 0, 1).toFixed(4)),
    tongueVisible: Number(clamp(tongueVisible, 0, 1).toFixed(4)),
    cornerSmile: Number(cornerSmile.toFixed(3)),
    smirkSkew: Number(smirkSkew.toFixed(3)),
    voiceEnergy: Number(voiceEnergy.toFixed(4)),
    spectralZcr: Number(spectralZcr.toFixed(4)),
    isSpeaking,
    emotion: emo,
    syncSource
  };
}

/**
 * High-Craft 2D Anime Cel Viseme Mouth Renderer (A, I, U, E, O, closed)
 * Shared by Anime 2D MAPPA Host Cel & 3D Maou Presenter Overlay.
 */
export function drawAnimeVisemeMouth2D(ctx, { x, y, baseW, visemeState, poseKey = "pose_default_smirk" }) {
  if (!ctx || !visemeState) return;
  const v = visemeState;
  const open = clamp(v.jawOpen || 0, 0, 1.15);

  // When fully closed during silence/bilabial, leave clean artwork mouth or draw subtle closed cel lip on panic/neutral
  if (open < 0.08 && v.activeViseme === "closed") {
    return;
  }

  const effectiveH =
    v.activeViseme === "I"
      ? Math.max(v.mouthHeight || 0.36, 0.52)
      : v.activeViseme === "E"
        ? Math.max(v.mouthHeight || 0.62, 0.72)
        : (v.mouthHeight || 0.25);

  const mw = Math.max(5, baseW * (v.mouthWidth || 1.0));
  const mh = Math.max(3.6, baseW * 0.48 * effectiveH);
  const round = clamp(v.lipRound || 0, 0, 1);
  const smileY = (v.cornerSmile || 0) * mh * 0.22;
  const skewY = (v.smirkSkew || 0) * mh * 0.16;

  ctx.save();
  ctx.translate(x, y);

  // 0. Soft feathered skin-matched concealer over base painted closed mouth line
  //    (eliminates painted smirk corners sticking out beside narrow rounded U & O visemes!)
  const maskRx = Math.max(baseW * 0.72, mw * 0.56);
  const maskRy = Math.max(baseW * 0.25, mh * 0.60);
  const skinGrad = ctx.createRadialGradient(0, 0, Math.min(maskRx, maskRy) * 0.28, 0, 0, maskRx);
  skinGrad.addColorStop(0, "rgba(232, 203, 193, 0.99)");
  skinGrad.addColorStop(0.72, "rgba(229, 199, 188, 0.95)");
  skinGrad.addColorStop(1, "rgba(229, 199, 188, 0)");
  ctx.fillStyle = skinGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, maskRx, maskRy, 0, 0, Math.PI * 2);
  ctx.fill();

  // 1. Oral Cavity Shape (distinct MAPPA cel geometry: O/U rounded vs I/E wide vs A deep!)
  ctx.fillStyle = "#3b0a18";
  ctx.strokeStyle = "#11131c";
  ctx.lineWidth = Math.max(1.25, baseW * 0.044);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  ctx.beginPath();
  if (round >= 0.65) {
    // Viseme O / U: clean compact rounded anime lip aperture
    const rx = v.activeViseme === "U" ? mw * 0.40 : mw * 0.42;
    const ry = v.activeViseme === "U" ? mh * 0.46 : mh * 0.52;
    ctx.ellipse(0, mh * 0.04, rx, ry, 0, 0, Math.PI * 2);
  } else {
    // Viseme A / E / I: sculpted anime upper & lower lip curves
    const halfW = mw * 0.47;
    const topMidY = -mh * 0.36;
    const botMidY = mh * 0.58;
    ctx.moveTo(-halfW, -smileY + skewY);
    ctx.quadraticCurveTo(0, topMidY, halfW, -smileY - skewY);
    ctx.quadraticCurveTo(halfW * 0.88, botMidY * 0.88, 0, botMidY);
    ctx.quadraticCurveTo(-halfW * 0.88, botMidY * 0.88, -halfW, -smileY + skewY);
  }
  ctx.closePath();
  ctx.fill();

  // Clip teeth & tongue neatly inside the oral cavity!
  ctx.save();
  ctx.clip();

  // 2. Two-Tone Anime Pink Tongue (strongest on A, E & O)
  if ((v.tongueVisible || 0) > 0.25 && mh > 3.8 && v.activeViseme !== "I") {
    ctx.fillStyle = "#e11d48";
    ctx.beginPath();
    ctx.ellipse(0, mh * 0.42, mw * 0.34, mh * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fda4af";
    ctx.beginPath();
    ctx.ellipse(0, mh * 0.36, mw * 0.20, mh * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Crisp Gleaming Anime Teeth Band (iconic clenched white teeth on I; clean upper teeth strip on E & A!)
  if ((v.teethVisible || 0) > 0.28) {
    const teethAlpha = clamp(v.teethVisible, 0.55, 1.0);
    ctx.fillStyle = `rgba(255, 255, 255, ${teethAlpha})`;
    if (v.activeViseme === "I") {
      // Wide gleaming clenched anime "I" grin with crisp horizontal bite seam
      const teethW = mw * 0.80;
      const teethH = mh * 0.86;
      ctx.beginPath();
      ctx.rect(-teethW * 0.5, -mh * 0.40, teethW, teethH);
      ctx.fill();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.65)";
      ctx.lineWidth = Math.max(0.8, baseW * 0.02);
      ctx.beginPath();
      ctx.moveTo(-teethW * 0.48, mh * 0.06);
      ctx.lineTo(teethW * 0.48, mh * 0.06);
      ctx.stroke();
    } else {
      const teethH = Math.max(2.2, mh * (v.activeViseme === "E" ? 0.38 : 0.26));
      ctx.beginPath();
      ctx.rect(-mw * 0.44, -mh * 0.38, mw * 0.88, teethH);
      ctx.fill();
    }
  }
  ctx.restore();

  // Re-stroke crisp refined MAPPA anime ink outline over clipped interior
  ctx.stroke();

  // Subtle lower-lip anime shadow accent beneath mouth (adds depth on U, O & A)
  if (round >= 0.5 || open >= 0.55) {
    ctx.strokeStyle = "rgba(92, 58, 52, 0.48)";
    ctx.lineWidth = Math.max(1.0, baseW * 0.035);
    ctx.beginPath();
    ctx.arc(0, mh * 0.62, mw * 0.18, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  }

  ctx.restore();
}
