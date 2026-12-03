// MaouEdu Sprint 2 — Modular Presenter Maou UI Panel Controller
// Keeps public/app.js clean & lightweight while syncing manual controls, AI per-scene defaults,
// and legacy #toggleMcOverlay checkbox seamlessly!

import {
  PRESENTER_MODES,
  PRESENTER_PLACEMENTS,
  PRESENTER_EXPRESSIONS,
  PRESENTER_GESTURES,
  inferAiScenePresenter,
  normalizeScale
} from "./maou-presenter-controller.js";
import { sharedMaouFacialController } from "./maou-sprite-facial-controller.js";

export function initMaouPresenterUI({
  controller,
  toggleMcOverlay = null,
  getActiveScene = () => null,
  getActiveSceneIndex = () => 0,
  onChange = () => {}
} = {}) {
  const modeButtons = Array.from(document.querySelectorAll("[data-presenter-mode]"));
  const placementSelect = document.getElementById("presenterPlacementSelect");
  const scaleInput = document.getElementById("presenterScaleInput");
  const scaleLabel = document.getElementById("presenterScaleValue");
  const expressionSelect = document.getElementById("presenterExpressionSelect");
  const gestureSelect = document.getElementById("presenterGestureSelect");
  const focusPointerCheck = document.getElementById("togglePresenterFocusPointer");
  const eyeBlinkCheck = document.getElementById("toggleMaouEyeBlink");
  const lipSyncCheck = document.getElementById("toggleMaouLipSync");
  const sceneContextBadge = document.getElementById("presenterSceneContextBadge");
  const resetSceneAutoBtn = document.getElementById("presenterResetSceneAutoBtn");
  const controlsGrid = document.getElementById("presenterControlsGrid");

  const isPerSceneMode = () => controller.getConfig().mode === "per_scene";

  function syncLegacyCheckbox() {
    if (!toggleMcOverlay) return;
    const cfg = controller.getConfig();
    if (cfg.mode === "without_presenter") {
      toggleMcOverlay.checked = false;
    } else {
      toggleMcOverlay.checked = true;
    }
  }

  function renderUI() {
    const cfg = controller.getConfig();
    const activeScene = getActiveScene();
    const activeIdx = getActiveSceneIndex();

    for (const btn of modeButtons) {
      const m = btn.getAttribute("data-presenter-mode");
      btn.classList.toggle("active", m === cfg.mode);
      btn.setAttribute("aria-pressed", String(m === cfg.mode));
    }

    if (controlsGrid) {
      controlsGrid.classList.toggle("presenter-controls-disabled", cfg.mode === "without_presenter");
    }

    if (cfg.mode === "per_scene" && activeScene) {
      const sp = inferAiScenePresenter(activeScene, activeIdx);
      if (sceneContextBadge) {
        sceneContextBadge.textContent = `Scene ${activeIdx + 1} (${activeScene.phase || "HOOK"})`;
        sceneContextBadge.classList.remove("hidden");
      }
      resetSceneAutoBtn?.classList.remove("hidden");
      if (placementSelect) placementSelect.value = PRESENTER_PLACEMENTS.includes(sp.placement) ? sp.placement : "left";
      if (scaleInput) scaleInput.value = String(Math.round(sp.scale * 100));
      if (scaleLabel) scaleLabel.textContent = `${Math.round(sp.scale * 100)}%`;
      if (expressionSelect) expressionSelect.value = PRESENTER_EXPRESSIONS.includes(sp.expression) ? sp.expression : "explaining";
      if (gestureSelect) gestureSelect.value = PRESENTER_GESTURES.includes(sp.gesture) ? sp.gesture : "auto";
      if (focusPointerCheck) focusPointerCheck.checked = Boolean(cfg.showFocusPointer && sp.showFocusPointer);
    } else {
      if (sceneContextBadge) {
        sceneContextBadge.textContent = cfg.mode === "without_presenter" ? "Presenter Nonaktif" : "Global Semua Scene";
        sceneContextBadge.classList.remove("hidden");
      }
      resetSceneAutoBtn?.classList.add("hidden");
      if (placementSelect) placementSelect.value = cfg.placement;
      if (scaleInput) scaleInput.value = String(Math.round(cfg.scale * 100));
      if (scaleLabel) scaleLabel.textContent = `${Math.round(cfg.scale * 100)}%`;
      if (expressionSelect) expressionSelect.value = cfg.expression;
      if (gestureSelect) gestureSelect.value = cfg.gesture;
      if (focusPointerCheck) focusPointerCheck.checked = Boolean(cfg.showFocusPointer);
    }

    syncLegacyCheckbox();
    const fPrefs = sharedMaouFacialController.getPrefs();
    if (eyeBlinkCheck) eyeBlinkCheck.checked = Boolean(fPrefs.enableEyeBlinking);
    if (lipSyncCheck) lipSyncCheck.checked = Boolean(fPrefs.enableLipSync);
  }

  function applyFieldChange(patch) {
    if (isPerSceneMode()) {
      const sc = getActiveScene();
      if (sc) {
        controller.updateScenePresenter(sc, patch);
      } else {
        controller.setConfig(patch);
      }
    } else {
      controller.setConfig(patch);
    }
    renderUI();
    onChange(controller.getConfig(), getActiveScene());
  }

  for (const btn of modeButtons) {
    btn.addEventListener("click", () => {
      const m = btn.getAttribute("data-presenter-mode");
      if (!PRESENTER_MODES.includes(m)) return;
      controller.setConfig({ mode: m });
      renderUI();
      onChange(controller.getConfig(), getActiveScene());
    });
  }

  placementSelect?.addEventListener("change", () => {
    const val = placementSelect.value;
    if (isPerSceneMode()) {
      if (val === "auto") {
        const sc = getActiveScene();
        if (sc) delete sc.presenter;
        renderUI();
        onChange(controller.getConfig(), sc);
        return;
      }
      applyFieldChange({ placement: val, visible: val !== "hidden" });
    } else {
      applyFieldChange({ placement: val });
    }
  });

  scaleInput?.addEventListener("input", () => {
    const pct = Number(scaleInput.value) || 100;
    const scVal = normalizeScale(pct / 100, 1.0);
    if (scaleLabel) scaleLabel.textContent = `${Math.round(scVal * 100)}%`;
    applyFieldChange({ scale: scVal });
  });

  expressionSelect?.addEventListener("change", () => {
    const val = expressionSelect.value;
    if (isPerSceneMode() && val === "auto") {
      const sc = getActiveScene();
      if (sc?.presenter) delete sc.presenter.expression;
      renderUI();
      onChange(controller.getConfig(), sc);
      return;
    }
    applyFieldChange({ expression: val });
  });

  gestureSelect?.addEventListener("change", () => {
    applyFieldChange({ gesture: gestureSelect.value });
  });

  focusPointerCheck?.addEventListener("change", () => {
    const checked = Boolean(focusPointerCheck.checked);
    if (isPerSceneMode()) {
      // Ensure global pointer gate is enabled when turning pointer ON for a scene
      if (checked && !controller.getConfig().showFocusPointer) {
        controller.setConfig({ showFocusPointer: true });
      }
      applyFieldChange({ showFocusPointer: checked });
    } else {
      applyFieldChange({ showFocusPointer: checked });
    }
  });

  resetSceneAutoBtn?.addEventListener("click", () => {
    const sc = getActiveScene();
    if (sc) {
      delete sc.presenter;
      sc.presenter = inferAiScenePresenter(sc, getActiveSceneIndex());
    }
    renderUI();
    onChange(controller.getConfig(), sc);
  });

  // Backward compatibility: toggling legacy #toggleMcOverlay checkbox switches between with_presenter & without_presenter!
  toggleMcOverlay?.addEventListener("change", () => {
    const checked = Boolean(toggleMcOverlay.checked);
    controller.setConfig({ mode: checked ? "with_presenter" : "without_presenter" });
    renderUI();
    onChange(controller.getConfig(), getActiveScene());
  });

  eyeBlinkCheck?.addEventListener("change", () => {
    sharedMaouFacialController.setPrefs({ enableEyeBlinking: Boolean(eyeBlinkCheck.checked) });
    onChange(controller.getConfig(), getActiveScene());
  });
  lipSyncCheck?.addEventListener("change", () => {
    sharedMaouFacialController.setPrefs({ enableLipSync: Boolean(lipSyncCheck.checked) });
    onChange(controller.getConfig(), getActiveScene());
  });

  renderUI();

  return {
    syncActiveScene() {
      renderUI();
    },
    getConfig() {
      return controller.getConfig();
    }
  };
}
