import { regenerateSingleSceneInScript } from "../lib/maou-engine.js";

export async function POST(request) {
  try {
    const body = await request.json();
    if (!body?.scriptObj || !Array.isArray(body.scriptObj.scenes)) {
      return Response.json({ ok: false, error: "scriptObj.scenes wajib dikirim." }, { status: 400 });
    }
    const result = await regenerateSingleSceneInScript({
      scriptObj: body.scriptObj,
      sceneIndex: Number(body.sceneIndex) || 0,
      defects: Array.isArray(body.defects) ? body.defects : [],
      reason: body.reason || "",
      renderMode: body.renderMode || "classic_3d",
      geminiApiKey: body.geminiApiKey || "",
      sumopodApiKey: body.sumopodApiKey || ""
    });
    return Response.json(result);
  } catch (error) {
    console.error("Regenerate single scene error:", error);
    return Response.json({ ok: false, error: error.message || "Gagal meregenerasi scene." }, { status: 500 });
  }
}
