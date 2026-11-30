import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const OUT_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "maouedu-phase2a-verify-"));

function resolveChromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error("Chrome executable not found. Set CHROME_PATH environment variable.");
}

// Start with Supabase disabled for deterministic local/fallback assertions
process.env.SUPABASE_URL = "placeholder_disabled";
process.env.SUPABASE_SECRET_KEY = "placeholder_disabled";
process.env.APP_ACCESS_PIN = "";
process.env.VERCEL = "";

const assets3dMod = await import(pathToFileURL(path.join(ROOT, "lib/supabase/assets-3d.js")).href);
const assetsApiMod = await import(pathToFileURL(path.join(ROOT, "api/assets-3d/index.js")).href);
const maouMod = await import(pathToFileURL(path.join(ROOT, "lib/maou-engine.js")).href);
const directorMod = await import(pathToFileURL(path.join(ROOT, "lib/video-ai/director-brain.js")).href);

const {
  BUILTIN_CC0_GLB_CATALOG,
  STANDARD_3D_STYLE_GUIDE,
  fetchActive3DAssetCatalog,
  enqueueMissing3DAssetJob,
  getLocal3DAssetJobsSnapshot,
  resetLocal3DAssetQueuesForTest,
  slugifyAssetName
} = assets3dMod;

const {
  build3DCatalogPromptSection,
  generateScriptFromPrompt,
  queueMissingHeroAssetsFromScript
} = maouMod;

const {
  compile3DEngineUpgradesFromFeedback,
  recordSceneFeedback
} = directorMod;

try {
  // ============================================================================
  // SUITE A: Validate Supabase Migration SQL (002_asset_3d_catalog.sql)
  // ============================================================================
  const sqlPath = path.join(ROOT, "supabase/migrations/002_asset_3d_catalog.sql");
  assert.ok(fs.existsSync(sqlPath), "supabase/migrations/002_asset_3d_catalog.sql must exist");
  const sql = fs.readFileSync(sqlPath, "utf-8");

  for (const requiredFragment of [
    "create table if not exists public.asset_3d_catalog",
    "slug text not null unique",
    "tags text[]",
    "glb_url text not null",
    "target_size numeric",
    "default_motion text",
    "source_quality text",
    "create table if not exists public.asset_3d_jobs",
    "object_name text not null",
    "visual_prompt text not null",
    "style_guide text",
    "priority integer",
    "requested_from text",
    "alter table if exists public.scene_evaluations",
    "add column if not exists target_mode text",
    "alter table if exists public.learned_mistakes",
    "enable row level security",
    "insert into storage.buckets",
    "'assets-3d'"
  ]) {
    assert.ok(
      sql.toLowerCase().includes(requiredFragment.toLowerCase()),
      `Migration SQL missing required fragment: ${requiredFragment}`
    );
  }
  console.log("✅ [PASS Suite A] supabase/migrations/002_asset_3d_catalog.sql schema, target_mode, RLS & assets-3d bucket verified");

  // ============================================================================
  // SUITE B: Asset Catalog Fallback, DB Merge, API Route & Anti-Duplicate Queue
  // ============================================================================
  resetLocal3DAssetQueuesForTest();

  // B1: Safe fallback to built-in CC0 seed when Supabase is unconfigured
  const fallbackCat = await fetchActive3DAssetCatalog();
  assert.equal(fallbackCat.ok, true);
  assert.equal(fallbackCat.source, "cc0_seed_fallback");
  assert.ok(fallbackCat.assets.length >= BUILTIN_CC0_GLB_CATALOG.length, "Must expose built-in CC0 .glb seeds");
  assert.ok(fallbackCat.assets.every((a) => /^https:\/\/.+\.glb$/i.test(a.glb_url)), "Every seed must have valid .glb URL");
  console.log(`✅ [PASS Suite B1] fetchActive3DAssetCatalog() safe CC0 fallback (${fallbackCat.assets.length} seeds)`);

  // B2: Mocked Supabase DB merge (DB overrides same slug & PGRST205 unmigrated table falls back safely)
  const origFetch = globalThis.fetch;
  try {
    process.env.SUPABASE_URL = "https://mockproject.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "sb_secret_mock_phase2a_key";

    // Simulate unmigrated table (PGRST205)
    globalThis.fetch = async (url) => {
      if (String(url).includes("asset_3d_catalog")) {
        return new Response(JSON.stringify({ code: "PGRST205", message: "Could not find the table 'public.asset_3d_catalog'" }), {
          status: 404,
          headers: { "Content-Type": "application/json" }
        });
      }
      return new Response("{}", { status: 404 });
    };
    const missingTblCat = await fetchActive3DAssetCatalog();
    assert.equal(missingTblCat.ok, true, "Missing table must NOT throw");
    assert.equal(missingTblCat.schemaReady, false);
    assert.ok(missingTblCat.assets.length >= BUILTIN_CC0_GLB_CATALOG.length);

    // Simulate migrated table returning a studio_kaggle model
    globalThis.fetch = async (url) => {
      if (String(url).includes("asset_3d_catalog")) {
        return new Response(
          JSON.stringify([
            {
              id: "db-1",
              slug: "motor_listrik_induksi",
              name: "Motor Listrik Induksi Cutaway",
              category: "machine",
              tags: ["motor", "listrik", "induksi", "stator", "rotor"],
              glb_url: "https://mockproject.supabase.co/storage/v1/object/public/assets-3d/motor_listrik_induksi.glb",
              target_size: 1.75,
              default_motion: "spin",
              poly_count: 18500,
              source_quality: "studio_kaggle",
              is_active: true
            }
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("[]", { status: 200, headers: { "Content-Type": "application/json" } });
    };
    const liveCat = await fetchActive3DAssetCatalog();
    assert.equal(liveCat.ok, true);
    assert.equal(liveCat.schemaReady, true);
    assert.equal(liveCat.dbCount, 1);
    assert.equal(liveCat.assets[0].slug, "motor_listrik_induksi");
    console.log("✅ [PASS Suite B2] fetchActive3DAssetCatalog() handles PGRST205 safely & prioritizes studio_kaggle DB assets");
  } finally {
    globalThis.fetch = origFetch;
    process.env.SUPABASE_URL = "placeholder_disabled";
    process.env.SUPABASE_SECRET_KEY = "placeholder_disabled";
  }

  // B3: Anti-duplicate enqueue + Priority upgrade (5 -> 10) + Standard Style Guide
  const j1 = await enqueueMissing3DAssetJob({
    objectName: "Reaktor Fusi Tokamak Mini",
    category: "machine",
    priority: 5,
    requestedFrom: "script_generator"
  });
  assert.equal(j1.ok, true);
  assert.equal(j1.deduplicated, false);
  assert.equal(j1.job.slug, "reaktor_fusi_tokamak_mini");
  assert.equal(j1.job.priority, 5);
  assert.equal(j1.job.style_guide, STANDARD_3D_STYLE_GUIDE);

  const j2 = await enqueueMissing3DAssetJob({
    objectName: "reaktor fusi tokamak mini!!!",
    priority: 5,
    requestedFrom: "script_generator"
  });
  assert.equal(j2.ok, true);
  assert.equal(j2.deduplicated, true, "Second identical slug must be deduplicated");
  assert.equal(j2.upgradedPriority, false);

  const j3 = await enqueueMissing3DAssetJob({
    objectName: "Reaktor Fusi Tokamak Mini",
    priority: 10,
    requestedFrom: "feedback_3d_critic"
  });
  assert.equal(j3.ok, true);
  assert.equal(j3.deduplicated, true, "Higher priority request for existing slug must update without duplicating");
  assert.equal(j3.upgradedPriority, true);
  assert.equal(j3.job.priority, 10);

  const snapAfterB3 = getLocal3DAssetJobsSnapshot();
  assert.equal(
    snapAfterB3.filter((x) => x.slug === "reaktor_fusi_tokamak_mini").length,
    1,
    "Must have exactly 1 job row for reaktor_fusi_tokamak_mini"
  );
  console.log("✅ [PASS Suite B3] enqueueMissing3DAssetJob() anti-duplicate, priority upgrade (5->10) & uniform style_guide verified");

  // B4: Test /api/assets-3d GET & POST route handlers
  const apiGetResp = await assetsApiMod.GET(new Request("http://localhost/api/assets-3d?includeJobs=1"));
  const apiGetJson = await apiGetResp.json();
  assert.equal(apiGetJson.ok, true);
  assert.ok(apiGetJson.assets.length >= BUILTIN_CC0_GLB_CATALOG.length);
  assert.ok(apiGetJson.jobs.some((j) => j.slug === "reaktor_fusi_tokamak_mini"));

  const apiPostResp = await assetsApiMod.POST(
    new Request("http://localhost/api/assets-3d", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ objectName: "Mikroskop Elektron 3D", priority: 7 })
    })
  );
  const apiPostJson = await apiPostResp.json();
  assert.equal(apiPostJson.ok, true);
  assert.equal(apiPostJson.job.slug, "mikroskop_elektron_3d");
  console.log("✅ [PASS Suite B4] api/assets-3d/index.js GET & POST handlers verified");

  // ============================================================================
  // SUITE C: maou-engine.js Catalog Injection, glb_model Preservation & Auto-Queue
  // ============================================================================
  resetLocal3DAssetQueuesForTest();
  const customCatalog = [
    {
      slug: "motor_listrik_induksi",
      name: "Motor Listrik Induksi",
      category: "machine",
      tags: ["motor", "listrik", "induksi", "stator"],
      glb_url: "https://example.supabase.co/storage/v1/object/public/assets-3d/motor_listrik_induksi.glb",
      target_size: 1.7,
      default_motion: "spin",
      source_quality: "studio_kaggle",
      is_active: true
    }
  ];
  const promptBlock3D = build3DCatalogPromptSection({
    catalogAssets: customCatalog,
    topic: "Cara kerja motor listrik induksi",
    renderMode: "classic_3d"
  });
  assert.ok(promptBlock3D.includes('kind: "glb_model"'), "3D prompt must instruct LLM to prioritize glb_model");
  assert.ok(promptBlock3D.includes("motor_listrik_induksi.glb"), "3D prompt must inject exact catalog modelUrl");
  assert.ok(promptBlock3D.includes("REKOMENDASI COCOK"), "Matching asset must be highlighted for topic");
  assert.equal(
    build3DCatalogPromptSection({ catalogAssets: customCatalog, topic: "motor listrik", renderMode: "anime_mappa" }),
    "",
    "anime_mappa mode must NOT inject 3D GLB catalog prompt"
  );

  // Mock Gemini LLM call inside generateScriptFromPrompt() to verify prompt injection + sanitization + auto-enqueue
  let capturedSystemInstruction = "";
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes("generativelanguage.googleapis.com")) {
      const payload = JSON.parse(opts?.body || "{}");
      capturedSystemInstruction = payload?.systemInstruction?.parts?.[0]?.text || "";
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      title: "Cara Kerja Reaktor Plasma Mini",
                      topic: "Reaktor Plasma Mini",
                      scenes: [
                        {
                          sceneNumber: 1,
                          phase: "HOOK",
                          componentLabel: "REAKTOR PLASMA MINI",
                          narration: "Liat nih manusia bikin [reaktor plasma] mini pakai botol kaca!",
                          visual: {
                            heroObject: "custom_stage",
                            stage3d: {
                              environment: "wood_desk",
                              cameraShot: "isometric_cutaway",
                              skyMode: "day",
                              objects: [
                                {
                                  kind: "glb_model",
                                  assetSlug: "water_bottle",
                                  modelUrl: BUILTIN_CC0_GLB_CATALOG[1].glb_url,
                                  x: 0,
                                  y: 0.0,
                                  z: 0,
                                  scale: 1.4,
                                  motion: "idle_float"
                                },
                                {
                                  kind: "vector_arrows",
                                  from: [-0.6, 0.5, 0],
                                  to: [0.6, 0.5, 0],
                                  color: "#38bdf8"
                                }
                              ]
                            }
                          }
                        },
                        {
                          sceneNumber: 2,
                          phase: "TAPI",
                          componentLabel: "OVERHEAT PLASMA",
                          narration: "[TAPI] suhunya langsung tembus ribuan derajat!",
                          visual: { heroObject: "custom_stage", stage3d: { environment: "wood_desk", cameraShot: "disaster_shake", objects: [] } }
                        },
                        {
                          sceneNumber: 3,
                          phase: "CLIMAX",
                          componentLabel: "MEDAN MAGNET STABIL",
                          narration: "[SELAMAT!] Medan magnet mengunci plasma tetap aman!",
                          visual: { heroObject: "custom_stage", stage3d: { environment: "wood_desk", cameraShot: "hero_low", objects: [] } }
                        }
                      ]
                    })
                  }
                ]
              }
            }
          ]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    // Stub Wikipedia lookup offline cleanly
    return new Response("{}", { status: 404 });
  };

  try {
    const genRes = await generateScriptFromPrompt({
      prompt: "Cara kerja reaktor plasma mini",
      renderMode: "classic_3d",
      geminiApiKey: "AIzaSyMockPhase2AKey",
      aiProvider: "gemini"
    });
    assert.ok(capturedSystemInstruction.includes("KATALOG ASET 3D .GLB TERVERIFIKASI"), "generateScriptFromPrompt must inject catalog into systemInstruction");
    assert.ok(capturedSystemInstruction.includes("WaterBottle.glb"), "Catalog URLs must appear in LLM systemInstruction");
    assert.equal(genRes.assetCatalogApplied, true);
    const firstObj = genRes.scenes[0].visual.stage3d.objects[0];
    assert.equal(firstObj.kind, "glb_model", "sanitize3dObject must preserve kind=glb_model");
    assert.equal(firstObj.modelUrl, BUILTIN_CC0_GLB_CATALOG[1].glb_url, "sanitize3dObject must preserve modelUrl");
    assert.equal(firstObj.motion, "idle_float", "sanitize3dObject must preserve motion=idle_float");

    // Wait a tick for non-blocking auto-enqueue promise to settle
    await new Promise((r) => setTimeout(r, 40));
    const queuedAfterGen = getLocal3DAssetJobsSnapshot();
    assert.ok(
      queuedAfterGen.some((j) => j.slug === "reaktor_plasma_mini" && j.priority === 5),
      `Missing hero 'reaktor_plasma_mini' must be auto-enqueued non-blocking; got: ${JSON.stringify(queuedAfterGen.map((x) => x.slug))}`
    );

    // Explicitly re-run queueMissingHeroAssetsFromScript -> must deduplicate cleanly
    const secondRun = await queueMissingHeroAssetsFromScript(genRes, BUILTIN_CC0_GLB_CATALOG, "Reaktor Plasma Mini");
    assert.equal(secondRun[0]?.deduplicated, true, "Repeated script auto-queue must NOT duplicate job");
    console.log("✅ [PASS Suite C] maou-engine.js injects .glb catalog, preserves glb_model & auto-enqueues missing hero without duplication");
  } finally {
    globalThis.fetch = origFetch;
  }

  // ============================================================================
  // SUITE D: director-brain.js 3D Shape Critique -> Priority 10 Auto-Queue
  // ============================================================================
  resetLocal3DAssetQueuesForTest();
  const shapeCompiled = compile3DEngineUpgradesFromFeedback(
    "Bentuk turbin uap terlalu kotak dan primitif, kurang detail dan animasi kaku",
    undefined,
    null,
    { topic: "Cara kerja turbin uap mini" }
  );
  assert.ok(shapeCompiled.assetJobRequest, "Shape critique must produce assetJobRequest");
  assert.equal(shapeCompiled.assetJobRequest.priority, 10, "Shape critique job must have priority=10");
  assert.equal(shapeCompiled.assetJobRequest.slug, "turbin_uap");
  assert.equal(shapeCompiled.assetJobRequest.styleGuide, STANDARD_3D_STYLE_GUIDE);
  assert.ok(shapeCompiled.upgrade3dSummary.includes("P10"), "Summary must report P10 3D asset queue");

  const fbP10First = await recordSceneFeedback({
    topic: "Cara kerja turbin uap mini",
    scope: "video",
    targetMode: "classic_3d",
    issueTags: ["Bentuk objek primitif"],
    userRating: "weird",
    userNote: "Bentuk turbin uap masih polos kayak kotak, tolong bikin model detail"
  });
  assert.equal(fbP10First.ok, true);
  assert.ok(fbP10First.enqueuedAssetJob?.ok, "recordSceneFeedback(classic_3d) must auto-enqueue shape critique job");
  assert.equal(fbP10First.enqueuedAssetJob.job.priority, 10);
  assert.equal(fbP10First.enqueuedAssetJob.deduplicated, false);

  const fbP10Second = await recordSceneFeedback({
    topic: "Cara kerja turbin uap mini",
    scope: "video",
    targetMode: "classic_3d",
    userRating: "weird",
    userNote: "Bentuk turbin uap terlalu kotak lagi"
  });
  assert.equal(fbP10Second.enqueuedAssetJob.deduplicated, true, "Repeated 3D shape critique must NOT create duplicate job");
  assert.equal(
    getLocal3DAssetJobsSnapshot().filter((j) => j.slug === "turbin_uap").length,
    1,
    "Must keep strictly 1 unique job row for turbin_uap"
  );
  console.log("✅ [PASS Suite D] director-brain.js converts 3D shape critiques into anti-duplicate Priority 10 asset_3d_jobs");

  // ============================================================================
  // SUITE E: Real Headless Chrome WebGL Check of Standalone 3D Upgrades (scene3d.js)
  // ============================================================================
  const MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".jpg": "image/jpeg",
    ".png": "image/png"
  };

  const INDEX_HTML = fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf-8");
  const IMPORTMAP_TAG = INDEX_HTML.match(/<script type="importmap">[\s\S]*?<\/script>/)[0];

  const VERIFY_HTML = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" />${IMPORTMAP_TAG}</head>
<body style="margin:0;background:#090a0f;">
<script type="module">
async function run() {
  const report = { ok: false, checks: {}, errors: [] };
  try {
    const { Maou3DStage } = await import("/scene3d.js");
    const stage = new Maou3DStage(540, 960);

    // 1. Check 512x512 PBR material sets (wood, metal, ice, stone, plastic)
    const requiredMats = ["wood", "metal", "ice", "stone", "plastic"];
    const pbrSummary = {};
    for (const k of requiredMats) {
      const s = stage.pbrSets?.[k];
      pbrSummary[k] = Boolean(
        s &&
        s.map?.image?.width === 512 && s.map?.image?.height === 512 &&
        s.bumpMap?.image?.width === 512 && s.bumpMap?.image?.height === 512 &&
        s.roughnessMap?.image?.width === 512 && s.roughnessMap?.image?.height === 512
      );
    }
    report.checks.pbr512AllFiveMaterials = requiredMats.every((k) => pbrSummary[k]);
    report.checks.pbrSummary = pbrSummary;

    // 2. Check Expressive Articulated Ipul Rig (face + elbows + contactShadow)
    const wk = stage.worker;
    report.checks.ipulHasExpressiveFace = Boolean(
      wk.leftEye && wk.rightEye && wk.leftEyelid && wk.rightEyelid &&
      wk.leftBrow && wk.rightBrow && wk.mouth && wk.mouthInner && wk.mouthTongue && wk.mouthSmileBar
    );
    report.checks.ipulHasArticulatedElbows = Boolean(
      wk.leftForearm && wk.rightForearm && wk.leftHand && wk.rightHand && wk.chest
    );
    report.checks.ipulHasContactShadow = Boolean(wk.contactShadow?.userData?.isContactShadow);

    // 3. Render custom scene containing LatheGeometry prefabs, extrude_poly, glb_model fallback & PBR materials
    const customScene = {
      sceneNumber: 1,
      phase: "JADI",
      visual: {
        heroObject: "custom_stage",
        workerAction: "build",
        stage3d: {
          environment: "wood_desk",
          cameraShot: "isometric_cutaway",
          skyMode: "day",
          objects: [
            { kind: "cup_mug", x: -0.6, y: 0.25, z: 0, color: "#f8fafc", motion: "idle_float" },
            { kind: "pot_pan", x: 0.55, y: 0.28, z: 0, color: "#94a3b8", motion: "pulse" },
            { kind: "volcano", x: 0, y: 0.62, z: -0.35, radius: 0.6, h: 0.85, motion: "none" },
            { kind: "extrude_poly", x: 0.1, y: 0.35, z: 0.45, color: "#f59e0b", materialType: "metal" },
            { kind: "glb_model", modelUrl: "/nonexistent_fallback_test.glb", x: -0.1, y: 0.0, z: 0.3, scale: 1.1, motion: "idle_float" }
          ]
        }
      }
    };

    // Render silent frame vs active speech frame to test lip-sync, squash-and-stretch, elbow motion & camera sway
    stage.renderFrame(customScene, "Phase2ATest", 1.1, 1.0, 0.0);
    const silentMouthY = wk.mouthInner.scale.y;
    const silentCamPos = stage.camera.position.clone();
    const forearmRotA = wk.rightForearm.rotation.x;
    const hipsScaleYA = wk.hips.scale.y;

    stage.renderFrame(customScene, "Phase2ATest", 1.35, 1.25, 0.88);
    const talkingMouthY = wk.mouthInner.scale.y;
    const movedCamPos = stage.camera.position.clone();
    const forearmRotB = wk.rightForearm.rotation.x;
    const hipsScaleYB = wk.hips.scale.y;

    report.checks.ipulMouthSyncsToVoice = talkingMouthY > silentMouthY + 0.25;
    report.checks.ipulForearmArticulates = Math.abs(forearmRotB - forearmRotA) > 0.02;
    report.checks.ipulSquashStretchActive = Math.abs(hipsScaleYB - hipsScaleYA) > 0.002;
    report.checks.cameraOrganicSwayActive = movedCamPos.distanceTo(silentCamPos) > 0.005;

    // Inspect scene meshes for LatheGeometry, ExtrudeGeometry, PBR bumpMap/roughnessMap, and contact shadows
    let latheCount = 0;
    let extrudeCount = 0;
    let pbrBoundMeshCount = 0;
    let contactShadowCount = 0;
    stage.scene.traverse((obj) => {
      if (obj.userData?.isContactShadow) contactShadowCount++;
      if (!obj.isMesh) return;
      const gType = obj.geometry?.type || "";
      if (gType === "LatheGeometry") latheCount++;
      if (gType === "ExtrudeGeometry") extrudeCount++;
      const mat = obj.material;
      if (mat && mat.bumpMap && mat.roughnessMap) pbrBoundMeshCount++;
    });

    report.checks.latheCount = latheCount;
    report.checks.extrudeCount = extrudeCount;
    report.checks.pbrBoundMeshCount = pbrBoundMeshCount;
    report.checks.contactShadowCount = contactShadowCount;
    report.checks.usesLatheAndExtrude = latheCount >= 3 && extrudeCount >= 1;
    report.checks.meshesBindPbrBumpAndRoughness = pbrBoundMeshCount >= 4;
    report.checks.objectsHaveContactShadows = contactShadowCount >= 6; // Ipul + 5 grounded custom objects

    // Also render curated ice_cream world to verify LatheGeometry bowl/bucket + ice PBR
    const iceScene = {
      sceneNumber: 2,
      phase: "JADI",
      visual: {
        heroObject: "ice_cream",
        workerAction: "stir",
        stage3d: { environment: "kitchen_tile", cameraShot: "hero_low", skyMode: "day", objects: [] }
      }
    };
    stage.renderFrame(iceScene, "Es Krim", 2.0, 0.35, 0.6);
    let iceLatheCount = 0;
    stage.dioramaGroup.traverse((obj) => {
      if (obj.isMesh && obj.geometry?.type === "LatheGeometry") iceLatheCount++;
    });
    report.checks.iceCreamUsesLatheSculpt = iceLatheCount >= 2;

    report.ok = Boolean(
      report.checks.pbr512AllFiveMaterials &&
      report.checks.ipulHasExpressiveFace &&
      report.checks.ipulHasArticulatedElbows &&
      report.checks.ipulHasContactShadow &&
      report.checks.ipulMouthSyncsToVoice &&
      report.checks.ipulForearmArticulates &&
      report.checks.ipulSquashStretchActive &&
      report.checks.cameraOrganicSwayActive &&
      report.checks.usesLatheAndExtrude &&
      report.checks.meshesBindPbrBumpAndRoughness &&
      report.checks.objectsHaveContactShadows &&
      report.checks.iceCreamUsesLatheSculpt
    );
  } catch (err) {
    report.errors.push(err?.stack || String(err));
  }
  await fetch("/report-phase2a", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(report)
  });
}
run();
</script>
</body>
</html>`;

  let resolveReport;
  const reportPromise = new Promise((r) => (resolveReport = r));

  const server = http.createServer(async (req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (urlPath === "/verify-phase2a") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(VERIFY_HTML);
    }
    if (urlPath === "/report-phase2a" && req.method === "POST") {
      const ch = [];
      for await (const c of req) ch.push(c);
      const body = JSON.parse(Buffer.concat(ch).toString("utf-8") || "{}");
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end('{"ok":true}');
      resolveReport(body);
      return;
    }
    const cleanRel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
    const fp = path.join(PUBLIC_DIR, cleanRel);
    if (fp.startsWith(PUBLIC_DIR) && fs.existsSync(fp) && fs.statSync(fp).isFile()) {
      const ext = path.extname(fp).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(fp).pipe(res);
    } else {
      res.writeHead(404);
      res.end("Not found");
    }
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  const chromePath = resolveChromePath();
  const prof = path.join(OUT_DIR, "prof_p2a");
  fs.mkdirSync(prof, { recursive: true });

  const ch = spawn(
    chromePath,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist",
      "--autoplay-policy=no-user-gesture-required",
      "--mute-audio",
      `--user-data-dir=${prof}`,
      "--window-size=1280,960",
      `http://127.0.0.1:${port}/verify-phase2a`
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  try {
    const webglReport = await Promise.race([
      reportPromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error("Phase 2A WebGL verify timeout")), 35000))
    ]);

    console.log(JSON.stringify(webglReport, null, 2));
    assert.equal(webglReport.errors.length, 0, `WebGL errors: ${webglReport.errors.join("; ")}`);
    assert.equal(webglReport.ok, true, "Phase 2A standalone 3D WebGL visual suite must pass");
    console.log("🎉 ALL PHASE 2A STANDALONE 3D VISUAL, CATALOG & AUTO-QUEUE VERIFICATIONS PASSED!");
  } finally {
    ch.kill();
    server.close();
  }
} finally {
  try {
    fs.rmSync(OUT_DIR, { recursive: true, force: true });
  } catch {
    // Ignore locked temp profile files on Windows exit
  }
}
