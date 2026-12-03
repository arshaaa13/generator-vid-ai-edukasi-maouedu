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
      elevenlabsApiKey: body?.elevenlabsApiKey || "",
      voiceProvider: body?.voiceProvider || "gemini_free",
      voicePreset: body?.voicePreset || "maou_overlord",
      phase: body?.phase || "JADI",
      geminiApiKey: body?.geminiApiKey || "",
      geminiTtsModel: body?.geminiTtsModel || "",
      customVoiceProfile: body?.customVoiceProfile || null,
      preferClientNeuralBackup: Boolean(body?.preferClientNeuralBackup),
      forceGttsFallback: Boolean(body?.forceGttsFallback),
      allowGttsFallback: Boolean(body?.allowGttsFallback),
      fallbackStage: body?.fallbackStage || "",
      clientAttempts: Array.isArray(body?.clientAttempts) ? body.clientAttempts : [],
      requestId: body?.requestId || fallbackRequestId,
      lockedProvider: body?.lockedProvider || "",
      disableModelRotation: body?.disableModelRotation !== false,
      allowAutoProviderFallback: body?.allowAutoProviderFallback !== false,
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
