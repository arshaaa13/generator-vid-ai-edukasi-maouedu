// MaouEdu Sprint 4 — Server-Side Video Projects & Timeline Persistence Adapter (Supabase REST)
// NEVER import from `public/`. NEVER expose SUPABASE_SECRET_KEY to browser clients.
// Features: strict validation, optimistic revision conflict protection, legacy payload hydration,
// and clean PGRST205 / offline detection so frontend falls back seamlessly to localStorage!

import {
  isSupabaseConfigured,
  supabaseDelete,
  supabaseInsert,
  supabaseSelect,
  supabaseUpdate
} from "./server.js";

const TABLE = "video_projects";
const MAX_PAYLOAD_BYTES = 2_400_000;

export const VALID_RENDER_MODES = Object.freeze(["anime_mappa", "classic_3d"]);
export const VALID_PRESENTER_MODES = Object.freeze(["with_presenter", "without_presenter", "per_scene"]);
export const VALID_ASPECT_RATIOS = Object.freeze(["9:16", "1:1", "16:9"]);
export const VALID_PROJECT_STATUSES = Object.freeze(["draft", "ready", "exported", "archived"]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CLIENT_ID_RE = /^[a-zA-Z0-9_-]{4,80}$/;

export function isValidUuid(val) {
  return UUID_RE.test(String(val || "").trim());
}

export function isValidClientProjectId(val) {
  return CLIENT_ID_RE.test(String(val || "").trim());
}

function isSchemaMissingError(resp) {
  const errTxt = String(resp?.error || "").toLowerCase();
  const code = String(resp?.data?.code || "").toUpperCase();
  return (
    code === "PGRST205" ||
    code === "42P01" ||
    errTxt.includes("could not find the table") ||
    errTxt.includes("does not exist") ||
    errTxt.includes("schema cache")
  );
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function normalizeAspectFromQuality(quality = "720x1280", explicitAspect = "") {
  if (VALID_ASPECT_RATIOS.includes(explicitAspect)) return explicitAspect;
  const q = String(quality || "").trim();
  if (q === "1080x1080") return "1:1";
  if (q === "1280x720" || q === "1920x1080") return "16:9";
  return "9:16";
}

function stripUnsafeBinaryBlobs(obj) {
  if (!obj || typeof obj !== "object") return obj;
  try {
    const cleaned = JSON.parse(
      JSON.stringify(obj, (key, value) => {
        // Never persist giant raw base64 audio payloads or DOM elements inside Postgres jsonb
        if (key === "audioBuffer" || key === "videoEl" || key === "pcm") return undefined;
        if (key === "audioBase64" && typeof value === "string" && value.length > 2000) return undefined;
        return value;
      })
    );
    return cleaned;
  } catch {
    return {};
  }
}

/**
 * Safely hydrates any legacy or Sprint 1–4 project row into a uniform, backward-compatible shape.
 */
export function normalizeLoadedProject(row) {
  if (!row || typeof row !== "object") return null;
  const rawScript = row.script_json && typeof row.script_json === "object" ? row.script_json : {};
  const scenes = Array.isArray(rawScript.scenes)
    ? rawScript.scenes.map((sc, idx) => {
        const phase = String(sc?.phase || (idx === 0 ? "HOOK" : "JADI")).toUpperCase();
        const plainNarration = String(sc?.plainNarration || sc?.narration || "").replace(/\[([^\]]+)\]/g, "$1");
        const sync = sc?.audioSync && typeof sc.audioSync === "object" ? sc.audioSync : {};
        return {
          ...sc,
          sceneNumber: idx + 1,
          phase,
          plainNarration,
          mcPose: sc?.mcPose || (phase === "TAPI" ? "sarcastic" : phase === "CLIMAX" ? "eureka" : "explaining"),
          mcPlacement: sc?.mcPlacement || (phase === "TAPI" ? "presenter-right" : "presenter-left"),
          transitionStyle: sc?.transitionStyle || (idx === 0 ? "cut" : "slide_left"),
          transitionDurationSec: Number.isFinite(Number(sc?.transitionDurationSec)) ? Number(sc.transitionDurationSec) : idx === 0 ? 0 : 0.24,
          audioSync: {
            offsetSec: Number.isFinite(Number(sync.offsetSec)) ? Number(sync.offsetSec) : 0,
            playbackRate: Number.isFinite(Number(sync.playbackRate)) ? Number(sync.playbackRate) : 1.0,
            volume: Number.isFinite(Number(sync.volume)) ? Number(sync.volume) : 1.0,
            muted: Boolean(sync.muted)
          },
          presenter:
            sc?.presenter && typeof sc.presenter === "object"
              ? sc.presenter
              : {
                  visible: true,
                  placement: sc?.mcPlacement === "presenter-right" ? "right" : "left",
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
      })
    : [];

  const renderMode = VALID_RENDER_MODES.includes(row.render_mode) ? row.render_mode : "anime_mappa";
  const presenterMode = VALID_PRESENTER_MODES.includes(row.presenter_mode) ? row.presenter_mode : "with_presenter";
  const exportQuality = String(row.export_quality || row.export_config?.exportQuality || "720x1280");
  const aspectRatio = normalizeAspectFromQuality(exportQuality, row.aspect_ratio || row.export_config?.aspectRatio || "");

  return {
    id: row.id || null,
    clientProjectId: row.client_project_id || row.clientProjectId || null,
    title: String(row.title || rawScript.title || "Proyek MaouEdu").trim().slice(0, 160),
    topic: String(row.topic || rawScript.topic || "").trim(),
    status: VALID_PROJECT_STATUSES.includes(row.status) ? row.status : "draft",
    renderMode,
    presenterMode,
    aspectRatio,
    exportQuality,
    sceneCount: Number.isFinite(Number(row.scene_count)) ? Number(row.scene_count) : scenes.length,
    totalDurationSec: Number.isFinite(Number(row.total_duration_sec)) ? Number(row.total_duration_sec) : 0,
    revision: Number.isFinite(Number(row.revision)) && Number(row.revision) >= 1 ? Number(row.revision) : 1,
    script: {
      ...rawScript,
      title: rawScript.title || row.title || "Proyek MaouEdu",
      topic: rawScript.topic || row.topic || "",
      scenes
    },
    presenterConfig: {
      mode: presenterMode,
      placement: "auto",
      scale: 1.0,
      expression: "auto",
      gesture: "auto",
      showFocusPointer: true,
      ...(row.presenter_config && typeof row.presenter_config === "object" ? row.presenter_config : {})
    },
    timelineConfig: {
      zoom: 1.0,
      playheadSec: 0,
      activeSceneIndex: 0,
      activeInspectorTab: "scene",
      isCollapsed: false,
      ...(row.timeline_config && typeof row.timeline_config === "object" ? row.timeline_config : {})
    },
    voiceConfig: {
      voiceMode: "free:maou_overlord",
      toggleSfx: true,
      toggleBgm: true,
      toggleYellowSubtitles: true,
      toggleMcOverlay: presenterMode !== "without_presenter",
      ...(row.voice_config && typeof row.voice_config === "object" ? row.voice_config : {})
    },
    exportConfig: {
      exportQuality,
      aspectRatio,
      fps: 30,
      includeBgm: true,
      ...(row.export_config && typeof row.export_config === "object" ? row.export_config : {})
    },
    metadata: {
      schemaVersion: 4,
      ...(row.metadata && typeof row.metadata === "object" ? row.metadata : {})
    },
    isArchived: Boolean(row.is_archived),
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString()
  };
}

/**
 * Validates and compiles an incoming API payload into a strict Postgres row object.
 */
export function validateAndBuildProjectRow(payload = {}, { requireTitle = true } = {}) {
  const src = payload && typeof payload === "object" ? payload : {};
  const rawTitle = String(src.title ?? src.script?.title ?? "").trim();
  if (requireTitle && (!rawTitle || rawTitle.length > 160)) {
    return { ok: false, status: 400, error: "Judul proyek wajib diisi (1–160 karakter)." };
  }

  const clientProjectId = src.clientProjectId || src.client_project_id || null;
  if (clientProjectId !== null && !isValidClientProjectId(clientProjectId)) {
    return { ok: false, status: 400, error: "Format clientProjectId tidak valid." };
  }

  const renderMode = VALID_RENDER_MODES.includes(src.renderMode || src.render_mode)
    ? (src.renderMode || src.render_mode)
    : "anime_mappa";
  const rawPresMode = src.presenterMode || src.presenter_mode || src.presenterConfig?.mode || "with_presenter";
  const presenterMode = VALID_PRESENTER_MODES.includes(rawPresMode) ? rawPresMode : "with_presenter";
  const exportQuality = String(src.exportQuality || src.export_quality || src.exportConfig?.exportQuality || "720x1280").slice(0, 24);
  const aspectRatio = normalizeAspectFromQuality(exportQuality, src.aspectRatio || src.aspect_ratio || src.exportConfig?.aspectRatio || "");
  const status = VALID_PROJECT_STATUSES.includes(src.status) ? src.status : "draft";

  const cleanScript = stripUnsafeBinaryBlobs(src.script || src.script_json || {});
  const scenes = Array.isArray(cleanScript?.scenes) ? cleanScript.scenes : [];
  const totalDurRaw = Number(src.totalDurationSec ?? src.total_duration_sec ?? src.timelineConfig?.totalDurationSec ?? 0);
  const totalDurationSec = Number.isFinite(totalDurRaw) ? Number(clamp(totalDurRaw, 0, 99999).toFixed(2)) : 0;

  const row = {
    ...(clientProjectId ? { client_project_id: String(clientProjectId).trim() } : {}),
    ...(rawTitle ? { title: rawTitle.slice(0, 160) } : {}),
    topic: String(src.topic ?? cleanScript?.topic ?? "").trim().slice(0, 300),
    status,
    render_mode: renderMode,
    presenter_mode: presenterMode,
    aspect_ratio: aspectRatio,
    export_quality: exportQuality,
    scene_count: scenes.length,
    total_duration_sec: totalDurationSec,
    script_json: cleanScript,
    presenter_config: stripUnsafeBinaryBlobs(src.presenterConfig || src.presenter_config || { mode: presenterMode }),
    timeline_config: stripUnsafeBinaryBlobs(src.timelineConfig || src.timeline_config || {}),
    voice_config: stripUnsafeBinaryBlobs(src.voiceConfig || src.voice_config || {}),
    export_config: stripUnsafeBinaryBlobs(src.exportConfig || src.export_config || { exportQuality, aspectRatio, fps: 30 }),
    metadata: stripUnsafeBinaryBlobs({
      schemaVersion: 4,
      ...(src.metadata && typeof src.metadata === "object" ? src.metadata : {})
    }),
    is_archived: Boolean(src.isArchived || src.is_archived)
  };

  const serializedBytes = Buffer.byteLength(JSON.stringify(row), "utf8");
  if (serializedBytes > MAX_PAYLOAD_BYTES) {
    return {
      ok: false,
      status: 413,
      error: `Ukuran payload proyek terlalu besar (${(serializedBytes / 1024 / 1024).toFixed(2)} MB > 2.4 MB).`
    };
  }

  return { ok: true, row, serializedBytes };
}

function buildLookupQuery(idOrClientId) {
  const clean = String(idOrClientId || "").trim();
  if (!clean) return null;
  if (isValidUuid(clean)) return `id=eq.${encodeURIComponent(clean)}`;
  if (isValidClientProjectId(clean)) return `client_project_id=eq.${encodeURIComponent(clean)}`;
  return null;
}

function mapSupabaseFailure(resp, actionLabel) {
  if (resp?.notConfigured) {
    return {
      ok: false,
      status: 503,
      supabaseOffline: true,
      schemaReady: false,
      fallbackRecommended: true,
      error: "Supabase belum dikonfigurasi — menggunakan penyimpanan lokal (localStorage)."
    };
  }
  if (isSchemaMissingError(resp)) {
    return {
      ok: false,
      status: 503,
      supabaseOffline: false,
      schemaReady: false,
      fallbackRecommended: true,
      error: "Tabel public.video_projects belum dimigrasi (jalankan 003_video_projects_timeline.sql)."
    };
  }
  return {
    ok: false,
    status: resp?.status >= 400 ? resp.status : 503,
    supabaseOffline: true,
    schemaReady: true,
    fallbackRecommended: true,
    error: resp?.error || `Gagal ${actionLabel} proyek di Supabase.`
  };
}

export async function listVideoProjects({ includeArchived = false, limit = 50, search = "" } = {}) {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      status: 503,
      supabaseOffline: true,
      schemaReady: false,
      fallbackRecommended: true,
      projects: [],
      error: "Supabase belum dikonfigurasi — menggunakan penyimpanan lokal."
    };
  }

  const safeLimit = Math.max(1, Math.min(100, Math.round(Number(limit) || 50)));
  const cols = [
    "id",
    "client_project_id",
    "title",
    "topic",
    "status",
    "render_mode",
    "presenter_mode",
    "aspect_ratio",
    "export_quality",
    "scene_count",
    "total_duration_sec",
    "revision",
    "is_archived",
    "created_at",
    "updated_at"
  ].join(",");

  const filters = [`select=${cols}`, "order=updated_at.desc", `limit=${safeLimit}`];
  if (!includeArchived) filters.push("is_archived=eq.false");

  const resp = await supabaseSelect(TABLE, filters.join("&"));
  if (!resp.ok) {
    return { ...mapSupabaseFailure(resp, "memuat daftar"), projects: [] };
  }

  let rows = Array.isArray(resp.data) ? resp.data : [];
  const q = String(search || "").trim().toLowerCase();
  if (q) {
    rows = rows.filter(
      (r) =>
        String(r.title || "").toLowerCase().includes(q) ||
        String(r.topic || "").toLowerCase().includes(q)
    );
  }

  return {
    ok: true,
    status: 200,
    source: "supabase",
    schemaReady: true,
    projects: rows.map((r) => ({
      id: r.id,
      clientProjectId: r.client_project_id || null,
      title: r.title,
      topic: r.topic || "",
      status: r.status || "draft",
      renderMode: r.render_mode || "anime_mappa",
      presenterMode: r.presenter_mode || "with_presenter",
      aspectRatio: r.aspect_ratio || "9:16",
      exportQuality: r.export_quality || "720x1280",
      sceneCount: Number(r.scene_count || 0),
      totalDurationSec: Number(r.total_duration_sec || 0),
      revision: Number(r.revision || 1),
      isArchived: Boolean(r.is_archived),
      createdAt: r.created_at,
      updatedAt: r.updated_at
    }))
  };
}

export async function getVideoProject(idOrClientId) {
  const match = buildLookupQuery(idOrClientId);
  if (!match) {
    return { ok: false, status: 400, error: "ID proyek tidak valid." };
  }
  if (!isSupabaseConfigured()) {
    return mapSupabaseFailure({ notConfigured: true }, "membuka");
  }
  const resp = await supabaseSelect(TABLE, `${match}&limit=1`);
  if (!resp.ok) return mapSupabaseFailure(resp, "membuka");
  const row = Array.isArray(resp.data) ? resp.data[0] : resp.data;
  if (!row) return { ok: false, status: 404, error: "Proyek tidak ditemukan." };
  return {
    ok: true,
    status: 200,
    source: "supabase",
    schemaReady: true,
    project: normalizeLoadedProject(row)
  };
}

export async function createVideoProject(payload = {}) {
  const built = validateAndBuildProjectRow(payload, { requireTitle: true });
  if (!built.ok) return built;
  if (!isSupabaseConfigured()) {
    return mapSupabaseFailure({ notConfigured: true }, "membuat");
  }

  // If clientProjectId already exists in Supabase, route through conflict-safe save!
  if (built.row.client_project_id) {
    const existing = await getVideoProject(built.row.client_project_id);
    if (existing.ok && existing.project) {
      return saveVideoProject(existing.project.id, payload);
    }
    if (existing.fallbackRecommended) return existing;
  }

  const insertRow = { ...built.row, revision: 1 };
  const resp = await supabaseInsert(TABLE, insertRow, { returning: true });
  if (!resp.ok) return mapSupabaseFailure(resp, "membuat");
  const saved = Array.isArray(resp.data) ? resp.data[0] : resp.data;
  return {
    ok: true,
    status: 201,
    source: "supabase",
    schemaReady: true,
    project: normalizeLoadedProject(saved)
  };
}

export async function saveVideoProject(idOrClientId, payload = {}) {
  const match = buildLookupQuery(idOrClientId || payload.id || payload.clientProjectId || payload.client_project_id);
  if (!match) {
    return createVideoProject(payload);
  }
  const built = validateAndBuildProjectRow(payload, { requireTitle: true });
  if (!built.ok) return built;
  if (!isSupabaseConfigured()) {
    return mapSupabaseFailure({ notConfigured: true }, "menyimpan");
  }

  // Fetch existing row first for optimistic revision conflict protection!
  const existingResp = await supabaseSelect(TABLE, `${match}&limit=1`);
  if (!existingResp.ok) return mapSupabaseFailure(existingResp, "menyimpan");
  const remoteRow = Array.isArray(existingResp.data) ? existingResp.data[0] : null;

  if (!remoteRow) {
    // Offline-created project syncing to cloud for the first time -> clean insert!
    const ins = await supabaseInsert(TABLE, { ...built.row, revision: 1 }, { returning: true });
    if (!ins.ok) return mapSupabaseFailure(ins, "menyimpan");
    const created = Array.isArray(ins.data) ? ins.data[0] : ins.data;
    return {
      ok: true,
      status: 201,
      source: "supabase",
      schemaReady: true,
      createdOnSync: true,
      project: normalizeLoadedProject(created)
    };
  }

  const remoteRev = Number(remoteRow.revision || 1);
  const expectedRev = Number.isFinite(Number(payload.expectedRevision ?? payload.baseRevision))
    ? Number(payload.expectedRevision ?? payload.baseRevision)
    : null;
  const forceOverwrite = Boolean(payload.forceOverwrite);

  // Prevent older client state from silently overwriting a newer cloud revision!
  if (!forceOverwrite && expectedRev !== null && remoteRev > expectedRev) {
    return {
      ok: false,
      conflict: true,
      status: 409,
      error: `Konflik versi proyek: versi cloud (rev ${remoteRev}) lebih baru dari draft lokal (base rev ${expectedRev}).`,
      remoteProject: normalizeLoadedProject(remoteRow)
    };
  }

  const patch = {
    ...built.row,
    revision: remoteRev + 1,
    updated_at: new Date().toISOString()
  };
  const upd = await supabaseUpdate(TABLE, `id=eq.${encodeURIComponent(remoteRow.id)}`, patch, { returning: true });
  if (!upd.ok) return mapSupabaseFailure(upd, "menyimpan");
  const updated = Array.isArray(upd.data) ? upd.data[0] : upd.data;
  return {
    ok: true,
    status: 200,
    source: "supabase",
    schemaReady: true,
    project: normalizeLoadedProject(updated)
  };
}

export async function renameVideoProject(idOrClientId, newTitle) {
  const match = buildLookupQuery(idOrClientId);
  if (!match) return { ok: false, status: 400, error: "ID proyek tidak valid." };
  const cleanTitle = String(newTitle || "").trim();
  if (!cleanTitle || cleanTitle.length > 160) {
    return { ok: false, status: 400, error: "Nama proyek baru wajib diisi (1–160 karakter)." };
  }
  if (!isSupabaseConfigured()) {
    return mapSupabaseFailure({ notConfigured: true }, "mengganti nama");
  }

  const cur = await supabaseSelect(TABLE, `${match}&select=id,revision,script_json&limit=1`);
  if (!cur.ok) return mapSupabaseFailure(cur, "mengganti nama");
  const row = Array.isArray(cur.data) ? cur.data[0] : null;
  if (!row) return { ok: false, status: 404, error: "Proyek tidak ditemukan." };

  const updatedScript = row.script_json && typeof row.script_json === "object"
    ? { ...row.script_json, title: cleanTitle }
    : { title: cleanTitle };

  const upd = await supabaseUpdate(
    TABLE,
    `id=eq.${encodeURIComponent(row.id)}`,
    {
      title: cleanTitle,
      script_json: updatedScript,
      revision: Number(row.revision || 1) + 1,
      updated_at: new Date().toISOString()
    },
    { returning: true }
  );
  if (!upd.ok) return mapSupabaseFailure(upd, "mengganti nama");
  const saved = Array.isArray(upd.data) ? upd.data[0] : upd.data;
  return {
    ok: true,
    status: 200,
    source: "supabase",
    schemaReady: true,
    project: normalizeLoadedProject(saved)
  };
}

export async function deleteVideoProject(idOrClientId, { confirmed = false } = {}) {
  const match = buildLookupQuery(idOrClientId);
  if (!match) return { ok: false, status: 400, error: "ID proyek tidak valid." };
  if (!confirmed) {
    return { ok: false, status: 400, error: "Penghapusan proyek membutuhkan konfirmasi eksplisit (confirmed: true)." };
  }
  if (!isSupabaseConfigured()) {
    return mapSupabaseFailure({ notConfigured: true }, "menghapus");
  }

  const del = await supabaseDelete(TABLE, match, { returning: true });
  if (!del.ok) return mapSupabaseFailure(del, "menghapus");
  const removed = Array.isArray(del.data) ? del.data : [];
  if (!removed.length) {
    return { ok: false, status: 404, error: "Proyek tidak ditemukan atau sudah terhapus." };
  }
  return {
    ok: true,
    status: 200,
    source: "supabase",
    schemaReady: true,
    deletedId: removed[0].id,
    deletedClientProjectId: removed[0].client_project_id || null
  };
}
