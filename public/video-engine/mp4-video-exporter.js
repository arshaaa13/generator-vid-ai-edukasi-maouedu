// MaouEdu Video Engine — Deterministic Frame-by-Frame H.264 + AAC MP4 Video Exporter
// Uses browser WebCodecs (VideoEncoder + AudioEncoder) + mp4-muxer@5 for zero-dropped-frame
// crisp 30fps MP4 rendering with Blank-Frame Guard, DynamicsCompressor + Soft-Limiter (zero audio clipping),
// exact AV duration alignment, and multi-aspect-ratio support (9:16, 1:1, 16:9).

let cachedMp4Muxer = null;

async function loadMp4Muxer() {
  if (cachedMp4Muxer) return cachedMp4Muxer;
  cachedMp4Muxer = await import("https://cdn.jsdelivr.net/npm/mp4-muxer@5/+esm");
  return cachedMp4Muxer;
}

function gcd(a, b) {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function computeAspectLabel(w, h) {
  const d = gcd(w, h);
  return `${Math.round(w / d)}:${Math.round(h / d)}`;
}

// Mix all scene AudioBuffers sequentially (+ optional gentle BGM) into one clean stereo AudioBuffer
// with master DynamicsCompressor + sample-accurate soft-limiter so audio clipping is guaranteed zero.
async function renderTimelineAudioOffline(sceneTimings, sampleRate = 48000, includeBgm = false, exactTotalSec = null) {
  const sumSec = sceneTimings.reduce((acc, s) => acc + s.durationSec, 0);
  const totalSec = Number.isFinite(exactTotalSec) && exactTotalSec > 0 ? exactTotalSec : sumSec;
  const totalFrames = Math.max(1, Math.round(totalSec * sampleRate));
  const offline = new OfflineAudioContext(2, totalFrames, sampleRate);

  const masterGain = offline.createGain();
  masterGain.gain.value = 0.94;

  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.value = -5.5;
  compressor.knee.value = 8.0;
  compressor.ratio.value = 10.0;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.12;

  masterGain.connect(compressor);
  compressor.connect(offline.destination);

  let cursorSec = 0;
  for (const st of sceneTimings) {
    if (st.audioBuffer && !st.muted && cursorSec < totalSec) {
      const src = offline.createBufferSource();
      src.buffer = st.audioBuffer;
      if (st.playbackRate && Number.isFinite(st.playbackRate)) {
        src.playbackRate.value = st.playbackRate;
      }

      const hp = offline.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 85;

      const presence = offline.createBiquadFilter();
      presence.type = "peaking";
      presence.frequency.value = 3000;
      presence.Q.value = 0.9;
      presence.gain.value = 2.4;

      // Support Sprint 3 Timeline Audio Sync (offsetSec, volume, muted) while keeping 8ms click-free fades!
      const rawOffset = Number.isFinite(Number(st.audioOffsetSec)) ? Number(st.audioOffsetSec) : 0;
      const gainVol = Number.isFinite(Number(st.volume)) ? Math.max(0, Math.min(1.5, Number(st.volume))) : 1.0;
      const startAt = Math.min(totalSec, cursorSec + Math.max(0, rawOffset));
      const bufferSeek = rawOffset < 0 ? Math.min(st.audioBuffer.duration - 0.05, Math.abs(rawOffset)) : 0;
      const maxPlayable = Math.max(0.04, Math.min(st.durationSec - Math.max(0, rawOffset), totalSec - startAt));

      const env = offline.createGain();
      env.gain.setValueAtTime(0.0001, startAt);
      env.gain.linearRampToValueAtTime(Math.max(0.0001, gainVol), Math.min(startAt + 0.008, startAt + maxPlayable * 0.25));
      env.gain.setValueAtTime(Math.max(0.0001, gainVol), Math.max(startAt + 0.01, startAt + maxPlayable - 0.012));
      env.gain.linearRampToValueAtTime(0.0001, startAt + maxPlayable);

      src.connect(hp);
      hp.connect(presence);
      presence.connect(env);
      env.connect(masterGain);
      src.start(startAt, Math.max(0, bufferSeek), maxPlayable);
    }
    cursorSec += st.durationSec;
  }

  if (includeBgm) {
    const notes = [110, 130.81, 146.83, 130.81, 98, 110, 164.81, 146.83];
    for (let step = 0, t = 0; t < totalSec - 0.1; step++, t += 0.38) {
      const osc = offline.createOscillator();
      const gain = offline.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(notes[step % notes.length], t);
      gain.gain.setValueAtTime(0.008, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(t);
      osc.stop(Math.min(totalSec, t + 0.36));
    }
  }

  const rendered = await offline.startRendering();

  // Sample-level soft-knee limiter pass: guarantees maxAudioPeak <= 0.985 & zero hard clipping
  let maxAudioPeak = 0;
  let clippedSamplesPrevented = 0;
  for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
    const data = rendered.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      let s = data[i];
      if (!Number.isFinite(s)) {
        s = 0;
        clippedSamplesPrevented++;
      }
      const abs = Math.abs(s);
      if (abs > 0.96) {
        if (abs >= 0.999) clippedSamplesPrevented++;
        const sign = s < 0 ? -1 : 1;
        s = sign * (0.96 + 0.024 * Math.tanh((abs - 0.96) * 16));
        data[i] = s;
      }
      const finalAbs = Math.abs(s);
      if (finalAbs > maxAudioPeak) maxAudioPeak = finalAbs;
    }
  }

  return { buffer: rendered, maxAudioPeak, clippedSamplesPrevented };
}

export async function canExportWebCodecsMp4(width, height, fps = 30) {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") {
    return { supported: false, reason: "WebCodecs tidak tersedia di browser ini" };
  }
  const codecs = ["avc1.4d002a", "avc1.42002a", "avc1.42001f"];
  for (const codec of codecs) {
    try {
      const res = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate: Math.max(width, height) >= 1080 ? 12_000_000 : 7_500_000,
        framerate: fps
      });
      if (res?.supported) {
        let audioSupported = false;
        if (typeof AudioEncoder !== "undefined" && typeof AudioData !== "undefined") {
          try {
            const aRes = await AudioEncoder.isConfigSupported({
              codec: "mp4a.40.2",
              sampleRate: 48000,
              numberOfChannels: 2,
              bitrate: 128000
            });
            audioSupported = Boolean(aRes?.supported);
          } catch {}
        }
        return { supported: true, videoCodec: codec, audioSupported };
      }
    } catch {}
  }
  return { supported: false, reason: "H.264 hardware/software encoder tidak tersedia" };
}

function isSampledFrameBlank(guardCtx, guardW = 8, guardH = 8) {
  try {
    const pixels = guardCtx.getImageData(0, 0, guardW, guardH).data;
    let alphaSum = 0;
    let lumaSum = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      alphaSum += pixels[i + 3];
      lumaSum += pixels[i] + pixels[i + 1] + pixels[i + 2];
    }
    // Completely transparent OR pure zeroed RGBA buffer = blank frame
    return alphaSum === 0 || lumaSum === 0;
  } catch {
    return false;
  }
}

export async function exportDeterministicMp4Video({
  canvas,
  sceneTimings,
  fps = 30,
  width = 720,
  height = 1280,
  includeBgm = false,
  renderAtTime,
  onProgress
}) {
  // Ensure even dimensions required by H.264
  const encW = width % 2 === 0 ? width : width - 1;
  const encH = height % 2 === 0 ? height : height - 1;
  const cap = await canExportWebCodecsMp4(encW, encH, fps);
  if (!cap.supported) {
    return { ok: false, fallbackRequired: true, reason: cap.reason };
  }

  const { Muxer, ArrayBufferTarget } = await loadMp4Muxer();
  const sampleRate = 48000;
  const hasAnyAudio = sceneTimings.some((s) => Boolean(s.audioBuffer)) || includeBgm;
  const encodeAudio = cap.audioSupported && hasAnyAudio;

  const muxerOpts = {
    target: new ArrayBufferTarget(),
    video: {
      codec: "avc",
      width: encW,
      height: encH
    },
    fastStart: "in-memory"
  };
  if (encodeAudio) {
    muxerOpts.audio = {
      codec: "aac",
      sampleRate,
      numberOfChannels: 2
    };
  }

  const muxer = new Muxer(muxerOpts);

  let videoError = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => {
      videoError = e;
    }
  });
  videoEncoder.configure({
    codec: cap.videoCodec,
    width: encW,
    height: encH,
    bitrate: Math.max(encW, encH) >= 1080 ? 12_000_000 : 7_500_000,
    framerate: fps,
    latencyMode: "quality"
  });

  // Offscreen scaling canvas + Blank-Frame Guard 8x8 sensor + last-good-frame buffer
  const frameCanvas = document.createElement("canvas");
  frameCanvas.width = encW;
  frameCanvas.height = encH;
  const fctx = frameCanvas.getContext("2d");

  const lastValidCanvas = document.createElement("canvas");
  lastValidCanvas.width = encW;
  lastValidCanvas.height = encH;
  const lvCtx = lastValidCanvas.getContext("2d");
  let hasLastValidFrame = false;

  const guardCanvas = document.createElement("canvas");
  guardCanvas.width = 8;
  guardCanvas.height = 8;
  const gctx = guardCanvas.getContext("2d", { willReadFrequently: true });

  const totalSec = sceneTimings.reduce((acc, s) => acc + s.durationSec, 0);
  const totalFrames = Math.max(1, Math.round(totalSec * fps));
  const videoDurationSec = totalFrames / fps;
  let blankFramesPrevented = 0;

  // Build cumulative scene start times
  let accum = 0;
  const spans = sceneTimings.map((s) => {
    const start = accum;
    accum += s.durationSec;
    return { ...s, startSec: start, endSec: accum };
  });

  // Deterministic frame-by-frame stepping (ZERO dropped frames & ZERO blank frames!)
  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
    if (videoError) throw videoError;
    const tSec = frameIdx / fps;
    const activeSpan = spans.find((sp) => tSec < sp.endSec) || spans[spans.length - 1];
    const sceneElapsedSec = Math.max(0, tSec - activeSpan.startSec);

    await renderAtTime({
      sceneIndex: activeSpan.sceneIndex,
      tSec,
      sceneElapsedSec,
      sceneDurationSec: activeSpan.durationSec
    });

    fctx.fillStyle = "#090a10";
    fctx.fillRect(0, 0, encW, encH);
    fctx.drawImage(canvas, 0, 0, encW, encH);

    gctx.clearRect(0, 0, 8, 8);
    gctx.drawImage(canvas, 0, 0, 8, 8);
    if (isSampledFrameBlank(gctx, 8, 8)) {
      blankFramesPrevented++;
      if (hasLastValidFrame) {
        fctx.drawImage(lastValidCanvas, 0, 0, encW, encH);
      } else {
        const bgGrad = fctx.createLinearGradient(0, 0, 0, encH);
        bgGrad.addColorStop(0, "#131726");
        bgGrad.addColorStop(1, "#090a10");
        fctx.fillStyle = bgGrad;
        fctx.fillRect(0, 0, encW, encH);
      }
    } else {
      lvCtx.drawImage(frameCanvas, 0, 0, encW, encH);
      hasLastValidFrame = true;
    }

    const timestampUs = Math.round((frameIdx * 1_000_000) / fps);
    const durationUs = Math.round(1_000_000 / fps);
    const vFrame = new VideoFrame(frameCanvas, { timestamp: timestampUs, duration: durationUs });
    videoEncoder.encode(vFrame, { keyFrame: frameIdx % fps === 0 });
    vFrame.close();

    // Prevent encoder queue backpressure
    if (videoEncoder.encodeQueueSize > 8) {
      await videoEncoder.flush();
    }
    if (frameIdx % 6 === 0) {
      onProgress?.(
        Math.round(35 + (frameIdx / totalFrames) * 52),
        `🎬 Merender Frame HD ${frameIdx + 1}/${totalFrames} (${encW}×${encH} @ ${fps}fps H.264)...`
      );
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  await videoEncoder.flush();
  videoEncoder.close();

  // Offline AAC Audio Mixing & Encoding (matched strictly to videoDurationSec)
  let audioDurationSec = 0;
  let maxAudioPeak = 0;
  let clippedSamplesPrevented = 0;

  if (encodeAudio) {
    onProgress?.(90, "🎙️ Mencampur & meng-encode audio (AAC Anti-Clipping)...");
    const audioMix = await renderTimelineAudioOffline(sceneTimings, sampleRate, includeBgm, videoDurationSec);
    const mixedAudio = audioMix.buffer;
    maxAudioPeak = audioMix.maxAudioPeak;
    clippedSamplesPrevented = audioMix.clippedSamplesPrevented;
    audioDurationSec = mixedAudio.length / sampleRate;

    let audioError = null;
    const audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (e) => {
        audioError = e;
      }
    });
    audioEncoder.configure({
      codec: "mp4a.40.2",
      sampleRate,
      numberOfChannels: 2,
      bitrate: 128000
    });

    const left = mixedAudio.getChannelData(0);
    const right = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : left;
    const chunkFrames = 1024;
    for (let offset = 0; offset < mixedAudio.length; offset += chunkFrames) {
      if (audioError) throw audioError;
      const n = Math.min(chunkFrames, mixedAudio.length - offset);
      const planar = new Float32Array(n * 2);
      planar.set(left.subarray(offset, offset + n), 0);
      planar.set(right.subarray(offset, offset + n), n);

      const audioData = new AudioData({
        format: "f32-planar",
        sampleRate,
        numberOfFrames: n,
        numberOfChannels: 2,
        timestamp: Math.round((offset / sampleRate) * 1_000_000),
        data: planar
      });
      audioEncoder.encode(audioData);
      audioData.close();
    }
    await audioEncoder.flush();
    audioEncoder.close();
  }

  onProgress?.(98, "📦 Finalisasi kontainer MP4...");
  muxer.finalize();
  const blob = new Blob([muxer.target.buffer], { type: "video/mp4" });
  const avSyncDeltaMs = encodeAudio ? Math.abs(videoDurationSec - audioDurationSec) * 1000 : 0;

  return {
    ok: true,
    blob,
    ext: "mp4",
    width: encW,
    height: encH,
    aspectRatio: computeAspectLabel(encW, encH),
    fps,
    frames: totalFrames,
    videoDurationSec: Number(videoDurationSec.toFixed(4)),
    audioDurationSec: Number(audioDurationSec.toFixed(4)),
    avSyncDeltaMs: Number(avSyncDeltaMs.toFixed(2)),
    maxAudioPeak: Number(maxAudioPeak.toFixed(4)),
    clippedSamplesPrevented,
    blankFramesPrevented,
    hasAudio: encodeAudio
  };
}
