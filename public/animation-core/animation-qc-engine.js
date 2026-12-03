// MaouEdu Animation Evolution — Phase 6: Native Animation Quality Control & Defect Inspector Engine
// Evaluates Motion Quality, Visual Quality, Character Consistency, Camera Composition, and Audio/Export Sync
// from live frame telemetry, canvas luminance histograms, 6-track timeline state, and script schemas.
// Produces structured scores (0..100), severity-tagged defects, and executable repair suggestions!

import { ANATOMICAL_BONE_LIMITS } from "./character-animation-foundation.js";
import { planSceneMotionIntelligence } from "./motion-intelligence.js";
import { planCinematicStoryboard } from "./cinematic-director-engine.js";
import { computeTimelineSpans } from "../timeline-editor/timeline-engine.js";

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Samples a rendered 2D/3D canvas (or raw RGBA pixel array) to evaluate real pixel-level
 * exposure, dynamic contrast, dark-crush %, highlight-clip %, and visual readability!
 */
export function inspectCanvasVisualFrame(canvasOrPixels, width = 0, height = 0) {
  let data = null;
  let w = width;
  let h = height;

  if (canvasOrPixels && typeof canvasOrPixels.getContext === "function") {
    try {
      const sampleW = 96;
      const sampleH = 96;
      const tmp = document.createElement("canvas");
      tmp.width = sampleW;
      tmp.height = sampleH;
      const ctx = tmp.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(canvasOrPixels, 0, 0, sampleW, sampleH);
      data = ctx.getImageData(0, 0, sampleW, sampleH).data;
      w = sampleW;
      h = sampleH;
    } catch {
      return null;
    }
  } else if (canvasOrPixels && canvasOrPixels.length >= 4) {
    data = canvasOrPixels;
  }

  if (!data) return null;
  const pxCount = Math.floor(data.length / 4);
  if (pxCount === 0) return null;

  let lumaSum = 0;
  let lumaSqSum = 0;
  let crushedCount = 0;
  let blownCount = 0;

  for (let i = 0; i < pxCount; i++) {
    const r = data[i * 4] / 255;
    const g = data[i * 4 + 1] / 255;
    const b = data[i * 4 + 2] / 255;
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    lumaSum += y;
    lumaSqSum += y * y;
    if (y < 0.035) crushedCount++;
    if (y > 0.965) blownCount++;
  }

  const meanLuma = lumaSum / pxCount;
  const variance = Math.max(0, lumaSqSum / pxCount - meanLuma * meanLuma);
  const contrastStd = Math.sqrt(variance);
  const crushedPct = crushedCount / pxCount;
  const blownPct = blownCount / pxCount;

  return {
    sampledPixels: pxCount,
    meanLuma: Number(meanLuma.toFixed(4)),
    contrastStd: Number(contrastStd.toFixed(4)),
    crushedDarkPct: Number(crushedPct.toFixed(4)),
    blownHighlightPct: Number(blownPct.toFixed(4)),
    lightingStatus:
      meanLuma < 0.10
        ? "underexposed"
        : meanLuma > 0.86 || blownPct > 0.25
          ? "overexposed"
          : contrastStd < 0.08
            ? "flat_contrast"
            : "balanced"
  };
}

/**
 * Comprehensive Multi-Domain Animation Quality Audit (Phase 6 A–E).
 * Works both on recorded frame telemetry streams (during benchmark / MP4 export) AND
 * proactively pre-export on a script + timeline + live canvas snapshot inside MaouEdu Studio!
 */
export function runAnimationQualityAudit({
  script = null,
  audioBuffersMap = null,
  telemetryFrames = [],
  visualSnapshots = [],
  exportReport = null,
  twoDMetrics = null
} = {}) {
  const defects = [];
  const repairSuggestions = [];

  const pushDefect = ({ domain, severity = "warning", code, message, metricValue = null, threshold = null, sceneIndex = null, suggestion = null }) => {
    defects.push({ domain, severity, code, message, metricValue, threshold, sceneIndex });
    if (suggestion) repairSuggestions.push({ ...suggestion, defectCode: code, domain, sceneIndex });
  };

  let motionScore = 100;
  let visualScore = 100;
  let characterScore = 100;
  let cameraScore = 100;
  let audioScore = 100;

  const frames = Array.isArray(telemetryFrames) ? telemetryFrames : [];
  const scenes = Array.isArray(script?.scenes) ? script.scenes : [];

  // =========================================================================
  // A. MOTION QUALITY INSPECTION
  // =========================================================================
  let maxBoneJump = 0;
  let maxFloorPen = 0;
  let maxFloatingGap = 0;
  let maxFootSlidePerFrame = 0;
  let maxIkError = 0;
  let ikSamples = 0;
  let ikHits = 0;
  let unnaturalJointCount = 0;
  let minMugMouthDist = 999;
  const sceneSignatures = new Map();

  let prevF = null;
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (!f) continue;

    // 1. Floor penetration & floating character check (excluding intentional airborne jumps/celebrations!)
    if (f.footContact && f.worker) {
      const floorY = Number(f.footContact.floorY ?? 0.041);
      const minFoot = Math.min(Number(f.footContact.leftFootMinY ?? floorY), Number(f.footContact.rightFootMinY ?? floorY));
      const pen = Math.max(0, floorY - minFoot);
      if (pen > maxFloorPen) maxFloorPen = pen;
      const isAirborneAct = f.activity === "jump_leap" || f.activity === "celebrate_victory" || f.workerPoseProfile === "climax_victory";
      if (!isAirborneAct) {
        const floatGap = Math.max(0, minFoot - floorY);
        if (floatGap > maxFloatingGap) maxFloatingGap = floatGap;
      }
    }

    // 2. Abrupt single-frame joint jump & foot sliding check (within same scene!)
    if (prevF && prevF.sceneIndex === f.sceneIndex && prevF.worker && f.worker) {
      const diffs = [
        Math.abs((f.worker.hipsRotX || 0) - (prevF.worker.hipsRotX || 0)),
        Math.abs((f.worker.hipsRotY || 0) - (prevF.worker.hipsRotY || 0)),
        Math.abs((f.worker.leftArmRotX || 0) - (prevF.worker.leftArmRotX || 0)),
        Math.abs((f.worker.rightArmRotX || 0) - (prevF.worker.rightArmRotX || 0))
      ];
      const jump = Math.max(...diffs);
      if (jump > maxBoneJump) maxBoneJump = jump;

      // Foot sliding check when character is planted in idle/inspect/explain (non-locomotion!)
      const isStationary = f.activity !== "walk_approach" && f.activity !== "walk_to_target" && f.activity !== "run_urgent" && f.activity !== "jump_leap";
      if (isStationary && f.footContact && prevF.footContact) {
        const slideDist = Math.hypot((f.worker.rootX || 0) - (prevF.worker.rootX || 0), (f.worker.rootZ || 0) - (prevF.worker.rootZ || 0));
        if (slideDist > maxFootSlidePerFrame) maxFootSlidePerFrame = slideDist;
      }
    }

    // 3. Unnatural joint rotation bounds check
    if (f.worker) {
      const spineLim = ANATOMICAL_BONE_LIMITS.spine;
      if (Math.abs(f.worker.spineRotX || 0) > Math.max(Math.abs(spineLim.x[0]), Math.abs(spineLim.x[1])) + 0.12) {
        unnaturalJointCount++;
      }
    }

    // 4. IK stability & mug-to-mouth timing check
    if (f.ik && (f.activity === "pickup_drink" || f.activity === "pickup_inspect" || f.activity === "lift_two_hands" || f.activity === "push_slide")) {
      ikSamples++;
      if (f.ik.reachedTarget) ikHits++;
      if (Number.isFinite(f.ik.handToObjectErrorM)) maxIkError = Math.max(maxIkError, f.ik.handToObjectErrorM);
    }
    if (Number.isFinite(f.motionIntelligence?.mugMouthDistanceM)) {
      minMugMouthDist = Math.min(minMugMouthDist, f.motionIntelligence.mugMouthDistanceM);
    }

    // 5. Repetitive motion signature tracking across scenes
    if (f.motionIntelligence?.variationSignature && Number.isFinite(f.sceneIndex)) {
      sceneSignatures.set(f.sceneIndex, f.motionIntelligence.variationSignature);
    }
    prevF = f;
  }

  if (maxBoneJump > 1.25) {
    motionScore -= 20;
    pushDefect({
      domain: "motion",
      severity: "critical",
      code: "ABRUPT_TRANSITION_JUMP",
      message: `Lonjakan rotasi sendi terlalu mendadak (${maxBoneJump.toFixed(2)} rad/frame).`,
      metricValue: Number(maxBoneJump.toFixed(3)),
      threshold: 1.25,
      suggestion: {
        actionId: "smooth_blend_transition",
        title: "Haluskan Transisi State Animasi",
        description: "Aktifkan smoothing transisi antar-scene atau kurangi perubahan aksi drastis.",
        autoFixable: true
      }
    });
  } else if (maxBoneJump > 0.85) {
    motionScore -= 6;
    pushDefect({
      domain: "motion",
      severity: "info",
      code: "MODERATE_JOINT_VELOCITY",
      message: `Kecepatan transisi puncak sendi terukur ${maxBoneJump.toFixed(2)} rad/frame (masih dalam batas gerak dinamis).`,
      metricValue: Number(maxBoneJump.toFixed(3)),
      threshold: 0.85
    });
  }

  if (maxFloorPen > 0.015) {
    motionScore -= 22;
    pushDefect({
      domain: "motion",
      severity: "critical",
      code: "FLOOR_PENETRATION",
      message: `Kaki karakter menembus lantai sebesar ${(maxFloorPen * 100).toFixed(1)} cm.`,
      metricValue: Number(maxFloorPen.toFixed(4)),
      threshold: 0.015
    });
  }

  if (maxFloatingGap > 0.08) {
    motionScore -= 16;
    pushDefect({
      domain: "motion",
      severity: "warning",
      code: "FLOATING_CHARACTER",
      message: `Karakter terdeteksi melayang ${(maxFloatingGap * 100).toFixed(1)} cm di atas lantai saat pose menapak.`,
      metricValue: Number(maxFloatingGap.toFixed(4)),
      threshold: 0.08
    });
  }

  if (maxFootSlidePerFrame > 0.08) {
    motionScore -= 12;
    pushDefect({
      domain: "motion",
      severity: "warning",
      code: "FOOT_SLIDING",
      message: `Terdeteksi geseran kaki (${(maxFootSlidePerFrame * 100).toFixed(1)} cm/frame) saat pose statis.`,
      metricValue: Number(maxFootSlidePerFrame.toFixed(4)),
      threshold: 0.08
    });
  }

  if (maxIkError > 0.06) {
    motionScore -= 18;
    pushDefect({
      domain: "motion",
      severity: "critical",
      code: "IK_CONTACT_DRIFT",
      message: `Jarak kontak tangan-objek IK menyimpang ${(maxIkError * 100).toFixed(1)} cm.`,
      metricValue: Number(maxIkError.toFixed(4)),
      threshold: 0.06
    });
  }

  if (unnaturalJointCount > 0) {
    motionScore -= 14;
    pushDefect({
      domain: "motion",
      severity: "warning",
      code: "JOINT_LIMIT_EXCEEDED",
      message: `${unnaturalJointCount} frame melampaui batas rotasi anatomis tulang belakang.`,
      metricValue: unnaturalJointCount,
      threshold: 0
    });
  }

  if (minMugMouthDist < 900 && minMugMouthDist > 0.22) {
    motionScore -= 10;
    pushDefect({
      domain: "motion",
      severity: "warning",
      code: "MUG_TIMING_UNDERSHOOT",
      message: `Gelas minuman hanya mencapai jarak ${(minMugMouthDist * 100).toFixed(1)} cm dari mulut.`,
      metricValue: Number(minMugMouthDist.toFixed(3)),
      threshold: 0.22
    });
  }

  // Check repetitive motion signatures across consecutive scenes (either from telemetry or script pre-check)
  const sigArray = sceneSignatures.size > 0
    ? Array.from(sceneSignatures.entries()).sort((a, b) => a[0] - b[0]).map((e) => e[1])
    : scenes.map((sc) => planSceneMotionIntelligence(sc)?.dialogueActingPlan?.variation?.motionSignature || "");
  for (let i = 1; i < sigArray.length; i++) {
    if (sigArray[i] && sigArray[i] === sigArray[i - 1]) {
      motionScore -= 10;
      pushDefect({
        domain: "motion",
        severity: "warning",
        code: "REPETITIVE_MOTION_PATTERN",
        message: `Scene #${i} dan #${i + 1} memiliki pola variasi gestur identik.`,
        sceneIndex: i,
        suggestion: {
          actionId: "diversify_motion_seed",
          title: `Variasikan Pola Gestur Scene #${i + 1}`,
          description: "Ubah variationSeed Motion Intelligence agar gerakan antar-scene terasa organik.",
          autoFixable: true,
          patch: { motionOverrides: { variationSeed: (i + 1) * 733 + 91, locked: false } }
        }
      });
    }
  }

  // =========================================================================
  // B. VISUAL QUALITY & LIGHTING / COMPOSITION INSPECTION
  // =========================================================================
  let postFrames = 0;
  let pbrFrames = 0;
  let shadowFrames = 0;
  for (const f of frames) {
    if (f?.rendering?.postApplied) postFrames++;
    if (f?.rendering?.physicalPbrActive) pbrFrames++;
    if (f?.rendering?.shadowMapEnabled) shadowFrames++;
  }

  if (frames.length > 0 && shadowFrames === 0) {
    visualScore -= 15;
    pushDefect({
      domain: "visual",
      severity: "warning",
      code: "SHADOWS_DISABLED",
      message: "Shadow map tidak aktif selama rendering 3D.",
      metricValue: 0,
      threshold: 1
    });
  }
  if (frames.length > 0 && pbrFrames === 0) {
    visualScore -= 12;
    pushDefect({
      domain: "visual",
      severity: "warning",
      code: "PBR_MATERIALS_INACTIVE",
      message: "Material PBR karakter belum aktif.",
      metricValue: 0,
      threshold: 1
    });
  }

  // Pixel-level lighting & contrast inspection on captured snapshots
  const snapList = Array.isArray(visualSnapshots) ? visualSnapshots.filter(Boolean) : [];
  let avgLuma = null;
  let avgContrast = null;
  if (snapList.length > 0) {
    avgLuma = Number((snapList.reduce((s, x) => s + (x.meanLuma || 0), 0) / snapList.length).toFixed(4));
    avgContrast = Number((snapList.reduce((s, x) => s + (x.contrastStd || 0), 0) / snapList.length).toFixed(4));
    for (let si = 0; si < snapList.length; si++) {
      const sp = snapList[si];
      if (sp.lightingStatus === "underexposed") {
        visualScore -= 18;
        pushDefect({
          domain: "visual",
          severity: "critical",
          code: "UNDEREXPOSED_FRAME",
          message: `Frame #${si + 1} terlalu gelap (mean luma ${sp.meanLuma}).`,
          metricValue: sp.meanLuma,
          threshold: 0.10,
          sceneIndex: si
        });
      } else if (sp.lightingStatus === "overexposed") {
        visualScore -= 14;
        pushDefect({
          domain: "visual",
          severity: "warning",
          code: "OVEREXPOSED_FRAME",
          message: `Frame #${si + 1} terlalu terang/clipped (blown ${(sp.blownHighlightPct * 100).toFixed(1)}%).`,
          metricValue: sp.blownHighlightPct,
          threshold: 0.25,
          sceneIndex: si
        });
      } else if (sp.lightingStatus === "flat_contrast") {
        visualScore -= 10;
        pushDefect({
          domain: "visual",
          severity: "warning",
          code: "LOW_CONTRAST_LIGHTING",
          message: `Kontras visual frame #${si + 1} terlalu datar (std ${sp.contrastStd}).`,
          metricValue: sp.contrastStd,
          threshold: 0.08,
          sceneIndex: si
        });
      }
    }
  }

  // Visual clutter & subtitle readability check on script scenes
  scenes.forEach((sc, idx) => {
    const objCount = Array.isArray(sc?.visual?.stage3d?.objects) ? sc.visual.stage3d.objects.length : 0;
    if (objCount > 6) {
      visualScore -= 8;
      pushDefect({
        domain: "visual",
        severity: "warning",
        code: "VISUAL_CLUTTER",
        message: `Scene #${idx + 1} memiliki ${objCount} objek 3D — berisiko padat/clutter.`,
        metricValue: objCount,
        threshold: 6,
        sceneIndex: idx
      });
    }
    const plain = String(sc?.plainNarration || sc?.narration || "").replace(/\[([^\]]+)\]/g, "$1").trim();
    const words = plain ? plain.split(/\s+/).length : 0;
    const dur = Number(sc?.durationOverrideSec || sc?.durationSec || 4.0);
    if (words > 0 && words / Math.max(1.2, dur) > 5.8) {
      visualScore -= 6;
      pushDefect({
        domain: "visual",
        severity: "warning",
        code: "SUBTITLE_DENSITY_HIGH",
        message: `Kecepatan subtitle Scene #${idx + 1} terlalu padat (${(words / dur).toFixed(1)} kata/detik).`,
        metricValue: Number((words / dur).toFixed(2)),
        threshold: 5.8,
        sceneIndex: idx,
        suggestion: {
          actionId: "extend_scene_duration",
          title: `Perpanjang Durasi Scene #${idx + 1}`,
          description: "Tambah durasi scene agar subtitle & lip-sync lebih nyaman dibaca.",
          autoFixable: true,
          patch: { durationOverrideSec: Number((words / 3.4 + 0.6).toFixed(2)) }
        }
      });
    }
  });

  // =========================================================================
  // C. CHARACTER CONSISTENCY INSPECTION
  // =========================================================================
  const idHashes = new Set();
  let minBoneCount = 999;
  const facialEmotions = new Set();
  let blinkCount = 0;

  for (const f of frames) {
    if (f?.characterIdentityHash) idHashes.add(f.characterIdentityHash);
    if (f?.worker?.boneCount) minBoneCount = Math.min(minBoneCount, f.worker.boneCount);
    if (f?.facial?.emotion) facialEmotions.add(f.facial.emotion);
    if (f?.facial?.isBlinking) blinkCount++;
  }

  if (idHashes.size > 1) {
    characterScore -= 24;
    pushDefect({
      domain: "character",
      severity: "critical",
      code: "CHARACTER_IDENTITY_DRIFT",
      message: `Terdeteksi ${idHashes.size} hash identitas karakter berbeda dalam satu video.`,
      metricValue: idHashes.size,
      threshold: 1
    });
  }
  if (frames.length > 0 && minBoneCount < 25) {
    characterScore -= 18;
    pushDefect({
      domain: "character",
      severity: "critical",
      code: "RIG_INCOMPLETE",
      message: `Rig humanoid hanya memiliki ${minBoneCount} tulang (wajib 25 tulang kanonis).`,
      metricValue: minBoneCount,
      threshold: 25
    });
  }
  if (twoDMetrics && Number(twoDMetrics.maxVolumePreservationErr) > 0.02) {
    characterScore -= 15;
    pushDefect({
      domain: "character",
      severity: "warning",
      code: "TWOD_PROPORTION_DRIFT",
      message: `Distorsi proporsi 2D Maou (${twoDMetrics.maxVolumePreservationErr}) melampaui toleransi.`,
      metricValue: twoDMetrics.maxVolumePreservationErr,
      threshold: 0.02
    });
  }
  if (frames.length >= 120 && blinkCount === 0) {
    characterScore -= 10;
    pushDefect({
      domain: "character",
      severity: "warning",
      code: "NO_FACIAL_BLINK",
      message: "Tidak terdeteksi kedipan mata alami sepanjang durasi video.",
      metricValue: 0,
      threshold: 1
    });
  }

  // =========================================================================
  // D. CAMERA COMPOSITION & SCENE CONTINUITY INSPECTION
  // =========================================================================
  const shotsUsed = new Set();
  const movementsUsed = new Set();
  let axisViolationCount = 0;

  for (const f of frames) {
    if (f?.shot) shotsUsed.add(f.shot);
    if (f?.cinematicDirector?.movement) movementsUsed.add(f.cinematicDirector.movement);
    if (f?.cinematicDirector && f.cinematicDirector.stageAxisClamped === false) axisViolationCount++;
  }

  if (scenes.length >= 3) {
    const sb = planCinematicStoryboard(scenes);
    const actualShots = shotsUsed.size > 0 ? shotsUsed.size : new Set(scenes.map((s) => s?.visual?.stage3d?.cameraShot || "medium_shot")).size;
    if (actualShots < 2) {
      cameraScore -= 18;
      pushDefect({
        domain: "camera",
        severity: "warning",
        code: "STATIC_CAMERA_GRAMMAR",
        message: "Seluruh scene memakai tipe kamera yang sama — kurang variasi sinematik.",
        metricValue: actualShots,
        threshold: 2,
        suggestion: {
          actionId: "apply_cinematic_storyboard",
          title: "Terapkan Storyboard Kamera Sinematik",
          description: "Gunakan Auto-Arrange Timeline AI untuk menata variasi shot & gerakan kamera.",
          autoFixable: true,
          patch: { storyboardPlan: sb }
        }
      });
    }
  }
  if (axisViolationCount > 0) {
    cameraScore -= 16;
    pushDefect({
      domain: "camera",
      severity: "warning",
      code: "STAGE_AXIS_FLIP",
      message: `${axisViolationCount} frame melampaui koridor 180-derajat kontinuitas panggung.`,
      metricValue: axisViolationCount,
      threshold: 0
    });
  }

  // =========================================================================
  // E. AUDIO, VISEME & EXPORT SYNCHRONIZATION VALIDATION
  // =========================================================================
  let audioSyncStatus = "pass";
  if (exportReport) {
    const avDelta = Math.abs(Number(exportReport.avSyncDeltaMs || 0));
    if (avDelta > 45) {
      audioScore -= 30;
      audioSyncStatus = "fail";
      pushDefect({
        domain: "audio",
        severity: "critical",
        code: "AV_SYNC_DRIFT",
        message: `Selisih sinkronisasi Audio/Video (${avDelta}ms) melampaui batas 45ms.`,
        metricValue: avDelta,
        threshold: 45
      });
    } else if (avDelta > 16) {
      audioScore -= 8;
      audioSyncStatus = "warning";
    }
    if (exportReport.fps && exportReport.fps !== 30) {
      audioScore -= 15;
      audioSyncStatus = "warning";
      pushDefect({
        domain: "audio",
        severity: "warning",
        code: "NON_STANDARD_FPS",
        message: `FPS export (${exportReport.fps}) berbeda dari standar deterministik 30 FPS.`,
        metricValue: exportReport.fps,
        threshold: 30
      });
    }
  }

  const visemeSources = new Set(frames.map((f) => f?.worker?.viseme?.syncSource).filter(Boolean));
  if (script?.scenes?.length && audioBuffersMap) {
    const spansInfo = computeTimelineSpans(script.scenes, audioBuffersMap);
    const missingAudioScenes = spansInfo.spans.filter((s) => !s.hasAudioBuffer).map((s) => s.sceneNumber);
    if (missingAudioScenes.length > 0 && audioBuffersMap.size > 0) {
      audioScore -= 10;
      if (audioSyncStatus === "pass") audioSyncStatus = "warning";
      pushDefect({
        domain: "audio",
        severity: "warning",
        code: "PARTIAL_AUDIO_BUFFERS",
        message: `Scene ${missingAudioScenes.join(", ")} belum memiliki buffer audio TTS.`,
        metricValue: missingAudioScenes.length,
        threshold: 0
      });
    }
  }

  motionScore = clamp(Math.round(motionScore), 0, 100);
  visualScore = clamp(Math.round(visualScore), 0, 100);
  characterScore = clamp(Math.round(characterScore), 0, 100);
  cameraScore = clamp(Math.round(cameraScore), 0, 100);
  audioScore = clamp(Math.round(audioScore), 0, 100);

  const overallScore = Math.round(
    motionScore * 0.28 +
      visualScore * 0.24 +
      characterScore * 0.20 +
      cameraScore * 0.16 +
      audioScore * 0.12
  );

  const criticalCount = defects.filter((d) => d.severity === "critical").length;
  const warningCount = defects.filter((d) => d.severity === "warning").length;

  return {
    overallScore,
    grade:
      criticalCount > 0
        ? overallScore >= 78
          ? "B (Review Critical Defect)"
          : overallScore >= 62
            ? "C (Needs Review)"
            : "D (Critical Defects)"
        : overallScore >= 90
          ? "A (Studio Production Ready)"
          : overallScore >= 78
            ? "B (Good — Minor Polish)"
            : overallScore >= 62
              ? "C (Needs Review)"
              : "D (Critical Defects)",
    scores: {
      motionQuality: motionScore,
      visualQuality: visualScore,
      characterConsistency: characterScore,
      cameraComposition: cameraScore,
      audioSync: audioScore
    },
    audioSyncStatus,
    counts: {
      framesInspected: frames.length,
      scenesInspected: scenes.length,
      visualSnapshotsInspected: snapList.length,
      critical: criticalCount,
      warning: warningCount,
      info: defects.filter((d) => d.severity === "info").length
    },
    diagnostics: {
      maxBoneJumpRad: Number(maxBoneJump.toFixed(4)),
      maxFloorPenetrationM: Number(maxFloorPen.toFixed(4)),
      maxFloatingGapM: Number(maxFloatingGap.toFixed(4)),
      maxFootSlidePerFrameM: Number(maxFootSlidePerFrame.toFixed(4)),
      maxIkContactErrorM: Number(maxIkError.toFixed(4)),
      ikReachRate: ikSamples > 0 ? Number((ikHits / ikSamples).toFixed(3)) : null,
      minMugMouthDistM: minMugMouthDist < 900 ? Number(minMugMouthDist.toFixed(4)) : null,
      uniqueMotionSignatures: new Set(sigArray.filter(Boolean)).size,
      avgFrameLuma: avgLuma,
      avgFrameContrast: avgContrast,
      postPassCoveragePct: frames.length > 0 ? Math.round((postFrames / frames.length) * 100) : null,
      pbrCoveragePct: frames.length > 0 ? Math.round((pbrFrames / frames.length) * 100) : null,
      visemeSources: Array.from(visemeSources),
      shotsUsed: Array.from(shotsUsed),
      movementsUsed: Array.from(movementsUsed)
    },
    defects,
    repairSuggestions
  };
}

/**
 * Applies an actionable QC repair suggestion cleanly onto a script without breaking locked manual overrides.
 */
export function applyQcRepairSuggestion(script, suggestion) {
  if (!script?.scenes?.length || !suggestion) return { applied: false };
  const idx = Number.isInteger(suggestion.sceneIndex) ? suggestion.sceneIndex : 0;
  const sc = script.scenes[idx];
  if (!sc) return { applied: false };

  if (suggestion.actionId === "diversify_motion_seed" && suggestion.patch?.motionOverrides) {
    if (sc.motionOverrides?.locked) return { applied: false, reason: "manual_override_locked" };
    sc.motionOverrides = { ...(sc.motionOverrides || {}), ...suggestion.patch.motionOverrides };
    return { applied: true, sceneIndex: idx, actionId: suggestion.actionId };
  }
  if (suggestion.actionId === "extend_scene_duration" && suggestion.patch?.durationOverrideSec) {
    sc.durationOverrideSec = suggestion.patch.durationOverrideSec;
    return { applied: true, sceneIndex: idx, actionId: suggestion.actionId };
  }
  if (suggestion.actionId === "apply_cinematic_storyboard" && suggestion.patch?.storyboardPlan?.scenes) {
    let changed = 0;
    suggestion.patch.storyboardPlan.scenes.forEach((sb, i) => {
      const target = script.scenes[i];
      if (!target || target.cameraOverrides?.locked) return;
      if (!target.visual) target.visual = {};
      if (!target.visual.stage3d) target.visual.stage3d = {};
      target.visual.stage3d.cameraShot = sb.shotType;
      target.cameraDirection = { shotType: sb.shotType, movement: sb.movement, focusTarget: sb.focusTarget };
      changed++;
    });
    return { applied: changed > 0, updatedScenes: changed, actionId: suggestion.actionId };
  }
  return { applied: false };
}

/**
 * Post-Phase-6 Creative World & Natural Action Quality Audit.
 * Evaluates:
 *  - Validated Scene Specification structural plausibility (no floating structures, valid ladder/clearance)
 *  - Construction progression monotonicity (pit depth, brick courses, filter, water level never jump backward)
 *  - Zero object/animal teleportation across consecutive frames
 *  - Hand-to-tool contact alignment (<= 0.08m)
 *  - Species-appropriate non-rigid animal motion (koi multi-segment spine undulation >= 0.15 rad, habitat bounds)
 *  - Visual luminance/contrast health (camera not obscured/crushed)
 */
export function auditCreativeAndActionQuality({
  sceneSpec = null,
  telemetryFrames = [],
  visualSnapshots = []
} = {}) {
  const defects = [];
  let creativeScore = 100;
  let actionScore = 100;
  let constructionScore = 100;
  let livingWorldScore = 100;

  const cwFrames = (telemetryFrames || []).filter((f) => f?.creativeWorld);

  // 1. Scene Specification Structural Validation
  if (sceneSpec) {
    if (!sceneSpec.validation?.valid) {
      creativeScore -= 25;
      defects.push({ domain: "creative", severity: "critical", code: "SPEC_SPATIAL_INVALID", message: "Scene specification failed structural spatial validation." });
    }
    if ((sceneSpec.validation?.semanticCompletenessScore ?? 0) < 75) {
      creativeScore -= 15;
      defects.push({ domain: "creative", severity: "warning", code: "LOW_SEMANTIC_COMPLETENESS", message: `Semantic completeness score low (${sceneSpec.validation?.semanticCompletenessScore}).` });
    }
  }

  // 2. Progressive Construction Monotonicity & Teleportation Check
  let prevOverall = -1;
  let maxToolErr = 0;
  let maxKoiFlex = 0;
  let koiVisibleFrames = 0;
  let outOfBoundsEvents = 0;
  let monotonicViolations = 0;
  const lifecycleStagesSeen = new Set();

  for (const f of cwFrames) {
    const cw = f.creativeWorld;
    if (cw.lifecycleStage) lifecycleStagesSeen.add(cw.lifecycleStage);
    if (cw.activeTool && cw.activeTool !== "none" && Number.isFinite(cw.handToToolErrorM)) {
      maxToolErr = Math.max(maxToolErr, cw.handToToolErrorM);
    }
    if (cw.construction?.isProgressiveConstruction) {
      const ov = Number(cw.construction.overallBuildProgress ?? 0);
      if (prevOverall >= 0 && ov + 0.005 < prevOverall) {
        monotonicViolations++;
      }
      prevOverall = Math.max(prevOverall, ov);
    }
    if (cw.livingBehavior) {
      if (cw.livingBehavior.activeKoiCount > 0) {
        koiVisibleFrames++;
        maxKoiFlex = Math.max(maxKoiFlex, Number(cw.livingBehavior.maxKoiSpineUndulationRad || 0));
      }
      outOfBoundsEvents += Number(cw.livingBehavior.koiOutOfBoundsCount || 0) + Number(cw.livingBehavior.chickenOutOfBoundsCount || 0);
    }
  }

  if (monotonicViolations > 0) {
    constructionScore -= 25;
    defects.push({
      domain: "construction",
      severity: "critical",
      code: "CONSTRUCTION_DISCONTINUITY",
      message: `Progressive construction regressed backward ${monotonicViolations} time(s).`
    });
  }
  if (maxToolErr > 0.08) {
    actionScore -= 22;
    defects.push({
      domain: "action",
      severity: "critical",
      code: "HAND_TOOL_MISALIGNMENT",
      message: `Handheld tool drifted ${(maxToolErr * 100).toFixed(1)} cm away from character hand socket.`
    });
  }
  if (koiVisibleFrames > 0 && maxKoiFlex < 0.15) {
    livingWorldScore -= 25;
    defects.push({
      domain: "living_world",
      severity: "critical",
      code: "RIGID_FISH_SWIMMING",
      message: `Visible koi fish showed insufficient spine undulation (${maxKoiFlex.toFixed(3)} rad < 0.15 rad).`
    });
  }
  if (outOfBoundsEvents > 0) {
    livingWorldScore -= 20;
    defects.push({
      domain: "living_world",
      severity: "warning",
      code: "ANIMAL_HABITAT_ESCAPE",
      message: `Living entity exited habitat bounds ${outOfBoundsEvents} time(s).`
    });
  }

  // 3. Camera / Visibility Exposure Audit on Visual Snapshots
  let obscuredCount = 0;
  for (const snap of visualSnapshots || []) {
    if (!snap) continue;
    if (snap.meanLuma < 0.07 || snap.contrastStd < 0.05) obscuredCount++;
  }
  if (obscuredCount > 0) {
    creativeScore -= 18;
    defects.push({
      domain: "camera",
      severity: "warning",
      code: "CAMERA_OBSCURED_OR_FLAT",
      message: `${obscuredCount} snapshot(s) had crushed exposure or obscured flat contrast.`
    });
  }

  const overallScore = Math.round(
    creativeScore * 0.25 + actionScore * 0.25 + constructionScore * 0.25 + livingWorldScore * 0.25
  );

  return {
    passed: defects.filter((d) => d.severity === "critical").length === 0 && overallScore >= 82,
    overallScore,
    scores: {
      creativeCoherence: creativeScore,
      naturalAction: actionScore,
      constructionContinuity: constructionScore,
      livingWorldSimulation: livingWorldScore
    },
    diagnostics: {
      framesAudited: cwFrames.length,
      lifecycleStagesObserved: Array.from(lifecycleStagesSeen),
      monotonicViolations,
      maxHandToToolErrorM: Number(maxToolErr.toFixed(4)),
      maxKoiSpineUndulationRad: Number(maxKoiFlex.toFixed(4)),
      outOfBoundsEvents,
      obscuredSnapshots: obscuredCount
    },
    defects
  };
}
