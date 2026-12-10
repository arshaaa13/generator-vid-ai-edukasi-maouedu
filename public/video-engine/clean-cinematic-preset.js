// MaouEdu — Clean Cinematic Video Presentation Preset, Official Watermark & Export Validator
// Default production preset: `clean_cinematic`
// - Makes the 3D/2D animation, physical environment, and character action the center of attention.
// - Disables unnecessary popups, floating info cards, decorative labels, callouts, meters, stamps,
//   headers, emoji badges, confetti, subtitles, and presenter overlays by default.
// - Renders ONLY ONE subtle, static, bottom-right "MaouEdu" brand watermark in official Plus Jakarta Sans typography.
// - Preserves all meaningful physical environment effects (water flow/splashes/ripples, steam, smoke,
//   wind leaves, fauna motion, soil/contact dust) and physical object-baked textures.
// - Keeps subtitles and Maou 2D presenter available as explicit manual opt-in controls.

export const DEFAULT_EXPORT_STYLE_PRESET = "clean_cinematic";

export const OFFICIAL_BRAND_WATERMARK = Object.freeze({
  text: "MaouEdu",
  fontFamily: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif',
  fontWeight: 700,
  placement: "bottom-right",
  opacity: 0.56,
  shadowColor: "rgba(9, 10, 15, 0.48)",
  shadowBlurPx: 4,
  shadowOffsetX: 0,
  shadowOffsetY: 1,
  animated: false,
  hasBackgroundPanel: false,
  safeMarginRatioX: 0.036,
  safeMarginRatioY: 0.028,
  minPadXPx: 20,
  minPadYPx: 18,
  letterSpacingPx: 0.35
});

export const EXPORT_STYLE_PRESETS = Object.freeze({
  clean_cinematic: Object.freeze({
    id: "clean_cinematic",
    label: "Clean Cinematic (Default — Hanya Watermark MaouEdu)",
    description: "Film edukasi sinematik bersih tanpa popup, kartu info, label dekoratif, atau subtitle otomatis. Hanya watermark statis MaouEdu di kanan bawah.",
    showTopHeader: false,
    showPopups: false,
    showHookCard: false,
    showVsCard: false,
    showInfoCards: false,
    showCallouts: false,
    showMeters: false,
    showBannersAndStamps: false,
    showDecorativeConfetti: false,
    showDecorative3dArrows: false,
    showDecorative3dCalloutPins: false,
    showMangaSfx: false,
    showImpactFlash: false,
    showSubtitleGradientUnlessActive: false,
    showSubtitlesByDefault: false,
    showPresenterByDefault: false,
    showWatermark: true,
    preservePhysicalEffects: true,
    restrainCameraAndTransitions: true,
    maxBloomStrength: 0.16,
    allowLensFlare: false,
    allowCameraShake: false
  }),
  studio_editorial: Object.freeze({
    id: "studio_editorial",
    label: "Studio Editorial (Kartu Info, Header & Subtitle VT)",
    description: "Mode editorial lengkap dengan header atas, kartu Hook/VS, info pills, meter sains, stamp, presenter Maou, dan subtitle warna.",
    showTopHeader: true,
    showPopups: true,
    showHookCard: true,
    showVsCard: true,
    showInfoCards: true,
    showCallouts: true,
    showMeters: true,
    showBannersAndStamps: true,
    showDecorativeConfetti: true,
    showDecorative3dArrows: true,
    showDecorative3dCalloutPins: true,
    showMangaSfx: true,
    showImpactFlash: true,
    showSubtitleGradientUnlessActive: true,
    showSubtitlesByDefault: true,
    showPresenterByDefault: true,
    showWatermark: false, // studio_editorial already shows its own header @MaouEdu.ID
    preservePhysicalEffects: true,
    restrainCameraAndTransitions: false,
    maxBloomStrength: 0.42,
    allowLensFlare: true,
    allowCameraShake: true
  })
});

export const RESTRAINED_PHYSICAL_VFX_2D = new Set([
  "rain_streaks_2d",
  "embers_petals_2d",
  "anime_sparkles_steam_2d"
]);

export const FLASHY_TRANSITIONS = new Set([
  "flash_gold",
  "whip_cut",
  "zoom_punch",
  "slide_left",
  "slide_right",
  "spin",
  "glitch"
]);

export function normalizeExportStylePreset(raw = "") {
  const key = String(raw || "").trim().toLowerCase();
  if (key === "studio_editorial" || key === "editorial" || key === "legacy_vt") {
    return "studio_editorial";
  }
  return DEFAULT_EXPORT_STYLE_PRESET;
}

export function resolveExportVisualPolicy({
  presetId = DEFAULT_EXPORT_STYLE_PRESET,
  manualShowPresenter = false,
  manualShowSubtitles = false,
  manualShowOverlays = false
} = {}) {
  const id = normalizeExportStylePreset(presetId);
  const preset = EXPORT_STYLE_PRESETS[id] || EXPORT_STYLE_PRESETS.clean_cinematic;
  const isClean = id === "clean_cinematic";
  const allowEditorialOverlays = !isClean || Boolean(manualShowOverlays);

  return {
    presetId: id,
    isCleanCinematic: isClean,
    showTopHeader: allowEditorialOverlays && preset.showTopHeader,
    showPopups: allowEditorialOverlays && preset.showPopups,
    showHookCard: allowEditorialOverlays && preset.showHookCard,
    showVsCard: allowEditorialOverlays && preset.showVsCard,
    showInfoCards: allowEditorialOverlays && preset.showInfoCards,
    showCallouts: allowEditorialOverlays && preset.showCallouts,
    showMeters: allowEditorialOverlays && preset.showMeters,
    showBannersAndStamps: allowEditorialOverlays && preset.showBannersAndStamps,
    showDecorativeConfetti: allowEditorialOverlays && preset.showDecorativeConfetti,
    showDecorative3dArrows: allowEditorialOverlays && preset.showDecorative3dArrows,
    showDecorative3dCalloutPins: allowEditorialOverlays && preset.showDecorative3dCalloutPins,
    showMangaSfx: allowEditorialOverlays && preset.showMangaSfx,
    showImpactFlash: allowEditorialOverlays && preset.showImpactFlash,
    showSubtitles: Boolean(manualShowSubtitles),
    showPresenter: Boolean(manualShowPresenter),
    showSubtitleBackdrop: Boolean(manualShowSubtitles) || (allowEditorialOverlays && preset.showSubtitleGradientUnlessActive),
    showWatermark: isClean ? true : Boolean(preset.showWatermark),
    preservePhysicalEffects: true,
    restrainCameraAndTransitions: isClean,
    allowCameraShake: !isClean,
    allowLensFlare: !isClean,
    maxBloomStrength: preset.maxBloomStrength
  };
}

export function resolveCleanCinematicTransition(rawStyle = "cut", rawDurationSec = 0.24, isClean = true) {
  const s = String(rawStyle || "cut").trim().toLowerCase();
  const dur = Number.isFinite(Number(rawDurationSec)) ? Number(rawDurationSec) : 0.24;
  if (!isClean) {
    return { transitionStyle: s || "cut", transitionDurationSec: dur };
  }
  if (s === "fade_black" || s === "crossfade") {
    return { transitionStyle: "fade_black", transitionDurationSec: Math.max(0.18, Math.min(0.32, dur || 0.26)) };
  }
  // Map flashy transitions (flash_gold, whip_cut, zoom_punch, slide_left, spin) to smooth restrained fade/cut!
  if (FLASHY_TRANSITIONS.has(s)) {
    return { transitionStyle: "fade_black", transitionDurationSec: 0.24 };
  }
  return { transitionStyle: "cut", transitionDurationSec: 0 };
}

export function resolveCleanCinematicCameraShot(rawShot = "wide_establishing", isClean = true) {
  const s = String(rawShot || "wide_establishing").trim();
  if (!isClean) return s;
  if (s === "disaster_shake") return "medium_shot";
  if (s === "low_angle_hazard") return "side_inspection";
  if (s === "closeup_drama") return "closeup_hands";
  return s;
}

export function sanitizeAnime2dBlueprintForCleanCinematic(bp, isClean = true) {
  if (!bp || typeof bp !== "object" || !isClean) return bp;
  const rawVfx = Array.isArray(bp.sakugaVfx2d) ? bp.sakugaVfx2d : [];
  const filteredVfx = rawVfx.filter((v) => RESTRAINED_PHYSICAL_VFX_2D.has(v));
  const rawCam = String(bp.cameraMotion2d || "slow_push_in");
  const cleanCam =
    rawCam === "dutch_shibuya_shake" || rawCam === "crash_zoom_impact"
      ? "slow_push_in"
      : rawCam;
  const g = bp.satsueiGrade || {};
  return {
    ...bp,
    cameraMotion2d: cleanCam,
    transitionStyle: "cut",
    sakugaVfx2d: filteredVfx,
    mangaSfxText: "",
    impactBeat: {
      ...(bp.impactBeat || {}),
      enabled: false
    },
    satsueiGrade: {
      ...g,
      bloomStrength: Math.min(Number(g.bloomStrength ?? 0.22), 0.16),
      dofBlur: Math.min(Number(g.dofBlur ?? 0.18), 0.10),
      chromaticPeak: Math.min(Number(g.chromaticPeak ?? 0.004), 0.002)
    }
  };
}

/**
 * Draws the ONLY authorized default visual overlay in `clean_cinematic` exports:
 * Exact brand wordmark "MaouEdu" in official Plus Jakarta Sans typography,
 * static, small, refined, subtle opacity, zero background box, bottom-right safe margin,
 * consistent across 9:16 (720x1280 / 1080x1920), 1:1 (720x720 / 1080x1080), and 16:9 (1280x720 / 1920x1080).
 */
export function drawMaouEduWatermark(ctx, canvasW, canvasH, opts = {}) {
  if (!ctx || !canvasW || !canvasH) return null;
  const w = Number(canvasW);
  const h = Number(canvasH);
  const minDim = Math.min(w, h);
  const fontSize = Math.max(15, Math.min(30, Math.round(minDim * 0.029)));
  const padX = Math.max(OFFICIAL_BRAND_WATERMARK.minPadXPx, Math.round(w * OFFICIAL_BRAND_WATERMARK.safeMarginRatioX));
  const padY = Math.max(OFFICIAL_BRAND_WATERMARK.minPadYPx, Math.round(h * OFFICIAL_BRAND_WATERMARK.safeMarginRatioY));
  const opacity = Number.isFinite(Number(opts.opacity))
    ? Math.max(0.38, Math.min(0.70, Number(opts.opacity)))
    : OFFICIAL_BRAND_WATERMARK.opacity;
  const text = OFFICIAL_BRAND_WATERMARK.text;

  ctx.save();
  ctx.font = `${OFFICIAL_BRAND_WATERMARK.fontWeight} ${fontSize}px ${OFFICIAL_BRAND_WATERMARK.fontFamily}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.globalAlpha = 1.0;

  // Subtle dark hairline shadow for clean legibility over bright daylight skies/water AND dark rooms — NO background panel!
  ctx.shadowColor = OFFICIAL_BRAND_WATERMARK.shadowColor;
  ctx.shadowBlur = OFFICIAL_BRAND_WATERMARK.shadowBlurPx;
  ctx.shadowOffsetX = OFFICIAL_BRAND_WATERMARK.shadowOffsetX;
  ctx.shadowOffsetY = OFFICIAL_BRAND_WATERMARK.shadowOffsetY;

  ctx.fillStyle = `rgba(255, 255, 255, ${opacity.toFixed(3)})`;
  const anchorX = w - padX;
  const anchorY = h - padY;

  if ("letterSpacing" in ctx) {
    try {
      ctx.letterSpacing = `${OFFICIAL_BRAND_WATERMARK.letterSpacingPx}px`;
    } catch {}
  }

  ctx.fillText(text, anchorX, anchorY);
  const metrics = ctx.measureText(text);
  const textW = Math.ceil(metrics?.width || fontSize * 4.4);
  const textH = Math.ceil(fontSize * 1.15);
  ctx.restore();

  const rect = {
    x: Math.max(0, anchorX - textW),
    y: Math.max(0, anchorY - textH),
    width: textW,
    height: textH
  };
  const areaPct = Number((((rect.width * rect.height) / (w * h)) * 100).toFixed(3));

  return {
    text,
    fontFamily: OFFICIAL_BRAND_WATERMARK.fontFamily,
    fontWeight: OFFICIAL_BRAND_WATERMARK.fontWeight,
    fontSizePx: fontSize,
    placement: "bottom-right",
    opacity,
    animated: false,
    hasBackgroundPanel: false,
    padXPx: padX,
    padYPx: padY,
    canvasW: w,
    canvasH: h,
    rect,
    frameAreaPct: areaPct,
    insideBottomRightSafeCorner:
      rect.x >= w * 0.62 &&
      rect.y >= h * 0.84 &&
      anchorX <= w - 12 &&
      anchorY <= h - 12
  };
}

export function createCleanExportTelemetryTracker(policy) {
  return {
    presetId: policy?.presetId || DEFAULT_EXPORT_STYLE_PRESET,
    isCleanCinematic: Boolean(policy?.isCleanCinematic),
    manualShowPresenter: Boolean(policy?.showPresenter),
    manualShowSubtitles: Boolean(policy?.showSubtitles),
    framesChecked: 0,
    popupUiFrames: 0,
    decorativeOverlayFrames: 0,
    subtitleFrames: 0,
    presenterFrames: 0,
    watermarkMissingFrames: 0,
    watermarkDuplicateFrames: 0,
    cameraShakeFrames: 0,
    flashyTransitionFrames: 0,
    physicalEffectsPreservedFrames: 0,
    watermarkSamples: [],
    violations: []
  };
}

export function recordCleanExportFrame(tracker, frameReport) {
  if (!tracker || !frameReport) return;
  tracker.framesChecked += 1;
  if (frameReport.drewPopupUi) tracker.popupUiFrames += 1;
  if (frameReport.drewDecorativeOverlays) tracker.decorativeOverlayFrames += 1;
  if (frameReport.drewSubtitles) tracker.subtitleFrames += 1;
  if (frameReport.drewPresenter) tracker.presenterFrames += 1;
  const wmCount = Number(frameReport.watermarkCount || 0);
  if (wmCount === 0) tracker.watermarkMissingFrames += 1;
  if (wmCount > 1) tracker.watermarkDuplicateFrames += 1;
  if (frameReport.usedCameraShake) tracker.cameraShakeFrames += 1;
  if (frameReport.usedFlashyTransition) tracker.flashyTransitionFrames += 1;
  if (frameReport.physicalEffectsPreserved !== false) tracker.physicalEffectsPreservedFrames += 1;
  if (frameReport.watermarkMeta && tracker.watermarkSamples.length < 3) {
    tracker.watermarkSamples.push(frameReport.watermarkMeta);
  }
}

export function validateCleanExportTelemetry(tracker) {
  const t = tracker || {};
  const frames = Math.max(0, Number(t.framesChecked) || 0);
  const firstWm = t.watermarkSamples?.[0] || null;
  const lastWm = t.watermarkSamples?.[t.watermarkSamples.length - 1] || firstWm;

  const wmStaticAcrossFrames =
    !firstWm ||
    !lastWm ||
    (firstWm.rect.x === lastWm.rect.x &&
      firstWm.rect.y === lastWm.rect.y &&
      firstWm.opacity === lastWm.opacity &&
      firstWm.animated === false);

  const checks = {
    hasFrames: frames > 0,
    noPopupUiExported: t.popupUiFrames === 0,
    noDecorativeOverlays: t.decorativeOverlayFrames === 0,
    noUnexpectedSubtitles: t.manualShowSubtitles ? true : t.subtitleFrames === 0,
    presenterHiddenByDefault: t.manualShowPresenter ? true : t.presenterFrames === 0,
    exactlyOneMaouEduWatermark:
      t.isCleanCinematic
        ? t.watermarkMissingFrames === 0 &&
          t.watermarkDuplicateFrames === 0 &&
          Boolean(firstWm) &&
          firstWm.text === "MaouEdu" &&
          firstWm.hasBackgroundPanel === false &&
          firstWm.insideBottomRightSafeCorner === true &&
          wmStaticAcrossFrames
        : true,
    physicalEffectsPreserved: frames > 0 && t.physicalEffectsPreservedFrames === frames,
    cameraAndTransitionsRestrained: t.isCleanCinematic
      ? t.cameraShakeFrames === 0 && t.flashyTransitionFrames === 0
      : true,
    interactionUnobscured: !firstWm || (firstWm.frameAreaPct < 2.5 && firstWm.insideBottomRightSafeCorner)
  };

  const failedChecks = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);

  return {
    ok: failedChecks.length === 0,
    presetId: t.presetId || DEFAULT_EXPORT_STYLE_PRESET,
    framesChecked: frames,
    checks,
    failedChecks,
    counts: {
      popupUiFrames: t.popupUiFrames || 0,
      decorativeOverlayFrames: t.decorativeOverlayFrames || 0,
      subtitleFrames: t.subtitleFrames || 0,
      presenterFrames: t.presenterFrames || 0,
      watermarkMissingFrames: t.watermarkMissingFrames || 0,
      watermarkDuplicateFrames: t.watermarkDuplicateFrames || 0,
      cameraShakeFrames: t.cameraShakeFrames || 0,
      flashyTransitionFrames: t.flashyTransitionFrames || 0,
      physicalEffectsPreservedFrames: t.physicalEffectsPreservedFrames || 0
    },
    watermark: firstWm
  };
}
