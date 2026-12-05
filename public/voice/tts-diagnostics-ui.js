// MaouEdu TTS Reliability & Complete Error Diagnostics Panel UI (Modular ESM)
// Displays full unsliced multiline error diagnostics, chronological provider attempt history,
// Retry/Fallback details, Request ID, Copy Log button, and client-side secret sanitization.

const PROVIDER_LABELS = Object.freeze({
  gemini_free: "Custom Trained 91% Voice (Algenib + DSP)",
  elevenlabs: "ElevenLabs API (Non-Production)",
  azure_neural: "Azure Neural TTS (Non-Production)",
  piper_neural: "Piper Neural VITS (Non-Production)",
  piper_neural_backup: "Piper Neural VITS (Non-Production)",
  gtts_baritone: "gTTS Baritone (Non-Production)"
});

function escapeHtml(str = "") {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getProviderLabel(p = "") {
  return PROVIDER_LABELS[String(p || "").toLowerCase()] || p || "-";
}

/**
 * Second-layer client-side secret sanitizer so browser exceptions (network, WASM, Piper)
 * can NEVER expose localStorage API keys, tokens, Authorization headers, or passwords.
 */
export function sanitizeClientTtsLog(rawText = "", extraSecrets = []) {
  let out = String(rawText ?? "");
  if (!out) return "";

  const known = new Set();
  try {
    for (const k of ["maou_gemini_key", "maou_el_key", "maou_sumopod_key", "maou_access_pin", "maou_kaggle_key"]) {
      const val = String(localStorage.getItem(k) || "").trim();
      if (val) {
        for (const p of val.split(/[\s,;]+/)) {
          if (p.trim().length >= 6) known.add(p.trim());
        }
      }
    }
  } catch {}

  for (const s of Array.isArray(extraSecrets) ? extraSecrets : [extraSecrets]) {
    const clean = String(s || "").trim();
    if (clean.length >= 6) known.add(clean);
  }

  for (const sec of Array.from(known).sort((a, b) => b.length - a.length)) {
    if (out.includes(sec)) out = out.split(sec).join("[REDACTED_SECRET]");
  }

  return out
    .replace(/([?&](?:key|api_key|apikey|token|access_token|secret|password|pin)=)([^&\s"'<>\\]+)/gi, "$1[REDACTED]")
    .replace(/AIzaSy[0-9A-Za-z_-]{10,}/g, "[REDACTED_GEMINI_KEY]")
    .replace(/sb_secret_[0-9A-Za-z_-]{6,}/g, "[REDACTED_SUPABASE_SECRET]")
    .replace(/eyJhbGciOi[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[REDACTED_JWT]")
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, "$1[REDACTED_TOKEN]")
    .replace(/((?:xi-api-key|x-api-key|x-access-pin|ocp-apim-subscription-key|authorization|apikey)\s*[:=]\s*["']?)([^\r\n"',;}\s\\]+)/gi, "$1[REDACTED]")
    .replace(/((?:[a-z0-9_-]*_)?(?:password|passwd|pwd|secret|api_key|apiKey|access_token|refresh_token|service_role_key)\s*[:=]\s*["']?)([^\r\n"',;}\s\\]+)/gi, "$1[REDACTED]")
    .replace(/\bsk_[0-9a-f]{20,}\b/gi, "[REDACTED_API_KEY]")
    .replace(/\bsk-[A-Za-z0-9_-]{16,}\b/gi, "[REDACTED_API_KEY]")
    .replace(/\bgsk_[A-Za-z0-9_-]{16,}\b/gi, "[REDACTED_API_KEY]");
}

function formatTimeLocal(iso = "") {
  if (!iso) return "-";
  try {
    return new Date(iso).toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  } catch {
    return iso;
  }
}

export function formatClientCopyLogText(report = {}) {
  if (report.copyableLogText && !report._clientMerged) return report.copyableLogText;
  const ved = report.voiceErrorDetails || null;
  const lines = [
    `=== MAOUEDU TTS DIAGNOSTIC REPORT ===`,
    `Request ID      : ${report.requestId || "-"}`,
    `Scene           : ${report.sceneIndex != null ? `Scene #${report.sceneIndex + 1}` : "-"}`,
    `Overall Status  : ${report.overallStatus || "-"}`,
    `Production Voice: ${ved?.productionVoiceDisplayName || "Custom Trained 91% Voice"}`,
    ...(ved
      ? [
          `Trained Model   : ${ved.trainedModel || "-"}`,
          `Inference Runtime: ${ved.inferenceRuntime || "-"}`,
          `Voice Profile   : ${ved.voiceProfile || "-"}`,
          `Error Category  : ${ved.errorCategory || "-"}`,
          `Retry Attempts  : ${ved.retryAttempts ?? report.totalRetries ?? 0}`,
          `Audio Gen Status: ${ved.audioGenerationStatus || "-"}`
        ]
      : []),
    `Active Provider : ${report.activeProviderLabel || getProviderLabel(report.activeProvider)} (${report.activeModel || "-"} / ${report.activeVoice || "-"})`,
    `Fallback Used   : ${report.fallbackUsed ? "YA" : "TIDAK"}${report.fallbackReason ? ` (${report.fallbackReason})` : ""}`,
    `Cache / Dedupe  : cacheHit=${Boolean(report.cacheHit)} | deduped=${Boolean(report.deduped)}`,
    `Total Duration  : ${report.totalDurationMs ?? 0} ms | Total Retries: ${report.totalRetries ?? 0}`,
    `Started At      : ${report.startedAt || "-"}`,
    `Completed At    : ${report.completedAt || "-"}`,
    `Summary         : ${report.fullSummary || report.shortSummary || "-"}`,
    `--- PROVIDER ATTEMPT HISTORY (${(report.attempts || []).length} events) ---`
  ];
  for (const a of report.attempts || []) {
    lines.push(
      `[#${a.attemptIndex}] ${a.timestamp || "-"} | ${a.providerLabel || getProviderLabel(a.provider)} | model=${a.model || "-"} | voice=${a.voice || "-"} | status=${a.status} | http=${a.httpStatus ?? "-"} | code=${a.errorCode || "OK"} | retry=${a.retryNumber ?? 0} | duration=${a.durationMs ?? 0}ms | fallback=${a.fallbackStatus || "-"}`
    );
    if (a.retryAfterMs) lines.push(`     Retry-After : ${a.retryAfterMs} ms`);
    if (a.rootCause) lines.push(`     Penyebab    : ${a.rootCause}`);
    if (a.nextAction) lines.push(`     Tindakan    : ${a.nextAction}`);
    if (a.rawErrorSanitized) {
      lines.push(`     Detail Error:\n       ${String(a.rawErrorSanitized).replace(/\n/g, "\n       ")}`);
    }
  }
  return sanitizeClientTtsLog(lines.join("\n"));
}

/**
 * Merges server diagnostics + browser-side attempts (e.g. client retry, Piper WASM, or gTTS last-resort)
 * into one unified chronological report without losing ANY earlier provider attempt.
 */
export function buildMergedTtsReport({
  requestId = "",
  sceneIndex = null,
  serverDiagnostics = null,
  extraAttempts = [],
  overallStatus = "",
  activeProvider = "",
  activeModel = "",
  activeVoice = "",
  fallbackUsed = null,
  fallbackReason = "",
  cacheHit = false,
  deduped = false,
  shortSummary = "",
  fullSummary = "",
  voiceErrorDetails = null,
  startedAtMs = null
} = {}) {
  const base = serverDiagnostics && typeof serverDiagnostics === "object" ? serverDiagnostics : {};
  const combinedAttempts = [];

  const pushClean = (a) => {
    if (!a || typeof a !== "object") return;
    combinedAttempts.push({
      attemptIndex: combinedAttempts.length + 1,
      provider: String(a.provider || ""),
      providerLabel: a.providerLabel || getProviderLabel(a.provider),
      model: String(a.model || ""),
      voice: String(a.voice || ""),
      keySlot: String(a.keySlot || ""),
      status: String(a.status || "failed"),
      httpStatus: a.httpStatus == null ? null : Number(a.httpStatus),
      errorCode: a.errorCode ? String(a.errorCode) : null,
      rawErrorSanitized: sanitizeClientTtsLog(a.rawErrorSanitized || a.rawError || ""),
      timestamp: a.timestamp || new Date().toISOString(),
      durationMs: Math.max(0, Math.round(Number(a.durationMs) || 0)),
      retryNumber: Math.max(0, Number(a.retryNumber) || 0),
      retryAfterMs: Math.max(0, Math.round(Number(a.retryAfterMs) || 0)),
      rootCause: sanitizeClientTtsLog(a.rootCause || ""),
      nextAction: sanitizeClientTtsLog(a.nextAction || ""),
      fallbackStatus: String(a.fallbackStatus || "primary")
    });
  };

  for (const a of Array.isArray(base.attempts) ? base.attempts : []) pushClean(a);
  for (const a of Array.isArray(extraAttempts) ? extraAttempts : []) pushClean(a);

  const finalStatus = overallStatus || base.overallStatus || "failed";
  const finalProvider = activeProvider || base.activeProvider || "";
  const finalModel = activeModel || base.activeModel || "";
  const finalVoice = activeVoice || base.activeVoice || "";
  const finalFallbackUsed = fallbackUsed == null ? Boolean(base.fallbackUsed) : Boolean(fallbackUsed);
  const totalRetries = combinedAttempts.filter((a) => (a.retryNumber || 0) > 0).length;
  const nowIso = new Date().toISOString();
  const totalDur =
    startedAtMs != null
      ? Math.max(base.totalDurationMs || 0, Date.now() - startedAtMs)
      : base.totalDurationMs || combinedAttempts.reduce((acc, x) => acc + (x.durationMs || 0), 0);

  let computedFull = sanitizeClientTtsLog(fullSummary || base.fullSummary || "");
  if (!computedFull && finalStatus === "failed") {
    const lines = combinedAttempts
      .filter((a) => a.status === "failed" || a.status === "skipped")
      .map(
        (a) =>
          `• ${a.providerLabel} (${a.model || "-"}): [${a.errorCode || "ERR"}${a.httpStatus ? ` HTTP ${a.httpStatus}` : ""}] ${a.rootCause || a.rawErrorSanitized}`
      );
    computedFull = `Seluruh provider TTS gagal dicoba:\n${lines.join("\n")}`;
  }

  let computedShort = sanitizeClientTtsLog(shortSummary || base.shortSummary || "");
  if (!computedShort) {
    if (finalStatus === "success" || finalStatus === "cached") {
      computedShort = finalFallbackUsed
        ? `Fallback: ${getProviderLabel(finalProvider)}`
        : `${getProviderLabel(finalProvider)} aktif`;
    } else {
      const lastFail = [...combinedAttempts].reverse().find((a) => a.status === "failed");
      computedShort = lastFail
        ? `${lastFail.providerLabel} gagal (${lastFail.errorCode || `HTTP ${lastFail.httpStatus || "?"}`})`
        : "Semua provider TTS gagal";
    }
  }

  const report = {
    requestId: requestId || base.requestId || `tts_client_${Date.now().toString(36)}`,
    sceneIndex,
    overallStatus: finalStatus,
    activeProvider: finalProvider,
    activeProviderLabel: getProviderLabel(finalProvider),
    activeModel: finalModel,
    activeVoice: finalVoice,
    fallbackUsed: finalFallbackUsed,
    fallbackReason: sanitizeClientTtsLog(fallbackReason || base.fallbackReason || ""),
    cacheHit: Boolean(cacheHit || base.cacheHit),
    deduped: Boolean(deduped || base.deduped),
    totalDurationMs: Math.round(totalDur),
    totalRetries,
    startedAt: base.startedAt || (startedAtMs ? new Date(startedAtMs).toISOString() : nowIso),
    completedAt: nowIso,
    shortSummary: computedShort,
    fullSummary: computedFull,
    voiceErrorDetails: voiceErrorDetails || base.voiceErrorDetails || null,
    attempts: combinedAttempts,
    _clientMerged: true
  };
  report.copyableLogText = formatClientCopyLogText(report);
  return report;
}

function statusPillBadgeHtml(status = "") {
  if (status === "success") return `<span class="tts-diag-badge badge-ok">✅ BERHASIL</span>`;
  if (status === "cached") return `<span class="tts-diag-badge badge-cache">⚡ CACHE</span>`;
  if (status === "delegated") return `<span class="tts-diag-badge badge-warn">🧠 DELEGASI</span>`;
  if (status === "skipped") return `<span class="tts-diag-badge badge-skip">⏭️ DILEWATI</span>`;
  return `<span class="tts-diag-badge badge-err">❌ GAGAL</span>`;
}

export function initMaouTtsDiagnosticsUI() {
  const modalEl = document.getElementById("ttsDiagnosticsModal");
  const closeBtn = document.getElementById("closeTtsDiagnosticsBtn");
  const openTopBtn = document.getElementById("openTtsDiagnosticsBtn");
  const voicePillEl = document.getElementById("voiceStatusPill");
  const copyLogBtn = document.getElementById("ttsDiagCopyLogBtn");
  const clearBtn = document.getElementById("ttsDiagClearBtn");
  const copyFeedbackEl = document.getElementById("ttsDiagCopyFeedback");
  const historyTabsEl = document.getElementById("ttsDiagHistoryTabs");
  const summaryGridEl = document.getElementById("ttsDiagSummaryGrid");
  const fullErrorPreEl = document.getElementById("ttsDiagFullErrorPre");
  const attemptsListEl = document.getElementById("ttsDiagAttemptsList");

  const reports = [];
  let selectedRequestId = "";

  function updateTopbarTrigger() {
    if (!openTopBtn) return;
    const latest = reports[0];
    if (!latest) {
      openTopBtn.classList.add("hidden");
      return;
    }
    openTopBtn.classList.remove("hidden");
    const hasErr = latest.overallStatus === "failed";
    const hasFb = latest.fallbackUsed;
    openTopBtn.classList.toggle("is-error", hasErr);
    openTopBtn.classList.toggle("is-fallback", !hasErr && hasFb);
    openTopBtn.textContent = hasErr
      ? "🔍 Detail Error"
      : hasFb
        ? "🔍 Log Fallback"
        : "🔍 Log TTS";
    openTopBtn.title = `Buka Panel Diagnostik TTS (${latest.requestId})`;
  }

  function recordReport(report) {
    if (!report || typeof report !== "object") return null;
    const idx = reports.findIndex((r) => r.requestId === report.requestId);
    if (idx >= 0) reports.splice(idx, 1);
    reports.unshift(report);
    if (reports.length > 30) reports.length = 30;
    selectedRequestId = report.requestId;
    updateTopbarTrigger();
    if (modalEl && !modalEl.classList.contains("hidden")) {
      renderPanel(selectedRequestId);
    }
    return report;
  }

  function getActiveReport(targetIdOrScene = null) {
    if (typeof targetIdOrScene === "string" && targetIdOrScene) {
      const hit = reports.find((r) => r.requestId === targetIdOrScene);
      if (hit) return hit;
    }
    if (typeof targetIdOrScene === "number") {
      const hit = reports.find((r) => r.sceneIndex === targetIdOrScene);
      if (hit) return hit;
    }
    if (selectedRequestId) {
      const hit = reports.find((r) => r.requestId === selectedRequestId);
      if (hit) return hit;
    }
    return reports[0] || null;
  }

  function renderPanel(target = null) {
    const active = getActiveReport(target);
    if (active) selectedRequestId = active.requestId;

    if (historyTabsEl) {
      if (!reports.length) {
        historyTabsEl.innerHTML = `<span class="tts-diag-empty-hint">Belum ada riwayat request TTS pada sesi ini.</span>`;
      } else {
        historyTabsEl.innerHTML = reports
          .slice(0, 10)
          .map((r) => {
            const isSel = active && r.requestId === active.requestId;
            const icon = r.overallStatus === "failed" ? "❌" : r.fallbackUsed ? "🟡" : r.cacheHit ? "⚡" : "✅";
            const label = r.sceneIndex != null ? `Scene #${r.sceneIndex + 1}` : "TTS";
            return `<button type="button" class="tts-diag-tab ${isSel ? "active" : ""}" data-req-id="${escapeHtml(r.requestId)}">${icon} ${label} • ${escapeHtml(r.activeProviderLabel || "Gagal")}</button>`;
          })
          .join("");
        historyTabsEl.querySelectorAll(".tts-diag-tab").forEach((btn) => {
          btn.addEventListener("click", () => renderPanel(btn.dataset.reqId));
        });
      }
    }

    if (!active) {
      if (summaryGridEl) {
        summaryGridEl.innerHTML = `<div class="tts-diag-empty">Belum ada data diagnostik TTS. Buat suara atau klik tombol "Tes" pada scene untuk melihat log lengkap.</div>`;
      }
      if (fullErrorPreEl) fullErrorPreEl.textContent = "Belum ada error atau aktivitas TTS.";
      if (attemptsListEl) attemptsListEl.innerHTML = "";
      return;
    }

    const overallBadge =
      active.overallStatus === "failed"
        ? `<span class="tts-diag-overall err">❌ GAGAL (Semua Provider Dicoba)</span>`
        : active.fallbackUsed
          ? `<span class="tts-diag-overall warn">🟡 FALLBACK AKTIF</span>`
          : active.cacheHit
            ? `<span class="tts-diag-overall cache">⚡ BERHASIL (CACHE)</span>`
            : `<span class="tts-diag-overall ok">✅ BERHASIL</span>`;

    if (summaryGridEl) {
      const ved = active.voiceErrorDetails || null;
      summaryGridEl.innerHTML = `
        <div class="tts-diag-kpi">
          <span class="tts-diag-kpi-lbl">Status Keseluruhan</span>
          <div class="tts-diag-kpi-val">${overallBadge}</div>
        </div>
        <div class="tts-diag-kpi">
          <span class="tts-diag-kpi-lbl">Production Voice &amp; Model</span>
          <div class="tts-diag-kpi-val"><strong>${escapeHtml(ved?.productionVoiceDisplayName || "Custom Trained 91% Voice")}</strong><small>${escapeHtml(ved?.trainedModel || active.activeModel || "maou_overlord_algenib_dsp_v1")} • ${escapeHtml(ved?.voiceProfile || active.activeVoice || "maou_overlord (Algenib)")}</small></div>
        </div>
        <div class="tts-diag-kpi">
          <span class="tts-diag-kpi-lbl">Inference Runtime</span>
          <div class="tts-diag-kpi-val"><code>${escapeHtml(ved?.inferenceRuntime || active.activeModel || "Gemini Free Style-Aware TTS + Broadcast DSP")}</code><small>${ved?.errorCategory ? `Error Category: ${escapeHtml(ved.errorCategory)}` : `Status: ${escapeHtml(ved?.audioGenerationStatus || active.overallStatus)}`}</small></div>
        </div>
        <div class="tts-diag-kpi">
          <span class="tts-diag-kpi-lbl">Durasi / Retry / Fallback</span>
          <div class="tts-diag-kpi-val"><strong>${active.totalDurationMs} ms</strong><small>Retry: ${ved?.retryAttempts ?? active.totalRetries} • Fallback: ${active.fallbackUsed ? "YA" : "TIDAK (Blocked)"}</small></div>
        </div>
        <div class="tts-diag-kpi">
          <span class="tts-diag-kpi-lbl">Request ID &amp; Audio Status</span>
          <div class="tts-diag-kpi-val"><code>${escapeHtml(active.requestId)}</code><small>${escapeHtml(ved?.audioGenerationStatus || active.overallStatus)} • ${escapeHtml(formatTimeLocal(active.completedAt))}</small></div>
        </div>
      `;
    }

    if (fullErrorPreEl) {
      const fullLines = [
        active.fullSummary || active.shortSummary || "-",
        active.fallbackReason ? `\nPemicu Fallback:\n${active.fallbackReason}` : ""
      ]
        .filter(Boolean)
        .join("\n");
      fullErrorPreEl.textContent = fullLines;
    }

    if (attemptsListEl) {
      const list = active.attempts || [];
      if (!list.length) {
        attemptsListEl.innerHTML = `<div class="tts-diag-empty">Tidak ada percobaan provider tercatat.</div>`;
      } else {
        attemptsListEl.innerHTML = list
          .map((a) => {
            const rawBlock = a.rawErrorSanitized
              ? `<div class="tts-attempt-raw-wrap"><span class="tts-attempt-lbl">Detail Error Asli (Tersanitasi &amp; Utuh):</span><pre class="tts-diag-multiline">${escapeHtml(a.rawErrorSanitized)}</pre></div>`
              : "";
            const retryAfterMeta = a.retryAfterMs ? `<span>⏱️ Retry-After: <strong>${a.retryAfterMs} ms</strong></span>` : "";
            const keySlotMeta = a.keySlot ? `<span>🔑 Slot: <code>${escapeHtml(a.keySlot)}</code></span>` : "";
            return `
              <div class="tts-attempt-card state-${escapeHtml(a.status)}">
                <div class="tts-attempt-head">
                  <div class="tts-attempt-title">
                    <span class="tts-attempt-num">#${a.attemptIndex}</span>
                    <strong>${escapeHtml(a.providerLabel || getProviderLabel(a.provider))}</strong>
                    ${statusPillBadgeHtml(a.status)}
                    <span class="tts-attempt-fb">${escapeHtml(a.fallbackStatus || "primary")}</span>
                  </div>
                  <div class="tts-attempt-time">${escapeHtml(formatTimeLocal(a.timestamp))} • <strong>${a.durationMs} ms</strong></div>
                </div>
                <div class="tts-attempt-meta">
                  <span>🤖 Model: <code>${escapeHtml(a.model || "-")}</code></span>
                  <span>🎙️ Voice: <code>${escapeHtml(a.voice || "-")}</code></span>
                  ${keySlotMeta}
                  <span>🌐 HTTP: <strong>${a.httpStatus ?? "-"}</strong></span>
                  <span>🏷️ Code: <code>${escapeHtml(a.errorCode || "OK")}</code></span>
                  <span>🔁 Retry: <strong>${a.retryNumber ?? 0}</strong></span>
                  ${retryAfterMeta}
                </div>
                ${a.rootCause ? `<div class="tts-attempt-row"><span class="tts-attempt-lbl">Penyebab:</span> <span>${escapeHtml(a.rootCause)}</span></div>` : ""}
                ${a.nextAction ? `<div class="tts-attempt-row"><span class="tts-attempt-lbl">Tindakan Selanjutnya:</span> <span>${escapeHtml(a.nextAction)}</span></div>` : ""}
                ${rawBlock}
              </div>`;
          })
          .join("");
      }
    }
  }

  function openPanel(targetIdOrScene = null) {
    renderPanel(targetIdOrScene);
    modalEl?.classList.remove("hidden");
  }

  function closePanel() {
    modalEl?.classList.add("hidden");
  }

  /**
   * Renders a clean, non-truncated short notification inside a scene card's audio status element
   * alongside an interactive "🔍 Detail Error" button that opens the full multiline diagnostic panel.
   */
  function attachSceneStatusAction(statusEl, report, shortText = "", isError = false) {
    if (!statusEl) return;
    statusEl.innerHTML = "";
    const txtSpan = document.createElement("span");
    txtSpan.textContent = shortText || report?.shortSummary || "⚠️ Suara gagal";
    statusEl.appendChild(txtSpan);

    if (report && (isError || report.fallbackUsed || (report.attempts || []).some((a) => a.status === "failed"))) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `tts-inline-detail-btn ${isError ? "is-error" : "is-fallback"}`;
      btn.textContent = isError ? "🔍 Detail Error" : "🔍 Log";
      btn.title = "Lihat riwayat provider, penyebab error lengkap, dan salin log diagnostik";
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openPanel(report.requestId);
      });
      statusEl.appendChild(document.createTextNode(" "));
      statusEl.appendChild(btn);
    }
  }

  openTopBtn?.addEventListener("click", () => openPanel());
  voicePillEl?.addEventListener("click", () => {
    if (reports.length) openPanel();
  });
  closeBtn?.addEventListener("click", closePanel);
  modalEl?.addEventListener("click", (e) => {
    if (e.target === modalEl) closePanel();
  });

  copyLogBtn?.addEventListener("click", async () => {
    const active = getActiveReport();
    if (!active) return;
    const text = formatClientCopyLogText(active);
    let copied = false;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {}
    if (!copied) {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand("copy");
        ta.remove();
      } catch {}
    }
    if (copyFeedbackEl) {
      copyFeedbackEl.textContent = copied ? "✅ Log diagnostik tersalin ke clipboard!" : "⚠️ Gagal salin otomatis — pilih teks di bawah";
      copyFeedbackEl.classList.remove("hidden");
      setTimeout(() => copyFeedbackEl.classList.add("hidden"), 3000);
    }
  });

  clearBtn?.addEventListener("click", () => {
    reports.length = 0;
    selectedRequestId = "";
    updateTopbarTrigger();
    renderPanel();
  });

  return {
    recordReport,
    openPanel,
    closePanel,
    renderPanel,
    attachSceneStatusAction,
    getReports: () => [...reports],
    getLatestReport: () => reports[0] || null,
    getCopyText: (id) => {
      const r = getActiveReport(id);
      return r ? formatClientCopyLogText(r) : "";
    }
  };
}
