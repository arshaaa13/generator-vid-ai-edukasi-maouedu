import { synthesizeSpeechStateless } from "../lib/maou-engine.js";

export async function POST(request) {
  try {
    const body = await request.json();
    const text = (body?.text || "").trim();
    if (!text) {
      return Response.json({ error: "Text voiceover tidak boleh kosong." }, { status: 400 });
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
      lockedProvider: body?.lockedProvider || "",
      disableModelRotation: body?.disableModelRotation !== false
    });

    return Response.json(result);
  } catch (error) {
    console.error("TTS endpoint error:", error);
    return Response.json({ error: error.message || "Gagal membuat audio." }, { status: 500 });
  }
}
