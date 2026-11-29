// Auto-Connected External GPU Worker (Kaggle / Google Colab ComfyUI + AnimateDiff-Lightning + LoRA)
// Handles:
// - Auto-discovery & registration of dynamic trycloudflare.com tunnels
// - Weekly GPU quota tracking (Kaggle 30h/week + 12h session countdown) with Supabase + tmp persistence
// - Dynamic ComfyUI /object_info inspection, Anime LoRA + Motion LoRA + mc_default.jpg Character Lock workflow dispatch
// - Async /prompt start -> /history poll -> /view MP4 retrieval (safe under Vercel 60s timeout)

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getSupabaseConfig, supabaseRest, supabaseUpsert } from "../supabase/server.js";

const WORKER_ID = "default_comfy_lora";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_ACTIVE_TICK_GAP_SEC = 180;
const MAX_RETURN_VIDEO_BYTES = 3_800_000;
const LOCAL_STATE_PATH = path.join(os.tmpdir(), "maouedu_gpu_worker_state.json");
const LOCAL_CONTROL_PATH = path.join(os.tmpdir(), "maouedu_gpu_remote_control.json");
const STORAGE_STATE_OBJECT = "_runtime/gpu_worker_state.json";
const STORAGE_CONTROL_OBJECT = "_runtime/gpu_remote_control.json";
const KAGGLE_API_BASE = "https://www.kaggle.com/api/v1";
const GITHUB_RAW_IPYNB_URL =
  "https://raw.githubusercontent.com/arshaaa13/generator-vid-ai-edukasi-maouedu/main/MaouEdu_Anime_LoRA_ComfyUI.ipynb";

const BLOCKED_HOSTS = new Set([
  "169.254.169.254",
  "metadata.google.internal",
  "metadata",
  "0.0.0.0"
]);

function getDefaultWeekResetIso(nowMs = Date.now()) {
  return new Date(nowMs + WEEK_MS).toISOString();
}

function createInitialState(nowMs = Date.now()) {
  const envUrl = normalizeComfyBaseUrl(process.env.COMFYUI_SERVER_URL || "") || "";
  return {
    workerId: WORKER_ID,
    tunnelUrl: envUrl,
    platform: envUrl ? "custom" : "kaggle",
    gpuName: "",
    gpuCount: 1,
    vramTotalGb: 0,
    vramFreeGb: 0,
    sessionStartedAt: null,
    lastHeartbeatAt: null,
    lastTickAt: null,
    sessionMaxHours: 12,
    weeklyLimitHours: 30,
    weeklyUsedSeconds: 0,
    weekResetAt: getDefaultWeekResetIso(nowMs),
    availableCheckpoints: [],
    availableLoras: [],
    availableMotionLoras: [],
    availableInputs: [],
    updatedAt: new Date(nowMs).toISOString()
  };
}

function createDefaultRemoteControl() {
  return {
    desiredState: "idle",
    stopRequested: false,
    commandId: "",
    kaggleKernelId: "",
    lastRemoteAction: "",
    lastRemoteAt: null,
    batchStatus: "",
    failureMessage: ""
  };
}

export async function loadRemoteControlState({ skipRemote = false } = {}) {
  let rc = globalThis.__maouGpuRemoteControl || null;
  if (!skipRemote) {
    const { configured, url, secretKey } = getSupabaseConfig();
    if (configured) {
      try {
        const headers = { apikey: secretKey };
        if (secretKey.startsWith("eyJ")) headers.Authorization = `Bearer ${secretKey}`;
        const resp = await fetch(`${url}/storage/v1/object/director-assets/${STORAGE_CONTROL_OBJECT}`, {
          method: "GET",
          headers,
          signal: AbortSignal.timeout(4500)
        });
        if (resp.ok) {
          const parsed = await resp.json();
          if (parsed && typeof parsed === "object") rc = parsed;
        }
      } catch {}
    }
  }
  if (!rc && fs.existsSync(LOCAL_CONTROL_PATH)) {
    try {
      rc = JSON.parse(fs.readFileSync(LOCAL_CONTROL_PATH, "utf-8"));
    } catch {}
  }
  const merged = { ...createDefaultRemoteControl(), ...(rc || {}) };
  globalThis.__maouGpuRemoteControl = merged;
  return merged;
}

export async function saveRemoteControlState(nextControl = {}) {
  const merged = { ...createDefaultRemoteControl(), ...nextControl };
  globalThis.__maouGpuRemoteControl = merged;
  try {
    fs.writeFileSync(LOCAL_CONTROL_PATH, JSON.stringify(merged, null, 2), "utf-8");
  } catch {}
  const { configured, url, secretKey } = getSupabaseConfig();
  if (configured) {
    try {
      const headers = {
        apikey: secretKey,
        "Content-Type": "application/json",
        "x-upsert": "true"
      };
      if (secretKey.startsWith("eyJ")) headers.Authorization = `Bearer ${secretKey}`;
      await fetch(`${url}/storage/v1/object/director-assets/${STORAGE_CONTROL_OBJECT}`, {
        method: "POST",
        headers,
        body: JSON.stringify(merged),
        signal: AbortSignal.timeout(5000)
      });
    } catch {}
  }
  return merged;
}

export function parseKaggleCredentials(payload = {}) {
  let username = String(payload?.kaggleUsername || process.env.KAGGLE_USERNAME || "").trim();
  let key = String(
    payload?.kaggleKey || process.env.KAGGLE_KEY || process.env.KAGGLE_API_TOKEN || ""
  ).trim();

  const rawJson = String(payload?.kaggleJson || "").trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (parsed?.username && !username) username = String(parsed.username).trim();
      if (parsed?.key && !key) key = String(parsed.key).trim();
    } catch {}
  }

  // Also allow pasting full kaggle.json right into the key field
  if (key.startsWith("{")) {
    try {
      const parsed = JSON.parse(key);
      if (parsed?.username && !username) username = String(parsed.username).trim();
      if (parsed?.key) key = String(parsed.key).trim();
    } catch {}
  }

  const cleanSlugInput = String(payload?.kaggleSlug || process.env.KAGGLE_KERNEL_SLUG || "").trim();
  let kernelId = "";
  if (cleanSlugInput.includes("/")) {
    const [u, s] = cleanSlugInput.split("/");
    if (!username && u) username = u.trim();
    kernelId = `${(u || username).trim()}/${(s || "maouedu-comfy-gpu-worker").trim()}`;
  } else if (username) {
    kernelId = `${username}/${cleanSlugInput || "maouedu-comfy-gpu-worker"}`;
  }

  const isBearer = /^KGAT_/i.test(key);
  const ok = Boolean(key && (isBearer || username));
  return { ok, username, key, isBearer, kernelId };
}

function buildKaggleAuthHeader(creds) {
  if (creds.isBearer) return `Bearer ${creds.key}`;
  return `Basic ${Buffer.from(`${creds.username}:${creds.key}`).toString("base64")}`;
}

export function getActiveBridgeSecretToken() {
  const bridgeSecret = String(process.env.COMFY_BRIDGE_SECRET || "").trim();
  const accessPin = String(process.env.APP_ACCESS_PIN || "").trim();
  const placeholder = /^(create_your_|your_|ganti_|changeme|123456)/i;
  if (bridgeSecret && !placeholder.test(bridgeSecret)) return bridgeSecret;
  if (accessPin && !placeholder.test(accessPin)) return accessPin;
  return "";
}

function normalizeArray(arr) {
  return Array.isArray(arr) ? arr.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 80) : [];
}

/**
 * Validates and normalizes an external ComfyUI/Cloudflare URL while blocking SSRF targets.
 */
export function normalizeComfyBaseUrl(rawUrl = "") {
  const s = String(rawUrl || "").trim().replace(/\/+$/, "");
  if (!s) return "";
  let parsed;
  try {
    parsed = new URL(s);
  } catch {
    return "";
  }
  const host = parsed.hostname.toLowerCase();
  if (BLOCKED_HOSTS.has(host)) return "";
  const isLocalHost = host === "localhost" || host === "127.0.0.1";
  const isProd = process.env.VERCEL === "1";
  if (isProd && isLocalHost) return "";
  if (parsed.protocol === "https:") return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  if (parsed.protocol === "http:" && !isProd && isLocalHost) {
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  }
  return "";
}

function getHeaderValue(reqOrHeaders, name) {
  if (!reqOrHeaders) return "";
  const h = reqOrHeaders.headers || reqOrHeaders;
  if (typeof h.get === "function") {
    return String(h.get(name) || h.get(name.toLowerCase()) || "").trim();
  }
  const val = h[name.toLowerCase()] ?? h[name] ?? "";
  return Array.isArray(val) ? String(val[0] || "").trim() : String(val).trim();
}

function timingSafeMatch(expected, provided) {
  if (!expected || !provided) return false;
  const a = crypto.createHash("sha256").update(String(expected)).digest();
  const b = crypto.createHash("sha256").update(String(provided)).digest();
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies optional COMFY_BRIDGE_SECRET or APP_ACCESS_PIN when configured in env vars.
 */
export function verifyWorkerBridgeAuth(requestOrHeaders, body = {}) {
  const bridgeSecret = String(process.env.COMFY_BRIDGE_SECRET || "").trim();
  const accessPin = String(process.env.APP_ACCESS_PIN || "").trim();
  const placeholder = /^(create_your_|your_|ganti_|changeme|123456)/i;
  const activeBridge = bridgeSecret && !placeholder.test(bridgeSecret) ? bridgeSecret : "";
  const activePin = accessPin && !placeholder.test(accessPin) ? accessPin : "";

  if (!activeBridge && !activePin) {
    return { ok: true };
  }

  const providedTokens = [
    getHeaderValue(requestOrHeaders, "x-bridge-secret"),
    getHeaderValue(requestOrHeaders, "x-access-pin"),
    String(body?.bridgeSecret || "").trim(),
    String(body?.accessPin || "").trim()
  ].filter(Boolean);
  const expectedSecrets = [activeBridge, activePin].filter(Boolean);

  for (const exp of expectedSecrets) {
    if (providedTokens.some((tok) => timingSafeMatch(exp, tok))) {
      return { ok: true };
    }
  }

  return {
    ok: false,
    status: 401,
    error: "Bridge token / Access PIN salah atau belum dikirim (isi MAOUEDU_BRIDGE_TOKEN di notebook atau X-Access-Pin)."
  };
}

function advanceWeeklyResetIfNeeded(state, nowMs = Date.now()) {
  let resetMs = Date.parse(state.weekResetAt || "");
  if (!Number.isFinite(resetMs) || resetMs <= 0) {
    state.weekResetAt = getDefaultWeekResetIso(nowMs);
    return state;
  }
  if (nowMs >= resetMs) {
    const weeksPassed = Math.floor((nowMs - resetMs) / WEEK_MS) + 1;
    resetMs += weeksPassed * WEEK_MS;
    state.weeklyUsedSeconds = 0;
    state.weekResetAt = new Date(resetMs).toISOString();
  }
  return state;
}

function accumulateOnlineTick(state, nowMs = Date.now()) {
  advanceWeeklyResetIfNeeded(state, nowMs);
  const lastMs = Date.parse(state.lastTickAt || "");
  if (Number.isFinite(lastMs) && lastMs > 0) {
    const gapSec = (nowMs - lastMs) / 1000;
    if (gapSec > 0 && gapSec <= MAX_ACTIVE_TICK_GAP_SEC) {
      state.weeklyUsedSeconds = Math.max(0, (Number(state.weeklyUsedSeconds) || 0) + gapSec);
    }
  }
  state.lastTickAt = new Date(nowMs).toISOString();
  state.updatedAt = new Date(nowMs).toISOString();
  return state;
}

async function readStateFromSupabase() {
  const { configured, url, secretKey } = getSupabaseConfig();
  if (!configured) return null;

  try {
    const res = await supabaseRest(
      `gpu_worker_registry?worker_id=eq.${encodeURIComponent(WORKER_ID)}&limit=1`,
      { method: "GET" }
    );
    if (res.ok && Array.isArray(res.data) && res.data[0]) {
      const r = res.data[0];
      return {
        workerId: r.worker_id || WORKER_ID,
        tunnelUrl: normalizeComfyBaseUrl(r.tunnel_url || ""),
        platform: r.platform || "kaggle",
        gpuName: r.gpu_name || "",
        gpuCount: Number(r.gpu_count) || 1,
        vramTotalGb: Number(r.vram_total_gb) || 0,
        vramFreeGb: Number(r.vram_free_gb) || 0,
        sessionStartedAt: r.session_started_at || null,
        lastHeartbeatAt: r.last_heartbeat_at || null,
        lastTickAt: r.last_tick_at || null,
        sessionMaxHours: Number(r.session_max_hours) || 12,
        weeklyLimitHours: Number(r.weekly_limit_hours) ?? 30,
        weeklyUsedSeconds: Number(r.weekly_used_seconds) || 0,
        weekResetAt: r.week_reset_at || getDefaultWeekResetIso(),
        availableCheckpoints: normalizeArray(r.available_checkpoints),
        availableLoras: normalizeArray(r.available_loras),
        availableMotionLoras: normalizeArray(r.available_motion_loras),
        availableInputs: normalizeArray(r.available_inputs),
        updatedAt: r.updated_at || new Date().toISOString()
      };
    }
  } catch {}

  // Fallback gracefully to Supabase Storage runtime JSON if migration 002 was not run yet
  try {
    const headers = { apikey: secretKey };
    if (secretKey.startsWith("eyJ")) headers.Authorization = `Bearer ${secretKey}`;
    const resp = await fetch(`${url}/storage/v1/object/director-assets/${STORAGE_STATE_OBJECT}`, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(6000)
    });
    if (resp.ok) {
      const parsed = await resp.json();
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {}

  return null;
}

async function writeStateToSupabase(state) {
  const { configured, url, secretKey } = getSupabaseConfig();
  if (!configured) return false;

  try {
    const row = {
      worker_id: WORKER_ID,
      tunnel_url: state.tunnelUrl || "",
      platform: state.platform || "kaggle",
      gpu_name: state.gpuName || "",
      gpu_count: Number(state.gpuCount) || 1,
      vram_total_gb: Number(state.vramTotalGb) || 0,
      vram_free_gb: Number(state.vramFreeGb) || 0,
      session_started_at: state.sessionStartedAt || null,
      last_heartbeat_at: state.lastHeartbeatAt || null,
      last_tick_at: state.lastTickAt || null,
      session_max_hours: Number(state.sessionMaxHours) || 12,
      weekly_limit_hours: Number(state.weeklyLimitHours) ?? 30,
      weekly_used_seconds: Math.round(Number(state.weeklyUsedSeconds) || 0),
      week_reset_at: state.weekResetAt || getDefaultWeekResetIso(),
      available_checkpoints: state.availableCheckpoints || [],
      available_loras: state.availableLoras || [],
      available_motion_loras: state.availableMotionLoras || [],
      available_inputs: state.availableInputs || [],
      updated_at: new Date().toISOString()
    };
    const res = await supabaseUpsert("gpu_worker_registry", row, "worker_id");
    if (res.ok) return true;
  } catch {}

  // Storage JSON fallback when table gpu_worker_registry doesn't exist yet
  try {
    const headers = {
      apikey: secretKey,
      "Content-Type": "application/json",
      "x-upsert": "true"
    };
    if (secretKey.startsWith("eyJ")) headers.Authorization = `Bearer ${secretKey}`;
    const resp = await fetch(`${url}/storage/v1/object/director-assets/${STORAGE_STATE_OBJECT}`, {
      method: "POST",
      headers,
      body: JSON.stringify(state),
      signal: AbortSignal.timeout(6000)
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function loadWorkerRegistry({ skipRemote = false } = {}) {
  const mem = globalThis.__maouGpuWorkerState;
  let state = null;

  if (!skipRemote) {
    state = await readStateFromSupabase();
  }
  if (!state && fs.existsSync(LOCAL_STATE_PATH)) {
    try {
      state = JSON.parse(fs.readFileSync(LOCAL_STATE_PATH, "utf-8"));
    } catch {}
  }
  if (!state && mem) {
    state = mem;
  }

  const base = createInitialState();
  const merged = {
    ...base,
    ...(state || {}),
    tunnelUrl:
      normalizeComfyBaseUrl(state?.tunnelUrl || "") ||
      normalizeComfyBaseUrl(process.env.COMFYUI_SERVER_URL || "") ||
      ""
  };
  advanceWeeklyResetIfNeeded(merged, Date.now());
  globalThis.__maouGpuWorkerState = merged;
  return merged;
}

export async function saveWorkerRegistry(state) {
  const clean = {
    ...createInitialState(),
    ...state,
    tunnelUrl: normalizeComfyBaseUrl(state?.tunnelUrl || ""),
    updatedAt: new Date().toISOString()
  };
  globalThis.__maouGpuWorkerState = clean;
  try {
    fs.writeFileSync(LOCAL_STATE_PATH, JSON.stringify(clean, null, 2), "utf-8");
  } catch {}
  await writeStateToSupabase(clean);
  return clean;
}

/**
 * Builds deterministic weekly limit + active session countdown telemetry for the UI HUD.
 */
export function computeQuotaSnapshot(state, { online = false, nowMs = Date.now() } = {}) {
  const s = advanceWeeklyResetIfNeeded({ ...state }, nowMs);
  const platform = String(s.platform || "kaggle").toLowerCase();
  const weeklyLimitHours = Number.isFinite(Number(s.weeklyLimitHours))
    ? Math.max(0, Number(s.weeklyLimitHours))
    : platform === "colab"
      ? 0
      : 30;
  const sessionMaxHours = Math.max(1, Number(s.sessionMaxHours) || 12);
  const weeklyUsedSec = Math.max(0, Number(s.weeklyUsedSeconds) || 0);
  const weeklyUsedHours = Number((weeklyUsedSec / 3600).toFixed(2));
  const weeklyLimitSec = weeklyLimitHours * 3600;
  const weeklyRemainingSec = weeklyLimitHours > 0 ? Math.max(0, weeklyLimitSec - weeklyUsedSec) : null;
  const weeklyRemainingHours =
    weeklyRemainingSec !== null ? Number((weeklyRemainingSec / 3600).toFixed(2)) : null;
  const weeklyPercentUsed =
    weeklyLimitSec > 0 ? Math.min(100, Number(((weeklyUsedSec / weeklyLimitSec) * 100).toFixed(1))) : 0;

  let sessionElapsedSec = 0;
  if (online && s.sessionStartedAt) {
    const startMs = Date.parse(s.sessionStartedAt);
    if (Number.isFinite(startMs) && nowMs >= startMs) {
      sessionElapsedSec = Math.round((nowMs - startMs) / 1000);
    }
  }
  const sessionRemainingSec = online
    ? Math.max(0, Math.round(sessionMaxHours * 3600 - sessionElapsedSec))
    : Math.round(sessionMaxHours * 3600);

  const resetMs = Date.parse(s.weekResetAt || "");
  const msUntilReset = Number.isFinite(resetMs) ? Math.max(0, resetMs - nowMs) : WEEK_MS;

  return {
    online: Boolean(online),
    platform,
    tunnelUrl: s.tunnelUrl || "",
    gpuName: s.gpuName || (platform === "kaggle" ? "NVIDIA T4" : "NVIDIA GPU"),
    gpuCount: Number(s.gpuCount) || 1,
    vramTotalGb: Number((Number(s.vramTotalGb) || 0).toFixed(1)),
    vramFreeGb: Number((Number(s.vramFreeGb) || 0).toFixed(1)),
    sessionStartedAt: s.sessionStartedAt || null,
    lastHeartbeatAt: s.lastHeartbeatAt || null,
    sessionMaxHours,
    sessionElapsedSec,
    sessionRemainingSec,
    weeklyLimitHours,
    weeklyUsedSeconds: Math.round(weeklyUsedSec),
    weeklyUsedHours,
    weeklyRemainingHours,
    weeklyPercentUsed,
    weekResetAt: s.weekResetAt,
    msUntilReset,
    lowQuotaWarning: weeklyRemainingHours !== null && weeklyRemainingHours <= 2.5,
    lowSessionWarning: online && sessionRemainingSec <= 5400,
    kaggleQuotaSynced: Boolean(s.kaggleQuotaSynced),
    kaggleTimeReservedSec: Number(s.kaggleTimeReservedSec) || 0,
    quotaNote:
      platform === "colab"
        ? "Google Colab tidak menerbitkan angka jam mingguan tetap (kuota dinamis berdasar pemakaian). Timer memantau durasi sesi aktif."
        : s.kaggleQuotaSynced
          ? "Tersinkron otomatis langsung dari Kaggle Quota API (/api/v1/kernels/quota) — sisa jam & jadwal reset real-time sesuai akun Kaggle."
          : "Kaggle limit 30 jam/minggu & reset dihitung dari sesi aktif + tersinkron otomatis saat KAGGLE_KEY terpasang."
  };
}

/**
 * Registers or heartbeats an active Kaggle/Colab ComfyUI server automatically.
 */
export async function registerOrHeartbeatWorker(payload = {}) {
  const nowMs = Date.now();
  const [current, rc] = await Promise.all([loadWorkerRegistry(), loadRemoteControlState()]);
  const nextTunnelUrl = normalizeComfyBaseUrl(payload.tunnelUrl || payload.comfyUrl || current.tunnelUrl);
  const tunnelChanged = Boolean(nextTunnelUrl && nextTunnelUrl !== current.tunnelUrl);

  const nextPlatform = String(payload.platform || current.platform || "kaggle").toLowerCase();
  const isRegister = payload.action === "register" || tunnelChanged || !current.sessionStartedAt;

  let nextRc = { ...rc };
  if (payload.action === "register") {
    const startMs = Date.parse(payload.sessionStartedAt || "");
    const stopMs = Date.parse(rc.lastRemoteAt || "");
    const startedAfterStop = !Number.isFinite(stopMs) || (Number.isFinite(startMs) && startMs >= stopMs - 2000) || tunnelChanged;
    if (rc.desiredState !== "stop" || startedAfterStop) {
      nextRc = await saveRemoteControlState({
        ...rc,
        desiredState: "run",
        stopRequested: false,
        batchStatus: "online",
        failureMessage: ""
      });
    }
  } else if (rc.desiredState === "run" && rc.batchStatus !== "online") {
    nextRc = await saveRemoteControlState({
      ...rc,
      batchStatus: "online",
      failureMessage: ""
    });
  }

  const shouldStop = Boolean(nextRc.stopRequested || nextRc.desiredState === "stop");

  const updated = {
    ...current,
    tunnelUrl: nextTunnelUrl,
    platform: nextPlatform,
    gpuName: String(payload.gpuName || current.gpuName || "").trim(),
    gpuCount: Number(payload.gpuCount) || current.gpuCount || 1,
    vramTotalGb: Number.isFinite(Number(payload.vramTotalGb))
      ? Number(payload.vramTotalGb)
      : current.vramTotalGb,
    vramFreeGb: Number.isFinite(Number(payload.vramFreeGb))
      ? Number(payload.vramFreeGb)
      : current.vramFreeGb,
    sessionStartedAt: isRegister
      ? payload.sessionStartedAt || new Date(nowMs).toISOString()
      : current.sessionStartedAt,
    lastHeartbeatAt: new Date(nowMs).toISOString(),
    sessionMaxHours: Number(payload.sessionMaxHours) || current.sessionMaxHours || 12,
    weeklyLimitHours: Number.isFinite(Number(payload.weeklyLimitHours))
      ? Number(payload.weeklyLimitHours)
      : nextPlatform === "colab"
        ? 0
        : current.weeklyLimitHours || 30,
    availableCheckpoints: payload.availableCheckpoints?.length
      ? normalizeArray(payload.availableCheckpoints)
      : current.availableCheckpoints,
    availableLoras: payload.availableLoras?.length
      ? normalizeArray(payload.availableLoras)
      : current.availableLoras,
    availableMotionLoras: payload.availableMotionLoras?.length
      ? normalizeArray(payload.availableMotionLoras)
      : current.availableMotionLoras,
    availableInputs: payload.availableInputs?.length
      ? normalizeArray(payload.availableInputs)
      : current.availableInputs
  };

  if (tunnelChanged && payload.action === "register") {
    // Fresh session start should not carry over stale lastTickAt from an older session
    updated.lastTickAt = new Date(nowMs).toISOString();
  } else {
    accumulateOnlineTick(updated, nowMs);
  }

  let saved = await saveWorkerRegistry(updated);
  saved = await maybeSyncQuotaFromKaggle(saved, { force: false });
  return {
    ok: true,
    registered: Boolean(saved.tunnelUrl),
    shouldStop,
    desiredState: nextRc.desiredState,
    remoteControl: nextRc,
    worker: computeQuotaSnapshot(saved, { online: Boolean(saved.tunnelUrl), nowMs }),
    checkpoints: saved.availableCheckpoints,
    loras: saved.availableLoras,
    motionLoras: saved.availableMotionLoras,
    inputs: saved.availableInputs
  };
}

export async function ackWorkerOffline(payload = {}) {
  const nowMs = Date.now();
  const current = await loadWorkerRegistry();
  const ticked = accumulateOnlineTick({ ...current, tunnelUrl: "", lastHeartbeatAt: null, vramFreeGb: 0 }, nowMs);
  ticked.sessionStartedAt = null;
  ticked.lastTickAt = null;
  const saved = await saveWorkerRegistry(ticked);
  const rc = await loadRemoteControlState();
  const nextRc = await saveRemoteControlState({
    ...rc,
    desiredState: "idle",
    stopRequested: false,
    batchStatus: "stopped",
    lastRemoteAction: String(payload.reason || "offline_ack").slice(0, 80),
    lastRemoteAt: new Date(nowMs).toISOString()
  });
  return {
    ok: true,
    online: false,
    remoteControl: nextRc,
    worker: computeQuotaSnapshot(saved, { online: false, nowMs })
  };
}

async function loadNotebookTemplateObj() {
  const localPath = path.join(process.cwd(), "MaouEdu_Anime_LoRA_ComfyUI.ipynb");
  if (fs.existsSync(localPath)) {
    return JSON.parse(fs.readFileSync(localPath, "utf-8"));
  }
  const resp = await fetch(GITHUB_RAW_IPYNB_URL, { signal: AbortSignal.timeout(9000) });
  if (!resp.ok) {
    throw new Error(`Gagal memuat template notebook (HTTP ${resp.status}).`);
  }
  return await resp.json();
}

function buildPreparedBatchNotebookString({ webBaseUrl = "", bridgeToken = "" } = {}) {
  return loadNotebookTemplateObj().then((nb) => {
    const cleanWeb = String(webBaseUrl || "https://generator-vid-ai-edukasi-maouedu.vercel.app")
      .trim()
      .replace(/\/+$/, "");
    const safeWeb = /^https:\/\//i.test(cleanWeb)
      ? cleanWeb
      : "https://generator-vid-ai-edukasi-maouedu.vercel.app";
    const safeToken = String(bridgeToken || "").trim();

    for (const cell of nb.cells || []) {
      if (cell.cell_type === "code") {
        cell.outputs = [];
      }
      let joined = Array.isArray(cell.source) ? cell.source.join("") : String(cell.source || "");
      if (cell.cell_type === "code" && joined.includes("MAOUEDU_WEB_URL")) {
        joined = joined.replace(
          /MAOUEDU_WEB_URL\s*=\s*"[^"]*"/,
          `MAOUEDU_WEB_URL = ${JSON.stringify(safeWeb)}`
        );
        joined = joined.replace(
          /MAOUEDU_BRIDGE_TOKEN\s*=\s*"[^"]*"/,
          `MAOUEDU_BRIDGE_TOKEN = ${JSON.stringify(safeToken)}`
        );
        joined = joined.replace(
          /REMOTE_BATCH_MODE\s*=\s*(?:True|False)/,
          "REMOTE_BATCH_MODE = True"
        );
      }
      // Kaggle REST /kernels/push server requires cell.source as a single string, not an array
      cell.source = joined;
    }
    return JSON.stringify(nb);
  });
}

function parseProtoSeconds(val) {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (val && typeof val === "object" && val.seconds !== undefined) {
    return Number(val.seconds) || 0;
  }
  if (typeof val === "string") {
    const m = val.match(/^([\d.]+)s$/i);
    if (m) return Number(m[1]) || 0;
  }
  return 0;
}

async function fetchKaggleAcceleratorQuota(creds) {
  if (!creds?.ok) return null;
  const resp = await fetch(`${KAGGLE_API_BASE}/kernels/quota`, {
    method: "GET",
    headers: { Authorization: buildKaggleAuthHeader(creds) },
    signal: AbortSignal.timeout(5000)
  });
  if (!resp.ok) return null;
  const data = await resp.json().catch(() => null);
  const g = data?.gpuQuota;
  if (!g) return null;
  const usedSec = Math.max(0, Math.round(parseProtoSeconds(g.timeUsed)));
  const reservedSec = Math.max(0, Math.round(parseProtoSeconds(g.timeReserved)));
  const totalSec = Math.max(0, Math.round(parseProtoSeconds(g.totalTimeAllowed)));
  const refreshMs = Date.parse(data?.quotaRefreshTime || "");
  return {
    usedSec,
    reservedSec,
    limitHours: totalSec > 0 ? Number((totalSec / 3600).toFixed(2)) : 30,
    resetAt: Number.isFinite(refreshMs) ? new Date(refreshMs).toISOString() : null
  };
}

async function maybeSyncQuotaFromKaggle(state, { force = false, creds: providedCreds = null } = {}) {
  const creds = providedCreds?.ok ? providedCreds : parseKaggleCredentials();
  if (!creds.ok || (state.platform || "kaggle") !== "kaggle") return state;
  const nowMs = Date.now();
  const lastSyncMs = Number(globalThis.__maouKaggleQuotaSyncAt || 0);
  if (!force && state.kaggleQuotaSynced && nowMs - lastSyncMs < 45_000) {
    return state;
  }
  try {
    const q = await fetchKaggleAcceleratorQuota(creds);
    if (!q) return state;
    globalThis.__maouKaggleQuotaSyncAt = nowMs;
    const updated = {
      ...state,
      weeklyUsedSeconds: q.usedSec,
      weeklyLimitHours: q.limitHours,
      weekResetAt: q.resetAt || state.weekResetAt,
      kaggleQuotaSynced: true,
      kaggleTimeReservedSec: q.reservedSec,
      lastTickAt: new Date(nowMs).toISOString()
    };
    return await saveWorkerRegistry(updated);
  } catch {
    return state;
  }
}

async function fetchKaggleKernelStatus(creds, kernelId) {
  if (!creds?.ok || !kernelId?.includes("/")) return null;
  const [userName, kernelSlug] = kernelId.split("/");
  const resp = await fetch(
    `${KAGGLE_API_BASE}/kernels/status?userName=${encodeURIComponent(userName)}&kernelSlug=${encodeURIComponent(
      kernelSlug
    )}`,
    {
      method: "GET",
      headers: { Authorization: buildKaggleAuthHeader(creds) },
      signal: AbortSignal.timeout(8000)
    }
  );
  if (!resp.ok) {
    return { status: "unknown", httpStatus: resp.status };
  }
  return await resp.json().catch(() => ({ status: "unknown" }));
}

async function deleteStuckKaggleKernel(creds, kernelId) {
  if (!creds?.ok || !kernelId?.includes("/")) return false;
  const [userName, kernelSlug] = kernelId.split("/");
  try {
    const resp = await fetch("https://api.kaggle.com/v1/kernels.KernelsApiService/DeleteKernel", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: buildKaggleAuthHeader(creds)
      },
      body: JSON.stringify({ userName, kernelSlug }),
      signal: AbortSignal.timeout(8000)
    });
    return resp.ok;
  } catch {
    return false;
  }
}

/**
 * Triggers a Private Kaggle GPU Batch worker directly via Kaggle Official REST API (/api/v1/kernels/push).
 */
export async function startRemoteKaggleGpu(payload = {}) {
  const nowMs = Date.now();
  const creds = parseKaggleCredentials(payload);
  if (!creds.ok || !creds.kernelId) {
    return {
      ok: false,
      needKaggleCredentials: true,
      error:
        "KAGGLE_USERNAME & KAGGLE_KEY belum diisi. Set di Vercel Env Vars atau tempel token Kaggle / isi kaggle.json di ⚙️ API & Voice → Server GPU Kaggle."
    };
  }

  const state = await loadWorkerRegistry();
  const rcPrev = await loadRemoteControlState();
  const bridgeToken =
    getActiveBridgeSecretToken() ||
    String(payload.bridgeSecret || payload.accessPin || "").trim();
  const notebookText = await buildPreparedBatchNotebookString({
    webBaseUrl: payload.webBaseUrl || "",
    bridgeToken
  });

  const slugTail = creds.kernelId.split("/")[1] || "maouedu-comfy-gpu-worker";
  // NOTE: Do NOT send machineShape by default; omitting it lets Kaggle assign T4 x2 + BYOD GPU image cleanly without hanging in "queued".
  const baseReqBody = {
    slug: creds.kernelId,
    newTitle: slugTail === "maouedu-comfy-gpu-worker" ? "MaouEdu Comfy GPU Worker" : slugTail,
    text: notebookText,
    language: "python",
    kernelType: "notebook",
    isPrivate: true,
    enableGpu: true,
    enableTpu: false,
    enableInternet: true,
    datasetDataSources: [],
    competitionDataSources: [],
    kernelDataSources: [],
    modelDataSources: [],
    categoryIds: []
  };
  if (payload.machineShape) {
    baseReqBody.machineShape = String(payload.machineShape).trim();
  }

  // If a previous run on the same slug is wedged in "queued", delete it first so the new push starts immediately.
  try {
    const existingStatus = await fetchKaggleKernelStatus(creds, creds.kernelId);
    if (String(existingStatus?.status || "").toLowerCase() === "queued") {
      await deleteStuckKaggleKernel(creds, creds.kernelId);
    }
  } catch {}

  let pushResp = await fetch(`${KAGGLE_API_BASE}/kernels/push`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: buildKaggleAuthHeader(creds)
    },
    body: JSON.stringify(baseReqBody),
    signal: AbortSignal.timeout(20000)
  });

  if (pushResp.status === 400) {
    const errText400 = await pushResp.text().catch(() => "");
    if (/machineShape|accelerator/i.test(errText400) && baseReqBody.machineShape) {
      const retryBody = { ...baseReqBody };
      delete retryBody.machineShape;
      pushResp = await fetch(`${KAGGLE_API_BASE}/kernels/push`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: buildKaggleAuthHeader(creds)
        },
        body: JSON.stringify(retryBody),
        signal: AbortSignal.timeout(20000)
      });
    } else {
      return {
        ok: false,
        error: `Kaggle /kernels/push ditolak (HTTP 400): ${errText400.slice(0, 220)}`
      };
    }
  }

  if (!pushResp.ok) {
    const errText = await pushResp.text().catch(() => "");
    return {
      ok: false,
      status: pushResp.status,
      error: `Kaggle API HTTP ${pushResp.status}: ${errText.slice(0, 220) || "Periksa KAGGLE_USERNAME / KAGGLE_KEY dan verifikasi No. HP akun Kaggle."}`
    };
  }

  const pushData = await pushResp.json().catch(() => ({}));
  const stInfo = await fetchKaggleKernelStatus(creds, creds.kernelId).catch(() => null);
  const batchStatus = String(stInfo?.status || "queued").toLowerCase();

  const savedRc = await saveRemoteControlState({
    ...rcPrev,
    desiredState: "run",
    stopRequested: false,
    commandId: `start_${nowMs}`,
    kaggleKernelId: creds.kernelId,
    lastRemoteAction: "remote_start",
    lastRemoteAt: new Date(nowMs).toISOString(),
    batchStatus,
    failureMessage: stInfo?.failureMessage || ""
  });

  // Clear stale tunnel from any dead session when starting fresh batch
  let cleanedState = await saveWorkerRegistry({
    ...state,
    tunnelUrl: "",
    lastHeartbeatAt: null,
    sessionStartedAt: null
  });
  cleanedState = await maybeSyncQuotaFromKaggle(cleanedState, { force: false, creds });

  return {
    ok: true,
    started: true,
    kaggleKernelId: creds.kernelId,
    kernelUrl: `https://www.kaggle.com/code/${creds.kernelId}`,
    versionNumber: pushData?.versionNumber || null,
    batchStatus,
    remoteControl: savedRc,
    worker: computeQuotaSnapshot(cleanedState, { online: false, nowMs }),
    message: `Perintah nyala dikirim ke Kaggle (${creds.kernelId})! Status: ${batchStatus}. Tunggu ~5–12 menit (boot + download model pertama) sampai ComfyUI otomatis tersambung ke web.`
  };
}

/**
 * Signals any running Kaggle worker to gracefully kill ComfyUI + tunnel and exit its Batch GPU VM.
 */
export async function stopRemoteKaggleGpu() {
  const nowMs = Date.now();
  const state = await loadWorkerRegistry();
  const rcPrev = await loadRemoteControlState();

  // Best-effort interrupt any active ComfyUI render job immediately
  if (state.tunnelUrl) {
    try {
      await fetch(`${state.tunnelUrl}/interrupt`, {
        method: "POST",
        signal: AbortSignal.timeout(2500)
      });
    } catch {}
  }

  const savedRc = await saveRemoteControlState({
    ...rcPrev,
    desiredState: "stop",
    stopRequested: true,
    commandId: `stop_${nowMs}`,
    lastRemoteAction: "remote_stop",
    lastRemoteAt: new Date(nowMs).toISOString(),
    batchStatus: "stopping",
    failureMessage: ""
  });

  return {
    ok: true,
    stopping: true,
    remoteControl: savedRc,
    worker: computeQuotaSnapshot(state, { online: Boolean(state.tunnelUrl), nowMs }),
    message:
      "Perintah matikan GPU dikirim! Dalam ≤20 detik ComfyUI + tunnel dimatikan & Batch Kaggle berhenti otomatis agar kuota aman."
  };
}

export async function getRemoteKaggleStatus(payload = {}) {
  const creds = parseKaggleCredentials(payload);
  let [rc, state] = await Promise.all([loadRemoteControlState(), loadWorkerRegistry()]);
  const kernelId = creds.kernelId || rc.kaggleKernelId || "";
  let nextRc = rc;
  if (creds.ok && kernelId) {
    try {
      const kStatus = await fetchKaggleKernelStatus(creds, kernelId);
      if (kStatus?.status) {
        const mapped = String(kStatus.status).toLowerCase();
        const isTerminal = mapped === "complete" || mapped === "error" || mapped === "cancelled";
        nextRc = await saveRemoteControlState({
          ...rc,
          kaggleKernelId: kernelId,
          desiredState: isTerminal ? "idle" : rc.desiredState,
          stopRequested: isTerminal ? false : rc.stopRequested,
          batchStatus:
            rc.desiredState === "stop" && (mapped === "running" || mapped === "queued")
              ? "stopping"
              : mapped,
          failureMessage: kStatus.failureMessage || ""
        });
      }
      state = await maybeSyncQuotaFromKaggle(state, { force: Boolean(payload.forceQuotaSync), creds });
    } catch {}
  }
  return {
    ok: true,
    hasKaggleAuth: creds.ok,
    kaggleKernelId: kernelId,
    remoteControl: nextRc,
    worker: computeQuotaSnapshot(state, { online: false })
  };
}

/**
 * Synchronizes weekly remaining quota and reset schedule manually from user's Kaggle panel.
 */
export async function calibrateWorkerQuota(payload = {}) {
  const nowMs = Date.now();
  const current = await loadWorkerRegistry();
  const platform = String(payload.platform || current.platform || "kaggle").toLowerCase();
  const weeklyLimitHours = Number.isFinite(Number(payload.weeklyLimitHours))
    ? Math.max(0, Number(payload.weeklyLimitHours))
    : platform === "colab"
      ? 0
      : 30;
  const sessionMaxHours = Math.max(1, Number(payload.sessionMaxHours) || current.sessionMaxHours || 12);

  let weeklyUsedSeconds = current.weeklyUsedSeconds || 0;
  if (Number.isFinite(Number(payload.weeklyRemainingHours)) && weeklyLimitHours > 0) {
    const rem = Math.max(0, Math.min(weeklyLimitHours, Number(payload.weeklyRemainingHours)));
    weeklyUsedSeconds = Math.round((weeklyLimitHours - rem) * 3600);
  }

  let weekResetAt = current.weekResetAt || getDefaultWeekResetIso(nowMs);
  if (payload.nextResetAt) {
    const parsed = Date.parse(payload.nextResetAt);
    if (Number.isFinite(parsed) && parsed > nowMs) {
      weekResetAt = new Date(parsed).toISOString();
    }
  } else if (Number.isFinite(Number(payload.resetInHours)) && Number(payload.resetInHours) > 0) {
    weekResetAt = new Date(nowMs + Number(payload.resetInHours) * 3600 * 1000).toISOString();
  }

  const saved = await saveWorkerRegistry({
    ...current,
    platform,
    weeklyLimitHours,
    sessionMaxHours,
    weeklyUsedSeconds,
    weekResetAt,
    lastTickAt: new Date(nowMs).toISOString()
  });

  const lastHbMs = Date.parse(saved.lastHeartbeatAt || "");
  const recentlyAlive = Boolean(saved.tunnelUrl && Number.isFinite(lastHbMs) && nowMs - lastHbMs < 150000);
  return {
    ok: true,
    worker: computeQuotaSnapshot(saved, { online: recentlyAlive, nowMs })
  };
}

async function fetchComfyJson(baseUrl, apiPath, timeoutMs = 4500) {
  const resp = await fetch(`${baseUrl}${apiPath}`, {
    method: "GET",
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!resp.ok) {
    throw new Error(`ComfyUI ${apiPath} HTTP ${resp.status}`);
  }
  return await resp.json();
}

function extractChoicesFromObjectInfo(objInfo = {}, nodeClass, inputKey) {
  const req = objInfo?.[nodeClass]?.input?.required?.[inputKey];
  if (!Array.isArray(req)) return [];
  if (Array.isArray(req[0])) {
    return req[0].map((v) => String(v || "").trim()).filter(Boolean);
  }
  // ComfyUI 2025/2026 V3 COMBO widget format: ["COMBO", { options: [...] }]
  if (req[0] === "COMBO" && Array.isArray(req[1]?.options)) {
    return req[1].options.map((v) => String(v || "").trim()).filter(Boolean);
  }
  return [];
}

function extractMotionLoraChoices(objInfo = {}) {
  const byName = extractChoicesFromObjectInfo(objInfo, "ADE_AnimateDiffLoRALoader", "name");
  return byName.length ? byName : extractChoicesFromObjectInfo(objInfo, "ADE_AnimateDiffLoRALoader", "lora_name");
}

/**
 * Probes live ComfyUI tunnel (/system_stats & /object_info) and updates quota & model lists.
 */
export async function getComfyWorkerStatus({ comfyUrlOverride = "", quick = false } = {}) {
  const nowMs = Date.now();
  let [state, remoteControl] = await Promise.all([loadWorkerRegistry(), loadRemoteControlState()]);
  if (!quick) {
    state = await maybeSyncQuotaFromKaggle(state, { force: false });
  }
  const overrideClean = normalizeComfyBaseUrl(comfyUrlOverride);
  const targetUrl = overrideClean || state.tunnelUrl || normalizeComfyBaseUrl(process.env.COMFYUI_SERVER_URL || "");

  if (!targetUrl) {
    return {
      ok: true,
      online: false,
      remoteControl,
      worker: computeQuotaSnapshot(state, { online: false, nowMs }),
      checkpoints: state.availableCheckpoints,
      loras: state.availableLoras,
      motionLoras: state.availableMotionLoras,
      inputs: state.availableInputs,
      error: "Belum ada Server GPU Kaggle/Colab yang tersambung. Klik Nyalakan GPU atau jalankan Sel 4 notebook."
    };
  }

  try {
    const stats = await fetchComfyJson(targetUrl, "/system_stats", 4500);
    const dev = stats?.devices?.[0] || {};
    const vramTot = dev.vram_total ? dev.vram_total / 1024 ** 3 : state.vramTotalGb;
    const vramFree = dev.vram_free ? dev.vram_free / 1024 ** 3 : state.vramFreeGb;
    const gpuName = String(dev.name || state.gpuName || "NVIDIA GPU").replace(/cuda:\d+\s*/i, "");

    let checkpoints = state.availableCheckpoints;
    let loras = state.availableLoras;
    let motionLoras = state.availableMotionLoras;
    let inputs = state.availableInputs;
    let motionModels = [];
    let hasAnimateDiff = false;
    let hasLivePortrait = false;
    let hasIpAdapter = false;

    if (!quick) {
      try {
        const objInfo = await fetchComfyJson(targetUrl, "/object_info", 6500);
        checkpoints = extractChoicesFromObjectInfo(objInfo, "CheckpointLoaderSimple", "ckpt_name");
        loras = extractChoicesFromObjectInfo(objInfo, "LoraLoader", "lora_name");
        motionModels = extractChoicesFromObjectInfo(objInfo, "ADE_AnimateDiffLoaderGen1", "model_name");
        motionLoras = extractMotionLoraChoices(objInfo);
        inputs = extractChoicesFromObjectInfo(objInfo, "LoadImage", "image");
        hasAnimateDiff = Boolean(objInfo?.ADE_AnimateDiffLoaderGen1 && objInfo?.VHS_VideoCombine);
        hasLivePortrait = Boolean(objInfo?.LivePortraitProcess);
        hasIpAdapter = Boolean(objInfo?.IPAdapterUnifiedLoader);
      } catch {}
    }

    const nextState = accumulateOnlineTick(
      {
        ...state,
        tunnelUrl: targetUrl,
        gpuName,
        vramTotalGb: vramTot,
        vramFreeGb: vramFree,
        sessionStartedAt: state.sessionStartedAt || new Date(nowMs).toISOString(),
        lastHeartbeatAt: new Date(nowMs).toISOString(),
        availableCheckpoints: checkpoints,
        availableLoras: loras,
        availableMotionLoras: motionLoras,
        availableInputs: inputs
      },
      nowMs
    );
    await saveWorkerRegistry(nextState);

    return {
      ok: true,
      online: true,
      remoteControl,
      worker: computeQuotaSnapshot(nextState, { online: true, nowMs }),
      checkpoints,
      loras,
      motionLoras,
      motionModels,
      inputs,
      capabilities: {
        animateDiff: hasAnimateDiff,
        livePortrait: hasLivePortrait,
        ipAdapter: hasIpAdapter
      },
      error: null
    };
  } catch (err) {
    return {
      ok: true,
      online: false,
      remoteControl,
      worker: computeQuotaSnapshot(state, { online: false, nowMs }),
      checkpoints: state.availableCheckpoints,
      loras: state.availableLoras,
      motionLoras: state.availableMotionLoras,
      inputs: state.availableInputs,
      error: `Tunnel GPU tidak merespons (${err?.message || "offline"}). Klik Nyalakan GPU atau jalankan Sel 4 di Kaggle/Colab.`
    };
  }
}

function pickBestChoice(preferred, available, fallbackRegexes = []) {
  if (preferred && available.includes(preferred)) return preferred;
  for (const re of fallbackRegexes) {
    const found = available.find((x) => re.test(x));
    if (found) return found;
  }
  return available[0] || preferred || "";
}

function resolveMotionLoraForPhase(phase = "HOOK", motionLoras = [], preferred = "auto") {
  if (preferred === "none") return "";
  if (preferred && preferred !== "auto" && motionLoras.includes(preferred)) return preferred;
  const p = String(phase || "HOOK").toUpperCase();
  if (p === "JADI") {
    return motionLoras.find((m) => /panleft|pan/i.test(m)) || motionLoras[0] || "";
  }
  return motionLoras.find((m) => /zoomin|zoom/i.test(m)) || motionLoras[0] || "";
}

function resolveAnchorInputForPhase(phase = "HOOK", availableInputs = []) {
  const p = String(phase || "HOOK").toUpperCase();
  const wanted =
    p === "TAPI"
      ? ["pose_shock_panic.png", "mc_default.jpg"]
      : p === "CLIMAX"
        ? ["pose_climax_domain.png", "mc_default.jpg"]
        : p === "JADI"
          ? ["pose_explaining.png", "mc_default.jpg"]
          : ["pose_default_smirk.png", "mc_default.jpg"];
  for (const name of wanted) {
    if (availableInputs.includes(name)) return name;
  }
  return availableInputs.find((x) => /mc_default|pose_/i.test(x)) || "";
}

function buildAnimeScenePositivePrompt(scene = {}, topic = "") {
  const phase = String(scene?.phase || "HOOK").toUpperCase();
  const label = String(scene?.componentLabel || "").trim();
  const narration = String(scene?.plainNarration || scene?.narration || "").replace(/\[|\]/g, "").slice(0, 120);
  const actionCue =
    phase === "CLIMAX"
      ? "commanding hand seal spell, dark crimson arcane energy surge, billowing black gold coat, dramatic upward angle"
      : phase === "TAPI"
        ? "intense shocked alert expression, sharp narrowed golden eyes, dark shadow flash, speed lines"
        : phase === "JADI"
          ? "confident analytical explaining gesture, glowing golden blueprint aura, sleek dark laboratory background"
          : "sly confident overlord smirk, slow cinematic aura, dark shibuya twilight rim lighting";

  return [
    "masterpiece, best quality, dark fantasy modern japanese TV anime keyframe, sharp cel shading, G-pen black lineart",
    "handsome male demon king overlord in popped-collar black long coat with gold trim, spiky silver-gray hair with crimson bang streak, glowing amber eyes, asymmetrical black horns",
    actionCue,
    label ? `subject concept: ${label}` : "",
    topic ? `topic: ${topic}` : "",
    narration ? `mood cue: ${narration}` : ""
  ]
    .filter(Boolean)
    .join(", ");
}

/**
 * Dynamically builds a valid ComfyUI API graph matching installed AnimateDiff + LoRA + IP-Adapter + VHS nodes.
 */
export function buildComfyAnimePromptGraph({
  objInfo = {},
  scene = {},
  topic = "",
  checkpointName = "",
  loraName = "",
  loraStrength = 0.72,
  motionLoraName = "auto",
  useCharacterLock = true,
  styleMemoryHints = [],
  width = 448,
  height = 768,
  frameCount = 16,
  fps = 10
}) {
  const checkpoints = extractChoicesFromObjectInfo(objInfo, "CheckpointLoaderSimple", "ckpt_name");
  const loras = extractChoicesFromObjectInfo(objInfo, "LoraLoader", "lora_name");
  const vaes = extractChoicesFromObjectInfo(objInfo, "VAELoader", "vae_name");
  const motionModels = extractChoicesFromObjectInfo(objInfo, "ADE_AnimateDiffLoaderGen1", "model_name");
  const motionLoras = extractMotionLoraChoices(objInfo);
  const inputImages = extractChoicesFromObjectInfo(objInfo, "LoadImage", "image");

  if (!checkpoints.length || !motionModels.length) {
    throw new Error("ComfyUI belum memiliki checkpoint SD1.5 atau model AnimateDiff (jalankan Sel 2 notebook).");
  }
  if (!objInfo?.VHS_VideoCombine) {
    throw new Error("Node VHS_VideoCombine (ComfyUI-VideoHelperSuite) belum aktif di ComfyUI.");
  }

  const chosenCkpt = pickBestChoice(checkpointName, checkpoints, [/counterfeit/i, /toonyou/i, /anything/i]);
  const chosenMotion = pickBestChoice(
    "",
    motionModels,
    [/lightning_4step/i, /lightning_8step/i, /v3_sd15/i]
  );
  const chosenVae = pickBestChoice("", vaes, [/vae-ft-mse/i]);
  const is8Step = /8step/i.test(chosenMotion);
  const isLightning = /lightning/i.test(chosenMotion);
  const steps = isLightning ? (is8Step ? 8 : 4) : 18;
  const cfg = isLightning ? 1.25 : 6.5;

  const graph = {};
  let nextId = 1;
  const alloc = () => String(nextId++);

  const ckptId = alloc();
  graph[ckptId] = {
    class_type: "CheckpointLoaderSimple",
    inputs: { ckpt_name: chosenCkpt }
  };

  let modelRef = [ckptId, 0];
  let clipRef = [ckptId, 1];
  let vaeRef = [ckptId, 2];

  if (chosenVae && objInfo?.VAELoader) {
    const vaeId = alloc();
    graph[vaeId] = {
      class_type: "VAELoader",
      inputs: { vae_name: chosenVae }
    };
    vaeRef = [vaeId, 0];
  }

  let usedLora = "";
  const chosenLora =
    loraName && loraName !== "none"
      ? loraName === "auto"
        ? pickBestChoice("", loras, [/maou/i, /dark/i, /anime/i])
        : loras.includes(loraName)
          ? loraName
          : ""
      : "";

  if (chosenLora && objInfo?.LoraLoader) {
    const loraId = alloc();
    const strength = Math.max(0.1, Math.min(1.3, Number(loraStrength) || 0.72));
    graph[loraId] = {
      class_type: "LoraLoader",
      inputs: {
        model: modelRef,
        clip: clipRef,
        lora_name: chosenLora,
        strength_model: strength,
        strength_clip: strength
      }
    };
    modelRef = [loraId, 0];
    clipRef = [loraId, 1];
    usedLora = chosenLora;
  }

  // Optional zero-shot Character Lock from mc_default.jpg via IP-Adapter Plus when schema matches cleanly
  let usedCharAnchor = "";
  const anchorImg = useCharacterLock ? resolveAnchorInputForPhase(scene?.phase, inputImages) : "";
  const ipaUniReq = objInfo?.IPAdapterUnifiedLoader?.input?.required || {};
  const ipaAdvReq = objInfo?.IPAdapterAdvanced?.input?.required || {};
  if (
    anchorImg &&
    ipaUniReq.model &&
    ipaUniReq.preset &&
    ipaAdvReq.model &&
    ipaAdvReq.ipadapter &&
    ipaAdvReq.image
  ) {
    const imgNodeId = alloc();
    graph[imgNodeId] = {
      class_type: "LoadImage",
      inputs: { image: anchorImg }
    };
    const presetChoices = Array.isArray(ipaUniReq.preset[0]) ? ipaUniReq.preset[0] : [];
    const chosenPreset =
      presetChoices.find((p) => /PLUS \(high/i.test(p)) ||
      presetChoices.find((p) => /PLUS/i.test(p)) ||
      presetChoices[0] ||
      "PLUS (high strength)";

    const uniId = alloc();
    graph[uniId] = {
      class_type: "IPAdapterUnifiedLoader",
      inputs: {
        model: modelRef,
        preset: chosenPreset
      }
    };

    const weightTypes = Array.isArray(ipaAdvReq.weight_type?.[0]) ? ipaAdvReq.weight_type[0] : [];
    const embedNorms = Array.isArray(ipaAdvReq.embeds_scaling?.[0]) ? ipaAdvReq.embeds_scaling[0] : [];
    const advId = alloc();
    graph[advId] = {
      class_type: "IPAdapterAdvanced",
      inputs: {
        model: [uniId, 0],
        ipadapter: [uniId, 1],
        image: [imgNodeId, 0],
        weight: 0.62,
        weight_type: weightTypes.includes("style transfer") ? "linear" : weightTypes[0] || "linear",
        combine_embeds: "concat",
        start_at: 0.0,
        end_at: 0.85,
        embeds_scaling: embedNorms[0] || "V only"
      }
    };
    modelRef = [advId, 0];
    usedCharAnchor = anchorImg;
  }

  // AnimateDiff Loader + Optional Motion LoRA
  let motionLoraRef = null;
  const chosenMotionLora = resolveMotionLoraForPhase(scene?.phase, motionLoras, motionLoraName);
  const mlReq = objInfo?.ADE_AnimateDiffLoRALoader?.input?.required || {};
  const mlInputKey = mlReq.name ? "name" : mlReq.lora_name ? "lora_name" : "";
  if (chosenMotionLora && mlInputKey) {
    const mlId = alloc();
    graph[mlId] = {
      class_type: "ADE_AnimateDiffLoRALoader",
      inputs: {
        [mlInputKey]: chosenMotionLora,
        strength: 0.7
      }
    };
    motionLoraRef = [mlId, 0];
  }

  const betaChoices = extractChoicesFromObjectInfo(objInfo, "ADE_AnimateDiffLoaderGen1", "beta_schedule");
  const adInputs = {
    model: modelRef,
    model_name: chosenMotion,
    beta_schedule:
      betaChoices.find((b) => /sqrt_linear/i.test(b)) || betaChoices[0] || "sqrt_linear (AnimateDiff)"
  };
  if (motionLoraRef) {
    adInputs.motion_lora = motionLoraRef;
  }

  const adId = alloc();
  graph[adId] = {
    class_type: "ADE_AnimateDiffLoaderGen1",
    inputs: adInputs
  };
  modelRef = [adId, 0];

  const posId = alloc();
  graph[posId] = {
    class_type: "CLIPTextEncode",
    inputs: {
      text: buildAnimeScenePositivePrompt(scene, topic),
      clip: clipRef
    }
  };

  const extraNegs = Array.isArray(styleMemoryHints)
    ? styleMemoryHints
        .map((h) => String(h || "").replace(/^Hindari pola aneh:\s*/i, "").trim())
        .filter(Boolean)
        .slice(0, 3)
        .map((h) => h.slice(0, 80))
    : [];
  const negativeText = [
    "3d cgi, photorealistic, blurry, deformed hands, extra limbs, lowres, watermark, chibi, bad anatomy",
    ...extraNegs
  ].join(", ");

  const negId = alloc();
  graph[negId] = {
    class_type: "CLIPTextEncode",
    inputs: {
      text: negativeText,
      clip: clipRef
    }
  };

  const latentId = alloc();
  graph[latentId] = {
    class_type: "EmptyLatentImage",
    inputs: {
      width: Math.max(384, Math.min(576, Number(width) || 448)),
      height: Math.max(512, Math.min(896, Number(height) || 768)),
      batch_size: Math.max(8, Math.min(24, Number(frameCount) || 16))
    }
  };

  const samplerId = alloc();
  graph[samplerId] = {
    class_type: "KSampler",
    inputs: {
      model: modelRef,
      positive: [posId, 0],
      negative: [negId, 0],
      latent_image: [latentId, 0],
      seed: Math.floor(Math.random() * 1_000_000_000),
      steps,
      cfg,
      sampler_name: "euler",
      scheduler: "sgm_uniform",
      denoise: 1.0
    }
  };

  const decodeId = alloc();
  graph[decodeId] = {
    class_type: "VAEDecode",
    inputs: {
      samples: [samplerId, 0],
      vae: vaeRef
    }
  };

  const vhsReq = objInfo?.VHS_VideoCombine?.input?.required || {};
  const vhsInputs = {
    images: [decodeId, 0],
    frame_rate: Math.max(8, Math.min(16, Number(fps) || 10)),
    loop_count: 0,
    filename_prefix: "MaouEdu_LoRA",
    format: "video/h264-mp4",
    pingpong: false,
    save_output: true
  };
  if (vhsReq.pix_fmt) vhsInputs.pix_fmt = "yuv420p";
  if (vhsReq.crf) vhsInputs.crf = 19;
  if (vhsReq.save_metadata) vhsInputs.save_metadata = true;

  const vhsId = alloc();
  graph[vhsId] = {
    class_type: "VHS_VideoCombine",
    inputs: vhsInputs
  };

  return {
    prompt: graph,
    meta: {
      checkpoint: chosenCkpt,
      motionModel: chosenMotion,
      lora: usedLora || "none",
      motionLora: chosenMotionLora || "none",
      characterAnchor: usedCharAnchor || "none",
      steps,
      cfg
    }
  };
}

export async function startComfyLoraClipJob({
  comfyUrl = "",
  scene = {},
  topic = "",
  checkpointName = "",
  loraName = "auto",
  loraStrength = 0.72,
  motionLoraName = "auto",
  useCharacterLock = true,
  styleMemoryHints = []
}) {
  const status = await getComfyWorkerStatus({ comfyUrlOverride: comfyUrl });
  const baseUrl = normalizeComfyBaseUrl(comfyUrl) || status.worker?.tunnelUrl;
  if (!status.online || !baseUrl) {
    return {
      ok: false,
      offline: true,
      error: status.error || "Server GPU Kaggle/Colab sedang offline.",
      worker: status.worker
    };
  }

  try {
    const objInfo = await fetchComfyJson(baseUrl, "/object_info", 7000);
    const { prompt, meta } = buildComfyAnimePromptGraph({
      objInfo,
      scene,
      topic,
      checkpointName,
      loraName,
      loraStrength,
      motionLoraName,
      useCharacterLock,
      styleMemoryHints
    });

    const resp = await fetch(`${baseUrl}/prompt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, client_id: "maouedu-studio" }),
      signal: AbortSignal.timeout(10000)
    });
    const text = await resp.text();
    let data = {};
    try {
      data = JSON.parse(text);
    } catch {}

    if (!resp.ok || !data?.prompt_id) {
      return {
        ok: false,
        error: data?.error?.message || `ComfyUI /prompt gagal (HTTP ${resp.status}): ${text.slice(0, 180)}`,
        worker: status.worker
      };
    }

    return {
      ok: true,
      status: "running",
      promptId: data.prompt_id,
      meta,
      worker: status.worker
    };
  } catch (err) {
    return {
      ok: false,
      error: `Gagal memulai render LoRA di ComfyUI: ${err?.message || "unknown"}`,
      worker: status.worker
    };
  }
}

export async function pollComfyLoraClipJob({ promptId = "", comfyUrl = "" }) {
  const cleanId = String(promptId || "").trim();
  if (!cleanId) {
    return { ok: false, error: "promptId ComfyUI wajib dikirim." };
  }

  const state = await loadWorkerRegistry();
  const baseUrl = normalizeComfyBaseUrl(comfyUrl) || state.tunnelUrl;
  if (!baseUrl) {
    return { ok: false, error: "URL Server GPU ComfyUI tidak tersedia." };
  }

  try {
    const hist = await fetchComfyJson(baseUrl, `/history/${encodeURIComponent(cleanId)}`, 6000);
    const entry = hist?.[cleanId];
    if (!entry) {
      return {
        ok: true,
        done: false,
        status: "running",
        promptId: cleanId
      };
    }

    if (entry.status?.status_str === "error") {
      return {
        ok: false,
        done: true,
        error: "Render ComfyUI mengalami error di GPU — cek Sel 5 log notebook."
      };
    }

    const outputs = entry.outputs || {};
    let videoItem = null;
    for (const nodeOut of Object.values(outputs)) {
      const list = nodeOut?.gifs || nodeOut?.videos || [];
      if (Array.isArray(list) && list.length) {
        videoItem = list[0];
        break;
      }
    }

    if (!videoItem?.filename) {
      return {
        ok: true,
        done: false,
        status: "running",
        promptId: cleanId
      };
    }

    const viewUrl =
      `${baseUrl}/view?filename=${encodeURIComponent(videoItem.filename)}` +
      `&subfolder=${encodeURIComponent(videoItem.subfolder || "")}` +
      `&type=${encodeURIComponent(videoItem.type || "output")}`;
    const vidResp = await fetch(viewUrl, { signal: AbortSignal.timeout(22000) });
    if (!vidResp.ok) {
      return {
        ok: false,
        done: true,
        error: `Gagal mengunduh hasil MP4 dari ComfyUI (HTTP ${vidResp.status}).`
      };
    }

    const buf = Buffer.from(await vidResp.arrayBuffer());
    const nowMs = Date.now();
    const ticked = accumulateOnlineTick({ ...state, lastHeartbeatAt: new Date(nowMs).toISOString() }, nowMs);
    await saveWorkerRegistry(ticked);
    const workerSnap = computeQuotaSnapshot(ticked, { online: true, nowMs });

    if (buf.length > MAX_RETURN_VIDEO_BYTES) {
      return {
        ok: true,
        done: true,
        status: "succeed",
        mimeType: "video/mp4",
        videoUrl: viewUrl,
        bytes: buf.length,
        worker: workerSnap
      };
    }

    return {
      ok: true,
      done: true,
      status: "succeed",
      mimeType: "video/mp4",
      videoDataUrl: `data:video/mp4;base64,${buf.toString("base64")}`,
      bytes: buf.length,
      worker: workerSnap
    };
  } catch (err) {
    return {
      ok: false,
      error: `ComfyUI poll error: ${err?.message || "timeout"}`
    };
  }
}
