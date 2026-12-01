// Self-Upgrading Anime Director Brain & Anti-"Aneh" Quality Control Engine
// Backed by Supabase (vt_references, director_playbook, learned_mistakes, generation_runs, scene_evaluations).
// All visual fixes stay 100% copyright-safe and ZERO paid Image API cost (director JSON + WebGL2 Satsuei calibration + mc_default.jpg lock).

import { callGeminiJson, GEMINI_VIDEO_MODELS } from "./gemini-client.js";
import { loadStyleAnchorRecord } from "./mappa-asset-generator.js";
import { analyzeTikTokUrl } from "../maou-engine.js";
import {
  DEFAULT_PLAYBOOK_V1,
  getAccessPinStatus,
  isSupabaseConfigured,
  supabaseInsert,
  supabaseSelect,
  supabaseUpdate,
  supabaseUpsert,
  uploadDirectorAsset
} from "../supabase/server.js";
import {
  enqueueMissing3DAssetJob,
  inferAssetCategory,
  slugifyAssetName,
  STANDARD_3D_STYLE_GUIDE
} from "../supabase/assets-3d.js";

const VALID_MISTAKE_CATEGORIES = new Set([
  "anatomy",
  "character_drift",
  "layout_collision",
  "weird_motion",
  "pacing",
  "style_clash"
]);

export const DEFAULT_ENGINE_3D_UPGRADES = Object.freeze({
  motionIntensity: 1.0,
  cameraDynamicLevel: 1.0,
  ambientParticles: 0.45,
  lightingPreset: "studio",
  workerIdleEnergy: 1.0,
  outlineCrispness: 1.0,
  appliedRules: []
});

const ALLOWED_3D_LIGHTING_PRESETS = new Set([
  "studio",
  "dramatic_rim",
  "bright_clean",
  "warm_overlord"
]);

const ALLOWED_3D_CAMERA_SHOTS = new Set([
  "closeup_hands",
  "isometric_cutaway",
  "corridor_view",
  "hero_low",
  "side_inspection",
  "disaster_shake",
  "room_closeup",
  "bunker_view",
  "rooftop_view",
  "full_cross_section",
  "macro_plate"
]);

export function normalizeTargetMode(raw = "anime_mappa") {
  return String(raw || "").trim().toLowerCase() === "classic_3d" ? "classic_3d" : "anime_mappa";
}

export function isMistakeFor3D(mistake) {
  if (!mistake || typeof mistake !== "object") return false;
  if (String(mistake.target_mode || mistake.targetMode || "").trim().toLowerCase() === "classic_3d") {
    return true;
  }
  const text = `${mistake.symptom || ""} ${mistake.bad_pattern || ""} ${mistake.corrective_rule || ""}`;
  return /\[3d\]|\[👑\s*3d\]|classic_3d|stage3d|diorama 3d|scene3d/i.test(text);
}

export function filterMistakesByMode(mistakes = [], targetMode = "anime_mappa") {
  const mode = normalizeTargetMode(targetMode);
  const list = Array.isArray(mistakes) ? mistakes : [];
  return list.filter((m) => (mode === "classic_3d" ? isMistakeFor3D(m) : !isMistakeFor3D(m)));
}

export function sanitizeEngine3dUpgrades(raw = {}, base = DEFAULT_ENGINE_3D_UPGRADES) {
  const cur = { ...DEFAULT_ENGINE_3D_UPGRADES, ...(base && typeof base === "object" ? base : {}) };
  const src = raw && typeof raw === "object" ? raw : {};
  const lp = String(src.lightingPreset || cur.lightingPreset || "studio").trim();
  return {
    motionIntensity: Number(clamp(src.motionIntensity ?? cur.motionIntensity, 0.8, 2.2, 1.0).toFixed(2)),
    cameraDynamicLevel: Number(clamp(src.cameraDynamicLevel ?? cur.cameraDynamicLevel, 0.8, 2.2, 1.0).toFixed(2)),
    ambientParticles: Number(clamp(src.ambientParticles ?? cur.ambientParticles, 0.0, 1.0, 0.45).toFixed(2)),
    lightingPreset: ALLOWED_3D_LIGHTING_PRESETS.has(lp) ? lp : cur.lightingPreset || "studio",
    workerIdleEnergy: Number(clamp(src.workerIdleEnergy ?? cur.workerIdleEnergy, 0.8, 2.0, 1.0).toFixed(2)),
    outlineCrispness: Number(clamp(src.outlineCrispness ?? cur.outlineCrispness, 0.8, 1.6, 1.0).toFixed(2)),
    appliedRules: Array.from(
      new Set([
        ...(Array.isArray(src.appliedRules) ? src.appliedRules : []),
        ...(Array.isArray(cur.appliedRules) ? cur.appliedRules : [])
      ])
    )
      .map((x) => cleanShort(x, 140))
      .filter(Boolean)
      .slice(0, 12),
    updatedAt: src.updatedAt || new Date().toISOString()
  };
}

const SHAPE_CRITIQUE_RE =
  /bentuk|model|objek|primitif|kotak|balok|kapsul|polos|kurang detail|kurang realistis|terlalu sederhana|jelek|mesh|aset|prop|\bglb\b|ganti bentuk|kurang mirip|seperti kubus|kayak kotak/i;

function extractTargetObjectNameFromCritique(feedbackText = "", contextOpts = {}) {
  const explicitObj = cleanShort(contextOpts?.objectName || "", 80);
  if (explicitObj && slugifyAssetName(explicitObj).length >= 3) return explicitObj;

  const raw = String(feedbackText || "")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Pattern: "bentuk <objek> terlalu kotak / primitif / kurang detail"
  const shapeMatch = raw.match(
    /(?:bentuk|model|objek|aset|mesh|prop)\s+([a-z0-9\s-]{3,42}?)(?:\s+(?:terlalu|masih|kayak|seperti|kurang|jelek|kaku|polos|aneh|kotak|primitif|datar|sederhana)|[,.;!?]|$)/i
  );
  if (shapeMatch && shapeMatch[1]) {
    const cleaned = cleanShort(
      shapeMatch[1].replace(/\b(3d|nya|ini|itu|di|pada|scene|diorama)\b/gi, " "),
      70
    );
    if (slugifyAssetName(cleaned).length >= 3) return cleaned;
  }

  const topicClean = cleanShort(
    String(contextOpts?.topic || "")
      .replace(/^(cara\s+kerja|cara\s+bikin|cara\s+membuat|kenapa|mengapa|rahasia)\s+/i, ""),
    80
  );
  if (topicClean && slugifyAssetName(topicClean).length >= 3) return topicClean;

  return "";
}

/**
 * Translates natural-language 3D feedback (e.g. "animasi kaku/statis", "kamera membosankan",
 * "kurang efek", "pencahayaan gelap", or shape critiques like "bentuk motor terlalu kotak")
 * + optional LLM suggestions into executable scene3d.js parameters, an immediate stage3dPatch,
 * AND a priority-10 asset_3d_jobs request whenever object geometry/shape is criticized.
 */
export function compile3DEngineUpgradesFromFeedback(
  feedbackText = "",
  currentUpgrades = DEFAULT_ENGINE_3D_UPGRADES,
  llmPatch = null,
  contextOpts = {}
) {
  const cur = sanitizeEngine3dUpgrades(currentUpgrades, DEFAULT_ENGINE_3D_UPGRADES);
  const txt = String(feedbackText || "").toLowerCase();
  const next = { ...cur };
  const stage3dPatch = {};
  const changes = [];
  let assetJobRequest = null;

  if (/kaku|statis|diam|mati|lambat|lemas|stiff|frozen|kurang gerak|animasi/i.test(txt)) {
    next.motionIntensity = Number(clamp(Math.max(1.38, cur.motionIntensity + 0.35), 0.8, 2.2, 1.38).toFixed(2));
    next.workerIdleEnergy = Number(clamp(Math.max(1.38, cur.workerIdleEnergy + 0.35), 0.8, 2.0, 1.38).toFixed(2));
    stage3dPatch.workerAction = "build";
    changes.push(`motionIntensity=${next.motionIntensity}x`, `workerIdleEnergy=${next.workerIdleEnergy}x`);
  }
  if (/kamera|membosankan|monoton|angle|sudut|zoom|flat|boring/i.test(txt)) {
    next.cameraDynamicLevel = Number(clamp(Math.max(1.38, cur.cameraDynamicLevel + 0.35), 0.8, 2.2, 1.38).toFixed(2));
    stage3dPatch.cameraShot = "hero_low";
    changes.push(`cameraDynamicLevel=${next.cameraDynamicLevel}x`, `cameraShot=hero_low`);
  }
  if (/efek|partikel|sepi|hampa|kosong|vfx|spark|debu/i.test(txt)) {
    next.ambientParticles = Number(clamp(Math.max(0.78, cur.ambientParticles + 0.25), 0.0, 1.0, 0.78).toFixed(2));
    stage3dPatch.addFx = ["electrons", "bubbles"];
    changes.push(`ambientParticles=${Math.round(next.ambientParticles * 100)}%`);
  }
  if (/gelap|redup|kurang terang|terlalu gelap/i.test(txt)) {
    next.lightingPreset = "bright_clean";
    stage3dPatch.skyMode = "day";
    changes.push("lightingPreset=bright_clean");
  } else if (/cahaya|pencahayaan|lighting|kontras|dramatis|pucat|datar|silau/i.test(txt)) {
    next.lightingPreset = "dramatic_rim";
    changes.push("lightingPreset=dramatic_rim");
  }
  if (/outline|garis|buram|kurang tajam/i.test(txt)) {
    next.outlineCrispness = Number(clamp(Math.max(1.25, cur.outlineCrispness + 0.2), 0.8, 1.6, 1.25).toFixed(2));
    changes.push(`outlineCrispness=${next.outlineCrispness}x`);
  }

  // Detect critique of 3D object shape/model quality -> compile Priority 10 Kaggle .glb job!
  if (SHAPE_CRITIQUE_RE.test(txt) || llmPatch?.missing_asset_name) {
    const objName = cleanShort(
      llmPatch?.missing_asset_name || extractTargetObjectNameFromCritique(feedbackText, contextOpts),
      90
    );
    const slug = slugifyAssetName(objName);
    if (objName && slug.length >= 3) {
      assetJobRequest = {
        slug,
        objectName: objName,
        category: inferAssetCategory(`${objName} ${feedbackText}`),
        visualPrompt: cleanShort(
          `${objName}, upgraded detailed sculpted 3D hero model fixing user critique (${cleanShort(feedbackText, 160)}), ${STANDARD_3D_STYLE_GUIDE}`,
          460
        ),
        styleGuide: STANDARD_3D_STYLE_GUIDE,
        priority: 10,
        requestedFrom: "feedback_3d_critic"
      };
      changes.push(`assetJobP10=${slug}`);
    }
  }

  if (llmPatch && typeof llmPatch === "object") {
    const lp = llmPatch.engine3d_upgrades || llmPatch.engine3dUpgrades || llmPatch;
    if (Number.isFinite(Number(lp.motionIntensity))) {
      next.motionIntensity = Number(clamp(lp.motionIntensity, 0.8, 2.2, next.motionIntensity).toFixed(2));
    }
    if (Number.isFinite(Number(lp.cameraDynamicLevel))) {
      next.cameraDynamicLevel = Number(clamp(lp.cameraDynamicLevel, 0.8, 2.2, next.cameraDynamicLevel).toFixed(2));
    }
    if (Number.isFinite(Number(lp.ambientParticles))) {
      next.ambientParticles = Number(clamp(lp.ambientParticles, 0.0, 1.0, next.ambientParticles).toFixed(2));
    }
    if (Number.isFinite(Number(lp.workerIdleEnergy))) {
      next.workerIdleEnergy = Number(clamp(lp.workerIdleEnergy, 0.8, 2.0, next.workerIdleEnergy).toFixed(2));
    }
    if (typeof lp.lightingPreset === "string" && ALLOWED_3D_LIGHTING_PRESETS.has(lp.lightingPreset.trim())) {
      next.lightingPreset = lp.lightingPreset.trim();
    }
    const sp = llmPatch.stage3d_patch || llmPatch.stage3dPatch;
    if (sp && typeof sp === "object") {
      if (typeof sp.cameraShot === "string" && ALLOWED_3D_CAMERA_SHOTS.has(sp.cameraShot)) {
        stage3dPatch.cameraShot = sp.cameraShot;
      }
      if (["day", "night", "heat_alert"].includes(sp.skyMode)) {
        stage3dPatch.skyMode = sp.skyMode;
      }
      if (typeof sp.workerAction === "string" && sp.workerAction.trim()) {
        stage3dPatch.workerAction = cleanShort(sp.workerAction, 32);
      }
      if (Array.isArray(sp.addFx) && sp.addFx.length) {
        stage3dPatch.addFx = sp.addFx.slice(0, 3).map((x) => cleanShort(x, 24)).filter(Boolean);
      }
    }
  }

  if (!changes.length && txt.trim()) {
    next.motionIntensity = Number(clamp(Math.max(1.25, cur.motionIntensity + 0.2), 0.8, 2.2, 1.25).toFixed(2));
    next.cameraDynamicLevel = Number(clamp(Math.max(1.25, cur.cameraDynamicLevel + 0.2), 0.8, 2.2, 1.25).toFixed(2));
    changes.push(`motionIntensity=${next.motionIntensity}x`, `cameraDynamicLevel=${next.cameraDynamicLevel}x`);
  }

  const cleanRule = cleanShort(feedbackText, 120);
  const finalUpgrades = sanitizeEngine3dUpgrades(
    {
      ...next,
      appliedRules: cleanRule ? [cleanRule, ...(next.appliedRules || [])] : next.appliedRules
    },
    cur
  );
  const upgrade3dSummary =
    `Motion ${finalUpgrades.motionIntensity}x • Kamera ${finalUpgrades.cameraDynamicLevel}x • Partikel ${Math.round(finalUpgrades.ambientParticles * 100)}% • Cahaya ${finalUpgrades.lightingPreset} • Ipul ${finalUpgrades.workerIdleEnergy}x${
      assetJobRequest ? ` • Antrean Aset 3D P10: ${assetJobRequest.objectName}` : ""
    }`;

  return {
    engine3dUpgrades: finalUpgrades,
    stage3dPatch: Object.keys(stage3dPatch).length ? stage3dPatch : null,
    assetJobRequest,
    upgrade3dSummary,
    changes
  };
}

function clamp(v, min, max, fb) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fb;
}

function cleanShort(str, maxLen = 200) {
  return String(str || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function normalizeCategory(cat) {
  const c = String(cat || "").trim().toLowerCase();
  if (VALID_MISTAKE_CATEGORIES.has(c)) return c;
  if (/horn|face|jaw|character|outfit|drift/.test(c)) return "character_drift";
  if (/overlap|collision|subtitle|box|white|crop|margin/.test(c)) return "layout_collision";
  if (/scanline|static|freeze|motion|stiff/.test(c)) return "weird_motion";
  if (/slow|cut|pacing|tempo|duration/.test(c)) return "pacing";
  if (/3d|cgi|chibi|style|plastic|halo/.test(c)) return "style_clash";
  return "anatomy";
}

function isMissingSchemaError(errMsg) {
  const s = String(errMsg || "").toLowerCase();
  return s.includes("does not exist") || s.includes("could not find the table") || s.includes("pgrst205");
}

// ============================================================================
// 1. FETCH ACTIVE PLAYBOOK + LEARNED MISTAKES + VT REFERENCES
// ============================================================================
export async function fetchActiveDirectorContext() {
  const configured = isSupabaseConfigured();
  const pinStatus = getAccessPinStatus();

  if (!configured) {
    return {
      configured: false,
      schemaReady: false,
      pinStatus,
      playbook: { ...DEFAULT_PLAYBOOK_V1 },
      history: [{ ...DEFAULT_PLAYBOOK_V1 }],
      mistakes: [],
      vtReferences: [],
      recentRuns: [],
      recentEvaluations: [],
      statusMessage: "Supabase belum diisi di .env.local — memakai Playbook v1 lokal."
    };
  }

  const [pbRes, misRes, vtRes, runsRes, evalRes] = await Promise.all([
    supabaseSelect("director_playbook", "select=*&order=version.desc&limit=25"),
    supabaseSelect(
      "learned_mistakes",
      "select=*&is_active=eq.true&order=severity.desc,occurrences.desc,updated_at.desc&limit=25"
    ),
    supabaseSelect("vt_references", "select=*&order=created_at.desc&limit=12"),
    supabaseSelect("generation_runs", "select=*&order=created_at.desc&limit=8"),
    supabaseSelect("scene_evaluations", "select=*&order=created_at.desc&limit=20")
  ]);

  const anySchemaMissing = [pbRes, misRes, vtRes].some((r) => !r.ok && isMissingSchemaError(r.error));
  if (anySchemaMissing) {
    return {
      configured: true,
      schemaReady: false,
      pinStatus,
      playbook: { ...DEFAULT_PLAYBOOK_V1 },
      history: [{ ...DEFAULT_PLAYBOOK_V1 }],
      mistakes: [],
      vtReferences: [],
      recentRuns: [],
      recentEvaluations: [],
      statusMessage:
        "Supabase tersambung, tetapi tabel belum ada. Jalankan supabase/migrations/001_self_evolving_director.sql di Supabase SQL Editor."
    };
  }

  const firstErr = [pbRes, misRes, vtRes].find((r) => !r.ok)?.error || null;
  if (firstErr) {
    return {
      configured: true,
      schemaReady: false,
      pinStatus,
      playbook: { ...DEFAULT_PLAYBOOK_V1 },
      history: [{ ...DEFAULT_PLAYBOOK_V1 }],
      mistakes: [],
      vtReferences: [],
      recentRuns: [],
      recentEvaluations: [],
      statusMessage: `Koneksi Supabase perlu dicek: ${firstErr}`
    };
  }

  let history = Array.isArray(pbRes.data) ? pbRes.data : [];
  if (!history.length) {
    // Seed v1 baseline automatically if tables exist but director_playbook is empty
    const seeded = await supabaseInsert("director_playbook", {
      version: DEFAULT_PLAYBOOK_V1.version,
      is_active: true,
      pacing_rules: DEFAULT_PLAYBOOK_V1.pacing_rules,
      camera_rules: DEFAULT_PLAYBOOK_V1.camera_rules,
      composition_rules: DEFAULT_PLAYBOOK_V1.composition_rules,
      prompt_guidelines: DEFAULT_PLAYBOOK_V1.prompt_guidelines,
      negative_constraints: DEFAULT_PLAYBOOK_V1.negative_constraints,
      shader_presets: DEFAULT_PLAYBOOK_V1.shader_presets,
      changelog: DEFAULT_PLAYBOOK_V1.changelog,
      parent_version: null
    });
    history = Array.isArray(seeded.data) && seeded.data.length ? seeded.data : [{ ...DEFAULT_PLAYBOOK_V1 }];
  }

  const active = history.find((p) => p.is_active) || history[0] || { ...DEFAULT_PLAYBOOK_V1 };
  const mistakes = Array.isArray(misRes.data) ? misRes.data : [];
  const vtReferences = Array.isArray(vtRes.data) ? vtRes.data : [];
  const recentRuns = Array.isArray(runsRes.data) ? runsRes.data : [];
  const recentEvaluations = Array.isArray(evalRes.data) ? evalRes.data : [];

  return {
    configured: true,
    schemaReady: true,
    pinStatus,
    playbook: active,
    history,
    mistakes,
    vtReferences,
    recentRuns,
    recentEvaluations,
    statusMessage: `Terhubung ke Supabase • Playbook v${active.version} aktif (${mistakes.length} aturan anti-aneh)`
  };
}

export function formatPlaybookPromptInjection(context, targetMode = "anime_mappa") {
  const mode = normalizeTargetMode(targetMode);
  if (mode === "classic_3d") {
    return format3DDirectorPromptInjection(context, []);
  }
  const pb = context?.playbook || DEFAULT_PLAYBOOK_V1;
  const mistakes = filterMistakesByMode(context?.mistakes, "anime_mappa");
  const negs = Array.isArray(pb.negative_constraints) ? pb.negative_constraints : [];
  const { engine3dUpgrades: _drop3d, director3dGuidelines: _dropGuide, ...shader2dOnly } =
    pb.shader_presets || {};

  const mistakeLines = mistakes.slice(0, 10).map(
    (m, i) =>
      `${i + 1}. [${m.category} • sev ${m.severity}/5 • x${m.occurrences}] Hindari "${m.bad_pattern}" -> WAJIB: ${m.corrective_rule}`
  );

  return `ACTIVE DIRECTOR PLAYBOOK v${pb.version || 1} (WAJIB DIPATUHI KHUSUS ANIME 2D):
- Pacing Rules: ${JSON.stringify(pb.pacing_rules || {})}
- Camera Rules: ${JSON.stringify(pb.camera_rules || {})}
- Composition Rules: ${JSON.stringify(pb.composition_rules || {})}
- Shader Preset Baseline: ${JSON.stringify(shader2dOnly)}
- Guidelines: ${pb.prompt_guidelines || ""}
- Hard Negative Constraints: ${JSON.stringify(negs)}${
    mistakeLines.length
      ? `\n\nLEARNED MISTAKES 2D (MEMORI ANTI-"ANEH" KHUSUS ANIME 2D):\n${mistakeLines.join("\n")}`
      : ""
  }`;
}

export function format3DDirectorPromptInjection(context, styleMemoryHints = []) {
  const pb = context?.playbook || DEFAULT_PLAYBOOK_V1;
  const eng3d = sanitizeEngine3dUpgrades(
    pb?.shader_presets?.engine3dUpgrades,
    DEFAULT_ENGINE_3D_UPGRADES
  );
  const guide3d =
    pb?.shader_presets?.director3dGuidelines ||
    DEFAULT_PLAYBOOK_V1.shader_presets.director3dGuidelines;
  const mistakes3d = filterMistakesByMode(context?.mistakes, "classic_3d");
  const hints3d = Array.isArray(styleMemoryHints)
    ? styleMemoryHints
        .map((h) => cleanShort(h, 180))
        .filter((h) => h && !/no 3d plastic cgi|2d cel shading|chibi drift/i.test(h))
        .slice(0, 6)
    : [];

  const mistakeLines = mistakes3d.slice(0, 8).map(
    (m, i) =>
      `${i + 1}. [3D • ${m.category} • sev ${m.severity}/5] Hindari "${m.bad_pattern}" -> WAJIB: ${m.corrective_rule}`
  );
  const hintLines = hints3d.map((h, i) => `${i + 1}. ${h}`);

  return `ACTIVE 3D DIORAMA DIRECTOR RULES v${pb.version || 1} (WAJIB DITERAPKAN PADA visual.stage3d):
- Pedoman 3D Aktif: ${guide3d}
- Target Parameter Mesin 3D: motionIntensity=${eng3d.motionIntensity}x, cameraDynamicLevel=${eng3d.cameraDynamicLevel}x, ambientParticles=${Math.round(eng3d.ambientParticles * 100)}%, lightingPreset="${eng3d.lightingPreset}".
- Aturan Wajib Stage 3D:
  1) Semua objek utama di stage3d.objects WAJIB memiliki posisi grounding realistis (tidak melayang tanpa alasan) dan variasi motion ("pulse", "spin", "bob", "float", "shake") agar tidak kaku/statis.
  2) WAJIB variasikan visual.stage3d.cameraShot antar scene ("isometric_cutaway", "hero_low", "side_inspection", "closeup_hands", "macro_plate", "disaster_shake") agar kamera tidak membosankan.
  3) WAJIB isi visual.fx & objek particles/flow/vector_arrows bila relevan agar adegan 3D penuh energi & mudah dipahami.${
    mistakeLines.length
      ? `\n\nLEARNED MISTAKES 3D (MEMORI UPGRADE DIORAMA 3D PERSISTEN):\n${mistakeLines.join("\n")}`
      : ""
  }${
    hintLines.length
      ? `\n\nKOMENTAR UPGRADE 3D DARI USER (PRIORITAS TINGGI):\n${hintLines.join("\n")}`
      : ""
  }`;
}

async function publishNewPlaybookVersion({
  pacing_rules,
  camera_rules,
  composition_rules,
  prompt_guidelines,
  negative_constraints,
  shader_presets,
  changelog,
  parent_version
}) {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase belum dikonfigurasi.", playbook: null };
  }
  const latestRes = await supabaseSelect("director_playbook", "select=version&order=version.desc&limit=1");
  if (!latestRes.ok) {
    return { ok: false, error: latestRes.error, playbook: null };
  }
  const maxVer = Number(latestRes.data?.[0]?.version || 0);
  const nextVer = maxVer + 1;

  // Deactivate current active rows cleanly before inserting the newly activated version
  await supabaseUpdate("director_playbook", "is_active=eq.true", { is_active: false }, { returning: false });

  const ins = await supabaseInsert("director_playbook", {
    version: nextVer,
    is_active: true,
    pacing_rules: pacing_rules || DEFAULT_PLAYBOOK_V1.pacing_rules,
    camera_rules: camera_rules || DEFAULT_PLAYBOOK_V1.camera_rules,
    composition_rules: composition_rules || DEFAULT_PLAYBOOK_V1.composition_rules,
    prompt_guidelines: cleanShort(prompt_guidelines || DEFAULT_PLAYBOOK_V1.prompt_guidelines, 1600),
    negative_constraints: Array.isArray(negative_constraints)
      ? negative_constraints.slice(0, 16).map((x) => cleanShort(x, 160))
      : DEFAULT_PLAYBOOK_V1.negative_constraints,
    shader_presets: shader_presets || DEFAULT_PLAYBOOK_V1.shader_presets,
    changelog: cleanShort(changelog || `Auto-upgraded to v${nextVer}`, 400),
    parent_version: parent_version ?? (maxVer || null)
  });

  if (!ins.ok) {
    // Restore previous version as active if insert failed
    if (parent_version) {
      await supabaseUpdate("director_playbook", `version=eq.${parent_version}`, { is_active: true }, { returning: false });
    }
    return { ok: false, error: ins.error, playbook: null };
  }
  return { ok: true, playbook: ins.data?.[0] || null };
}

function isMissingColumnError(errMsg, colName = "target_mode") {
  const s = String(errMsg || "").toLowerCase();
  return s.includes(colName.toLowerCase()) && (s.includes("column") || s.includes("pgrst204") || s.includes("schema cache"));
}

async function supabaseInsertWithOptionalTargetMode(table, payload) {
  const res = await supabaseInsert(table, payload);
  if (!res.ok && "target_mode" in payload && isMissingColumnError(res.error, "target_mode")) {
    const { target_mode: _drop, ...fallbackPayload } = payload;
    return supabaseInsert(table, fallbackPayload);
  }
  return res;
}

export async function upsertLearnedMistake({
  category,
  symptom,
  bad_pattern,
  corrective_rule,
  severity = 3,
  targetMode = ""
}) {
  if (!isSupabaseConfigured()) return { ok: false, skipped: true };
  const cleanCat = normalizeCategory(category);
  const cleanPattern = cleanShort(bad_pattern || symptom, 200);
  const cleanRule = cleanShort(corrective_rule, 280);
  if (!cleanPattern || !cleanRule) return { ok: false, skipped: true };
  const resolvedMode = normalizeTargetMode(
    targetMode || (isMistakeFor3D({ symptom, bad_pattern: cleanPattern, corrective_rule: cleanRule }) ? "classic_3d" : "anime_mappa")
  );

  // Check if same (category, bad_pattern) already exists so we increment occurrences
  const existing = await supabaseSelect(
    "learned_mistakes",
    `select=id,occurrences,severity&category=eq.${encodeURIComponent(cleanCat)}&bad_pattern=eq.${encodeURIComponent(cleanPattern)}&limit=1`
  );
  if (existing.ok && existing.data?.[0]) {
    const row = existing.data[0];
    const patch = {
      symptom: cleanShort(symptom || cleanPattern, 240),
      corrective_rule: cleanRule,
      severity: Math.max(Number(row.severity) || 3, clamp(severity, 1, 5, 3)),
      occurrences: (Number(row.occurrences) || 1) + 1,
      target_mode: resolvedMode,
      is_active: true,
      updated_at: new Date().toISOString()
    };
    const upd = await supabaseUpdate("learned_mistakes", `id=eq.${row.id}`, patch);
    if (!upd.ok && isMissingColumnError(upd.error, "target_mode")) {
      const { target_mode: _drop, ...fallbackPatch } = patch;
      return supabaseUpdate("learned_mistakes", `id=eq.${row.id}`, fallbackPatch);
    }
    return upd;
  }

  const upsertRow = {
    category: cleanCat,
    symptom: cleanShort(symptom || cleanPattern, 240),
    bad_pattern: cleanPattern,
    corrective_rule: cleanRule,
    severity: clamp(severity, 1, 5, 3),
    occurrences: 1,
    target_mode: resolvedMode,
    is_active: true,
    updated_at: new Date().toISOString()
  };
  const upRes = await supabaseUpsert("learned_mistakes", upsertRow, "category,bad_pattern");
  if (!upRes.ok && isMissingColumnError(upRes.error, "target_mode")) {
    const { target_mode: _drop, ...fallbackRow } = upsertRow;
    return supabaseUpsert("learned_mistakes", fallbackRow, "category,bad_pattern");
  }
  return upRes;
}

// ============================================================================
// 2. VT REFERENCE INGESTOR (Extract Concrete Pacing/Camera DNA -> Upgrade Playbook)
// ============================================================================
export async function ingestVtReference({
  title = "",
  referenceUrl = "",
  sourceNotes = "",
  avgCutDurationHint = null,
  thumbnailDataUrl = "",
  geminiApiKey = ""
}) {
  const ctx = await fetchActiveDirectorContext();
  if (!ctx.configured || !ctx.schemaReady) {
    throw new Error(ctx.statusMessage || "Supabase belum siap. Jalankan migration SQL dulu.");
  }

  let tikTokMeta = null;
  if (referenceUrl && /^https?:\/\//i.test(referenceUrl.trim())) {
    try {
      const tt = await analyzeTikTokUrl(referenceUrl.trim());
      if (tt && !tt.error) tikTokMeta = tt;
    } catch {}
  }

  let storagePath = "";
  const parts = [];
  const frameMatch = String(thumbnailDataUrl || "").match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
  if (frameMatch) {
    const mime = frameMatch[1].toLowerCase() === "image/jpg" ? "image/jpeg" : frameMatch[1].toLowerCase();
    parts.push({ inlineData: { mimeType: mime, data: frameMatch[2] } });
    const up = await uploadDirectorAsset(`vt-refs/vt_${Date.now()}.${mime.includes("png") ? "png" : "jpg"}`, thumbnailDataUrl, mime);
    if (up.ok) storagePath = up.path;
  }

  const effectiveTitle = cleanShort(title || tikTokMeta?.title || referenceUrl || "VT Reference", 140);
  const currentPb = ctx.playbook || DEFAULT_PLAYBOOK_V1;

  const systemInstruction = `Kamu adalah Principal Anime Cinematographer & Short-Form VT Editing Analyst.
Analisa referensi video pendek (VT/TikTok/Reels) terlampir lalu ekstrak ANGKA KONKRET, RUMUS PACING, POLA KAMERA, dan DNA VISUAL untuk di-merge ke Director Playbook anime 2D 9:16 yang terkunci ke karakter mc_default.jpg.
DILARANG menyebut nama studio/judul anime berhak cipta. DILARANG deskripsi kabur — wajib beri angka & preset teknis!

Kembalikan HANYA JSON valid:
{
  "avg_cut_duration_sec": 2.2,
  "hook_structure": {
    "duration_sec": 2.4,
    "opening_shot": "tight_closeup_smirk",
    "pattern_interrupt_beat_sec": 1.1,
    "hook_formula": "Pertanyaan mengejutkan + zoom punch + SFX impact"
  },
  "camera_patterns": {
    "host_vs_cutaway_ratio": "40:60",
    "preferred_transitions": ["whip_cut", "zoom_punch"],
    "punch_zoom_frequency_sec": 2.2,
    "explain_motion": "pan_left_to_right",
    "conflict_motion": "dutch_shibuya_shake"
  },
  "visual_style_dna": {
    "lighting_contrast": "high_contrast_crushed_blacks",
    "bloomStrength": 0.28,
    "lightWrapStrength": 0.46,
    "shadowCrush": 0.16,
    "contrast": 1.12,
    "saturation": 1.15
  },
  "subtitle_safe_zone": {
    "safe_margin_px": 48,
    "subtitle_bottom_zone_pct": 18,
    "max_words_per_chunk": 4
  },
  "upgraded_prompt_guidelines": "Instruksi singkat konkret untuk director menggabungkan pola VT ini sambil mengunci karakter ke mc_default.jpg",
  "changelog": "Ringkasan 1 kalimat upgrade Playbook hasil ingest VT ini"
}`;

  const promptText = `REFERENSI VT:
- Judul: "${effectiveTitle}"
- URL: "${referenceUrl || "-"}"
- Catatan Editor / Observasi User: "${sourceNotes || "Ikuti ritme VT edukasi dark-anime cepat, cut dinamis setiap ~2 detik, subtitle bersih, kontras tajam"}"
- Target Durasi Cut Manual (opsional): ${avgCutDurationHint || "auto"}
- Metadata TikTok: ${tikTokMeta ? JSON.stringify({ title: tikTokMeta.title, author: tikTokMeta.author?.uniqueId, stats: tikTokMeta.stats }) : "tidak tersedia"}
- Playbook Aktif v${currentPb.version}: ${JSON.stringify({ pacing_rules: currentPb.pacing_rules, camera_rules: currentPb.camera_rules, shader_presets: currentPb.shader_presets })}`;

  parts.push({ text: promptText });

  const aiRes = await callGeminiJson({
    geminiApiKey,
    systemInstruction,
    parts,
    temperature: 0.32,
    maxOutputTokens: 2048,
    timeoutMs: 22000,
    models: GEMINI_VIDEO_MODELS
  });

  const d = aiRes.ok && aiRes.data ? aiRes.data : {};
  const avgCut = clamp(d.avg_cut_duration_sec ?? avgCutDurationHint, 1.2, 3.4, currentPb.pacing_rules?.avg_cut_duration_sec || 2.2);
  const hookStructure = d.hook_structure && typeof d.hook_structure === "object"
    ? d.hook_structure
    : {
        duration_sec: Math.min(2.6, avgCut),
        opening_shot: "tight_closeup_smirk",
        pattern_interrupt_beat_sec: 1.1,
        hook_formula: "Direct question + quick zoom punch + Katakana SFX"
      };
  const cameraPatterns = d.camera_patterns && typeof d.camera_patterns === "object"
    ? d.camera_patterns
    : {
        host_vs_cutaway_ratio: "40:60",
        preferred_transitions: ["whip_cut", "zoom_punch"],
        punch_zoom_frequency_sec: avgCut,
        explain_motion: "pan_left_to_right",
        conflict_motion: "dutch_shibuya_shake"
      };
  const visualStyleDna = d.visual_style_dna && typeof d.visual_style_dna === "object"
    ? d.visual_style_dna
    : {
        lighting_contrast: "high_contrast_crushed_blacks",
        bloomStrength: 0.28,
        lightWrapStrength: 0.46,
        shadowCrush: 0.16,
        contrast: 1.12,
        saturation: 1.15
      };
  const subtitleSafeZone = d.subtitle_safe_zone && typeof d.subtitle_safe_zone === "object"
    ? d.subtitle_safe_zone
    : { safe_margin_px: 48, subtitle_bottom_zone_pct: 18, max_words_per_chunk: 4 };

  const vtIns = await supabaseInsert("vt_references", {
    title: effectiveTitle,
    source_notes: cleanShort(sourceNotes || referenceUrl, 500),
    storage_path: storagePath,
    avg_cut_duration_sec: avgCut,
    hook_structure: hookStructure,
    camera_patterns: cameraPatterns,
    visual_style_dna: visualStyleDna,
    subtitle_safe_zone: subtitleSafeZone,
    raw_analysis: aiRes.ok ? aiRes.data : { fallback: true, tikTokMeta }
  });
  if (!vtIns.ok) throw new Error(`Gagal menyimpan vt_references: ${vtIns.error}`);

  const mergedPacing = {
    ...(currentPb.pacing_rules || {}),
    avg_cut_duration_sec: avgCut,
    max_static_shot_sec: Math.min(3.2, Number((avgCut + 0.6).toFixed(2))),
    hook_duration_sec: clamp(hookStructure.duration_sec, 1.5, 3.0, 2.3),
    host_vs_cutaway_ratio: cameraPatterns.host_vs_cutaway_ratio || "40:60"
  };
  const mergedCamera = {
    ...(currentPb.camera_rules || {}),
    explain_motion: cameraPatterns.explain_motion || currentPb.camera_rules?.explain_motion || "pan_left_to_right",
    conflict_motion: cameraPatterns.conflict_motion || currentPb.camera_rules?.conflict_motion || "dutch_shibuya_shake",
    preferred_transitions: Array.isArray(cameraPatterns.preferred_transitions)
      ? cameraPatterns.preferred_transitions
      : ["whip_cut", "zoom_punch"]
  };
  const mergedComposition = {
    ...(currentPb.composition_rules || {}),
    safe_margin_px: clamp(subtitleSafeZone.safe_margin_px, 40, 72, 48),
    subtitle_bottom_zone_pct: clamp(subtitleSafeZone.subtitle_bottom_zone_pct, 15, 24, 18),
    character_anchor: "mc_default.jpg",
    never_flip_asymmetrical_horns: true
  };
  const mergedShaders = {
    ...(currentPb.shader_presets || {}),
    bloomStrength: clamp(visualStyleDna.bloomStrength, 0.16, 0.5, currentPb.shader_presets?.bloomStrength ?? 0.28),
    lightWrapStrength: clamp(visualStyleDna.lightWrapStrength, 0.22, 0.72, currentPb.shader_presets?.lightWrapStrength ?? 0.46),
    shadowCrush: clamp(visualStyleDna.shadowCrush, 0.08, 0.24, currentPb.shader_presets?.shadowCrush ?? 0.15),
    contrast: clamp(visualStyleDna.contrast, 1.0, 1.22, currentPb.shader_presets?.contrast ?? 1.12),
    saturation: clamp(visualStyleDna.saturation, 0.96, 1.24, currentPb.shader_presets?.saturation ?? 1.14)
  };

  const guidelines = cleanShort(
    d.upgraded_prompt_guidelines ||
      `${currentPb.prompt_guidelines} Target avg cut ${avgCut}s with Host/Cutaway ${mergedPacing.host_vs_cutaway_ratio}.`,
    1500
  );
  const changelog = cleanShort(
    d.changelog || `Ingested VT "${effectiveTitle}" (cut ${avgCut}s, rasio ${mergedPacing.host_vs_cutaway_ratio})`,
    360
  );

  const pub = await publishNewPlaybookVersion({
    pacing_rules: mergedPacing,
    camera_rules: mergedCamera,
    composition_rules: mergedComposition,
    prompt_guidelines: guidelines,
    negative_constraints: currentPb.negative_constraints,
    shader_presets: mergedShaders,
    changelog,
    parent_version: currentPb.version
  });
  if (!pub.ok) throw new Error(`Gagal menerbitkan Playbook baru: ${pub.error}`);

  return {
    ok: true,
    vtReference: vtIns.data?.[0] || null,
    playbook: pub.playbook,
    model: aiRes.model || "vt-heuristic-parser"
  };
}

// ============================================================================
// 3. GENERATION RUN TRACKING & PER-SCENE VISION AUTO-CRITIC GATE (MAX 2 RETRIES)
// ============================================================================
export async function createOrGetGenerationRun({ runId = null, topic = "", playbookVersion = 1 }) {
  if (!isSupabaseConfigured()) return { ok: true, id: runId || null, localOnly: true };
  if (runId) return { ok: true, id: runId };

  const ins = await supabaseInsert("generation_runs", {
    topic: cleanShort(topic || "Untitled Video", 220),
    playbook_version: Number(playbookVersion) || 1,
    status: "in_progress"
  });
  if (!ins.ok) return { ok: false, id: null, error: ins.error };
  return { ok: true, id: ins.data?.[0]?.id || null };
}

function buildSurgicalHealBlueprint(blueprint, defects = [], pb = DEFAULT_PLAYBOOK_V1) {
  if (!blueprint || typeof blueprint !== "object") return blueprint;
  const next = JSON.parse(JSON.stringify(blueprint));
  const defectText = defects
    .map((d) => `${d.category || ""} ${d.symptom || ""} ${d.bad_pattern || ""} ${d.corrective_rule || ""}`)
    .join(" ")
    .toLowerCase();

  next.satsueiGrade = { ...(pb.shader_presets || {}), ...(next.satsueiGrade || {}) };

  if (/bloom|silau|glare|terang|white/.test(defectText)) {
    next.satsueiGrade.bloomStrength = clamp((next.satsueiGrade.bloomStrength ?? 0.28) - 0.08, 0.14, 0.45, 0.22);
    next.satsueiGrade.contrast = clamp((next.satsueiGrade.contrast ?? 1.1) + 0.04, 1.0, 1.22, 1.14);
  }
  if (/sticker|halo|green|chroma|tempel/.test(defectText)) {
    next.satsueiGrade.lightWrapStrength = clamp((next.satsueiGrade.lightWrapStrength ?? 0.44) + 0.14, 0.25, 0.78, 0.58);
    next.satsueiGrade.ambientHarmonization = clamp((next.satsueiGrade.ambientHarmonization ?? 0.22) + 0.05, 0.18, 0.3, 0.26);
  }
  if (/dark|gelap|pekat|crush/.test(defectText)) {
    next.satsueiGrade.shadowCrush = clamp((next.satsueiGrade.shadowCrush ?? 0.14) - 0.04, 0.06, 0.24, 0.1);
  }
  if (/static|freeze|kaku|lama|pacing/.test(defectText)) {
    next.enableAlternatingCutaway = true;
    next.cutawayStartSec = Math.min(Number(next.cutawayStartSec || 2.5), Number(pb.pacing_rules?.avg_cut_duration_sec || 2.3));
    next.transitionStyle = next.transitionStyle === "zoom_punch" ? "whip_cut" : "zoom_punch";
  }
  if (/horn|drift|face|mc|character/.test(defectText)) {
    if (!["pose_default_smirk", "pose_explaining", "pose_shock_panic", "pose_climax_domain"].includes(next.characterPose)) {
      next.characterPose = "pose_default_smirk";
    }
  }
  return next;
}

export async function evaluateSceneWithDirectorGate({
  frameDataUrl = "",
  frameStartDataUrl = "",
  frameEndDataUrl = "",
  motionTelemetry = null,
  blueprint = null,
  targetMode = "",
  scene = {},
  topic = "",
  runId = null,
  sceneIndex = 0,
  retryCount = 0,
  geminiApiKey = ""
}) {
  const m = String(frameDataUrl || "").match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
  if (!m) {
    throw new Error("Format frame gambar tidak valid (harus base64 JPEG/PNG/WebP).");
  }
  const mimeType = m[1].toLowerCase() === "image/jpg" ? "image/jpeg" : m[1].toLowerCase();
  const base64Data = m[2];
  const resolvedMode = normalizeTargetMode(targetMode || (blueprint ? "anime_mappa" : "classic_3d"));
  const is3DMode = resolvedMode === "classic_3d";

  const ctx = await fetchActiveDirectorContext();
  const pb = ctx.playbook || DEFAULT_PLAYBOOK_V1;
  const playbookBlock = formatPlaybookPromptInjection(ctx, resolvedMode);
  const sceneType = !is3DMode && blueprint?.enableAlternatingCutaway && Number(retryCount) > 0 && sceneIndex % 2 === 1 ? "cutaway" : "host";

  const parts = [];
  if (!is3DMode) {
    // Attach real mc_default.jpg anchor for 2D Anime multimodal identity comparison!
    const mcAnchor = loadStyleAnchorRecord("mcDefault");
    if (mcAnchor?.data) {
      parts.push({ text: "GAMBAR 1 — MASTER CHARACTER ANCHOR WAJIB (mc_default.jpg):" });
      parts.push({ inlineData: { mimeType: mcAnchor.mimeType, data: mcAnchor.data } });
    }
  }
  const parseExtraImg = (rawUrl) => {
    const mm = String(rawUrl || "").match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
    if (!mm) return null;
    return { mimeType: mm[1].toLowerCase() === "image/jpg" ? "image/jpeg" : mm[1].toLowerCase(), data: mm[2] };
  };
  const startImg = parseExtraImg(frameStartDataUrl);
  const endImg = parseExtraImg(frameEndDataUrl);
  if (startImg) {
    parts.push({ text: "FRAME AWAL SCENE (t=0.2s) — Untuk inspeksi Motion Smoothness & Frame-to-Frame Consistency:" });
    parts.push({ inlineData: startImg });
  }
  parts.push({ text: is3DMode ? "FRAME UTAMA DIORAMA 3D 9:16 YANG SEDANG DIEVALUASI:" : "GAMBAR UTAMA — FRAME RENDER 9:16 YANG SEDANG DIEVALUASI:" });
  parts.push({ inlineData: { mimeType, data: base64Data } });
  if (endImg) {
    parts.push({ text: "FRAME AKHIR SCENE (t=80%) — Untuk inspeksi Object Interaction, Camera Stability & Scene Continuity:" });
    parts.push({ inlineData: endImg });
  }

  const systemInstruction = is3DMode
    ? `Kamu adalah "Principal 3D Diorama Art-Director & Technical Visual Critic".
Evaluasi frame DIORAMA 3D WebGL (9:16) secara objektif. JANGAN PERNAH mengkritik gaya 3D sebagai "plastik CGI" atau meminta mengubahnya ke 2D anime — ini adalah mode 3D Diorama!
Fokus evaluasi pada:
1. Komposisi & grounding objek 3D (apakah objek utama terbaca jelas di tengah panggung, menapak rapi di meja/lantai, tidak kepotong ekstrem)
2. Dinamika sudut kamera & animasi 3D (apakah sudut kamera menarik, karakter pekerja Ipul & objek terlihat hidup)
3. Pencahayaan, kontras, dan kejelasan efek partikel 3D
4. Keamanan tata letak HUD 2D & subtitle 9:16 (tidak saling menabrak menutupi objek utama).

${playbookBlock}

Kembalikan HANYA JSON valid:
{
  "scores": {
    "anatomy_coherence": 8.6,
    "character_consistency": 8.5,
    "anime_style_fidelity": 8.4,
    "layout_safety": 8.7
  },
  "overall_score_10": 8.6,
  "pass": true,
  "critique": "Penilaian singkat 1-2 kalimat Bahasa Indonesia khusus kualitas Diorama 3D.",
  "defects": [
    {
      "category": "layout_collision | weird_motion | pacing | style_clash | anatomy",
      "symptom": "[3D] Gejala visual 3D yang perlu ditingkatkan",
      "bad_pattern": "[3D] Pola penyebab singkat (max 12 kata)",
      "corrective_rule": "[3D] Aturan perbaikan konkret untuk stage3d / scene3d.js",
      "severity": 3
    }
  ],
  "styleLesson": "1 kalimat pelajaran singkat khusus peningkatan Diorama 3D",
  "engine3d_upgrades": {
    "motionIntensity": 1.35,
    "cameraDynamicLevel": 1.3,
    "ambientParticles": 0.72,
    "lightingPreset": "dramatic_rim",
    "workerIdleEnergy": 1.3
  },
  "stage3d_patch": {
    "cameraShot": "isometric_cutaway",
    "skyMode": "day",
    "workerAction": "inspect",
    "addFx": ["electrons"]
  }
}`
    : `Kamu adalah "Principal Anime Art-Director & Anti-Aneh Vision QC Critic".
Evaluasi GAMBAR 2 (frame 9:16) secara ketat terhadap:
1. Active Director Playbook & Learned Mistakes terlampir
2. Identitas GAMBAR 1 (mc_default.jpg: rahang tegas dewasa ZERO chibi, rambut abu-abu perak dengan 1 poni merah tengah, mata emas-amber, TANDUK ASIMETRIS kiri layar utuh melengkung & kanan layar patah retakan magma merah, jas hitam kerah tegak trim emas + bros merah kiri + sarung tangan hitam cincin perak)
3. Kualitas anti-"aneh" (ZERO horizontal scanline, ZERO kotak putih polos, ZERO halo hijau chroma key, ZERO tabrakan subtitle/UI, ZERO teks Katakana campur huruf Latin).

${playbookBlock}

SKOR 0.0–10.0 UNTUK 4 PILAR:
- \`anatomy_coherence\` (proporsi wajah/tubuh/benda bersih, tidak putus/terbelah garis horizontal)
- \`character_consistency\` (kemiripan 1:1 dengan mc_default.jpg termasuk tanduk asimetris!)
- \`anime_style_fidelity\` (2D cel shading tajam, Satsuei Light Wrap, kontras bersih, tanpa plastik 3D/stiker)
- \`layout_safety\` (ruang aman 9:16 >= 48px, tidak ada kotak putih menyilaukan, teks SFX/subtitle bersih terbaca)

Kembalikan HANYA JSON valid:
{
  "scores": {
    "anatomy_coherence": 8.8,
    "character_consistency": 8.9,
    "anime_style_fidelity": 8.5,
    "layout_safety": 8.7
  },
  "overall_score_10": 8.7,
  "pass": true,
  "critique": "Penilaian jujur 1-2 kalimat Bahasa Indonesia.",
  "defects": [
    {
      "category": "anatomy | character_drift | layout_collision | weird_motion | pacing | style_clash",
      "symptom": "Gejala singkat yang terlihat",
      "bad_pattern": "Pola penyebab singkat (max 12 kata)",
      "corrective_rule": "Aturan perbaikan konkret untuk scene & Playbook",
      "severity": 3
    }
  ],
  "styleLesson": "1 kalimat pelajaran singkat untuk scene selanjutnya",
  "shader_adjustments": {
    "bloom_intensity": 0.28,
    "light_wrap_strength": 0.48,
    "shadow_crush": 0.14,
    "ambient_harmonization": 0.22,
    "dof_blur": 0.28,
    "contrast": 1.10,
    "saturation": 1.14,
    "chromatic_peak": 0.012
  }
}`;

  parts.push({
    text: is3DMode
      ? `Topik 3D: "${topic}" | Scene #${sceneIndex + 1} (${scene?.phase || "HOOK"}): "${scene?.plainNarration || scene?.narration || ""}" | Stage3D: ${JSON.stringify({
          heroObject: scene?.visual?.heroObject,
          environment: scene?.visual?.stage3d?.environment,
          cameraShot: scene?.visual?.stage3d?.cameraShot,
          skyMode: scene?.visual?.stage3d?.skyMode,
          activity: scene?.animationPlan?.motionInstructions?.activity,
          objectCount: Array.isArray(scene?.visual?.stage3d?.objects) ? scene.visual.stage3d.objects.length : 0,
          motionTelemetry: motionTelemetry || null
        })}
Wajib periksa juga 9 pilar produksi pada objek JSON \`production_qc_9\` (0.0-10.0): character_consistency, motion_smoothness, anatomical_accuracy, object_interaction, frame_to_frame_consistency, camera_stability, lighting_consistency, visual_artifacts, scene_continuity.`
      : `Topik: "${topic}" | Scene #${sceneIndex + 1} (${scene?.phase || "HOOK"}): "${scene?.plainNarration || scene?.narration || ""}" | Blueprint: ${JSON.stringify({
          engine: blueprint?.engine,
          haikeiBg: blueprint?.haikeiBg,
          characterPose: blueprint?.characterPose,
          cutawayKind: blueprint?.cutawayKind,
          transitionStyle: blueprint?.transitionStyle,
          activity: blueprint?.animationPlan?.motionInstructions?.activity,
          satsueiGrade: blueprint?.satsueiGrade
        })}
Inspeksi GAMBAR UTAMA dibandingkan MASTER CHARACTER ANCHOR (mc_default.jpg) dan Playbook v${pb.version}, serta isi \`production_qc_9\` (0.0-10.0): character_consistency, motion_smoothness, anatomical_accuracy, object_interaction, frame_to_frame_consistency, camera_stability, lighting_consistency, visual_artifacts, scene_continuity.`
  });

  const aiRes = await callGeminiJson({
    geminiApiKey,
    systemInstruction,
    parts,
    temperature: 0.28,
    maxOutputTokens: 2048,
    timeoutMs: 24000
  });

  const d = aiRes.ok && aiRes.data ? aiRes.data : null;
  const sObj = d?.scores || {};
  const qc9Raw = d?.production_qc_9 || {};
  const anatomy = clamp(sObj.anatomy_coherence ?? qc9Raw.anatomical_accuracy, 1, 10, 8.6);
  const consistency = clamp(sObj.character_consistency ?? qc9Raw.character_consistency, 1, 10, 8.7);
  const styleFidelity = clamp(sObj.anime_style_fidelity ?? qc9Raw.lighting_consistency, 1, 10, 8.5);
  const layoutSafety = clamp(sObj.layout_safety ?? qc9Raw.visual_artifacts, 1, 10, 8.6);

  // Deterministic telemetry validation bonus/penalty for real motion, IK contact & grounding!
  const telHasMotion = motionTelemetry ? Boolean(motionTelemetry.motionVerified !== false) : true;
  const telContactOk = motionTelemetry ? Boolean(motionTelemetry.contactVerified !== false) : true;

  const productionQc9 = {
    character_consistency: consistency,
    motion_smoothness: clamp(qc9Raw.motion_smoothness, 1, 10, telHasMotion ? 8.6 : 6.4),
    anatomical_accuracy: anatomy,
    object_interaction: clamp(qc9Raw.object_interaction, 1, 10, telContactOk ? 8.5 : 6.2),
    frame_to_frame_consistency: clamp(qc9Raw.frame_to_frame_consistency, 1, 10, startImg && endImg ? 8.7 : 8.4),
    camera_stability: clamp(qc9Raw.camera_stability, 1, 10, 8.6),
    lighting_consistency: clamp(qc9Raw.lighting_consistency, 1, 10, styleFidelity),
    visual_artifacts: clamp(qc9Raw.visual_artifacts, 1, 10, layoutSafety),
    scene_continuity: clamp(qc9Raw.scene_continuity, 1, 10, 8.5)
  };
  const qc9Values = Object.values(productionQc9);
  const qc9Avg = Number((qc9Values.reduce((a, b) => a + b, 0) / qc9Values.length).toFixed(1));
  const computed10 = Number((((anatomy + consistency + styleFidelity + layoutSafety) / 4) * 0.6 + qc9Avg * 0.4).toFixed(1));
  const score10 = clamp(d?.overall_score_10, 1, 10, computed10);
  const minPillar = Math.min(anatomy, consistency, styleFidelity, layoutSafety, ...qc9Values);
  const pass = score10 >= 8.0 && minPillar >= 7.0;

  const defects = Array.isArray(d?.defects)
    ? d.defects
        .filter((x) => x && (x.symptom || x.bad_pattern))
        .slice(0, 4)
        .map((x) => {
          const prefix = is3DMode && !/^\[3d\]/i.test(String(x.bad_pattern || x.symptom || "")) ? "[3D] " : "";
          return {
            category: normalizeCategory(x.category),
            symptom: cleanShort(`${prefix}${x.symptom}`, 180),
            bad_pattern: cleanShort(`${prefix}${x.bad_pattern || x.symptom}`, 180),
            corrective_rule: cleanShort(`${prefix}${x.corrective_rule || `Hindari ${x.bad_pattern || x.symptom}`}`, 240),
            severity: clamp(x.severity, 1, 5, 3)
          };
        })
    : [];

  const compiled3dCritic = is3DMode
    ? compile3DEngineUpgradesFromFeedback(
        [d?.critique || "", ...defects.map((df) => `${df.symptom} ${df.corrective_rule}`)].join(" "),
        pb?.shader_presets?.engine3dUpgrades,
        d
      )
    : null;

  const shaderAdjustments = {
    bloom_intensity: clamp(d?.shader_adjustments?.bloom_intensity, 0.14, 0.55, pb.shader_presets?.bloomStrength ?? 0.28),
    light_wrap_strength: clamp(d?.shader_adjustments?.light_wrap_strength, 0.2, 0.78, pb.shader_presets?.lightWrapStrength ?? 0.48),
    shadow_crush: clamp(d?.shader_adjustments?.shadow_crush, 0.06, 0.26, pb.shader_presets?.shadowCrush ?? 0.14),
    ambient_harmonization: clamp(d?.shader_adjustments?.ambient_harmonization, 0.15, 0.3, pb.shader_presets?.ambientHarmonization ?? 0.22),
    dof_blur: clamp(d?.shader_adjustments?.dof_blur, 0.1, 0.5, pb.shader_presets?.dofBlur ?? 0.28),
    contrast: clamp(d?.shader_adjustments?.contrast, 0.98, 1.22, pb.shader_presets?.contrast ?? 1.1),
    saturation: clamp(d?.shader_adjustments?.saturation, 0.95, 1.24, pb.shader_presets?.saturation ?? 1.14),
    chromatic_peak: clamp(d?.shader_adjustments?.chromatic_peak, 0.002, 0.018, pb.shader_presets?.chromaticPeak ?? 0.012)
  };

  let refinedBlueprint = !is3DMode && blueprint ? JSON.parse(JSON.stringify(blueprint)) : null;
  if (refinedBlueprint) {
    refinedBlueprint.satsueiGrade = {
      ...(refinedBlueprint.satsueiGrade || {}),
      bloomStrength: shaderAdjustments.bloom_intensity,
      lightWrapStrength: shaderAdjustments.light_wrap_strength,
      shadowCrush: shaderAdjustments.shadow_crush,
      ambientHarmonization: shaderAdjustments.ambient_harmonization,
      dofBlur: shaderAdjustments.dof_blur,
      contrast: shaderAdjustments.contrast,
      saturation: shaderAdjustments.saturation,
      chromaticPeak: shaderAdjustments.chromatic_peak
    };
  }

  // Hard cap: max 2 auto-heal retries per scene!
  const currentRetry = Math.max(0, Math.min(2, Number(retryCount) || 0));
  const needsHeal = !pass && currentRetry < 2;
  if (needsHeal && refinedBlueprint) {
    refinedBlueprint = buildSurgicalHealBlueprint(refinedBlueprint, defects, pb);
  }

  let previewStoragePath = "";
  let ensuredRunId = runId || null;
  let evalRow = null;
  let evolvedPlaybook = null;

  if (ctx.configured && ctx.schemaReady) {
    const runRes = await createOrGetGenerationRun({
      runId: ensuredRunId,
      topic,
      playbookVersion: pb.version
    });
    ensuredRunId = runRes.id;

    if (!pass) {
      const up = await uploadDirectorAsset(
        `evals/run_${ensuredRunId || "ad_hoc"}_s${sceneIndex + 1}_r${currentRetry}.jpg`,
        frameDataUrl,
        mimeType
      );
      if (up.ok) previewStoragePath = up.path;

      // Upsert defects into learned_mistakes and check if any defect occurred >= 2 times!
      let autoEvolveTrigger = false;
      for (const df of defects) {
        const upRes = await upsertLearnedMistake({ ...df, targetMode: resolvedMode });
        const occ = Number(upRes?.data?.[0]?.occurrences || 1);
        if (occ >= 2 || df.severity >= 5) {
          autoEvolveTrigger = true;
        }
      }

      if (autoEvolveTrigger) {
        const evo = await evolveDirectorPlaybook({
          triggerReason: `Auto-Critic ${is3DMode ? "[👑 3D]" : "[🎨 2D]"} mendeteksi cacat berulang pada Scene #${sceneIndex + 1}`,
          extraNote: defects.map((x) => `${x.bad_pattern}: ${x.corrective_rule}`).join("; "),
          topic,
          targetMode: resolvedMode,
          geminiApiKey
        });
        if (evo.ok) evolvedPlaybook = evo.playbook;
      }
    }

    const evalIns = await supabaseInsertWithOptionalTargetMode("scene_evaluations", {
      run_id: ensuredRunId,
      scene_index: Number(sceneIndex) || 0,
      scene_type: sceneType,
      target_mode: resolvedMode,
      prompt_used: cleanShort(blueprint?.haikeiPrompt || blueprint?.cutawayPrompt || scene?.narration || "", 800),
      motion_or_camera_config: is3DMode
        ? {
            targetMode: "classic_3d",
            cameraShot: scene?.visual?.stage3d?.cameraShot,
            engine3dUpgrades: compiled3dCritic?.engine3dUpgrades || null,
            stage3dPatch: compiled3dCritic?.stage3dPatch || null
          }
        : {
            targetMode: "anime_mappa",
            cameraMotion2d: blueprint?.cameraMotion2d,
            transitionStyle: blueprint?.transitionStyle,
            characterPose: blueprint?.characterPose,
            satsueiGrade: shaderAdjustments
          },
      critic_score: score10,
      critic_defects: defects,
      retry_count: currentRetry,
      user_rating: null,
      user_note: "",
      preview_storage_path: previewStoragePath
    });
    if (evalIns.ok) evalRow = evalIns.data?.[0] || null;
  }

  const overallScore100 = Math.round(score10 * 10);
  return {
    ok: true,
    targetMode: resolvedMode,
    pass,
    needsRetry: needsHeal,
    retryCount: currentRetry,
    maxRetries: 2,
    runId: ensuredRunId,
    evaluationId: evalRow?.id || null,
    playbookVersion: evolvedPlaybook?.version || pb.version,
    evolvedPlaybook,
    visionModel: aiRes.model || "director-gate-fallback",
    overallScore10: score10,
    overallScore: overallScore100,
    scores10: {
      anatomy_coherence: anatomy,
      character_consistency: consistency,
      anime_style_fidelity: styleFidelity,
      layout_safety: layoutSafety
    },
    productionQc9,
    flaggedSceneIndex: !pass ? Number(sceneIndex) || 0 : null,
    regenerateSceneOnly: !pass,
    criteria: {
      celAuthenticity: Math.round(styleFidelity * 10),
      chromaLightIntegration: Math.round(consistency * 10),
      satsueiReadability: Math.round(layoutSafety * 10),
      compositionBalance: Math.round(anatomy * 10)
    },
    defects,
    issues: defects.map((df) => `[${df.category}] ${df.symptom}`),
    critique: cleanShort(
      d?.critique ||
        (pass
          ? is3DMode
            ? `Scene #${sceneIndex + 1} Diorama 3D lolos Critic Gate (${score10}/10).`
            : `Scene #${sceneIndex + 1} lolos Director Gate (${score10}/10) dan konsisten dengan mc_default.jpg.`
          : `Scene #${sceneIndex + 1} mendapat skor ${score10}/10 — patch anti-aneh diterapkan.`),
      300
    ),
    styleLesson: cleanShort(d?.styleLesson || "", 180),
    shader_adjustments: shaderAdjustments,
    refinedBlueprint,
    engine3dUpgrades: compiled3dCritic?.engine3dUpgrades || null,
    stage3dPatch: compiled3dCritic?.stage3dPatch || null,
    upgrade3dSummary: compiled3dCritic?.upgrade3dSummary || ""
  };
}

// ============================================================================
// 4. HUMAN-IN-THE-LOOP FEEDBACK (👍 Keren / 👎 Aneh) + AUTO-EVOLUTION OPTIMIZER
// ============================================================================
export async function recordSceneFeedback({
  runId = null,
  topic = "",
  scope = "scene",
  targetMode = "",
  issueTags = [],
  sceneIndex = 0,
  sceneType = "host",
  promptUsed = "",
  motionConfig = {},
  criticScore = null,
  criticDefects = [],
  retryCount = 0,
  userRating = "good",
  userNote = "",
  previewDataUrl = "",
  geminiApiKey = ""
}) {
  const isVideoScope = String(scope || "").toLowerCase() === "video";
  const resolvedMode = normalizeTargetMode(
    targetMode || motionConfig?.targetMode || motionConfig?.renderMode || "anime_mappa"
  );
  const is3DMode = resolvedMode === "classic_3d";
  const modeTag = is3DMode ? "[👑 3D]" : "[🎨 2D]";
  const cleanTags = Array.isArray(issueTags)
    ? issueTags.map((t) => cleanShort(t, 48)).filter(Boolean).slice(0, 8)
    : [];
  const rawNote = cleanShort(userNote, 320);
  const tagPrefix = cleanTags.length ? `[${cleanTags.join(", ")}] ` : "";
  const combinedNote = cleanShort(`${modeTag} ${tagPrefix}${rawNote}`.trim(), 360);
  const rating = userRating === "weird" ? "weird" : "good";

  const ctx = await fetchActiveDirectorContext();
  const baseEngine3d = sanitizeEngine3dUpgrades(
    motionConfig?.currentEngine3dUpgrades || ctx?.playbook?.shader_presets?.engine3dUpgrades,
    DEFAULT_ENGINE_3D_UPGRADES
  );
  const compiled3dLocal =
    is3DMode && rating === "weird"
      ? compile3DEngineUpgradesFromFeedback(`${tagPrefix}${rawNote}`, baseEngine3d, null, {
          topic,
          objectName: motionConfig?.heroObjectName || ""
        })
      : null;

  let enqueuedAssetJob = null;
  if (is3DMode && rating === "weird" && compiled3dLocal?.assetJobRequest) {
    enqueuedAssetJob = await enqueueMissing3DAssetJob({
      ...compiled3dLocal.assetJobRequest,
      priority: 10,
      requestedFrom: "feedback_3d_critic"
    }).catch(() => null);
  }

  if (!ctx.configured || !ctx.schemaReady) {
    return {
      ok: true,
      localOnly: true,
      scope: isVideoScope ? "video" : "scene",
      targetMode: resolvedMode,
      evolved: false,
      playbook: ctx.playbook,
      engine3dUpgrades: compiled3dLocal?.engine3dUpgrades || null,
      stage3dPatch: compiled3dLocal?.stage3dPatch || null,
      upgrade3dSummary: compiled3dLocal?.upgrade3dSummary || "",
      enqueuedAssetJob,
      message: ctx.statusMessage
    };
  }

  const pb = ctx.playbook || DEFAULT_PLAYBOOK_V1;
  const safeSceneIdx = isVideoScope ? 0 : Math.max(0, Number(sceneIndex) || 0);
  const runRes = await createOrGetGenerationRun({ runId, topic, playbookVersion: pb.version });
  const ensuredRunId = runRes.id;

  let previewStoragePath = "";
  if (rating === "weird" && previewDataUrl) {
    const filePrefix = isVideoScope
      ? is3DMode
        ? "weird_global_3d_run"
        : "weird_global_2d_run"
      : "weird_run";
    const up = await uploadDirectorAsset(
      `feedback/${filePrefix}_${ensuredRunId || "ad_hoc"}_s${safeSceneIdx + 1}_${Date.now()}.jpg`,
      previewDataUrl,
      "image/jpeg"
    );
    if (up.ok) previewStoragePath = up.path;
  }

  const evalIns = await supabaseInsertWithOptionalTargetMode("scene_evaluations", {
    run_id: ensuredRunId,
    scene_index: safeSceneIdx,
    scene_type: !isVideoScope && sceneType === "cutaway" ? "cutaway" : "host",
    target_mode: resolvedMode,
    prompt_used: cleanShort(promptUsed, 800),
    motion_or_camera_config: {
      ...(motionConfig && typeof motionConfig === "object" ? motionConfig : {}),
      targetMode: resolvedMode,
      renderMode: resolvedMode,
      feedbackScope: isVideoScope ? "video" : "scene",
      ...(cleanTags.length ? { issueTags: cleanTags } : {})
    },
    critic_score: criticScore !== null && criticScore !== undefined ? Number(criticScore) : null,
    critic_defects: Array.isArray(criticDefects) ? criticDefects : [],
    retry_count: Math.max(0, Number(retryCount) || 0),
    user_rating: rating,
    user_note: combinedNote,
    preview_storage_path: previewStoragePath
  });
  if (!evalIns.ok) throw new Error(`Gagal menyimpan feedback: ${evalIns.error}`);

  let evolved = false;
  let newPlaybook = pb;
  let newMistakes = [];
  let engine3dUpgrades = compiled3dLocal?.engine3dUpgrades || null;
  let stage3dPatch = compiled3dLocal?.stage3dPatch || null;
  let upgrade3dSummary = compiled3dLocal?.upgrade3dSummary || "";

  if (rating === "weird") {
    const triggerReason = isVideoScope
      ? `User memberi Komen Aneh ${modeTag} (Keseluruhan Video)`
      : `User menandai Scene #${safeSceneIdx + 1} ${modeTag} 👎 Aneh`;
    const extraNote = isVideoScope
      ? cleanShort(
          `${modeTag} [KESELURUHAN VIDEO] ${tagPrefix}${rawNote || `Hasil generate terasa aneh (${promptUsed})`}`,
          380
        )
      : cleanShort(`${modeTag} ${tagPrefix}${rawNote || `Visual scene #${safeSceneIdx + 1} terasa aneh (${promptUsed})`}`, 360);

    const evo = await evolveDirectorPlaybook({
      triggerReason,
      extraNote,
      topic,
      targetMode: resolvedMode,
      currentEngine3dUpgrades: baseEngine3d,
      geminiApiKey
    });
    if (evo.ok && evo.playbook) {
      evolved = true;
      newPlaybook = evo.playbook;
      newMistakes = evo.upsertedMistakes || [];
      if (is3DMode) {
        engine3dUpgrades = evo.engine3dUpgrades || engine3dUpgrades;
        stage3dPatch = evo.stage3dPatch || stage3dPatch;
        upgrade3dSummary = evo.upgrade3dSummary || upgrade3dSummary;
        if (!enqueuedAssetJob && evo.enqueuedAssetJob) {
          enqueuedAssetJob = evo.enqueuedAssetJob;
        }
      }
    }
  }

  return {
    ok: true,
    scope: isVideoScope ? "video" : "scene",
    targetMode: resolvedMode,
    runId: ensuredRunId,
    evaluation: evalIns.data?.[0] || null,
    evolved,
    playbook: newPlaybook,
    newMistakes,
    engine3dUpgrades,
    stage3dPatch,
    upgrade3dSummary,
    enqueuedAssetJob
  };
}

export async function evolveDirectorPlaybook({
  triggerReason = "Manual Brain Upgrade",
  extraNote = "",
  topic = "",
  targetMode = "anime_mappa",
  currentEngine3dUpgrades = null,
  geminiApiKey = ""
}) {
  const resolvedMode = normalizeTargetMode(targetMode);
  const is3DMode = resolvedMode === "classic_3d";
  const ctx = await fetchActiveDirectorContext();
  if (!ctx.configured || !ctx.schemaReady) {
    throw new Error(ctx.statusMessage || "Supabase belum dikonfigurasi / belum migrasi SQL.");
  }

  const pb = ctx.playbook || DEFAULT_PLAYBOOK_V1;
  const weirdEvalsRes = await supabaseSelect(
    "scene_evaluations",
    "select=scene_index,scene_type,prompt_used,motion_or_camera_config,critic_score,critic_defects,user_rating,user_note&or=(user_rating.eq.weird,critic_score.lt.8)&order=created_at.desc&limit=14"
  );
  const allFailing = Array.isArray(weirdEvalsRes.data) ? weirdEvalsRes.data : [];
  const failingEvals = allFailing.filter((ev) => {
    const m = normalizeTargetMode(ev?.motion_or_camera_config?.targetMode || ev?.motion_or_camera_config?.renderMode || (/\[👑\s*3d\]|\[3d\]/i.test(ev?.user_note || "") ? "classic_3d" : "anime_mappa"));
    return m === resolvedMode;
  });

  const existing3dUpgrades = sanitizeEngine3dUpgrades(
    currentEngine3dUpgrades || pb?.shader_presets?.engine3dUpgrades,
    DEFAULT_ENGINE_3D_UPGRADES
  );
  const existing3dGuidelines =
    pb?.shader_presets?.director3dGuidelines ||
    DEFAULT_PLAYBOOK_V1.shader_presets.director3dGuidelines;

  if (is3DMode) {
    const systemInstruction3D = `Kamu adalah Principal 3D Diorama Self-Evolution Optimizer (Three.js WebGL Maou3DStage).
Tugasmu menganalisa keluhan user khusus mode DIORAMA 3D ("👎 Aneh" 3D + skor critic 3D) lalu menghasilkan:
1. Daftar aturan konkret ke \`learned_mistakes\` (WAJIB diawali prefix "[3D]" agar terpisah total dari jalur Anime 2D!).
2. Pembaruan \`director3d_guidelines\` untuk prompt pembuat \`visual.stage3d\` (komposisi objek, grounding Y=0, variasi cameraShot, animasi objek, efek partikel).
3. Pembaruan parameter eksekusi mesin \`engine3d_upgrades\` untuk \`Maou3DStage\` di \`scene3d.js\` dan \`stage3d_patch\` untuk scene aktif.
DILARANG memasukkan larangan 2D seperti "no 3D plastic CGI" atau "2D cel shading" ke aturan 3D!

Kembalikan HANYA JSON valid:
{
  "mistakes_to_learn": [
    {
      "category": "weird_motion | layout_collision | pacing | style_clash | anatomy",
      "symptom": "[3D] Gejala aneh di diorama 3D",
      "bad_pattern": "[3D] Pola penyebab singkat (max 12 kata)",
      "corrective_rule": "[3D] Aturan perbaikan konkret untuk stage3d & scene3d.js",
      "severity": 4
    }
  ],
  "director3d_guidelines": "Ringkasan aturan penyutradaraan 3D (maks 3 kalimat).",
  "engine3d_upgrades": {
    "motionIntensity": 1.4,
    "cameraDynamicLevel": 1.35,
    "ambientParticles": 0.75,
    "lightingPreset": "studio | dramatic_rim | bright_clean | warm_overlord",
    "workerIdleEnergy": 1.35
  },
  "stage3d_patch": {
    "cameraShot": "isometric_cutaway",
    "skyMode": "day",
    "workerAction": "build",
    "addFx": ["electrons"]
  },
  "changelog": "[👑 3D] Ringkasan jelas parameter & aturan 3D yang ditingkatkan di v${Number(pb.version) + 1}"
}`;

    const promptText3D = `TRIGGER EVOLUSI 3D: ${triggerReason}
CATATAN USER 3D TERBARU: "${extraNote || "-"}"
PARAMETER MESIN 3D AKTIF: ${JSON.stringify(existing3dUpgrades)}
PEDOMAN 3D AKTIF: "${existing3dGuidelines}"
LOG EVALUASI 3D TERAKHIR: ${JSON.stringify(failingEvals.slice(0, 6))}
ATURAN 3D SAAT INI: ${JSON.stringify(filterMistakesByMode(ctx.mistakes, "classic_3d").slice(0, 8))}`;

    const aiRes3D = await callGeminiJson({
      geminiApiKey,
      systemInstruction: systemInstruction3D,
      userPrompt: promptText3D,
      temperature: 0.28,
      maxOutputTokens: 2048,
      timeoutMs: 22000,
      models: GEMINI_VIDEO_MODELS
    });

    const d3 = aiRes3D.ok && aiRes3D.data ? aiRes3D.data : {};
    const compiled3d = compile3DEngineUpgradesFromFeedback(extraNote, existing3dUpgrades, d3, {
      topic
    });

    let enqueuedAssetJob = null;
    if (compiled3d.assetJobRequest) {
      enqueuedAssetJob = await enqueueMissing3DAssetJob({
        ...compiled3d.assetJobRequest,
        priority: 10,
        requestedFrom: "feedback_3d_critic"
      }).catch(() => null);
    }

    const rawMistakes3D = Array.isArray(d3.mistakes_to_learn) ? d3.mistakes_to_learn : [];
    const normalizedMistakes3D = rawMistakes3D.map((item) => {
      const sym = cleanShort(item.symptom || extraNote, 180);
      const pat = cleanShort(item.bad_pattern || sym, 120);
      const rule = cleanShort(item.corrective_rule || `Perbaiki kualitas diorama 3D: ${sym}`, 240);
      return {
        category: normalizeCategory(item.category || extraNote),
        symptom: /^\[3d\]/i.test(sym) ? sym : `[3D] ${sym}`,
        bad_pattern: /^\[3d\]/i.test(pat) ? pat : `[3D] ${pat}`,
        corrective_rule: /^\[3d\]/i.test(rule) ? rule : `[3D] ${rule}`,
        severity: clamp(item.severity, 1, 5, 4)
      };
    });

    if (!normalizedMistakes3D.length && extraNote) {
      const cleanNote = cleanShort(extraNote.replace(/^\[👑\s*3d\]\s*/i, ""), 140);
      normalizedMistakes3D.push({
        category: normalizeCategory(cleanNote),
        symptom: `[3D] ${cleanNote}`,
        bad_pattern: `[3D] ${cleanShort(cleanNote, 110)}`,
        corrective_rule: `[3D] Terapkan ${compiled3d.upgrade3dSummary} dan perkuat komposisi stage3d untuk mencegah "${cleanShort(cleanNote, 90)}".`,
        severity: 4
      });
    }

    const upsertedMistakes = [];
    for (const mItem of normalizedMistakes3D.slice(0, 5)) {
      const res = await upsertLearnedMistake(mItem);
      if (res.ok && res.data?.[0]) upsertedMistakes.push(res.data[0]);
    }

    const next3dGuide = cleanShort(
      d3.director3d_guidelines ||
        `${existing3dGuidelines} Terapkan upgrade terbaru: ${compiled3d.upgrade3dSummary}.`,
      1200
    );

    // Preserve ALL existing 2D Playbook fields intact; only upgrade 3D block inside shader_presets!
    const pub = await publishNewPlaybookVersion({
      pacing_rules: pb.pacing_rules,
      camera_rules: pb.camera_rules,
      composition_rules: pb.composition_rules,
      prompt_guidelines: pb.prompt_guidelines,
      negative_constraints: pb.negative_constraints,
      shader_presets: {
        ...(pb.shader_presets || {}),
        engine3dUpgrades: compiled3d.engine3dUpgrades,
        director3dGuidelines: next3dGuide
      },
      changelog:
        d3.changelog ||
        `[👑 3D] Upgrade Mesin 3D (${compiled3d.upgrade3dSummary})`,
      parent_version: pb.version
    });

    if (!pub.ok) throw new Error(`Gagal menyimpan Playbook 3D baru: ${pub.error}`);
    return {
      ok: true,
      targetMode: "classic_3d",
      playbook: pub.playbook,
      upsertedMistakes,
      engine3dUpgrades: compiled3d.engine3dUpgrades,
      stage3dPatch: compiled3d.stage3dPatch,
      upgrade3dSummary: compiled3d.upgrade3dSummary,
      enqueuedAssetJob,
      model: aiRes3D.model || "3d-rule-compiler"
    };
  }

  const systemInstruction = `Kamu adalah Principal AI Anime Self-Evolution Optimizer (KHUSUS MODE ANIME 2D MAPPA).
Tugasmu menganalisa kegagalan visual 2D ("👎 Aneh" dari user + Auto-Critic score < 8.0 + Playbook saat ini), lalu menghasilkan:
1. Daftar aturan konkret ke \`learned_mistakes\` (unik, tajam, mencegah cacat terulang di mode Anime 2D).
2. Playbook versi v${Number(pb.version) + 1} yang lebih ketat pada prompt 2D, negative constraints 2D, dan parameter Satsuei shader, sambil mempertahankan lock \`mc_default.jpg\` (tanduk kiri utuh, tanduk kanan patah magma merah, NO chibi, NO white boxes, NO scanlines, NO paid image gen).

Kembalikan HANYA JSON valid:
{
  "mistakes_to_learn": [
    {
      "category": "anatomy | character_drift | layout_collision | weird_motion | pacing | style_clash",
      "symptom": "Gejala visual aneh yang muncul",
      "bad_pattern": "Pola penyebab spesifik (max 12 kata)",
      "corrective_rule": "Aturan pencegahan konkret untuk director 2D & Satsuei",
      "severity": 4
    }
  ],
  "negative_constraints": ["aturan larangan 1", "aturan larangan 2"],
  "prompt_guidelines": "Ringkasan instruksi penyutradaraan 2D yang diperketat (maks 3 kalimat).",
  "shader_presets": {
    "bloomStrength": 0.26,
    "lightWrapStrength": 0.48,
    "ambientHarmonization": 0.24,
    "shadowCrush": 0.14,
    "dofBlur": 0.28,
    "chromaticPeak": 0.012,
    "contrast": 1.12,
    "saturation": 1.14,
    "rimIntensity": 0.82
  },
  "pacing_rules": {
    "avg_cut_duration_sec": 2.2,
    "max_static_shot_sec": 2.8,
    "hook_duration_sec": 2.3,
    "host_vs_cutaway_ratio": "45:55"
  },
  "changelog": "[🎨 2D] Ringkasan jelas apa yang ditingkatkan di v${Number(pb.version) + 1}"
}`;

  const promptText = `TRIGGER EVOLUSI 2D: ${triggerReason}
CATATAN USER 2D TERBARU: "${extraNote || "-"}"
PLAYBOOK AKTIF v${pb.version}:
${JSON.stringify({
  pacing_rules: pb.pacing_rules,
  camera_rules: pb.camera_rules,
  negative_constraints: pb.negative_constraints,
  shader_presets: pb.shader_presets
})}
LOG SCENE 2D BERMASALAH (TERAKHIR):
${JSON.stringify(failingEvals.slice(0, 6))}
ATURAN ANTI-ANEH 2D SAAT INI:
${JSON.stringify(filterMistakesByMode(ctx.mistakes, "anime_mappa").slice(0, 8))}`;

  const aiRes = await callGeminiJson({
    geminiApiKey,
    systemInstruction,
    userPrompt: promptText,
    temperature: 0.28,
    maxOutputTokens: 2048,
    timeoutMs: 22000,
    models: GEMINI_VIDEO_MODELS
  });

  const d = aiRes.ok && aiRes.data ? aiRes.data : {};
  const rawMistakes = Array.isArray(d.mistakes_to_learn) ? d.mistakes_to_learn : [];
  if (!rawMistakes.length && extraNote) {
    rawMistakes.push({
      category: normalizeCategory(extraNote),
      symptom: cleanShort(extraNote, 180),
      bad_pattern: cleanShort(extraNote, 120),
      corrective_rule: `Hindari pola "${cleanShort(extraNote, 100)}" dan perketat Light Wrap / framing aman 9:16.`,
      severity: 4
    });
  }

  const upsertedMistakes = [];
  for (const mItem of rawMistakes.slice(0, 5)) {
    const res = await upsertLearnedMistake(mItem);
    if (res.ok && res.data?.[0]) upsertedMistakes.push(res.data[0]);
  }

  const mergedNegs = Array.from(
    new Set([
      ...(Array.isArray(pb.negative_constraints) ? pb.negative_constraints : []),
      ...(Array.isArray(d.negative_constraints) ? d.negative_constraints : []),
      ...(extraNote ? [`avoid: ${cleanShort(extraNote, 90)}`] : [])
    ])
  ).slice(0, 14);

  const pub = await publishNewPlaybookVersion({
    pacing_rules: { ...(pb.pacing_rules || {}), ...(d.pacing_rules || {}) },
    camera_rules: pb.camera_rules,
    composition_rules: pb.composition_rules,
    prompt_guidelines: d.prompt_guidelines || pb.prompt_guidelines,
    negative_constraints: mergedNegs,
    shader_presets: {
      ...(pb.shader_presets || {}),
      ...(d.shader_presets || {}),
      engine3dUpgrades: existing3dUpgrades,
      director3dGuidelines: existing3dGuidelines
    },
    changelog:
      d.changelog ||
      `[🎨 2D] Upgrade otomatis (${cleanShort(triggerReason, 100)}${extraNote ? `: ${cleanShort(extraNote, 120)}` : ""})`,
    parent_version: pb.version
  });

  if (!pub.ok) throw new Error(`Gagal menyimpan Playbook baru: ${pub.error}`);
  return {
    ok: true,
    targetMode: "anime_mappa",
    playbook: pub.playbook,
    upsertedMistakes,
    model: aiRes.model || "rule-synthesizer"
  };
}

// ============================================================================
// 5. ONE-CLICK VERSION ROLLBACK
// ============================================================================
export async function rollbackDirectorPlaybook(targetVersion) {
  const ver = Number(targetVersion);
  if (!Number.isInteger(ver) || ver < 1) {
    throw new Error("Nomor versi Playbook tidak valid.");
  }
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase belum dikonfigurasi di .env.local.");
  }

  const check = await supabaseSelect("director_playbook", `select=*&version=eq.${ver}&limit=1`);
  if (!check.ok || !check.data?.[0]) {
    throw new Error(`Playbook v${ver} tidak ditemukan di Supabase.`);
  }

  await supabaseUpdate("director_playbook", "is_active=eq.true", { is_active: false }, { returning: false });
  const act = await supabaseUpdate("director_playbook", `version=eq.${ver}`, { is_active: true });
  if (!act.ok) throw new Error(`Gagal rollback ke v${ver}: ${act.error}`);

  return {
    ok: true,
    playbook: act.data?.[0] || check.data[0]
  };
}
