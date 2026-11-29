import {
  ackWorkerOffline,
  calibrateWorkerQuota,
  getComfyWorkerStatus,
  getRemoteKaggleStatus,
  pollComfyLoraClipJob,
  registerOrHeartbeatWorker,
  startComfyLoraClipJob,
  startRemoteKaggleGpu,
  stopRemoteKaggleGpu,
  verifyWorkerBridgeAuth
} from "../lib/video-ai/comfyui-lora-adapter.js";

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Access-Pin, X-Bridge-Secret"
  };
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders() });
}

export async function GET(request) {
  try {
    const url = new URL(request.url);
    const comfyUrl = url.searchParams.get("comfyUrl") || "";
    const quick = url.searchParams.get("quick") === "1";
    const result = await getComfyWorkerStatus({ comfyUrlOverride: comfyUrl, quick });
    return Response.json(result, { headers: corsHeaders() });
  } catch (error) {
    console.error("ComfyUI LoRA GET error:", error);
    return Response.json(
      { ok: false, error: error.message || "Gagal memeriksa status Server GPU ComfyUI." },
      { status: 500, headers: corsHeaders() }
    );
  }
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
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
      const auth = verifyWorkerBridgeAuth(request, body);
      if (!auth.ok) {
        return Response.json(
          { ok: false, error: auth.error },
          { status: auth.status || 401, headers: corsHeaders() }
        );
      }
      if (action === "calibrate_quota") {
        return Response.json(await calibrateWorkerQuota(body), { headers: corsHeaders() });
      }
      if (action === "offline_ack") {
        return Response.json(await ackWorkerOffline(body), { headers: corsHeaders() });
      }
      if (action === "remote_start") {
        const reqOrigin = new URL(request.url).origin;
        return Response.json(
          await startRemoteKaggleGpu({ ...body, webBaseUrl: body?.webBaseUrl || reqOrigin }),
          { headers: corsHeaders() }
        );
      }
      if (action === "remote_stop") {
        return Response.json(await stopRemoteKaggleGpu(), { headers: corsHeaders() });
      }
      if (action === "remote_status") {
        return Response.json(await getRemoteKaggleStatus(body), { headers: corsHeaders() });
      }
      const reg = await registerOrHeartbeatWorker({ ...body, action });
      return Response.json(reg, { headers: corsHeaders() });
    }

    if (action === "status") {
      const status = await getComfyWorkerStatus({
        comfyUrlOverride: body?.comfyUrl || "",
        quick: Boolean(body?.quick)
      });
      return Response.json(status, { headers: corsHeaders() });
    }

    if (action === "poll") {
      const poll = await pollComfyLoraClipJob({
        promptId: body?.promptId || "",
        comfyUrl: body?.comfyUrl || ""
      });
      return Response.json(poll, { headers: corsHeaders() });
    }

    if (action === "start") {
      const started = await startComfyLoraClipJob({
        comfyUrl: body?.comfyUrl || "",
        scene: body?.scene || {},
        topic: body?.topic || "",
        checkpointName: body?.checkpointName || "",
        loraName: body?.loraName || "auto",
        loraStrength: body?.loraStrength ?? 0.72,
        motionLoraName: body?.motionLoraName || "auto",
        useCharacterLock: body?.useCharacterLock !== false,
        styleMemoryHints: Array.isArray(body?.styleMemoryHints) ? body.styleMemoryHints : []
      });
      return Response.json(started, { headers: corsHeaders() });
    }

    return Response.json(
      { ok: false, error: `Action tidak dikenal: ${action}` },
      { status: 400, headers: corsHeaders() }
    );
  } catch (error) {
    console.error("ComfyUI LoRA POST error:", error);
    return Response.json(
      { ok: false, error: error.message || "Gagal memproses request ComfyUI LoRA." },
      { status: 500, headers: corsHeaders() }
    );
  }
}
