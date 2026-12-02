// MaouEdu Sprint 4 — Modular Project Management Bar & Modal UI
// Preserves 100% of MaouEdu obsidian/crimson/gold identity, 3-column layout, MC Raja Iblis branding,
// and Sprint 3 Timeline Dock while adding Create / Save / Rename / Load / Delete / Draft Recovery / Sync!

import { formatTimecode } from "../timeline-editor/timeline-engine.js";

function escapeHtml(str = "") {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatShortTime(iso = "") {
  if (!iso) return "-";
  try {
    const d = new Date(iso);
    return d.toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso.slice(0, 16);
  }
}

function syncBadgeHtml(syncState = "local_only") {
  if (syncState === "synced") return `<span class="proj-sync-pill synced">☁️ Cloud</span>`;
  if (syncState === "conflict") return `<span class="proj-sync-pill conflict">⚠️ Konflik</span>`;
  if (syncState === "pending_sync") return `<span class="proj-sync-pill pending">🟡 Pending Sync</span>`;
  return `<span class="proj-sync-pill local">💾 Lokal</span>`;
}

export function initMaouProjectManagerUI({
  store,
  captureSnapshot = () => null,
  applyLoadedProject = () => {},
  createBlankProjectScript = () => ({ title: "Proyek Baru MaouEdu", topic: "", scenes: [] }),
  onProjectChanged = () => {}
} = {}) {
  const activeNameEl = document.getElementById("activeProjectNameLabel");
  const statusPillEl = document.getElementById("projectSaveStatusPill");
  const saveBtn = document.getElementById("saveProjectBtn");
  const syncBtn = document.getElementById("syncProjectsBtn");
  const openModalBtn = document.getElementById("openProjectsModalBtn");
  const resumeDraftBanner = document.getElementById("resumeDraftBanner");
  const resumeDraftText = document.getElementById("resumeDraftText");
  const resumeDraftBtn = document.getElementById("resumeDraftBtn");
  const dismissDraftBtn = document.getElementById("dismissDraftBtn");

  const modalEl = document.getElementById("projectsModal");
  const closeModalBtn = document.getElementById("closeProjectsModalBtn");
  const newProjTitleInput = document.getElementById("newProjectTitleInput");
  const createNewProjBtn = document.getElementById("createNewProjectBtn");
  const renameActiveBtn = document.getElementById("renameActiveProjectBtn");
  const searchInput = document.getElementById("projectsSearchInput");
  const modalSyncBtn = document.getElementById("modalSyncPendingBtn");
  const modalStatusBox = document.getElementById("projectsModalStatusBox");
  const projectsListEl = document.getElementById("projectsListContainer");

  let autoSaveTimer = null;
  let lastRenderedProjects = [];

  function setStatusPill(state, text) {
    if (!statusPillEl) return;
    statusPillEl.textContent = text;
    statusPillEl.dataset.state = state || "idle";
    statusPillEl.className = `proj-status-pill state-${state || "idle"}`;
    const hasPending = store.listLocalProjects().some((p) => p.syncState === "pending_sync" || p.syncState === "local_only" || p.syncState === "conflict");
    syncBtn?.classList.toggle("hidden", !hasPending);
  }

  function updateActiveHeader(proj) {
    if (activeNameEl) {
      activeNameEl.textContent = proj?.title || "Draft Baru";
      activeNameEl.title = proj?.title ? `Proyek aktif: ${proj.title}` : "Belum ada proyek tersimpan";
    }
  }

  store.onStatusChange = ({ state, message }) => {
    setStatusPill(state, message);
  };

  store.onProjectRenamed = (renamedProj) => {
    if (!renamedProj) return;
    const isCurrent =
      renamedProj.clientProjectId === store.activeClientProjectId ||
      (renamedProj.id && renamedProj.id === store.activeClientProjectId);
    if (isCurrent) {
      updateActiveHeader(renamedProj);
      onProjectChanged(renamedProj);
    }
  };

  async function saveCurrent({ syncToCloud = true, forceOverwrite = false } = {}) {
    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = null;
    }
    const snap = captureSnapshot();
    if (!snap) {
      setStatusPill("local_only", "⚪ Belum ada scene untuk disimpan");
      return { ok: false, error: "Belum ada scene aktif." };
    }
    const res = await store.saveProject(snap, { syncToCloud, forceOverwrite });
    if (res.project) updateActiveHeader(res.project);
    if (modalEl && !modalEl.classList.contains("hidden")) {
      await refreshProjectList();
    }
    return res;
  }

  function scheduleAutoDraftSave() {
    if (autoSaveTimer) clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(() => {
      const snap = captureSnapshot();
      if (snap && snap.script?.scenes?.length) {
        const saved = store.saveLocalDraft(snap);
        updateActiveHeader(saved);
      }
    }, 900);
  }

  async function openProjectById(idOrClientId, { preferCloud = false } = {}) {
    const res = await store.loadProject(idOrClientId, { preferCloud });
    if (!res.ok || !res.project) {
      if (modalStatusBox) {
        modalStatusBox.textContent = `❌ ${res.error || "Gagal membuka proyek."}`;
        modalStatusBox.classList.remove("hidden");
      }
      return res;
    }
    applyLoadedProject(res.project);
    updateActiveHeader(res.project);
    resumeDraftBanner?.classList.add("hidden");
    modalEl?.classList.add("hidden");
    onProjectChanged(res.project);
    return res;
  }

  async function refreshProjectList() {
    if (!projectsListEl) return;
    const q = searchInput?.value || "";
    const res = await store.listProjects({ search: q });
    lastRenderedProjects = res.projects || [];

    if (modalStatusBox) {
      const statusMsg =
        res.cloudStatus === "online"
          ? `☁️ Supabase terhubung • ${lastRenderedProjects.length} proyek ditemukan`
          : res.cloudStatus === "schema_missing"
            ? `💾 Mode Fallback LocalStorage (tabel video_projects belum dimigrasi — draft lokal aman)`
            : res.cloudStatus === "auth_required"
              ? `🔒 Mode Lokal (masukkan Access PIN di ⚙️ API & Voice untuk sinkronisasi Cloud)`
              : `💾 Mode Fallback LocalStorage (Supabase offline — draft lokal aman & siap disinkronkan)`;
      modalStatusBox.textContent = statusMsg;
      modalStatusBox.classList.remove("hidden");
    }

    if (!lastRenderedProjects.length) {
      projectsListEl.innerHTML = `<div class="proj-empty">Belum ada proyek tersimpan. Buat proyek baru di atas atau simpan video yang sedang aktif.</div>`;
      return;
    }

    projectsListEl.innerHTML = lastRenderedProjects
      .map((p) => {
        const key = p.clientProjectId || p.id;
        const isCurrent = key === store.activeClientProjectId || (p.id && p.id === store.activeClientProjectId);
        const modeBadge = p.renderMode === "classic_3d" ? "👑 3D" : "⚔️ 2D MAPPA";
        const conflictBtns =
          p.syncState === "conflict"
            ? `<button type="button" class="btn btn-crimson btn-sm proj-keep-local-btn" data-key="${escapeHtml(key)}">Timpa Cloud (Lokal)</button>
               <button type="button" class="btn btn-secondary btn-sm proj-use-cloud-btn" data-key="${escapeHtml(key)}">Pakai Cloud</button>`
            : "";

        return `
          <div class="proj-item ${isCurrent ? "active" : ""}" data-proj-key="${escapeHtml(key)}">
            <div class="proj-item-main">
              <div class="proj-item-title-row">
                <strong>${escapeHtml(p.title)}</strong>
                ${syncBadgeHtml(p.syncState)}
                ${isCurrent ? `<span class="proj-active-tag">AKTIF</span>` : ""}
              </div>
              <div class="proj-item-meta">
                <span>${modeBadge}</span> •
                <span>${escapeHtml(p.aspectRatio || "9:16")}</span> •
                <span>${p.sceneCount || 0} scene</span> •
                <span>${formatTimecode(p.totalDurationSec || 0)}</span> •
                <span>rev ${p.revision || 1}</span> •
                <span>${formatShortTime(p.updatedAt)}</span>
              </div>
            </div>
            <div class="proj-item-actions">
              <button type="button" class="btn btn-gold btn-sm proj-open-btn" data-key="${escapeHtml(key)}">📂 Buka</button>
              <button type="button" class="btn btn-secondary btn-sm proj-rename-btn" data-key="${escapeHtml(key)}" data-title="${escapeHtml(p.title)}">✏️ Nama</button>
              ${conflictBtns}
              <button type="button" class="btn btn-secondary btn-sm proj-delete-btn" data-key="${escapeHtml(key)}" data-title="${escapeHtml(p.title)}">🗑️</button>
            </div>
          </div>`;
      })
      .join("");

    projectsListEl.querySelectorAll(".proj-open-btn").forEach((btn) => {
      btn.addEventListener("click", () => openProjectById(btn.dataset.key));
    });

    projectsListEl.querySelectorAll(".proj-rename-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const cur = btn.dataset.title || "";
        const next = typeof window !== "undefined" ? window.prompt("Ganti nama proyek:", cur) : cur;
        if (!next || !next.trim() || next.trim() === cur) return;
        const r = await store.renameProject(btn.dataset.key, next.trim());
        if (r.ok && r.project && btn.dataset.key === store.activeClientProjectId) {
          updateActiveHeader(r.project);
        }
        await refreshProjectList();
      });
    });

    projectsListEl.querySelectorAll(".proj-keep-local-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await store.resolveConflict(btn.dataset.key, "keep_local");
        await refreshProjectList();
      });
    });

    projectsListEl.querySelectorAll(".proj-use-cloud-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const res = await store.resolveConflict(btn.dataset.key, "use_cloud");
        if (res.ok && res.project) {
          applyLoadedProject(res.project);
          updateActiveHeader(res.project);
        }
        await refreshProjectList();
      });
    });

    projectsListEl.querySelectorAll(".proj-delete-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const title = btn.dataset.title || "proyek ini";
        const okConfirm = typeof window !== "undefined" ? window.confirm(`Hapus permanen "${title}"?`) : true;
        if (!okConfirm) return;
        await store.deleteProject(btn.dataset.key, { confirmed: true });
        await refreshProjectList();
      });
    });
  }

  // Button bindings
  saveBtn?.addEventListener("click", () => saveCurrent({ syncToCloud: true }));

  syncBtn?.addEventListener("click", async () => {
    setStatusPill("saving", "🔄 Menyinkronkan ke Cloud...");
    const res = await store.syncPendingProjects();
    if (res.syncedCount > 0 && res.failedCount === 0 && res.conflictCount === 0) {
      setStatusPill("synced", `☁️ ${res.syncedCount} proyek tersinkron!`);
    } else if (res.conflictCount > 0) {
      setStatusPill("conflict", `⚠️ ${res.conflictCount} konflik — buka 📂 Proyek`);
    } else {
      setStatusPill("pending_sync", "💾 Cloud belum terjangkau — draft lokal aman");
    }
    if (modalEl && !modalEl.classList.contains("hidden")) await refreshProjectList();
  });

  openModalBtn?.addEventListener("click", async () => {
    modalEl?.classList.remove("hidden");
    await refreshProjectList();
  });

  closeModalBtn?.addEventListener("click", () => modalEl?.classList.add("hidden"));
  modalEl?.addEventListener("click", (e) => {
    if (e.target === modalEl) modalEl.classList.add("hidden");
  });

  createNewProjBtn?.addEventListener("click", async () => {
    const title = (newProjTitleInput?.value || "").trim() || `Proyek MaouEdu ${new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`;
    const blankScript = createBlankProjectScript(title);
    const res = await store.createProject({
      title,
      topic: blankScript.topic || title,
      script: blankScript,
      sceneCount: blankScript.scenes.length
    });
    if (res.project) {
      applyLoadedProject(res.project);
      updateActiveHeader(res.project);
      if (newProjTitleInput) newProjTitleInput.value = "";
      modalEl?.classList.add("hidden");
      onProjectChanged(res.project);
    }
  });

  renameActiveBtn?.addEventListener("click", async () => {
    const active = store.getActiveLocalProject();
    if (!active) return;
    const next = typeof window !== "undefined" ? window.prompt("Ganti nama proyek aktif:", active.title) : active.title;
    if (!next || !next.trim()) return;
    const r = await store.renameProject(active.clientProjectId, next.trim());
    if (r.ok && r.project) updateActiveHeader(r.project);
    await refreshProjectList();
  });

  searchInput?.addEventListener("input", () => refreshProjectList());
  modalSyncBtn?.addEventListener("click", async () => {
    await store.syncPendingProjects();
    await refreshProjectList();
  });

  // Check on startup if a recoverable draft exists from a previous session / page reload!
  const lastDraft = store.getLastDraft();
  if (lastDraft && lastDraft.script?.scenes?.length && resumeDraftBanner) {
    updateActiveHeader(lastDraft);
    if (resumeDraftText) {
      resumeDraftText.textContent = `Draft terakhir tersedia: "${lastDraft.title}" (${lastDraft.script.scenes.length} scene • ${formatShortTime(lastDraft.updatedAt)})`;
    }
    resumeDraftBanner.classList.remove("hidden");
    setStatusPill(lastDraft.syncState || "local_only", lastDraft.syncState === "synced" ? "☁️ Draft Cloud Siap" : "💾 Draft Lokal Siap");
  }

  resumeDraftBtn?.addEventListener("click", () => {
    const draft = store.getLastDraft();
    if (draft) {
      applyLoadedProject(draft);
      updateActiveHeader(draft);
      resumeDraftBanner?.classList.add("hidden");
      onProjectChanged(draft);
    }
  });

  dismissDraftBtn?.addEventListener("click", () => {
    resumeDraftBanner?.classList.add("hidden");
  });

  return {
    saveCurrent,
    scheduleAutoDraftSave,
    openProjectById,
    refreshProjectList,
    openModal: async () => {
      modalEl?.classList.remove("hidden");
      await refreshProjectList();
    },
    closeModal: () => modalEl?.classList.add("hidden"),
    getStore: () => store
  };
}
