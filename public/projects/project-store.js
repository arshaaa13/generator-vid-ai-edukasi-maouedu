// MaouEdu Sprint 4 — Dual-Layer Project Persistence Store (Supabase Cloud + LocalStorage Fallback)
// Guarantees ZERO draft loss when Supabase is offline/unmigrated, optimistic revision conflict protection,
// 1-click re-sync on recovery, and full hydration of all Sprint 1–4 creative fields & legacy scripts.
// NEVER touches or expects any Supabase service_role key (communicates strictly with `/api/projects`).

const PROJECTS_INDEX_KEY = "maou_video_projects_v1";
const ACTIVE_PROJECT_KEY = "maou_active_project_id_v1";
const LAST_DRAFT_KEY = "maou_last_draft_v1";

function generateClientProjectId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `proj_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  }
  return `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function deriveAspectRatio(exportQuality = "720x1280", explicit = "") {
  if (["9:16", "1:1", "16:9"].includes(explicit)) return explicit;
  if (exportQuality === "1080x1080") return "1:1";
  if (exportQuality === "1280x720" || exportQuality === "1920x1080") return "16:9";
  return "9:16";
}

function deepCleanSnapshot(obj) {
  try {
    return JSON.parse(
      JSON.stringify(obj, (key, value) => {
        if (key === "audioBuffer" || key === "videoEl" || key === "pcm") return undefined;
        if (key === "audioBase64" && typeof value === "string" && value.length > 2000) return undefined;
        return value;
      })
    );
  } catch {
    return {};
  }
}

/**
 * Hydrates ANY saved project or legacy script lacking Sprint 1–4 fields safely without throwing.
 */
export function hydrateProjectRecord(raw = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  const rawScript = src.script && typeof src.script === "object" ? src.script : src.script_json || {};
  const rawScenes = Array.isArray(rawScript.scenes) ? rawScript.scenes : [];

  const scenes = rawScenes.map((sc, idx) => {
    const phase = String(sc?.phase || (idx === 0 ? "HOOK" : "JADI")).toUpperCase();
    const narration = String(sc?.narration || "");
    const plainNarration = String(sc?.plainNarration || narration.replace(/\[([^\]]+)\]/g, "$1"));
    const sync = sc?.audioSync && typeof sc.audioSync === "object" ? sc.audioSync : {};
    const mcPlacement = sc?.mcPlacement || (phase === "TAPI" ? "presenter-right" : "presenter-left");
    return {
      ...sc,
      sceneNumber: idx + 1,
      phase,
      narration,
      plainNarration,
      mcPose: sc?.mcPose || (phase === "TAPI" ? "sarcastic" : phase === "CLIMAX" ? "eureka" : "explaining"),
      mcPlacement,
      transitionStyle: sc?.transitionStyle || (idx === 0 ? "cut" : "slide_left"),
      transitionDurationSec: Number.isFinite(Number(sc?.transitionDurationSec))
        ? Number(sc.transitionDurationSec)
        : idx === 0
          ? 0
          : 0.24,
      audioSync: {
        offsetSec: Number.isFinite(Number(sync.offsetSec)) ? Number(sync.offsetSec) : 0,
        playbackRate: Number.isFinite(Number(sync.playbackRate)) ? Number(sync.playbackRate) : 1.0,
        volume: Number.isFinite(Number(sync.volume)) ? Number(sync.volume) : 1.0,
        muted: Boolean(sync.muted)
      },
      subtitleVisible: sc?.subtitleVisible !== false,
      subtitleOffsetY: Number.isFinite(Number(sc?.subtitleOffsetY)) ? Number(sc.subtitleOffsetY) : 0,
      presenter:
        sc?.presenter && typeof sc.presenter === "object"
          ? sc.presenter
          : {
              visible: true,
              placement: mcPlacement === "presenter-right" ? "right" : "left",
              scale: 1.0,
              expression: phase === "TAPI" ? "serious" : phase === "CLIMAX" ? "eureka" : "explaining",
              gesture: "auto",
              showFocusPointer: phase === "JADI",
              focusTargetLabel: String(sc?.componentLabel || "").slice(0, 28)
            },
      timeline:
        sc?.timeline && typeof sc.timeline === "object"
          ? sc.timeline
          : { recommendedDurationSec: 4.2, manualEdited: false }
    };
  });

  const exportQuality = String(src.exportQuality || src.exportConfig?.exportQuality || "720x1280");
  const aspectRatio = deriveAspectRatio(exportQuality, src.aspectRatio || src.exportConfig?.aspectRatio || "");
  const renderMode = src.renderMode === "classic_3d" ? "classic_3d" : "anime_mappa";
  const presenterMode = ["with_presenter", "without_presenter", "per_scene"].includes(src.presenterMode || src.presenterConfig?.mode)
    ? (src.presenterMode || src.presenterConfig?.mode)
    : "with_presenter";
  const nowIso = new Date().toISOString();

  return {
    id: src.id || null,
    clientProjectId: src.clientProjectId || src.client_project_id || generateClientProjectId(),
    title: String(src.title || rawScript.title || "Proyek Tanpa Judul").trim().slice(0, 160),
    topic: String(src.topic || rawScript.topic || "").trim(),
    status: ["draft", "ready", "exported", "archived"].includes(src.status) ? src.status : "draft",
    renderMode,
    presenterMode,
    aspectRatio,
    exportQuality,
    sceneCount: scenes.length,
    totalDurationSec: Number.isFinite(Number(src.totalDurationSec)) ? Number(src.totalDurationSec) : 0,
    revision: Number.isFinite(Number(src.revision)) && Number(src.revision) >= 1 ? Number(src.revision) : 1,
    baseRevision: Number.isFinite(Number(src.baseRevision)) ? Number(src.baseRevision) : (Number(src.revision) || null),
    script: {
      ...rawScript,
      title: rawScript.title || src.title || "Proyek Tanpa Judul",
      topic: rawScript.topic || src.topic || "",
      scenes
    },
    presenterConfig: {
      mode: presenterMode,
      placement: "auto",
      scale: 1.0,
      expression: "auto",
      gesture: "auto",
      showFocusPointer: true,
      ...(src.presenterConfig && typeof src.presenterConfig === "object" ? src.presenterConfig : {})
    },
    timelineConfig: {
      zoom: 1.0,
      playheadSec: 0,
      activeSceneIndex: 0,
      activeInspectorTab: "scene",
      isCollapsed: false,
      ...(src.timelineConfig && typeof src.timelineConfig === "object" ? src.timelineConfig : {})
    },
    voiceConfig: {
      voiceMode: "free:maou_overlord",
      toggleSfx: true,
      toggleBgm: true,
      toggleYellowSubtitles: true,
      toggleMcOverlay: presenterMode !== "without_presenter",
      ...(src.voiceConfig && typeof src.voiceConfig === "object" ? src.voiceConfig : {})
    },
    exportConfig: {
      exportQuality,
      aspectRatio,
      fps: 30,
      includeBgm: true,
      renderMode,
      ...(src.exportConfig && typeof src.exportConfig === "object" ? src.exportConfig : {})
    },
    metadata: {
      schemaVersion: 4,
      ...(src.metadata && typeof src.metadata === "object" ? src.metadata : {})
    },
    syncState: src.syncState || "local_only",
    lastSyncError: src.lastSyncError || "",
    conflictRemoteProject: src.conflictRemoteProject || null,
    createdAt: src.createdAt || nowIso,
    updatedAt: src.updatedAt || nowIso,
    localUpdatedAt: src.localUpdatedAt || src.updatedAt || nowIso,
    remoteUpdatedAt: src.remoteUpdatedAt || null
  };
}

export class MaouProjectStore {
  constructor({
    storage = typeof localStorage !== "undefined" ? localStorage : null,
    fetchFn = typeof fetch !== "undefined" ? fetch.bind(globalThis) : null,
    getAccessPin = () => "",
    apiBase = "/api/projects",
    onStatusChange = () => {}
  } = {}) {
    this.storage = storage;
    this.fetchFn = fetchFn;
    this.getAccessPin = getAccessPin;
    this.apiBase = apiBase;
    this.onStatusChange = onStatusChange;
    this.onProjectRenamed = () => {};
    this.activeClientProjectId = this._readRaw(ACTIVE_PROJECT_KEY) || "";
    this.cloudStatus = "unknown"; // "online" | "offline" | "schema_missing" | "auth_required" | "unknown"
    this.lastStatusMessage = "Siap menyimpan proyek";
  }

  _readRaw(key) {
    try {
      return this.storage ? this.storage.getItem(key) : null;
    } catch {
      return null;
    }
  }

  _writeRaw(key, val) {
    try {
      if (this.storage) this.storage.setItem(key, val);
      return true;
    } catch {
      return false;
    }
  }

  _readLocalMap() {
    try {
      const raw = this._readRaw(PROJECTS_INDEX_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  _writeLocalMap(mapObj) {
    return this._writeRaw(PROJECTS_INDEX_KEY, JSON.stringify(mapObj || {}));
  }

  _buildHeaders(extra = {}) {
    const h = { "Content-Type": "application/json", ...extra };
    const pin = String(this.getAccessPin?.() || "").trim();
    if (pin) h["X-Access-Pin"] = pin;
    return h;
  }

  _emitStatus(state, message) {
    this.lastStatusMessage = message;
    this.onStatusChange({ state, message, cloudStatus: this.cloudStatus, activeClientProjectId: this.activeClientProjectId });
  }

  setActiveProjectId(clientProjectId) {
    this.activeClientProjectId = String(clientProjectId || "");
    this._writeRaw(ACTIVE_PROJECT_KEY, this.activeClientProjectId);
  }

  getActiveLocalProject() {
    const map = this._readLocalMap();
    if (this.activeClientProjectId && map[this.activeClientProjectId]) {
      return hydrateProjectRecord(map[this.activeClientProjectId]);
    }
    return this.getLastDraft();
  }

  getLastDraft() {
    try {
      const raw = this._readRaw(LAST_DRAFT_KEY);
      if (!raw) return null;
      return hydrateProjectRecord(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  listLocalProjects() {
    const map = this._readLocalMap();
    return Object.values(map)
      .map((p) => hydrateProjectRecord(p))
      .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  }

  /**
   * Writes snapshot strictly to localStorage first (instant, zero-loss draft persistence!).
   */
  saveLocalDraft(rawSnapshot = {}) {
    const map = this._readLocalMap();
    const existing = rawSnapshot.clientProjectId ? map[rawSnapshot.clientProjectId] : null;
    const nowIso = new Date().toISOString();
    const merged = hydrateProjectRecord({
      ...(existing || {}),
      ...deepCleanSnapshot(rawSnapshot),
      clientProjectId: rawSnapshot.clientProjectId || existing?.clientProjectId || this.activeClientProjectId || generateClientProjectId(),
      id: rawSnapshot.id ?? existing?.id ?? null,
      baseRevision: rawSnapshot.baseRevision ?? existing?.baseRevision ?? existing?.revision ?? null,
      syncState: existing?.syncState === "conflict" ? "conflict" : "pending_sync",
      updatedAt: nowIso,
      localUpdatedAt: nowIso
    });
    map[merged.clientProjectId] = merged;
    this._writeLocalMap(map);
    this._writeRaw(LAST_DRAFT_KEY, JSON.stringify(merged));
    this.setActiveProjectId(merged.clientProjectId);
    this._emitStatus("pending_sync", "💾 Draft lokal tersimpan");
    return merged;
  }

  /**
   * Creates a brand-new blank or populated project locally and attempts cloud creation.
   */
  async createProject(rawSnapshot = {}) {
    const freshId = generateClientProjectId();
    const draft = this.saveLocalDraft({
      ...rawSnapshot,
      id: null,
      clientProjectId: freshId,
      revision: 1,
      baseRevision: null,
      syncState: "pending_sync"
    });
    return this.saveProject(draft, { syncToCloud: true });
  }

  /**
   * Saves full project to localStorage FIRST, then syncs to `/api/projects` (Supabase) with conflict safety!
   * NEVER deletes local draft if Supabase fails!
   */
  async saveProject(rawSnapshot = {}, { syncToCloud = true, forceOverwrite = false } = {}) {
    const localSaved = this.saveLocalDraft(rawSnapshot);
    if (!syncToCloud || !this.fetchFn) {
      this._emitStatus("local_only", "💾 Tersimpan Lokal (Offline)");
      return { ok: true, source: "localStorage", synced: false, project: localSaved };
    }

    this._emitStatus("saving", "⏳ Menyimpan ke Supabase...");
    try {
      const resp = await this.fetchFn(this.apiBase, {
        method: "POST",
        headers: this._buildHeaders(),
        body: JSON.stringify({
          action: "save",
          ...localSaved,
          expectedRevision: localSaved.baseRevision,
          forceOverwrite
        })
      });
      const data = await resp.json().catch(() => ({}));

      if (resp.status === 409 && data?.conflict) {
        this.cloudStatus = "online";
        const map = this._readLocalMap();
        const conflicted = {
          ...localSaved,
          syncState: "conflict",
          lastSyncError: data.error || "Konflik versi dengan cloud.",
          conflictRemoteProject: data.remoteProject ? hydrateProjectRecord(data.remoteProject) : null
        };
        map[conflicted.clientProjectId] = conflicted;
        this._writeLocalMap(map);
        this._writeRaw(LAST_DRAFT_KEY, JSON.stringify(conflicted));
        this._emitStatus("conflict", "⚠️ Konflik versi — draft lokal aman");
        return {
          ok: false,
          conflict: true,
          synced: false,
          source: "localStorage",
          project: conflicted,
          remoteProject: conflicted.conflictRemoteProject,
          error: conflicted.lastSyncError
        };
      }

      if (resp.status === 401 || resp.status === 403) {
        this.cloudStatus = "auth_required";
        const map = this._readLocalMap();
        const retained = { ...localSaved, syncState: "pending_sync", lastSyncError: data.error || "PIN akses diperlukan." };
        map[retained.clientProjectId] = retained;
        this._writeLocalMap(map);
        this._emitStatus("pending_sync", "🔒 Tersimpan Lokal (PIN diperlukan untuk Cloud)");
        return { ok: true, synced: false, authRequired: true, source: "localStorage", project: retained, error: retained.lastSyncError };
      }

      if (!resp.ok || !data?.ok) {
        this.cloudStatus = data?.schemaReady === false ? "schema_missing" : "offline";
        const map = this._readLocalMap();
        const retained = {
          ...localSaved,
          syncState: "pending_sync",
          lastSyncError: data?.error || `HTTP ${resp.status}`
        };
        map[retained.clientProjectId] = retained;
        this._writeLocalMap(map);
        this._writeRaw(LAST_DRAFT_KEY, JSON.stringify(retained));
        this._emitStatus("pending_sync", "💾 Tersimpan Lokal (Pending Sync)");
        return {
          ok: true,
          synced: false,
          fallbackUsed: true,
          source: "localStorage",
          project: retained,
          error: retained.lastSyncError
        };
      }

      this.cloudStatus = "online";
      const syncedProj = hydrateProjectRecord({
        ...localSaved,
        ...data.project,
        clientProjectId: data.project?.clientProjectId || localSaved.clientProjectId,
        baseRevision: data.project?.revision || localSaved.revision,
        syncState: "synced",
        lastSyncError: "",
        conflictRemoteProject: null,
        remoteUpdatedAt: data.project?.updatedAt || new Date().toISOString()
      });
      const map = this._readLocalMap();
      map[syncedProj.clientProjectId] = syncedProj;
      this._writeLocalMap(map);
      this._writeRaw(LAST_DRAFT_KEY, JSON.stringify(syncedProj));
      this.setActiveProjectId(syncedProj.clientProjectId);
      this._emitStatus("synced", `☁️ Tersimpan Cloud (rev ${syncedProj.revision})`);
      return { ok: true, synced: true, source: "supabase", project: syncedProj };
    } catch (err) {
      this.cloudStatus = "offline";
      const map = this._readLocalMap();
      const retained = {
        ...localSaved,
        syncState: "pending_sync",
        lastSyncError: err?.message || "Koneksi jaringan gagal."
      };
      map[retained.clientProjectId] = retained;
      this._writeLocalMap(map);
      this._writeRaw(LAST_DRAFT_KEY, JSON.stringify(retained));
      this._emitStatus("pending_sync", "💾 Tersimpan Lokal (Offline — Pending Sync)");
      return {
        ok: true,
        synced: false,
        fallbackUsed: true,
        source: "localStorage",
        project: retained,
        error: retained.lastSyncError
      };
    }
  }

  /**
   * Lists merged Cloud + Local projects cleanly without duplicating entries or overwriting newer local drafts!
   */
  async listProjects({ search = "" } = {}) {
    const localList = this.listLocalProjects();
    const mergedByKey = new Map();
    for (const lp of localList) {
      mergedByKey.set(lp.clientProjectId || lp.id, lp);
    }

    let cloudProjects = [];
    let cloudError = "";
    if (this.fetchFn) {
      try {
        const qs = search ? `?q=${encodeURIComponent(search)}` : "";
        const resp = await this.fetchFn(`${this.apiBase}${qs}`, {
          method: "GET",
          headers: this._buildHeaders()
        });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data?.ok && Array.isArray(data.projects)) {
          this.cloudStatus = "online";
          cloudProjects = data.projects;
          for (const cp of cloudProjects) {
            const key = cp.clientProjectId || cp.id;
            const localMatch = mergedByKey.get(key);
            if (!localMatch) {
              mergedByKey.set(key, {
                ...cp,
                clientProjectId: cp.clientProjectId || cp.id,
                syncState: "synced",
                source: "supabase"
              });
            } else {
              // Preserve local pending edits without clobbering! Flag conflict if cloud revision jumped ahead!
              const localBase = Number(localMatch.baseRevision || localMatch.revision || 0);
              const cloudRev = Number(cp.revision || 1);
              const isLocalPending = localMatch.syncState === "pending_sync" || localMatch.syncState === "conflict";
              const hasConflict = isLocalPending && localBase > 0 && cloudRev > localBase;
              mergedByKey.set(key, {
                ...localMatch,
                id: cp.id || localMatch.id,
                remoteUpdatedAt: cp.updatedAt,
                syncState: hasConflict ? "conflict" : isLocalPending ? "pending_sync" : "synced",
                revision: Math.max(Number(localMatch.revision || 1), cloudRev)
              });
            }
          }
        } else {
          this.cloudStatus = resp.status === 401 || resp.status === 403 ? "auth_required" : data?.schemaReady === false ? "schema_missing" : "offline";
          cloudError = data?.error || `HTTP ${resp.status}`;
        }
      } catch (err) {
        this.cloudStatus = "offline";
        cloudError = err?.message || "Supabase offline";
      }
    }

    const q = String(search || "").trim().toLowerCase();
    const list = Array.from(mergedByKey.values())
      .filter((p) => !q || String(p.title || "").toLowerCase().includes(q) || String(p.topic || "").toLowerCase().includes(q))
      .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));

    return {
      ok: true,
      cloudStatus: this.cloudStatus,
      cloudError,
      projects: list
    };
  }

  /**
   * Opens a project by id or clientProjectId — respects newer local pending draft over older cloud copy!
   */
  async loadProject(idOrClientId, { preferCloud = false } = {}) {
    const map = this._readLocalMap();
    const localMatch =
      map[idOrClientId] ||
      Object.values(map).find((p) => p.id === idOrClientId || p.clientProjectId === idOrClientId) ||
      null;

    // If local has unsynced edits and user didn't explicitly ask to discard local for cloud, open local safely!
    if (localMatch && !preferCloud && (localMatch.syncState === "pending_sync" || localMatch.syncState === "local_only")) {
      const hydrated = hydrateProjectRecord(localMatch);
      this.setActiveProjectId(hydrated.clientProjectId);
      this._emitStatus(hydrated.syncState, "💾 Dibuka dari Draft Lokal (Pending Sync)");
      return { ok: true, source: "localStorage", project: hydrated };
    }

    if (this.fetchFn) {
      try {
        const resp = await this.fetchFn(`${this.apiBase}?id=${encodeURIComponent(idOrClientId)}`, {
          method: "GET",
          headers: this._buildHeaders()
        });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data?.ok && data.project) {
          this.cloudStatus = "online";
          const hydrated = hydrateProjectRecord({
            ...data.project,
            clientProjectId: data.project.clientProjectId || localMatch?.clientProjectId || data.project.id,
            baseRevision: data.project.revision,
            syncState: "synced",
            lastSyncError: "",
            conflictRemoteProject: null,
            remoteUpdatedAt: data.project.updatedAt
          });
          map[hydrated.clientProjectId] = hydrated;
          this._writeLocalMap(map);
          this._writeRaw(LAST_DRAFT_KEY, JSON.stringify(hydrated));
          this.setActiveProjectId(hydrated.clientProjectId);
          this._emitStatus("synced", `☁️ Proyek dibuka (rev ${hydrated.revision})`);
          return { ok: true, source: "supabase", project: hydrated };
        }
      } catch {}
    }

    if (localMatch) {
      const hydrated = hydrateProjectRecord(localMatch);
      this.setActiveProjectId(hydrated.clientProjectId);
      this._emitStatus(hydrated.syncState || "local_only", "💾 Dibuka dari Penyimpanan Lokal");
      return { ok: true, source: "localStorage", project: hydrated };
    }

    return { ok: false, error: "Proyek tidak ditemukan di cloud maupun lokal." };
  }

  async renameProject(idOrClientId, newTitle) {
    const cleanTitle = String(newTitle || "").trim();
    if (!cleanTitle || cleanTitle.length > 160) {
      return { ok: false, error: "Nama proyek wajib diisi (1–160 karakter)." };
    }

    const map = this._readLocalMap();
    const localKey = map[idOrClientId]
      ? idOrClientId
      : Object.keys(map).find((k) => map[k].id === idOrClientId || map[k].clientProjectId === idOrClientId);

    let updatedLocal = null;
    if (localKey) {
      const nowIso = new Date().toISOString();
      updatedLocal = hydrateProjectRecord({
        ...map[localKey],
        title: cleanTitle,
        script: { ...(map[localKey].script || {}), title: cleanTitle },
        syncState: "pending_sync",
        updatedAt: nowIso,
        localUpdatedAt: nowIso
      });
      map[localKey] = updatedLocal;
      this._writeLocalMap(map);
      if (this.activeClientProjectId === localKey) {
        this._writeRaw(LAST_DRAFT_KEY, JSON.stringify(updatedLocal));
      }
    }

    if (this.fetchFn) {
      try {
        const resp = await this.fetchFn(this.apiBase, {
          method: "PATCH",
          headers: this._buildHeaders(),
          body: JSON.stringify({
            action: "rename",
            id: updatedLocal?.id || idOrClientId,
            clientProjectId: updatedLocal?.clientProjectId || idOrClientId,
            title: cleanTitle
          })
        });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data?.ok && data.project) {
          this.cloudStatus = "online";
          const synced = hydrateProjectRecord({
            ...(updatedLocal || {}),
            ...data.project,
            title: cleanTitle,
            script: { ...((updatedLocal || data.project).script || {}), title: cleanTitle },
            baseRevision: data.project.revision,
            syncState: "synced"
          });
          map[synced.clientProjectId] = synced;
          this._writeLocalMap(map);
          if (this.activeClientProjectId === synced.clientProjectId) {
            this._writeRaw(LAST_DRAFT_KEY, JSON.stringify(synced));
          }
          this._emitStatus("synced", "☁️ Nama proyek diperbarui");
          this.onProjectRenamed?.(synced);
          return { ok: true, synced: true, source: "supabase", project: synced };
        }
      } catch {}
    }

    this._emitStatus("pending_sync", "💾 Nama diperbarui lokal (Pending Sync)");
    if (updatedLocal) this.onProjectRenamed?.(updatedLocal);
    return { ok: Boolean(updatedLocal), synced: false, source: "localStorage", project: updatedLocal };
  }

  async deleteProject(idOrClientId, { confirmed = false } = {}) {
    if (!confirmed) {
      return { ok: false, error: "Konfirmasi penghapusan diperlukan." };
    }

    const map = this._readLocalMap();
    const localKey = map[idOrClientId]
      ? idOrClientId
      : Object.keys(map).find((k) => map[k].id === idOrClientId || map[k].clientProjectId === idOrClientId);
    const cloudTargetId = (localKey && map[localKey]?.id) || idOrClientId;

    let cloudDeleted = false;
    if (this.fetchFn && cloudTargetId) {
      try {
        const resp = await this.fetchFn(`${this.apiBase}?id=${encodeURIComponent(cloudTargetId)}&confirm=1`, {
          method: "DELETE",
          headers: this._buildHeaders()
        });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data?.ok) {
          this.cloudStatus = "online";
          cloudDeleted = true;
        }
      } catch {}
    }

    if (localKey) {
      delete map[localKey];
      this._writeLocalMap(map);
      if (this.activeClientProjectId === localKey) {
        this.setActiveProjectId("");
        try { this.storage?.removeItem(LAST_DRAFT_KEY); } catch {}
      }
    }

    this._emitStatus(cloudDeleted ? "synced" : "local_only", "🗑️ Proyek dihapus");
    return { ok: true, cloudDeleted, deletedLocalKey: localKey || null };
  }

  /**
   * Re-syncs all pending/offline localStorage drafts back to Supabase once connection recovers!
   */
  async syncPendingProjects() {
    const locals = this.listLocalProjects().filter((p) => p.syncState === "pending_sync" || p.syncState === "local_only");
    let syncedCount = 0;
    let conflictCount = 0;
    let failedCount = 0;

    for (const p of locals) {
      const res = await this.saveProject(p, { syncToCloud: true, forceOverwrite: false });
      if (res.synced) syncedCount++;
      else if (res.conflict) conflictCount++;
      else failedCount++;
    }

    return {
      ok: failedCount === 0 && conflictCount === 0,
      attempted: locals.length,
      syncedCount,
      conflictCount,
      failedCount,
      cloudStatus: this.cloudStatus
    };
  }

  /**
   * Explicitly resolves a version conflict without accidental data loss.
   */
  async resolveConflict(clientProjectId, strategy = "keep_local") {
    const map = this._readLocalMap();
    const local = map[clientProjectId];
    if (!local) return { ok: false, error: "Draft lokal tidak ditemukan." };
    if (strategy === "use_cloud") {
      return this.loadProject(local.id || clientProjectId, { preferCloud: true });
    }
    return this.saveProject(local, { syncToCloud: true, forceOverwrite: true });
  }
}
