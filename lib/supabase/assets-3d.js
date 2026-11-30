// MaouEdu AI Studio — Phase 2A 3D Asset Catalog (.glb) & Kaggle Auto-Queue Service
// Pure Node.js ESM (zero extra dependencies) backed by Supabase REST API with safe local/CC0 fallbacks.

import {
  isSupabaseConfigured,
  supabaseInsert,
  supabaseSelect,
  supabaseUpdate,
  supabaseUpsert
} from "./server.js";

export const STANDARD_3D_STYLE_GUIDE =
  "stylized 3D diorama asset, clean studio PBR material, grounded base, isolated single object";

// Optional built-in verified CC0 / Khronos glTF 2.0 sample .glb seed models
// (Gracefully falls back to procedural 3D meshes in scene3d.js if offline or CDN times out)
export const BUILTIN_CC0_GLB_CATALOG = Object.freeze([
  {
    id: "seed-barramundi-fish",
    slug: "barramundi_fish",
    name: "Ikan Barramundi 3D (CC0)",
    category: "animal",
    tags: ["ikan", "fish", "arwana", "kakap", "kolam", "aquarium", "akuarium", "air", "laut"],
    glb_url:
      "https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/BarramundiFish/glTF-Binary/BarramundiFish.glb",
    target_size: 1.45,
    default_motion: "idle_float",
    poly_count: 4200,
    source_quality: "cc0_seed",
    is_active: true
  },
  {
    id: "seed-water-bottle",
    slug: "water_bottle",
    name: "Botol Air Lab / Minuman 3D (CC0)",
    category: "container",
    tags: ["botol", "air", "minuman", "bottle", "water", "wadah", "cairan", "filter", "lab"],
    glb_url:
      "https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/WaterBottle/glTF-Binary/WaterBottle.glb",
    target_size: 1.35,
    default_motion: "idle_float",
    poly_count: 5800,
    source_quality: "cc0_seed",
    is_active: true
  },
  {
    id: "seed-lantern",
    slug: "studio_lantern",
    name: "Lentera Cahaya 3D (CC0)",
    category: "prop",
    tags: ["lampu", "lentera", "lantern", "cahaya", "listrik", "malam", "energi", "penerangan"],
    glb_url:
      "https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/Lantern/glTF-Binary/Lantern.glb",
    target_size: 1.5,
    default_motion: "idle_float",
    poly_count: 5400,
    source_quality: "cc0_seed",
    is_active: true
  },
  {
    id: "seed-boombox",
    slug: "retro_speaker_boombox",
    name: "Speaker Audio / Gelombang Suara 3D (CC0)",
    category: "electronics",
    tags: ["speaker", "suara", "audio", "musik", "desibel", "bising", "boombox", "elektronik", "gelombang"],
    glb_url:
      "https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/BoomBox/glTF-Binary/BoomBox.glb",
    target_size: 1.55,
    default_motion: "pulse",
    poly_count: 6400,
    source_quality: "cc0_seed",
    is_active: true
  },
  {
    id: "seed-toy-car",
    slug: "mini_vehicle_car",
    name: "Mobil Miniatur / Kendaraan 3D (CC0)",
    category: "vehicle",
    tags: ["mobil", "kendaraan", "car", "roda", "mesin", "otomotif", "transportasi", "rem"],
    glb_url:
      "https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/ToyCar/glTF-Binary/ToyCar.glb",
    target_size: 1.6,
    default_motion: "idle_float",
    poly_count: 14500,
    source_quality: "cc0_seed",
    is_active: true
  },
  {
    id: "seed-avocado",
    slug: "organic_avocado",
    name: "Buah Alpukat Organik 3D (CC0)",
    category: "food",
    tags: ["buah", "alpukat", "avocado", "makanan", "nutrisi", "organik", "lemak", "tanaman"],
    glb_url:
      "https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/Avocado/glTF-Binary/Avocado.glb",
    target_size: 1.25,
    default_motion: "idle_float",
    poly_count: 3200,
    source_quality: "cc0_seed",
    is_active: true
  },
  {
    id: "seed-antique-camera",
    slug: "optical_camera",
    name: "Kamera Optik & Lensa 3D (CC0)",
    category: "electronics",
    tags: ["kamera", "lensa", "optik", "foto", "camera", "sensor", "cahaya"],
    glb_url:
      "https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/AntiqueCamera/glTF-Binary/AntiqueCamera.glb",
    target_size: 1.55,
    default_motion: "idle_float",
    poly_count: 12000,
    source_quality: "cc0_seed",
    is_active: true
  },
  {
    id: "seed-rubber-duck",
    slug: "buoyancy_duck",
    name: "Bebek Uji Apung 3D (CC0)",
    category: "prop",
    tags: ["bebek", "duck", "mengapung", "archimedes", "air", "buoyancy", "mainan"],
    glb_url:
      "https://cdn.jsdelivr.net/gh/KhronosGroup/glTF-Sample-Assets@main/Models/Duck/glTF-Binary/Duck.glb",
    target_size: 1.2,
    default_motion: "bob",
    poly_count: 2400,
    source_quality: "cc0_seed",
    is_active: true
  }
]);

const GENERIC_SKIP_SLUGS = new Set([
  "",
  "none",
  "null",
  "box",
  "cube",
  "sphere",
  "cylinder",
  "cone",
  "custom_stage",
  "diorama",
  "objek",
  "object",
  "asset",
  "model",
  "scene",
  "video"
]);

const ALLOWED_CATEGORIES = new Set([
  "prop",
  "machine",
  "electronics",
  "food",
  "animal",
  "vehicle",
  "container",
  "architecture",
  "nature",
  "character"
]);

const localJobStore = new Map();

function cleanShort(str, maxLen = 200) {
  return String(str || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function clampInt(val, min, max, fallback) {
  const n = Math.round(Number(val));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

function clampFloat(val, min, max, fallback) {
  const n = Number(val);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

function isMissingSchemaError(errMsg) {
  const s = String(errMsg || "").toLowerCase();
  return (
    s.includes("does not exist") ||
    s.includes("could not find the table") ||
    s.includes("pgrst205") ||
    s.includes("42p01")
  );
}

export function slugifyAssetName(raw = "") {
  return String(raw || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
}

export function inferAssetCategory(text = "") {
  const s = String(text || "").toLowerCase();
  if (/(ikan|arwana|cupang|pari|kucing|hewan|burung|fish|animal|bebek)/i.test(s)) return "animal";
  if (/(mobil|pesawat|jet|roket|kapal|kereta|motor|sepeda|vehicle|car|plane)/i.test(s)) return "vehicle";
  if (/(es krim|kopi|teh|kue|roti|buah|makanan|minuman|masak|alpukat|panci|gelas|food)/i.test(s)) return "food";
  if (/(gpu|cpu|chip|kamera|speaker|baterai|sensor|hp|laptop|mikroskop|electronics|komputer)/i.test(s)) return "electronics";
  if (/(mesin|turbin|dinamo|kipas|pompa|kompresor|generator|reaktor|piston|gear|machine)/i.test(s)) return "machine";
  if (/(botol|tangki|akuarium|aquarium|beaker|wadah|ember|gelas|container)/i.test(s)) return "container";
  if (/(rumah|bunker|gedung|jembatan|bendungan|menara|kolam|architecture)/i.test(s)) return "architecture";
  if (/(gunung|pohon|sawah|tanaman|batu|kristal|air|lava|nature)/i.test(s)) return "nature";
  return "prop";
}

function normalizeCatalogRow(row = {}) {
  const slug = slugifyAssetName(row.slug || row.name);
  const glbUrl = String(row.glb_url || row.glbUrl || "").trim();
  if (!slug || !glbUrl) return null;
  const rawTags = Array.isArray(row.tags)
    ? row.tags
    : typeof row.tags === "string"
      ? row.tags.split(",").map((x) => x.trim())
      : [];
  return {
    id: row.id || `asset-${slug}`,
    slug,
    name: cleanShort(row.name || slug.replace(/_/g, " "), 120),
    category: ALLOWED_CATEGORIES.has(String(row.category || "").toLowerCase())
      ? String(row.category).toLowerCase()
      : inferAssetCategory(`${row.name || ""} ${slug}`),
    tags: Array.from(new Set(rawTags.map((t) => cleanShort(t, 40).toLowerCase()).filter(Boolean))).slice(0, 16),
    glb_url: glbUrl,
    target_size: Number(clampFloat(row.target_size ?? row.targetSize, 0.3, 4.0, 1.6).toFixed(2)),
    default_motion: cleanShort(row.default_motion || row.defaultMotion || "idle_float", 32) || "idle_float",
    poly_count: Number.isFinite(Number(row.poly_count)) ? Math.max(0, Math.round(Number(row.poly_count))) : null,
    source_quality: cleanShort(row.source_quality || row.sourceQuality || "studio_kaggle", 40) || "studio_kaggle",
    is_active: row.is_active !== false,
    created_at: row.created_at || null
  };
}

export function resetLocal3DAssetQueuesForTest() {
  localJobStore.clear();
}

export function getLocal3DAssetJobsSnapshot() {
  return Array.from(localJobStore.values()).sort((a, b) => (b.priority || 5) - (a.priority || 5));
}

// ============================================================================
// 1. FETCH ACTIVE 3D ASSET CATALOG (Supabase DB + Safe Built-In CC0 Seed Fallback)
// ============================================================================
export async function fetchActive3DAssetCatalog({
  category = "",
  includeBuiltinSeed = true,
  limit = 100
} = {}) {
  const configured = isSupabaseConfigured();
  const safeLimit = clampInt(limit, 1, 200, 100);
  const cleanCat = String(category || "").trim().toLowerCase();

  let dbRows = [];
  let schemaReady = false;
  let statusMessage = "";

  if (!configured) {
    statusMessage = "Supabase belum dikonfigurasi — memakai built-in CC0 .glb seed lokal.";
  } else {
    const filterCat = cleanCat ? `&category=eq.${encodeURIComponent(cleanCat)}` : "";
    const res = await supabaseSelect(
      "asset_3d_catalog",
      `select=*&is_active=eq.true${filterCat}&order=created_at.desc&limit=${safeLimit}`
    );
    if (res.ok && Array.isArray(res.data)) {
      schemaReady = true;
      dbRows = res.data.map(normalizeCatalogRow).filter(Boolean);
      statusMessage = `Katalog 3D Supabase aktif (${dbRows.length} aset studio).`;
    } else if (isMissingSchemaError(res.error)) {
      schemaReady = false;
      statusMessage =
        "Tabel asset_3d_catalog belum dimigrasi — fallback aman ke built-in CC0 seed & mesin prosedural 3D.";
    } else {
      schemaReady = false;
      statusMessage = `Fallback aman katalog 3D (${res.error || "koneksi tidak tersedia"}).`;
    }
  }

  const bySlug = new Map();
  for (const item of dbRows) {
    bySlug.set(item.slug, item);
  }

  let seedCount = 0;
  if (includeBuiltinSeed) {
    for (const seed of BUILTIN_CC0_GLB_CATALOG) {
      if (cleanCat && seed.category !== cleanCat) continue;
      if (!bySlug.has(seed.slug)) {
        const normalized = normalizeCatalogRow(seed);
        if (normalized) {
          bySlug.set(normalized.slug, normalized);
          seedCount++;
        }
      }
    }
  }

  const assets = Array.from(bySlug.values()).slice(0, safeLimit);
  return {
    ok: true,
    configured,
    schemaReady,
    source: dbRows.length > 0 ? (seedCount > 0 ? "supabase+cc0_seed" : "supabase") : "cc0_seed_fallback",
    dbCount: dbRows.length,
    seedCount,
    assets,
    statusMessage
  };
}

// ============================================================================
// 2. CATALOG MATCHING & PROMPT INJECTION FOR MAOU-ENGINE
// ============================================================================
function tokenizeQuery(text = "") {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]+/g, " ")
    .split(/[\s_-]+/)
    .filter((w) => w.length >= 3);
}

export function findMatchingCatalogAssets(topicOrQuery = "", catalogAssets = [], limit = 6) {
  const list = Array.isArray(catalogAssets) ? catalogAssets : [];
  if (!list.length) return [];
  const lowerQuery = String(topicOrQuery || "").toLowerCase();
  const tokens = tokenizeQuery(topicOrQuery);
  if (!tokens.length && !lowerQuery.trim()) return list.slice(0, limit);

  const scored = [];
  for (const rawAsset of list) {
    const asset = normalizeCatalogRow(rawAsset);
    if (!asset || !asset.is_active) continue;
    let score = 0;
    const slugSpaced = asset.slug.replace(/_/g, " ");
    const nameLower = asset.name.toLowerCase();

    if (lowerQuery.includes(slugSpaced) || lowerQuery.includes(asset.slug)) score += 12;
    if (lowerQuery.includes(nameLower)) score += 10;

    for (const tok of tokens) {
      if (asset.slug.includes(tok)) score += 5;
      if (nameLower.includes(tok)) score += 4;
      if (asset.tags.some((tg) => tg === tok)) score += 6;
      else if (asset.tags.some((tg) => tg.includes(tok) || tok.includes(tg))) score += 3;
      if (asset.category === tok) score += 2;
    }

    // Prefer studio_kaggle assets over cc0_seed on equal relevance
    if (score > 0 && asset.source_quality !== "cc0_seed") {
      score += 3;
    }
    if (score > 0) {
      scored.push({ asset, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.asset);
}

export function format3DCatalogPromptSection(catalogAssets = [], topic = "") {
  const normalized = (Array.isArray(catalogAssets) ? catalogAssets : [])
    .map(normalizeCatalogRow)
    .filter((a) => a && a.is_active);
  if (!normalized.length) return "";

  const matched = findMatchingCatalogAssets(topic, normalized, 5);
  const matchedSlugs = new Set(matched.map((a) => a.slug));
  const others = normalized.filter((a) => !matchedSlugs.has(a.slug)).slice(0, 6);
  const combined = [...matched, ...others];

  const lines = combined.map((a, idx) => {
    const tagStr = a.tags.slice(0, 6).join(", ");
    const badge = matchedSlugs.has(a.slug) ? "REKOMENDASI COCOK" : a.source_quality === "cc0_seed" ? "CC0 Seed" : "Studio GLB";
    return `${idx + 1}. [${badge}] slug="${a.slug}" | nama="${a.name}" | kategori="${a.category}" | target_size=${a.target_size} | default_motion="${a.default_motion}" | tags=[${tagStr}] | modelUrl="${a.glb_url}"`;
  });

  return `KATALOG ASET 3D .GLB TERVERIFIKASI (PRIORITASKAN kind:"glb_model" BILA COCOK DENGAN TOPIK "${cleanShort(topic, 80)}"):
- JIKA objek hero atau properti utama pada scene tersedia di daftar katalog di bawah, WAJIB gunakan objek \`kind: "glb_model"\` dengan \`modelUrl\` PERSIS dari katalog (JANGAN mengarang URL .glb palsu!):
  Contoh format objek di \`stage3d.objects\`:
  { "kind": "glb_model", "assetSlug": "<slug>", "modelUrl": "<modelUrl PERSIS>", "x": 0, "y": 0.0, "z": 0, "scale": 1.6, "motion": "idle_float", "enter": "pop" }
- Kamu tetap boleh menggabungkan \`glb_model\` dengan efek 3D pendukung (\`vector_arrows\`, \`callout_pin\`, \`spotlight_cone\`, \`particles\`, \`pipe\`, \`wire_cable\`).
- Jika objek hero spesifik untuk topik ini BELUM ada di katalog di bawah, rancang dengan prefab prosedural terbaik (\`explode_stack\`, \`lathe\`, \`extrude_poly\`, \`turbine_gen\`, \`cup_mug\`, dll.) — sistem otomatis akan mendaftarkan objek hero yang belum ada ke antrean \`asset_3d_jobs\` untuk di-generate GPU Kaggle.
DAFTAR ASET .GLB AKTIF:
${lines.join("\n")}`;
}

// ============================================================================
// 3. ANTI-DUPLICATE AUTO-QUEUE FOR MISSING 3D ASSETS (asset_3d_jobs)
// ============================================================================
export async function enqueueMissing3DAssetJob({
  objectName = "",
  slug = "",
  visualPrompt = "",
  styleGuide = STANDARD_3D_STYLE_GUIDE,
  category = "",
  priority = 5,
  requestedFrom = "script_generator"
} = {}) {
  const cleanName = cleanShort(objectName || slug.replace(/_/g, " "), 120);
  const resolvedSlug = slugifyAssetName(slug || cleanName);

  if (!resolvedSlug || resolvedSlug.length < 2 || GENERIC_SKIP_SLUGS.has(resolvedSlug)) {
    return {
      ok: false,
      skipped: true,
      reason: "Nama/slug objek 3D terlalu generik atau kosong."
    };
  }

  const safePriority = clampInt(priority, 1, 10, 5);
  const safeCategory = ALLOWED_CATEGORIES.has(String(category || "").toLowerCase())
    ? String(category).toLowerCase()
    : inferAssetCategory(`${cleanName} ${visualPrompt}`);
  const safeStyleGuide = cleanShort(styleGuide || STANDARD_3D_STYLE_GUIDE, 320) || STANDARD_3D_STYLE_GUIDE;
  const safePrompt = cleanShort(
    visualPrompt ||
      `${cleanName}, ${safeStyleGuide}, accurate educational silhouette, centered front-facing 3/4 friendly proportions`,
    480
  );
  const safeOrigin = cleanShort(requestedFrom || "script_generator", 60) || "script_generator";
  const nowIso = new Date().toISOString();

  // 1. In-memory anti-duplicate guard (handles rapid concurrent calls & offline mode cleanly)
  const localHit = localJobStore.get(resolvedSlug);
  if (localHit) {
    let upgradedPriority = false;
    if (safePriority > (localHit.priority || 5)) {
      localHit.priority = safePriority;
      localHit.visual_prompt = safePrompt;
      localHit.requested_from = safeOrigin;
      localHit.updated_at = nowIso;
      upgradedPriority = true;
    }

    // If Supabase is active and priority increased, sync upgrade cleanly without creating duplicates
    if (upgradedPriority && isSupabaseConfigured()) {
      await supabaseUpdate(
        "asset_3d_jobs",
        `slug=eq.${encodeURIComponent(resolvedSlug)}&status=eq.pending`,
        {
          priority: safePriority,
          visual_prompt: safePrompt,
          requested_from: safeOrigin,
          updated_at: nowIso
        },
        { returning: false }
      ).catch(() => {});
    }

    return {
      ok: true,
      deduplicated: true,
      upgradedPriority,
      localOnly: !isSupabaseConfigured(),
      job: { ...localHit }
    };
  }

  const jobPayload = {
    slug: resolvedSlug,
    object_name: cleanName || resolvedSlug.replace(/_/g, " "),
    visual_prompt: safePrompt,
    style_guide: safeStyleGuide,
    category: safeCategory,
    status: "pending",
    priority: safePriority,
    requested_from: safeOrigin,
    glb_url: null,
    error_log: null,
    created_at: nowIso,
    updated_at: nowIso
  };

  if (!isSupabaseConfigured()) {
    localJobStore.set(resolvedSlug, jobPayload);
    return {
      ok: true,
      deduplicated: false,
      localOnly: true,
      job: { ...jobPayload }
    };
  }

  // 2. Skip queueing if verified studio asset already exists in asset_3d_catalog (unless high-priority P10 remake request)
  const catCheck = await supabaseSelect(
    "asset_3d_catalog",
    `select=id,slug,glb_url,source_quality&slug=eq.${encodeURIComponent(resolvedSlug)}&is_active=eq.true&limit=1`
  );
  if (catCheck.ok && catCheck.data?.[0]) {
    const existingAsset = catCheck.data[0];
    if (safePriority < 10 || existingAsset.source_quality === "studio_kaggle") {
      return {
        ok: true,
        skipped: true,
        reason: "already_in_catalog",
        asset: existingAsset
      };
    }
  }

  // 3. Check Supabase asset_3d_jobs for existing slug (anti-duplicate!)
  const jobCheck = await supabaseSelect(
    "asset_3d_jobs",
    `select=*&slug=eq.${encodeURIComponent(resolvedSlug)}&limit=1`
  );
  if (!jobCheck.ok && isMissingSchemaError(jobCheck.error)) {
    localJobStore.set(resolvedSlug, jobPayload);
    return {
      ok: true,
      deduplicated: false,
      localOnly: true,
      schemaMissing: true,
      job: { ...jobPayload }
    };
  }

  if (jobCheck.ok && jobCheck.data?.[0]) {
    const existing = jobCheck.data[0];
    let upgradedPriority = false;
    let finalRow = existing;
    if (existing.status === "pending" && safePriority > (Number(existing.priority) || 5)) {
      const upd = await supabaseUpdate("asset_3d_jobs", `id=eq.${existing.id}`, {
        priority: safePriority,
        visual_prompt: safePrompt,
        requested_from: safeOrigin,
        updated_at: nowIso
      });
      if (upd.ok && upd.data?.[0]) {
        finalRow = upd.data[0];
      } else {
        finalRow = { ...existing, priority: safePriority, updated_at: nowIso };
      }
      upgradedPriority = true;
    }
    localJobStore.set(resolvedSlug, finalRow);
    return {
      ok: true,
      deduplicated: true,
      upgradedPriority,
      job: finalRow
    };
  }

  // 4. Insert new pending job with standardized Maou3DStage style guide
  const ins = await supabaseInsert("asset_3d_jobs", {
    slug: jobPayload.slug,
    object_name: jobPayload.object_name,
    visual_prompt: jobPayload.visual_prompt,
    style_guide: jobPayload.style_guide,
    category: jobPayload.category,
    status: "pending",
    priority: jobPayload.priority,
    requested_from: jobPayload.requested_from,
    updated_at: nowIso
  });

  if (ins.ok && ins.data?.[0]) {
    const saved = ins.data[0];
    localJobStore.set(resolvedSlug, saved);
    return {
      ok: true,
      deduplicated: false,
      job: saved
    };
  }

  // Handle race-condition duplicate unique violation cleanly
  if (String(ins.error || "").toLowerCase().includes("duplicate") || ins.status === 409) {
    localJobStore.set(resolvedSlug, jobPayload);
    return {
      ok: true,
      deduplicated: true,
      job: jobPayload
    };
  }

  // Non-fatal local fallback so script generation / feedback NEVER crashes
  localJobStore.set(resolvedSlug, jobPayload);
  return {
    ok: true,
    deduplicated: false,
    localOnly: true,
    warning: ins.error || "Gagal menyimpan ke asset_3d_jobs; disimpan di memori lokal.",
    job: jobPayload
  };
}

// ============================================================================
// 4. LIST JOBS & REGISTER COMPLETED KAGGLE GLB INTO CATALOG
// ============================================================================
export async function list3DAssetJobs({ status = "", limit = 50 } = {}) {
  const safeLimit = clampInt(limit, 1, 200, 50);
  const cleanStatus = String(status || "").trim().toLowerCase();

  if (!isSupabaseConfigured()) {
    const local = getLocal3DAssetJobsSnapshot()
      .filter((j) => !cleanStatus || j.status === cleanStatus)
      .slice(0, safeLimit);
    return { ok: true, configured: false, schemaReady: false, jobs: local };
  }

  const filterStatus = cleanStatus ? `&status=eq.${encodeURIComponent(cleanStatus)}` : "";
  const res = await supabaseSelect(
    "asset_3d_jobs",
    `select=*${filterStatus}&order=priority.desc,created_at.asc&limit=${safeLimit}`
  );
  if (!res.ok) {
    const local = getLocal3DAssetJobsSnapshot()
      .filter((j) => !cleanStatus || j.status === cleanStatus)
      .slice(0, safeLimit);
    return {
      ok: true,
      configured: true,
      schemaReady: !isMissingSchemaError(res.error),
      jobs: local,
      warning: res.error
    };
  }

  return {
    ok: true,
    configured: true,
    schemaReady: true,
    jobs: Array.isArray(res.data) ? res.data : []
  };
}

export async function registerCatalog3DAsset({
  slug = "",
  name = "",
  category = "",
  tags = [],
  glbUrl = "",
  targetSize = 1.6,
  defaultMotion = "idle_float",
  polyCount = null,
  sourceQuality = "studio_kaggle"
} = {}) {
  const resolvedSlug = slugifyAssetName(slug || name);
  const cleanUrl = String(glbUrl || "").trim();
  if (!resolvedSlug || !/^https?:\/\//i.test(cleanUrl)) {
    throw new Error("slug dan glbUrl (https://...) wajib diisi untuk mendaftarkan aset 3D.");
  }
  const cleanName = cleanShort(name || resolvedSlug.replace(/_/g, " "), 120);
  const cleanCat = ALLOWED_CATEGORIES.has(String(category || "").toLowerCase())
    ? String(category).toLowerCase()
    : inferAssetCategory(`${cleanName} ${resolvedSlug}`);
  const cleanTags = Array.from(
    new Set([
      ...(Array.isArray(tags) ? tags : []),
      ...tokenizeQuery(`${cleanName} ${resolvedSlug}`)
    ])
  )
    .map((t) => cleanShort(t, 40).toLowerCase())
    .filter(Boolean)
    .slice(0, 16);

  const row = {
    slug: resolvedSlug,
    name: cleanName,
    category: cleanCat,
    tags: cleanTags,
    glb_url: cleanUrl,
    target_size: Number(clampFloat(targetSize, 0.3, 4.0, 1.6).toFixed(2)),
    default_motion: cleanShort(defaultMotion || "idle_float", 32) || "idle_float",
    poly_count: Number.isFinite(Number(polyCount)) ? Math.max(0, Math.round(Number(polyCount))) : null,
    source_quality: cleanShort(sourceQuality || "studio_kaggle", 40) || "studio_kaggle",
    is_active: true
  };

  if (!isSupabaseConfigured()) {
    return { ok: true, localOnly: true, asset: row };
  }

  const up = await supabaseUpsert("asset_3d_catalog", row, "slug");
  if (!up.ok) {
    throw new Error(`Gagal menyimpan aset ke asset_3d_catalog: ${up.error}`);
  }

  // Mark matching pending/processing job as completed
  await supabaseUpdate(
    "asset_3d_jobs",
    `slug=eq.${encodeURIComponent(resolvedSlug)}`,
    {
      status: "completed",
      glb_url: cleanUrl,
      error_log: null,
      updated_at: new Date().toISOString()
    },
    { returning: false }
  ).catch(() => {});

  localJobStore.delete(resolvedSlug);

  return {
    ok: true,
    asset: up.data?.[0] || row
  };
}

// ============================================================================
// 5. EXTRACT MISSING HERO OBJECTS FROM GENERATED 3D SCRIPT FOR AUTO-ENQUEUE
// ============================================================================
export function extractMissingHeroAssetSpecs(scriptObj = {}, catalogAssets = [], fallbackTopic = "") {
  const scenes = Array.isArray(scriptObj?.scenes) ? scriptObj.scenes : [];
  if (!scenes.length) return [];

  const topicName = cleanShort(scriptObj?.topic || fallbackTopic || scriptObj?.title || "", 90);
  const normalizedCatalog = (Array.isArray(catalogAssets) ? catalogAssets : [])
    .map(normalizeCatalogRow)
    .filter(Boolean);
  const catalogSlugSet = new Set(normalizedCatalog.map((a) => a.slug));

  // Check if the script already uses a verified GLB model from catalog
  const usedGlbUrls = new Set();
  for (const sc of scenes) {
    for (const obj of sc?.visual?.stage3d?.objects || []) {
      if (obj?.kind === "glb_model" && obj?.modelUrl) {
        usedGlbUrls.add(String(obj.modelUrl).trim());
      }
    }
  }

  const candidates = [];
  const seenSlugs = new Set();

  const pushCandidate = (name, promptHint, categoryHint) => {
    const cleanName = cleanShort(name, 90);
    const slug = slugifyAssetName(cleanName);
    if (!slug || slug.length < 3 || GENERIC_SKIP_SLUGS.has(slug) || seenSlugs.has(slug)) return;
    if (catalogSlugSet.has(slug)) return;
    seenSlugs.add(slug);
    candidates.push({
      slug,
      objectName: cleanName,
      category: categoryHint || inferAssetCategory(`${cleanName} ${promptHint}`),
      visualPrompt: cleanShort(
        `${cleanName} — ${promptHint || "main 3D hero diorama centerpiece"}, ${STANDARD_3D_STYLE_GUIDE}`,
        460
      ),
      styleGuide: STANDARD_3D_STYLE_GUIDE,
      priority: 5,
      requestedFrom: "script_generator"
    });
  };

  // Primary topic hero object (if not already represented by a matching catalog .glb asset)
  const topicMatches = findMatchingCatalogAssets(topicName, normalizedCatalog, 2);
  const alreadyHasStrongStudioGlb =
    usedGlbUrls.size > 0 && topicMatches.some((m) => usedGlbUrls.has(m.glb_url));

  if (topicName && !alreadyHasStrongStudioGlb) {
    const cleanedHeroName = topicName
      .replace(/^(cara\s+kerja|cara\s+bikin|cara\s+membuat|kenapa|mengapa|rahasia|fakta)\s+/i, "")
      .trim();
    const firstLabel = cleanShort(scenes[0]?.componentLabel || "", 80);
    pushCandidate(
      cleanedHeroName || topicName,
      `hero 3D diorama subject for "${topicName}"${firstLabel ? ` (${firstLabel})` : ""}`,
      inferAssetCategory(cleanedHeroName || topicName)
    );
  }

  return candidates.slice(0, 2);
}
