import { CHARACTER_BIBLE } from "../lib/maou-engine.js";
import { getStyleAnchorsStatus } from "../lib/video-ai/mappa-asset-generator.js";
import { isVeoHeroEnabled } from "../lib/video-ai/veo-hero-adapter.js";
import { getGeminiEngineCacheSize, getTrainedVoiceProfile } from "../lib/voice-ai/gemini-tts-engine.js";
import { getProductionVoiceStatus } from "../lib/voice-ai/production-voice-lock.js";
import { getTtsOrchestratorStats } from "../lib/voice-ai/tts-orchestrator.js";
import { getBuiltinGeminiCatalog } from "../lib/video-ai/gemini-models.js";
import {
  computeQuotaSnapshot,
  loadRemoteControlState,
  loadWorkerRegistry,
  parseKaggleCredentials
} from "../lib/video-ai/comfyui-lora-adapter.js";
import { getGeminiClientStats, PRIMARY_AI_PROVIDER } from "../lib/video-ai/gemini-client.js";
import { getTrainedScriptSummary } from "../lib/video-ai/script-trainer.js";

export async function GET() {
  try {
    const [workerState, remoteControl] = await Promise.all([
      loadWorkerRegistry(),
      loadRemoteControlState()
    ]);
    const kaggleCreds = parseKaggleCredentials();
    const lastHbMs = Date.parse(workerState.lastHeartbeatAt || "");
    const recentlyAlive = Boolean(
      workerState.tunnelUrl && Number.isFinite(lastHbMs) && Date.now() - lastHbMs < 150000
    );
    return Response.json({
      elevenlabsVoiceId: process.env.ELEVENLABS_VOICE_ID || CHARACTER_BIBLE.defaultVoiceId,
      defaultVoiceProvider: "gemini_free",
      defaultFreePreset: "maou_overlord",
      defaultExportStylePreset: "clean_cinematic",
      trainedVoiceProfile: getTrainedVoiceProfile(),
      productionVoiceStatus: getProductionVoiceStatus({
        hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
        memoryCacheCount: getTtsOrchestratorStats().cacheSize + getGeminiEngineCacheSize()
      }),
      geminiCatalog: getBuiltinGeminiCatalog(),
      primaryAiProvider: PRIMARY_AI_PROVIDER,
      geminiClientStats: getGeminiClientStats(),
      hasElevenlabsEnvKey: Boolean(process.env.ELEVENLABS_API_KEY),
      hasGeminiEnvKey: Boolean(process.env.GEMINI_API_KEY),
      hasKaggleEnvAuth: Boolean(kaggleCreds.ok),
      defaultKaggleUsername: kaggleCreds.username || "",
      defaultKaggleSlug: remoteControl.kaggleKernelId || kaggleCreds.kernelId || "",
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
  } catch (error) {
    console.error("Config endpoint error:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}
