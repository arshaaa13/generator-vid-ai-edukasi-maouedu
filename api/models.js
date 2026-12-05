import { fetchLiveGeminiModels } from "../lib/video-ai/gemini-models.js";

export async function GET() {
  try {
    const geminiRes = await fetchLiveGeminiModels("");
    return Response.json({ ...geminiRes, primaryAiProvider: "gemini" });
  } catch (error) {
    console.error("Models GET endpoint error:", error);
    return Response.json({ ok: false, error: error.message || "Gagal memuat daftar model Gemini." }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const geminiRes = await fetchLiveGeminiModels(body?.geminiApiKey || "");
    return Response.json({ ...geminiRes, primaryAiProvider: "gemini" });
  } catch (error) {
    console.error("Models POST endpoint error:", error);
    return Response.json({ ok: false, error: error.message || "Gagal memuat daftar model Gemini." }, { status: 500 });
  }
}
