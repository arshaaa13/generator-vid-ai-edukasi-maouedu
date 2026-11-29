import { fetchLiveGeminiModels } from "../lib/video-ai/gemini-models.js";
import { fetchSumopodModels } from "../lib/video-ai/sumopod-client.js";

export async function GET() {
  try {
    const [geminiRes, sumopodRes] = await Promise.all([
      fetchLiveGeminiModels(""),
      fetchSumopodModels("")
    ]);
    return Response.json({ ...geminiRes, sumopod: sumopodRes });
  } catch (error) {
    console.error("Models GET endpoint error:", error);
    return Response.json({ ok: false, error: error.message || "Gagal memuat daftar model." }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const [geminiRes, sumopodRes] = await Promise.all([
      fetchLiveGeminiModels(body?.geminiApiKey || ""),
      fetchSumopodModels(body?.sumopodApiKey || "", { forceRefresh: true })
    ]);
    return Response.json({ ...geminiRes, sumopod: sumopodRes });
  } catch (error) {
    console.error("Models POST endpoint error:", error);
    return Response.json({ ok: false, error: error.message || "Gagal memuat daftar model." }, { status: 500 });
  }
}
