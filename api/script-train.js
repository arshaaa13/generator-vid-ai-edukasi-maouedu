import {
  getTrainedScriptSummary,
  trainFreeScriptAiFromSumopod
} from "../lib/video-ai/script-trainer.js";

export async function GET() {
  try {
    return Response.json({
      ok: true,
      summary: getTrainedScriptSummary()
    });
  } catch (error) {
    console.error("Script trainer GET error:", error);
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const result = await trainFreeScriptAiFromSumopod({
      sumopodApiKey: body?.sumopodApiKey || "",
      sumopodModel: body?.sumopodModel || "",
      geminiApiKey: body?.geminiApiKey || "",
      extraFocus: body?.extraFocus || ""
    });
    return Response.json(result);
  } catch (error) {
    console.error("Script trainer POST error:", error);
    return Response.json(
      { ok: false, error: error.message || "Gagal melatih AI naskah gratis dari Sumopod." },
      { status: 500 }
    );
  }
}
