import { synthesizeSpeechStateless } from "../lib/maou-engine.js";
import { sanitizeTtsLogText, generateTtsRequestId } from "../lib/voice-ai/tts-diagnostics.js";

export async function POST(request) {
  let body = {};
  const fallbackRequestId = generateTtsRequestId();
  try {
    try {
      body = await request.json();
    } catch {
      return Response.json(
        {
          ok: false,
          requestId: fallbackRequestId,
          error: "Payload JSON request TTS tidak valid.",
          shortSummary: "Payload JSON tidak valid"
        },
        { status: 400 }
      );
    }

    const text = (body?.text || "").trim();
    if (!text) {
      return Response.json(
        {
          ok: false,
          requestId: body?.requestId || fallbackRequestId,
          error: "Text voiceover tidak boleh kosong.",
          shortSummary: "Text voiceover kosong"
        },
        { status: 400 }
      );
    }

    const result = await synthesizeSpeechStateless({
      text,
      voiceId: body?.voiceId,
      elevenlabsApiKey: "",
      voiceProvider: "gemini_free",
      voicePreset: "maou_overlord",
      phase: body?.phase || "JADI",
      geminiApiKey: body?.geminiApiKey || "",
      geminiTtsModel: body?.geminiTtsModel || "",
      customVoiceProfile: null,
      preferClientNeuralBackup: false,
      forceGttsFallback: false,
      allowGttsFallback: false,
      fallbackStage: "",
      clientAttempts: Array.isArray(body?.clientAttempts) ? body.clientAttempts : [],
      requestId: body?.requestId || fallbackRequestId,
      lockedProvider: "gemini_free",
      disableModelRotation: true,
      allowAutoProviderFallback: false,
      strictProductionVoiceLock: true,
      bypassCache: Boolean(body?.bypassCache)
    });

    return Response.json(result);
  } catch (error) {
    const safeMsg = sanitizeTtsLogText(error?.message || "Gagal membuat audio.", [
      body?.geminiApiKey,
      body?.elevenlabsApiKey
    ]);
    console.error("TTS endpoint error:", safeMsg);
    return Response.json(
      {
        ok: false,
        requestId: body?.requestId || fallbackRequestId,
        error: safeMsg,
        elevenlabsError: safeMsg,
        shortSummary: "Endpoint TTS error — klik Detail Error"
      },
      { status: 500 }
    );
  }
}
