// MaouEdu Animation Evolution — Phase 6: Native Animation Quality Control Inspector Modal (Modular UI)
// Presents real-time Motion, Visual, Character Consistency, Camera Composition, and Audio Sync scores,
// lists detected defects with severity badges, and lets users apply actionable repairs before MP4 export!

import {
  inspectCanvasVisualFrame,
  runAnimationQualityAudit,
  applyQcRepairSuggestion
} from "../animation-core/animation-qc-engine.js";

function escapeHtml(str = "") {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function scoreColor(val = 0) {
  if (val >= 90) return "#10b981";
  if (val >= 75) return "#f59e0b";
  return "#f43f5e";
}

export function initAnimationQcInspector({
  buttonId = "timelineQcInspectBtn",
  getScript = () => null,
  getAudioBuffers = () => new Map(),
  getCanvas = () => null,
  getLatestTelemetry = () => null,
  onScriptMutated = () => {}
} = {}) {
  if (typeof document === "undefined") return null;
  const triggerBtn = document.getElementById(buttonId);
  if (!triggerBtn) return null;

  let modalEl = document.getElementById("maouAnimationQcModal");
  if (!modalEl) {
    modalEl = document.createElement("div");
    modalEl.id = "maouAnimationQcModal";
    modalEl.style.cssText =
      "display:none;position:fixed;inset:0;z-index:1200;background:rgba(5,6,11,0.82);backdrop-filter:blur(6px);align-items:center;justify-content:center;padding:16px;";
    modalEl.innerHTML = `
      <div style="width:min(680px,96vw);max-height:86vh;overflow:auto;background:#0e121e;border:1px solid rgba(245,158,11,0.38);border-radius:14px;padding:16px 18px;color:#f1f5f9;box-shadow:0 24px 64px rgba(0,0,0,0.65);">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(148,163,184,0.18);padding-bottom:10px;margin-bottom:12px;">
          <div>
            <div style="font-weight:800;font-size:0.95rem;color:#fbbf24;">🔬 MaouEdu Native Animation Quality Control</div>
            <div style="font-size:0.72rem;color:#94a3b8;">Inspeksi otomatis Motion • Visual • Konsistensi Karakter • Kamera • Sinkronisasi Audio</div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <button type="button" id="maouQcRescanBtn" class="btn btn-gold btn-sm">↻ Pindai Ulang</button>
            <button type="button" id="maouQcCloseBtn" class="presenter-mini-btn">✕ Tutup</button>
          </div>
        </div>
        <div id="maouQcBody"></div>
      </div>
    `;
    document.body.appendChild(modalEl);
  }

  const bodyEl = modalEl.querySelector("#maouQcBody");
  const closeBtn = modalEl.querySelector("#maouQcCloseBtn");
  const rescanBtn = modalEl.querySelector("#maouQcRescanBtn");
  let lastReport = null;

  function runAndRender() {
    const script = getScript();
    const audioBuffersMap = getAudioBuffers();
    const canvas = getCanvas();
    const latestTel = getLatestTelemetry();
    const snap = canvas ? inspectCanvasVisualFrame(canvas) : null;

    lastReport = runAnimationQualityAudit({
      script,
      audioBuffersMap,
      telemetryFrames: latestTel ? [latestTel] : [],
      visualSnapshots: snap ? [snap] : []
    });

    if (!bodyEl) return lastReport;
    const sc = lastReport.scores;
    const scorePill = (label, val) => `
      <div style="background:#131929;border:1px solid rgba(148,163,184,0.16);border-radius:10px;padding:8px 10px;text-align:center;">
        <div style="font-size:0.66rem;color:#94a3b8;margin-bottom:2px;">${label}</div>
        <div style="font-size:1.05rem;font-weight:800;color:${scoreColor(val)};">${val}/100</div>
      </div>
    `;

    const defectsHtml =
      lastReport.defects.length === 0
        ? `<div style="padding:10px 12px;border-radius:10px;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.35);font-size:0.78rem;color:#6ee7b7;">✅ Tidak ditemukan defect kritis atau peringatan pada inspeksi otomatis saat ini. Tetap lakukan review visual preview sebelum export final.</div>`
        : lastReport.defects
            .map((d) => {
              const sevColor = d.severity === "critical" ? "#f43f5e" : d.severity === "warning" ? "#f59e0b" : "#38bdf8";
              return `
                <div style="padding:8px 10px;border-radius:8px;background:#131929;border-left:3px solid ${sevColor};margin-bottom:6px;font-size:0.75rem;">
                  <div style="display:flex;justify-content:space-between;gap:8px;">
                    <strong style="color:${sevColor};text-transform:uppercase;">[${escapeHtml(d.severity)}] ${escapeHtml(d.code)}</strong>
                    <span style="color:#64748b;">${escapeHtml(d.domain)}</span>
                  </div>
                  <div style="color:#e2e8f0;margin-top:3px;">${escapeHtml(d.message)}</div>
                </div>
              `;
            })
            .join("");

    const repairsHtml =
      lastReport.repairSuggestions.length === 0
        ? ""
        : `
          <div style="margin-top:12px;">
            <div style="font-size:0.76rem;font-weight:700;color:#fbbf24;margin-bottom:6px;">🛠️ Saran Perbaikan Cepat</div>
            ${lastReport.repairSuggestions
              .map(
                (sug, i) => `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 10px;border-radius:8px;background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.28);margin-bottom:6px;">
                    <div style="font-size:0.74rem;">
                      <div style="font-weight:700;color:#fde68a;">${escapeHtml(sug.title)}</div>
                      <div style="color:#cbd5e1;">${escapeHtml(sug.description)}</div>
                    </div>
                    ${sug.autoFixable ? `<button type="button" class="btn btn-gold btn-sm" data-qc-fix-idx="${i}">Terapkan</button>` : ""}
                  </div>
                `
              )
              .join("")}
          </div>
        `;

    bodyEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;background:#131929;border:1px solid rgba(245,158,11,0.3);border-radius:12px;padding:10px 14px;margin-bottom:10px;">
        <div>
          <div style="font-size:0.7rem;color:#94a3b8;">SKOR KUALITAS ANIMASI KESELURUHAN</div>
          <div style="font-size:1.3rem;font-weight:900;color:${scoreColor(lastReport.overallScore)};">${lastReport.overallScore}/100 <span style="font-size:0.76rem;font-weight:600;color:#cbd5e1;">• ${escapeHtml(lastReport.grade)}</span></div>
        </div>
        <div style="text-align:right;font-size:0.72rem;color:#cbd5e1;">
          Audio Sync: <strong style="color:${lastReport.audioSyncStatus === "pass" ? "#10b981" : "#f59e0b"};">${escapeHtml(lastReport.audioSyncStatus.toUpperCase())}</strong><br/>
          Kritis: <strong>${lastReport.counts.critical}</strong> • Peringatan: <strong>${lastReport.counts.warning}</strong>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-bottom:12px;">
        ${scorePill("Motion", sc.motionQuality)}
        ${scorePill("Visual", sc.visualQuality)}
        ${scorePill("Karakter", sc.characterConsistency)}
        ${scorePill("Kamera", sc.cameraComposition)}
        ${scorePill("Audio", sc.audioSync)}
      </div>
      <div style="font-size:0.76rem;font-weight:700;color:#e2e8f0;margin-bottom:6px;">📋 Temuan Inspeksi (${lastReport.defects.length})</div>
      ${defectsHtml}
      ${repairsHtml}
    `;

    bodyEl.querySelectorAll("[data-qc-fix-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sIdx = Number(btn.dataset.qcFixIdx);
        const sug = lastReport?.repairSuggestions?.[sIdx];
        const curScript = getScript();
        if (sug && curScript) {
          const res = applyQcRepairSuggestion(curScript, sug);
          if (res.applied) {
            onScriptMutated({ reason: "qc_repair_applied", actionId: sug.actionId });
            runAndRender();
          }
        }
      });
    });

    return lastReport;
  }

  triggerBtn.addEventListener("click", () => {
    modalEl.style.display = "flex";
    runAndRender();
  });
  closeBtn?.addEventListener("click", () => {
    modalEl.style.display = "none";
  });
  rescanBtn?.addEventListener("click", () => runAndRender());
  modalEl.addEventListener("click", (e) => {
    if (e.target === modalEl) modalEl.style.display = "none";
  });

  return {
    open: () => {
      modalEl.style.display = "flex";
      return runAndRender();
    },
    close: () => {
      modalEl.style.display = "none";
    },
    runAudit: runAndRender,
    getLastReport: () => lastReport
  };
}
