import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CHARACTER_BIBLE,
  analyzeTikTokUrl,
  generateScriptFromPrompt,
  regenerateSingleSceneInScript,
  synthesizeSpeechStateless
} from "./lib/maou-engine.js";
import { compileGeminiCinemaVideo } from "./lib/gemini-video-renderer.js";
import { compileAnimeMappaVideo } from "./lib/video-ai/anime-director.js";
import { getStyleAnchorsStatus } from "./lib/video-ai/mappa-asset-generator.js";
import {
  isVeoHeroEnabled,
  startVeoHeroShotJob,
  pollVeoHeroShotJob
} from "./lib/video-ai/veo-hero-adapter.js";
import { researchAndPlanVisualWorld } from "./lib/video-ai/visual-researcher.js";
import { critiqueAndRefineRenderedFrame } from "./lib/video-ai/visual-critic.js";
import { verifyAccessPin } from "./lib/supabase/server.js";
import {
  enqueueMissing3DAssetJob,
  fetchActive3DAssetCatalog,
  list3DAssetJobs,
  registerCatalog3DAsset
} from "./lib/supabase/assets-3d.js";
import {
  createVideoProject,
  deleteVideoProject,
  getVideoProject,
  listVideoProjects,
  renameVideoProject,
  saveVideoProject
} from "./lib/supabase/projects.js";
import {
  evaluateSceneWithDirectorGate,
  evolveDirectorPlaybook,
  fetchActiveDirectorContext,
  ingestVtReference,
  recordSceneFeedback,
  rollbackDirectorPlaybook
} from "./lib/video-ai/director-brain.js";
import { getGeminiEngineCacheSize, getTrainedVoiceProfile } from "./lib/voice-ai/gemini-tts-engine.js";
import { getProductionVoiceStatus } from "./lib/voice-ai/production-voice-lock.js";
import { getTtsOrchestratorStats } from "./lib/voice-ai/tts-orchestrator.js";
import { calibrateFreeVoiceProfile } from "./lib/voice-ai/voice-trainer.js";
import { fetchLiveGeminiModels, getBuiltinGeminiCatalog } from "./lib/video-ai/gemini-models.js";
import { collectSumopodKeys, fetchSumopodModels } from "./lib/video-ai/sumopod-client.js";
import {
  getTrainedScriptSummary,
  trainFreeScriptAiFromSumopod
} from "./lib/video-ai/script-trainer.js";
import {
  ackWorkerOffline,
  calibrateWorkerQuota,
  computeQuotaSnapshot,
  getComfyWorkerStatus,
  getRemoteKaggleStatus,
  loadRemoteControlState,
  loadWorkerRegistry,
  parseKaggleCredentials,
  pollComfyLoraClipJob,
  registerOrHeartbeatWorker,
  startComfyLoraClipJob,
  startRemoteKaggleGpu,
  stopRemoteKaggleGpu,
  verifyWorkerBridgeAuth
} from "./lib/video-ai/comfyui-lora-adapter.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const PUBLIC_DIR = path.join(__dirname, "public");

// Load local .env.local or .env automatically if present (never committed to git)
for (const envFile of [".env.local", ".env"]) {
  const envPath = path.join(__dirname, envFile);
  if (fs.existsSync(envPath)) {
    const lines = await fsp.readFile(envPath, "utf-8");
    for (const line of lines.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && process.env[m[1]] === undefined) {
        process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
      }
    }
  }
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml"
};

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, X-Access-Pin, X-Bridge-Secret"
  });
  res.end(JSON.stringify(data));
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf-8");
  return raw ? JSON.parse(raw) : {};
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = decodeURIComponent(parsedUrl.pathname);

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Access-Pin, X-Bridge-Secret"
    });
    return res.end();
  }

  try {
    if (pathname === "/api/config" && req.method === "GET") {
      const [workerState, remoteControl] = await Promise.all([
        loadWorkerRegistry(),
        loadRemoteControlState()
      ]);
      const kaggleCreds = parseKaggleCredentials();
      const lastHbMs = Date.parse(workerState.lastHeartbeatAt || "");
      const recentlyAlive = Boolean(
        workerState.tunnelUrl && Number.isFinite(lastHbMs) && Date.now() - lastHbMs < 150000
      );
      const hasSumopodEnvKey = collectSumopodKeys().length > 0;
      return sendJson(res, 200, {
        elevenlabsVoiceId: process.env.ELEVENLABS_VOICE_ID || CHARACTER_BIBLE.defaultVoiceId,
        defaultVoiceProvider: "gemini_free",
        defaultFreePreset: "maou_overlord",
        trainedVoiceProfile: getTrainedVoiceProfile(),
        productionVoiceStatus: getProductionVoiceStatus({
          hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
          memoryCacheCount: getTtsOrchestratorStats().cacheSize + getGeminiEngineCacheSize()
        }),
        geminiCatalog: getBuiltinGeminiCatalog(),
        hasElevenlabsEnvKey: Boolean(process.env.ELEVENLABS_API_KEY),
        hasGeminiEnvKey: Boolean(process.env.GEMINI_API_KEY),
        hasSumopodEnvKey,
        hasKaggleEnvAuth: Boolean(kaggleCreds.ok),
        defaultKaggleUsername: kaggleCreds.username || "",
        defaultKaggleSlug: remoteControl.kaggleKernelId || kaggleCreds.kernelId || "",
        defaultSumopodModel: process.env.SUMOPOD_MODEL || "deepseek-v4.1-flash-1017",
        defaultAiProvider: process.env.DEFAULT_AI_PROVIDER || "auto",
        trainedScriptSummary: getTrainedScriptSummary(),
        enableVeoHeroShots: isVeoHeroEnabled(),
        gpuWorker: {
          ...computeQuotaSnapshot(workerState, { online: recentlyAlive }),
          remoteControl,
          checkpoints: workerState.availableCheckpoints || [],
          loras: workerState.availableLoras || [],
          motionLoras: workerState.availableMotionLoras || []
        },
        styleAnchors: getStyleAnchorsStatus(),
        character: CHARACTER_BIBLE
      });
    }

    if (pathname === "/api/comfy-lora") {
      if (req.method === "GET") {
        const comfyUrl = parsedUrl.searchParams.get("comfyUrl") || "";
        const quick = parsedUrl.searchParams.get("quick") === "1";
        return sendJson(res, 200, await getComfyWorkerStatus({ comfyUrlOverride: comfyUrl, quick }));
      }
      if (req.method === "POST") {
        const body = await readJsonBody(req);
        const action = String(body?.action || "status").trim().toLowerCase();
        if (
          action === "register" ||
          action === "heartbeat" ||
          action === "offline_ack" ||
          action === "calibrate_quota" ||
          action === "remote_start" ||
          action === "remote_stop" ||
          action === "remote_status"
        ) {
          const auth = verifyWorkerBridgeAuth(req, body);
          if (!auth.ok) return sendJson(res, auth.status || 401, { ok: false, error: auth.error });
          if (action === "calibrate_quota") {
            return sendJson(res, 200, await calibrateWorkerQuota(body));
          }
          if (action === "offline_ack") {
            return sendJson(res, 200, await ackWorkerOffline(body));
          }
          if (action === "remote_start") {
            return sendJson(
              res,
              200,
              await startRemoteKaggleGpu({
                ...body,
                webBaseUrl: body?.webBaseUrl || `http://localhost:${PORT}`
              })
            );
          }
          if (action === "remote_stop") {
            return sendJson(res, 200, await stopRemoteKaggleGpu());
          }
          if (action === "remote_status") {
            return sendJson(res, 200, await getRemoteKaggleStatus(body));
          }
          return sendJson(res, 200, await registerOrHeartbeatWorker({ ...body, action }));
        }
        if (action === "status") {
          return sendJson(
            res,
            200,
            await getComfyWorkerStatus({
              comfyUrlOverride: body?.comfyUrl || "",
              quick: Boolean(body?.quick)
            })
          );
        }
        if (action === "poll") {
          return sendJson(
            res,
            200,
            await pollComfyLoraClipJob({
              promptId: body?.promptId || "",
              comfyUrl: body?.comfyUrl || ""
            })
          );
        }
        if (action === "start") {
          return sendJson(
            res,
            200,
            await startComfyLoraClipJob({
              comfyUrl: body?.comfyUrl || "",
              scene: body?.scene || {},
              topic: body?.topic || "",
              checkpointName: body?.checkpointName || "",
              loraName: body?.loraName || "auto",
              loraStrength: body?.loraStrength ?? 0.72,
              motionLoraName: body?.motionLoraName || "auto",
              useCharacterLock: body?.useCharacterLock !== false,
              styleMemoryHints: Array.isArray(body?.styleMemoryHints) ? body.styleMemoryHints : []
            })
          );
        }
        return sendJson(res, 400, { ok: false, error: `Action tidak dikenal: ${action}` });
      }
    }

    if (pathname === "/api/models" && (req.method === "GET" || req.method === "POST")) {
      const body = req.method === "POST" ? await readJsonBody(req) : {};
      const [geminiRes, sumopodRes] = await Promise.all([
        fetchLiveGeminiModels(body?.geminiApiKey || ""),
        fetchSumopodModels(body?.sumopodApiKey || "", { forceRefresh: req.method === "POST" })
      ]);
      return sendJson(res, 200, { ...geminiRes, sumopod: sumopodRes });
    }

    if (pathname === "/api/analyze-tiktok" && req.method === "POST") {
      const { url } = await readJsonBody(req);
      if (!url) return sendJson(res, 400, { error: "Masukkan link TikTok terlebih dahulu." });
      return sendJson(res, 200, await analyzeTikTokUrl(url));
    }

    if (
      (pathname === "/api/research-and-script" || pathname === "/api/generate-script") &&
      req.method === "POST"
    ) {
      const body = await readJsonBody(req);
      const prompt = (body?.prompt || body?.topic || "").trim();
      if (!prompt) return sendJson(res, 400, { error: "Masukkan prompt terlebih dahulu." });
      const result = await generateScriptFromPrompt({
        prompt,
        referenceUrl: body?.referenceUrl || "",
        renderMode: body?.renderMode || "classic_3d",
        styleMemoryHints: Array.isArray(body?.styleMemoryHints) ? body.styleMemoryHints : [],
        geminiApiKey: body?.geminiApiKey || "",
        geminiModel: body?.geminiModel || "",
        sumopodApiKey: body?.sumopodApiKey || "",
        sumopodModel: body?.sumopodModel || "",
        aiProvider: body?.aiProvider || "auto"
      });
      return sendJson(res, 200, result);
    }

    if (pathname === "/api/visual-research" && req.method === "POST") {
      const body = await readJsonBody(req);
      const topic = String(body?.topic || body?.title || "").trim();
      const scenes = Array.isArray(body?.scenes) ? body.scenes : [];
      if (!topic && !scenes.length) {
        return sendJson(res, 400, { error: "Topik atau scenes wajib diisi untuk riset visual." });
      }
      const result = await researchAndPlanVisualWorld({
        topic,
        title: body?.title || topic,
        scenes,
        geminiApiKey: body?.geminiApiKey || "",
        geminiModel: body?.geminiModel || "",
        sumopodApiKey: body?.sumopodApiKey || "",
        sumopodModel: body?.sumopodModel || "",
        aiProvider: body?.aiProvider || "auto"
      });
      return sendJson(res, 200, result);
    }

    if (pathname === "/api/anime-render" && req.method === "POST") {
      const body = await readJsonBody(req);
      const scenes = Array.isArray(body?.scenes) ? body.scenes : [];
      if (!scenes.length) {
        return sendJson(res, 400, { error: "Scenes tidak boleh kosong untuk Mode Anime 2D." });
      }
      const result = await compileAnimeMappaVideo({
        topic: body?.topic || "",
        title: body?.title || "",
        scenes,
        geminiApiKey: body?.geminiApiKey || "",
        geminiModel: body?.geminiModel || "",
        sumopodApiKey: body?.sumopodApiKey || "",
        sumopodModel: body?.sumopodModel || "",
        aiProvider: body?.aiProvider || "auto",
        styleMemoryHints: Array.isArray(body?.styleMemoryHints) ? body.styleMemoryHints : []
      });
      return sendJson(res, 200, result);
    }

    if (pathname === "/api/veo-hero" && req.method === "POST") {
      const body = await readJsonBody(req);
      const action = body?.action === "poll" ? "poll" : "start";
      if (!isVeoHeroEnabled()) {
        return sendJson(res, 200, {
          ok: false,
          disabled: true,
          error: "Veo Hero-Shot Mode nonaktif (ENABLE_VEO_HERO_SHOTS=false)."
        });
      }
      const result =
        action === "poll"
          ? await pollVeoHeroShotJob({
              operationName: body?.operationName || "",
              geminiApiKey: body?.geminiApiKey || ""
            })
          : await startVeoHeroShotJob({
              keyframeDataUrl: body?.keyframeDataUrl || "",
              scene: body?.scene || {},
              blueprint: body?.blueprint || {},
              topic: body?.topic || "",
              geminiApiKey: body?.geminiApiKey || ""
            });
      return sendJson(res, 200, result);
    }

    if (pathname === "/api/gemini-render" && req.method === "POST") {
      const body = await readJsonBody(req);
      const scenes = Array.isArray(body?.scenes) ? body.scenes : [];
      if (!scenes.length) {
        return sendJson(res, 400, { error: "Scenes tidak boleh kosong untuk Gemini Cinema." });
      }
      const result = await compileGeminiCinemaVideo({
        topic: body?.topic || "",
        title: body?.title || "",
        scenes,
        visualPlan: body?.visualPlan || null,
        geminiApiKey: body?.geminiApiKey || "",
        enableKeyframes: Boolean(body?.enableKeyframes),
        enableCustomRigs: body?.enableCustomRigs !== false,
        styleMemoryHints: Array.isArray(body?.styleMemoryHints) ? body.styleMemoryHints : []
      });
      return sendJson(res, 200, result);
    }

    if (pathname === "/api/video-critic" && req.method === "POST") {
      const body = await readJsonBody(req);
      if (!body?.frameDataUrl) {
        return sendJson(res, 400, { error: "frameDataUrl wajib dikirim." });
      }
      const result = await critiqueAndRefineRenderedFrame({
        frameDataUrl: body.frameDataUrl,
        frameStartDataUrl: body.frameStartDataUrl || "",
        frameEndDataUrl: body.frameEndDataUrl || "",
        motionTelemetry: body.motionTelemetry || null,
        sceneIndex: Number(body.sceneIndex) || 0,
        blueprint: body.blueprint || null,
        scene: body.scene || {},
        topic: body.topic || "",
        geminiApiKey: body.geminiApiKey || "",
        geminiModel: body.geminiModel || "",
        sumopodApiKey: body.sumopodApiKey || "",
        sumopodModel: body.sumopodModel || "",
        aiProvider: body.aiProvider || "auto"
      });
      return sendJson(res, 200, result);
    }

    if (pathname === "/api/director/playbook" && req.method === "GET") {
      return sendJson(res, 200, { ok: true, ...(await fetchActiveDirectorContext()) });
    }

    if (pathname === "/api/assets-3d" || pathname === "/api/assets-3d/") {
      if (req.method === "GET") {
        const category = parsedUrl.searchParams.get("category") || "";
        const includeBuiltinSeed = parsedUrl.searchParams.get("includeSeed") !== "0";
        const includeJobs = parsedUrl.searchParams.get("includeJobs") === "1";
        const status = parsedUrl.searchParams.get("status") || "";
        const catalog = await fetchActive3DAssetCatalog({ category, includeBuiltinSeed });
        const payload = { ...catalog };
        if (includeJobs) {
          const jobsRes = await list3DAssetJobs({ status });
          payload.jobs = jobsRes.jobs || [];
          payload.jobsSchemaReady = jobsRes.schemaReady;
        }
        return sendJson(res, 200, payload);
      }
      if (req.method === "POST") {
        const auth = verifyAccessPin(req);
        if (!auth.ok) return sendJson(res, auth.status, { ok: false, error: auth.error });
        const body = await readJsonBody(req);
        const action = String(body?.action || "enqueue").trim().toLowerCase();
        if (action === "register") {
          const reg = await registerCatalog3DAsset({
            slug: body?.slug || "",
            name: body?.name || body?.objectName || "",
            category: body?.category || "",
            tags: Array.isArray(body?.tags) ? body.tags : [],
            glbUrl: body?.glbUrl || body?.glb_url || "",
            targetSize: body?.targetSize ?? body?.target_size ?? 1.6,
            defaultMotion: body?.defaultMotion || body?.default_motion || "idle_float",
            polyCount: body?.polyCount ?? body?.poly_count ?? null,
            sourceQuality: body?.sourceQuality || body?.source_quality || "studio_kaggle"
          });
          return sendJson(res, 200, reg);
        }
        const queued = await enqueueMissing3DAssetJob({
          objectName: body?.objectName || body?.object_name || "",
          slug: body?.slug || "",
          visualPrompt: body?.visualPrompt || body?.visual_prompt || "",
          styleGuide: body?.styleGuide || body?.style_guide || "",
          category: body?.category || "",
          priority: body?.priority ?? 5,
          requestedFrom: body?.requestedFrom || body?.requested_from || "api_manual"
        });
        return sendJson(res, 200, queued);
      }
    }

    if (pathname === "/api/projects" || pathname === "/api/projects/") {
      const auth = verifyAccessPin(req);
      if (!auth.ok) return sendJson(res, auth.status, { ok: false, error: auth.error });

      if (req.method === "GET") {
        const id = parsedUrl.searchParams.get("id") || parsedUrl.searchParams.get("clientProjectId") || "";
        if (id) {
          const got = await getVideoProject(id);
          return sendJson(res, got.status || 200, got);
        }
        const includeArchived = parsedUrl.searchParams.get("includeArchived") === "1";
        const limit = Number(parsedUrl.searchParams.get("limit") || 50);
        const search = parsedUrl.searchParams.get("q") || parsedUrl.searchParams.get("search") || "";
        const listed = await listVideoProjects({ includeArchived, limit, search });
        return sendJson(res, listed.status || 200, listed);
      }

      if (req.method === "POST") {
        let body;
        try {
          body = await readJsonBody(req);
        } catch {
          return sendJson(res, 400, { ok: false, error: "Payload JSON tidak valid." });
        }
        const action = String(body?.action || "create").trim().toLowerCase();
        if (action === "rename") {
          const r = await renameVideoProject(body?.id || body?.clientProjectId, body?.title);
          return sendJson(res, r.status || 200, r);
        }
        if (action === "delete") {
          const d = await deleteVideoProject(body?.id || body?.clientProjectId, { confirmed: Boolean(body?.confirmed) });
          return sendJson(res, d.status || 200, d);
        }
        if (action === "save" || action === "sync") {
          const s = await saveVideoProject(body?.id || body?.clientProjectId, body);
          return sendJson(res, s.status || 200, s);
        }
        const c = await createVideoProject(body);
        return sendJson(res, c.status || 201, c);
      }

      if (req.method === "PATCH") {
        let body;
        try {
          body = await readJsonBody(req);
        } catch {
          return sendJson(res, 400, { ok: false, error: "Payload JSON tidak valid." });
        }
        const action = String(body?.action || "save").trim().toLowerCase();
        const r =
          action === "rename"
            ? await renameVideoProject(body?.id || body?.clientProjectId, body?.title)
            : await saveVideoProject(body?.id || body?.clientProjectId, body);
        return sendJson(res, r.status || 200, r);
      }

      if (req.method === "DELETE") {
        let body = {};
        try {
          body = await readJsonBody(req);
        } catch {}
        const id = parsedUrl.searchParams.get("id") || parsedUrl.searchParams.get("clientProjectId") || body?.id || body?.clientProjectId || "";
        const confirmed =
          parsedUrl.searchParams.get("confirm") === "1" ||
          parsedUrl.searchParams.get("confirmed") === "true" ||
          Boolean(body?.confirmed);
        const d = await deleteVideoProject(id, { confirmed });
        return sendJson(res, d.status || 200, d);
      }
    }

    if (pathname === "/api/director/ingest-vt" && req.method === "POST") {
      const auth = verifyAccessPin(req);
      if (!auth.ok) return sendJson(res, auth.status, { error: auth.error });
      const body = await readJsonBody(req);
      const result = await ingestVtReference({
        title: body?.title || "",
        referenceUrl: body?.referenceUrl || body?.url || "",
        sourceNotes: body?.sourceNotes || body?.notes || "",
        avgCutDurationHint: body?.avgCutDurationHint ?? null,
        thumbnailDataUrl: body?.thumbnailDataUrl || "",
        geminiApiKey: body?.geminiApiKey || ""
      });
      return sendJson(res, 200, result);
    }

    if (pathname === "/api/regenerate-scene" && req.method === "POST") {
      const body = await readJsonBody(req);
      if (!body?.scriptObj || !Array.isArray(body.scriptObj.scenes)) {
        return sendJson(res, 400, { ok: false, error: "scriptObj.scenes wajib dikirim." });
      }
      const result = await regenerateSingleSceneInScript({
        scriptObj: body.scriptObj,
        sceneIndex: Number(body.sceneIndex) || 0,
        defects: Array.isArray(body.defects) ? body.defects : [],
        reason: body.reason || "",
        renderMode: body.renderMode || "classic_3d",
        geminiApiKey: body.geminiApiKey || "",
        sumopodApiKey: body.sumopodApiKey || ""
      });
      return sendJson(res, 200, result);
    }

    if (pathname === "/api/director/critic" && req.method === "POST") {
      const auth = verifyAccessPin(req);
      if (!auth.ok) return sendJson(res, auth.status, { error: auth.error });
      const body = await readJsonBody(req);
      if (!body?.frameDataUrl) {
        return sendJson(res, 400, { error: "frameDataUrl wajib dikirim." });
      }
      const result = await evaluateSceneWithDirectorGate({
        frameDataUrl: body.frameDataUrl,
        frameStartDataUrl: body.frameStartDataUrl || "",
        frameEndDataUrl: body.frameEndDataUrl || "",
        motionTelemetry: body.motionTelemetry || null,
        blueprint: body.blueprint || null,
        targetMode: body.targetMode || (body.blueprint ? "anime_mappa" : "classic_3d"),
        scene: body.scene || {},
        topic: body.topic || "",
        runId: body.runId || null,
        sceneIndex: body.sceneIndex ?? 0,
        retryCount: body.retryCount ?? 0,
        geminiApiKey: body.geminiApiKey || ""
      });
      return sendJson(res, 200, result);
    }

    if (pathname === "/api/director/feedback" && req.method === "POST") {
      const auth = verifyAccessPin(req);
      if (!auth.ok) return sendJson(res, auth.status, { error: auth.error });
      const body = await readJsonBody(req);
      const result = await recordSceneFeedback({
        runId: body?.runId || null,
        topic: body?.topic || "",
        scope: body?.scope || "scene",
        targetMode: body?.targetMode || body?.motionConfig?.targetMode || body?.motionConfig?.renderMode || "anime_mappa",
        issueTags: Array.isArray(body?.issueTags) ? body.issueTags : [],
        sceneIndex: body?.sceneIndex ?? 0,
        sceneType: body?.sceneType || "host",
        promptUsed: body?.promptUsed || "",
        motionConfig: body?.motionConfig || {},
        criticScore: body?.criticScore ?? null,
        criticDefects: Array.isArray(body?.criticDefects) ? body.criticDefects : [],
        retryCount: body?.retryCount ?? 0,
        userRating: body?.userRating || "good",
        userNote: body?.userNote || "",
        previewDataUrl: body?.previewDataUrl || "",
        geminiApiKey: body?.geminiApiKey || ""
      });
      return sendJson(res, 200, result);
    }

    if (pathname === "/api/director/evolve" && req.method === "POST") {
      const auth = verifyAccessPin(req);
      if (!auth.ok) return sendJson(res, auth.status, { error: auth.error });
      const body = await readJsonBody(req);
      const result = await evolveDirectorPlaybook({
        triggerReason: body?.triggerReason || "Manual Upgrade Brain Now",
        extraNote: body?.extraNote || "",
        targetMode: body?.targetMode || "anime_mappa",
        geminiApiKey: body?.geminiApiKey || ""
      });
      return sendJson(res, 200, result);
    }

    if (pathname === "/api/director/rollback" && req.method === "POST") {
      const auth = verifyAccessPin(req);
      if (!auth.ok) return sendJson(res, auth.status, { error: auth.error });
      const body = await readJsonBody(req);
      const result = await rollbackDirectorPlaybook(body?.version);
      return sendJson(res, 200, result);
    }

    if (pathname === "/api/tts" && req.method === "POST") {
      const body = await readJsonBody(req);
      if (!body?.text) return sendJson(res, 400, { ok: false, error: "Text kosong" });
      const result = await synthesizeSpeechStateless({
        text: body.text,
        voiceId: body.voiceId,
        elevenlabsApiKey: "",
        voiceProvider: "gemini_free",
        voicePreset: "maou_overlord",
        phase: body.phase || "JADI",
        geminiApiKey: body.geminiApiKey || "",
        geminiTtsModel: body.geminiTtsModel || "",
        customVoiceProfile: null,
        preferClientNeuralBackup: false,
        forceGttsFallback: false,
        allowGttsFallback: false,
        fallbackStage: "",
        clientAttempts: Array.isArray(body.clientAttempts) ? body.clientAttempts : [],
        requestId: body.requestId || "",
        lockedProvider: "gemini_free",
        disableModelRotation: true,
        allowAutoProviderFallback: false,
        strictProductionVoiceLock: true,
        bypassCache: Boolean(body.bypassCache)
      });
      return sendJson(res, 200, result);
    }

    if (pathname === "/api/script-train") {
      if (req.method === "GET") {
        return sendJson(res, 200, { ok: true, summary: getTrainedScriptSummary() });
      }
      if (req.method === "POST") {
        const body = await readJsonBody(req);
        const result = await trainFreeScriptAiFromSumopod({
          sumopodApiKey: body?.sumopodApiKey || "",
          sumopodModel: body?.sumopodModel || "",
          geminiApiKey: body?.geminiApiKey || "",
          extraFocus: body?.extraFocus || ""
        });
        return sendJson(res, 200, result);
      }
    }

    if (pathname === "/api/voice-train" && req.method === "POST") {
      const body = await readJsonBody(req);
      const result = await calibrateFreeVoiceProfile({
        referenceAudioDataUrl: body?.referenceAudioDataUrl || "",
        targetDescription: body?.targetDescription || "",
        presetId: body?.presetId || "maou_overlord",
        sampleText:
          body?.sampleText ||
          "Eh bro, lu pernah mikir nggak kenapa mesin ini bisa muter secepat kilat? TAPI... ternyata ada rahasia fisika gila di baliknya!",
        geminiApiKey: body?.geminiApiKey || ""
      });
      return sendJson(res, 200, result);
    }

    const filePath = path.join(PUBLIC_DIR, pathname === "/" ? "index.html" : pathname);
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      return res.end("Forbidden");
    }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "Cache-Control": "no-cache"
      });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(404);
      res.end("Not Found");
    }
  } catch (err) {
    console.error("Local server error:", err);
    sendJson(res, 500, { ok: false, error: err.message || "Internal server error" });
  }
});

server.listen(PORT, () => {
  console.log(`MaouEdu AI Video Studio running locally at http://localhost:${PORT}`);
});
