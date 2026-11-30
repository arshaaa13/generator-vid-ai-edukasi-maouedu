import { verifyAccessPin } from "../../lib/supabase/server.js";
import {
  enqueueMissing3DAssetJob,
  fetchActive3DAssetCatalog,
  list3DAssetJobs,
  registerCatalog3DAsset
} from "../../lib/supabase/assets-3d.js";

export async function GET(request) {
  try {
    const url = new URL(request.url, "http://localhost");
    const category = url.searchParams.get("category") || "";
    const includeBuiltinSeed = url.searchParams.get("includeSeed") !== "0";
    const includeJobs = url.searchParams.get("includeJobs") === "1";
    const status = url.searchParams.get("status") || "";

    const catalog = await fetchActive3DAssetCatalog({ category, includeBuiltinSeed });
    const payload = { ...catalog };

    if (includeJobs) {
      const jobsRes = await list3DAssetJobs({ status });
      payload.jobs = jobsRes.jobs || [];
      payload.jobsSchemaReady = jobsRes.schemaReady;
    }

    return Response.json(payload);
  } catch (error) {
    console.error("Assets 3D GET error:", error);
    return Response.json(
      { ok: false, error: error.message || "Gagal mengambil katalog aset 3D." },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const auth = verifyAccessPin(request);
    if (!auth.ok) {
      return Response.json({ ok: false, error: auth.error }, { status: auth.status });
    }

    const body = await request.json().catch(() => ({}));
    const action = String(body?.action || "enqueue").trim().toLowerCase();

    if (action === "register") {
      const reg = await registerCatalog3DAsset({
        slug: body?.slug || "",
        name: body?.name || body?.objectName || "",
        category: body?.category || "",
        tags: Array.isArray(body?.tags) ? body.tags : [],
        glbUrl: body?.glbUrl || body?.glb_url || "",
        targetSize: body?.targetSize ?? body?.target_size ?? 1.6,
        defaultMotion: body?.defaultMotion || body?.default_motion || "idle_float",
        polyCount: body?.polyCount ?? body?.poly_count ?? null,
        sourceQuality: body?.sourceQuality || body?.source_quality || "studio_kaggle"
      });
      return Response.json(reg);
    }

    const queued = await enqueueMissing3DAssetJob({
      objectName: body?.objectName || body?.object_name || "",
      slug: body?.slug || "",
      visualPrompt: body?.visualPrompt || body?.visual_prompt || "",
      styleGuide: body?.styleGuide || body?.style_guide || "",
      category: body?.category || "",
      priority: body?.priority ?? 5,
      requestedFrom: body?.requestedFrom || body?.requested_from || "api_manual"
    });
    return Response.json(queued);
  } catch (error) {
    console.error("Assets 3D POST error:", error);
    return Response.json(
      { ok: false, error: error.message || "Gagal memproses antrean aset 3D." },
      { status: 500 }
    );
  }
}
