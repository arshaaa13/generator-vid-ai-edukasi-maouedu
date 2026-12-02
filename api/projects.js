// MaouEdu Sprint 4 — Vercel Serverless API Route for Video Projects Persistence (`/api/projects`)
// Protected by `verifyAccessPin()` across GET, POST, PATCH & DELETE. Never exposes service_role key!

import { verifyAccessPin } from "../lib/supabase/server.js";
import {
  createVideoProject,
  deleteVideoProject,
  getVideoProject,
  listVideoProjects,
  renameVideoProject,
  saveVideoProject
} from "../lib/supabase/projects.js";

function jsonResp(payload, status = 200) {
  return Response.json(payload, { status: payload?.status || status });
}

export async function GET(request) {
  try {
    const auth = verifyAccessPin(request);
    if (!auth.ok) {
      return Response.json({ ok: false, error: auth.error }, { status: auth.status });
    }

    const url = new URL(request.url, "http://localhost");
    const id = url.searchParams.get("id") || url.searchParams.get("clientProjectId") || "";
    if (id) {
      const res = await getVideoProject(id);
      return jsonResp(res, res.status || 200);
    }

    const includeArchived = url.searchParams.get("includeArchived") === "1";
    const limit = Number(url.searchParams.get("limit") || 50);
    const search = url.searchParams.get("q") || url.searchParams.get("search") || "";
    const res = await listVideoProjects({ includeArchived, limit, search });
    return jsonResp(res, res.status || 200);
  } catch (error) {
    console.error("Projects GET error:", error);
    return Response.json({ ok: false, error: "Gagal mengambil data proyek." }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const auth = verifyAccessPin(request);
    if (!auth.ok) {
      return Response.json({ ok: false, error: auth.error }, { status: auth.status });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json({ ok: false, error: "Payload JSON tidak valid." }, { status: 400 });
    }

    const action = String(body?.action || "create").trim().toLowerCase();
    if (action === "rename") {
      const res = await renameVideoProject(body?.id || body?.clientProjectId, body?.title);
      return jsonResp(res, res.status || 200);
    }
    if (action === "delete") {
      const res = await deleteVideoProject(body?.id || body?.clientProjectId, { confirmed: Boolean(body?.confirmed) });
      return jsonResp(res, res.status || 200);
    }
    if (action === "save" || action === "sync") {
      const res = await saveVideoProject(body?.id || body?.clientProjectId, body);
      return jsonResp(res, res.status || 200);
    }

    const res = await createVideoProject(body);
    return jsonResp(res, res.status || 201);
  } catch (error) {
    console.error("Projects POST error:", error);
    return Response.json({ ok: false, error: "Gagal memproses penyimpanan proyek." }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const auth = verifyAccessPin(request);
    if (!auth.ok) {
      return Response.json({ ok: false, error: auth.error }, { status: auth.status });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json({ ok: false, error: "Payload JSON tidak valid." }, { status: 400 });
    }

    const action = String(body?.action || "save").trim().toLowerCase();
    if (action === "rename") {
      const res = await renameVideoProject(body?.id || body?.clientProjectId, body?.title);
      return jsonResp(res, res.status || 200);
    }
    const res = await saveVideoProject(body?.id || body?.clientProjectId, body);
    return jsonResp(res, res.status || 200);
  } catch (error) {
    console.error("Projects PATCH error:", error);
    return Response.json({ ok: false, error: "Gagal memperbarui proyek." }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const auth = verifyAccessPin(request);
    if (!auth.ok) {
      return Response.json({ ok: false, error: auth.error }, { status: auth.status });
    }

    const url = new URL(request.url, "http://localhost");
    let body = {};
    try {
      const txt = await request.text();
      if (txt) body = JSON.parse(txt);
    } catch {}

    const id = url.searchParams.get("id") || url.searchParams.get("clientProjectId") || body?.id || body?.clientProjectId || "";
    const confirmed = url.searchParams.get("confirm") === "1" || url.searchParams.get("confirmed") === "true" || Boolean(body?.confirmed);
    const res = await deleteVideoProject(id, { confirmed });
    return jsonResp(res, res.status || 200);
  } catch (error) {
    console.error("Projects DELETE error:", error);
    return Response.json({ ok: false, error: "Gagal menghapus proyek." }, { status: 500 });
  }
}
