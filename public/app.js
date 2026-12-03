// MaouEdu AI — 1-Prompt Auto-Research & Pure 2D Studio MAPPA Anime + 3D Classic Video Studio
import {
  renderToonVideoFrame,
  drawScienceMeter,
  drawCelebrationConfetti
} from "/toon-renderer.js";
import {
  MaouAnimeMappaEngine,
  CHAR_POSE_URLS,
  chromaKeyAnimeCel,
  drawLiving2DAnimeHostCel
} from "/anime-mappa-engine.js";
import { exportDeterministicMp4Video } from "/video-engine/mp4-video-exporter.js";
import { MaouPromptToVideoWorkflow } from "/video-engine/prompt-to-video-workflow.js";
import { applyClientBaritoneDsp, applyNeuralVoiceMasterDsp } from "/voice-dsp-client.js";
import { synthesizeIndonesianNeuralPcm } from "/piper-neural-tts.js";
import { evaluateAudioDrivenViseme } from "/animation-core/viseme-lipsync.js";
import { MaouPresenterController } from "/presenter/maou-presenter-controller.js";
import { initMaouPresenterUI } from "/presenter/maou-presenter-ui.js";
import {
  resolveSceneDurationSec,
  drawSceneTransitionEffect,
  normalizeAudioSync
} from "/timeline-editor/timeline-engine.js";
import { initMaouTimelineEditor } from "/timeline-editor/timeline-editor.js";
import { MaouProjectStore } from "/projects/project-store.js";
import { initMaouProjectManagerUI } from "/projects/project-manager-ui.js";
import {
  initMaouTtsDiagnosticsUI,
  buildMergedTtsReport,
  sanitizeClientTtsLog
} from "/voice/tts-diagnostics-ui.js";
import { initAnimationQcInspector } from "/qc/animation-qc-ui.js";

const canvas = document.getElementById("videoCanvas");
const ctx = canvas.getContext("2d");

// Load Locked MC Raja Iblis Character Asset (used in Standby & 3D Classic Host fallback)
const mcImage = new Image();
mcImage.crossOrigin = "anonymous";
mcImage.src = "/assets/mc_default.jpg";

// Preload & Chroma-Key the 4 mc_default.jpg-locked 2D Anime Poses for Living 3D Presenter Mode!
const mc3dPoseCache = new Map();
for (const [poseKey, url] of Object.entries(CHAR_POSE_URLS)) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    mc3dPoseCache.set(poseKey, chromaKeyAnimeCel(img));
  };
  img.src = url;
}

// Studio State
let currentScript = null;
let activeSceneIndex = 0;
let activePhraseIndex = 0;
let isPlaying = false;
let playbackRunId = 0;
let stage3d = null;
let stage3dReady = false;
let animeMappaEngine = null;
let animeMappaReady = false;
let audioCtx = null;
let analyserNode = null;
let analyserData = null;
let smoothedVoiceEnergy = 0;
let sceneEnterTimestamp = performance.now();
let activeAudioSource = null;
let activePhraseTimers = [];
let bgmInterval = null;
let serverConfig = {
  elevenlabsVoiceId: "nPczCjzI2devNBz1zQrb",
  hasElevenlabsEnvKey: false,
  hasGeminiEnvKey: false,
  enableVeoHeroShots: false,
  gpuWorker: null,
  styleAnchors: { haikei: false, kyara: false, masterSheet: false }
};

let gpuWorkerState = {
  online: false,
  worker: null,
  checkpoints: [],
  loras: [],
  motionLoras: [],
  inputs: [],
  error: null
};

const sceneAudioBuffers = new Map();
const sceneVideoClips = new Map();
let mcAnimatedVideo = null;

// UI Elements
const simplePromptInput = document.getElementById("simplePromptInput");
const autoBuildVideoBtn = document.getElementById("autoBuildVideoBtn");
const toggleAutoVisionQc = document.getElementById("toggleAutoVisionQc");
const toggleAutoExportMp4 = document.getElementById("toggleAutoExportMp4");
const workflowStrip = document.getElementById("workflowStrip");
const workflowTotalTimer = document.getElementById("workflowTotalTimer");
const workflowModal = document.getElementById("workflowModal");
const workflowModalSubtitle = document.getElementById("workflowModalSubtitle");
const workflowModalList = document.getElementById("workflowModalList");
const openWorkflowBtn = document.getElementById("openWorkflowBtn");
const openWorkflowMapBtn = document.getElementById("openWorkflowMapBtn");
const promptWorkflow = new MaouPromptToVideoWorkflow();

const researchResultsBox = document.getElementById("researchResultsBox");
const visualFoundationBox = document.getElementById("visualFoundationBox");
const aiEngineBadge = document.getElementById("aiEngineBadge");
const tiktokUrlInput = document.getElementById("tiktokUrlInput");
const analyzeTiktokBtn = document.getElementById("analyzeTiktokBtn");
const tiktokAnalysisBox = document.getElementById("tiktokAnalysisBox");
const renderGeminiCinemaBtn = document.getElementById("renderGeminiCinemaBtn");
const criticRefineBtn = document.getElementById("criticRefineBtn");
const criticResultBox = document.getElementById("criticResultBox");
const exportQualitySelect = document.getElementById("exportQualitySelect");
const exportVideoBtn = document.getElementById("exportVideoBtn");
const exportProgressBox = document.getElementById("exportProgressBox");
const exportProgressFill = document.getElementById("exportProgressFill");
const exportProgressText = document.getElementById("exportProgressText");
const sceneListContainer = document.getElementById("sceneListContainer");
const videoTitleDisplay = document.getElementById("videoTitleDisplay");
const sceneCounterDisplay = document.getElementById("sceneCounterDisplay");
const activePoseBadge = document.getElementById("activePoseBadge");
const playFullVideoBtn = document.getElementById("playFullVideoBtn");
const playSceneBtn = document.getElementById("playSceneBtn");
const prevSceneBtn = document.getElementById("prevSceneBtn");
const nextSceneBtn = document.getElementById("nextSceneBtn");
const addSceneBtn = document.getElementById("addSceneBtn");

// Mutually-Exclusive Render Mode Selector + Active Overlay/Audio Toggles
const renderModeGroup = document.getElementById("renderModeGroup");
const toggleMcOverlay = document.getElementById("toggleMcOverlay");
const toggleYellowSubtitles = document.getElementById("toggleYellowSubtitles");
const toggleSfx = document.getElementById("toggleSfx");
const toggleBgm = document.getElementById("toggleBgm");
const veoHeroToggleWrap = document.getElementById("veoHeroToggleWrap");
const toggleVeoHeroShots = document.getElementById("toggleVeoHeroShots");

// Sprint 2 — Modular AI Virtual Presenter Maou Controller & UI Binding
const presenterController = new MaouPresenterController({
  poseCache: mc3dPoseCache,
  drawHostCel: drawLiving2DAnimeHostCel
});
let timelineEditor = null;
const timelineScrubState = {
  active: false,
  sceneIndex: 0,
  sceneElapsedSec: 0,
  sceneDurationSec: 4.6,
  playheadSec: 0
};
let projectManagerUI = null;
const presenterUI = initMaouPresenterUI({
  controller: presenterController,
  toggleMcOverlay,
  getActiveScene: () => currentScript?.scenes?.[activeSceneIndex] || null,
  getActiveSceneIndex: () => activeSceneIndex,
  onChange: () => {
    if (currentScript?.scenes?.length) {
      updateActiveSceneUI();
      timelineEditor?.refresh();
      projectManagerUI?.scheduleAutoDraftSave();
    }
  }
});
if (typeof window !== "undefined") {
  window.__maouPresenterController = presenterController;
}

// Sprint 3 — Modular Visual Multi-Track Timeline Editor & Manual Creative Control
timelineEditor = initMaouTimelineEditor({
  getScript: () => currentScript,
  getActiveSceneIndex: () => activeSceneIndex,
  getAudioBuffers: () => sceneAudioBuffers,
  getVideoClips: () => sceneVideoClips,
  getRenderMode: () => getSelectedRenderMode(),
  getIsPlaying: () => isPlaying,
  presenterController,
  onSelectScene: (idx) => {
    if (!currentScript?.scenes?.length) return;
    activeSceneIndex = Math.max(0, Math.min(currentScript.scenes.length - 1, idx));
    activePhraseIndex = 0;
    sceneEnterTimestamp = performance.now();
    updateActiveSceneUI();
  },
  onScrubTime: ({ playheadSec, active, location }) => {
    if (!currentScript?.scenes?.length) return;
    if (isPlaying) stopPlayback();
    timelineScrubState.active = Boolean(active);
    timelineScrubState.playheadSec = playheadSec;
    timelineScrubState.sceneIndex = location.sceneIndex;
    timelineScrubState.sceneElapsedSec = location.sceneElapsedSec;
    timelineScrubState.sceneDurationSec = location.sceneDurationSec;
    activeSceneIndex = location.sceneIndex;
    activePhraseIndex = location.phraseIndex;
  },
  onScriptMutated: ({ reason }) => {
    if (reason === "reorder" || reason === "duplicate" || reason === "delete" || reason === "ai_timeline_arrange" || reason === "narration_change" || reason === "label_change") {
      renderSceneList();
    }
    updateActiveSceneUI();
    projectManagerUI?.scheduleAutoDraftSave();
  },
  onTogglePlay: ({ action }) => {
    timelineScrubState.active = false;
    if (action === "stop") stopPlayback();
    else if (isPlaying) stopPlayback();
    else playFullVideo();
  },
  onAddScene: () => {
    addSceneBtn?.click();
  },
  onRerecordSceneAudio: (idx) => {
    sceneAudioBuffers.delete(idx);
    playSingleScene(idx).finally(() => timelineEditor?.refresh());
  }
});
if (typeof window !== "undefined") {
  window.__maouTimelineEditor = timelineEditor;
}

// Phase 6 — Modular Native Animation Quality Control Inspector
const animationQcInspector = initAnimationQcInspector({
  buttonId: "timelineQcInspectBtn",
  getScript: () => currentScript,
  getAudioBuffers: () => sceneAudioBuffers,
  getCanvas: () => canvas,
  getLatestTelemetry: () => stage3d?.lastFrameTelemetry || null,
  onScriptMutated: () => {
    timelineEditor?.refresh?.();
    updateActiveSceneUI();
  }
});
if (typeof window !== "undefined") {
  window.__maouAnimationQc = animationQcInspector;
}

// Sprint 4 — Modular Project Persistence Store (Supabase + LocalStorage Fallback + Draft Recovery)
const projectStore = new MaouProjectStore({
  getAccessPin: () => localStorage.getItem("maou_access_pin") || ""
});

function captureStudioProjectSnapshot() {
  if (!currentScript?.scenes?.length) return null;
  const tlSnap = timelineEditor?.getStateSnapshot?.() || { totalDurationSec: 0, zoom: 1.0, playheadSec: 0, activeSceneIndex };
  const presCfg = presenterController.getConfig();
  const renderMode = getSelectedRenderMode();
  const exportQuality = exportQualitySelect?.value || "720x1280";
  const [ew, eh] = exportQuality.split("x").map(Number);
  const aspectRatio = exportQuality === "1080x1080" ? "1:1" : exportQuality === "1280x720" ? "16:9" : "9:16";
  const voiceModeEl = document.getElementById("voiceModeSelect");
  const activeLocal = projectStore.activeClientProjectId ? projectStore.getActiveLocalProject() : null;
  const sceneAudioMeta = currentScript.scenes.map((_, i) => {
    const e = sceneAudioBuffers.get(i);
    return e ? { recorded: true, provider: e.provider || "", voiceName: e.voiceName || "", durationSec: Number((e.buffer?.duration || 0).toFixed(2)), playbackRate: e.playbackRate || 1.0 } : { recorded: false };
  });

  return {
    id: activeLocal?.id || null,
    clientProjectId: projectStore.activeClientProjectId || activeLocal?.clientProjectId || undefined,
    title: currentScript.title || activeLocal?.title || "Proyek MaouEdu",
    topic: currentScript.topic || simplePromptInput?.value?.trim() || "",
    status: activeLocal?.status || "draft",
    renderMode,
    presenterMode: presCfg.mode,
    aspectRatio,
    exportQuality,
    sceneCount: currentScript.scenes.length,
    totalDurationSec: tlSnap.totalDurationSec || 0,
    script: currentScript,
    presenterConfig: presCfg,
    timelineConfig: {
      zoom: tlSnap.zoom ?? 1.0,
      playheadSec: tlSnap.playheadSec ?? 0,
      activeSceneIndex,
      activeInspectorTab: tlSnap.activeInspectorTab || "scene",
      isCollapsed: Boolean(tlSnap.isCollapsed),
      totalDurationSec: tlSnap.totalDurationSec || 0
    },
    voiceConfig: {
      voiceMode: voiceModeEl?.value || localStorage.getItem("maou_voice_mode") || "free:maou_overlord",
      elevenlabsVoiceId: activeElevenlabsVoiceId || serverConfig.elevenlabsVoiceId || "",
      toggleSfx: Boolean(toggleSfx?.checked),
      toggleBgm: Boolean(toggleBgm?.checked),
      toggleYellowSubtitles: Boolean(toggleYellowSubtitles?.checked),
      toggleMcOverlay: Boolean(toggleMcOverlay?.checked),
      sceneAudioMeta
    },
    exportConfig: {
      exportQuality,
      aspectRatio,
      width: ew || 720,
      height: eh || 1280,
      fps: 30,
      includeBgm: Boolean(toggleBgm?.checked),
      renderMode
    },
    metadata: {
      schemaVersion: 4,
      savedFrom: "maouedu_studio_ui",
      lastExportAt: activeLocal?.metadata?.lastExportAt || null
    }
  };
}

function applyLoadedStudioProject(proj) {
  if (!proj || !proj.script) return;
  stopPlayback();
  timelineScrubState.active = false;
  currentScript = proj.script;
  activeSceneIndex = Math.max(0, Math.min((currentScript.scenes?.length || 1) - 1, Number(proj.timelineConfig?.activeSceneIndex || 0)));
  activePhraseIndex = 0;
  resetVideoVoiceSession();
  sceneAudioBuffers.clear();
  sceneVideoClips.clear();

  if (proj.renderMode) syncRenderModeUI(proj.renderMode);
  if (proj.presenterConfig) {
    presenterController.setConfig(proj.presenterConfig);
  }
  if (proj.exportConfig?.exportQuality && exportQualitySelect) {
    exportQualitySelect.value = proj.exportConfig.exportQuality;
  }
  if (proj.voiceConfig) {
    const vc = proj.voiceConfig;
    const voiceSel = document.getElementById("voiceModeSelect");
    if (voiceSel && vc.voiceMode) voiceSel.value = vc.voiceMode;
    if (toggleSfx && typeof vc.toggleSfx === "boolean") toggleSfx.checked = vc.toggleSfx;
    if (toggleBgm && typeof vc.toggleBgm === "boolean") toggleBgm.checked = vc.toggleBgm;
    if (toggleYellowSubtitles && typeof vc.toggleYellowSubtitles === "boolean") toggleYellowSubtitles.checked = vc.toggleYellowSubtitles;
    if (toggleMcOverlay && typeof vc.toggleMcOverlay === "boolean") toggleMcOverlay.checked = vc.toggleMcOverlay;
  }

  if (simplePromptInput && proj.topic) simplePromptInput.value = proj.topic;
  if (videoTitleDisplay) videoTitleDisplay.textContent = proj.title || currentScript.title || "MaouEdu 9:16 Preview Stage";
  if (currentScript.research) renderResearchBox(currentScript.research);

  renderSceneList();
  updateActiveSceneUI();
  presenterUI?.syncActiveScene();
  if (timelineEditor) {
    if (Number.isFinite(Number(proj.timelineConfig?.zoom))) timelineEditor.setZoom(Number(proj.timelineConfig.zoom));
    timelineEditor.refresh({ forceInspector: true });
    if (Number.isFinite(Number(proj.timelineConfig?.playheadSec))) {
      timelineEditor.setPlayheadSec(Number(proj.timelineConfig.playheadSec), { scrubPreview: true, syncScene: false });
    }
  }
}

projectManagerUI = initMaouProjectManagerUI({
  store: projectStore,
  captureSnapshot: captureStudioProjectSnapshot,
  applyLoadedProject: applyLoadedStudioProject,
  onProjectChanged: (proj) => {
    if (proj?.title && currentScript) {
      currentScript.title = proj.title;
      if (videoTitleDisplay) videoTitleDisplay.textContent = proj.title;
    }
  },
  createBlankProjectScript: (title) => ({
    title,
    topic: title,
    scenes: [
      {
        sceneNumber: 1,
        phase: "HOOK",
        mcPose: "default",
        mcPlacement: "presenter-left",
        componentLabel: "PEMBUKAAN",
        narration: `Selamat datang! Hari ini kita bedah [${title}] sampai tuntas!`,
        plainNarration: `Selamat datang! Hari ini kita bedah ${title} sampai tuntas!`,
        subtitlePhrases: parseSubtitlePhrasesClient(`Selamat datang! Hari ini kita bedah [${title}] sampai tuntas!`),
        transitionStyle: "cut",
        transitionDurationSec: 0,
        audioSync: { offsetSec: 0, playbackRate: 1.0, volume: 1.0, muted: false },
        presenter: { visible: true, placement: "left", scale: 1.0, expression: "smirk", gesture: "idle_breathe", showFocusPointer: true, focusTargetLabel: title.slice(0, 24) },
        timeline: { recommendedDurationSec: 4.0, manualEdited: false },
        sfx: "whoosh"
      }
    ]
  })
});
if (typeof window !== "undefined") {
  window.__maouProjectStore = projectStore;
  window.__maouProjectManager = projectManagerUI;
}
const ttsDiagnosticsUI = initMaouTtsDiagnosticsUI();
const clientTtsAudioCache = new Map();
if (typeof window !== "undefined") {
  window.__maouTtsDiagnostics = ttsDiagnosticsUI;
}
exportQualitySelect?.addEventListener("change", () => projectManagerUI?.scheduleAutoDraftSave());

function getSelectedRenderMode() {
  const checked = document.querySelector('input[name="renderMode"]:checked');
  const raw = checked?.value || localStorage.getItem("maou_render_mode") || "anime_mappa";
  return raw === "classic_3d" ? "classic_3d" : "anime_mappa";
}

function syncRenderModeUI(mode) {
  const activeMode = mode === "classic_3d" ? "classic_3d" : "anime_mappa";
  localStorage.setItem("maou_render_mode", activeMode);
  document.querySelectorAll(".render-mode-card").forEach((card) => {
    const isMatch = card.dataset.mode === activeMode;
    card.classList.toggle("active", isMatch);
    const rad = card.querySelector('input[type="radio"]');
    if (rad) rad.checked = isMatch;
  });
  if (renderGeminiCinemaBtn) {
    if (activeMode === "anime_mappa") {
      renderGeminiCinemaBtn.textContent = "⚔️ Render Ulang Anime 2D MAPPA (Gemini AI)";
      renderGeminiCinemaBtn.disabled = false;
    } else {
      renderGeminiCinemaBtn.textContent = "🧱 Mode 3D Klasik Aktif (Instant)";
      renderGeminiCinemaBtn.disabled = true;
    }
  }
  syncFeedbackTargetModeUI(activeMode);
}

let activeFeedbackTargetMode = "anime_mappa";

function normalizeFeedbackMode(mode) {
  return String(mode || "").trim().toLowerCase() === "classic_3d" ? "classic_3d" : "anime_mappa";
}

function getSelectedFeedbackTargetMode() {
  return normalizeFeedbackMode(activeFeedbackTargetMode || getSelectedRenderMode());
}

function formatModeBadgeText(mode) {
  return normalizeFeedbackMode(mode) === "classic_3d" ? "[👑 3D]" : "[🎨 2D]";
}

function syncFeedbackTargetModeUI(targetMode) {
  const mode = normalizeFeedbackMode(targetMode);
  activeFeedbackTargetMode = mode;
  document.querySelectorAll("#feedbackModeTabs .feedback-mode-tab").forEach((tab) => {
    const isMatch = tab.dataset.targetMode === mode;
    tab.classList.toggle("active", isMatch);
    tab.setAttribute("aria-selected", isMatch ? "true" : "false");
  });
  document.querySelectorAll("#globalFeedbackTags .feedback-tag-chip").forEach((chip) => {
    const tagMode = chip.dataset.tagMode || "all";
    const visible = tagMode === "all" || tagMode === mode;
    chip.classList.toggle("hidden", !visible);
    if (!visible) chip.classList.remove("active");
  });
  const noteInput = document.getElementById("globalFeedbackNoteInput");
  if (noteInput) {
    noteInput.placeholder =
      mode === "classic_3d"
        ? "Tulis yang aneh di hasil Diorama 3D (cth: animasi kaku/statis, kamera membosankan, kurang efek partikel, pencahayaan kurang)..."
        : "Tulis yang aneh di hasil Anime 2D (cth: karakter berubah jadi chibi, gerakan patah, background kepotong)...";
  }
}

// Local browser settings (never sent to GitHub)
function getLocalKeys() {
  const savedVoiceMode = localStorage.getItem("maou_voice_mode");
  const defaultVoiceMode =
    serverConfig.defaultVoiceProvider === "elevenlabs"
      ? "elevenlabs"
      : `free:${serverConfig.defaultFreePreset || "maou_overlord"}`;
  const voiceMode = savedVoiceMode || defaultVoiceMode;
  const isEl = voiceMode === "elevenlabs";
  const isPiper = voiceMode.startsWith("piper_neural:");
  const isExplicitGtts = voiceMode === "gtts_baritone" || voiceMode.startsWith("gtts_baritone:");
  let trainedVoiceProfile = null;
  try {
    const rawProf = localStorage.getItem("maou_trained_voice_profile");
    if (rawProf) trainedVoiceProfile = JSON.parse(rawProf);
  } catch {}
  return {
    voiceMode,
    voiceProvider: isEl
      ? "elevenlabs"
      : isPiper
        ? "piper_neural"
        : isExplicitGtts
          ? "gtts_baritone"
          : "gemini_free",
    allowOfflineGtts: isExplicitGtts,
    voicePreset: isEl
      ? "maou_overlord"
      : voiceMode.replace(/^(?:free|piper_neural|gtts_baritone):/, "") || "maou_overlord",
    trainedVoiceProfile,
    elevenlabsVoiceId:
      localStorage.getItem("maou_el_voice") || serverConfig.elevenlabsVoiceId || "nPczCjzI2devNBz1zQrb",
    elevenlabsApiKey: localStorage.getItem("maou_el_key") || "",
    aiProvider: localStorage.getItem("maou_ai_provider") || serverConfig.defaultAiProvider || "auto",
    sumopodApiKey: localStorage.getItem("maou_sumopod_key") || "",
    sumopodModel: localStorage.getItem("maou_sumopod_model") || "auto",
    geminiApiKey: localStorage.getItem("maou_gemini_key") || "",
    geminiTextModel: localStorage.getItem("maou_gemini_text_model") || "auto",
    geminiImageModel: localStorage.getItem("maou_gemini_image_model") || "auto",
    geminiTtsModel: localStorage.getItem("maou_gemini_tts_model") || "auto",
    comfyUrl:
      (gpuWorkerState?.online && gpuWorkerState?.worker?.tunnelUrl)
        ? gpuWorkerState.worker.tunnelUrl
        : localStorage.getItem("maou_comfy_url") || gpuWorkerState?.worker?.tunnelUrl || "",
    comfyCheckpoint: localStorage.getItem("maou_comfy_ckpt") || "",
    comfyLora: localStorage.getItem("maou_comfy_lora") || "auto",
    comfyMotionLora: localStorage.getItem("maou_comfy_motion_lora") || "auto",
    comfyLoraStrength: Number(localStorage.getItem("maou_comfy_lora_strength") || 0.72),
    comfyCharLock: localStorage.getItem("maou_comfy_char_lock") !== "false",
    kaggleUsername: localStorage.getItem("maou_kaggle_user") || serverConfig.defaultKaggleUsername || "",
    kaggleKey: localStorage.getItem("maou_kaggle_key") || "",
    kaggleSlug: localStorage.getItem("maou_kaggle_slug") || serverConfig.defaultKaggleSlug || "",
    accessPin: localStorage.getItem("maou_access_pin") || ""
  };
}

function populateGeminiModelsUI(catalog) {
  if (!catalog || !catalog.categories) return;
  const keys = getLocalKeys();
  const badge = document.getElementById("geminiModelsCountBadge");
  if (badge) {
    const srcLabel = catalog.source === "live_api" ? "Live API" : "Katalog";
    badge.textContent = `${catalog.total || 0} Model (${srcLabel})`;
  }

  const fillSelect = (elId, items, defaultLabel, currentVal) => {
    const sel = document.getElementById(elId);
    if (!sel) return;
    sel.innerHTML = "";
    const autoOpt = document.createElement("option");
    autoOpt.value = "auto";
    autoOpt.textContent = defaultLabel;
    sel.appendChild(autoOpt);

    const groups = new Map();
    for (const m of items || []) {
      const gName = m.group || "Gemini";
      if (!groups.has(gName)) groups.set(gName, []);
      groups.get(gName).push(m);
    }
    for (const [gName, list] of groups.entries()) {
      const og = document.createElement("optgroup");
      og.label = gName;
      for (const m of list) {
        const opt = document.createElement("option");
        opt.value = m.id;
        opt.textContent = m.label && m.label !== m.id ? `${m.label} [${m.id}]` : m.id;
        og.appendChild(opt);
      }
      sel.appendChild(og);
    }
    sel.value = Array.from(sel.options).some((o) => o.value === currentVal) ? currentVal : "auto";
  };

  const cats = catalog.categories;
  fillSelect("geminiTextModelSelect", cats.text, `⚡ Auto Smart Router (${(cats.text || []).length} Model Teks/Vision)`, keys.geminiTextModel);
  fillSelect("geminiTtsModelSelect", cats.tts, `⚡ Auto Rotasi (${(cats.tts || []).length} Model TTS Anti-Limit)`, keys.geminiTtsModel);
  fillSelect("geminiImageModelSelect", cats.image, `⚡ Auto (${(cats.image || []).length} Model Nano Banana / Image)`, keys.geminiImageModel);

  const listBox = document.getElementById("geminiAllModelsListBox");
  if (listBox) {
    const sections = [
      ["🧠 Teks / Naskah / Sutradara / Vision", cats.text],
      ["🖼️ Gambar / Nano Banana", cats.image],
      ["🎙️ Suara Gratis (Gemini TTS)", cats.tts],
      ["🎵 Musik (Lyria)", cats.music],
      ["🔬 Research, Live Audio, Genie 4 & Embedding", cats.specialized]
    ];
    listBox.innerHTML = sections
      .filter(([, arr]) => Array.isArray(arr) && arr.length)
      .map(
        ([title, arr]) =>
          `<div style="margin-bottom:6px;"><strong style="color:#fde68a;">${title} (${arr.length}):</strong><br/>${arr
            .map((m) => `<code style="margin-right:4px;display:inline-block;">${escapeHtml(m.id)}</code>`)
            .join(" ")}</div>`
      )
      .join("");
  }
}

function populateSumopodModelsUI(sumopodInfo = null) {
  if (!sumopodInfo) return;
  const keys = getLocalKeys();
  const sel = document.getElementById("sumopodModelSelect");
  const badge = document.getElementById("sumopodStatusBadge");
  const st = document.getElementById("sumopodModelsSyncStatus");
  const models = Array.isArray(sumopodInfo.models) ? sumopodInfo.models : [];

  if (badge) {
    badge.textContent = sumopodInfo.ok
      ? `🟢 Aktif (${models.length} Model)`
      : serverConfig.hasSumopodEnvKey || keys.sumopodApiKey
        ? "⚠️ Periksa Key"
        : "Belum Diisi";
    badge.className = sumopodInfo.ok ? "badge badge-gold" : "badge badge-outline";
  }

  if (sel && models.length) {
    const prev = keys.sumopodModel || "auto";
    sel.innerHTML = "";
    const autoOpt = document.createElement("option");
    autoOpt.value = "auto";
    autoOpt.textContent = `⚡ Auto Pilihan Terbaik di Key (${models[0]?.id || "deepseek-v4.1-flash-1017"})`;
    sel.appendChild(autoOpt);
    for (const m of models) {
      const opt = document.createElement("option");
      opt.value = m.id;
      const ctxLabel = m.maxInputTokens ? ` • ${(m.maxInputTokens / 1000).toFixed(0)}k ctx` : "";
      opt.textContent = `💎 ${m.id}${ctxLabel}`;
      sel.appendChild(opt);
    }
    sel.value = Array.from(sel.options).some((o) => o.value === prev) ? prev : "auto";
  }

  if (st) {
    if (sumopodInfo.ok) {
      st.textContent = `✅ Aktif: ${models.map((m) => m.id).join(", ")} (via ai.sumopod.com/v1)`;
    } else if (serverConfig.hasSumopodEnvKey) {
      st.textContent = `SUMOPOD_API_KEY aktif di server (.env.local / Env Vars) • ${sumopodInfo.warning || ""}`;
    } else if (sumopodInfo.warning) {
      st.textContent = sumopodInfo.warning;
    }
  }
}

function renderScriptTrainerUI(summary = null) {
  if (!summary) return;
  serverConfig.trainedScriptSummary = summary;
  const badge = document.getElementById("scriptTrainBadge");
  const hint = document.getElementById("scriptTrainActiveHint");
  const sumBadge = document.getElementById("sumopodStatusBadge");

  const parity = Number(summary.estimatedParityPct) || 90;
  const exCount = Number(summary.goldenExemplarCount) || 0;
  const liveCount = Number(summary.liveLearnedCount) || 0;
  const teacher = summary.teacherModel || "deepseek-v4.1-flash-1017";

  if (badge) {
    badge.textContent = summary.distilledSessions > 0
      ? `🎓 Terlatih ~${parity}% (${exCount} Emas + ${liveCount} Live)`
      : `🎓 Siap Dilatih (${teacher})`;
    badge.className = summary.distilledSessions > 0 ? "badge badge-gold" : "badge badge-outline";
  }

  if (hint) {
    if (summary.sumopodExhausted) {
      hint.innerHTML = `<span style="color:#fca5a5;">⚡ <strong>Saldo/Limit Sumopod Habis</strong> — otomatis memakai <strong>AI Gratis Terlatih (~${parity}% gaya ${teacher})</strong>!</span>`;
      if (sumBadge) {
        sumBadge.textContent = "⚡ Habis → AI Gratis";
        sumBadge.className = "badge badge-outline";
      }
    } else {
      const trainedLabel = summary.trainedAt
        ? `Terakhir dilatih: ${new Date(summary.trainedAt).toLocaleString("id-ID")}`
        : "Belum ada sesi distilasi live";
      hint.textContent = `Otak aktif: ${summary.activeBrainLabel} • ${trainedLabel}. Setiap hasil Sumopod juga otomatis dipelajari AI Gratis.`;
    }
  }
}

async function syncLiveGeminiModels(silent = false) {
  const btn = document.getElementById("syncGeminiModelsBtn");
  const sumBtn = document.getElementById("syncSumopodModelsBtn");
  const st = document.getElementById("geminiModelsSyncStatus");
  if (btn && !silent) {
    btn.disabled = true;
    btn.textContent = "⏳ Sinkronisasi dari Gemini API...";
  }
  if (sumBtn && !silent) {
    sumBtn.disabled = true;
    sumBtn.textContent = "⏳...";
  }
  try {
    const keys = getLocalKeys();
    const typedKey = document.getElementById("geminiApiKeyInput")?.value.trim() || keys.geminiApiKey;
    const typedSumopodKey = document.getElementById("sumopodApiKeyInput")?.value.trim() || keys.sumopodApiKey;
    const resp = await fetch("/api/models", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ geminiApiKey: typedKey, sumopodApiKey: typedSumopodKey })
    });
    const data = await resp.json();
    if (data?.categories) {
      serverConfig.geminiCatalog = data;
      populateGeminiModelsUI(data);
      if (st) {
        st.textContent =
          data.source === "live_api"
            ? `✅ ${data.total} model Gemini aktif tersinkron langsung dari API key!`
            : data.warning || `Katalog bawaan (${data.total} model) siap dipakai.`;
      }
    }
    if (data?.sumopod) {
      populateSumopodModelsUI(data.sumopod);
    }
  } catch (err) {
    if (st && !silent) st.textContent = `⚠️ Gagal sync live: ${err.message}`;
  } finally {
    if (btn && !silent) {
      btn.disabled = false;
      btn.textContent = "🔄 Sync Live Semua Model dari API Gemini";
    }
    if (sumBtn && !silent) {
      sumBtn.disabled = false;
      sumBtn.textContent = "🔄 Cek Model";
    }
  }
}

function updateVoiceStatusUI(keysArg = null) {
  const keys = keysArg || getLocalKeys();
  const dot = document.getElementById("voiceStatusDot");
  const lbl = document.getElementById("voiceStatusLabel");
  const trainBadge = document.getElementById("voiceTrainBadge");
  if (keys.voiceProvider === "piper_neural") {
    if (dot) dot.classList.add("active-el");
    if (lbl) lbl.textContent = "Suara Neural Indonesia (Bebas Kuota • Piper VITS)";
    if (trainBadge) trainBadge.textContent = "Neural ID • Bebas Kuota";
  } else if (keys.voiceProvider === "gtts_baritone") {
    if (dot) dot.classList.add("active-el");
    if (lbl) lbl.textContent = "Mode Darurat/Offline Baritone (gTTS Manual)";
    if (trainBadge) trainBadge.textContent = "Darurat gTTS Manual";
  } else if (keys.voiceProvider === "gemini_free") {
    const prof = keys.trainedVoiceProfile;
    const matchPct = prof?.estimatedMatchPct || (keys.voicePreset === "maou_overlord" ? 91 : 88);
    const vName = prof?.geminiVoiceName || (keys.voicePreset === "maou_chill" ? "Umbriel" : keys.voicePreset === "maou_intense" ? "Fenrir" : keys.voicePreset === "maou_narrator" ? "Charon" : "Algenib");
    const hasGem = serverConfig.hasGeminiEnvKey || Boolean(keys.geminiApiKey);
    if (dot) dot.classList.toggle("active-el", hasGem);
    if (lbl) lbl.textContent = hasGem ? `Suara Gratis Terlatih (~${matchPct}% • ${vName})` : "Gemini Key Belum Diatur";
    if (trainBadge) trainBadge.textContent = `Profil: ${vName} (~${matchPct}%)`;
  } else {
    const hasEl = serverConfig.hasElevenlabsEnvKey || Boolean(keys.elevenlabsApiKey);
    if (dot) dot.classList.toggle("active-el", hasEl);
    if (lbl) lbl.textContent = hasEl ? `ElevenLabs (${keys.elevenlabsVoiceId})` : "ElevenLabs Belum Diatur";
  }
}

function formatDurationHm(totalSec = 0) {
  const s = Math.max(0, Math.round(Number(totalSec) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  return hrs > 0 ? `${hrs}j ${mins}m` : `${mins}m`;
}

function formatResetSchedule(isoStr, msUntilReset) {
  const ms = Number(msUntilReset) || 0;
  const days = Math.floor(ms / 86_400_000);
  const hrs = Math.floor((ms % 86_400_000) / 3_600_000);
  const countdown = days > 0 ? `dlm ${days}h ${hrs}j` : `dlm ${Math.max(1, hrs)}j`;
  try {
    const dt = new Date(isoStr);
    const label = dt.toLocaleDateString("id-ID", {
      weekday: "short",
      day: "numeric",
      month: "short"
    });
    const hhmm = dt.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    return `${label} ${hhmm} (${countdown})`;
  } catch {
    return countdown;
  }
}

function populateGpuModelDropdowns(data = {}) {
  const keys = getLocalKeys();
  const loras = Array.isArray(data.loras) ? data.loras : [];
  const ckpts = Array.isArray(data.checkpoints) ? data.checkpoints : [];
  const mLoras = Array.isArray(data.motionLoras) ? data.motionLoras : [];

  const fillLoraSelect = (selId, currentVal) => {
    const sel = document.getElementById(selId);
    if (!sel) return;
    sel.innerHTML = "";
    [
      ["auto", `✨ Auto Pilih LoRA (${loras.length} tersedia)`],
      ["none", "Tanpa LoRA (Checkpoint + IP-Adapter)"]
    ].forEach(([val, txt]) => {
      const o = document.createElement("option");
      o.value = val;
      o.textContent = txt;
      sel.appendChild(o);
    });
    for (const l of loras) {
      const o = document.createElement("option");
      o.value = l;
      o.textContent = `✨ ${l}`;
      sel.appendChild(o);
    }
    sel.value = Array.from(sel.options).some((o) => o.value === currentVal) ? currentVal : "auto";
  };

  fillLoraSelect("quickComfyLoraSelect", keys.comfyLora);
  fillLoraSelect("comfyLoraSelect", keys.comfyLora);

  const ckptSel = document.getElementById("comfyCheckpointSelect");
  if (ckptSel) {
    ckptSel.innerHTML = `<option value="">⚡ Auto Checkpoint (${ckpts.length} tersedia)</option>`;
    for (const c of ckpts) {
      const o = document.createElement("option");
      o.value = c;
      o.textContent = c;
      ckptSel.appendChild(o);
    }
    ckptSel.value = ckpts.includes(keys.comfyCheckpoint) ? keys.comfyCheckpoint : "";
  }

  const mlSel = document.getElementById("comfyMotionLoraSelect");
  if (mlSel) {
    mlSel.innerHTML = `<option value="auto">⚡ Auto Sesuai Phase (Zoom/Pan)</option><option value="none">Tanpa Motion LoRA</option>`;
    for (const m of mLoras) {
      const o = document.createElement("option");
      o.value = m;
      o.textContent = `🎞️ ${m}`;
      mlSel.appendChild(o);
    }
    mlSel.value = Array.from(mlSel.options).some((o) => o.value === keys.comfyMotionLora) ? keys.comfyMotionLora : "auto";
  }
}

function renderGpuWorkerHud(statusPayload = null) {
  const payload = statusPayload || gpuWorkerState || {};
  const w = payload.worker || {};
  const online = Boolean(payload.online ?? w.online);
  const platformLabel = w.platform === "colab" ? "Colab" : w.platform === "kaggle" ? "Kaggle" : "GPU";
  const hasWeeklyLimit = Number(w.weeklyLimitHours) > 0;
  const remText =
    hasWeeklyLimit && w.weeklyRemainingHours !== null && w.weeklyRemainingHours !== undefined
      ? `${Number(w.weeklyRemainingHours).toFixed(1)}/${w.weeklyLimitHours}j`
      : null;

  const pillDot = document.getElementById("gpuStatusDot");
  const pillLbl = document.getElementById("gpuStatusPillLabel");
  if (pillDot) {
    pillDot.classList.remove("active-el", "gpu-offline", "gpu-warn");
    pillDot.classList.add(online ? (w.lowQuotaWarning ? "gpu-warn" : "active-el") : "gpu-offline");
  }
  if (pillLbl) {
    if (online) {
      pillLbl.textContent = remText
        ? `GPU ${platformLabel}: Tersambung • Sisa ${remText}`
        : `GPU ${platformLabel}: Tersambung (${formatDurationHm(w.sessionElapsedSec)})`;
    } else {
      pillLbl.textContent = remText ? `GPU LoRA Offline • Limit ${remText}` : "GPU LoRA: Offline";
    }
  }

  const cardBadge = document.getElementById("gpuCardStateBadge");
  if (cardBadge) {
    cardBadge.textContent = online ? `🟢 ${platformLabel} Online` : "⚪ Offline";
    cardBadge.className = online ? "badge badge-gold" : "badge badge-outline";
  }

  const summaryEl = document.getElementById("gpuQuotaSummaryText");
  if (summaryEl) {
    if (online) {
      const loraCount = Array.isArray(payload.loras) ? payload.loras.length : 0;
      summaryEl.innerHTML = `✅ <strong>Otomatis Tersambung</strong> ke <code>${escapeHtml(w.tunnelUrl || "tunnel")}</code> (${loraCount} LoRA siap dipakai).`;
    } else {
      summaryEl.innerHTML = `Jalankan <strong>Sel 4</strong> di notebook <code title="MaouEdu_Anime_LoRA_ComfyUI.ipynb">Kaggle/Colab</code> agar otomatis tersambung ke web ini.`;
    }
  }

  const barFill = document.getElementById("gpuQuotaBarFill");
  if (barFill) {
    const pct = hasWeeklyLimit ? Math.min(100, Math.max(0, Number(w.weeklyPercentUsed) || 0)) : online ? 25 : 0;
    barFill.style.width = `${pct}%`;
    barFill.classList.toggle("danger", Boolean(w.lowQuotaWarning) || pct >= 85);
  }

  const weeklyEl = document.getElementById("gpuWeeklyLimitText");
  if (weeklyEl) {
    if (hasWeeklyLimit) {
      const livePrefix = w.kaggleQuotaSynced ? "🔄 Live • " : "";
      weeklyEl.textContent = `${livePrefix}Sisa ${Number(w.weeklyRemainingHours ?? w.weeklyLimitHours).toFixed(1)}j / ${w.weeklyLimitHours}j (Terpakai ${formatDurationHm(w.weeklyUsedSeconds)})`;
    } else {
      weeklyEl.textContent = "Dinamis (Colab Free)";
    }
  }

  const resetEl = document.getElementById("gpuResetCountdownText");
  if (resetEl) {
    resetEl.textContent = hasWeeklyLimit ? formatResetSchedule(w.weekResetAt, w.msUntilReset) : "Sesuai antrean Colab";
  }

  const sessionEl = document.getElementById("gpuSessionTimerText");
  if (sessionEl) {
    sessionEl.textContent = online
      ? `${formatDurationHm(w.sessionElapsedSec)} • Sisa ${formatDurationHm(w.sessionRemainingSec)}`
      : `Offline (Maks ${w.sessionMaxHours || 12}j/sesi)`;
  }

  const vramEl = document.getElementById("gpuVramText");
  if (vramEl) {
    vramEl.textContent = online
      ? `${w.gpuCount > 1 ? `${w.gpuCount}× ` : ""}${w.gpuName || "GPU"} (${w.vramFreeGb}/${w.vramTotalGb} GB)`
      : "-";
  }

  const noteEl = document.getElementById("gpuQuotaHonestyNote");
  if (noteEl && w.quotaNote) noteEl.textContent = w.quotaNote;

  const settingsBadge = document.getElementById("settingsGpuBadge");
  if (settingsBadge) settingsBadge.textContent = online ? `🟢 ${platformLabel} Online` : "Offline";
  const settingsLine = document.getElementById("settingsGpuStatusLine");
  if (settingsLine) {
    settingsLine.textContent = online
      ? `✅ Tersambung ke ${w.gpuName} • ${(payload.checkpoints || []).length} Checkpoint • ${(payload.loras || []).length} LoRA`
      : payload.error || "Belum ada Server GPU aktif.";
  }

  if (w.tunnelUrl) {
    const qInp = document.getElementById("quickComfyUrlInput");
    const sInp = document.getElementById("comfyUrlInput");
    if (qInp && !qInp.value) qInp.value = w.tunnelUrl;
    if (sInp && !sInp.value) sInp.value = w.tunnelUrl;
  }

  const rc = payload.remoteControl || w.remoteControl || {};
  const startBtn = document.getElementById("remoteStartGpuBtn");
  const stopBtn = document.getElementById("remoteStopGpuBtn");
  const rcHint = document.getElementById("remoteGpuControlHint");
  const bStat = String(rc.batchStatus || "").toLowerCase();

  if (startBtn) {
    startBtn.disabled = bStat === "pushing";
    startBtn.textContent = online
      ? "🔄 Restart / Push GPU"
      : bStat === "pushing" || bStat === "queued" || bStat === "running"
        ? `⏳ Booting (${bStat})...`
        : "🟢 Nyalakan GPU";
  }
  if (stopBtn) {
    stopBtn.disabled = !online && bStat !== "pushing" && bStat !== "stopping" && bStat !== "running" && bStat !== "queued";
    stopBtn.textContent = bStat === "stopping" ? "⏳ Mematikan..." : "🔴 Matikan GPU";
  }
  if (rcHint) {
    if (bStat === "stopping" || rc.desiredState === "stop") {
      rcHint.innerHTML = `<span style="color:#fde68a;">⏳ Perintah matikan dikirim — menghentikan ComfyUI &amp; GPU (≤20 detik)...</span>`;
    } else if (!online && (bStat === "pushing" || bStat === "queued" || bStat === "running")) {
      const kLink = rc.kaggleKernelId ? ` (<a href="https://www.kaggle.com/code/${encodeURIComponent(rc.kaggleKernelId).replace("%2F", "/")}" target="_blank" style="color:#38bdf8;">cek Kaggle</a>)` : "";
      rcHint.innerHTML = `<span style="color:#93c5fd;">🚀 Batch GPU Kaggle status: <strong>${escapeHtml(bStat)}</strong>${kLink} — otomatis Online setelah setup &amp; download model selesai (~5–12 menit).</span>`;
    } else if (rc.failureMessage && !online) {
      rcHint.innerHTML = `<span style="color:#fca5a5;">⚠️ Kaggle gagal: ${escapeHtml(rc.failureMessage)}</span>`;
    } else if (online) {
      rcHint.textContent = "Klik 🔴 Matikan GPU kapan saja untuk memutus ComfyUI & menyelamatkan kuota.";
    } else {
      const keys = getLocalKeys();
      const hasKAuth = Boolean(serverConfig.hasKaggleEnvAuth || keys.kaggleKey);
      rcHint.textContent = hasKAuth
        ? "Token Kaggle siap — klik 🟢 Nyalakan GPU untuk menyalakan T4 langsung dari web."
        : "Isi Token Kaggle 1x di ⚙️ API & Voice agar bisa 🟢 Nyalakan GPU langsung dari web.";
    }
  }

  populateGpuModelDropdowns(payload);
}

let remoteGpuPollTimer = null;
function scheduleRemoteGpuPoll(targetExpectOnline = true) {
  if (remoteGpuPollTimer) clearInterval(remoteGpuPollTimer);
  let ticks = 0;
  remoteGpuPollTimer = setInterval(async () => {
    ticks++;
    if (ticks > 120) {
      clearInterval(remoteGpuPollTimer);
      remoteGpuPollTimer = null;
      return;
    }
    const keys = getLocalKeys();
    try {
      await fetch("/api/comfy-lora", {
        method: "POST",
        headers: buildDirectorHeaders(),
        body: JSON.stringify({
          action: "remote_status",
          kaggleUsername: keys.kaggleUsername,
          kaggleKey: keys.kaggleKey,
          kaggleSlug: keys.kaggleSlug
        })
      });
    } catch {}
    const st = await refreshGpuWorkerStatus({ quick: true });
    const rc = st?.remoteControl || st?.worker?.remoteControl || {};
    const bStat = String(rc.batchStatus || "").toLowerCase();
    if (targetExpectOnline && st?.online) {
      clearInterval(remoteGpuPollTimer);
      remoteGpuPollTimer = null;
      refreshGpuWorkerStatus({ quick: false });
    } else if (targetExpectOnline && (bStat === "complete" || bStat === "error" || bStat === "cancelled")) {
      clearInterval(remoteGpuPollTimer);
      remoteGpuPollTimer = null;
    } else if (!targetExpectOnline && !st?.online && rc.desiredState !== "stop") {
      clearInterval(remoteGpuPollTimer);
      remoteGpuPollTimer = null;
    }
  }, 10000);
}

async function refreshGpuWorkerStatus({ comfyUrlOverride = "", quick = false, registerManual = false } = {}) {
  try {
    const manualUrl = String(comfyUrlOverride || "").trim();

    if (registerManual && manualUrl) {
      await fetch("/api/comfy-lora", {
        method: "POST",
        headers: buildDirectorHeaders(),
        body: JSON.stringify({ action: "register", tunnelUrl: manualUrl })
      });
    }

    const qs = new URLSearchParams();
    if (manualUrl) qs.set("comfyUrl", manualUrl);
    if (quick) qs.set("quick", "1");
    let resp = await fetch(`/api/comfy-lora?${qs.toString()}`);
    let data = await resp.json();

    // If manualUrl/cached URL is stale/offline, retry with server-registered latest tunnel automatically
    if (!data?.online && !manualUrl && localStorage.getItem("maou_comfy_url")) {
      localStorage.removeItem("maou_comfy_url");
    }

    if (data?.worker) {
      gpuWorkerState = {
        online: Boolean(data.online),
        remoteControl: data.remoteControl || data.worker?.remoteControl || null,
        worker: data.worker,
        checkpoints: data.checkpoints || [],
        loras: data.loras || [],
        motionLoras: data.motionLoras || [],
        inputs: data.inputs || [],
        error: data.error || null
      };
      if (data.worker.tunnelUrl && (data.online || registerManual)) {
        localStorage.setItem("maou_comfy_url", data.worker.tunnelUrl);
        const qInp = document.getElementById("quickComfyUrlInput");
        const sInp = document.getElementById("comfyUrlInput");
        if (qInp) qInp.value = data.worker.tunnelUrl;
        if (sInp) sInp.value = data.worker.tunnelUrl;
      }
      renderGpuWorkerHud(gpuWorkerState);
    }
    return gpuWorkerState;
  } catch (err) {
    renderGpuWorkerHud({ ...gpuWorkerState, online: false, error: err.message });
    return gpuWorkerState;
  }
}

function buildDirectorHeaders() {
  const keys = getLocalKeys();
  const h = { "Content-Type": "application/json" };
  if (keys.accessPin) h["X-Access-Pin"] = keys.accessPin;
  return h;
}

let directorBrainState = null;
let vtThumbDataUrl = "";

async function fetchDirectorBrain() {
  try {
    const resp = await fetch("/api/director/playbook");
    const data = await resp.json();
    if (resp.ok && data) {
      directorBrainState = data;
      if (data.playbook?.shader_presets?.engine3dUpgrades) {
        mergeAndApplyEngine3dUpgrades(data.playbook.shader_presets.engine3dUpgrades, { persist: true });
      }
      renderAiBrainUI(data);
    }
    return data;
  } catch (err) {
    console.warn("Fetch AI Brain warning:", err);
    return null;
  }
}

function renderAiBrainUI(state) {
  if (!state) return;
  const pb = state.playbook || { version: 1 };
  const verLabel = document.getElementById("aiBrainVersionLabel");
  if (verLabel) verLabel.textContent = `v${pb.version || 1}`;

  const activeBadge = document.getElementById("aiBrainActiveBadge");
  if (activeBadge) activeBadge.textContent = `Playbook v${pb.version || 1}`;

  const statusLine = document.getElementById("aiBrainStatusLine");
  if (statusLine) {
    const icon = state.configured && state.schemaReady ? "🟢" : state.configured ? "🟠" : "🟡";
    statusLine.textContent = `${icon} ${state.statusMessage || "Playbook Lokal Aktif"}`;
  }

  const pbSummary = document.getElementById("aiBrainPlaybookSummary");
  if (pbSummary) {
    const pacing = pb.pacing_rules || {};
    const negs = Array.isArray(pb.negative_constraints) ? pb.negative_constraints : [];
    pbSummary.classList.remove("hidden");
    pbSummary.innerHTML = `
      <div><strong>Changelog:</strong> ${escapeHtml(pb.changelog || "-")}</div>
      <div style="font-size:0.74rem;margin-top:4px;">
        <strong>Pacing:</strong> Cut <code>${pacing.avg_cut_duration_sec ?? 2.4}s</code> • Hook <code>${pacing.hook_duration_sec ?? 2.5}s</code> • Rasio Host/Cutaway <code>${pacing.host_vs_cutaway_ratio || "45:55"}</code>
      </div>
      <div style="font-size:0.73rem;margin-top:4px;opacity:0.9;"><strong>Guidelines:</strong> ${escapeHtml(pb.prompt_guidelines || "")}</div>
      <div style="font-size:0.72rem;margin-top:4px;color:#fda4af;"><strong>Larangan Ketat:</strong> ${negs.slice(0, 6).map((x) => escapeHtml(x)).join(" • ") || "-"}</div>
    `;
  }

  const rollSel = document.getElementById("rollbackVersionSelect");
  if (rollSel && Array.isArray(state.history)) {
    rollSel.innerHTML = state.history
      .map((h) => {
        const selected = h.version === pb.version ? "selected" : "";
        return `<option value="${h.version}" ${selected}>v${h.version}${h.is_active ? " (AKTIF)" : ""} — ${escapeHtml(String(h.changelog || "").slice(0, 38))}</option>`;
      })
      .join("");
  }

  const misBox = document.getElementById("learnedMistakesListBox");
  if (misBox) {
    const list = Array.isArray(state.mistakes) ? state.mistakes : [];
    const local2d = getCinemaStyleMemory("anime_mappa").filter((m) => m.priority || /^Hindari pola aneh/i.test(m.lesson));
    const local3d = getCinemaStyleMemory("classic_3d").filter((m) => m.priority || /^Hindari pola aneh/i.test(m.lesson));
    const remoteHtml = list
      .map((m) => {
        const is3d = isMistakeFor3D(m);
        const badgeHtml = is3d
          ? `<span class="feedback-mode-badge mode-3d">[👑 3D]</span>`
          : `<span class="feedback-mode-badge mode-2d">[🎨 2D]</span>`;
        return `
        <div class="brain-item">
          <div>${badgeHtml}<strong>[${escapeHtml(m.category)} • Sev ${m.severity}/5 • x${m.occurrences}]</strong> ${escapeHtml(m.symptom)}</div>
          <div style="color:#fda4af;font-size:0.71rem;">❌ Hindari: ${escapeHtml(m.bad_pattern)}</div>
          <div style="color:#6ee7b7;font-size:0.71rem;">✅ Aturan: ${escapeHtml(m.corrective_rule)}</div>
        </div>`;
      })
      .join("");
    const local2dHtml = local2d
      .map(
        (m, i) => `
        <div class="brain-item" style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
          <div>
            <div><span class="feedback-mode-badge mode-2d">[🎨 2D]</span><strong>[Memori Lokal 2D]</strong> ${escapeHtml(m.lesson)}</div>
            <div style="color:#fecdd3;font-size:0.7rem;">⚡ Aktif khusus di prompt Anime 2D MAPPA &amp; negative prompt ComfyUI LoRA</div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm remove-local-lesson-btn" data-lesson-mode="anime_mappa" data-lesson-idx="${i}" title="Hapus catatan lokal 2D ini">✕</button>
        </div>`
      )
      .join("");
    const local3dHtml = local3d
      .map(
        (m, i) => `
        <div class="brain-item" style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
          <div>
            <div><span class="feedback-mode-badge mode-3d">[👑 3D]</span><strong>[Upgrade Lokal 3D]</strong> ${escapeHtml(m.lesson)}</div>
            <div style="color:#fde68a;font-size:0.7rem;">⚡ Aktif khusus di Director Rules 3D (stage3d) &amp; Engine Parameter scene3d.js</div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm remove-local-lesson-btn" data-lesson-mode="classic_3d" data-lesson-idx="${i}" title="Hapus catatan lokal 3D ini">✕</button>
        </div>`
      )
      .join("");
    const eng3d = getSavedEngine3dUpgrades();
    const eng3dHtml = `
      <div class="brain-item" style="border-color:rgba(245,158,11,0.45);">
        <div><span class="feedback-mode-badge mode-3d">[👑 3D]</span><strong>Parameter Mesin 3D Aktif (scene3d.js)</strong></div>
        <div style="color:#fde68a;font-size:0.71rem;margin-top:3px;">
          Motion: <code>${eng3d.motionIntensity}x</code> • Kamera: <code>${eng3d.cameraDynamicLevel}x</code> • Partikel: <code>${Math.round((eng3d.ambientParticles || 0) * 100)}%</code> • Cahaya: <code>${escapeHtml(eng3d.lightingPreset)}</code> • Ipul Idle: <code>${eng3d.workerIdleEnergy}x</code>
        </div>
      </div>`;
    const combined = eng3dHtml + remoteHtml + local3dHtml + local2dHtml;
    misBox.innerHTML = combined
      ? combined
      : `<div class="field-hint">Belum ada catatan cacat/aneh tersimpan. Pilih tab 2D atau 3D di kotak <strong>Komen Hasil Aneh (Keseluruhan Video)</strong> lalu kirim agar AI belajar otomatis.</div>`;
    misBox.querySelectorAll(".remove-local-lesson-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = normalizeFeedbackMode(btn.dataset.lessonMode);
        const idx = Number(btn.dataset.lessonIdx);
        const pool = mode === "classic_3d" ? local3d : local2d;
        const target = pool[idx];
        if (target?.lesson) {
          removeCinemaStyleLesson(target.lesson, mode);
          renderAiBrainUI(directorBrainState || state);
        }
      });
    });
  }
  updateGlobalFeedbackMemoryBadge();

  const vtBox = document.getElementById("vtRefListBox");
  if (vtBox) {
    const vts = Array.isArray(state.vtReferences) ? state.vtReferences : [];
    vtBox.innerHTML = vts.length
      ? vts
          .map(
            (v) => `
            <div class="brain-item">
              <div><strong>🎬 ${escapeHtml(v.title)}</strong> • Avg Cut <code>${v.avg_cut_duration_sec}s</code> • Rasio <code>${escapeHtml(v.camera_patterns?.host_vs_cutaway_ratio || "-")}</code></div>
              <div style="font-size:0.71rem;opacity:0.86;">Hook: ${escapeHtml(v.hook_structure?.hook_formula || v.source_notes || "-")}</div>
            </div>`
          )
          .join("")
      : `<div class="field-hint">Belum ada referensi VT yang di-ingest.</div>`;
  }
}

function getAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (!analyserNode) {
    analyserNode = audioCtx.createAnalyser();
    analyserNode.fftSize = 256;
    analyserData = new Uint8Array(analyserNode.frequencyBinCount);
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  return audioCtx;
}

function getLiveVoiceEnergy() {
  if (!isPlaying || !analyserNode || !analyserData) {
    smoothedVoiceEnergy *= 0.85;
    return smoothedVoiceEnergy;
  }
  analyserNode.getByteFrequencyData(analyserData);
  let sum = 0;
  // Focus on human speech frequencies (bins 2..28)
  for (let i = 2; i < 28; i++) sum += analyserData[i];
  const raw = Math.min(1, sum / (26 * 135));
  smoothedVoiceEnergy = smoothedVoiceEnergy * 0.65 + raw * 0.35;
  return smoothedVoiceEnergy;
}

function unlockAudioContextSync() {
  try {
    const actx = getAudioContext();
    if (actx && actx.state === "suspended") {
      actx.resume().catch(() => {});
    }
    return actx;
  } catch {
    return null;
  }
}

function base64ToArrayBuffer(base64) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatStageDuration(ms) {
  if (!ms || ms <= 0) return "";
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`;
}

function getStatusBadgeLabel(stage) {
  if (stage.status === "running") return "⏳ Proses...";
  if (stage.status === "done") return stage.metric || formatStageDuration(stage.elapsedMs) || "✅ OK";
  if (stage.status === "skipped") return "⏭️ Lewat";
  if (stage.status === "error") return "⚠️ Error";
  return "Menunggu";
}

function renderWorkflowUI(snapshot) {
  if (workflowTotalTimer) {
    if (snapshot.isRunning) {
      const runningStage = snapshot.stages.find((s) => s.status === "running");
      workflowTotalTimer.textContent = runningStage
        ? `⏳ Tahap ${runningStage.step}/7: ${runningStage.shortLabel.replace(/^\d+\.\s*/, "")}`
        : "⏳ Menjalankan Workflow...";
    } else if (snapshot.totalElapsedMs > 0) {
      workflowTotalTimer.textContent = `✅ Selesai dalam ${formatStageDuration(snapshot.totalElapsedMs)}`;
    } else {
      workflowTotalTimer.textContent = "⚡ Workflow Siap • 7 Tahap";
    }
  }

  if (workflowStrip) {
    workflowStrip.innerHTML = snapshot.stages
      .map((st, idx) => {
        const arrow = idx < snapshot.stages.length - 1 ? `<div class="wf-chip-arrow">→</div>` : "";
        const safeTitle = escapeHtml(st.title);
        const safeDetail = escapeHtml(st.detail);
        const safeBadge = escapeHtml(getStatusBadgeLabel(st));
        return `
          <button type="button" class="wf-chip ${escapeHtml(st.status)}" data-stage-id="${escapeHtml(st.id)}" title="${safeTitle}: ${safeDetail}">
            <div class="wf-chip-top">
              <span>${st.icon} ${escapeHtml(st.shortLabel)}</span>
              <span class="wf-chip-badge">${safeBadge}</span>
            </div>
            <div class="wf-chip-detail">${safeDetail}</div>
          </button>${arrow}
        `;
      })
      .join("");

    workflowStrip.querySelectorAll(".wf-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        openWorkflowModal(chip.dataset.stageId);
      });
    });
  }

  if (workflowModalSubtitle && snapshot.activeTopic) {
    workflowModalSubtitle.textContent = `Topik aktif: "${snapshot.activeTopic}" • Mode: ${
      snapshot.renderMode === "classic_3d" ? "🧱 3D Klasik" : "⚔️ Anime 2D Studio MAPPA"
    }${snapshot.totalElapsedMs ? ` • Total waktu: ${formatStageDuration(snapshot.totalElapsedMs)}` : ""}`;
  }

  if (workflowModalList) {
    workflowModalList.innerHTML = snapshot.stages
      .map((st, idx) => {
        const dur = formatStageDuration(st.elapsedMs);
        const canRerun = Boolean(st.rerunAction && currentScript?.scenes?.length && !snapshot.isRunning);
        const rerunLabelMap = {
          rerunProduction: "⚔️ Render Ulang Visual",
          rerunVisionQc: "👁️ Jalankan Vision QC",
          rerunVoice: "🎙️ Rekam Ulang Suara",
          rerunExport: "⬇️ Export Video MP4"
        };
        const arrow = idx < snapshot.stages.length - 1 ? `<div class="wf-node-arrow">↓</div>` : "";
        return `
          <div class="wf-node-card ${escapeHtml(st.status)}" data-modal-stage="${escapeHtml(st.id)}">
            <div class="wf-node-head">
              <div class="wf-node-title">${st.step}. ${st.icon} ${escapeHtml(st.title)}</div>
              <div class="wf-node-meta">
                <span class="badge badge-outline">${escapeHtml(st.actor)}</span>
                <code>${escapeHtml(st.endpoint)}</code>
                <span class="wf-chip-badge">${escapeHtml(getStatusBadgeLabel(st))}${dur ? ` • ${escapeHtml(dur)}` : ""}</span>
              </div>
            </div>
            <div class="wf-node-desc">${escapeHtml(st.description)}</div>
            <div class="wf-node-foot">
              <span><strong>Status &amp; Output:</strong> ${escapeHtml(st.detail)}</span>
              ${
                canRerun
                  ? `<button type="button" class="btn btn-secondary btn-sm wf-rerun-btn" data-rerun="${escapeHtml(st.rerunAction)}">${
                      rerunLabelMap[st.rerunAction] || "🔄 Jalankan"
                    }</button>`
                  : ""
              }
            </div>
          </div>${arrow}
        `;
      })
      .join("");

    workflowModalList.querySelectorAll(".wf-rerun-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const act = btn.dataset.rerun;
        workflowModal?.classList.add("hidden");
        if (act === "rerunProduction") await renderScenesForActiveMode();
        else if (act === "rerunVisionQc") await runGeminiVisualCritic(activeSceneIndex);
        else if (act === "rerunVoice") {
          promptWorkflow.beginStage("voice", "Merekam ulang suara ElevenLabs...");
          let okCount = 0;
          for (let i = 0; i < (currentScript?.scenes?.length || 0); i++) {
            const e = await ensureSceneAudio(i);
            if (e?.buffer) okCount++;
          }
          promptWorkflow.completeStage(
            "voice",
            `${okCount}/${currentScript?.scenes?.length || 0} audio ElevenLabs siap`,
            `${okCount}/${currentScript?.scenes?.length || 0} OK`
          );
        } else if (act === "rerunExport") await exportFullVideo();
      });
    });
  }
}

function openWorkflowModal(focusStageId = null) {
  if (!workflowModal) return;
  renderWorkflowUI(promptWorkflow.getSnapshot());
  workflowModal.classList.remove("hidden");
  if (focusStageId) {
    const targetCard = workflowModalList?.querySelector(`[data-modal-stage="${focusStageId}"]`);
    targetCard?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

promptWorkflow.subscribe(renderWorkflowUI);

// Procedural Sound Effects
function playProceduralSfx(type, destNode = null) {
  if (!toggleSfx.checked) return;
  try {
    const actx = getAudioContext();
    const target = destNode || actx.destination;
    const now = actx.currentTime;

    if (type === "error") {
      const osc = actx.createOscillator();
      const gain = actx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.28);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(target);
      osc.start(now);
      osc.stop(now + 0.31);
    } else if (type === "pop") {
      const osc = actx.createOscillator();
      const gain = actx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.09);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(target);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === "ding") {
      const osc = actx.createOscillator();
      const gain = actx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.setValueAtTime(1318.5, now + 0.08);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(gain);
      gain.connect(target);
      osc.start(now);
      osc.stop(now + 0.45);
    } else if (type === "victory") {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = actx.createOscillator();
        const gain = actx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now + i * 0.07);
        gain.gain.setValueAtTime(0.14, now + i * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.5);
        osc.connect(gain);
        gain.connect(target);
        osc.start(now + i * 0.07);
        osc.stop(now + i * 0.07 + 0.52);
      });
    } else {
      const osc = actx.createOscillator();
      const gain = actx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.18);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(target);
      osc.start(now);
      osc.stop(now + 0.22);
    }
  } catch { }
}

function startBgm(destNode = null) {
  stopBgm();
  if (!toggleBgm.checked) return;
  const actx = getAudioContext();
  const target = destNode || actx.destination;
  const notes = [110, 130.81, 146.83, 130.81, 98, 110, 164.81, 146.83];
  let step = 0;

  bgmInterval = setInterval(() => {
    if (!isPlaying || !toggleBgm.checked) return;
    const now = actx.currentTime;
    const osc = actx.createOscillator();
    const gain = actx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(notes[step % notes.length], now);
    gain.gain.setValueAtTime(0.008, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(target);
    osc.start(now);
    osc.stop(now + 0.36);
    step++;
  }, 380);
}

function stopBgm() {
  if (bgmInterval) {
    clearInterval(bgmInterval);
    bgmInterval = null;
  }
}

function parseSubtitlePhrasesClient(narration) {
  const tokens = [];
  const regex = /\[([^\]]+)\]|(\S+)/g;
  let m;
  while ((m = regex.exec(narration)) !== null) {
    if (m[1]) {
      tokens.push({ text: m[1], highlight: true });
    } else if (m[2]) {
      const clean = m[2];
      const auto = /^(TAPI,?|JADI,?|SELAMAT!?)$/i.test(clean);
      tokens.push({ text: clean, highlight: auto });
    }
  }
  const phrases = [];
  let cur = [];
  for (let i = 0; i < tokens.length; i++) {
    cur.push(tokens[i]);
    if (/[.!?,;:]$/.test(tokens[i].text) || cur.length >= 4 || i === tokens.length - 1) {
      phrases.push(cur);
      cur = [];
    }
  }
  return phrases.length ? phrases : [[{ text: narration, highlight: false }]];
}

// ============================================================================
// 1-PROMPT AUTONOMOUS WORKFLOW (Prompt -> Research -> Script -> Visual 2D/3D -> Vision QC -> ElevenLabs -> Video/MP4)
// ============================================================================
async function runAutonomousPromptBuild(promptText, autoPlayAfter = true) {
  unlockAudioContextSync();
  const cleanPrompt = (promptText || simplePromptInput.value).trim();
  if (!cleanPrompt) {
    simplePromptInput.value = "";
    simplePromptInput.placeholder = "Isi dulu topik atau ide video kamu di sini!";
    simplePromptInput.focus();
    return;
  }

  // Always keep prompt column clean & ready for the next generation
  simplePromptInput.value = "";
  videoTitleDisplay.textContent = `⏳ Merancang: ${cleanPrompt.slice(0, 46)}`;

  stopPlayback();
  autoBuildVideoBtn.disabled = true;
  autoBuildVideoBtn.textContent = "⏳ Menjalankan Workflow...";

  const activeMode = getSelectedRenderMode();
  const autoVisionQc = Boolean(toggleAutoVisionQc?.checked);
  const autoExportMp4 = Boolean(toggleAutoExportMp4?.checked);
  const keys = getLocalKeys();
  const refUrl = tiktokUrlInput.value.trim();

  try {
    await promptWorkflow.execute({
      prompt: cleanPrompt,
      referenceUrl: refUrl,
      renderMode: activeMode,
      autoVisionQc,
      autoExportMp4,
      handlers: {
        onResearchAndScript: async ({ prompt, referenceUrl }) => {
          autoBuildVideoBtn.textContent = "🔍 2-3/7 Riset Online & Script...";
          const modeMemoryHints = getTopStyleMemoryHints(6, activeMode);
          const resp = await fetch("/api/research-and-script", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              prompt,
              referenceUrl,
              renderMode: activeMode,
              styleMemoryHints: modeMemoryHints,
              geminiApiKey: keys.geminiApiKey,
              geminiModel: keys.geminiTextModel,
              sumopodApiKey: keys.sumopodApiKey,
              sumopodModel: keys.sumopodModel,
              aiProvider: keys.aiProvider
            })
          });
          const data = await resp.json();
          if (!resp.ok || data.error) throw new Error(data.error || "Gagal membuat video.");
          return data;
        },

        onScriptReady: async (data) => {
          // Start a fresh project identity when user builds a brand-new AI script so previous projects are never overwritten
          projectStore.setActiveProjectId("");
          currentScript = data;
          activeSceneIndex = 0;
          activePhraseIndex = 0;
          resetVideoVoiceSession();
          sceneAudioBuffers.clear();
          sceneVideoClips.clear();

          videoTitleDisplay.textContent = currentScript.title;
          aiEngineBadge.textContent = currentScript.sumopodFallbackNotice
            ? `⚡ ${currentScript.aiEngine || "AI Gratis Terlatih"}`
            : currentScript.aiEngine || "Auto-Research";
          if (currentScript.sumopodFallbackNotice) {
            aiEngineBadge.title = currentScript.sumopodFallbackNotice;
            if (serverConfig.trainedScriptSummary) {
              renderScriptTrainerUI({
                ...serverConfig.trainedScriptSummary,
                sumopodExhausted: true
              });
            }
          }
          renderResearchBox(currentScript.research);
          if (currentScript.referenceMetadata) showTikTokAnalysis(currentScript.referenceMetadata);
          renderSceneList();
          updateActiveSceneUI();
          projectManagerUI?.scheduleAutoDraftSave();
        },

        onVisualProduction: async (data) => {
          if (activeMode === "anime_mappa") {
            autoBuildVideoBtn.textContent = `⚔️ 4/7 Anime 2D MAPPA (${data.scenes.length} Scene)...`;
            const res = await renderScenesWithAnimeMappa();
            const useLoraGpu = Boolean(document.getElementById("toggleAutoComfyLora")?.checked);
            if (useLoraGpu && currentScript?.scenes?.length) {
              await runComfyLoraBatchForWorkflow();
            }
            return res;
          }
          return { ok: true };
        },

        onVisionQc: async (data) => {
          // Pick the key dramatic TAPI/CLIMAX scene (or scene 0) for automatic Gemini Vision inspection
          const peakIdx = Math.max(
            0,
            data.scenes.findIndex((s) => s.phase === "TAPI" || s.phase === "CLIMAX")
          );
          autoBuildVideoBtn.textContent = `👁️ 5/7 Gemini Vision QC Scene #${peakIdx + 1}...`;
          return await runGeminiVisualCritic(peakIdx);
        },

        onVoiceSynthesis: async (data, onVoiceProgress) => {
          const curKeys = getLocalKeys();
          const res = await ensureAllScenesConsistentAudio({
            interRequestDelayMs: 1000,
            onStatus: (idx, total, msg) => {
              autoBuildVideoBtn.textContent = msg || `🎙️ 6/7 Suara ${idx + 1}/${total}...`;
            },
            onSceneDone: (doneCount, total) => {
              onVoiceProgress?.(doneCount, total);
            }
          });
          return {
            readyCount: res.readyCount,
            voiceId:
              lockedVideoVoiceSession.provider === "elevenlabs"
                ? lockedVideoVoiceSession.elevenlabsVoiceId || activeElevenlabsVoiceId || curKeys.elevenlabsVoiceId
                : lockedVideoVoiceSession.geminiModel || curKeys.voicePreset,
            lastError: res.lastError
          };
        },

        onExportMp4: async () => {
          autoBuildVideoBtn.textContent = "🎬 7/7 Export Video MP4 HD...";
          return await exportFullVideo();
        },

        onFinalizePreview: async () => {
          if (activeMode === "anime_mappa" && animeMappaEngine && currentScript?.scenes?.length) {
            await animeMappaEngine.ensureAssetsReady(
              currentScript.scenes.map((s) => s.animeBlueprint).filter(Boolean)
            );
          }
          if (autoPlayAfter) {
            playFullVideo();
          }
        }
      }
    });

    autoBuildVideoBtn.textContent = "✨ Buat Video Otomatis";
    autoBuildVideoBtn.disabled = false;
  } catch (e) {
    alert("Terjadi kendala saat menjalankan workflow video: " + e.message);
    autoBuildVideoBtn.textContent = "✨ Buat Video Otomatis";
    autoBuildVideoBtn.disabled = false;
  }
}

const DEFAULT_ENGINE_3D_UPGRADES = Object.freeze({
  motionIntensity: 1.0,
  cameraDynamicLevel: 1.0,
  ambientParticles: 0.45,
  lightingPreset: "studio",
  workerIdleEnergy: 1.0,
  outlineCrispness: 1.0,
  appliedRules: []
});

function getFeedbackMemoryStorageKey(targetMode = "anime_mappa") {
  return normalizeFeedbackMode(targetMode) === "classic_3d"
    ? "maou_feedback_memory_3d"
    : "maou_feedback_memory_2d";
}

function migrateLegacyFeedbackMemoryOnce() {
  try {
    const legacyRaw = localStorage.getItem("maou_cinema_style_memory");
    if (!legacyRaw) return;
    if (!localStorage.getItem("maou_feedback_memory_2d")) {
      localStorage.setItem("maou_feedback_memory_2d", legacyRaw);
    }
    localStorage.removeItem("maou_cinema_style_memory");
  } catch {}
}

function getCinemaStyleMemory(targetMode = "anime_mappa") {
  migrateLegacyFeedbackMemoryOnce();
  try {
    const key = getFeedbackMemoryStorageKey(targetMode);
    const arr = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveCinemaStyleLesson(lesson, score, { priority = false, targetMode = "anime_mappa" } = {}) {
  if (!lesson) return;
  const mode = normalizeFeedbackMode(targetMode);
  try {
    const key = getFeedbackMemoryStorageKey(mode);
    const list = getCinemaStyleMemory(mode);
    list.unshift({
      lesson: String(lesson).slice(0, 180),
      score: Number(score) || (priority ? 99 : 80),
      priority: Boolean(priority),
      targetMode: mode,
      ts: Date.now()
    });
    const dedup = [];
    const seen = new Set();
    for (const item of list) {
      if (!seen.has(item.lesson)) {
        seen.add(item.lesson);
        dedup.push(item);
      }
      if (dedup.length >= 16) break;
    }
    localStorage.setItem(key, JSON.stringify(dedup));
  } catch {}
  updateGlobalFeedbackMemoryBadge();
}

function removeCinemaStyleLesson(lessonText, targetMode = "anime_mappa") {
  if (!lessonText) return;
  const mode = normalizeFeedbackMode(targetMode);
  try {
    const key = getFeedbackMemoryStorageKey(mode);
    const next = getCinemaStyleMemory(mode).filter((item) => item.lesson !== lessonText);
    localStorage.setItem(key, JSON.stringify(next));
  } catch {}
  updateGlobalFeedbackMemoryBadge();
}

function getTopStyleMemoryHints(limit = 5, targetMode = "anime_mappa") {
  const mode = normalizeFeedbackMode(targetMode);
  const list = getCinemaStyleMemory(mode);
  const prioritized = list.filter((m) => m.priority || /^Hindari pola aneh/i.test(m.lesson));
  const others = list
    .filter((m) => !prioritized.includes(m))
    .sort((a, b) => (b.score || 0) - (a.score || 0));
  return [...prioritized, ...others].slice(0, limit).map((m) => m.lesson);
}

function isMistakeFor3D(mistake) {
  if (!mistake || typeof mistake !== "object") return false;
  const joined = `${mistake.symptom || ""} ${mistake.bad_pattern || ""} ${mistake.corrective_rule || ""}`;
  return /\[3d\]|\[👑\s*3d\]|classic_3d|stage3d|diorama 3d|scene3d/i.test(joined);
}

function getSavedEngine3dUpgrades() {
  try {
    const raw = JSON.parse(localStorage.getItem("maou_engine_3d_upgrades") || "null");
    if (raw && typeof raw === "object") {
      return {
        ...DEFAULT_ENGINE_3D_UPGRADES,
        ...raw,
        appliedRules: Array.isArray(raw.appliedRules) ? raw.appliedRules.slice(0, 12) : []
      };
    }
  } catch {}
  return { ...DEFAULT_ENGINE_3D_UPGRADES };
}

function compileLocal3DEngineUpgradePatch(feedbackText = "", current = getSavedEngine3dUpgrades()) {
  const txt = String(feedbackText || "").toLowerCase();
  const next = { ...DEFAULT_ENGINE_3D_UPGRADES, ...(current || {}) };
  const changes = [];

  if (/kaku|statis|diam|mati|lambat|lemas|stiff|frozen|kurang gerak|animasi/i.test(txt)) {
    next.motionIntensity = Number(Math.min(2.0, Math.max(1.35, (next.motionIntensity || 1.0) + 0.35)).toFixed(2));
    next.workerIdleEnergy = Number(Math.min(1.9, Math.max(1.35, (next.workerIdleEnergy || 1.0) + 0.35)).toFixed(2));
    changes.push(`motionIntensity=${next.motionIntensity}x`, `workerIdleEnergy=${next.workerIdleEnergy}x`);
  }
  if (/kamera|membosankan|monoton|statis|angle|sudut|zoom|flat|boring/i.test(txt)) {
    next.cameraDynamicLevel = Number(Math.min(2.0, Math.max(1.35, (next.cameraDynamicLevel || 1.0) + 0.35)).toFixed(2));
    changes.push(`cameraDynamicLevel=${next.cameraDynamicLevel}x`);
  }
  if (/efek|partikel|sepi|hampa|kosong|vfx|spark|debu/i.test(txt)) {
    next.ambientParticles = Number(Math.min(1.0, Math.max(0.75, (next.ambientParticles || 0.45) + 0.25)).toFixed(2));
    changes.push(`ambientParticles=${Math.round(next.ambientParticles * 100)}%`);
  }
  if (/gelap|redup|kurang terang|terlalu gelap/i.test(txt)) {
    next.lightingPreset = "bright_clean";
    changes.push(`lightingPreset=bright_clean`);
  } else if (/cahaya|pencahayaan|lighting|kontras|dramatis|silau|pucat|datar/i.test(txt)) {
    next.lightingPreset = "dramatic_rim";
    changes.push(`lightingPreset=dramatic_rim`);
  }
  if (!changes.length && txt.trim()) {
    next.motionIntensity = Number(Math.min(1.85, Math.max(1.25, (next.motionIntensity || 1.0) + 0.2)).toFixed(2));
    next.cameraDynamicLevel = Number(Math.min(1.85, Math.max(1.25, (next.cameraDynamicLevel || 1.0) + 0.2)).toFixed(2));
    changes.push(`motionIntensity=${next.motionIntensity}x`, `cameraDynamicLevel=${next.cameraDynamicLevel}x`);
  }

  const ruleText = String(feedbackText || "").trim().slice(0, 120);
  const existingRules = Array.isArray(next.appliedRules) ? next.appliedRules : [];
  next.appliedRules = ruleText
    ? Array.from(new Set([ruleText, ...existingRules])).slice(0, 12)
    : existingRules;
  next.updatedAt = new Date().toISOString();
  return { upgrades: next, changes };
}

function mergeAndApplyEngine3dUpgrades(patch, { persist = true } = {}) {
  if (!patch || typeof patch !== "object") return getSavedEngine3dUpgrades();
  const cur = getSavedEngine3dUpgrades();
  const merged = {
    ...cur,
    ...(Number.isFinite(Number(patch.motionIntensity))
      ? { motionIntensity: Math.max(0.8, Math.min(2.2, Number(patch.motionIntensity))) }
      : {}),
    ...(Number.isFinite(Number(patch.cameraDynamicLevel))
      ? { cameraDynamicLevel: Math.max(0.8, Math.min(2.2, Number(patch.cameraDynamicLevel))) }
      : {}),
    ...(Number.isFinite(Number(patch.ambientParticles))
      ? { ambientParticles: Math.max(0.0, Math.min(1.0, Number(patch.ambientParticles))) }
      : {}),
    ...(Number.isFinite(Number(patch.workerIdleEnergy))
      ? { workerIdleEnergy: Math.max(0.8, Math.min(2.0, Number(patch.workerIdleEnergy))) }
      : {}),
    ...(Number.isFinite(Number(patch.outlineCrispness))
      ? { outlineCrispness: Math.max(0.8, Math.min(1.6, Number(patch.outlineCrispness))) }
      : {}),
    ...(typeof patch.lightingPreset === "string" && patch.lightingPreset.trim()
      ? { lightingPreset: patch.lightingPreset.trim() }
      : {}),
    appliedRules: Array.from(
      new Set([
        ...(Array.isArray(patch.appliedRules) ? patch.appliedRules : []),
        ...(Array.isArray(cur.appliedRules) ? cur.appliedRules : [])
      ])
    ).slice(0, 12),
    updatedAt: patch.updatedAt || new Date().toISOString()
  };

  if (persist) {
    try {
      localStorage.setItem("maou_engine_3d_upgrades", JSON.stringify(merged));
    } catch {}
  }
  if (stage3d && typeof stage3d.applyEngineUpgrades === "function") {
    stage3d.applyEngineUpgrades(merged);
  }
  return merged;
}

function applyStage3dPatchToScene(sceneObj, stage3dPatch) {
  if (!sceneObj || !stage3dPatch || typeof stage3dPatch !== "object") return false;
  sceneObj.visual = sceneObj.visual || {};
  sceneObj.visual.stage3d = sceneObj.visual.stage3d || {};
  let applied = false;
  if (stage3dPatch.cameraShot) {
    sceneObj.visual.stage3d.cameraShot = stage3dPatch.cameraShot;
    applied = true;
  }
  if (stage3dPatch.skyMode) {
    sceneObj.visual.stage3d.skyMode = stage3dPatch.skyMode;
    applied = true;
  }
  if (stage3dPatch.environment) {
    sceneObj.visual.stage3d.environment = stage3dPatch.environment;
    applied = true;
  }
  if (stage3dPatch.workerAction) {
    sceneObj.visual.workerAction = stage3dPatch.workerAction;
    applied = true;
  }
  if (Array.isArray(stage3dPatch.addFx) && stage3dPatch.addFx.length) {
    sceneObj.visual.fx = Array.from(new Set([...(sceneObj.visual.fx || []), ...stage3dPatch.addFx]));
    applied = true;
  }
  if (Array.isArray(stage3dPatch.objects) && stage3dPatch.objects.length) {
    sceneObj.visual.stage3d.objects = stage3dPatch.objects;
    applied = true;
  }
  if (applied && stage3d) {
    stage3d.activeKey = "";
  }
  return applied;
}

function updateGlobalFeedbackMemoryBadge() {
  const badge = document.getElementById("globalFeedbackMemoryBadge");
  if (!badge) return;
  const local2dCount = getCinemaStyleMemory("anime_mappa").filter(
    (m) => m.priority || /^Hindari pola aneh/i.test(m.lesson)
  ).length;
  const local3dCount = getCinemaStyleMemory("classic_3d").filter(
    (m) => m.priority || /^Hindari pola aneh/i.test(m.lesson)
  ).length;
  const remoteList = Array.isArray(directorBrainState?.mistakes) ? directorBrainState.mistakes : [];
  const remote3dCount = remoteList.filter(isMistakeFor3D).length;
  const remote2dCount = Math.max(0, remoteList.length - remote3dCount);
  const eng3d = getSavedEngine3dUpgrades();
  const active3dTweaks =
    (eng3d.motionIntensity !== 1.0 ? 1 : 0) +
    (eng3d.cameraDynamicLevel !== 1.0 ? 1 : 0) +
    (eng3d.ambientParticles > 0.46 ? 1 : 0) +
    (eng3d.lightingPreset !== "studio" ? 1 : 0);

  const total2d = local2dCount + remote2dCount;
  const total3d = local3dCount + remote3dCount + (local3dCount + remote3dCount === 0 ? active3dTweaks : 0);
  const pbVer = directorBrainState?.playbook?.version || 1;
  badge.textContent = `🛡️ ${total2d} aturan 2D • ${total3d} upgrade 3D`;
  badge.title = `AI Brain Playbook v${pbVer} — ${total2d} aturan Anime 2D & ${total3d} upgrade Diorama 3D aktif`;
}

async function renderScenesWithAnimeMappa(singleIdx = null) {
  if (!currentScript?.scenes?.length) return false;
  const keys = getLocalKeys();
  const targetScenes =
    singleIdx !== null && currentScript.scenes[singleIdx]
      ? [currentScript.scenes[singleIdx]]
      : currentScript.scenes;

  if (renderGeminiCinemaBtn) {
    renderGeminiCinemaBtn.disabled = true;
    renderGeminiCinemaBtn.textContent =
      singleIdx !== null
        ? `⏳ Menggambar Genga 2D Scene #${singleIdx + 1}...`
        : `⚔️ Studio MAPPA 2D Director (${currentScript.scenes.length} Scene)...`;
  }

  try {
    const styleMemoryHints = getTopStyleMemoryHints(5, "anime_mappa");

    const resp = await fetch("/api/anime-render", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        topic: currentScript.topic || "",
        title: currentScript.title || "",
        scenes: targetScenes,
        geminiApiKey: keys.geminiApiKey,
        geminiModel: keys.geminiTextModel,
        sumopodApiKey: keys.sumopodApiKey,
        sumopodModel: keys.sumopodModel,
        aiProvider: keys.aiProvider,
        styleMemoryHints
      })
    });
    const data = await resp.json();
    if (!resp.ok || data.error) {
      throw new Error(data.error || "Gagal merender animasi Anime 2D Studio MAPPA.");
    }

    if (data.runId) currentScript.runId = data.runId;
    if (singleIdx !== null && data.scenes?.[0]) {
      currentScript.scenes[singleIdx].animeBlueprint = data.scenes[0];
      currentScript.scenes[singleIdx].animeRenderVersion = Date.now();
    } else if (Array.isArray(data.scenes)) {
      data.scenes.forEach((bp, idx) => {
        if (currentScript.scenes[idx]) {
          currentScript.scenes[idx].animeBlueprint = bp;
          currentScript.scenes[idx].animeRenderVersion = Date.now();
        }
      });
    }
    if (data.playbookVersion && document.getElementById("aiBrainVersionLabel")) {
      document.getElementById("aiBrainVersionLabel").textContent = `v${data.playbookVersion}`;
    }

    if (visualFoundationBox) {
      const allBps = currentScript.scenes.map((s) => s.animeBlueprint).filter(Boolean);
      const bgs = Array.from(new Set(allBps.map((s) => s.haikeiBg || "shibuya_night"))).slice(0, 4);
      const impactCount = allBps.filter((s) => s.impactBeat?.enabled).length;
      const gengaLabel =
        typeof data.customGengaCount === "number"
          ? `${data.customGengaCount}/${(data.scenes || []).length} Genga SVG Gemini`
          : `${allBps.length} Genga 2D`;
      visualFoundationBox.classList.remove("hidden");
      visualFoundationBox.innerHTML = `
        <div><strong>⚔️ Produksi Anime 2D — Studio MAPPA (${currentScript.scenes.length} Scene)</strong></div>
        <div style="font-size:0.76rem;margin-top:2px;">Haikei 2D: <code>${bgs.join(" → ")}</code> • <code>${gengaLabel}</code> • Impact Frames: <code>${impactCount} momen</code></div>
        <div style="font-size:0.75rem;margin-top:3px;">${data.directorNotes || ""}</div>
      `;
    }

    if (getSelectedRenderMode() === "anime_mappa" && animeMappaEngine) {
      const targetBps = singleIdx !== null
        ? [currentScript.scenes[singleIdx]?.animeBlueprint].filter(Boolean)
        : currentScript.scenes.map((s) => s.animeBlueprint).filter(Boolean);
      await animeMappaEngine.ensureAssetsReady(targetBps);
    }

    aiEngineBadge.textContent = `⚔️ Anime 2D MAPPA (${data.directorModel} • ${currentScript.scenes.length} Scene)`;
    sceneEnterTimestamp = performance.now();
    renderSceneList();
    updateActiveSceneUI();
    return {
      ok: true,
      directorModel: data.directorModel,
      customGengaCount: data.customGengaCount || 0,
      warning: data.warning || null
    };
  } catch (err) {
    console.warn("Anime 2D MAPPA render warning:", err);
    return { ok: false, warning: err.message, customGengaCount: 0 };
  } finally {
    syncRenderModeUI(getSelectedRenderMode());
  }
}

async function renderScenesForActiveMode(singleIdx = null) {
  const mode = getSelectedRenderMode();
  if (mode === "anime_mappa") {
    promptWorkflow.beginStage("production", "Menyutradarai & menggambar Genga 2D...");
    const res = await renderScenesWithAnimeMappa(singleIdx);
    if (res?.ok) {
      promptWorkflow.completeStage(
        "production",
        `${res.customGengaCount}/${currentScript?.scenes?.length || 1} Genga SVG • ${res.directorModel}`,
        `${res.customGengaCount} Genga`
      );
    } else {
      promptWorkflow.failStage("production", res?.warning || "Fallback 2D aktif");
    }
    return res;
  }
  return { ok: true };
}

function setGlobalFeedbackStatus(msg, variant = "ok") {
  const el = document.getElementById("globalFeedbackStatus");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden", "warn", "error");
  if (variant === "warn" || variant === "error") el.classList.add(variant);
}

async function submitGlobalVideoFeedback(rating, btnEl) {
  const noteInput = document.getElementById("globalFeedbackNoteInput");
  const tagEls = Array.from(document.querySelectorAll("#globalFeedbackTags .feedback-tag-chip.active:not(.hidden)"));
  const issueTags = tagEls.map((el) => String(el.dataset.tag || "").trim()).filter(Boolean);
  const rawNote = String(noteInput?.value || "").trim();
  const targetMode = getSelectedFeedbackTargetMode();
  const modeBadge = formatModeBadgeText(targetMode);

  if (rating === "weird" && !rawNote && !issueTags.length) {
    setGlobalFeedbackStatus(`${modeBadge} Tulis komentar aneh atau klik minimal 1 tag gejala dulu.`, "warn");
    noteInput?.focus();
    return;
  }

  const combinedText = [issueTags.length ? `[${issueTags.join(", ")}]` : "", rawNote]
    .filter(Boolean)
    .join(" ")
    .trim();

  const origLabel = btnEl ? btnEl.textContent : "";
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = rating === "weird" ? "🧬 Menyimpan..." : "⏳...";
  }

  // Always save weird-generation comment into isolated mode-specific local priority memory
  let local3dSummary = "";
  if (rating === "weird" && combinedText) {
    saveCinemaStyleLesson(`Hindari pola aneh: ${combinedText}`, 99, { priority: true, targetMode });
    if (targetMode === "classic_3d") {
      const compiled = compileLocal3DEngineUpgradePatch(combinedText);
      mergeAndApplyEngine3dUpgrades(compiled.upgrades, { persist: true });
      if (compiled.changes.length) {
        local3dSummary = compiled.changes.join(", ");
      }
    }
  }

  let previewDataUrl = "";
  try {
    if (canvas && currentScript?.scenes?.length) {
      const idx = Math.max(0, Math.min(activeSceneIndex || 0, currentScript.scenes.length - 1));
      renderCompositeFrame({
        sceneIndex: idx,
        tSec: performance.now() / 1000,
        sceneElapsedSec: 1.4,
        sceneDurationSec: sceneAudioBuffers.get(idx)?.buffer?.duration || 4.6
      });
      previewDataUrl = canvas.toDataURL("image/jpeg", 0.6);
    }
  } catch {}

  try {
    const keys = getLocalKeys();
    const scenesSummary = (currentScript?.scenes || [])
      .slice(0, 6)
      .map((s, i) => `S${i + 1}:${String(s.componentLabel || s.phase || "").slice(0, 32)}`)
      .join(" | ");
    const activeSceneObj = currentScript?.scenes?.[activeSceneIndex || 0] || null;
    const resp = await fetch("/api/director/feedback", {
      method: "POST",
      headers: buildDirectorHeaders(),
      body: JSON.stringify({
        runId: currentScript?.runId || null,
        topic: currentScript?.topic || currentScript?.title || simplePromptInput?.value?.trim() || "Video MaouEdu",
        scope: "video",
        targetMode,
        issueTags,
        sceneIndex: activeSceneIndex || 0,
        sceneType: "host",
        promptUsed: scenesSummary || `Render mode: ${targetMode}`,
        motionConfig: {
          renderMode: targetMode,
          targetMode,
          totalScenes: currentScript?.scenes?.length || 0,
          feedbackScope: "video",
          currentEngine3dUpgrades: targetMode === "classic_3d" ? getSavedEngine3dUpgrades() : undefined,
          activeStage3d: targetMode === "classic_3d" ? activeSceneObj?.visual?.stage3d || null : undefined
        },
        userRating: rating,
        userNote: rawNote,
        previewDataUrl,
        geminiApiKey: keys.geminiApiKey
      })
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.error) {
      if (rating === "weird") {
        const extra3d = local3dSummary ? ` Upgrade 3D aktif: ${local3dSummary}.` : "";
        setGlobalFeedbackStatus(
          `${modeBadge} ✅ Disimpan ke Memori Lokal (${targetMode === "classic_3d" ? "3D" : "2D"}).${extra3d} Sync server dilewati: ${data.error || `HTTP ${resp.status}`}`,
          "warn"
        );
        if (noteInput) noteInput.value = "";
        tagEls.forEach((el) => el.classList.remove("active"));
        if (directorBrainState) renderAiBrainUI(directorBrainState);
        updateGlobalFeedbackMemoryBadge();
        return;
      }
      throw new Error(data.error || `HTTP ${resp.status}`);
    }

    if (data.runId && currentScript) currentScript.runId = data.runId;
    if (rating === "weird") {
      if (noteInput) noteInput.value = "";
      tagEls.forEach((el) => el.classList.remove("active"));
    }

    let applied3dDetail = local3dSummary;
    if (targetMode === "classic_3d") {
      if (data.engine3dUpgrades) {
        const merged = mergeAndApplyEngine3dUpgrades(data.engine3dUpgrades, { persist: true });
        applied3dDetail =
          data.upgrade3dSummary ||
          `Motion ${merged.motionIntensity}x • Kamera ${merged.cameraDynamicLevel}x • Partikel ${Math.round((merged.ambientParticles || 0) * 100)}% • Cahaya ${merged.lightingPreset}`;
      }
      if (data.stage3dPatch && activeSceneObj) {
        applyStage3dPatchToScene(activeSceneObj, data.stage3dPatch);
      }
      if (currentScript?.scenes?.length) {
        renderCompositeFrame({ sceneIndex: activeSceneIndex || 0 });
      }
    }

    if (data.evolved && data.playbook) {
      await fetchDirectorBrain();
      const detailTail =
        targetMode === "classic_3d" && applied3dDetail
          ? ` Parameter 3D di-upgrade: ${applied3dDetail}`
          : " Otomatis diterapkan pada generasi berikutnya.";
      setGlobalFeedbackStatus(
        `${modeBadge} ✅ Feedback disimpan & AI Brain upgrade → Playbook v${data.playbook.version}!${detailTail}`
      );
      if (criticResultBox) {
        criticResultBox.classList.remove("hidden");
        criticResultBox.innerHTML = `<div>🧬 <strong>${modeBadge} AI Brain Self-Upgraded → Playbook v${data.playbook.version}!</strong> (${escapeHtml(data.playbook.changelog || "")})${applied3dDetail ? `<div style="margin-top:4px;color:#fde68a;">⚙️ Upgrade 3D Aktif: ${escapeHtml(applied3dDetail)}</div>` : ""}</div>`;
      }
    } else if (rating === "weird") {
      if (directorBrainState) renderAiBrainUI(directorBrainState);
      updateGlobalFeedbackMemoryBadge();
      const detailTail =
        targetMode === "classic_3d" && applied3dDetail
          ? ` Upgrade 3D aktif sekarang: ${applied3dDetail}.`
          : " Otomatis diterapkan khusus pada jalur ini di generate berikutnya.";
      setGlobalFeedbackStatus(`${modeBadge} ✅ Komen disimpan ke Memori Anti-Aneh!${detailTail}`);
    } else {
      setGlobalFeedbackStatus(`${modeBadge} 👍 Feedback positif keseluruhan video tersimpan!`);
    }
  } catch (err) {
    if (rating === "weird") {
      const extra3d = local3dSummary ? ` Upgrade 3D aktif: ${local3dSummary}.` : "";
      setGlobalFeedbackStatus(
        `${modeBadge} ✅ Disimpan ke Memori Lokal.${extra3d} Sync server gagal (${err.message}).`,
        "warn"
      );
      if (noteInput) noteInput.value = "";
      tagEls.forEach((el) => el.classList.remove("active"));
      if (directorBrainState) renderAiBrainUI(directorBrainState);
      updateGlobalFeedbackMemoryBadge();
    } else {
      setGlobalFeedbackStatus(`${modeBadge} ⚠️ Gagal mengirim feedback: ${err.message}`, "error");
    }
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = origLabel || (rating === "weird" ? "👎 Aneh" : "👍 Bagus");
    }
  }
}

async function regenerateSingleSceneClient(targetIdx = activeSceneIndex, defects = [], reason = "Regenerasi bedah 1 scene") {
  if (!currentScript?.scenes?.[targetIdx]) {
    return { ok: false, error: "Scene tidak ditemukan" };
  }
  const activeMode = getSelectedRenderMode();
  const keys = getLocalKeys();
  try {
    const resp = await fetch("/api/regenerate-scene", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scriptObj: currentScript,
        sceneIndex: targetIdx,
        defects,
        reason,
        renderMode: activeMode,
        geminiApiKey: keys.geminiApiKey,
        sumopodApiKey: keys.sumopodApiKey
      })
    });
    const resData = await resp.json();
    if (!resp.ok || !resData.ok || !resData.scene) {
      throw new Error(resData.error || "Gagal meregenerasi scene tunggal.");
    }

    // Surgical update: ONLY replace scenes[targetIdx], preserving all other scenes & audio buffers!
    const prevAnimeBp = currentScript.scenes[targetIdx]?.animeBlueprint || null;
    currentScript.scenes[targetIdx] = {
      ...resData.scene,
      animeBlueprint: prevAnimeBp
    };
    // Mirror the server's re-linked continuity on the immediate next scene only
    const nextLink = resData.scene.animationPlan?.motionInstructions;
    const nextSc = currentScript.scenes[targetIdx + 1];
    if (nextSc?.animationPlan?.motionInstructions && nextLink) {
      nextSc.animationPlan.motionInstructions.continuityFromPrev = {
        prevActivity: nextLink.activity,
        prevEndOffset: nextLink.locomotion?.endOffset || null,
        blendInSec: 0.35
      };
    }
    sceneAudioBuffers.delete(targetIdx);

    if (activeMode === "anime_mappa") {
      await renderScenesWithAnimeMappa(targetIdx);
    } else if (stage3d) {
      stage3d.activeKey = "";
    }

    activeSceneIndex = targetIdx;
    sceneEnterTimestamp = performance.now();
    renderSceneList();
    updateActiveSceneUI();
    return { ok: true, regeneratedScene: currentScript.scenes[targetIdx], aiAssisted: resData.aiAssisted };
  } catch (err) {
    console.warn("Single-scene regeneration error:", err);
    return { ok: false, error: err.message };
  }
}

async function runGeminiVisualCritic(targetIdx = activeSceneIndex) {
  if (!currentScript?.scenes?.[targetIdx]) {
    alert("Buat video terlebih dahulu agar Gemini Vision bisa melihat dan mengevaluasi frame-nya.");
    return { error: "Belum ada scene" };
  }
  let scene = currentScript.scenes[targetIdx];
  const activeMode = getSelectedRenderMode();
  if (activeMode === "anime_mappa" && !scene.animeBlueprint) {
    await renderScenesWithAnimeMappa(targetIdx);
    scene = currentScript.scenes[targetIdx];
  }
  if (activeMode === "anime_mappa" && animeMappaEngine && scene.animeBlueprint) {
    await animeMappaEngine.ensureAssetsReady([scene.animeBlueprint]);
  }
  activeSceneIndex = targetIdx;
  updateActiveSceneUI();

  if (criticRefineBtn) {
    criticRefineBtn.disabled = true;
    criticRefineBtn.textContent = `👁️ Gemini Vision Menilai Scene #${targetIdx + 1}...`;
  }
  if (criticResultBox) {
    criticResultBox.classList.remove("hidden");
    criticResultBox.innerHTML = `<div>👁️ Mengirim tangkapan layar multi-frame Scene #${targetIdx + 1} (${activeMode === "anime_mappa" ? "Anime 2D MAPPA" : "3D Klasik"}) ke <strong>Auto Vision QC (9 Pilar)</strong>...</div>`;
  }

  try {
    const keys = getLocalKeys();
    let retryCount = 0;
    let data = null;
    let usedFallbackRoute = false;

    while (retryCount <= 2) {
      if (retryCount > 0 && criticResultBox) {
        criticResultBox.innerHTML = `<div>🛠️ <strong>Auto-Heal Retry ${retryCount}/2</strong> Scene #${targetIdx + 1}: menerapkan perbaikan bedah khusus scene ini (tanpa mengulang seluruh video)...</div>`;
      }

      const sceneDur = sceneAudioBuffers.get(targetIdx)?.buffer?.duration || scene?.animationPlan?.durationSec || 4.6;
      const nowSec = performance.now() / 1000;

      // Multi-frame temporal sampling: Start (0.25s), Mid (1.4s), End (80% duration)
      renderCompositeFrame({
        sceneIndex: targetIdx,
        tSec: nowSec,
        sceneElapsedSec: 0.25,
        sceneDurationSec: sceneDur,
        deterministicPhrase: true
      });
      const frameStartDataUrl = canvas.toDataURL("image/jpeg", 0.72);

      renderCompositeFrame({
        sceneIndex: targetIdx,
        tSec: nowSec + 1.15,
        sceneElapsedSec: Math.min(sceneDur * 0.45, 1.4),
        sceneDurationSec: sceneDur,
        deterministicPhrase: true
      });
      const frameDataUrl = canvas.toDataURL("image/jpeg", 0.78);
      const motionTelemetry =
        activeMode === "anime_mappa"
          ? animeMappaEngine?.last2DTelemetry || null
          : stage3d?.lastFrameTelemetry || null;

      renderCompositeFrame({
        sceneIndex: targetIdx,
        tSec: nowSec + sceneDur * 0.8,
        sceneElapsedSec: Math.max(1.8, sceneDur * 0.8),
        sceneDurationSec: sceneDur,
        deterministicPhrase: true
      });
      const frameEndDataUrl = canvas.toDataURL("image/jpeg", 0.72);

      const targetBlueprint = activeMode === "anime_mappa" ? scene.animeBlueprint : null;

      let resp = await fetch("/api/director/critic", {
        method: "POST",
        headers: buildDirectorHeaders(),
        body: JSON.stringify({
          frameDataUrl,
          frameStartDataUrl,
          frameEndDataUrl,
          motionTelemetry,
          blueprint: targetBlueprint,
          targetMode: activeMode,
          scene,
          topic: currentScript.topic || currentScript.title || "",
          runId: currentScript.runId || null,
          sceneIndex: targetIdx,
          retryCount,
          geminiApiKey: keys.geminiApiKey
        })
      });

      if (resp.status === 401 || resp.status === 403) {
        // Fallback smoothly to stateless local Vision Critic if Access PIN is not yet set in browser
        usedFallbackRoute = true;
        resp = await fetch("/api/video-critic", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            frameDataUrl,
            frameStartDataUrl,
            frameEndDataUrl,
            motionTelemetry,
            sceneIndex: targetIdx,
            blueprint: targetBlueprint,
            scene,
            topic: currentScript.topic || currentScript.title || "",
            geminiApiKey: keys.geminiApiKey,
            geminiModel: keys.geminiTextModel,
            sumopodApiKey: keys.sumopodApiKey,
            sumopodModel: keys.sumopodModel,
            aiProvider: keys.aiProvider
          })
        });
      }

      data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data.error || "Gagal mengevaluasi frame.");

      if (data.runId) currentScript.runId = data.runId;
      if (data.refinedBlueprint && activeMode === "anime_mappa") {
        currentScript.scenes[targetIdx].animeBlueprint = data.refinedBlueprint;
        currentScript.scenes[targetIdx].animeRenderVersion = Date.now();
        scene = currentScript.scenes[targetIdx];
        if (animeMappaEngine) await animeMappaEngine.ensureAssetsReady([scene.animeBlueprint]);
      }
      if (activeMode === "classic_3d") {
        if (data.engine3dUpgrades) {
          mergeAndApplyEngine3dUpgrades(data.engine3dUpgrades, { persist: true });
        }
        if (data.stage3dPatch) {
          applyStage3dPatchToScene(currentScript.scenes[targetIdx], data.stage3dPatch);
          scene = currentScript.scenes[targetIdx];
        }
      }

      if ((data.needsRetry || data.regenerateSceneOnly) && retryCount < 2 && !usedFallbackRoute) {
        if (retryCount === 1 && Array.isArray(data.defects) && data.defects.length > 0) {
          await regenerateSingleSceneClient(targetIdx, data.defects, data.critique || "Auto-Heal Vision QC");
          scene = currentScript.scenes[targetIdx];
        }
        retryCount++;
        continue;
      }
      break;
    }

    if (data.overallScore || data.overallScore10) {
      currentScript.scenes[targetIdx].criticScore = data.overallScore || Math.round((data.overallScore10 || 8) * 10);
      currentScript.scenes[targetIdx].criticScore10 = data.overallScore10 ?? Number(((data.overallScore || 80) / 10).toFixed(1));
      currentScript.scenes[targetIdx].criticPass = data.pass !== false;
      currentScript.scenes[targetIdx].criticDefects = Array.isArray(data.defects) ? data.defects : [];
      currentScript.scenes[targetIdx].criticRetries = retryCount;
      currentScript.scenes[targetIdx].productionQc9 = data.productionQc9 || null;
    }
    if (data.styleLesson) {
      saveCinemaStyleLesson(data.styleLesson, data.overallScore, { targetMode: activeMode });
    }
    if (data.evolvedPlaybook) {
      fetchDirectorBrain();
    }

    const memCount = getCinemaStyleMemory(activeMode).length;
    if (criticResultBox) {
      const qc9 = data.productionQc9 || null;
      const s10 = data.scores10 || null;
      const cr = data.criteria || null;
      const bd = data.breakdown || {};
      const passBadge = data.pass === false ? "⚠️ PERLU POLES" : "✅ PASS";
      const metricsHtml = s10
        ? `Anatomi <strong>${s10.anatomy_coherence}/10</strong> • Karakter <strong>${s10.character_consistency}/10</strong> • Gaya 2D <strong>${s10.anime_style_fidelity}/10</strong> • Layout <strong>${s10.layout_safety}/10</strong>`
        : cr
          ? `Cel 2D <strong>${cr.celAuthenticity}</strong> • Key/Light <strong>${cr.chromaLightIntegration}</strong> • Readability <strong>${cr.satsueiReadability}</strong> • Balance <strong>${cr.compositionBalance}</strong>`
          : `Framing ${bd.framing || "-"} • Lighting ${bd.lighting || "-"} • Depth ${bd.depthAndBokeh || "-"} • Vibe ${bd.cinematicVibe || "-"}`;
      const qc9Html = qc9
        ? `<div style="font-size:0.70rem;color:#93c5fd;margin-top:3px;">9-Pilar QC: Konsistensi <strong>${qc9.character_consistency}</strong> • Gerak <strong>${qc9.motion_smoothness}</strong> • Anatomi <strong>${qc9.anatomical_accuracy}</strong> • Fisik/Objek <strong>${qc9.object_interaction}</strong> • Temporal <strong>${qc9.frame_to_frame_consistency}</strong> • Kamera <strong>${qc9.camera_stability}</strong></div>`
        : "";
      const issuesHtml =
        Array.isArray(data.issues) && data.issues.length
          ? `<div style="margin-top:3px;font-size:0.72rem;color:#fca5a5;">Isu: ${data.issues.map((x) => escapeHtml(x)).join(" • ")}</div>`
          : "";
      const adj = data.shader_adjustments || null;
      const adjSummary = adj
        ? `Bloom ${adj.bloom_intensity ?? "-"} • LightWrap ${adj.light_wrap_strength ?? "-"} • Crush ${adj.shadow_crush ?? "-"} • Ambient ${adj.ambient_harmonization ?? "-"}`
        : "Patch otomatis diterapkan";
      const pinHint = usedFallbackRoute
        ? `<div style="margin-top:3px;font-size:0.71rem;color:#fde68a;">🔒 Isi App Access PIN di 🧠 AI Brain agar hasil QC &amp; auto-learn tersimpan ke Supabase.</div>`
        : "";
      const retryBadge = retryCount > 0 ? ` • 🛠️ Auto-Heal ${retryCount}/2` : "";
      const scoreTitle = data.overallScore10 !== undefined
        ? `${data.overallScore10}/10 (${data.overallScore}/100)`
        : `${data.overallScore}/100`;
      const regenOnlyBtnHtml = `<div style="margin-top:5px;"><button type="button" class="btn btn-secondary btn-sm" id="criticRegenSingleSceneBtn" data-idx="${targetIdx}">🔄 Regenerasi Scene #${targetIdx + 1} Saja (Tanpa Ulang Seluruh Video)</button></div>`;

      criticResultBox.classList.remove("hidden");
      criticResultBox.innerHTML = `
        <div><strong>👁️ Director QC Gate (${escapeHtml(data.visionModel)}): ${scoreTitle} • ${passBadge}${retryBadge}</strong></div>
        <div style="font-size:0.72rem;opacity:0.92;margin-top:2px;">${metricsHtml}</div>
        ${qc9Html}
        <div style="margin-top:4px;">${escapeHtml(data.critique)}</div>
        ${issuesHtml}
        <div style="margin-top:4px;color:#fde68a;font-size:0.74rem;">✅ ${adjSummary} • Memori: <strong>${memCount}</strong></div>
        ${regenOnlyBtnHtml}
        ${pinHint}
      `;
      const regenSingleBtn = document.getElementById("criticRegenSingleSceneBtn");
      if (regenSingleBtn) {
        regenSingleBtn.addEventListener("click", async () => {
          regenSingleBtn.disabled = true;
          regenSingleBtn.textContent = `⏳ Meregenerasi Scene #${targetIdx + 1}...`;
          const r = await regenerateSingleSceneClient(targetIdx, data.defects || data.issues || [], data.critique || "Manual QC Regen");
          regenSingleBtn.disabled = false;
          regenSingleBtn.textContent = r.ok
            ? `✅ Scene #${targetIdx + 1} Diregenerasi!`
            : `⚠️ Gagal Regen Scene #${targetIdx + 1}`;
        });
      }
    }
    sceneEnterTimestamp = performance.now();
    renderSceneList();
    updateActiveSceneUI();
    if (!promptWorkflow.isRunning) {
      promptWorkflow.completeStage(
        "vision_qc",
        `Skor ${data.overallScore}/100 (${data.visionModel}) • Satsuei dipoles`,
        `⭐ ${data.overallScore}`
      );
    }
    return data;
  } catch (err) {
    if (criticResultBox) {
      criticResultBox.classList.remove("hidden");
      criticResultBox.innerHTML = `<div>⚠️ Gemini Vision QC gagal: ${err.message}</div>`;
    }
    if (!promptWorkflow.isRunning) {
      promptWorkflow.failStage("vision_qc", err.message);
    }
    return { error: err.message };
  } finally {
    if (criticRefineBtn) {
      criticRefineBtn.disabled = false;
      criticRefineBtn.textContent = "👁️ Evaluasi & Upgrade Visual (Gemini Vision)";
    }
  }
}

async function runVeoHeroShot(targetIdx) {
  const scene = currentScript?.scenes?.[targetIdx];
  if (!scene?.animeBlueprint) return;
  if (!serverConfig.enableVeoHeroShots) {
    alert("Veo Hero-Shot Mode sedang nonaktif (ENABLE_VEO_HERO_SHOTS=false).");
    return;
  }
  if (!scene.animeBlueprint.is_hero_shot) {
    alert("Cost-Control Guard: Hanya scene berstatus Hero Shot (Hook / Climax) yang dapat dianimasikan via Veo.");
    return;
  }

  activeSceneIndex = targetIdx;
  updateActiveSceneUI();
  if (animeMappaEngine) {
    await animeMappaEngine.ensureAssetsReady([scene.animeBlueprint]);
  }
  // Render pure clean Satsuei keyframe (without subtitles/header) for Veo Image-to-Video!
  const veoPresenterState = presenterController.resolveForScene(scene, {
    sceneIndex: targetIdx,
    renderMode: "anime_mappa",
    legacyToggleChecked: Boolean(toggleMcOverlay?.checked)
  });
  animeMappaEngine.renderFrame(
    scene.animeBlueprint,
    `veo_seed_${targetIdx}_${Date.now()}`,
    1.2,
    1.2,
    4.6,
    0.2,
    { showCharacter: veoPresenterState.visible, scene, presenterState: veoPresenterState }
  );
  const keyframeDataUrl = animeMappaEngine.captureSnapshotDataUrl(0.9);
  if (!keyframeDataUrl) {
    alert("Gagal mengambil keyframe 2D untuk Veo Hero-Shot.");
    return;
  }

  const keys = getLocalKeys();
  const startResp = await fetch("/api/veo-hero", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "start",
      keyframeDataUrl,
      scene,
      blueprint: scene.animeBlueprint,
      topic: currentScript.topic || currentScript.title || "",
      geminiApiKey: keys.geminiApiKey
    })
  });
  const startData = await startResp.json();
  if (!startData.ok || !startData.operationName) {
    alert("Veo Hero-Shot gagal dimulai: " + (startData.error || "Unknown error"));
    return;
  }

  // Poll up to ~120s without hitting Vercel 60s single-request limit
  for (let attempt = 0; attempt < 24; attempt++) {
    await new Promise((r) => setTimeout(r, 5000));
    const pollResp = await fetch("/api/veo-hero", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "poll",
        operationName: startData.operationName,
        geminiApiKey: keys.geminiApiKey
      })
    });
    const pollData = await pollResp.json();
    if (!pollData.ok) {
      alert("Veo Hero-Shot gagal: " + (pollData.error || "Polling error"));
      return;
    }
    if (pollData.done && pollData.videoDataUrl) {
      const videoEl = await loadVideoElement(pollData.videoDataUrl);
      sceneVideoClips.set(targetIdx, {
        videoEl,
        url: pollData.videoDataUrl,
        isVeoHero: true,
        status: "succeed",
        message: "✅ Veo Hero-Shot (2D Satsuei)"
      });
      renderSceneList();
      updateActiveSceneUI();
      return;
    }
  }
  alert("Veo Hero-Shot masih memproses di server Google; coba lagi beberapa saat.");
}

async function runComfyLoraClipForScene(targetIdx, { silent = false } = {}) {
  const scene = currentScript?.scenes?.[targetIdx];
  if (!scene) return { ok: false, error: "Scene tidak ditemukan" };

  const keys = getLocalKeys();
  const comfyUrl = keys.comfyUrl || gpuWorkerState?.worker?.tunnelUrl || "";
  const startResp = await fetch("/api/comfy-lora", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "start",
      comfyUrl,
      scene,
      topic: currentScript.topic || currentScript.title || "",
      checkpointName: keys.comfyCheckpoint,
      loraName: keys.comfyLora,
      loraStrength: keys.comfyLoraStrength,
      motionLoraName: keys.comfyMotionLora,
      useCharacterLock: keys.comfyCharLock,
      styleMemoryHints: getTopStyleMemoryHints(4, "anime_mappa")
    })
  });
  const startData = await startResp.json();
  if (!startData.ok || !startData.promptId) {
    if (startData.worker) renderGpuWorkerHud({ ...gpuWorkerState, online: !startData.offline, worker: startData.worker });
    if (!silent) {
      alert("Anime LoRA GPU gagal dimulai: " + (startData.error || "Server GPU Offline"));
    }
    return { ok: false, error: startData.error || "Gagal memulai ComfyUI" };
  }

  for (let attempt = 0; attempt < 60; attempt++) {
    await new Promise((r) => setTimeout(r, 2500));
    const pollResp = await fetch("/api/comfy-lora", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "poll",
        promptId: startData.promptId,
        comfyUrl
      })
    });
    const pollData = await pollResp.json();
    if (!pollData.ok) {
      if (!silent) alert("Anime LoRA GPU gagal: " + (pollData.error || "Polling error"));
      return { ok: false, error: pollData.error };
    }
    const srcUrl = pollData.videoDataUrl || pollData.videoUrl;
    if (pollData.done && srcUrl) {
      const videoEl = await loadVideoElement(srcUrl);
      sceneVideoClips.set(targetIdx, {
        videoEl,
        url: srcUrl,
        isComfyLora: true,
        status: "succeed",
        message: `🔥 Anime LoRA (${startData.meta?.lora || "AnimateDiff"})`
      });
      if (pollData.worker) {
        gpuWorkerState = { ...gpuWorkerState, online: true, worker: pollData.worker };
        renderGpuWorkerHud(gpuWorkerState);
      }
      renderSceneList();
      updateActiveSceneUI();
      return { ok: true, meta: startData.meta };
    }
  }

  if (!silent) alert("Render Anime LoRA GPU masih berjalan di Kaggle/Colab; coba sebentar lagi.");
  return { ok: false, error: "ComfyUI render timeout" };
}

async function runComfyLoraBatchForWorkflow() {
  if (!currentScript?.scenes?.length) return;
  const st = await refreshGpuWorkerStatus({ quick: false });
  if (!st?.online) return;

  const scope = document.getElementById("comfyLoraScopeSelect")?.value || "hook_climax";
  const indices = currentScript.scenes
    .map((sc, idx) => ({ sc, idx }))
    .filter(({ sc, idx }) => {
      if (scope === "all") return true;
      return idx === 0 || sc.phase === "TAPI" || sc.phase === "CLIMAX";
    })
    .map((x) => x.idx);

  for (let k = 0; k < indices.length; k++) {
    const idx = indices[k];
    if (autoBuildVideoBtn) {
      autoBuildVideoBtn.textContent = `🔥 4/7 Anime LoRA Scene #${idx + 1} (${k + 1}/${indices.length})...`;
    }
    const r = await runComfyLoraClipForScene(idx, { silent: true });
    if (!r.ok) break;
  }
}

function renderResearchBox(research) {
  if (!research || (!research.summaryFacts?.length && !research.sources?.length)) {
    researchResultsBox.innerHTML = `
      <div>🔍 Topik langsung diubah jadi langkah praktek nyata (pola Praktek Awal → TAPI → JADI → SELAMAT!).</div>
    `;
    return;
  }

  const factsHtml = (research.summaryFacts || [])
    .slice(0, 3)
    .map((f) => `<div>• ${f.slice(0, 175)}${f.length > 175 ? "..." : ""}</div>`)
    .join("");

  const linksHtml = (research.sources || [])
    .slice(0, 3)
    .map(
      (s) =>
        `<a class="research-source-link" href="${s.url}" target="_blank" rel="noreferrer">📄 ${s.title}</a>`
    )
    .join(" • ");

  researchResultsBox.innerHTML = `
    <div><strong>Kata Kunci Riset:</strong> <code>${research.searchedQuery}</code></div>
    ${factsHtml}
    ${linksHtml ? `<div style="margin-top:4px;"><strong>Sumber:</strong> ${linksHtml}</div>` : ""}
  `;
}

function showTikTokAnalysis(meta) {
  tiktokAnalysisBox.classList.remove("hidden");
  const views = meta.stats?.views ? Number(meta.stats.views).toLocaleString("id-ID") : "-";
  const likes = meta.stats?.likes ? Number(meta.stats.likes).toLocaleString("id-ID") : "-";
  tiktokAnalysisBox.innerHTML = `
    <div><strong>✅ Referensi:</strong> "${meta.title}" oleh <strong>@${meta.author?.uniqueId || "kreator"}</strong></div>
    <div>📊 <strong>${views}</strong> views • ❤️ <strong>${likes}</strong> likes</div>
  `;
}

// Render Storyboard Scene Cards
function renderSceneList() {
  sceneListContainer.innerHTML = "";
  if (!currentScript?.scenes) return;

  currentScript.scenes.forEach((scene, index) => {
    const card = document.createElement("div");
    card.className = `scene-card ${index === activeSceneIndex ? "active" : ""}`;
    const hasAudio = sceneAudioBuffers.has(index);
    const clipInfo = sceneVideoClips.get(index);
    const qcScore = scene.criticScore ? ` • ⭐${scene.criticScore}` : "";
    const abp = scene.animeBlueprint;
    const animBadge = abp
      ? `⚔️ Anime 2D (${abp.haikeiBg || "shibuya_night"}${abp.is_hero_shot ? " • ⭐Hero" : ""}${abp.impactBeat?.enabled ? " • ⚡Impact" : ""}${qcScore})`
      : scene.visual?.stage3d?.objects?.length
        ? `🧱 3D Klasik (${scene.visual.stage3d.objects.length} objek)`
        : scene.visual?.heroObject
          ? `🧱 3D @untabiru5`
          : "";
    const clipBadge = clipInfo?.videoEl
      ? clipInfo.isComfyLora
        ? "🔥 Anime LoRA (GPU)"
        : clipInfo.isVeoHero
          ? "🎞️ Veo Hero-Shot (Satsuei)"
          : "🎥 Klip MP4 Siap"
      : animBadge;
    const loraBtnHtml = `<button class="btn btn-secondary btn-sm comfy-lora-scene-btn" data-idx="${index}" title="Render animasi anime nyata (AnimateDiff-Lightning + LoRA) via Server GPU Kaggle/Colab">🔥 LoRA</button>`;
    const veoBtnHtml =
      serverConfig.enableVeoHeroShots && abp?.is_hero_shot
        ? `<button class="btn btn-secondary btn-sm veo-hero-scene-btn" data-idx="${index}" title="Animasikan keyframe Hero Shot ini via Google Veo (cost-controlled)">🎞️ Veo</button>`
        : "";

    card.innerHTML = `
      <div class="scene-card-top">
        <span class="scene-num">SCENE #${index + 1} ${clipBadge ? `<span style="color:#6ee7b7;margin-left:6px;font-weight:700;">${clipBadge}</span>` : ""}</span>
        <span class="phase-badge phase-${scene.phase}">${scene.phase}</span>
      </div>
      <div class="scene-controls-row">
        <select class="pose-select" data-idx="${index}">
          <option value="default" ${scene.mcPose === "default" ? "selected" : ""}>MC: Default Smirk</option>
          <option value="sarcastic" ${scene.mcPose === "sarcastic" ? "selected" : ""}>MC: Sarkas (TAPI...)</option>
          <option value="explaining" ${scene.mcPose === "explaining" ? "selected" : ""}>MC: Menjelaskan (JADI...)</option>
          <option value="eureka" ${scene.mcPose === "eureka" ? "selected" : ""}>MC: Bos Besar (SELAMAT!)</option>
        </select>
        <input
          type="text"
          class="scene-label-input"
          data-idx="${index}"
          value="${scene.componentLabel || ""}"
          placeholder="Label Komponen..."
        />
      </div>
      <textarea class="scene-narration-input" rows="3" data-idx="${index}">${scene.narration}</textarea>
      <div class="scene-card-footer">
        <span class="audio-status ${hasAudio ? "ready" : ""}" id="audioStatus_${index}">
          ${hasAudio ? "✅ Suara Siap" : "⚪ Belum direkam"}
        </span>
        <div style="display:flex;gap:5px;flex-wrap:wrap;">
          <button class="btn btn-secondary btn-sm regen-single-scene-btn" data-idx="${index}" title="Regenerasi naskah & rencana gerak HANYA scene ini tanpa mengulang scene lain">🔄 Regen</button>
          <button class="btn btn-secondary btn-sm rerender-cinema-btn" data-idx="${index}" title="Gambar ulang ilustrasi & animasi Anime 2D MAPPA untuk scene ini">⚔️ Anime 2D</button>
          <button class="btn btn-secondary btn-sm critic-scene-btn" data-idx="${index}" title="Evaluasi & upgrade visual scene ini via Gemini Vision">👁️ QC</button>
          ${loraBtnHtml}
          ${veoBtnHtml}
          <label class="btn btn-secondary btn-sm" style="cursor:pointer;" title="Upload klip MP4 sendiri">
            📁 MP4
            <input type="file" accept="video/mp4,video/webm" class="upload-scene-mp4 hidden" data-idx="${index}" />
          </label>
          <button class="btn btn-secondary btn-sm play-single-btn" data-idx="${index}">🔊 Tes</button>
        </div>
      </div>
    `;

    card.addEventListener("click", (e) => {
      if (["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(e.target.tagName)) return;
      activeSceneIndex = index;
      activePhraseIndex = 0;
      updateActiveSceneUI();
    });

    sceneListContainer.appendChild(card);
  });

  document.querySelectorAll(".pose-select").forEach((sel) => {
    sel.addEventListener("change", (e) => {
      const idx = Number(e.target.dataset.idx);
      const val = e.target.value;
      currentScript.scenes[idx].mcPose = val;
      const exprMap = { default: "smirk", sarcastic: "smirk", explaining: "explaining", eureka: "eureka" };
      presenterController.updateScenePresenter(currentScript.scenes[idx], { expression: exprMap[val] || "explaining" });
      activeSceneIndex = idx;
      updateActiveSceneUI();
    });
  });

  presenterUI?.syncActiveScene();
  timelineEditor?.refresh();

  document.querySelectorAll(".scene-label-input").forEach((inp) => {
    inp.addEventListener("input", (e) => {
      const idx = Number(e.target.dataset.idx);
      currentScript.scenes[idx].componentLabel = e.target.value;
    });
  });

  document.querySelectorAll(".scene-narration-input").forEach((ta) => {
    ta.addEventListener("input", (e) => {
      const idx = Number(e.target.dataset.idx);
      const val = e.target.value;
      currentScript.scenes[idx].narration = val;
      currentScript.scenes[idx].plainNarration = val.replace(/\[([^\]]+)\]/g, "$1");
      currentScript.scenes[idx].subtitlePhrases = parseSubtitlePhrasesClient(val);
      sceneAudioBuffers.delete(idx);
      const st = document.getElementById(`audioStatus_${idx}`);
      if (st) {
        st.textContent = "⚪ Teks berubah (klik Tes Scene)";
        st.classList.remove("ready");
      }
    });
  });

  document.querySelectorAll(".regen-single-scene-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.idx);
      btn.disabled = true;
      btn.textContent = "⏳ Regen...";
      try {
        await regenerateSingleSceneClient(idx, [], "Regenerasi manual per-scene");
      } finally {
        btn.disabled = false;
        btn.textContent = "🔄 Regen";
      }
    });
  });

  document.querySelectorAll(".rerender-cinema-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.idx);
      activeSceneIndex = idx;
      if (getSelectedRenderMode() !== "anime_mappa") {
        syncRenderModeUI("anime_mappa");
      }
      updateActiveSceneUI();
      btn.disabled = true;
      btn.textContent = "⏳...";
      await renderScenesWithAnimeMappa(idx);
    });
  });

  document.querySelectorAll(".critic-scene-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.idx);
      btn.disabled = true;
      btn.textContent = "⏳...";
      await runGeminiVisualCritic(idx);
    });
  });

  document.querySelectorAll(".comfy-lora-scene-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.idx);
      btn.disabled = true;
      btn.textContent = "⏳ LoRA...";
      try {
        await runComfyLoraClipForScene(idx, { silent: false });
      } finally {
        btn.disabled = false;
        btn.textContent = "🔥 LoRA";
      }
    });
  });

  document.querySelectorAll(".veo-hero-scene-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.idx);
      btn.disabled = true;
      btn.textContent = "⏳ Veo...";
      try {
        await runVeoHeroShot(idx);
      } finally {
        btn.disabled = false;
        btn.textContent = "🎞️ Veo";
      }
    });
  });

  document.querySelectorAll(".play-single-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.idx);
      await playSingleScene(idx);
    });
  });

  document.querySelectorAll(".upload-scene-mp4").forEach((inp) => {
    inp.addEventListener("change", async (e) => {
      const idx = Number(e.target.dataset.idx);
      const file = e.target.files?.[0];
      if (!file) return;
      const blobUrl = URL.createObjectURL(file);
      const videoEl = await loadVideoElement(blobUrl);
      sceneVideoClips.set(idx, {
        videoEl,
        url: blobUrl,
        status: "succeed",
        message: `✅ Klip MP4 Lokal: ${file.name}`
      });
      activeSceneIndex = idx;
      renderSceneList();
      updateActiveSceneUI();
    });
  });
}

// ============================================================================
// LOCAL MP4 CLIP HELPER
// ============================================================================
function loadVideoElement(srcUrl) {
  return new Promise((resolve, reject) => {
    const vid = document.createElement("video");
    vid.crossOrigin = "anonymous";
    vid.muted = true;
    vid.loop = true;
    vid.playsInline = true;
    vid.src = srcUrl;
    vid.onloadeddata = () => {
      vid.play().catch(() => { });
      resolve(vid);
    };
    vid.onerror = () => reject(new Error("Gagal memuat file video MP4."));
    vid.load();
  });
}

function drawCoverVideo(ctx, videoEl, x, y, w, h) {
  const vw = videoEl.videoWidth || w;
  const vh = videoEl.videoHeight || h;
  const scale = Math.max(w / vw, h / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  ctx.drawImage(videoEl, dx, dy, dw, dh);
}

function updateActiveSceneUI() {
  if (!currentScript?.scenes?.length) return;
  const sc = currentScript.scenes[activeSceneIndex];
  const pState = presenterController.resolveForScene(sc, {
    sceneIndex: activeSceneIndex,
    renderMode: getSelectedRenderMode(),
    legacyToggleChecked: Boolean(toggleMcOverlay?.checked)
  });
  sceneCounterDisplay.textContent = `Scene ${activeSceneIndex + 1} / ${currentScript.scenes.length} • ${sc.phase}`;
  activePoseBadge.textContent = pState.visible
    ? `Maou: ${pState.expression.toUpperCase()} (${pState.placement})`
    : "Maou: TANPA PRESENTER";

  document.querySelectorAll(".scene-card").forEach((el, idx) => {
    el.classList.toggle("active", idx === activeSceneIndex);
  });
  presenterUI?.syncActiveScene();
  timelineEditor?.refresh();
}

let activeElevenlabsVoiceId = "";
let lockedVideoVoiceSession = {
  provider: "",
  geminiModel: "",
  elevenlabsVoiceId: ""
};
const pendingAudioPromises = new Map();

function resetVideoVoiceSession() {
  activeElevenlabsVoiceId = "";
  lockedVideoVoiceSession = {
    provider: "",
    geminiModel: "",
    elevenlabsVoiceId: ""
  };
}

function getAudioEntryVoiceSignature(entry) {
  if (!entry || !entry.provider) return "";
  if (entry.provider === "gemini_free") return `gemini_free::${entry.model || ""}`;
  if (entry.provider === "elevenlabs") return `elevenlabs::${entry.voiceId || ""}`;
  return `${entry.provider}::${entry.model || ""}`;
}

function getLockedVideoVoiceSignature() {
  const p = lockedVideoVoiceSession.provider;
  if (!p) return "";
  if (p === "gemini_free") return `gemini_free::${lockedVideoVoiceSession.geminiModel || ""}`;
  if (p === "elevenlabs") return `elevenlabs::${lockedVideoVoiceSession.elevenlabsVoiceId || activeElevenlabsVoiceId || ""}`;
  if (p === "piper_neural") return "piper_neural::id_ID-news_tts-medium";
  if (p === "azure_neural") return "azure_neural::id-ID-ArdiNeural";
  if (p === "gtts_baritone") return "gtts_baritone::translate_tts+client_wsola_dsp";
  return `${p}::`;
}

function applyVideoVoiceLockFromEntry(entry) {
  if (!entry?.provider) return;
  const keys = getLocalKeys();
  // STRICT GUARD: Never silently lock a full video to robotic gtts_baritone unless user explicitly selected offline/emergency mode!
  if (entry.provider === "gtts_baritone" && !keys.allowOfflineGtts) {
    return;
  }
  lockedVideoVoiceSession.provider = entry.provider;
  if (entry.provider === "gemini_free") {
    lockedVideoVoiceSession.geminiModel = entry.model || lockedVideoVoiceSession.geminiModel || "";
  } else if (entry.provider === "elevenlabs") {
    lockedVideoVoiceSession.elevenlabsVoiceId = entry.voiceId || activeElevenlabsVoiceId || "";
    if (entry.voiceId) activeElevenlabsVoiceId = entry.voiceId;
  } else {
    lockedVideoVoiceSession.geminiModel = "";
  }
}

async function ensureSceneAudio(index, { forceRefresh = false } = {}) {
  if (forceRefresh) {
    sceneAudioBuffers.delete(index);
  } else if (sceneAudioBuffers.has(index)) {
    const existing = sceneAudioBuffers.get(index);
    const lockedSig = getLockedVideoVoiceSignature();
    if (!lockedSig || getAudioEntryVoiceSignature(existing) === lockedSig) {
      return existing;
    }
    sceneAudioBuffers.delete(index);
  }
  const scene = currentScript?.scenes?.[index];
  if (!scene) return null;
  const keys = getLocalKeys();
  const effectiveProvider =
    (lockedVideoVoiceSession.provider === "gtts_baritone" && !keys.allowOfflineGtts
      ? ""
      : lockedVideoVoiceSession.provider) || keys.voiceProvider;
  const effectiveGeminiModel =
    lockedVideoVoiceSession.geminiModel ||
    (keys.geminiTtsModel && keys.geminiTtsModel !== "auto" ? keys.geminiTtsModel : "");
  const effectiveElVoice =
    lockedVideoVoiceSession.elevenlabsVoiceId || activeElevenlabsVoiceId || keys.elevenlabsVoiceId;
  const dedupeKey = `${index}::${scene.narration}::${effectiveProvider}::${keys.voicePreset}::${effectiveGeminiModel || "auto"}::${effectiveElVoice}::${keys.allowOfflineGtts ? "gtts_on" : "gtts_off"}`;
  const clientCacheKey = `${scene.narration}::${effectiveProvider}::${keys.voicePreset}::${effectiveGeminiModel || "auto"}::${effectiveElVoice}::${scene.phase || "JADI"}::${keys.allowOfflineGtts ? "gtts_on" : "gtts_off"}`;

  if (!forceRefresh && clientTtsAudioCache.has(clientCacheKey)) {
    const cachedEntry = { ...clientTtsAudioCache.get(clientCacheKey), cached: true };
    const stCached = document.getElementById(`audioStatus_${index}`);
    applyVideoVoiceLockFromEntry(cachedEntry);
    sceneAudioBuffers.set(index, cachedEntry);
    const cacheReport = buildMergedTtsReport({
      sceneIndex: index,
      overallStatus: "cached",
      activeProvider: cachedEntry.provider,
      activeModel: cachedEntry.model,
      activeVoice: cachedEntry.voiceId,
      cacheHit: true,
      extraAttempts: [
        {
          provider: cachedEntry.provider,
          model: cachedEntry.model,
          voice: cachedEntry.voiceId,
          status: "cached",
          httpStatus: 200,
          durationMs: 0,
          nextAction: "Audio dimuat instan dari cache browser MaouEdu (zero duplicate request).",
          fallbackStatus: "cache_hit"
        }
      ]
    });
    ttsDiagnosticsUI.recordReport(cacheReport);
    if (stCached) {
      const labelTxt =
        cachedEntry.provider === "gemini_free"
          ? `✅ Gratis ~91% (Algenib + DSP • Cache)`
          : cachedEntry.provider === "elevenlabs"
            ? `✅ ElevenLabs (${cachedEntry.voiceId} • Cache)`
            : cachedEntry.provider === "piper_neural"
              ? `🧠 Neural ID (Piper VITS • Cache)`
              : `✅ ${cachedEntry.provider} (Cache)`;
      ttsDiagnosticsUI.attachSceneStatusAction(stCached, cacheReport, labelTxt, false);
      stCached.classList.add("ready");
    }
    return cachedEntry;
  }

  if (pendingAudioPromises.has(dedupeKey)) {
    return await pendingAudioPromises.get(dedupeKey);
  }

  const task = (async () => {
    const startedAtMs = Date.now();
    const isFreeGemini = effectiveProvider === "gemini_free";
    const isDirectPiper = effectiveProvider === "piper_neural";
    const isExplicitGtts = effectiveProvider === "gtts_baritone" && Boolean(keys.allowOfflineGtts);
    const st = document.getElementById(`audioStatus_${index}`);
    const lbl = document.getElementById("voiceStatusLabel");
    const dot = document.getElementById("voiceStatusDot");
    const accumulatedAttempts = [];

    const buildGttsBaritoneEntry = async (gttsPayload, { allowEmergencyLastResort = false, mergedReport = null } = {}) => {
      if (!keys.allowOfflineGtts && !allowEmergencyLastResort) {
        console.warn("Menolak fallback otomatis gtts_baritone karena mode darurat/offline tidak diaktifkan user.");
        return null;
      }
      const actx = getAudioContext();
      if (actx.state === "suspended") {
        try {
          await actx.resume();
        } catch {}
      }
      const segments =
        Array.isArray(gttsPayload.audioSegmentsBase64) && gttsPayload.audioSegmentsBase64.length
          ? gttsPayload.audioSegmentsBase64
          : [gttsPayload.audioBase64];
      const decodedChunks = [];
      let totalSamples = 0;
      let sampleRate = actx.sampleRate || 24000;
      for (const b64 of segments) {
        const arrBuf = base64ToArrayBuffer(b64);
        const segBuf = await actx.decodeAudioData(arrBuf);
        sampleRate = segBuf.sampleRate || sampleRate;
        const chan = segBuf.getChannelData(0);
        decodedChunks.push(chan);
        totalSamples += chan.length;
      }
      const merged = new Float32Array(totalSamples);
      let writeOffset = 0;
      for (const ch of decodedChunks) {
        merged.set(ch, writeOffset);
        writeOffset += ch.length;
      }
      const baritone = gttsPayload.applyClientBaritoneDsp
        ? applyClientBaritoneDsp(merged, sampleRate, -5.6, 1.02)
        : merged;
      const outBuf = actx.createBuffer(1, baritone.length, sampleRate);
      outBuf.getChannelData(0).set(baritone);

      const entry = {
        buffer: outBuf,
        provider: "gtts_baritone",
        model: gttsPayload.model || "translate_tts+client_wsola_dsp",
        voiceId: "gtts_baritone",
        cached: Boolean(gttsPayload.cached),
        playbackRate: 1.0
      };
      if (keys.allowOfflineGtts) applyVideoVoiceLockFromEntry(entry);
      sceneAudioBuffers.set(index, entry);
      clientTtsAudioCache.set(clientCacheKey, entry);

      const report =
        mergedReport ||
        buildMergedTtsReport({
          requestId: gttsPayload.requestId,
          sceneIndex: index,
          serverDiagnostics: gttsPayload.diagnostics,
          overallStatus: "success",
          activeProvider: "gtts_baritone",
          activeModel: entry.model,
          activeVoice: "Maou Baritone (gTTS)",
          fallbackUsed: allowEmergencyLastResort || Boolean(gttsPayload.fallbackUsed),
          fallbackReason: gttsPayload.fallbackNotice || "",
          startedAtMs
        });
      ttsDiagnosticsUI.recordReport(report);

      if (st) {
        const shortTxt = allowEmergencyLastResort
          ? "⚠️ Fallback Darurat gTTS Baritone"
          : "⚠️ Darurat Offline (Baritone -5.6st)";
        ttsDiagnosticsUI.attachSceneStatusAction(st, report, shortTxt, false);
        st.classList.add("ready");
      }
      if (dot) dot.classList.add("active-el");
      if (lbl) {
        lbl.textContent = allowEmergencyLastResort
          ? "⚠️ Fallback Darurat: gTTS Baritone Aktif (klik Log Fallback)"
          : "Mode Darurat/Offline Baritone (Dipilih Manual)";
      }
      return entry;
    };

    const runPiperNeuralBackup = async (textToSpeak, isFallbackFromGemini = false, priorServerDiag = null) => {
      const piperStart = Date.now();
      if (st) st.textContent = "🧠 Menyiapkan Neural ID...";
      const neural = await synthesizeIndonesianNeuralPcm({
        text: textToSpeak,
        presetId: keys.voicePreset || "maou_overlord",
        phase: scene.phase || "JADI",
        onProgress: ({ pct }) => {
          if (st) st.textContent = `🧠 Unduh Neural ID (${pct}%)...`;
          if (lbl) lbl.textContent = `Mengunduh Model Suara Neural ID (${pct}% • 1x saja)...`;
        }
      });
      const mastered = applyNeuralVoiceMasterDsp(
        neural.samples,
        neural.sampleRate,
        keys.voicePreset || "maou_overlord"
      );
      const actx = getAudioContext();
      if (actx.state === "suspended") {
        try {
          await actx.resume();
        } catch {}
      }
      const outBuf = actx.createBuffer(1, mastered.length, neural.sampleRate);
      outBuf.getChannelData(0).set(mastered);

      const entry = {
        buffer: outBuf,
        provider: "piper_neural",
        model: neural.voiceId || "id_ID-news_tts-medium",
        voiceId: neural.voiceId || "id_ID-news_tts-medium",
        cached: false,
        playbackRate: 1.0
      };
      applyVideoVoiceLockFromEntry(entry);
      sceneAudioBuffers.set(index, entry);
      clientTtsAudioCache.set(clientCacheKey, entry);

      const piperReport = buildMergedTtsReport({
        requestId: priorServerDiag?.requestId,
        sceneIndex: index,
        serverDiagnostics: priorServerDiag,
        extraAttempts: [
          ...accumulatedAttempts,
          {
            provider: "piper_neural",
            model: entry.model,
            voice: "Neural ID (Piper VITS • Maou DSP)",
            status: "success",
            httpStatus: 200,
            durationMs: Date.now() - piperStart,
            nextAction: "Audio Piper Neural VITS + Maou DSP siap diputar, lip-sync & ekspor MP4.",
            fallbackStatus: isFallbackFromGemini ? "provider_fallback" : "primary"
          }
        ],
        overallStatus: "success",
        activeProvider: "piper_neural",
        activeModel: entry.model,
        activeVoice: "Neural ID (Piper VITS)",
        fallbackUsed: isFallbackFromGemini,
        fallbackReason: priorServerDiag?.fallbackReason || "",
        startedAtMs
      });
      ttsDiagnosticsUI.recordReport(piperReport);

      if (st) {
        const shortTxt = isFallbackFromGemini ? "🧠 Fallback: Neural ID (Piper VITS)" : "🧠 Neural ID (Terkunci 1 Video)";
        ttsDiagnosticsUI.attachSceneStatusAction(st, piperReport, shortTxt, false);
        st.classList.add("ready");
      }
      if (dot) dot.classList.add("active-el");
      if (lbl) {
        lbl.textContent = isFallbackFromGemini
          ? "Fallback Neural ID Aktif (Seragam 1 Video • Piper VITS)"
          : "Suara Neural Indonesia (Bebas Kuota • Piper VITS)";
      }
      return entry;
    };

    if (isDirectPiper) {
      const piperStart = Date.now();
      try {
        return await runPiperNeuralBackup(
          scene.narration,
          lockedVideoVoiceSession.provider === "piper_neural" && keys.voiceProvider !== "piper_neural"
        );
      } catch (piperErr) {
        const safeErr = sanitizeClientTtsLog(piperErr?.message || "Piper Neural WASM gagal dimuat");
        console.warn("Direct Piper Neural gagal:", safeErr);
        const failReport = buildMergedTtsReport({
          sceneIndex: index,
          overallStatus: "failed",
          extraAttempts: [
            {
              provider: "piper_neural",
              model: "id_ID-news_tts-medium",
              voice: "Neural ID (Piper VITS)",
              status: "failed",
              httpStatus: null,
              errorCode: "PIPER_WASM_ERROR",
              rawError: safeErr,
              durationMs: Date.now() - piperStart,
              rootCause: "Model Piper Neural VITS browser gagal diunduh atau dieksekusi di WebAssembly.",
              nextAction: "Periksa koneksi internet/CDN atau gunakan provider Gemini TTS / ElevenLabs / gTTS.",
              fallbackStatus: "primary"
            }
          ],
          shortSummary: "Piper Neural VITS gagal — klik Detail Error",
          fullSummary: `Piper Neural VITS (browser) gagal:\n${safeErr}`,
          startedAtMs
        });
        ttsDiagnosticsUI.recordReport(failReport);
        if (st) {
          ttsDiagnosticsUI.attachSceneStatusAction(st, failReport, "⚠️ Neural ID gagal", true);
          st.classList.remove("ready");
        }
        return null;
      }
    }

    if (isExplicitGtts) {
      try {
        const gttsResp = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: scene.narration,
            voiceProvider: "gemini_free",
            voicePreset: keys.voicePreset,
            phase: scene.phase || "JADI",
            forceGttsFallback: true,
            allowGttsFallback: true,
            lockedProvider: "gtts_baritone",
            disableModelRotation: true
          })
        });
        const gttsData = await gttsResp.json().catch(() => ({}));
        if (gttsData.provider === "gtts_baritone" && (gttsData.audioSegmentsBase64?.length || gttsData.audioBase64)) {
          return await buildGttsBaritoneEntry(gttsData);
        }
      } catch {}
    }

    if (st) st.textContent = isFreeGemini ? "⏳ Rekam suara ~91% ElevenLabs (Algenib + DSP)..." : "⏳ Rekam suara ElevenLabs...";

    const requestedVoiceId = effectiveElVoice;
    const maxGeminiAttempts = isFreeGemini ? 3 : 1;
    let data = {};
    for (let ttsAttempt = 0; ttsAttempt < maxGeminiAttempts; ttsAttempt++) {
      const reqStart = Date.now();
      try {
        const resp = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: scene.narration,
            voiceProvider: effectiveProvider === "elevenlabs" ? "elevenlabs" : "gemini_free",
            voicePreset: keys.voicePreset || "maou_overlord",
            phase: scene.phase || "JADI",
            customVoiceProfile: keys.trainedVoiceProfile || null,
            voiceId: requestedVoiceId,
            elevenlabsApiKey: keys.elevenlabsApiKey,
            geminiApiKey: keys.geminiApiKey,
            geminiTtsModel: effectiveGeminiModel,
            lockedProvider:
              lockedVideoVoiceSession.provider === "gtts_baritone" && !keys.allowOfflineGtts
                ? ""
                : lockedVideoVoiceSession.provider || "",
            disableModelRotation: true,
            allowGttsFallback: Boolean(keys.allowOfflineGtts),
            // Keep priority on 91% Gemini during retries, then allow ElevenLabs -> Piper fallback on final attempt even if an earlier scene used Gemini!
            preferClientNeuralBackup: isFreeGemini && ttsAttempt === maxGeminiAttempts - 1
          })
        });
        const rawTxt = await resp.text().catch(() => "");
        try {
          data = rawTxt ? JSON.parse(rawTxt) : {};
        } catch (parseErr) {
          const safeRaw = sanitizeClientTtsLog(rawTxt.slice(0, 800));
          data = {
            ok: false,
            status: resp.status || 502,
            retryable: true,
            error: `Endpoint /api/tts mengembalikan JSON tidak valid (HTTP ${resp.status}): ${parseErr.message}\nCuplikan: ${safeRaw}`,
            elevenlabsError: `Respons /api/tts bukan JSON valid (HTTP ${resp.status})`,
            diagnostics: buildMergedTtsReport({
              sceneIndex: index,
              overallStatus: "failed",
              extraAttempts: [
                {
                  provider: effectiveProvider,
                  model: effectiveGeminiModel || "api/tts",
                  voice: keys.voicePreset || requestedVoiceId,
                  status: "failed",
                  httpStatus: resp.status || 502,
                  errorCode: "INVALID_JSON",
                  rawError: `JSON parse gagal (${parseErr.message}). Body:\n${safeRaw}`,
                  durationMs: Date.now() - reqStart,
                  retryNumber: ttsAttempt,
                  rootCause: "Server /api/tts mengembalikan body non-JSON / rusak.",
                  nextAction: ttsAttempt < maxGeminiAttempts - 1 ? "Retry request ke /api/tts" : "Buka Panel Diagnostik TTS",
                  fallbackStatus: ttsAttempt > 0 ? "retry" : "primary"
                }
              ],
              startedAtMs
            })
          };
        }
      } catch (e) {
        const safeErr = sanitizeClientTtsLog(e?.message || "Gagal terhubung ke endpoint /api/tts");
        data = {
          ok: false,
          status: 503,
          retryable: true,
          error: safeErr,
          elevenlabsError: safeErr,
          diagnostics: buildMergedTtsReport({
            sceneIndex: index,
            overallStatus: "failed",
            extraAttempts: [
              {
                provider: effectiveProvider,
                model: effectiveGeminiModel || "api/tts",
                voice: keys.voicePreset || requestedVoiceId,
                status: "failed",
                httpStatus: 503,
                errorCode: "NETWORK_ERROR",
                rawError: safeErr,
                durationMs: Date.now() - reqStart,
                retryNumber: ttsAttempt,
                rootCause: "Koneksi browser ke /api/tts terputus atau timeout.",
                nextAction: ttsAttempt < maxGeminiAttempts - 1 ? "Retry dengan exponential backoff" : "Periksa koneksi / server",
                fallbackStatus: ttsAttempt > 0 ? "retry" : "primary"
              }
            ],
            startedAtMs
          })
        };
      }

      const gotAudio =
        (data.provider === "gemini_free" || data.provider === "azure_neural" || data.provider === "elevenlabs") &&
        Boolean(data.audioBase64);
      if (gotAudio || data.provider === "piper_neural_backup") break;
      if (data.provider === "gtts_baritone" && keys.allowOfflineGtts) break;

      if (Array.isArray(data.diagnostics?.attempts)) {
        accumulatedAttempts.push(...data.diagnostics.attempts);
      }

      const shouldRetry =
        isFreeGemini &&
        ttsAttempt < maxGeminiAttempts - 1 &&
        (data.retryable || data.provider === "gemini-tts-rate-limit" || data.status === 429 || /429|rate.?limit|quota|timeout|json/i.test(String(data.elevenlabsError || data.error || "")));
      if (!shouldRetry) break;

      const serverRetryMs = Number(data.retryAfterMs) || 0;
      const expBackoffMs = Math.round(1200 * Math.pow(2, ttsAttempt));
      const backoffMs = Math.min(6000, Math.max(serverRetryMs || 1200, Math.min(expBackoffMs, 4200)));
      if (st) st.textContent = `⏳ Rate-limit sementara, coba ulang suara ~91% (${ttsAttempt + 2}/${maxGeminiAttempts})...`;
      await new Promise((r) => setTimeout(r, backoffMs));
    }

    if (data.provider === "piper_neural_backup") {
      const piperStart = Date.now();
      try {
        return await runPiperNeuralBackup(data.text || scene.narration, true, data.diagnostics || null);
      } catch (piperErr) {
        const safePiperErr = sanitizeClientTtsLog(piperErr?.message || "Piper Neural VITS gagal di browser");
        console.warn("Piper Neural backup gagal — mencoba Tier 4 gTTS Baritone:", safePiperErr);
        const priorAttempts = [
          ...accumulatedAttempts,
          ...(Array.isArray(data.diagnostics?.attempts) ? data.diagnostics.attempts : []),
          {
            provider: "piper_neural",
            model: "id_ID-news_tts-medium",
            voice: "Neural ID (Piper VITS)",
            status: "failed",
            httpStatus: null,
            errorCode: "PIPER_WASM_ERROR",
            rawError: safePiperErr,
            durationMs: Date.now() - piperStart,
            rootCause: "Piper Neural VITS gagal dijalankan di browser (gagal unduh model ONNX/WASM atau runtime error).",
            nextAction: "Mencoba fallback terakhir Tier 4: gTTS Baritone.",
            fallbackStatus: "provider_fallback"
          }
        ];

        // Tier 4 Last Resort: Try gTTS Baritone ONLY after Gemini + ElevenLabs + Piper ALL failed!
        try {
          if (st) st.textContent = "⏳ Piper gagal — mencoba cadangan terakhir gTTS Baritone...";
          const gttsResp = await fetch("/api/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: data.text || scene.narration,
              voiceProvider: "gemini_free",
              voicePreset: keys.voicePreset || "maou_overlord",
              phase: scene.phase || "JADI",
              allowGttsFallback: true,
              fallbackStage: "gtts_after_piper_failed",
              clientAttempts: priorAttempts,
              requestId: data.requestId || ""
            })
          });
          const gttsData = await gttsResp.json().catch(() => ({}));
          if (gttsData.provider === "gtts_baritone" && (gttsData.audioSegmentsBase64?.length || gttsData.audioBase64)) {
            return await buildGttsBaritoneEntry(gttsData, { allowEmergencyLastResort: true });
          }
          const finalReport = buildMergedTtsReport({
            requestId: gttsData.requestId || data.requestId,
            sceneIndex: index,
            serverDiagnostics: gttsData.diagnostics || null,
            extraAttempts: gttsData.diagnostics ? [] : priorAttempts,
            overallStatus: "failed",
            startedAtMs
          });
          ttsDiagnosticsUI.recordReport(finalReport);
          if (st) {
            ttsDiagnosticsUI.attachSceneStatusAction(st, finalReport, "⚠️ Semua provider TTS gagal", true);
            st.classList.remove("ready");
          }
          if (dot) dot.classList.remove("active-el");
          if (lbl) lbl.textContent = "TTS Gagal — klik 🔍 Detail Error untuk log lengkap";
          return null;
        } catch (gttsNetErr) {
          const safeGttsErr = sanitizeClientTtsLog(gttsNetErr?.message || "gTTS fallback network error");
          const finalReport = buildMergedTtsReport({
            requestId: data.requestId,
            sceneIndex: index,
            extraAttempts: [
              ...priorAttempts,
              {
                provider: "gtts_baritone",
                model: "translate_tts+client_wsola_dsp",
                voice: "Maou Baritone (gTTS)",
                status: "failed",
                httpStatus: 503,
                errorCode: "NETWORK_ERROR",
                rawError: safeGttsErr,
                rootCause: "Fallback gTTS gagal terhubung ke endpoint /api/tts.",
                nextAction: "Seluruh 4 provider TTS gagal; buka Panel Diagnostik TTS.",
                fallbackStatus: "exhausted"
              }
            ],
            overallStatus: "failed",
            startedAtMs
          });
          ttsDiagnosticsUI.recordReport(finalReport);
          if (st) {
            ttsDiagnosticsUI.attachSceneStatusAction(st, finalReport, "⚠️ Semua provider TTS gagal", true);
            st.classList.remove("ready");
          }
          if (dot) dot.classList.remove("active-el");
          if (lbl) lbl.textContent = "TTS Gagal — klik 🔍 Detail Error untuk log lengkap";
          return null;
        }
      }
    }

    if (
      keys.allowOfflineGtts &&
      data.provider === "gtts_baritone" &&
      (Array.isArray(data.audioSegmentsBase64) ? data.audioSegmentsBase64.length : data.audioBase64)
    ) {
      return await buildGttsBaritoneEntry(data);
    }

    if ((data.provider === "gemini_free" || data.provider === "azure_neural" || data.provider === "elevenlabs") && data.audioBase64) {
      const actx = getAudioContext();
      if (actx.state === "suspended") {
        try {
          await actx.resume();
        } catch {}
      }

      const arrayBuf = base64ToArrayBuffer(data.audioBase64);
      const decoded = await actx.decodeAudioData(arrayBuf);
      if (data.provider === "elevenlabs" && data.voiceId) activeElevenlabsVoiceId = data.voiceId;

      const entry = {
        buffer: decoded,
        provider: data.provider,
        model: data.model || (data.provider === "azure_neural" ? "id-ID-ArdiNeural" : ""),
        voiceId: data.voiceId || data.voiceName || "",
        cached: Boolean(data.cached),
        playbackRate: 1.0
      };
      applyVideoVoiceLockFromEntry(entry);
      sceneAudioBuffers.set(index, entry);
      clientTtsAudioCache.set(clientCacheKey, entry);

      const okReport = buildMergedTtsReport({
        requestId: data.requestId,
        sceneIndex: index,
        serverDiagnostics: data.diagnostics || null,
        extraAttempts: accumulatedAttempts.length && !data.diagnostics?.attempts?.length ? accumulatedAttempts : [],
        overallStatus: data.cached ? "cached" : "success",
        activeProvider: data.provider,
        activeModel: entry.model,
        activeVoice: data.voiceName || data.voiceId || "",
        fallbackUsed: Boolean(data.fallbackUsed || (isFreeGemini && data.provider !== "gemini_free")),
        fallbackReason: data.fallbackNotice || "",
        cacheHit: Boolean(data.cached),
        deduped: Boolean(data.deduped),
        startedAtMs
      });
      ttsDiagnosticsUI.recordReport(okReport);

      if (st) {
        let shortTxt = "";
        if (data.provider === "gemini_free") {
          const pct = data.estimatedMatchPct || 91;
          shortTxt = `✅ Gratis ~${pct}% (${data.voiceName || "Algenib"} + DSP)`;
        } else if (data.provider === "azure_neural") {
          shortTxt = `✅ Neural ID (${data.voiceName || "ArdiNeural"})`;
        } else {
          shortTxt = data.fallbackUsed
            ? `🟡 Fallback ElevenLabs (${data.voiceId})`
            : data.voiceFallbackNote
              ? `✅ ElevenLabs Deep Male (${data.voiceId})`
              : `✅ ElevenLabs (${data.voiceId})`;
        }
        ttsDiagnosticsUI.attachSceneStatusAction(st, okReport, shortTxt, false);
        st.classList.add("ready");
      }
      if (dot) dot.classList.add("active-el");
      if (lbl) {
        lbl.textContent =
          data.provider === "gemini_free"
            ? `Suara Gratis Terlatih (~${data.estimatedMatchPct || 91}% • ${data.voiceName || "Algenib"})`
            : data.provider === "azure_neural"
              ? `Cadangan Neural ID Aktif (${data.voiceName || "ArdiNeural"})`
              : data.fallbackUsed
                ? `Fallback ElevenLabs Aktif (${data.voiceId})`
                : `ElevenLabs Active (${data.voiceId})`;
      }
      return entry;
    }

    // Complete Failure: NEVER truncate error with .slice(0, 62) & NEVER synthesize silent audio!
    const errMsg = sanitizeClientTtsLog(data.error || data.elevenlabsError || "Seluruh provider TTS gagal menghasilkan audio.");
    const failReport = buildMergedTtsReport({
      requestId: data.requestId,
      sceneIndex: index,
      serverDiagnostics: data.diagnostics || null,
      extraAttempts: data.diagnostics?.attempts?.length
        ? []
        : [
            ...accumulatedAttempts,
            {
              provider: effectiveProvider,
              model: effectiveGeminiModel || "-",
              voice: keys.voicePreset || requestedVoiceId,
              status: "failed",
              httpStatus: data.status || 500,
              errorCode: data.provider === "gemini-tts-rate-limit" ? "RATE_LIMITED" : "PROVIDER_ERROR",
              rawError: errMsg,
              rootCause: "Provider TTS gagal menghasilkan audio setelah retry & fallback.",
              nextAction: "Klik Detail Error untuk melihat riwayat provider dan salin log diagnostik.",
              fallbackStatus: "exhausted"
            }
          ],
      overallStatus: "failed",
      shortSummary: data.shortSummary || data.diagnostics?.shortSummary || "Suara gagal — klik Detail Error",
      fullSummary: data.diagnostics?.fullSummary || errMsg,
      startedAtMs
    });
    ttsDiagnosticsUI.recordReport(failReport);

    if (st) {
      ttsDiagnosticsUI.attachSceneStatusAction(st, failReport, `⚠️ ${failReport.shortSummary}`, true);
      st.classList.remove("ready");
    }
    if (dot) dot.classList.remove("active-el");
    if (lbl) lbl.textContent = `TTS Error — klik 🔍 Detail Error untuk log lengkap`;
    return null;
  })();

  pendingAudioPromises.set(dedupeKey, task);
  try {
    return await task;
  } finally {
    pendingAudioPromises.delete(dedupeKey);
  }
}

/**
 * Ensures 100% of scenes in the active video share ONE identical locked narrator
 * (same TTS provider + same Gemini model / ElevenLabs voiceId). If an emergency fallback
 * happens mid-video (e.g., Gemini 429 -> Piper/gTTS), earlier scenes are automatically
 * re-synthesized with the locked fallback voice so the narrator never shifts between scenes.
 */
async function ensureAllScenesConsistentAudio({
  interRequestDelayMs = 1000,
  onStatus = null,
  onSceneDone = null,
  resetBeforeBatch = false
} = {}) {
  const scenes = currentScript?.scenes || [];
  if (!scenes.length) return { readyCount: 0, lastError: "", reconciled: false };

  if (resetBeforeBatch) {
    // Only preserve existing buffers if every single scene already shares the exact same voice signature
    const existingSigs = new Set();
    let allPresent = true;
    for (let i = 0; i < scenes.length; i++) {
      const b = sceneAudioBuffers.get(i);
      if (!b?.buffer) {
        allPresent = false;
        break;
      }
      existingSigs.add(getAudioEntryVoiceSignature(b));
    }
    if (allPresent && existingSigs.size === 1) {
      applyVideoVoiceLockFromEntry(sceneAudioBuffers.get(0));
      onSceneDone?.(scenes.length, scenes.length);
      return { readyCount: scenes.length, lastError: "", reconciled: false };
    }
    resetVideoVoiceSession();
  }

  let readyCount = 0;
  let lastError = "";
  let reconciled = false;
  const curKeys = getLocalKeys();

  for (let i = 0; i < scenes.length; i++) {
    const activeProvLabel =
      (lockedVideoVoiceSession.provider || curKeys.voiceProvider) === "elevenlabs"
        ? "ElevenLabs"
        : (lockedVideoVoiceSession.provider || curKeys.voiceProvider) === "piper_neural"
          ? "Neural ID (Terkunci)"
          : (lockedVideoVoiceSession.provider || curKeys.voiceProvider) === "gtts_baritone"
            ? "Baritone Terkunci"
            : "Suara Gratis Terkunci";
    onStatus?.(i, scenes.length, `🎙️ ${activeProvLabel} Scene ${i + 1}/${scenes.length}...`);

    const hadBufferBefore = sceneAudioBuffers.has(i);
    const entry = await ensureSceneAudio(i);
    if (entry?.buffer) {
      readyCount++;
    } else {
      const lbl = document.getElementById(`audioStatus_${i}`)?.textContent || "";
      if (lbl) lastError = lbl;
    }
    onSceneDone?.(i + 1, scenes.length);

    if (
      !hadBufferBefore &&
      !entry?.cached &&
      entry?.provider &&
      entry.provider !== "piper_neural" &&
      i < scenes.length - 1 &&
      interRequestDelayMs > 0
    ) {
      await new Promise((r) => setTimeout(r, interRequestDelayMs));
    }
  }

  // Uniformity & recovery pass:
  // 1) Retry any scene that missed due to transient rate limit while keeping the locked 91% ElevenLabs voice.
  // 2) Re-synthesize mismatched neural scenes (NEVER silently downgrade 91% Gemini scenes into robotic gtts_baritone!).
  for (let pass = 0; pass < 2; pass++) {
    if (lockedVideoVoiceSession.provider === "gtts_baritone" && !curKeys.allowOfflineGtts) {
      lockedVideoVoiceSession.provider = "";
      break;
    }
    const lockedSig = getLockedVideoVoiceSignature();
    const toFix = [];
    for (let i = 0; i < scenes.length; i++) {
      const b = sceneAudioBuffers.get(i);
      if (!b?.buffer) {
        toFix.push({ idx: i, forceRefresh: false });
      } else if (lockedSig && getAudioEntryVoiceSignature(b) !== lockedSig) {
        toFix.push({ idx: i, forceRefresh: true });
      }
    }
    if (!toFix.length) break;
    if (toFix.some((item) => item.forceRefresh)) reconciled = true;
    for (let k = 0; k < toFix.length; k++) {
      const { idx, forceRefresh } = toFix[k];
      onStatus?.(
        idx,
        scenes.length,
        forceRefresh
          ? `🔄 Menyeragamkan suara Scene ${idx + 1}/${scenes.length} agar konsisten 1 video...`
          : `🔁 Mengulang suara ~91% ElevenLabs Scene ${idx + 1}/${scenes.length}...`
      );
      if (!forceRefresh && interRequestDelayMs > 0) {
        await new Promise((r) => setTimeout(r, Math.max(interRequestDelayMs, 1200)));
      }
      await ensureSceneAudio(idx, { forceRefresh });
      if (
        lockedVideoVoiceSession.provider !== "piper_neural" &&
        k < toFix.length - 1 &&
        interRequestDelayMs > 0
      ) {
        await new Promise((r) => setTimeout(r, interRequestDelayMs));
      }
    }
  }

  readyCount = 0;
  for (let i = 0; i < scenes.length; i++) {
    if (sceneAudioBuffers.get(i)?.buffer) readyCount++;
  }
  return { readyCount, lastError, reconciled };
}

async function playSceneAudioAndWait(index, destNode = null, runId = playbackRunId) {
  if (runId !== playbackRunId) return;
  const sc = currentScript.scenes[index];
  if (!sc.subtitlePhrases || !sc.subtitlePhrases.length) {
    sc.subtitlePhrases = parseSubtitlePhrasesClient(sc.narration);
  }

  activePhraseIndex = 0;
  sceneEnterTimestamp = performance.now();
  const clip = sceneVideoClips.get(index);
  if (clip?.videoEl) {
    try {
      clip.videoEl.currentTime = 0;
      clip.videoEl.play().catch(() => { });
    } catch { }
  }
  playProceduralSfx(sc.sfx, destNode);

  let audioEntry = null;
  try {
    audioEntry = await ensureSceneAudio(index);
  } catch { }

  if (runId !== playbackRunId || !isPlaying) return;

  return new Promise(async (resolve) => {
    const phrases = sc.subtitlePhrases;
    if (audioEntry && audioEntry.buffer) {
      const actx = getAudioContext();
      if (actx.state === "suspended") {
        try {
          await actx.resume();
        } catch { }
      }
      if (runId !== playbackRunId || !isPlaying) return resolve();

      const sync = normalizeAudioSync(sc.audioSync);
      const source = actx.createBufferSource();
      source.buffer = audioEntry.buffer;
      source.playbackRate.value = (audioEntry.playbackRate || 1.0) * sync.playbackRate;

      const highpassFilter = actx.createBiquadFilter();
      highpassFilter.type = "highpass";
      highpassFilter.frequency.value = 85;

      const vocalPresence = actx.createBiquadFilter();
      vocalPresence.type = "peaking";
      vocalPresence.frequency.value = 3000;
      vocalPresence.Q.value = 0.9;
      vocalPresence.gain.value = 2.8;

      const syncGain = actx.createGain();
      syncGain.gain.value = sync.muted ? 0 : sync.volume;

      source.connect(highpassFilter);
      highpassFilter.connect(vocalPresence);
      vocalPresence.connect(syncGain);
      if (analyserNode) {
        syncGain.connect(analyserNode);
        try {
          analyserNode.disconnect();
        } catch { }
        analyserNode.connect(destNode || actx.destination);
      } else {
        syncGain.connect(destNode || actx.destination);
      }

      if (activeAudioSource) {
        try {
          activeAudioSource.onended = null;
          activeAudioSource.stop();
        } catch { }
      }
      activePhraseTimers.forEach((t) => clearTimeout(t));
      activePhraseTimers = [];
      activeAudioSource = source;

      const durationMs = (audioEntry.buffer.duration / (source.playbackRate.value || 1.0)) * 1000;
      const weights = phrases.map((ph) => Math.max(5, ph.map((t) => t.text).join(" ").length));
      const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
      let accumMs = 0;
      for (let i = 0; i < phrases.length - 1; i++) {
        accumMs += (weights[i] / totalWeight) * durationMs;
        const nextIdx = i + 1;
        activePhraseTimers.push(
          setTimeout(() => {
            if (isPlaying && runId === playbackRunId) activePhraseIndex = nextIdx;
          }, accumMs)
        );
      }

      source.onended = () => {
        if (activeAudioSource === source) activeAudioSource = null;
        activePhraseTimers.forEach((t) => clearTimeout(t));
        activePhraseTimers = [];
        resolve();
      };
      const startWhen = actx.currentTime + Math.max(0, sync.offsetSec);
      const bufferSeek = sync.offsetSec < 0 ? Math.min(audioEntry.buffer.duration - 0.05, Math.abs(sync.offsetSec)) : 0;
      source.start(startWhen, Math.max(0, bufferSeek));
      timelineEditor?.refresh();
    } else {
      const durationMs = Math.max(3200, phrases.length * 1050);
      const phraseIntervalMs = durationMs / phrases.length;
      const phraseTimer = setInterval(() => {
        if (runId !== playbackRunId || !isPlaying) {
          clearInterval(phraseTimer);
          return;
        }
        if (activePhraseIndex < phrases.length - 1) activePhraseIndex++;
      }, phraseIntervalMs);
      const endTimer = setTimeout(() => {
        clearInterval(phraseTimer);
        resolve();
      }, durationMs);
      activePhraseTimers.push(endTimer);
    }
  });
}

async function playSingleScene(index) {
  unlockAudioContextSync();
  stopPlayback();
  const runId = playbackRunId;
  isPlaying = true;
  activeSceneIndex = index;
  updateActiveSceneUI();
  await playSceneAudioAndWait(index, null, runId);
  if (runId === playbackRunId) isPlaying = false;
}

async function playFullVideo(destNode = null) {
  if (!currentScript?.scenes?.length) return;
  unlockAudioContextSync();
  stopPlayback();
  const runId = playbackRunId;
  isPlaying = true;
  playFullVideoBtn.textContent = "⏹ Hentikan";
  startBgm(destNode);

  for (let i = 0; i < currentScript.scenes.length; i++) {
    if (!isPlaying || runId !== playbackRunId) break;
    activeSceneIndex = i;
    updateActiveSceneUI();
    await playSceneAudioAndWait(i, destNode, runId);
  }

  if (runId === playbackRunId) stopPlayback();
}

function stopPlayback() {
  playbackRunId++;
  isPlaying = false;
  stopBgm();
  activePhraseTimers.forEach((t) => clearTimeout(t));
  activePhraseTimers = [];
  if (activeAudioSource) {
    try {
      activeAudioSource.onended = null;
      activeAudioSource.stop();
    } catch { }
    activeAudioSource = null;
  }
  playFullVideoBtn.textContent = "▶ Putar Full Video";
}

// ============================================================================
// 9:16 CANVAS RENDERER — GAYA B
// ============================================================================

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

function drawEducationalDiagramStage(ctx, scene, tSec) {
  const W = canvas.width;
  const H = canvas.height;

  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  if (scene.phase === "TAPI") {
    bgGrad.addColorStop(0, "#1c0d14");
    bgGrad.addColorStop(0.5, "#141824");
    bgGrad.addColorStop(1, "#090a10");
  } else if (scene.phase === "JADI") {
    bgGrad.addColorStop(0, "#0d1b2a");
    bgGrad.addColorStop(0.5, "#111827");
    bgGrad.addColorStop(1, "#090a10");
  } else if (scene.phase === "CLIMAX") {
    bgGrad.addColorStop(0, "#0b241c");
    bgGrad.addColorStop(0.5, "#111b24");
    bgGrad.addColorStop(1, "#080a0f");
  } else {
    bgGrad.addColorStop(0, "#151326");
    bgGrad.addColorStop(0.5, "#101420");
    bgGrad.addColorStop(1, "#08090d");
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
  ctx.lineWidth = 1;
  for (let gx = 0; gx < W; gx += 36) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  for (let gy = 0; gy < H; gy += 36) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
  }

  drawProceduralEdutainmentScene(ctx, scene, tSec);
}

function drawProceduralEdutainmentScene(ctx, scene, t) {
  const W = canvas.width;
  const stageY = 145;
  const stageH = 440;
  const centerX = W / 2;
  const centerY = stageY + stageH / 2;

  ctx.save();
  drawRoundedRect(ctx, 24, stageY, W - 48, stageH, 20);
  ctx.fillStyle = "rgba(18, 23, 38, 0.9)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle =
    scene.phase === "TAPI"
      ? "rgba(225, 29, 72, 0.7)"
      : scene.phase === "JADI"
        ? "rgba(245, 158, 11, 0.7)"
        : "rgba(16, 185, 129, 0.7)";
  ctx.stroke();

  const textContext = `${currentScript?.topic || ""} ${scene.narration || ""} ${scene.componentLabel || ""
    }`.toLowerCase();

  if (textContext.includes("aquarium") || textContext.includes("akuarium")) {
    // Dedicated Glass Aquarium + Sump Filter + Heater + Pingpong Ball Simulation!
    const tankX = 62;
    const tankY = stageY + 100;
    const tankW = W - 124;
    const tankH = 195;

    // Tank Lid if scene >= 5
    if (scene.sceneNumber >= 5) {
      ctx.fillStyle = "rgba(148, 163, 184, 0.45)";
      ctx.fillRect(tankX - 6, tankY - 14, tankW + 12, 14);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 2;
      ctx.strokeRect(tankX - 6, tankY - 14, tankW + 12, 14);
    }

    // Tanning LED Lamp on Climax
    if (scene.sceneNumber >= 7) {
      drawRoundedRect(ctx, centerX - 110, tankY - 38, 220, 14, 6);
      ctx.fillStyle = "#fde047";
      ctx.fill();
      const lightCone = ctx.createLinearGradient(0, tankY - 24, 0, tankY + 90);
      lightCone.addColorStop(0, "rgba(253, 224, 71, 0.25)");
      lightCone.addColorStop(1, "rgba(253, 224, 71, 0)");
      ctx.fillStyle = lightCone;
      ctx.fillRect(tankX + 10, tankY - 24, tankW - 20, 120);
    }

    // Water Fill (toxic greenish on TAPI chlorine/ammonia, crystal clear cyan on JADI/CLIMAX)
    const isToxic = scene.phase === "TAPI" && (textContext.includes("klorin") || textContext.includes("amonia"));
    ctx.fillStyle = isToxic ? "rgba(101, 163, 13, 0.45)" : "rgba(56, 189, 248, 0.35)";
    ctx.fillRect(tankX + 4, tankY + 22, tankW - 8, tankH - 26);

    // Glass Frame (thick 12mm edges)
    ctx.strokeStyle = "#bae6fd";
    ctx.lineWidth = 5;
    ctx.strokeRect(tankX, tankY, tankW, tankH);

    // Heater 29°C inside right wall
    if (scene.sceneNumber >= 6) {
      drawRoundedRect(ctx, tankX + tankW - 26, tankY + 55, 12, 100, 6);
      ctx.fillStyle = "#1e293b";
      ctx.fill();
      ctx.fillStyle = scene.sceneNumber >= 7 ? "#ef4444" : "#38bdf8";
      ctx.fillRect(tankX + tankW - 24, tankY + 75, 8, 24);
    }

    // Floating Pingpong Ball on top of water
    if (scene.sceneNumber >= 7 || textContext.includes("pingpong")) {
      const px = tankX + 90 + Math.sin(t * 2) * 14;
      ctx.beginPath();
      ctx.arc(px, tankY + 22, 11, 0, Math.PI * 2);
      ctx.fillStyle = "#fb923c";
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Sump Filter Cabinet below tank (scene >= 3)
    if (scene.sceneNumber >= 3) {
      const sumpY = tankY + tankH + 18;
      const sumpH = 95;
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(tankX + 15, sumpY, tankW - 30, sumpH);
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.strokeRect(tankX + 15, sumpY, tankW - 30, sumpH);

      // 3 Sump Chambers: Filter Wool, Bio-Ring, Return Pump
      const chW = (tankW - 54) / 3;
      const colors = ["#f8fafc", "#f59e0b", "#0284c7"];
      const labels = ["KAPAS", "BIO-RING", "POMPA"];
      for (let c = 0; c < 3; c++) {
        const cx = tankX + 24 + c * (chW + 6);
        ctx.fillStyle = "rgba(56, 189, 248, 0.25)";
        ctx.fillRect(cx, sumpY + 12, chW, sumpH - 20);
        ctx.fillStyle = colors[c];
        ctx.fillRect(cx + 8, sumpY + 34, chW - 16, 26);
        ctx.fillStyle = "#fff";
        ctx.font = "800 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText(labels[c], cx + chW / 2, sumpY + sumpH - 10);
      }
    }

    // Hero Red Arowana Swimming inside Glass Aquarium
    const isJumping = textContext.includes("loncat");
    const fx = centerX + Math.sin(t * 1.6) * 85;
    const fy = isJumping ? tankY - 30 - Math.abs(Math.sin(t * 4)) * 30 : tankY + 95 + Math.cos(t * 2.2) * 14;
    ctx.save();
    ctx.translate(fx, fy);
    if (isJumping) ctx.rotate(-0.6);
    else if (Math.cos(t * 1.6) < 0) ctx.scale(-1, 1);

    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.ellipse(0, 0, 56, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fecaca";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#dc2626";
    ctx.beginPath();
    ctx.moveTo(-52, 0);
    ctx.lineTo(-74, -15);
    ctx.lineTo(-74, 15);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.arc(38, -4, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (textContext.includes("arwana") || textContext.includes("kolam")) {
    // 3D Cross-Section Dirt/Brick Pond & Trickle Filter
    const pondX = 68;
    const pondY = stageY + 115;
    const pondW = W - 136;
    const pondH = 235;

    drawRoundedRect(ctx, pondX - 24, pondY - 10, pondW + 48, pondH + 55, 14);
    ctx.fillStyle = "#6b4423";
    ctx.fill();
    ctx.fillStyle = "#4d9c38";
    ctx.fillRect(pondX - 24, pondY - 16, pondW + 48, 14);

    if (scene.sceneNumber >= 3) {
      ctx.fillStyle = "#b91c1c";
      ctx.fillRect(pondX - 8, pondY, 12, pondH);
      ctx.fillRect(pondX + pondW - 4, pondY, 12, pondH);
      ctx.fillStyle = "#cbd5e1";
      ctx.fillRect(pondX, pondY, pondW, pondH);
    }

    const isMurky =
      scene.phase === "TAPI" &&
      (textContext.includes("luruh") || textContext.includes("keruh") || textContext.includes("kotoran"));
    ctx.fillStyle = isMurky ? "rgba(120, 82, 48, 0.92)" : "rgba(56, 189, 248, 0.72)";
    ctx.fillRect(pondX + 4, pondY + 18, pondW - 8, pondH - 22);

    if (scene.sceneNumber >= 5) {
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 3;
      ctx.strokeRect(pondX - 4, pondY - 46, pondW + 8, 46);
    }

    for (let f = 0; f < 4; f++) {
      const fx = pondX + 60 + ((f * 70 + Math.sin(t * 1.8 + f) * 45) % (pondW - 120));
      const fy = pondY + 60 + f * 35 + Math.cos(t * 2 + f) * 8;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.fillStyle = "#ef4444";
      ctx.beginPath();
      ctx.ellipse(0, 0, 26, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (
    textContext.includes("kipas") ||
    textContext.includes("magnet") ||
    textContext.includes("rotor") ||
    textContext.includes("kapasitor")
  ) {
    drawRoundedRect(ctx, 48, stageY + 265, W - 96, 130, 12);
    ctx.fillStyle = "#b4692e";
    ctx.fill();

    const isSpinning = scene.phase === "JADI" || scene.phase === "CLIMAX";
    const isHumming = textContext.includes("berdengung") || scene.phase === "TAPI";
    const shakeX = isHumming ? Math.sin(t * 45) * 4 : 0;

    ctx.save();
    ctx.translate(centerX + shakeX, centerY - 10);
    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.fillStyle = "#475569";
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#94a3b8";
    ctx.stroke();

    for (let a = 0; a < 12; a++) {
      ctx.save();
      ctx.rotate((a / 12) * Math.PI * 2);
      ctx.fillStyle = a % 2 === 0 ? "#d97706" : "#16a34a";
      drawRoundedRect(ctx, -11, -86, 22, 24, 5);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    if (isSpinning) ctx.rotate(t * 6.5);
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.fillStyle = "#1e293b";
    ctx.fill();
    for (let b = 0; b < 3; b++) {
      ctx.save();
      ctx.rotate((b * Math.PI * 2) / 3);
      ctx.fillStyle = "rgba(56, 189, 248, 0.78)";
      ctx.beginPath();
      ctx.ellipse(0, -54, 24, 44, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    ctx.restore();
  } else {
    // Dynamic Researched Concept Flow Diagram for ANY Custom Topic!
    const boxW = W - 96;
    const boxH = 270;
    const bx = 48;
    const by = stageY + 95;

    drawRoundedRect(ctx, bx, by, boxW, boxH, 16);
    ctx.fillStyle = "#0f172a";
    ctx.fill();
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 2;
    ctx.stroke();

    const nodeColors =
      scene.phase === "TAPI"
        ? ["#e11d48", "#f43f5e", "#fb7185"]
        : ["#10b981", "#f59e0b", "#38bdf8"];

    const topicWords = (currentScript?.topic || "SISTEM")
      .toUpperCase()
      .split(/\s+/)
      .filter((w) => w.length > 2);
    const stepLabels = [
      topicWords[0] || "INPUT",
      scene.phase === "TAPI" ? "MASALAH" : scene.phase === "JADI" ? "SOLUSI" : "PROSES",
      scene.phase === "CLIMAX" ? "OPTIMAL" : topicWords[1] || "HASIL"
    ];

    for (let i = 0; i < 3; i++) {
      const nx = bx + 78 + i * 142;
      const ny = by + 135 + Math.sin(t * 2.5 + i) * 12;

      if (i < 2) {
        ctx.strokeStyle = nodeColors[i];
        ctx.lineWidth = 4;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -t * 40;
        ctx.beginPath();
        ctx.moveTo(nx + 40, ny);
        ctx.lineTo(nx + 102, by + 135 + Math.sin(t * 2.5 + i + 1) * 12);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.beginPath();
      ctx.arc(nx, ny, 42, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(30, 41, 59, 0.96)";
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = nodeColors[i];
      ctx.stroke();

      ctx.fillStyle = "#fff";
      ctx.font = "800 12px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(stepLabels[i].slice(0, 10), nx, ny + 4);
    }
  }

  // Callout Tag
  if (scene.componentLabel) {
    const tagText = `●  ${scene.componentLabel.toUpperCase()}`;
    ctx.font = "800 13.5px 'Plus Jakarta Sans', sans-serif";
    const tw = Math.min(W - 80, ctx.measureText(tagText).width + 28);
    const tx = (W - tw) / 2;
    const ty = stageY + 18;

    drawRoundedRect(ctx, tx, ty, tw, 34, 9);
    ctx.fillStyle = scene.phase === "TAPI" ? "#e11d48" : "#f59e0b";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#090a0f";
    ctx.stroke();

    ctx.fillStyle = scene.phase === "TAPI" ? "#ffffff" : "#090a0f";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tagText, W / 2, ty + 17, tw - 16);
  }

  ctx.restore();
}

function drawMcRajaIblisPresenter(ctx, scene, tSec, visemeState = null, opts = {}) {
  const sceneIndex = opts.sceneIndex ?? activeSceneIndex;
  const presenterState =
    opts.presenterState ||
    presenterController.resolveForScene(scene, {
      sceneIndex,
      renderMode: getSelectedRenderMode(),
      legacyToggleChecked: Boolean(toggleMcOverlay?.checked)
    });
  return presenterController.render3DOverlay(ctx, {
    canvasW: opts.canvasW || canvas.width || 540,
    canvasH: opts.canvasH || canvas.height || 960,
    scene,
    sceneIndex,
    presenterState,
    tSec,
    sceneElapsedSec: opts.sceneElapsedSec ?? Math.max(0, (performance.now() - sceneEnterTimestamp) / 1000),
    visemeState,
    focusScreenPoint: opts.focusScreenPoint ?? stage3d?.getActiveFocusScreenPoint?.() ?? null,
    fallbackVideoEl: mcAnimatedVideo,
    fallbackImage: mcImage
  });
}

function drawSelamatStamp(ctx, scene, tSec) {
  if (scene.phase !== "CLIMAX" && !/selamat/i.test(scene.narration)) return;
  const W = 540;

  ctx.save();
  ctx.translate(W / 2, 154);
  ctx.rotate(-0.07);
  const scale = 1 + Math.sin(tSec * 5) * 0.03;
  ctx.scale(scale, scale);

  // Obsidian & Gold Royal Demon King Decree Frame around SELAMAT!
  drawRoundedRect(ctx, -138, -34, 276, 68, 12);
  ctx.fillStyle = "rgba(11, 13, 22, 0.94)";
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = "#f59e0b";
  ctx.stroke();

  drawRoundedRect(ctx, -130, -26, 260, 52, 8);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#10b981";
  ctx.stroke();

  ctx.fillStyle = "#fde047";
  ctx.font = "900 10px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("👑 VONIS RAJA IBLIS", 0, -15);

  ctx.fillStyle = "#34d399";
  ctx.font = "900 27px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText("SELAMAT!", 0, 10);
  ctx.restore();
}

function drawUntabiruSubtitles(ctx, scene) {
  if (!toggleYellowSubtitles.checked || scene?.subtitleVisible === false) return;
  const phrases = scene.subtitlePhrases || parseSubtitlePhrasesClient(scene.narration || "");
  const activeTokens = phrases[Math.min(activePhraseIndex, phrases.length - 1)] || [];
  if (!activeTokens.length) return;

  const W = 540;
  const baseY = 825 + (Number.isFinite(Number(scene?.subtitleOffsetY)) ? Number(scene.subtitleOffsetY) : 0);

  ctx.save();
  ctx.font = "900 27px 'Plus Jakarta Sans', sans-serif";
  ctx.textBaseline = "middle";

  const lines = [];
  let currentLine = [];
  let currentWidth = 0;

  activeTokens.forEach((tok) => {
    const w = ctx.measureText(tok.text).width + (tok.highlight ? 24 : 12);
    if (currentWidth + w > 460 && currentLine.length > 0) {
      lines.push({ tokens: currentLine, totalWidth: currentWidth });
      currentLine = [tok];
      currentWidth = w;
    } else {
      currentLine.push(tok);
      currentWidth += w;
    }
  });
  if (currentLine.length) lines.push({ tokens: currentLine, totalWidth: currentWidth });

  lines.forEach((line, lineIdx) => {
    const y = baseY + (lineIdx - (lines.length - 1) / 2) * 48;
    let cursorX = (W - line.totalWidth) / 2;

    line.tokens.forEach((tok) => {
      const textW = ctx.measureText(tok.text).width;
      const boxW = textW + (tok.highlight ? 20 : 10);

      if (tok.highlight) {
        const isDangerWord = /^(tapi|bahaya|plot twist|rewind|awas|bocor|gagal|panas|overheat|ambles|karatan|bising|mogok)/i.test(
          tok.text.trim()
        );
        const isWinWord = /^(selamat!?|berhasil!?|jadi|solusi|mantap!?|hidup!?)$/i.test(tok.text.trim());
        ctx.save();
        drawRoundedRect(ctx, cursorX, y - 20, boxW, 42, 10);
        ctx.fillStyle = "#090a0f";
        ctx.fill();

        drawRoundedRect(ctx, cursorX - 2, y - 22, boxW, 42, 10);
        ctx.fillStyle = isDangerWord ? "#e11d48" : isWinWord ? "#10b981" : "#fbbf24";
        ctx.fill();
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = "#090a0f";
        ctx.stroke();

        ctx.fillStyle = isDangerWord ? "#ffffff" : "#090a0f";
        ctx.textAlign = "left";
        ctx.fillText(tok.text, cursorX + 8, y);
        ctx.restore();
      } else {
        ctx.save();
        ctx.textAlign = "left";
        ctx.lineWidth = 8.5;
        ctx.strokeStyle = "#090a0f";
        ctx.lineJoin = "round";
        ctx.strokeText(tok.text, cursorX + 4, y);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(tok.text, cursorX + 4, y);
        ctx.restore();
      }
      cursorX += boxW + 6;
    });
  });

  ctx.restore();
}

function drawBroadcastAnimeTitleCard(ctx, scene, sceneElapsedSec = 1) {
  const W = canvas.width;
  const SAFE_PAD = Math.round(48 * (W / 720)); // Strict >= 48px at 720w safe margin!
  const phase = scene.phase || "HOOK";
  const phaseMeta = {
    HOOK: { tag: "ACT 01 // PROLOG", accent: "#f59e0b" },
    TAPI: { tag: "ACT 02 // ANOMALI", accent: "#f43f5e" },
    JADI: { tag: "ACT 03 // ANALISIS", accent: "#38bdf8" },
    CLIMAX: { tag: "FINAL // RESOLUSI", accent: "#c084fc" }
  };
  const meta = phaseMeta[phase] || phaseMeta.HOOK;
  const enterEase = Math.min(1, sceneElapsedSec / 0.16);
  const slideX = (1 - enterEase) * -18;

  ctx.save();
  ctx.globalAlpha = 0.94 * enterEase;
  ctx.translate(slideX, 0);

  // Minimal sharp broadcast anime title-card typography (NO rounded mobile-app pills!)
  const labelRaw = String(scene.componentLabel || currentScript?.topic || "").trim().toUpperCase();
  const titleLine = labelRaw.slice(0, 34);
  const maxBoxW = W - SAFE_PAD * 2;

  ctx.font = "700 10.5px 'JetBrains Mono', monospace";
  const tagW = ctx.measureText(meta.tag).width;
  ctx.font = "800 13px 'Plus Jakarta Sans', sans-serif";
  const titleW = titleLine ? ctx.measureText(titleLine).width : 0;
  const boxW = Math.min(maxBoxW, Math.max(tagW, titleW) + 28);
  const boxH = titleLine ? 46 : 26;
  const bx = SAFE_PAD;
  const by = 26;

  // Sharp dark translucent broadcast backing + crisp 1px hairline border + 3px accent bar
  ctx.fillStyle = "rgba(6, 9, 16, 0.74)";
  ctx.fillRect(bx, by, boxW, boxH);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);

  ctx.fillStyle = meta.accent;
  ctx.fillRect(bx, by, 3.5, boxH);

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = meta.accent;
  ctx.font = "700 10px 'JetBrains Mono', monospace";
  ctx.fillText(meta.tag, bx + 12, by + 7, boxW - 20);

  if (titleLine) {
    ctx.fillStyle = "#f8fafc";
    ctx.font = "800 12.5px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(titleLine, bx + 12, by + 23, boxW - 20);
  }

  // Subtle broadcast channel signature in top-right safe margin (zero rounded pill!)
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillStyle = "rgba(248, 250, 252, 0.62)";
  ctx.font = "700 10px 'JetBrains Mono', monospace";
  ctx.fillText("@MAOUEDU.ID", W - SAFE_PAD, by + 7);
  ctx.restore();
}

function drawTopVideoHeader(ctx, scene) {
  const W = 540;
  ctx.save();
  const phaseColors = {
    HOOK: { bg: "#1d4ed8", text: "⚡ PRAKTEK MANUSIA" },
    TAPI: { bg: "#e11d48", text: "😏 TAPI... (HANCUR!)" },
    JADI: { bg: "#d97706", text: "👁️ TRIK PENGUASA!" },
    CLIMAX: { bg: "#059669", text: "👑 SELAMAT! (BERHASIL)" }
  };
  const pInfo = phaseColors[scene.phase] || phaseColors.HOOK;

  drawRoundedRect(ctx, 22, 24, 224, 34, 10);
  ctx.fillStyle = pInfo.bg;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = "#090a0f";
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 12px 'Plus Jakarta Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(pInfo.text, 22 + 112, 41);

  drawRoundedRect(ctx, W - 184, 24, 162, 34, 10);
  ctx.fillStyle = "rgba(11, 13, 22, 0.92)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#f59e0b";
  ctx.stroke();

  ctx.fillStyle = "#fde047";
  ctx.font = "900 11.5px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText("👑 @MaouEdu.ID", W - 103, 41);
  ctx.restore();
}

function draw3dCalloutBadge(ctx, scene) {
  if (!scene.componentLabel) return;
  const W = 540;
  const tagText = `◆  ${scene.componentLabel.toUpperCase()}`;
  const isDanger = scene.phase === "TAPI";
  const isWin = scene.phase === "CLIMAX";
  const accent = isDanger ? "#e11d48" : isWin ? "#10b981" : "#f59e0b";
  ctx.save();
  ctx.font = "900 13px 'Plus Jakarta Sans', sans-serif";
  const tw = Math.min(W - 44, ctx.measureText(tagText).width + 32);
  const tx = (W - tw) / 2;
  const ty = 72;

  drawRoundedRect(ctx, tx + 2, ty + 3, tw, 34, 8);
  ctx.fillStyle = "rgba(9, 10, 15, 0.55)";
  ctx.fill();

  drawRoundedRect(ctx, tx, ty, tw, 34, 8);
  ctx.fillStyle = "rgba(11, 13, 22, 0.94)";
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = accent;
  ctx.stroke();

  drawRoundedRect(ctx, tx + 4, ty + 5, 5, 24, 2);
  ctx.fillStyle = accent;
  ctx.fill();

  ctx.fillStyle = isDanger ? "#fda4af" : isWin ? "#6ee7b7" : "#fde68a";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tagText, W / 2 + 2, ty + 17, tw - 22);
  ctx.restore();
}

function drawDekodaHookCard(ctx, visual, tSec, sceneElapsedSec) {
  if (visual?.vsCard?.leftTitle && visual?.vsCard?.rightTitle) return;
  const hc = visual?.hookCard;
  if (!hc || !hc.title) return;
  const W = 540;
  const cardW = 224;
  const cardH = hc.subtitle ? 56 : 38;
  const x = W - cardW - 18;
  const y = 116;
  const pop = sceneElapsedSec < 0.25 ? 0.85 + (sceneElapsedSec / 0.25) * 0.15 : 1;

  ctx.save();
  ctx.translate(x + cardW / 2, y + cardH / 2);
  ctx.scale(pop, pop);
  ctx.translate(-(x + cardW / 2), -(y + cardH / 2));

  // Soft shadow
  drawRoundedRect(ctx, x + 2, y + 4, cardW, cardH, 12);
  ctx.fillStyle = "rgba(9, 10, 15, 0.28)";
  ctx.fill();

  // Obsidian & Amber Sovereign Card (@dekodaid x MaouEdu)
  drawRoundedRect(ctx, x, y, cardW, cardH, 10);
  ctx.fillStyle = "rgba(11, 13, 22, 0.94)";
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = "#f59e0b";
  ctx.stroke();

  ctx.fillStyle = "#f8fafc";
  ctx.font = "900 12.5px 'Plus Jakarta Sans', sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(hc.title, x + 12, y + 9, cardW - 24);

  if (hc.subtitle) {
    ctx.fillStyle = "#fde047";
    ctx.font = "800 10.5px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(hc.subtitle, x + 12, y + 30, cardW - 24);
  }
  ctx.restore();
}

function drawBelajarInfoPills(ctx, visual, phase, tSec) {
  const cards = visual?.infoCards;
  if (!Array.isArray(cards) || !cards.length) return;
  const startY = visual?.meter ? 172 : 116;
  const cardW = 196;
  const cardH = 44;

  cards.slice(0, 2).forEach((card, idx) => {
    const x = 18;
    const y = startY + idx * (cardH + 8);
    const accent =
      card.tone === "warn" ? "#e11d48" : card.tone === "good" ? "#10b981" : "#f59e0b";

    ctx.save();
    drawRoundedRect(ctx, x + 2, y + 3, cardW, cardH, 10);
    ctx.fillStyle = "rgba(9, 10, 15, 0.4)";
    ctx.fill();

    drawRoundedRect(ctx, x, y, cardW, cardH, 10);
    ctx.fillStyle = "rgba(11, 13, 22, 0.92)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = accent;
    ctx.stroke();

    // Colored left indicator bar
    drawRoundedRect(ctx, x + 5, y + 6, 5, cardH - 12, 3);
    ctx.fillStyle = accent;
    ctx.fill();

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#94a3b8";
    ctx.font = "800 9.5px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(String(card.label || "INFO").toUpperCase(), x + 18, y + 7, cardW - 26);

    ctx.fillStyle = card.tone === "warn" ? "#fda4af" : card.tone === "good" ? "#6ee7b7" : "#f8fafc";
    ctx.font = "900 12.5px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(String(card.value || ""), x + 18, y + 21, cardW - 26);
    ctx.restore();
  });
}

function drawMilestoneStampBanner(ctx, visual, scene, tSec, sceneElapsedSec) {
  const txt = visual?.bannerText;
  if (!txt) return;
  if (scene.phase === "CLIMAX" && txt === "SELAMAT!") return;

  const W = 540;
  const punch = sceneElapsedSec < 0.28 ? 1.25 - (sceneElapsedSec / 0.28) * 0.25 : 1 + Math.sin(tSec * 4) * 0.015;

  ctx.save();
  ctx.font = "900 17px 'Plus Jakarta Sans', sans-serif";
  const boxW = Math.min(260, Math.max(140, ctx.measureText(txt).width + 32));
  const boxH = 38;

  ctx.translate(W - boxW / 2 - 20, 198);
  ctx.rotate(-0.06);
  ctx.scale(punch, punch);

  // @belajar.iai solid offset shadow + crisp white black-bordered card
  drawRoundedRect(ctx, -boxW / 2 + 4, -boxH / 2 + 4, boxW, boxH, 7);
  ctx.fillStyle = "#090a0f";
  ctx.fill();

  drawRoundedRect(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 7);
  ctx.fillStyle = scene.phase === "TAPI" ? "#fef2f2" : "#ffffff";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#090a0f";
  ctx.stroke();

  ctx.fillStyle = scene.phase === "TAPI" ? "#e11d48" : "#090a0f";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(txt, 0, 1, boxW - 16);
  ctx.restore();
}

function drawMaouVersusCard(ctx, visual, tSec) {
  const vs = visual?.vsCard;
  if (!vs || !vs.leftTitle || !vs.rightTitle) return;
  const W = 540;
  const cardW = 280;
  const cardH = 56;
  const x = W - cardW - 18;
  const y = 114;

  ctx.save();
  drawRoundedRect(ctx, x + 2, y + 3, cardW, cardH, 11);
  ctx.fillStyle = "rgba(9, 10, 15, 0.3)";
  ctx.fill();

  drawRoundedRect(ctx, x, y, cardW, cardH, 11);
  ctx.fillStyle = "rgba(15, 18, 28, 0.94)";
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = "#f59e0b";
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#94a3b8";
  ctx.font = "800 9px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(vs.leftTitle.toUpperCase(), x + 68, y + 14, 112);
  ctx.fillStyle = "#fb7185";
  ctx.font = "900 12px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(vs.leftValue || "-", x + 68, y + 32, 112);

  drawRoundedRect(ctx, x + cardW / 2 - 14, y + 14, 28, 20, 999);
  ctx.fillStyle = "#e11d48";
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 9.5px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText("VS", x + cardW / 2, y + 25);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "800 9px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(vs.rightTitle.toUpperCase(), x + cardW - 68, y + 14, 112);
  ctx.fillStyle = "#34d399";
  ctx.font = "900 12px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(vs.rightValue || "-", x + cardW - 68, y + 32, 112);

  if (vs.verdict) {
    ctx.fillStyle = "#fde047";
    ctx.font = "800 9px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(vs.verdict.toUpperCase(), x + cardW / 2, y + 48, cardW - 18);
  }
  ctx.restore();
}

function drawIdleStandbyCanvas(ctx, tSec) {
  const W = canvas.width;
  const H = canvas.height;
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#0b0d14");
  bg.addColorStop(0.55, "#191122");
  bg.addColorStop(1, "#090a0f");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 9; i++) {
    const px = W / 2 + Math.sin(tSec * 0.9 + i * 1.3) * 190;
    const py = H * 0.45 + Math.cos(tSec * 1.1 + i * 0.9) * 260;
    const r = 38 + Math.sin(tSec * 2 + i) * 12;
    const g = ctx.createRadialGradient(px, py, 2, px, py, r);
    g.addColorStop(0, i % 2 === 0 ? "rgba(225, 29, 72, 0.25)" : "rgba(245, 158, 11, 0.2)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  if (mcImage.complete && mcImage.naturalWidth > 0) {
    const cw = 210;
    const ch = 260;
    const cx = (W - cw) / 2;
    const cy = 225 + Math.sin(tSec * 1.8) * 6;
    drawRoundedRect(ctx, cx, cy, cw, ch, 22);
    ctx.save();
    ctx.clip();
    ctx.drawImage(mcImage, cx, cy, cw, ch * 1.1);
    ctx.restore();
    drawRoundedRect(ctx, cx, cy, cw, ch, 22);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "#f59e0b";
    ctx.stroke();
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "#fbbf24";
  ctx.font = "900 14px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText("⚔️  MAOUEDU ANIME 2D STUDIO", W / 2, 535);

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 24px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText("Kolom Prompt Kosong & Siap!", W / 2, 575);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "600 14.5px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText("Ketik ide videomu di kolom atas,", W / 2, 610);
  ctx.fillText("Studio MAPPA 2D Anime siap beraksi.", W / 2, 632);
  ctx.restore();
}

function computeSubtitlePhraseAtTime(scene, sceneElapsedSec, sceneDurationSec) {
  const phrases = scene.subtitlePhrases || parseSubtitlePhrasesClient(scene.narration || "");
  if (!phrases.length) return 0;
  const weights = phrases.map((ph) => Math.max(5, ph.map((t) => t.text).join(" ").length));
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  const targetRatio = Math.max(0, Math.min(0.999, sceneElapsedSec / Math.max(0.5, sceneDurationSec)));
  let accum = 0;
  for (let i = 0; i < phrases.length; i++) {
    accum += weights[i] / totalWeight;
    if (targetRatio <= accum) return i;
  }
  return phrases.length - 1;
}

function renderCompositeFrame({
  sceneIndex = activeSceneIndex,
  tSec = performance.now() / 1000,
  sceneElapsedSec = 0,
  sceneDurationSec = 4.6,
  deterministicPhrase = false,
  sceneAudioBuffer = null,
  audioPlaybackRate = 1.0
} = {}) {
  if (!currentScript?.scenes?.length) {
    drawIdleStandbyCanvas(ctx, tSec);
    return;
  }
  const scene = currentScript.scenes[sceneIndex] || currentScript.scenes[0];
  if (deterministicPhrase) {
    activePhraseIndex = computeSubtitlePhraseAtTime(scene, sceneElapsedSec, sceneDurationSec);
  }

  // 1. Play uploaded MP4 clip -> else strictly render the user's SELECTED mutually-exclusive Render Mode!
  const clip = sceneVideoClips.get(sceneIndex);
  const audioEntry = sceneAudioBuffers.get(sceneIndex);
  const audioSync = normalizeAudioSync(scene.audioSync);
  const resolvedAudioBuf =
    !audioSync.muted && (deterministicPhrase || isPlaying || timelineScrubState.active)
      ? (sceneAudioBuffer || audioEntry?.buffer || null)
      : null;
  const resolvedRate = (audioPlaybackRate || audioEntry?.playbackRate || 1.0) * audioSync.playbackRate;
  const visemeElapsedSec = Math.max(0, sceneElapsedSec - (audioSync.offsetSec || 0));
  const mode = getSelectedRenderMode();
  const presenterState = presenterController.resolveForScene(scene, {
    sceneIndex,
    renderMode: mode,
    legacyToggleChecked: Boolean(toggleMcOverlay?.checked)
  });
  const visemeEmotion =
    presenterState?.visemeEmotion ||
    (scene.mcPose === "sarcastic"
      ? "sarcastic"
      : scene.phase === "TAPI"
        ? "panic"
        : scene.phase === "CLIMAX" || scene.mcPose === "eureka"
          ? "happy"
          : "explaining");
  const visemeState = evaluateAudioDrivenViseme({
    text: scene.plainNarration || scene.narration || "",
    audioBuffer: resolvedAudioBuf,
    sceneElapsedSec: visemeElapsedSec,
    sceneDurationSec,
    playbackRate: resolvedRate,
    liveVoiceEnergy: audioSync.muted ? 0 : (deterministicPhrase || timelineScrubState.active) ? null : getLiveVoiceEnergy(),
    emotion: visemeEmotion
  });
  const liveVoice = visemeState.voiceEnergy;
  let renderedPrimary = false;
  let renderedPureAnime2D = false;
  let renderedStage3D = false;

  if (clip?.videoEl && clip.videoEl.readyState >= 2) {
    if ((clip.isVeoHero || clip.isComfyLora) && mode === "anime_mappa" && animeMappaReady && animeMappaEngine) {
      animeMappaEngine.renderVideoClipWithSatsuei(
        clip.videoEl,
        scene.animeBlueprint,
        tSec,
        sceneElapsedSec,
        sceneDurationSec
      );
      ctx.drawImage(animeMappaEngine.domElement, 0, 0, canvas.width, canvas.height);
      renderedPureAnime2D = true;
    } else {
      drawCoverVideo(ctx, clip.videoEl, 0, 0, canvas.width, canvas.height);
    }
    renderedPrimary = true;
  } else {
    if (mode === "anime_mappa" && animeMappaReady && animeMappaEngine) {
      try {
        const bp = scene.animeBlueprint || {
          engine: "anime-mappa-2d",
          haikeiBg: scene.phase === "CLIMAX" ? "domain_void" : "shibuya_night",
          characterPose:
            scene.phase === "TAPI"
              ? "pose_shock_panic"
              : scene.phase === "CLIMAX"
                ? "pose_climax_domain"
                : scene.phase === "JADI"
                  ? "pose_explaining"
                  : "pose_default_smirk",
          shotLayout:
            scene.phase === "CLIMAX"
              ? "dramatic_closeup_domain"
              : scene.phase === "TAPI"
                ? "action_clash_diagonal"
                : "host_hero_alternating_cutaway",
          enableAlternatingCutaway: scene.phase !== "CLIMAX",
          cutawayStartSec: 2.55,
          transitionStyle: scene.phase === "HOOK" || scene.phase === "CLIMAX" ? "zoom_punch" : "whip_cut",
          cameraMotion2d:
            scene.phase === "TAPI"
              ? "dutch_shibuya_shake"
              : scene.phase === "CLIMAX"
                ? "crash_zoom_impact"
                : "slow_push_in",
          satsueiMood:
            scene.phase === "TAPI"
              ? "sukuna_crimson"
              : scene.phase === "CLIMAX"
                ? "hollow_purple"
                : "jjk_cursed_blue",
          auraColor: scene.phase === "TAPI" ? "#fb7185" : scene.phase === "CLIMAX" ? "#c084fc" : "#38bdf8",
          sakugaVfx2d:
            scene.phase === "TAPI"
              ? ["black_flash_2d", "manga_speed_lines_2d", "slash_smear_2d"]
              : scene.phase === "CLIMAX"
                ? ["domain_seal_2d", "cursed_flames_2d", "embers_petals_2d"]
                : ["rain_streaks_2d", "embers_petals_2d"],
          impactBeat: {
            enabled: scene.phase === "TAPI" || scene.phase === "CLIMAX",
            beatSynced: true,
            triggerProgress: 0.46,
            style: scene.phase === "TAPI" ? "black_flash" : "bw_manga_invert"
          },
          mangaSfxText: scene.phase === "TAPI" ? "ドォォン!!" : scene.phase === "CLIMAX" ? "領域展開!" : "ゴゴゴ...",
          satsueiGrade: {
            bloomStrength: scene.phase === "CLIMAX" ? 0.36 : 0.28,
            lightWrapStrength: 0.42,
            ambientHarmonization: 0.22,
            shadowCrush: 0.14,
            dofBlur: 0.28,
            contrast: 1.1,
            saturation: 1.14,
            chromaticPeak: 0.014
          }
        };
        const aKey = `anime2d::${currentScript.topic || ""}::${sceneIndex}::${scene.animeRenderVersion || 1}`;
        animeMappaEngine.renderFrame(bp, aKey, tSec, sceneElapsedSec, sceneDurationSec, liveVoice, {
          showCharacter: presenterState.visible,
          scene,
          visemeState,
          presenterState
        });
        ctx.drawImage(animeMappaEngine.domElement, 0, 0, canvas.width, canvas.height);
        renderedPrimary = true;
        renderedPureAnime2D = true;
      } catch (animeErr) {
        console.warn("Anime 2D MAPPA fallback:", animeErr);
        animeMappaReady = false;
      }
    }
    if (!renderedPrimary && stage3dReady && stage3d) {
      try {
        stage3d.renderFrame(scene, currentScript.topic || "", tSec, sceneElapsedSec, liveVoice, sceneDurationSec, visemeState);
        ctx.drawImage(stage3d.domElement, 0, 0, canvas.width, canvas.height);
        renderedStage3D = true;
        renderedPrimary = true;
      } catch (glErr) {
        console.warn("3D frame fallback to 2.5D:", glErr);
        stage3dReady = false;
      }
    }
  }

  // Aspect-safe logical 540x960 overlay coordinate mapping (supports 9:16, 1:1, and 16:9 without stretching!)
  const uiScale = Math.min(canvas.width / 540, canvas.height / 960);
  const uiOffsetX = (canvas.width - 540 * uiScale) * 0.5;
  const uiOffsetY = (canvas.height - 960 * uiScale) * 0.5;

  if (renderedPureAnime2D) {
    // Light bottom gradient only near subtitle zone so the anime stage stays crystal clear!
    const gradH = Math.round(175 * uiScale);
    const subGrad = ctx.createLinearGradient(0, canvas.height - gradH, 0, canvas.height);
    subGrad.addColorStop(0, "rgba(9, 10, 15, 0)");
    subGrad.addColorStop(1, "rgba(9, 10, 15, 0.62)");
    ctx.fillStyle = subGrad;
    ctx.fillRect(0, canvas.height - gradH, canvas.width, gradH);

    // Sharp minimal broadcast anime typography (NO rounded mobile-app pills & hidden during Impact Frames!)
    const isImpactNow = Boolean(animeMappaEngine && animeMappaEngine.lastImpactMode > 0.5);
    if (!isImpactNow) {
      drawBroadcastAnimeTitleCard(ctx, scene, sceneElapsedSec);
    }
    ctx.save();
    ctx.translate(uiOffsetX, uiOffsetY);
    ctx.scale(uiScale, uiScale);
    drawUntabiruSubtitles(ctx, scene);
    ctx.restore();
    drawSceneTransitionEffect(ctx, {
      canvasW: canvas.width,
      canvasH: canvas.height,
      transitionStyle: scene.transitionStyle || "cut",
      sceneElapsedSec,
      transitionDurationSec: Number.isFinite(Number(scene.transitionDurationSec)) ? Number(scene.transitionDurationSec) : 0.24,
      sceneIndex
    });
    return;
  }

  // Wrap all 2D overlays (2.5D fallback, meter, confetti, gradient, header, cards, MC, subtitles)
  // in aspect-safe logical 540x960 coordinates after WebGL / native video has been drawn 1:1.
  ctx.save();
  if (!renderedPrimary) {
    ctx.save();
    ctx.scale(canvas.width / 540, canvas.height / 960);
    renderToonVideoFrame(ctx, 540, 960, scene, tSec, sceneElapsedSec);
    ctx.restore();
  }
  ctx.translate(uiOffsetX, uiOffsetY);
  ctx.scale(uiScale, uiScale);

  if (renderedStage3D) {
    drawScienceMeter(ctx, scene.visual?.meter, scene.phase, tSec);
    if (scene.phase === "CLIMAX" || scene.visual?.fx?.includes("confetti")) {
      drawCelebrationConfetti(ctx, 540, tSec);
    }
  }

  // Light bottom gradient only near subtitle zone so the 3D stage stays crystal clear!
  const subGrad = ctx.createLinearGradient(0, 960 - 175, 0, 960);
  subGrad.addColorStop(0, "rgba(9, 10, 15, 0)");
  subGrad.addColorStop(1, "rgba(9, 10, 15, 0.62)");
  ctx.fillStyle = subGrad;
  ctx.fillRect(-uiOffsetX / uiScale, 960 - 175, canvas.width / uiScale, 175 + uiOffsetY / uiScale);

  // Classic 3D @untabiru5 / @dekodaid educational cards + rounded pills
  drawTopVideoHeader(ctx, scene);
  draw3dCalloutBadge(ctx, scene);
  drawDekodaHookCard(ctx, scene.visual, tSec, sceneElapsedSec);
  drawBelajarInfoPills(ctx, scene.visual, scene.phase, tSec);
  drawMilestoneStampBanner(ctx, scene.visual, scene, tSec, sceneElapsedSec);
  drawMaouVersusCard(ctx, scene.visual, tSec);
  ctx.restore();

  // Render Maou Virtual Presenter + Dynamic Focus Pointer in FULL viewport pixel coordinates
  // so left/right/bottom_center/PiP & 3D screen-projected focus pointer align identically on 9:16, 1:1 & 16:9!
  drawMcRajaIblisPresenter(ctx, scene, tSec, visemeState, {
    sceneIndex,
    presenterState,
    sceneElapsedSec,
    canvasW: canvas.width,
    canvasH: canvas.height,
    focusScreenPoint: renderedStage3D ? stage3d?.getActiveFocusScreenPoint?.() || null : null
  });

  // Draw SELAMAT stamp & subtitles cleanly on top in aspect-safe logical 540x960 space!
  ctx.save();
  ctx.translate(uiOffsetX, uiOffsetY);
  ctx.scale(uiScale, uiScale);
  drawSelamatStamp(ctx, scene, tSec);
  drawUntabiruSubtitles(ctx, scene);
  ctx.restore();

  // Unified Sprint 3 Scene Transition Overlay (works across 9:16, 1:1 & 16:9 in preview & MP4 export!)
  drawSceneTransitionEffect(ctx, {
    canvasW: canvas.width,
    canvasH: canvas.height,
    transitionStyle: scene.transitionStyle || "cut",
    sceneElapsedSec,
    transitionDurationSec: Number.isFinite(Number(scene.transitionDurationSec)) ? Number(scene.transitionDurationSec) : 0.24,
    sceneIndex
  });
}

let isOfflineExporting = false;

function startRenderLoop() {
  function frame(now) {
    try {
      if (!isOfflineExporting) {
        if (timelineScrubState.active && !isPlaying && currentScript?.scenes?.length) {
          const idx = Math.max(0, Math.min(currentScript.scenes.length - 1, timelineScrubState.sceneIndex));
          const entry = sceneAudioBuffers.get(idx);
          renderCompositeFrame({
            sceneIndex: idx,
            tSec: timelineScrubState.playheadSec,
            sceneElapsedSec: timelineScrubState.sceneElapsedSec,
            sceneDurationSec: timelineScrubState.sceneDurationSec,
            deterministicPhrase: true,
            sceneAudioBuffer: entry?.buffer || null,
            audioPlaybackRate: entry?.playbackRate || 1.0
          });
        } else {
          const tSec = now / 1000;
          const sceneElapsedSec = Math.max(0, (now - sceneEnterTimestamp) / 1000);
          const audioBufEntry = sceneAudioBuffers.get(activeSceneIndex);
          const activeSc = currentScript?.scenes?.[activeSceneIndex];
          const sceneDurationSec = activeSc ? resolveSceneDurationSec(activeSc, audioBufEntry) : 4.6;
          if (isPlaying && currentScript?.scenes?.length) {
            timelineEditor?.syncLivePlayback(activeSceneIndex, sceneElapsedSec);
          }
          renderCompositeFrame({
            sceneIndex: activeSceneIndex,
            tSec,
            sceneElapsedSec,
            sceneDurationSec,
            deterministicPhrase: false
          });
        }
      }
    } catch (err) {
      console.error("Render frame error:", err);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// ============================================================================
// EXPORT / DOWNLOAD VIDEO (Deterministic H.264/AAC MP4 + Multi-Aspect-Ratio + MediaRecorder Fallback)
// ============================================================================
async function exportFullVideo() {
  if (!currentScript?.scenes?.length) return;
  unlockAudioContextSync();
  stopPlayback();
  exportVideoBtn.disabled = true;
  exportProgressBox.classList.remove("hidden");
  exportProgressFill.style.width = "8%";
  exportProgressText.textContent = "1/3: Memastikan animasi & audio siap...";

  const [targetW, targetH] = (exportQualitySelect?.value || "720x1280").split("x").map(Number);
  const safeName = (currentScript.topic || "maou_edu")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_");
  const prevCanvasW = canvas.width;
  const prevCanvasH = canvas.height;
  const prevStageW = stage3d?.width || prevCanvasW;
  const prevStageH = stage3d?.height || prevCanvasH;

  try {
    const activeMode = getSelectedRenderMode();
    if (activeMode === "anime_mappa" && currentScript.scenes.some((s) => !s.animeBlueprint)) {
      exportProgressText.textContent = "1/3: Studio MAPPA menyusun animasi Anime 2D...";
      await renderScenesWithAnimeMappa();
    }
    if (activeMode === "anime_mappa" && animeMappaEngine) {
      exportProgressText.textContent = "1/3: Memastikan semua Haikei, Cel Karakter & Genga SVG terdekode...";
      await animeMappaEngine.ensureAssetsReady(
        currentScript.scenes.map((s) => s.animeBlueprint).filter(Boolean)
      );
    }
    if (activeMode !== "anime_mappa" && stage3dReady && stage3d) {
      exportProgressText.textContent = "1/3: Memastikan aset model 3D (.glb) siap & tercache...";
      await stage3d.ensureAssetsReady(currentScript.scenes);
    }

    await ensureAllScenesConsistentAudio({
      interRequestDelayMs: 1050,
      resetBeforeBatch: true,
      onStatus: (idx, total, msg) => {
        exportProgressFill.style.width = `${10 + Math.round(((idx + 1) / Math.max(1, total)) * 24)}%`;
        exportProgressText.textContent = `1/3: ${msg}`;
      }
    });

    const sceneTimings = currentScript.scenes.map((sc, i) => {
      const entry = sceneAudioBuffers.get(i);
      const sync = normalizeAudioSync(sc.audioSync);
      const effRate = (entry?.playbackRate || 1.0) * sync.playbackRate;
      return {
        sceneIndex: i,
        audioBuffer: entry?.buffer || null,
        playbackRate: effRate,
        audioOffsetSec: sync.offsetSec,
        volume: sync.volume,
        muted: sync.muted,
        durationSec: resolveSceneDurationSec(sc, entry)
      };
    });

    // Try Deterministic Frame-by-Frame H.264/AAC MP4 Encoder first (ZERO dropped frames & ZERO blank frames!)
    isOfflineExporting = true;
    const prevAnimeW = animeMappaEngine?.width || 720;
    const prevAnimeH = animeMappaEngine?.height || 1280;
    if (targetW && targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      if (activeMode !== "anime_mappa" && stage3d) {
        stage3d.resize(targetW, targetH);
      }
    }
    let mp4Result = { ok: false, fallbackRequired: true };
    try {
      if (activeMode === "anime_mappa" && animeMappaEngine && targetW && targetH) {
        animeMappaEngine.resize(targetW, targetH);
      }
      mp4Result = await exportDeterministicMp4Video({
        canvas,
        sceneTimings,
        fps: 30,
        width: targetW || 720,
        height: targetH || 1280,
        includeBgm: Boolean(toggleBgm?.checked),
        renderAtTime: async ({ sceneIndex, tSec, sceneElapsedSec, sceneDurationSec }) => {
          activeSceneIndex = sceneIndex;
          const clip = sceneVideoClips.get(sceneIndex);
          if (clip?.videoEl && clip.videoEl.readyState >= 1 && Number.isFinite(clip.videoEl.duration) && clip.videoEl.duration > 0.05) {
            const targetVidT = sceneElapsedSec % clip.videoEl.duration;
            if (Math.abs((clip.videoEl.currentTime || 0) - targetVidT) > 0.015) {
              await new Promise((resolve) => {
                let done = false;
                const finish = () => {
                  if (done) return;
                  done = true;
                  clip.videoEl.removeEventListener("seeked", finish);
                  resolve();
                };
                clip.videoEl.addEventListener("seeked", finish, { once: true });
                setTimeout(finish, 320);
                try {
                  clip.videoEl.currentTime = targetVidT;
                } catch {
                  finish();
                }
              });
            }
          }
          const curTiming = sceneTimings[sceneIndex] || null;
          renderCompositeFrame({
            sceneIndex,
            tSec,
            sceneElapsedSec,
            sceneDurationSec,
            deterministicPhrase: true,
            sceneAudioBuffer: curTiming?.audioBuffer || null,
            audioPlaybackRate: curTiming?.playbackRate || 1.0
          });
        },
        onProgress: (pct, msg) => {
          exportProgressFill.style.width = `${pct}%`;
          exportProgressText.textContent = msg;
        }
      });
    } catch (encErr) {
      console.warn("WebCodecs MP4 encoder fallback to MediaRecorder:", encErr);
      mp4Result = { ok: false, fallbackRequired: true };
    } finally {
      if (animeMappaEngine) animeMappaEngine.resize(prevAnimeW, prevAnimeH);
      isOfflineExporting = false;
    }

    if (mp4Result.ok && mp4Result.blob) {
      const url = URL.createObjectURL(mp4Result.blob);
      const a = document.createElement("a");
      a.href = url;
      const modeSlug = activeMode === "anime_mappa" ? "anime_mappa_2d" : "edukasi_3d";
      a.download = `${safeName}_${modeSlug}_${mp4Result.width}x${mp4Result.height}.mp4`;
      a.click();
      exportProgressFill.style.width = "100%";
      exportProgressText.textContent = `✅ Video MP4 HD selesai (${mp4Result.frames} frame • ${mp4Result.width}×${mp4Result.height} • ${mp4Result.aspectRatio || "HD"} • Peak Audio ${mp4Result.maxAudioPeak ?? "-"})!`;
      if (!promptWorkflow.isRunning) {
        promptWorkflow.completeStage(
          "export",
          `MP4 HD didownload (${mp4Result.width}×${mp4Result.height} • ${mp4Result.frames} frame)`,
          "MP4 Siap"
        );
      }
      return {
        downloaded: true,
        width: mp4Result.width,
        height: mp4Result.height,
        aspectRatio: mp4Result.aspectRatio,
        frames: mp4Result.frames,
        avSyncDeltaMs: mp4Result.avSyncDeltaMs,
        maxAudioPeak: mp4Result.maxAudioPeak,
        blankFramesPrevented: mp4Result.blankFramesPrevented
      };
    }

    // Fallback: Real-Time High-Bitrate MediaRecorder
    const actx = getAudioContext();
    const audioDest = actx.createMediaStreamDestination();
    const canvasStream = canvas.captureStream(30);
    const combinedStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...audioDest.stream.getAudioTracks()
    ]);

    const mimeCandidates = [
      "video/mp4;codecs=avc1,mp4a.40.2",
      "video/mp4",
      "video/webm;codecs=vp9,opus",
      "video/webm"
    ];
    const selectedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "video/webm";
    const ext = selectedMime.includes("mp4") ? "mp4" : "webm";

    const recorder = new MediaRecorder(combinedStream, {
      mimeType: selectedMime,
      videoBitsPerSecond: 8000000
    });

    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const donePromise = new Promise((resolve) => {
      recorder.onstop = resolve;
    });

    recorder.start(200);
    stopPlayback();
    const exportRunId = playbackRunId;
    isPlaying = true;
    startBgm(audioDest);

    for (let i = 0; i < currentScript.scenes.length; i++) {
      if (!isPlaying || exportRunId !== playbackRunId) break;
      activeSceneIndex = i;
      updateActiveSceneUI();
      exportProgressFill.style.width = `${40 + Math.round(((i + 1) / currentScript.scenes.length) * 60)}%`;
      exportProgressText.textContent = `2/2: Merender Video HD Scene ${i + 1} / ${currentScript.scenes.length}...`;
      await playSceneAudioAndWait(i, audioDest, exportRunId);
    }

    stopPlayback();
    recorder.stop();
    await donePromise;

    const blob = new Blob(chunks, { type: selectedMime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeName}_raja_iblis.${ext}`;
    a.click();

    exportProgressFill.style.width = "100%";
    exportProgressText.textContent = `✅ Video selesai di-download (${a.download})!`;
    return { downloaded: true, width: canvas.width, height: canvas.height, frames: "MediaRecorder" };
  } catch (e) {
    alert("Gagal render video: " + e.message);
    return { downloaded: false, error: e.message };
  } finally {
    if (canvas.width !== prevCanvasW || canvas.height !== prevCanvasH) {
      canvas.width = prevCanvasW;
      canvas.height = prevCanvasH;
    }
    if (stage3d && (stage3d.width !== prevStageW || stage3d.height !== prevStageH)) {
      stage3d.resize(prevStageW, prevStageH);
    }
    if (currentScript?.scenes?.length) {
      renderCompositeFrame({ sceneIndex: activeSceneIndex });
    }
    isOfflineExporting = false;
    exportVideoBtn.disabled = false;
  }
}

// ============================================================================
// INIT & EVENTS
// ============================================================================
async function initStudio() {
  try {
    const cfgResp = await fetch("/api/config");
    serverConfig = await cfgResp.json();
    const anchorBadge = document.getElementById("charAnchorDebugBadge");
    if (anchorBadge) {
      const okAnchor = Boolean(serverConfig?.styleAnchors?.mcDefault);
      anchorBadge.textContent = okAnchor
        ? "Character Anchor: mc_default.jpg (ACTIVE)"
        : "Character Anchor: mc_default.jpg (FALLBACK)";
      anchorBadge.style.borderColor = okAnchor ? "rgba(16,185,129,0.55)" : "rgba(245,158,11,0.55)";
      anchorBadge.style.color = okAnchor ? "#6ee7b7" : "#fde68a";
    }
    if (veoHeroToggleWrap) {
      veoHeroToggleWrap.classList.toggle("hidden", !serverConfig.enableVeoHeroShots);
    }
    const keys = getLocalKeys();
    const voiceModeEl = document.getElementById("voiceModeSelect");
    const elSection = document.getElementById("elevenlabsVoiceSection");
    const trainerBox = document.getElementById("voiceTrainerBox");
    if (voiceModeEl) voiceModeEl.value = keys.voiceMode;
    if (elSection) elSection.classList.toggle("hidden", keys.voiceProvider !== "elevenlabs");
    if (trainerBox) trainerBox.classList.toggle("hidden", keys.voiceProvider !== "gemini_free");

    const voiceInputEl = document.getElementById("elevenlabsVoiceIdInput");
    const voicePresetEl = document.getElementById("elevenlabsVoicePreset");
    if (voiceInputEl) voiceInputEl.value = keys.elevenlabsVoiceId;
    if (voicePresetEl) {
      const hasPreset = Array.from(voicePresetEl.options).some(
        (o) => o.value && o.value !== "__custom__" && o.value === keys.elevenlabsVoiceId
      );
      voicePresetEl.value = hasPreset ? keys.elevenlabsVoiceId : "__custom__";
      if (voiceInputEl) voiceInputEl.classList.toggle("hidden", hasPreset);
    }
    const elKeyEl = document.getElementById("elevenlabsApiKeyInput");
    if (elKeyEl) elKeyEl.value = keys.elevenlabsApiKey;
    const aiProvEl = document.getElementById("aiProviderSelect");
    if (aiProvEl) aiProvEl.value = keys.aiProvider || "auto";
    const sumModelEl = document.getElementById("sumopodModelSelect");
    if (sumModelEl) sumModelEl.value = keys.sumopodModel || "auto";
    const sumKeyEl = document.getElementById("sumopodApiKeyInput");
    if (sumKeyEl) sumKeyEl.value = keys.sumopodApiKey;
    document.getElementById("geminiApiKeyInput").value = keys.geminiApiKey;
    const pinInp = document.getElementById("appAccessPinInput");
    if (pinInp) pinInp.value = keys.accessPin;
    const brainPinInp = document.getElementById("brainAccessPinInput");
    if (brainPinInp) brainPinInp.value = keys.accessPin;

    if (serverConfig.geminiCatalog) {
      populateGeminiModelsUI(serverConfig.geminiCatalog);
    }
    if (serverConfig.trainedScriptSummary) {
      renderScriptTrainerUI(serverConfig.trainedScriptSummary);
    }
    if (serverConfig.hasGeminiEnvKey || keys.geminiApiKey || serverConfig.hasSumopodEnvKey || keys.sumopodApiKey) {
      syncLiveGeminiModels(true);
    }

    if (serverConfig.gpuWorker) {
      gpuWorkerState = {
        online: Boolean(serverConfig.gpuWorker.online),
        worker: serverConfig.gpuWorker,
        checkpoints: serverConfig.gpuWorker.checkpoints || [],
        loras: serverConfig.gpuWorker.loras || [],
        motionLoras: serverConfig.gpuWorker.motionLoras || []
      };
      if (serverConfig.gpuWorker.online && serverConfig.gpuWorker.tunnelUrl) {
        localStorage.setItem("maou_comfy_url", serverConfig.gpuWorker.tunnelUrl);
      }
      renderGpuWorkerHud(gpuWorkerState);
    }

    const autoLoraCb = document.getElementById("toggleAutoComfyLora");
    if (autoLoraCb) {
      autoLoraCb.checked = localStorage.getItem("maou_comfy_auto") === "true";
    }
    const scopeSel = document.getElementById("comfyLoraScopeSelect");
    if (scopeSel) {
      scopeSel.value = localStorage.getItem("maou_comfy_scope") || "hook_climax";
    }
    const strInp = document.getElementById("comfyLoraStrengthInput");
    const strVal = document.getElementById("comfyLoraStrengthVal");
    if (strInp) strInp.value = String(keys.comfyLoraStrength || 0.72);
    if (strVal) strVal.textContent = String(keys.comfyLoraStrength || 0.72);
    const charLockCb = document.getElementById("toggleComfyCharLock");
    if (charLockCb) charLockCb.checked = keys.comfyCharLock;
    const kUserInp = document.getElementById("kaggleUsernameInput");
    if (kUserInp) kUserInp.value = keys.kaggleUsername;
    const kKeyInp = document.getElementById("kaggleKeyInput");
    if (kKeyInp) kKeyInp.value = keys.kaggleKey;
    const kSlugInp = document.getElementById("kaggleSlugInput");
    if (kSlugInp) kSlugInp.value = keys.kaggleSlug;
    const kAuthHint = document.getElementById("kaggleAuthHint");
    if (kAuthHint && serverConfig.hasKaggleEnvAuth) {
      kAuthHint.textContent = `✅ Kredensial Kaggle aktif dari Env Server (${serverConfig.defaultKaggleUsername || "siap"}) — bisa juga diganti di sini.`;
    }

    const cachedManual = localStorage.getItem("maou_comfy_url") || "";
    refreshGpuWorkerStatus({
      comfyUrlOverride: serverConfig?.gpuWorker?.online ? "" : cachedManual,
      quick: false
    }).then((st) => {
      const rc = st?.remoteControl || {};
      const bStat = String(rc.batchStatus || "").toLowerCase();
      if (!st?.online && (bStat === "pushing" || bStat === "queued" || bStat === "running")) {
        scheduleRemoteGpuPoll(true);
      } else if (rc.desiredState === "stop" || bStat === "stopping") {
        scheduleRemoteGpuPoll(false);
      }
    });

    updateVoiceStatusUI(keys);
  } catch { }

  try {
    animeMappaEngine = new MaouAnimeMappaEngine(720, 1280);
    animeMappaReady = true;
  } catch (err) {
    console.warn("Anime 2D MAPPA unavailable:", err);
    animeMappaReady = false;
  }

  try {
    const { Maou3DStage } = await import("/scene3d.js");
    stage3d = new Maou3DStage(canvas.width, canvas.height);
    if (typeof stage3d.applyEngineUpgrades === "function") {
      stage3d.applyEngineUpgrades(getSavedEngine3dUpgrades());
    }
    stage3dReady = true;
  } catch (err) {
    console.warn("WebGL 3D unavailable, using 2.5D toon fallback:", err);
    stage3dReady = false;
  }

  // Migrate any legacy saved cinema_3d mode cleanly to Pure 2D Studio MAPPA Anime
  syncRenderModeUI(localStorage.getItem("maou_render_mode") || "anime_mappa");
  if (renderModeGroup) {
    renderModeGroup.addEventListener("change", async (e) => {
      if (e.target?.name !== "renderMode") return;
      const nextMode = e.target.value;
      syncRenderModeUI(nextMode);
      sceneEnterTimestamp = performance.now();
      if (!currentScript?.scenes?.length) return;
      if (nextMode === "anime_mappa" && currentScript.scenes.some((s) => !s.animeBlueprint)) {
        await renderScenesWithAnimeMappa();
      } else if (nextMode === "classic_3d") {
        aiEngineBadge.textContent = `🧱 3D Edukasi Klasik (${currentScript.scenes.length} Scene)`;
      }
    });
  }

  startRenderLoop();
  renderWorkflowUI(promptWorkflow.getSnapshot());
  fetchDirectorBrain();

  setInterval(() => {
    if (document.hidden) return;
    refreshGpuWorkerStatus({ quick: true });
  }, 45000);

  // Always start with an empty prompt column ready for user input
  simplePromptInput.value = "";
  videoTitleDisplay.textContent = "MaouEdu 9:16 Stage — Siap Prompt Baru";
  aiEngineBadge.textContent = "Siap • Ketik Prompt";
  sceneCounterDisplay.textContent = "Menunggu topikmu";
  renderResearchBox(null);
}

autoBuildVideoBtn.addEventListener("click", () => {
  runAutonomousPromptBuild(simplePromptInput.value.trim(), true);
});

simplePromptInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    runAutonomousPromptBuild(simplePromptInput.value.trim(), true);
  }
});

analyzeTiktokBtn.addEventListener("click", async () => {
  const url = tiktokUrlInput.value.trim();
  if (!url) return;
  analyzeTiktokBtn.disabled = true;
  analyzeTiktokBtn.textContent = "⏳...";
  try {
    const resp = await fetch("/api/analyze-tiktok", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url })
    });
    const data = await resp.json();
    if (data.error) throw new Error(data.error);
    showTikTokAnalysis(data);
    if (data.title) {
      simplePromptInput.value = `bikin vid tentang ${data.title.replace(/#\S+/g, "").trim()}`;
    }
  } catch (e) {
    alert("Gagal bedah link TikTok: " + e.message);
  } finally {
    analyzeTiktokBtn.disabled = false;
    analyzeTiktokBtn.textContent = "Bedah";
  }
});

playFullVideoBtn.addEventListener("click", () => {
  timelineScrubState.active = false;
  if (isPlaying) stopPlayback();
  else playFullVideo();
});

playSceneBtn.addEventListener("click", () => {
  timelineScrubState.active = false;
  playSingleScene(activeSceneIndex);
});

prevSceneBtn.addEventListener("click", () => {
  if (!currentScript?.scenes?.length) return;
  stopPlayback();
  activeSceneIndex = (activeSceneIndex - 1 + currentScript.scenes.length) % currentScript.scenes.length;
  activePhraseIndex = 0;
  updateActiveSceneUI();
});

nextSceneBtn.addEventListener("click", () => {
  if (!currentScript?.scenes?.length) return;
  stopPlayback();
  activeSceneIndex = (activeSceneIndex + 1) % currentScript.scenes.length;
  activePhraseIndex = 0;
  updateActiveSceneUI();
});

addSceneBtn.addEventListener("click", () => {
  if (!currentScript?.scenes) return;
  const nextNum = currentScript.scenes.length + 1;
  currentScript.scenes.push({
    sceneNumber: nextNum,
    phase: "JADI",
    mcPose: "explaining",
    mcPlacement: "presenter-left",
    componentLabel: `TAHAP TAMBAHAN #${nextNum}`,
    narration: "[JADI] pasang komponen tambahan ini supaya kinerjanya makin [stabil]!",
    subtitlePhrases: parseSubtitlePhrasesClient(
      "[JADI] pasang komponen tambahan ini supaya kinerjanya makin [stabil]!"
    ),
    sfx: "pop"
  });
  activeSceneIndex = currentScript.scenes.length - 1;
  renderSceneList();
  updateActiveSceneUI();
});

if (renderGeminiCinemaBtn) {
  renderGeminiCinemaBtn.addEventListener("click", async () => {
    if (!currentScript?.scenes?.length) {
      alert("Ketik topik dan buat video dulu di kolom atas, lalu klik Render Animasi.");
      return;
    }
    await renderScenesForActiveMode();
  });
}

if (criticRefineBtn) {
  criticRefineBtn.addEventListener("click", async () => {
    await runGeminiVisualCritic(activeSceneIndex);
  });
}

exportVideoBtn.addEventListener("click", exportFullVideo);

// Modals
const settingsModal = document.getElementById("settingsModal");
const characterModal = document.getElementById("characterModal");

document.getElementById("openSettingsBtn").addEventListener("click", () => {
  settingsModal.classList.remove("hidden");
});
document.getElementById("closeSettingsBtn").addEventListener("click", () => {
  settingsModal.classList.add("hidden");
});
document.getElementById("cancelSettingsBtn").addEventListener("click", () => {
  settingsModal.classList.add("hidden");
});

document.getElementById("openCharacterBibleBtn").addEventListener("click", () => {
  characterModal.classList.remove("hidden");
});
document.getElementById("closeCharacterBtn").addEventListener("click", () => {
  characterModal.classList.add("hidden");
});

openWorkflowBtn?.addEventListener("click", () => openWorkflowModal());
openWorkflowMapBtn?.addEventListener("click", () => openWorkflowModal());
document.getElementById("closeWorkflowBtn")?.addEventListener("click", () => {
  workflowModal?.classList.add("hidden");
});
document.getElementById("closeWorkflowFooterBtn")?.addEventListener("click", () => {
  workflowModal?.classList.add("hidden");
});
workflowModal?.addEventListener("click", (e) => {
  if (e.target === workflowModal) workflowModal.classList.add("hidden");
});

const voicePresetSelect = document.getElementById("elevenlabsVoicePreset");
if (voicePresetSelect) {
  voicePresetSelect.addEventListener("change", () => {
    const inp = document.getElementById("elevenlabsVoiceIdInput");
    if (voicePresetSelect.value === "__custom__") {
      inp.classList.remove("hidden");
      inp.focus();
    } else if (voicePresetSelect.value) {
      inp.value = voicePresetSelect.value;
      inp.classList.add("hidden");
    }
  });
}

const voiceModeSelect = document.getElementById("voiceModeSelect");
if (voiceModeSelect) {
  voiceModeSelect.addEventListener("change", () => {
    const isEl = voiceModeSelect.value === "elevenlabs";
    const isFree = voiceModeSelect.value.startsWith("free:");
    document.getElementById("elevenlabsVoiceSection")?.classList.toggle("hidden", !isEl);
    document.getElementById("voiceTrainerBox")?.classList.toggle("hidden", !isFree);
  });
}

let voiceTrainSampleDataUrl = "";
document.getElementById("voiceTrainSampleInput")?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  const lbl = document.getElementById("voiceTrainSampleName");
  if (!file) {
    voiceTrainSampleDataUrl = "";
    if (lbl) lbl.textContent = "Opsional: pakai contoh audio ElevenLabs";
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    voiceTrainSampleDataUrl = String(reader.result || "");
    if (lbl) lbl.textContent = `✅ ${file.name}`;
  };
  reader.readAsDataURL(file);
});

document.getElementById("resetTrainedVoiceBtn")?.addEventListener("click", () => {
  localStorage.removeItem("maou_trained_voice_profile");
  const statusBox = document.getElementById("voiceTrainStatusBox");
  if (statusBox) statusBox.textContent = "↺ Direset ke profil terlatih bawaan (Algenib + Broadcast DSP ~91%).";
  sceneAudioBuffers.clear();
  updateVoiceStatusUI();
});

document.getElementById("trainVoiceBtn")?.addEventListener("click", async () => {
  const btn = document.getElementById("trainVoiceBtn");
  const statusBox = document.getElementById("voiceTrainStatusBox");
  const player = document.getElementById("voiceTrainPreviewAudio");
  const desc = document.getElementById("voiceTrainDescInput")?.value.trim() || "";
  const modeVal = document.getElementById("voiceModeSelect")?.value || "free:maou_overlord";
  const presetId = modeVal.startsWith("free:") ? modeVal.replace(/^free:/, "") : "maou_overlord";

  if (btn) {
    btn.disabled = true;
    btn.textContent = "⏳ Melatih & Mengkalibrasi DSP...";
  }
  if (statusBox) statusBox.textContent = "Menganalisa karakter vokal, pitch F0 (Hz), & merender preview...";

  try {
    const keys = getLocalKeys();
    const resp = await fetch("/api/voice-train", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        referenceAudioDataUrl: voiceTrainSampleDataUrl,
        targetDescription: desc,
        presetId,
        geminiApiKey: keys.geminiApiKey
      })
    });
    const data = await resp.json();
    if (!resp.ok || data.error) throw new Error(data.error || "Gagal melatih suara gratis.");

    if (data.trainedProfile) {
      localStorage.setItem("maou_trained_voice_profile", JSON.stringify(data.trainedProfile));
      localStorage.setItem("maou_voice_mode", `free:${presetId}`);
      if (voiceModeSelect) voiceModeSelect.value = `free:${presetId}`;
    }
    sceneAudioBuffers.clear();
    updateVoiceStatusUI();

    if (player && data.previewAudioBase64) {
      player.src = `data:${data.previewMimeType || "audio/wav"};base64,${data.previewAudioBase64}`;
      player.classList.remove("hidden");
      player.play().catch(() => {});
    }
    if (statusBox) {
      const tp = data.trainedProfile || {};
      const ac = data.acoustics || {};
      statusBox.innerHTML = `✅ <strong>Terlatih (~${tp.estimatedMatchPct || 91}% Match)</strong> • Base: <code>${tp.geminiVoiceName || "Algenib"}</code> • Pitch F0: <code>${ac.medianF0Hz || "-"} Hz</code> • Loudness: <code>${ac.rmsDb || "-"} dB</code><br/>${escapeHtml(tp.targetAnalysisSummary || tp.criticFeedback || "")}`;
    }
  } catch (err) {
    if (statusBox) statusBox.textContent = `⚠️ Gagal melatih suara: ${err.message}`;
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "🎓 Latih & Tes Dengarkan Suara";
    }
  }
});

document.getElementById("syncGeminiModelsBtn")?.addEventListener("click", () => {
  syncLiveGeminiModels(false);
});

document.getElementById("syncSumopodModelsBtn")?.addEventListener("click", () => {
  syncLiveGeminiModels(false);
});

document.getElementById("trainScriptAiBtn")?.addEventListener("click", async () => {
  const btn = document.getElementById("trainScriptAiBtn");
  const statusBox = document.getElementById("scriptTrainStatusBox");
  const focusInput = document.getElementById("scriptTrainFocusInput");
  const keys = getLocalKeys();
  const typedSumKey = document.getElementById("sumopodApiKeyInput")?.value.trim() || keys.sumopodApiKey;
  const typedSumModel = document.getElementById("sumopodModelSelect")?.value || keys.sumopodModel;
  const typedGemKey = document.getElementById("geminiApiKeyInput")?.value.trim() || keys.geminiApiKey;

  if (btn) {
    btn.disabled = true;
    btn.textContent = "⏳ Mendistilasi DeepSeek V4.1 → AI Gratis...";
  }
  if (statusBox) {
    statusBox.textContent =
      "Menyerap aturan Naskah Anime, Dialog Sarkas Raja Iblis & Coding Pipeline 2D/3D dari Sumopod, lalu menguji AI Gratis Gemini...";
  }

  try {
    const resp = await fetch("/api/script-train", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sumopodApiKey: typedSumKey,
        sumopodModel: typedSumModel === "auto" ? "" : typedSumModel,
        geminiApiKey: typedGemKey,
        extraFocus: focusInput?.value.trim() || ""
      })
    });
    const data = await resp.json();
    if (data?.summary) renderScriptTrainerUI(data.summary);

    if (!data?.ok) {
      if (statusBox) statusBox.textContent = `⚠️ ${data?.error || "Gagal melatih AI Gratis dari Sumopod."}`;
      return;
    }

    const ev = data.studentEvaluation;
    const evalMsg = ev?.ok
      ? ` • Tes AI Gratis (${ev.studentModel}): skor ${ev.score}% ("${String(ev.sampleHook || "").slice(0, 95)}...")`
      : "";
    if (statusBox) {
      statusBox.textContent = `✅ Selesai dalam ${(Number(data.teacherElapsedMs || 0) / 1000).toFixed(1)}d! Guru: ${data.teacherModel} → tersimpan ${data.summary?.goldenExemplarCount || 0} contoh emas naskah & ${data.summary?.directorExemplarCount || 0} blueprint animasi${evalMsg}`;
    }
  } catch (err) {
    if (statusBox) statusBox.textContent = `⚠️ Error pelatihan: ${err.message}`;
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "🎓 Latih AI Gratis dari Sumopod Sekarang";
    }
  }
});

document.getElementById("gpuStatusPill")?.addEventListener("click", () => {
  const card = document.getElementById("gpuQuotaCard");
  const det = document.getElementById("gpuQuickControlsDetails");
  if (det) det.open = true;
  card?.scrollIntoView({ behavior: "smooth", block: "center" });
});

document.getElementById("toggleAutoComfyLora")?.addEventListener("change", (e) => {
  localStorage.setItem("maou_comfy_auto", e.target.checked ? "true" : "false");
});

document.getElementById("comfyLoraScopeSelect")?.addEventListener("change", (e) => {
  localStorage.setItem("maou_comfy_scope", e.target.value || "hook_climax");
});

document.getElementById("quickComfyLoraSelect")?.addEventListener("change", (e) => {
  const val = e.target.value || "auto";
  localStorage.setItem("maou_comfy_lora", val);
  const sSel = document.getElementById("comfyLoraSelect");
  if (sSel) sSel.value = val;
});

document.getElementById("comfyLoraStrengthInput")?.addEventListener("input", (e) => {
  const val = e.target.value || "0.72";
  const lbl = document.getElementById("comfyLoraStrengthVal");
  if (lbl) lbl.textContent = val;
});

document.getElementById("quickConnectGpuBtn")?.addEventListener("click", async () => {
  const btn = document.getElementById("quickConnectGpuBtn");
  const url = document.getElementById("quickComfyUrlInput")?.value.trim() || "";
  if (btn) {
    btn.disabled = true;
    btn.textContent = "⏳...";
  }
  try {
    const st = await refreshGpuWorkerStatus({
      comfyUrlOverride: url,
      quick: false,
      registerManual: Boolean(url)
    });
    if (!st?.online && url) {
      alert(st?.error || "Gagal tersambung ke URL tersebut. Pastikan Sel 4 Kaggle/Colab sedang berjalan.");
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "🔌 Cek";
    }
  }
});

document.getElementById("testComfyGpuBtn")?.addEventListener("click", async () => {
  const btn = document.getElementById("testComfyGpuBtn");
  const url = document.getElementById("comfyUrlInput")?.value.trim() || "";
  if (btn) {
    btn.disabled = true;
    btn.textContent = "⏳...";
  }
  try {
    await refreshGpuWorkerStatus({
      comfyUrlOverride: url,
      quick: false,
      registerManual: Boolean(url)
    });
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "🔄 Scan";
    }
  }
});

document.getElementById("remoteStartGpuBtn")?.addEventListener("click", async () => {
  const btn = document.getElementById("remoteStartGpuBtn");
  const rcHint = document.getElementById("remoteGpuControlHint");
  const keys = getLocalKeys();

  if (btn) {
    btn.disabled = true;
    btn.textContent = "⏳ Menyalakan Kaggle...";
  }
  if (rcHint) rcHint.textContent = "Mengirim perintah jalankan Batch GPU ke Kaggle API...";

  try {
    const resp = await fetch("/api/comfy-lora", {
      method: "POST",
      headers: buildDirectorHeaders(),
      body: JSON.stringify({
        action: "remote_start",
        kaggleUsername: keys.kaggleUsername,
        kaggleKey: keys.kaggleKey,
        kaggleSlug: keys.kaggleSlug,
        webBaseUrl: window.location.origin
      })
    });
    const data = await resp.json();
    if (resp.status === 401) {
      if (rcHint) {
        rcHint.innerHTML = `<span style="color:#fde68a;">🔒 Isi <strong>App Access PIN</strong> di ⚙️ API &amp; Voice untuk mengontrol GPU dari web.</span>`;
      }
      settingsModal?.classList.remove("hidden");
      document.getElementById("appAccessPinInput")?.focus();
      return;
    }
    if (!resp.ok || !data?.ok) {
      if (data?.needKaggleCredentials) {
        if (rcHint) {
          rcHint.innerHTML = `<span style="color:#fde68a;">🔑 Isi dulu Username &amp; Token Kaggle di <strong>⚙️ API &amp; Voice → Server GPU Kaggle</strong>!</span>`;
        }
        settingsModal?.classList.remove("hidden");
        document.getElementById("kaggleUsernameInput")?.focus();
        return;
      }
      throw new Error(data?.error || "Gagal menyalakan Kaggle GPU dari web.");
    }
    gpuWorkerState = {
      ...gpuWorkerState,
      online: false,
      remoteControl: data.remoteControl || gpuWorkerState.remoteControl,
      worker: data.worker || gpuWorkerState.worker
    };
    renderGpuWorkerHud(gpuWorkerState);
    if (rcHint) rcHint.textContent = data.message || "Batch Kaggle dimulai — tunggu ~5–12 menit hingga Online.";
    scheduleRemoteGpuPoll(true);
  } catch (err) {
    if (rcHint) rcHint.innerHTML = `<span style="color:#fca5a5;">⚠️ ${escapeHtml(err.message)}</span>`;
  } finally {
    if (btn) btn.disabled = false;
  }
});

document.getElementById("remoteStopGpuBtn")?.addEventListener("click", async () => {
  const btn = document.getElementById("remoteStopGpuBtn");
  const rcHint = document.getElementById("remoteGpuControlHint");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "⏳ Mematikan...";
  }
  try {
    const resp = await fetch("/api/comfy-lora", {
      method: "POST",
      headers: buildDirectorHeaders(),
      body: JSON.stringify({ action: "remote_stop" })
    });
    const data = await resp.json();
    if (resp.status === 401) {
      if (rcHint) {
        rcHint.innerHTML = `<span style="color:#fde68a;">🔒 Isi <strong>App Access PIN</strong> di ⚙️ API &amp; Voice untuk mengontrol GPU dari web.</span>`;
      }
      settingsModal?.classList.remove("hidden");
      document.getElementById("appAccessPinInput")?.focus();
      return;
    }
    if (!resp.ok || !data?.ok) {
      throw new Error(data?.error || "Gagal mengirim perintah Matikan GPU.");
    }
    gpuWorkerState = {
      ...gpuWorkerState,
      remoteControl: data.remoteControl || gpuWorkerState.remoteControl,
      worker: data.worker || gpuWorkerState.worker
    };
    renderGpuWorkerHud(gpuWorkerState);
    if (rcHint) rcHint.textContent = data.message || "Perintah matikan dikirim — menunggu worker berhenti (≤20d).";
    scheduleRemoteGpuPoll(false);
  } catch (err) {
    if (rcHint) rcHint.innerHTML = `<span style="color:#fca5a5;">⚠️ ${escapeHtml(err.message)}</span>`;
  } finally {
    if (btn) btn.disabled = false;
  }
});

document.getElementById("saveQuotaCalBtn")?.addEventListener("click", async () => {
  const btn = document.getElementById("saveQuotaCalBtn");
  const remRaw = document.getElementById("calRemainingHoursInput")?.value;
  const resetDaysRaw = document.getElementById("calResetDaysInput")?.value;
  if (remRaw === "" && resetDaysRaw === "") {
    alert("Isi Sisa Jam Kaggle atau perkiraan Reset (hari) terlebih dahulu.");
    return;
  }
  if (btn) {
    btn.disabled = true;
    btn.textContent = "⏳...";
  }
  try {
    const resp = await fetch("/api/comfy-lora", {
      method: "POST",
      headers: buildDirectorHeaders(),
      body: JSON.stringify({
        action: "calibrate_quota",
        weeklyRemainingHours: remRaw !== "" ? Number(remRaw) : undefined,
        resetInHours: resetDaysRaw !== "" ? Number(resetDaysRaw) * 24 : undefined
      })
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok) throw new Error(data.error || "Gagal sinkronisasi limit.");
    gpuWorkerState = { ...gpuWorkerState, worker: data.worker };
    renderGpuWorkerHud(gpuWorkerState);
  } catch (err) {
    alert("Kalibrasi gagal: " + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "💾 Sync";
    }
  }
});

document.getElementById("saveSettingsBtn").addEventListener("click", () => {
  const voiceMode = document.getElementById("voiceModeSelect")?.value || "free:maou_overlord";
  const voiceId = document.getElementById("elevenlabsVoiceIdInput")?.value.trim() || "nPczCjzI2devNBz1zQrb";
  const elKey = document.getElementById("elevenlabsApiKeyInput")?.value.trim() || "";
  const aiProv = document.getElementById("aiProviderSelect")?.value || "auto";
  const sumModel = document.getElementById("sumopodModelSelect")?.value || "auto";
  const sumKey = document.getElementById("sumopodApiKeyInput")?.value.trim() || "";
  const gemKey = document.getElementById("geminiApiKeyInput").value.trim();
  const gemTextModel = document.getElementById("geminiTextModelSelect")?.value || "auto";
  const gemImageModel = document.getElementById("geminiImageModelSelect")?.value || "auto";
  const gemTtsModel = document.getElementById("geminiTtsModelSelect")?.value || "auto";
  const comfyUrl = document.getElementById("comfyUrlInput")?.value.trim() || "";
  const comfyCkpt = document.getElementById("comfyCheckpointSelect")?.value || "";
  const comfyLora = document.getElementById("comfyLoraSelect")?.value || "auto";
  const comfyMotionLora = document.getElementById("comfyMotionLoraSelect")?.value || "auto";
  const comfyStrength = document.getElementById("comfyLoraStrengthInput")?.value || "0.72";
  const comfyCharLock = document.getElementById("toggleComfyCharLock")?.checked !== false;
  let kUser = document.getElementById("kaggleUsernameInput")?.value.trim() || "";
  let kKey = document.getElementById("kaggleKeyInput")?.value.trim() || "";
  if (kKey.startsWith("{")) {
    try {
      const parsedK = JSON.parse(kKey);
      if (parsedK?.username && !kUser) kUser = String(parsedK.username).trim();
      if (parsedK?.key) kKey = String(parsedK.key).trim();
    } catch {}
  }
  const kSlug = document.getElementById("kaggleSlugInput")?.value.trim() || "";
  const pinVal = document.getElementById("appAccessPinInput")?.value.trim() || "";

  localStorage.setItem("maou_voice_mode", voiceMode);
  localStorage.setItem("maou_el_voice", voiceId);
  localStorage.setItem("maou_el_key", elKey);
  localStorage.setItem("maou_ai_provider", aiProv);
  localStorage.setItem("maou_sumopod_model", sumModel);
  if (sumKey) localStorage.setItem("maou_sumopod_key", sumKey);
  else localStorage.removeItem("maou_sumopod_key");
  localStorage.setItem("maou_gemini_key", gemKey);
  localStorage.setItem("maou_gemini_text_model", gemTextModel);
  localStorage.setItem("maou_gemini_image_model", gemImageModel);
  localStorage.setItem("maou_gemini_tts_model", gemTtsModel);
  if (comfyUrl) localStorage.setItem("maou_comfy_url", comfyUrl);
  localStorage.setItem("maou_comfy_ckpt", comfyCkpt);
  localStorage.setItem("maou_comfy_lora", comfyLora);
  localStorage.setItem("maou_comfy_motion_lora", comfyMotionLora);
  localStorage.setItem("maou_comfy_lora_strength", comfyStrength);
  localStorage.setItem("maou_comfy_char_lock", comfyCharLock ? "true" : "false");
  if (kUser) localStorage.setItem("maou_kaggle_user", kUser);
  else localStorage.removeItem("maou_kaggle_user");
  if (kKey) localStorage.setItem("maou_kaggle_key", kKey);
  else localStorage.removeItem("maou_kaggle_key");
  if (kSlug) localStorage.setItem("maou_kaggle_slug", kSlug);
  else localStorage.removeItem("maou_kaggle_slug");
  if (pinVal) localStorage.setItem("maou_access_pin", pinVal);
  else localStorage.removeItem("maou_access_pin");
  const brainPinInp = document.getElementById("brainAccessPinInput");
  if (brainPinInp) brainPinInp.value = pinVal;

  updateVoiceStatusUI();
  renderGpuWorkerHud(gpuWorkerState);
  if (sumKey) syncLiveGeminiModels(true);
  if (comfyUrl) {
    refreshGpuWorkerStatus({ comfyUrlOverride: comfyUrl, quick: false, registerManual: true });
  }

  resetVideoVoiceSession();
  sceneAudioBuffers.clear();
  settingsModal.classList.add("hidden");
});

// ============================================================================
// AI BRAIN MODAL EVENTS (Playbook vX, VT Reference Ingestor, Upgrade & Rollback)
// ============================================================================
const aiBrainModal = document.getElementById("aiBrainModal");
document.getElementById("openAiBrainBtn")?.addEventListener("click", async () => {
  aiBrainModal?.classList.remove("hidden");
  await fetchDirectorBrain();
});
document.getElementById("closeAiBrainBtn")?.addEventListener("click", () => {
  aiBrainModal?.classList.add("hidden");
});
document.getElementById("closeAiBrainFooterBtn")?.addEventListener("click", () => {
  aiBrainModal?.classList.add("hidden");
});
aiBrainModal?.addEventListener("click", (e) => {
  if (e.target === aiBrainModal) aiBrainModal.classList.add("hidden");
});
document.getElementById("refreshAiBrainBtn")?.addEventListener("click", fetchDirectorBrain);

document.getElementById("saveBrainPinBtn")?.addEventListener("click", () => {
  const val = document.getElementById("brainAccessPinInput")?.value.trim() || "";
  if (val) localStorage.setItem("maou_access_pin", val);
  else localStorage.removeItem("maou_access_pin");
  const setInp = document.getElementById("appAccessPinInput");
  if (setInp) setInp.value = val;
  const btn = document.getElementById("saveBrainPinBtn");
  if (btn) {
    btn.textContent = "✅ PIN Disimpan";
    setTimeout(() => {
      btn.textContent = "🔒 Simpan PIN";
    }, 1500);
  }
});

document.getElementById("vtRefThumbInput")?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  const lbl = document.getElementById("vtRefThumbName");
  if (!file) {
    vtThumbDataUrl = "";
    if (lbl) lbl.textContent = "Belum ada frame";
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    vtThumbDataUrl = String(reader.result || "");
    if (lbl) lbl.textContent = `✅ ${file.name}`;
  };
  reader.readAsDataURL(file);
});

document.getElementById("ingestVtBtn")?.addEventListener("click", async () => {
  const btn = document.getElementById("ingestVtBtn");
  const title = document.getElementById("vtRefTitleInput")?.value.trim() || "";
  const url = document.getElementById("vtRefUrlInput")?.value.trim() || "";
  const notes = document.getElementById("vtRefNotesInput")?.value.trim() || "";
  const cutRaw = document.getElementById("vtRefCutInput")?.value;
  if (!title && !url && !notes && !vtThumbDataUrl) {
    alert("Isi minimal judul, link VT, catatan pacing, atau upload frame VT terlebih dahulu.");
    return;
  }
  if (btn) {
    btn.disabled = true;
    btn.textContent = "⏳ Mengekstrak DNA VT...";
  }
  try {
    const keys = getLocalKeys();
    const resp = await fetch("/api/director/ingest-vt", {
      method: "POST",
      headers: buildDirectorHeaders(),
      body: JSON.stringify({
        title,
        referenceUrl: url,
        sourceNotes: notes,
        avgCutDurationHint: cutRaw ? Number(cutRaw) : null,
        thumbnailDataUrl: vtThumbDataUrl,
        geminiApiKey: keys.geminiApiKey
      })
    });
    const data = await resp.json();
    if (!resp.ok || data.error) throw new Error(data.error || "Gagal ingest referensi VT.");
    await fetchDirectorBrain();
    alert(`✅ VT berhasil di-ingest! AI Brain naik ke Playbook v${data.playbook?.version || "?"}`);
  } catch (err) {
    alert("Ingest VT gagal: " + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "📥 Ingest VT & Upgrade Playbook";
    }
  }
});

document.getElementById("upgradeBrainNowBtn")?.addEventListener("click", async () => {
  const btn = document.getElementById("upgradeBrainNowBtn");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "🧬 Meng-upgrade...";
  }
  try {
    const keys = getLocalKeys();
    const resp = await fetch("/api/director/evolve", {
      method: "POST",
      headers: buildDirectorHeaders(),
      body: JSON.stringify({
        triggerReason: "Manual Upgrade Brain Now",
        targetMode: getSelectedFeedbackTargetMode(),
        geminiApiKey: keys.geminiApiKey
      })
    });
    const data = await resp.json();
    if (!resp.ok || data.error) throw new Error(data.error || "Gagal meng-upgrade Playbook.");
    await fetchDirectorBrain();
    alert(`🧬 Brain berhasil di-upgrade ke Playbook v${data.playbook?.version || "?"}!`);
  } catch (err) {
    alert("Upgrade Brain gagal: " + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "🧬 Upgrade Brain Now";
    }
  }
});

document.getElementById("rollbackBrainBtn")?.addEventListener("click", async () => {
  const sel = document.getElementById("rollbackVersionSelect");
  const ver = Number(sel?.value || 0);
  if (!ver) return;
  try {
    const resp = await fetch("/api/director/rollback", {
      method: "POST",
      headers: buildDirectorHeaders(),
      body: JSON.stringify({ version: ver })
    });
    const data = await resp.json();
    if (!resp.ok || data.error) throw new Error(data.error || "Gagal rollback Playbook.");
    await fetchDirectorBrain();
    alert(`⏪ Berhasil rollback ke Playbook v${data.playbook?.version || ver}!`);
  } catch (err) {
    alert("Rollback gagal: " + err.message);
  }
});

document.querySelectorAll("#feedbackModeTabs .feedback-mode-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    const nextTarget = tab.dataset.targetMode || "anime_mappa";
    syncFeedbackTargetModeUI(nextTarget);
  });
});

document.querySelectorAll("#globalFeedbackTags .feedback-tag-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    chip.classList.toggle("active");
  });
});

document.getElementById("globalRateWeirdBtn")?.addEventListener("click", async (e) => {
  await submitGlobalVideoFeedback("weird", e.currentTarget);
});

document.getElementById("globalRateGoodBtn")?.addEventListener("click", async (e) => {
  await submitGlobalVideoFeedback("good", e.currentTarget);
});

document.getElementById("globalFeedbackNoteInput")?.addEventListener("keydown", async (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    const btn = document.getElementById("globalRateWeirdBtn");
    await submitGlobalVideoFeedback("weird", btn);
  }
});

document.getElementById("globalFeedbackMemoryBadge")?.addEventListener("click", async () => {
  const modal = document.getElementById("aiBrainModal");
  if (modal) modal.classList.remove("hidden");
  await fetchDirectorBrain();
});

updateGlobalFeedbackMemoryBadge();
initStudio();
