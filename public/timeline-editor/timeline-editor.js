// MaouEdu Sprint 3 — Interactive Visual Multi-Track Timeline Editor & Manual Creative Inspector
// Modular studio production dock (6 live tracks + ruler/playhead scrubber + drag reorder + duration trim
// + zoom + AI timeline arranger + full manual creative inspector) with ZERO bloat in public/app.js.

import {
  TIMELINE_TRACK_IDS,
  TIMELINE_TRANSITIONS,
  TIMELINE_TRANSITION_IDS,
  TIMELINE_CAMERA_SHOTS_3D,
  TIMELINE_CAMERA_MOTIONS_2D,
  TIMELINE_WORKER_ACTIONS,
  TIMELINE_LIMITS,
  formatTimecode,
  computeTimelineSpans,
  locatePlayheadInTimeline,
  extractWaveformPeaks,
  reorderScenesInScript,
  duplicateSceneInScript,
  deleteSceneFromScript,
  updateSceneCreativeProps,
  buildAiTimelinePlan,
  getTransitionMeta
} from "./timeline-engine.js";
import {
  PRESENTER_PLACEMENTS,
  PRESENTER_EXPRESSIONS,
  PRESENTER_GESTURES,
  inferAiScenePresenter
} from "../presenter/maou-presenter-controller.js";
import {
  ACTING_INTENTS,
  ACTING_GESTURE_LAYERS,
  ACTING_GAZE_MODES,
  buildDialogueActingPlan
} from "../animation-core/dialogue-acting-director.js";
import { STORYTELLING_MOVEMENTS } from "../animation-core/cinematic-director-engine.js";

const BASE_PX_PER_SEC = 62;

function escapeHtml(str = "") {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildWaveformSvg(peaks, source, isMuted) {
  const n = Math.max(1, peaks.length);
  const w = 100;
  const h = 28;
  const barW = w / n;
  const color = isMuted ? "#64748b" : source === "audio_buffer_pcm" ? "#10b981" : "#f59e0b";
  const opacity = isMuted ? 0.32 : source === "audio_buffer_pcm" ? 0.92 : 0.55;
  let rects = "";
  for (let i = 0; i < n; i++) {
    const amp = Math.max(0.08, Math.min(1, peaks[i] || 0.1));
    const bh = Math.max(2, amp * (h - 4));
    const y = (h - bh) * 0.5;
    rects += `<rect x="${(i * barW + 0.35).toFixed(2)}" y="${y.toFixed(2)}" width="${Math.max(0.8, barW - 0.7).toFixed(2)}" height="${bh.toFixed(2)}" rx="0.8" fill="${color}" fill-opacity="${opacity}"/>`;
  }
  return `<svg class="tl-wave-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${rects}</svg>`;
}

export function initMaouTimelineEditor({
  getScript = () => null,
  getActiveSceneIndex = () => 0,
  getAudioBuffers = () => new Map(),
  getVideoClips = () => new Map(),
  getRenderMode = () => "anime_mappa",
  getIsPlaying = () => false,
  presenterController = null,
  onSelectScene = () => {},
  onScrubTime = () => {},
  onScriptMutated = () => {},
  onTogglePlay = () => {},
  onAddScene = () => {},
  onRerecordSceneAudio = () => {}
} = {}) {
  const dockEl = document.getElementById("timelineDock");
  if (!dockEl) return null;

  const collapseBtn = document.getElementById("timelineCollapseBtn");
  const summaryBadge = document.getElementById("timelineSummaryBadge");
  const timecodeEl = document.getElementById("timelineTimecode");
  const zoomInput = document.getElementById("timelineZoomInput");
  const zoomOutBtn = document.getElementById("timelineZoomOutBtn");
  const zoomInBtn = document.getElementById("timelineZoomInBtn");
  const zoomValueEl = document.getElementById("timelineZoomValue");
  const playBtn = document.getElementById("timelinePlayBtn");
  const startBtn = document.getElementById("timelineStartBtn");
  const prevBtn = document.getElementById("timelinePrevSceneBtn");
  const nextBtn = document.getElementById("timelineNextSceneBtn");
  const addBtn = document.getElementById("timelineAddSceneBtn");
  const dupBtn = document.getElementById("timelineDupSceneBtn");
  const delBtn = document.getElementById("timelineDelSceneBtn");
  const moveLeftBtn = document.getElementById("timelineMoveLeftBtn");
  const moveRightBtn = document.getElementById("timelineMoveRightBtn");
  const aiArrangeBtn = document.getElementById("timelineAiArrangeBtn");
  const tracksScrollEl = document.getElementById("timelineTracksScroll");
  const rulerEl = document.getElementById("timelineRuler");
  const tracksBodyEl = document.getElementById("timelineTracksBody");
  const playheadLineEl = document.getElementById("timelinePlayheadLine");
  const inspectorBodyEl = document.getElementById("timelineInspectorBody");
  const inspectorTabBtns = Array.from(document.querySelectorAll("[data-tl-tab]"));

  let zoom = 1.0;
  let playheadSec = 0;
  let activeInspectorTab = "scene";
  let isCollapsed = false;
  let lastComputed = { totalDurationSec: 0, spans: [] };
  let isScrubbing = false;
  let dragFromIndex = -1;
  let previewTickerId = null;
  let isLocalPreviewPlaying = false;
  let localPlayStartPerf = 0;
  let localPlayStartSec = 0;

  const pxPerSec = () => BASE_PX_PER_SEC * zoom;

  function stopLocalPreviewTicker() {
    if (previewTickerId !== null) {
      cancelAnimationFrame(previewTickerId);
      previewTickerId = null;
    }
    isLocalPreviewPlaying = false;
    updatePlayButtonState();
  }

  function updatePlayButtonState() {
    if (!playBtn) return;
    const active = Boolean(getIsPlaying() || isLocalPreviewPlaying);
    playBtn.textContent = active ? "⏸ Jeda" : "▶ Putar";
    playBtn.classList.toggle("active", active);
  }

  function updatePlayheadVisual() {
    const x = Math.round(playheadSec * pxPerSec());
    if (playheadLineEl) {
      playheadLineEl.style.transform = `translateX(${x}px)`;
    }
    const loc = locatePlayheadInTimeline(lastComputed.spans, playheadSec);
    if (timecodeEl) {
      const total = lastComputed.totalDurationSec || 0;
      const scNum = lastComputed.spans.length ? loc.sceneIndex + 1 : 0;
      timecodeEl.textContent = `${formatTimecode(playheadSec)} / ${formatTimecode(total)} • Scene #${scNum}`;
    }
  }

  function setPlayheadSec(sec, { scrubPreview = false, syncScene = false } = {}) {
    const maxSec = Math.max(0, lastComputed.totalDurationSec || 0);
    playheadSec = Math.max(0, Math.min(maxSec, Number.isFinite(sec) ? sec : 0));
    updatePlayheadVisual();
    const loc = locatePlayheadInTimeline(lastComputed.spans, playheadSec);
    if (syncScene && loc.sceneIndex !== getActiveSceneIndex()) {
      onSelectScene(loc.sceneIndex, { fromTimeline: true });
    }
    if (scrubPreview) {
      onScrubTime({
        playheadSec,
        active: true,
        location: loc
      });
    }
    return loc;
  }

  function setZoom(newZoom) {
    zoom = Number(Math.max(TIMELINE_LIMITS.minZoom, Math.min(TIMELINE_LIMITS.maxZoom, Number(newZoom) || 1.0)).toFixed(2));
    if (zoomInput) zoomInput.value = String(Math.round(zoom * 100));
    if (zoomValueEl) zoomValueEl.textContent = `${Math.round(zoom * 100)}%`;
    renderTracksOnly();
    updatePlayheadVisual();
  }

  function renderRuler(totalWidthPx, totalDurationSec) {
    if (!rulerEl) return;
    rulerEl.style.width = `${totalWidthPx}px`;
    const stepSec = zoom >= 2.0 ? 0.5 : zoom >= 0.9 ? 1.0 : 2.0;
    let html = "";
    for (let t = 0; t <= totalDurationSec + stepSec; t += stepSec) {
      const leftPx = Math.round(t * pxPerSec());
      if (leftPx > totalWidthPx) break;
      const isMajor = Math.abs(t - Math.round(t)) < 0.01;
      html += `<span class="tl-tick ${isMajor ? "major" : "minor"}" style="left:${leftPx}px">${isMajor ? `${Math.round(t)}s` : ""}</span>`;
    }
    rulerEl.innerHTML = html;
  }

  function renderTracksOnly() {
    const script = getScript();
    const scenes = script?.scenes || [];
    const audioMap = getAudioBuffers();
    const activeIdx = getActiveSceneIndex();
    const renderMode = getRenderMode();

    lastComputed = computeTimelineSpans(scenes, audioMap);
    const { totalDurationSec, spans } = lastComputed;

    if (summaryBadge) {
      summaryBadge.textContent = scenes.length
        ? `${scenes.length} Scene • ${formatTimecode(totalDurationSec)}`
        : "Belum ada proyek — klik Buat Video Otomatis";
    }

    const pps = pxPerSec();
    const minW = tracksScrollEl ? Math.max(560, tracksScrollEl.clientWidth - 20) : 720;
    const contentW = Math.max(minW, Math.ceil((totalDurationSec + 1.5) * pps));

    renderRuler(contentW, totalDurationSec);
    if (!tracksBodyEl) return;
    tracksBodyEl.style.width = `${contentW}px`;

    if (!spans.length) {
      tracksBodyEl.innerHTML = `
        <div class="tl-empty-state">
          🎬 Timeline Multi-Track siap digunakan. Masukkan topik di atas lalu klik <strong>✨ Buat Video Otomatis</strong> atau klik <strong>+ Scene</strong>.
        </div>`;
      return;
    }

    // Build all 6 synchronized tracks
    let sceneTrackHtml = "";
    let cameraTrackHtml = "";
    let presenterTrackHtml = "";
    let audioTrackHtml = "";
    let subtitleTrackHtml = "";
    let transitionTrackHtml = "";

    spans.forEach((sp, idx) => {
      const sc = scenes[idx];
      const leftPx = Math.round(sp.startSec * pps);
      const widthPx = Math.max(44, Math.round(sp.durationSec * pps));
      const isActive = idx === activeIdx;
      const activeCls = isActive ? "active" : "";
      const phaseCls = `phase-${String(sp.phase || "JADI").toLowerCase()}`;

      // Track 1: Scene & Order (Draggable + Right-edge Duration Resize Handle)
      const durBadge = `${sp.durationSec.toFixed(1)}s${sp.hasDurationOverride ? " ✎" : ""}`;
      const sceneTitle = sc?.componentLabel || sc?.plainNarration?.slice(0, 26) || `Scene ${idx + 1}`;
      sceneTrackHtml += `
        <div class="tl-clip tl-clip-scene ${phaseCls} ${activeCls}"
             data-track="scene" data-idx="${idx}" draggable="true"
             style="left:${leftPx}px;width:${widthPx}px"
             title="Drag untuk pindah urutan • Drag tepi kanan untuk ubah durasi">
          <div class="tl-clip-head">
            <span class="tl-clip-tag">#${idx + 1} ${escapeHtml(sp.phase)}</span>
            <span class="tl-clip-dur">${durBadge}</span>
          </div>
          <div class="tl-clip-sub">${escapeHtml(sceneTitle)}</div>
          <div class="tl-resize-handle" data-resize-idx="${idx}" title="Geser untuk ubah durasi Scene #${idx + 1}"></div>
        </div>`;

      // Track 2: Camera & Object Action
      const camLabel = renderMode === "anime_mappa" ? sp.cameraMotion2d : sp.cameraShot3d;
      cameraTrackHtml += `
        <div class="tl-clip tl-clip-camera ${activeCls}"
             data-track="camera" data-idx="${idx}"
             style="left:${leftPx}px;width:${widthPx}px"
             title="Klik untuk ubah Kamera & Aksi Scene #${idx + 1}">
          <span class="tl-chip-main">🎥 ${escapeHtml(camLabel.replace(/_/g, " "))}</span>
          <span class="tl-chip-sub">🦴 ${escapeHtml(sp.workerAction.replace(/_/g, " "))}</span>
        </div>`;

      // Track 3: Presenter Maou (clickable toggle / inspector focus)
      const pState = presenterController
        ? presenterController.resolveForScene(sc, { sceneIndex: idx, renderMode })
        : { visible: sc?.presenter?.visible !== false, placement: sc?.presenter?.placement || "left", expression: sc?.presenter?.expression || "explaining", scale: sc?.presenter?.scale || 1.0 };
      const presCls = pState.visible ? "pres-on" : "pres-off";
      const presLabel = pState.visible
        ? `👑 ${pState.placement.toUpperCase()} • ${pState.expression} (${Math.round((pState.scale || 1) * 100)}%)`
        : "🚫 TANPA PRESENTER";
      presenterTrackHtml += `
        <div class="tl-clip tl-clip-presenter ${presCls} ${activeCls}"
             data-track="presenter" data-idx="${idx}"
             style="left:${leftPx}px;width:${widthPx}px"
             title="Klik untuk edit Presenter Maou Scene #${idx + 1} • Double-click untuk toggle tampil/sembunyi">
          <span class="tl-chip-main">${escapeHtml(presLabel)}</span>
        </div>`;

      // Track 4: Audio & Real PCM Waveform
      const audioEntry = audioMap?.get ? audioMap.get(idx) : null;
      const barCount = Math.max(12, Math.min(64, Math.round(widthPx / 5.5)));
      const wf = extractWaveformPeaks(audioEntry?.buffer || null, barCount, sc?.plainNarration || sc?.narration || "");
      const offsetPx = Math.round((sp.audioSync.offsetSec || 0) * pps);
      const audioMeta = sp.audioSync.muted
        ? "🔇 MUTE"
        : `${wf.source === "audio_buffer_pcm" ? "🔊 PCM" : "〰 Est."} ${sp.audioSync.playbackRate.toFixed(2)}x${sp.audioSync.offsetSec ? ` (${sp.audioSync.offsetSec > 0 ? "+" : ""}${sp.audioSync.offsetSec}s)` : ""}`;
      audioTrackHtml += `
        <div class="tl-clip tl-clip-audio ${sp.audioSync.muted ? "muted" : ""} ${activeCls}"
             data-track="audio" data-idx="${idx}"
             style="left:${leftPx}px;width:${widthPx}px"
             title="Klik untuk atur Sinkronisasi Audio Scene #${idx + 1}">
          <div class="tl-wave-wrap" style="transform:translateX(${offsetPx}px)">
            ${buildWaveformSvg(wf.peaks, wf.source, sp.audioSync.muted)}
          </div>
          <span class="tl-audio-badge">${escapeHtml(audioMeta)}</span>
        </div>`;

      // Track 5: Subtitle & Phrases
      const subHidden = sc?.subtitleVisible === false;
      const phrases = sp.subtitlePhrases || [];
      const weights = phrases.map((ph) => Math.max(5, ph.map((t) => t.text || "").join(" ").length));
      const totalW = weights.reduce((a, b) => a + b, 0) || 1;
      let phraseSegsHtml = "";
      phrases.forEach((ph, pIdx) => {
        const pct = (weights[pIdx] / totalW) * 100;
        const txt = ph.map((t) => (t.highlight ? `[${t.text}]` : t.text)).join(" ");
        phraseSegsHtml += `<span class="tl-sub-seg" style="width:${pct.toFixed(2)}%">${escapeHtml(txt)}</span>`;
      });
      subtitleTrackHtml += `
        <div class="tl-clip tl-clip-subtitle ${subHidden ? "muted" : ""} ${activeCls}"
             data-track="subtitle" data-idx="${idx}"
             style="left:${leftPx}px;width:${widthPx}px"
             title="Klik untuk edit Subtitle Scene #${idx + 1}">
          ${subHidden ? '<span class="tl-sub-seg">🚫 Subtitle Disembunyikan</span>' : phraseSegsHtml}
        </div>`;

      // Track 6: Transitions (positioned cleanly at scene entry boundaries for Scene #2..N)
      if (idx > 0) {
        const tMeta = getTransitionMeta(sp.transitionStyle);
        const tW = Math.max(54, Math.round(Math.max(0.45, sp.transitionDurationSec) * pps));
        const tLeft = Math.max(2, leftPx - Math.round(tW * 0.5));
        transitionTrackHtml += `
          <button type="button" class="tl-trans-pill ${sp.transitionStyle === "cut" ? "trans-cut" : "trans-fx"} ${activeCls}"
                  data-trans-idx="${idx}"
                  style="left:${tLeft}px;width:${tW}px"
                  title="Klik untuk ganti transisi masuk Scene #${idx + 1} (${escapeHtml(tMeta.label)})">
            ✨ ${escapeHtml(tMeta.short)}
          </button>`;
      }
    });

    tracksBodyEl.innerHTML = `
      <div class="tl-lane" data-lane="scene">${sceneTrackHtml}</div>
      <div class="tl-lane" data-lane="camera">${cameraTrackHtml}</div>
      <div class="tl-lane" data-lane="presenter">${presenterTrackHtml}</div>
      <div class="tl-lane" data-lane="audio">${audioTrackHtml}</div>
      <div class="tl-lane" data-lane="subtitle">${subtitleTrackHtml}</div>
      <div class="tl-lane tl-lane-trans" data-lane="transition">${transitionTrackHtml}</div>
    `;

    attachTrackInteractions();
  }

  function attachTrackInteractions() {
    if (!tracksBodyEl) return;

    // 1. Click on any track clip selects scene & opens corresponding inspector tab
    tracksBodyEl.querySelectorAll(".tl-clip").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (e.target.classList.contains("tl-resize-handle")) return;
        const idx = Number(el.dataset.idx);
        const track = el.dataset.track;
        if (track === "camera") activeInspectorTab = "camera";
        else if (track === "presenter") activeInspectorTab = "presenter";
        else if (track === "audio") activeInspectorTab = "audio";
        else activeInspectorTab = "scene";

        onSelectScene(idx, { fromTimeline: true });
        const sp = lastComputed.spans[idx];
        if (sp) setPlayheadSec(sp.startSec + Math.min(0.4, sp.durationSec * 0.15), { scrubPreview: true });
        renderInspector();
        renderTracksOnly();
        updatePlayheadVisual();
      });

      // Double-click on Presenter track toggles visibility of Maou for that scene immediately!
      if (el.dataset.track === "presenter") {
        el.addEventListener("dblclick", () => {
          const script = getScript();
          const idx = Number(el.dataset.idx);
          const sc = script?.scenes?.[idx];
          if (!sc) return;
          if (presenterController && presenterController.getConfig().mode !== "per_scene") {
            presenterController.setConfig({ mode: "per_scene" });
          }
          const cur = inferAiScenePresenter(sc, idx);
          const nextVisible = !cur.visible;
          updateSceneCreativeProps(
            sc,
            { presenter: { visible: nextVisible, placement: nextVisible ? (cur.placement === "hidden" ? "left" : cur.placement) : "hidden" } },
            { sceneIndex: idx, presenterController }
          );
          onScriptMutated({ reason: "presenter_toggle", sceneIndex: idx });
          refresh();
        });
      }
    });

    // 2. HTML5 Drag & Drop Scene Reordering on Scene Track
    tracksBodyEl.querySelectorAll(".tl-clip-scene").forEach((el) => {
      el.addEventListener("dragstart", (e) => {
        dragFromIndex = Number(el.dataset.idx);
        el.classList.add("dragging");
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", String(dragFromIndex));
        }
      });
      el.addEventListener("dragend", () => {
        dragFromIndex = -1;
        tracksBodyEl.querySelectorAll(".tl-clip-scene").forEach((c) => c.classList.remove("dragging", "drop-target"));
      });
      el.addEventListener("dragover", (e) => {
        e.preventDefault();
        el.classList.add("drop-target");
      });
      el.addEventListener("dragleave", () => {
        el.classList.remove("drop-target");
      });
      el.addEventListener("drop", (e) => {
        e.preventDefault();
        el.classList.remove("drop-target");
        const toIndex = Number(el.dataset.idx);
        const fromIdx = dragFromIndex >= 0 ? dragFromIndex : Number(e.dataTransfer?.getData("text/plain"));
        if (Number.isInteger(fromIdx) && Number.isInteger(toIndex) && fromIdx !== toIndex) {
          reorderScene(fromIdx, toIndex);
        }
      });
    });

    // 3. Draggable Right-Edge Duration Trim Handle
    tracksBodyEl.querySelectorAll(".tl-resize-handle").forEach((handle) => {
      handle.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        const idx = Number(handle.dataset.resizeIdx);
        const script = getScript();
        const sc = script?.scenes?.[idx];
        const sp = lastComputed.spans[idx];
        if (!sc || !sp) return;

        const startX = e.clientX;
        const startDur = sp.durationSec;
        const pps = pxPerSec();

        const onMove = (ev) => {
          const deltaSec = (ev.clientX - startX) / pps;
          const nextDur = Math.max(TIMELINE_LIMITS.minDurationSec, Math.min(TIMELINE_LIMITS.maxDurationSec, startDur + deltaSec));
          updateSceneCreativeProps(sc, { durationOverrideSec: Number(nextDur.toFixed(2)) }, { sceneIndex: idx });
          renderTracksOnly();
          renderInspector();
          updatePlayheadVisual();
        };
        const onUp = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          onScriptMutated({ reason: "duration_trim", sceneIndex: idx });
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });
    });

    // 4. Transition Cycle Buttons
    tracksBodyEl.querySelectorAll(".tl-trans-pill").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const idx = Number(btn.dataset.transIdx);
        const script = getScript();
        const sc = script?.scenes?.[idx];
        if (!sc) return;
        const curStyle = lastComputed.spans[idx]?.transitionStyle || "cut";
        const nextStyle = TIMELINE_TRANSITION_IDS[(TIMELINE_TRANSITION_IDS.indexOf(curStyle) + 1) % TIMELINE_TRANSITION_IDS.length];
        const meta = getTransitionMeta(nextStyle);
        updateSceneCreativeProps(sc, { transitionStyle: nextStyle, transitionDurationSec: meta.defaultDur }, { sceneIndex: idx });
        activeInspectorTab = "camera";
        onSelectScene(idx, { fromTimeline: true });
        onScriptMutated({ reason: "transition_change", sceneIndex: idx });
        refresh();
        const sp = lastComputed.spans[idx];
        if (sp) setPlayheadSec(sp.startSec + Math.min(0.12, meta.defaultDur * 0.45), { scrubPreview: true });
      });
    });
  }

  function renderInspector() {
    inspectorTabBtns.forEach((b) => {
      b.classList.toggle("active", b.dataset.tlTab === activeInspectorTab);
    });
    if (!inspectorBodyEl) return;

    const script = getScript();
    const idx = getActiveSceneIndex();
    const sc = script?.scenes?.[idx];
    const sp = lastComputed.spans[idx];
    if (!sc || !sp) {
      inspectorBodyEl.innerHTML = `<div class="tl-insp-empty">Pilih atau buat scene untuk membuka kontrol kreatif manual.</div>`;
      return;
    }

    if (activeInspectorTab === "scene") {
      const subText = sc.subtitleOverrideText ?? sc.narration ?? "";
      const subVisible = sc.subtitleVisible !== false;
      const subOffY = Number.isFinite(Number(sc.subtitleOffsetY)) ? Number(sc.subtitleOffsetY) : 0;
      inspectorBodyEl.innerHTML = `
        <div class="tl-insp-row">
          <label class="tl-insp-field">
            <span>Durasi Scene #${idx + 1} <strong>${sp.durationSec.toFixed(2)}s</strong> <small style="color:#64748b">(AI: ${sp.recommendedDurationSec}s)</small></span>
            <div style="display:flex;gap:6px;align-items:center;">
              <input type="range" id="tlInspDurRange" min="1.2" max="16.0" step="0.1" value="${Math.min(16, sp.durationSec)}" style="flex:1;" />
              <input type="number" id="tlInspDurNum" min="1.2" max="30" step="0.1" value="${sp.durationSec}" class="tl-num-input" />
              <button type="button" class="presenter-mini-btn" id="tlInspDurAutoBtn" title="Ikuti durasi otomatis audio/AI">Auto</button>
            </div>
          </label>
        </div>
        <div class="tl-insp-row">
          <label class="tl-insp-field">
            <span>Label Komponen / Judul Scene</span>
            <input type="text" id="tlInspLabel" value="${escapeHtml(sc.componentLabel || "")}" placeholder="Cth: GELAS EKSPERIMEN" />
          </label>
        </div>
        <div class="tl-insp-row">
          <label class="tl-insp-field">
            <span>Naskah &amp; Subtitle (pakai <code>[kata]</code> untuk highlight)</span>
            <textarea id="tlInspNarration" rows="3">${escapeHtml(subText)}</textarea>
          </label>
        </div>
        <div class="tl-insp-grid-2">
          <label class="toggle-item" style="font-size:0.70rem;">
            <input type="checkbox" id="tlInspSubVisible" ${subVisible ? "checked" : ""} />
            <span>Tampilkan Subtitle</span>
          </label>
          <label class="tl-insp-field">
            <span>Posisi Vertikal Subtitle <strong>${subOffY}px</strong></span>
            <input type="range" id="tlInspSubOffset" min="-120" max="40" step="4" value="${subOffY}" />
          </label>
        </div>
      `;

      const applyDur = (val) => {
        updateSceneCreativeProps(sc, { durationOverrideSec: val }, { sceneIndex: idx });
        onScriptMutated({ reason: "duration_change", sceneIndex: idx });
        refresh();
      };
      inspectorBodyEl.querySelector("#tlInspDurRange")?.addEventListener("input", (e) => applyDur(Number(e.target.value)));
      inspectorBodyEl.querySelector("#tlInspDurNum")?.addEventListener("change", (e) => applyDur(Number(e.target.value)));
      inspectorBodyEl.querySelector("#tlInspDurAutoBtn")?.addEventListener("click", () => applyDur(null));
      inspectorBodyEl.querySelector("#tlInspLabel")?.addEventListener("input", (e) => {
        updateSceneCreativeProps(sc, { componentLabel: e.target.value }, { sceneIndex: idx });
        onScriptMutated({ reason: "label_change", sceneIndex: idx });
        renderTracksOnly();
      });
      inspectorBodyEl.querySelector("#tlInspNarration")?.addEventListener("input", (e) => {
        updateSceneCreativeProps(sc, { narration: e.target.value, subtitleText: e.target.value }, { sceneIndex: idx });
        onScriptMutated({ reason: "narration_change", sceneIndex: idx });
        renderTracksOnly();
      });
      inspectorBodyEl.querySelector("#tlInspSubVisible")?.addEventListener("change", (e) => {
        updateSceneCreativeProps(sc, { subtitleVisible: Boolean(e.target.checked) }, { sceneIndex: idx });
        onScriptMutated({ reason: "subtitle_visibility", sceneIndex: idx });
        renderTracksOnly();
      });
      inspectorBodyEl.querySelector("#tlInspSubOffset")?.addEventListener("input", (e) => {
        updateSceneCreativeProps(sc, { subtitleOffsetY: Number(e.target.value) }, { sceneIndex: idx });
        onScriptMutated({ reason: "subtitle_offset", sceneIndex: idx });
        renderInspector();
      });
      return;
    }

    if (activeInspectorTab === "camera") {
      const cam3dOpts = TIMELINE_CAMERA_SHOTS_3D.map((c) => `<option value="${c.id}" ${sp.cameraShot3d === c.id ? "selected" : ""}>${escapeHtml(c.label)}</option>`).join("");
      const cam2dOpts = TIMELINE_CAMERA_MOTIONS_2D.map((c) => `<option value="${c.id}" ${sp.cameraMotion2d === c.id ? "selected" : ""}>${escapeHtml(c.label)}</option>`).join("");
      const actOpts = TIMELINE_WORKER_ACTIONS.map((a) => `<option value="${a.id}" ${sp.workerAction === a.id ? "selected" : ""}>${escapeHtml(a.label)}</option>`).join("");
      const transOpts = TIMELINE_TRANSITIONS.map((t) => `<option value="${t.id}" ${sp.transitionStyle === t.id ? "selected" : ""}>${escapeHtml(t.label)}</option>`).join("");

      const actPlan = buildDialogueActingPlan(sc, { sceneIndex: idx, totalScenes: script?.scenes?.length || 1 });
      const mo = sc.motionOverrides || {};
      const co = sc.cameraOverrides || {};
      const curMove = co.movement || sc.cameraDirection?.movement || "auto";
      const moveOpts = STORYTELLING_MOVEMENTS.map((mv) => `<option value="${mv}" ${curMove === mv ? "selected" : ""}>${escapeHtml(mv.replace(/_/g, " "))}</option>`).join("");
      const intentOpts = ACTING_INTENTS.map((it) => `<option value="${it}" ${actPlan.primaryIntent === it ? "selected" : ""}>${escapeHtml(it.replace(/_/g, " "))}</option>`).join("");
      const gestOpts = ACTING_GESTURE_LAYERS.map((gl) => `<option value="${gl}" ${(mo.gestureLayer || actPlan.gestureLayer) === gl ? "selected" : ""}>${escapeHtml(gl.replace(/_/g, " "))}</option>`).join("");
      const gazeOpts = ACTING_GAZE_MODES.map((gm) => `<option value="${gm}" ${(mo.gazeMode || actPlan.gazeMode) === gm ? "selected" : ""}>${escapeHtml(gm.replace(/_/g, " "))}</option>`).join("");
      const cueSummary = (actPlan.emphasisCues || []).slice(0, 4).map((c) => `[${c.word}]`).join(" • ") || "Aliran dialog natural";

      inspectorBodyEl.innerHTML = `
        <div class="tl-insp-grid-2">
          <label class="tl-insp-field">
            <span>Kamera 3D</span>
            <select id="tlInspCam3d">${cam3dOpts}</select>
          </label>
          <label class="tl-insp-field">
            <span>Gerakan Kamera 2D</span>
            <select id="tlInspCam2d">${cam2dOpts}</select>
          </label>
          <label class="tl-insp-field">
            <span>Aksi Karakter / Objek</span>
            <select id="tlInspAction">${actOpts}</select>
          </label>
          <label class="tl-insp-field">
            <span>Transisi Masuk Scene</span>
            <select id="tlInspTrans">${transOpts}</select>
          </label>
        </div>
        <div class="tl-insp-grid-2">
          <label class="tl-insp-field">
            <span>Gerakan Kamera (Director)</span>
            <select id="tlInspCamMove">${moveOpts}</select>
          </label>
          <label class="tl-insp-field">
            <span>Durasi Transisi <strong>${sp.transitionDurationSec.toFixed(2)}s</strong></span>
            <input type="range" id="tlInspTransDur" min="0.08" max="0.60" step="0.02" value="${Math.max(0.08, sp.transitionDurationSec)}" />
          </label>
        </div>
        <div class="tl-insp-row" style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(245,158,11,0.22);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <span style="font-size:0.68rem;font-weight:700;color:#fbbf24;">🧠 Motion Intelligence (Acting AI)</span>
            <label class="toggle-item" style="font-size:0.66rem;">
              <input type="checkbox" id="tlInspMotionLock" ${mo.locked ? "checked" : ""} />
              <span>🔒 Kunci Manual</span>
            </label>
          </div>
          <div style="font-size:0.64rem;color:#94a3b8;margin-bottom:4px;">Penekanan: ${escapeHtml(cueSummary)}</div>
          <div class="tl-insp-grid-2">
            <label class="tl-insp-field">
              <span>Intent Akting</span>
              <select id="tlInspMotionIntent">${intentOpts}</select>
            </label>
            <label class="tl-insp-field">
              <span>Layer Gestur</span>
              <select id="tlInspMotionGesture">${gestOpts}</select>
            </label>
            <label class="tl-insp-field">
              <span>Fokus Tatapan (Gaze)</span>
              <select id="tlInspMotionGaze">${gazeOpts}</select>
            </label>
            <div style="display:flex;align-items:flex-end;">
              <button type="button" class="presenter-mini-btn" id="tlInspMotionAutoBtn" style="width:100%;">↺ Reset AI Acting</button>
            </div>
          </div>
        </div>
      `;
      inspectorBodyEl.querySelector("#tlInspCam3d")?.addEventListener("change", (e) => {
        updateSceneCreativeProps(sc, { cameraShot: e.target.value, cameraOverrides: { locked: true } }, { sceneIndex: idx });
        onScriptMutated({ reason: "camera3d_change", sceneIndex: idx });
        renderTracksOnly();
      });
      inspectorBodyEl.querySelector("#tlInspCamMove")?.addEventListener("change", (e) => {
        updateSceneCreativeProps(sc, { cameraOverrides: { movement: e.target.value, locked: true } }, { sceneIndex: idx });
        onScriptMutated({ reason: "camera_movement_change", sceneIndex: idx });
        renderTracksOnly();
      });
      inspectorBodyEl.querySelector("#tlInspCam2d")?.addEventListener("change", (e) => {
        updateSceneCreativeProps(sc, { cameraMotion2d: e.target.value }, { sceneIndex: idx });
        onScriptMutated({ reason: "camera2d_change", sceneIndex: idx });
        renderTracksOnly();
      });
      inspectorBodyEl.querySelector("#tlInspAction")?.addEventListener("change", (e) => {
        updateSceneCreativeProps(sc, { workerAction: e.target.value }, { sceneIndex: idx });
        onScriptMutated({ reason: "action_change", sceneIndex: idx });
        renderTracksOnly();
      });
      inspectorBodyEl.querySelector("#tlInspTrans")?.addEventListener("change", (e) => {
        const meta = getTransitionMeta(e.target.value);
        updateSceneCreativeProps(sc, { transitionStyle: e.target.value, transitionDurationSec: meta.defaultDur }, { sceneIndex: idx });
        onScriptMutated({ reason: "transition_change", sceneIndex: idx });
        refresh();
      });
      inspectorBodyEl.querySelector("#tlInspTransDur")?.addEventListener("input", (e) => {
        updateSceneCreativeProps(sc, { transitionDurationSec: Number(e.target.value) }, { sceneIndex: idx });
        onScriptMutated({ reason: "transition_dur", sceneIndex: idx });
        renderTracksOnly();
        renderInspector();
      });
      const applyMotionPatch = (patchObj) => {
        updateSceneCreativeProps(sc, { motionOverrides: patchObj }, { sceneIndex: idx });
        onScriptMutated({ reason: "motion_intelligence_override", sceneIndex: idx });
        renderInspector();
      };
      inspectorBodyEl.querySelector("#tlInspMotionIntent")?.addEventListener("change", (e) =>
        applyMotionPatch({ intent: e.target.value, locked: true })
      );
      inspectorBodyEl.querySelector("#tlInspMotionGesture")?.addEventListener("change", (e) =>
        applyMotionPatch({ gestureLayer: e.target.value, locked: true })
      );
      inspectorBodyEl.querySelector("#tlInspMotionGaze")?.addEventListener("change", (e) =>
        applyMotionPatch({ gazeMode: e.target.value, locked: true })
      );
      inspectorBodyEl.querySelector("#tlInspMotionLock")?.addEventListener("change", (e) =>
        applyMotionPatch({ locked: Boolean(e.target.checked) })
      );
      inspectorBodyEl.querySelector("#tlInspMotionAutoBtn")?.addEventListener("click", () => {
        delete sc.motionOverrides;
        onScriptMutated({ reason: "motion_intelligence_reset", sceneIndex: idx });
        renderInspector();
      });
      return;
    }

    if (activeInspectorTab === "presenter") {
      const pres = inferAiScenePresenter(sc, idx);
      const plOpts = PRESENTER_PLACEMENTS.map((p) => `<option value="${p}" ${pres.placement === p ? "selected" : ""}>${p}</option>`).join("");
      const exOpts = PRESENTER_EXPRESSIONS.map((e) => `<option value="${e}" ${pres.expression === e ? "selected" : ""}>${e}</option>`).join("");
      const gsOpts = PRESENTER_GESTURES.map((g) => `<option value="${g}" ${pres.gesture === g ? "selected" : ""}>${g}</option>`).join("");

      inspectorBodyEl.innerHTML = `
        <div class="tl-insp-grid-2">
          <label class="tl-insp-field">
            <span>Posisi Maou (Scene #${idx + 1})</span>
            <select id="tlInspPresPlace">${plOpts}</select>
          </label>
          <label class="tl-insp-field">
            <span>Ekspresi (6)</span>
            <select id="tlInspPresExpr">${exOpts}</select>
          </label>
          <label class="tl-insp-field">
            <span>Gestur</span>
            <select id="tlInspPresGest">${gsOpts}</select>
          </label>
          <label class="tl-insp-field">
            <span>Skala <strong>${Math.round(pres.scale * 100)}%</strong></span>
            <input type="range" id="tlInspPresScale" min="55" max="145" step="5" value="${Math.round(pres.scale * 100)}" />
          </label>
        </div>
        <div class="tl-insp-grid-2" style="align-items:center;">
          <label class="toggle-item" style="font-size:0.70rem;">
            <input type="checkbox" id="tlInspPresPointer" ${pres.showFocusPointer ? "checked" : ""} />
            <span>🎯 Focus Pointer</span>
          </label>
          <label class="tl-insp-field">
            <span>Label Target Fokus</span>
            <input type="text" id="tlInspPresTarget" value="${escapeHtml(pres.focusTargetLabel || "")}" placeholder="Otomatis dari objek" />
          </label>
        </div>
      `;

      const applyPres = (patch) => {
        if (presenterController && presenterController.getConfig().mode !== "per_scene") {
          presenterController.setConfig({ mode: "per_scene" });
        }
        updateSceneCreativeProps(sc, { presenter: patch }, { sceneIndex: idx, presenterController });
        onScriptMutated({ reason: "presenter_scene_edit", sceneIndex: idx });
        refresh();
      };
      inspectorBodyEl.querySelector("#tlInspPresPlace")?.addEventListener("change", (e) =>
        applyPres({ placement: e.target.value, visible: e.target.value !== "hidden" })
      );
      inspectorBodyEl.querySelector("#tlInspPresExpr")?.addEventListener("change", (e) => applyPres({ expression: e.target.value }));
      inspectorBodyEl.querySelector("#tlInspPresGest")?.addEventListener("change", (e) => applyPres({ gesture: e.target.value }));
      inspectorBodyEl.querySelector("#tlInspPresScale")?.addEventListener("input", (e) => applyPres({ scale: Number(e.target.value) / 100 }));
      inspectorBodyEl.querySelector("#tlInspPresPointer")?.addEventListener("change", (e) => applyPres({ showFocusPointer: Boolean(e.target.checked) }));
      inspectorBodyEl.querySelector("#tlInspPresTarget")?.addEventListener("input", (e) => applyPres({ focusTargetLabel: e.target.value }));
      return;
    }

    if (activeInspectorTab === "audio") {
      const sync = sp.audioSync;
      const statusTxt = sp.hasAudioBuffer
        ? `✅ Audio PCM Siap (${sp.audioDurationSec}s @ ${sp.effectivePlaybackRate}x)`
        : "⚪ Belum direkam (gunakan estimasi timeline)";
      inspectorBodyEl.innerHTML = `
        <div class="tl-insp-row" style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span style="font-size:0.70rem;color:#6ee7b7;">${escapeHtml(statusTxt)}</span>
          <button type="button" class="btn btn-secondary btn-sm" id="tlInspRecordAudioBtn">🎙️ Rekam Audio Scene</button>
        </div>
        <div class="tl-insp-grid-2">
          <label class="tl-insp-field">
            <span>Kecepatan Suara <strong>${sync.playbackRate.toFixed(2)}x</strong></span>
            <input type="range" id="tlInspAudioRate" min="0.75" max="1.35" step="0.05" value="${sync.playbackRate}" />
          </label>
          <label class="tl-insp-field">
            <span>Offset Sinkronisasi <strong>${sync.offsetSec >= 0 ? "+" : ""}${sync.offsetSec.toFixed(2)}s</strong></span>
            <input type="range" id="tlInspAudioOffset" min="-0.50" max="1.50" step="0.05" value="${sync.offsetSec}" />
          </label>
          <label class="tl-insp-field">
            <span>Volume <strong>${Math.round(sync.volume * 100)}%</strong></span>
            <input type="range" id="tlInspAudioVol" min="0" max="150" step="5" value="${Math.round(sync.volume * 100)}" />
          </label>
          <label class="toggle-item" style="font-size:0.72rem;align-self:end;">
            <input type="checkbox" id="tlInspAudioMute" ${sync.muted ? "checked" : ""} />
            <span>🔇 Mute Audio Scene Ini</span>
          </label>
        </div>
      `;
      const applyAudio = (patch) => {
        updateSceneCreativeProps(sc, { audioSync: patch }, { sceneIndex: idx });
        onScriptMutated({ reason: "audio_sync_change", sceneIndex: idx });
        refresh();
      };
      inspectorBodyEl.querySelector("#tlInspAudioRate")?.addEventListener("input", (e) => applyAudio({ playbackRate: Number(e.target.value) }));
      inspectorBodyEl.querySelector("#tlInspAudioOffset")?.addEventListener("input", (e) => applyAudio({ offsetSec: Number(e.target.value) }));
      inspectorBodyEl.querySelector("#tlInspAudioVol")?.addEventListener("input", (e) => applyAudio({ volume: Number(e.target.value) / 100 }));
      inspectorBodyEl.querySelector("#tlInspAudioMute")?.addEventListener("change", (e) => applyAudio({ muted: Boolean(e.target.checked) }));
      inspectorBodyEl.querySelector("#tlInspRecordAudioBtn")?.addEventListener("click", () => onRerecordSceneAudio(idx));
    }
  }

  function reorderScene(fromIdx, toIdx) {
    const script = getScript();
    const res = reorderScenesInScript(script, fromIdx, toIdx, {
      sceneAudioBuffers: getAudioBuffers(),
      sceneVideoClips: getVideoClips()
    });
    if (!res.ok) return res;
    onSelectScene(res.activeIndex, { fromTimeline: true });
    onScriptMutated({ reason: "reorder", fromIdx, toIdx, activeIndex: res.activeIndex });
    refresh();
    const sp = lastComputed.spans[res.activeIndex];
    if (sp) setPlayheadSec(sp.startSec, { scrubPreview: true });
    return res;
  }

  function duplicateActiveScene() {
    const script = getScript();
    const idx = getActiveSceneIndex();
    const res = duplicateSceneInScript(script, idx, {
      sceneAudioBuffers: getAudioBuffers(),
      sceneVideoClips: getVideoClips()
    });
    if (!res.ok) return res;
    onSelectScene(res.activeIndex, { fromTimeline: true });
    onScriptMutated({ reason: "duplicate", activeIndex: res.activeIndex });
    refresh();
    return res;
  }

  function deleteActiveScene() {
    const script = getScript();
    const idx = getActiveSceneIndex();
    const res = deleteSceneFromScript(script, idx, {
      sceneAudioBuffers: getAudioBuffers(),
      sceneVideoClips: getVideoClips()
    });
    if (!res.ok) return res;
    onSelectScene(res.activeIndex, { fromTimeline: true });
    onScriptMutated({ reason: "delete", activeIndex: res.activeIndex });
    refresh();
    return res;
  }

  function applyAiArrangement({ respectManualOverrides = false } = {}) {
    const script = getScript();
    if (!script?.scenes?.length) return { ok: false };
    const res = buildAiTimelinePlan(script, {
      audioBuffersMap: getAudioBuffers(),
      respectManualOverrides
    });
    if (res.ok) {
      if (presenterController && presenterController.getConfig().mode === "without_presenter") {
        // Never silently force presenter back on if user explicitly picked without_presenter!
      } else if (presenterController) {
        presenterController.setConfig({ mode: "per_scene" });
      }
      onScriptMutated({ reason: "ai_timeline_arrange", updatedCount: res.updatedCount });
      refresh();
      setPlayheadSec(playheadSec, { scrubPreview: true });
    }
    return res;
  }

  function refresh({ forceInspector = false } = {}) {
    renderTracksOnly();
    const activeEl = typeof document !== "undefined" ? document.activeElement : null;
    const isEditingInspector =
      !forceInspector &&
      activeEl &&
      inspectorBodyEl?.contains(activeEl) &&
      ["INPUT", "TEXTAREA", "SELECT"].includes(activeEl.tagName);
    if (!isEditingInspector) {
      renderInspector();
    }
    if (playheadSec > lastComputed.totalDurationSec) {
      playheadSec = Math.max(0, lastComputed.totalDurationSec);
    }
    updatePlayheadVisual();
    updatePlayButtonState();
  }

  // Ruler Scrubbing (Pointer drag smoothly scrubs playhead across all 6 tracks!)
  function scrubFromClientX(clientX) {
    if (!rulerEl) return;
    const rect = rulerEl.getBoundingClientRect();
    const relX = Math.max(0, clientX - rect.left);
    const sec = relX / pxPerSec();
    setPlayheadSec(sec, { scrubPreview: true, syncScene: true });
  }

  rulerEl?.addEventListener("pointerdown", (e) => {
    stopLocalPreviewTicker();
    isScrubbing = true;
    scrubFromClientX(e.clientX);
    const onMove = (ev) => {
      if (isScrubbing) scrubFromClientX(ev.clientX);
    };
    const onUp = () => {
      isScrubbing = false;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });

  // Toolbar Bindings
  collapseBtn?.addEventListener("click", () => {
    isCollapsed = !isCollapsed;
    dockEl.classList.toggle("collapsed", isCollapsed);
    collapseBtn.textContent = isCollapsed ? "▲ Buka Timeline" : "▼ Lipat";
  });

  zoomInput?.addEventListener("input", (e) => setZoom(Number(e.target.value) / 100));
  zoomOutBtn?.addEventListener("click", () => setZoom(zoom - 0.25));
  zoomInBtn?.addEventListener("click", () => setZoom(zoom + 0.25));

  startBtn?.addEventListener("click", () => {
    stopLocalPreviewTicker();
    setPlayheadSec(0, { scrubPreview: true, syncScene: true });
  });

  prevBtn?.addEventListener("click", () => {
    stopLocalPreviewTicker();
    const curIdx = getActiveSceneIndex();
    const prevIdx = Math.max(0, curIdx - 1);
    onSelectScene(prevIdx, { fromTimeline: true });
    const sp = lastComputed.spans[prevIdx];
    if (sp) setPlayheadSec(sp.startSec, { scrubPreview: true });
    refresh();
  });

  nextBtn?.addEventListener("click", () => {
    stopLocalPreviewTicker();
    const total = lastComputed.spans.length;
    if (!total) return;
    const nextIdx = Math.min(total - 1, getActiveSceneIndex() + 1);
    onSelectScene(nextIdx, { fromTimeline: true });
    const sp = lastComputed.spans[nextIdx];
    if (sp) setPlayheadSec(sp.startSec, { scrubPreview: true });
    refresh();
  });

  playBtn?.addEventListener("click", () => {
    if (getIsPlaying()) {
      onTogglePlay({ action: "stop" });
      stopLocalPreviewTicker();
      return;
    }
    if (isLocalPreviewPlaying) {
      stopLocalPreviewTicker();
      return;
    }
    // If recorded audio exists, delegate to full Studio playback; otherwise run smooth real-time timeline scrubber preview!
    const audioMap = getAudioBuffers();
    if (audioMap && audioMap.size > 0) {
      onTogglePlay({ action: "play", startSec: playheadSec });
      updatePlayButtonState();
    } else if (lastComputed.totalDurationSec > 0) {
      isLocalPreviewPlaying = true;
      localPlayStartPerf = performance.now();
      localPlayStartSec = playheadSec >= lastComputed.totalDurationSec - 0.05 ? 0 : playheadSec;
      updatePlayButtonState();
      const tick = (now) => {
        if (!isLocalPreviewPlaying) return;
        const nextT = localPlayStartSec + (now - localPlayStartPerf) / 1000;
        if (nextT >= lastComputed.totalDurationSec) {
          setPlayheadSec(lastComputed.totalDurationSec, { scrubPreview: true, syncScene: true });
          stopLocalPreviewTicker();
          return;
        }
        setPlayheadSec(nextT, { scrubPreview: true, syncScene: true });
        previewTickerId = requestAnimationFrame(tick);
      };
      previewTickerId = requestAnimationFrame(tick);
    }
  });

  addBtn?.addEventListener("click", () => onAddScene());
  dupBtn?.addEventListener("click", () => duplicateActiveScene());
  delBtn?.addEventListener("click", () => deleteActiveScene());
  moveLeftBtn?.addEventListener("click", () => {
    const idx = getActiveSceneIndex();
    if (idx > 0) reorderScene(idx, idx - 1);
  });
  moveRightBtn?.addEventListener("click", () => {
    const idx = getActiveSceneIndex();
    const total = getScript()?.scenes?.length || 0;
    if (idx < total - 1) reorderScene(idx, idx + 1);
  });
  aiArrangeBtn?.addEventListener("click", () => applyAiArrangement({ respectManualOverrides: false }));

  inspectorTabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeInspectorTab = btn.dataset.tlTab || "scene";
      renderInspector();
    });
  });

  refresh();

  return {
    refresh,
    setPlayheadSec,
    getPlayheadSec: () => playheadSec,
    setZoom,
    getZoom: () => zoom,
    reorderScene,
    duplicateActiveScene,
    deleteActiveScene,
    applyAiArrangement,
    setActiveTab(tabId) {
      activeInspectorTab = tabId || "scene";
      renderInspector();
    },
    syncLivePlayback(sceneIndex, sceneElapsedSec) {
      const sp = lastComputed.spans[sceneIndex];
      if (!sp) return;
      playheadSec = Math.min(lastComputed.totalDurationSec, sp.startSec + Math.max(0, sceneElapsedSec));
      updatePlayheadVisual();
      updatePlayButtonState();
    },
    getStateSnapshot() {
      return {
        trackIds: [...TIMELINE_TRACK_IDS],
        totalDurationSec: lastComputed.totalDurationSec,
        playheadSec: Number(playheadSec.toFixed(3)),
        zoom,
        activeSceneIndex: getActiveSceneIndex(),
        activeInspectorTab,
        isCollapsed,
        spans: lastComputed.spans.map((s) => ({
          sceneIndex: s.sceneIndex,
          startSec: s.startSec,
          endSec: s.endSec,
          durationSec: s.durationSec,
          hasDurationOverride: s.hasDurationOverride,
          transitionStyle: s.transitionStyle,
          cameraShot3d: s.cameraShot3d,
          cameraMotion2d: s.cameraMotion2d,
          workerAction: s.workerAction,
          audioSync: s.audioSync,
          subtitleCount: s.subtitleCount
        }))
      };
    }
  };
}
