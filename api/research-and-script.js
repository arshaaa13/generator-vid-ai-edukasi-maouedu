import { generateScriptFromPrompt } from "../lib/maou-engine.js";

export async function POST(request) {
  try {
    const body = await request.json();
    const prompt = (body?.prompt || body?.topic || "").trim();
    if (!prompt) {
      return Response.json({ error: "Masukkan prompt topik terlebih dahulu." }, { status: 400 });
    }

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

    return Response.json(result);
  } catch (error) {
    console.error("research-and-script error:", error);
    return Response.json({ error: error.message || "Gagal meriset dan membuat skrip." }, { status: 500 });
  }
}
