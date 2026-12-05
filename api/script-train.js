import {
  getTrainedScriptSummary,
  refineGeminiPlaybook
} from "../lib/video-ai/script-trainer.js";

export async function GET() {
  try {
    return Response.json({
      ok: true,
      provider: "gemini",
      summary: getTrainedScriptSummary()
    });
  } catch (error) {
    console.error("Script playbook GET error:", error);
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const result = await refineGeminiPlaybook({
      geminiApiKey: body?.geminiApiKey || "",
      geminiModel: body?.geminiModel || "",
      extraFocus: body?.extraFocus || ""
    });
    return Response.json(result);
  } catch (error) {
    console.error("Script playbook POST error:", error);
    return Response.json(
      { ok: false, error: error.message || "Gagal menyempurnakan Playbook MaouEdu pada Google Gemini." },
      { status: 500 }
    );
  }
}
