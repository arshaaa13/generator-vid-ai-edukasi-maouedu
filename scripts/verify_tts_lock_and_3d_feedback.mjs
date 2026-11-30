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
const OUT_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "maouedu-tts-3d-verify-"));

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

// Disable Supabase for isolated unit assertions
process.env.SUPABASE_URL = "placeholder_disabled";
process.env.SUPABASE_SECRET_KEY = "placeholder_disabled";

const {
  synthesizeGeminiFreeVoice,
  resetTtsCooldownsForTest,
  getTrainedVoiceProfile
} = await import(pathToFileURL(path.join(ROOT, "lib/voice-ai/gemini-tts-engine.js")).href);
const {
  build3DDirectorPromptSection,
  synthesizeSpeechStateless
} = await import(pathToFileURL(path.join(ROOT, "lib/maou-engine.js")).href);
const {
  compile3DEngineUpgradesFromFeedback,
  formatPlaybookPromptInjection,
  recordSceneFeedback,
  filterMistakesByMode,
  isMistakeFor3D
} = await import(pathToFileURL(path.join(ROOT, "lib/video-ai/director-brain.js")).href);

function buildToneWavBuffer(durationSec = 0.35, sampleRate = 24000, freqHz = 220) {
  const n = Math.max(1, Math.round(durationSec * sampleRate));
  const dataBytes = n * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < n; i++) {
    const s = Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * 0.25;
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  return buf;
}

const TEST_WAV_BUF = buildToneWavBuffer(0.35, 24000, 120);
const TEST_WAV_B64 = TEST_WAV_BUF.toString("base64");
const TEST_PCM_B64 = TEST_WAV_BUF.subarray(44).toString("base64");

try {
  // ============================================================================
  // SUITE A: Backend TTS Consistency Lock (No Per-Scene Round-Robin Drift)
  // ============================================================================
  resetTtsCooldownsForTest();
  const origFetch = globalThis.fetch;
  const hitGeminiModels = [];
  globalThis.fetch = async (url, opts) => {
    const s = String(url);
    if (s.includes("generativelanguage.googleapis.com")) {
      const m = s.match(/models\/([^:]+):generateContent/);
      if (m) hitGeminiModels.push(m[1]);
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ inlineData: { mimeType: "audio/L16;rate=24000", data: TEST_PCM_B64 } }]
              }
            }
          ]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (s.includes("translate.googleapis.com")) {
      return new Response(TEST_WAV_BUF, { status: 200 });
    }
    return origFetch(url, opts);
  };

  try {
    const phases = ["HOOK", "TAPI", "JADI", "JADI", "CLIMAX"];
    const returnedModels = [];
    for (let i = 0; i < phases.length; i++) {
      const r = await synthesizeSpeechStateless({
        text: `Scene nomor ${i + 1} uji konsistensi narator bariton satu video.`,
        phase: phases[i],
        voiceProvider: "gemini_free",
        voicePreset: "maou_overlord",
        geminiApiKey: "AIzaSyMockConsistencyKey001",
        disableModelRotation: true
      });
      assert.equal(r.provider, "gemini_free");
      returnedModels.push(r.model);
    }
    assert.equal(
      new Set(hitGeminiModels).size,
      1,
      `Expected all 5 scenes to hit 1 deterministic Gemini model (no round-robin), got: ${hitGeminiModels.join(", ")}`
    );
    assert.equal(
      new Set(returnedModels).size,
      1,
      `Expected all 5 scenes to return 1 identical model, got: ${returnedModels.join(", ")}`
    );
    console.log(`✅ [PASS Suite A1] 5/5 scenes locked to single Gemini TTS model (${returnedModels[0]}) with zero round-robin`);

    // Verify lockedProvider shortcuts cleanly without hitting Gemini
    const beforeLen = hitGeminiModels.length;
    const lockedPiper = await synthesizeGeminiFreeVoice({
      text: "Tes provider terkunci piper.",
      geminiApiKey: "AIzaSyMockConsistencyKey001",
      lockedProvider: "piper_neural"
    });
    assert.equal(lockedPiper.provider, "piper_neural_backup");
    assert.equal(hitGeminiModels.length, beforeLen, "lockedProvider=piper_neural must NOT hit Gemini");

    const lockedGtts = await synthesizeGeminiFreeVoice({
      text: "Tes provider terkunci gtts baritone.",
      geminiApiKey: "AIzaSyMockConsistencyKey001",
      lockedProvider: "gtts_baritone"
    });
    assert.equal(lockedGtts.provider, "gtts_baritone");
    assert.equal(hitGeminiModels.length, beforeLen, "lockedProvider=gtts_baritone must NOT hit Gemini");
    console.log("✅ [PASS Suite A2] lockedProvider shortcuts cleanly for piper_neural & gtts_baritone");

    // Verify phaseDirections stay register-consistent
    const prof = getTrainedVoiceProfile();
    for (const ph of ["HOOK", "TAPI", "JADI", "CLIMAX"]) {
      assert.ok(
        /same deep baritone/i.test(prof.presets.maou_overlord.phaseDirections[ph]),
        `maou_overlord phaseDirection ${ph} must reinforce consistent baritone register`
      );
    }
    console.log("✅ [PASS Suite A3] trained-voice-profile phaseDirections reinforced for steady baritone timbre");
  } finally {
    globalThis.fetch = origFetch;
  }

  // ============================================================================
  // SUITE B: Backend 2D vs 3D Feedback Isolation, 3D Compiler & maou-engine Injection
  // ============================================================================
  const compiled3D = compile3DEngineUpgradesFromFeedback(
    "Animasi 3D kaku/statis, kamera membosankan, kurang efek partikel, pencahayaan terlalu gelap"
  );
  assert.ok(compiled3D.engine3dUpgrades.motionIntensity > 1.3, "Expected motionIntensity boost");
  assert.ok(compiled3D.engine3dUpgrades.workerIdleEnergy > 1.3, "Expected workerIdleEnergy boost");
  assert.ok(compiled3D.engine3dUpgrades.cameraDynamicLevel > 1.3, "Expected cameraDynamicLevel boost");
  assert.ok(compiled3D.engine3dUpgrades.ambientParticles >= 0.75, "Expected ambientParticles boost");
  assert.equal(compiled3D.engine3dUpgrades.lightingPreset, "bright_clean");
  assert.ok(compiled3D.stage3dPatch?.cameraShot, "Expected stage3dPatch cameraShot");
  assert.ok(compiled3D.stage3dPatch?.addFx?.length > 0, "Expected stage3dPatch addFx");
  console.log(`✅ [PASS Suite B1] 3D Feedback Compiler produced real executable upgrades: ${compiled3D.upgrade3dSummary}`);

  const fb3D = await recordSceneFeedback({
    topic: "Cara kerja motor listrik",
    scope: "video",
    targetMode: "classic_3d",
    issueTags: ["Animasi 3D kaku/statis", "Kurang efek/partikel 3D"],
    userRating: "weird",
    userNote: "Ipul diam banget dan kamera statis membosankan"
  });
  assert.equal(fb3D.ok, true);
  assert.equal(fb3D.targetMode, "classic_3d");
  assert.ok(fb3D.engine3dUpgrades?.motionIntensity > 1.3);
  assert.ok(fb3D.engine3dUpgrades?.cameraDynamicLevel > 1.3);
  assert.ok(fb3D.upgrade3dSummary.includes("Motion"));
  console.log("✅ [PASS Suite B2] recordSceneFeedback(classic_3d) compiles & returns engine3dUpgrades + stage3dPatch");

  const mixedCtx = {
    playbook: {
      version: 4,
      prompt_guidelines: "2D cel guidelines locked to mc_default.jpg",
      negative_constraints: ["no 3D plastic CGI or chibi drift on Host"],
      shader_presets: {
        bloomStrength: 0.28,
        engine3dUpgrades: compiled3D.engine3dUpgrades,
        director3dGuidelines: "Buat komposisi 3D dinamis dengan grounding kokoh Y=0."
      }
    },
    mistakes: [
      {
        category: "character_drift",
        symptom: "MC jadi chibi di anime 2D",
        bad_pattern: "chibi drift on Host",
        corrective_rule: "Jaga rahang dewasa mc_default.jpg",
        severity: 5,
        occurrences: 2
      },
      {
        category: "weird_motion",
        symptom: "[3D] Animasi diorama kaku dan statis",
        bad_pattern: "[3D] motion=none di semua objek stage3d",
        corrective_rule: "[3D] Wajib beri motion pulse/bob/spin pada objek utama 3D",
        severity: 4,
        occurrences: 2
      }
    ]
  };
  assert.equal(filterMistakesByMode(mixedCtx.mistakes, "anime_mappa").length, 1);
  assert.equal(filterMistakesByMode(mixedCtx.mistakes, "classic_3d").length, 1);
  assert.equal(isMistakeFor3D(mixedCtx.mistakes[1]), true);
  assert.equal(isMistakeFor3D(mixedCtx.mistakes[0]), false);

  const prompt2D = formatPlaybookPromptInjection(mixedCtx, "anime_mappa");
  assert.ok(prompt2D.includes("chibi drift"), "2D prompt must include 2D mistake");
  assert.ok(!prompt2D.includes("motion=none di semua objek stage3d"), "2D prompt must NOT include 3D mistakes");

  const prompt3D = build3DDirectorPromptSection({
    directorContext: mixedCtx,
    styleMemoryHints: ["Hindari pola aneh: [Animasi 3D kaku/statis] kamera membosankan"],
    renderMode: "classic_3d"
  });
  assert.ok(prompt3D.includes("ACTIVE 3D DIORAMA DIRECTOR RULES"), "3D script prompt must include 3D Director Rules");
  assert.ok(prompt3D.includes("motion=none di semua objek stage3d"), "3D script prompt must include 3D learned_mistakes");
  assert.ok(prompt3D.includes("kamera membosankan"), "3D script prompt must include 3D user feedback hints");
  assert.ok(!prompt3D.includes("no 3D plastic CGI"), "3D script prompt must NEVER inject 2D anti-3D constraints");
  assert.ok(!prompt3D.includes("chibi drift"), "3D script prompt must NEVER leak 2D mistakes");
  assert.equal(
    build3DDirectorPromptSection({ directorContext: mixedCtx, styleMemoryHints: ["test"], renderMode: "anime_mappa" }),
    "",
    "build3DDirectorPromptSection must return empty string for anime_mappa mode"
  );
  console.log("✅ [PASS Suite B3] Strict 2D vs 3D prompt isolation verified in director-brain.js & maou-engine.js");

  // ============================================================================
  // SUITE C: Real Browser Chrome E2E (UI 2D/3D Tabs, TTS Fallback Re-Synth & scene3d.js Upgrades)
  // ============================================================================
  const MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".jpg": "image/jpeg",
    ".png": "image/png",
    ".svg": "image/svg+xml"
  };

  const INDEX_HTML = fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf-8");
  const IMPORTMAP_TAG = INDEX_HTML.match(/<script type="importmap">[\s\S]*?<\/script>/)[0];

  const VERIFY_SCENE3D_UPGRADE_HTML = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" />${IMPORTMAP_TAG}</head>
<body style="margin:0;background:#090a0f;">
<script type="module">
async function run() {
  const report = { ok: false, checks: {}, errors: [] };
  try {
    const { Maou3DStage } = await import("/scene3d.js");
    const stage = new Maou3DStage(540, 960);
    const sc = {
      sceneNumber: 1,
      phase: "JADI",
      visual: {
        heroObject: "custom_stage",
        workerAction: "build",
        stage3d: {
          environment: "wood_desk",
          cameraShot: "isometric_cutaway",
          skyMode: "day",
          objects: [{ kind: "box", x: 0, y: 0.4, z: 0, w: 0.8, h: 0.8, d: 0.8, motion: "none" }]
        }
      }
    };

    // Baseline render at 1.0x
    stage.renderFrame(sc, "UpgradeTest", 1.2, 1.0);
    const baseCamX = stage.camera.position.x;
    const baseWorkerY = stage.worker.hips.position.y;
    const baseNodeRotY = stage.customNodes[0].mesh.rotation.y;
    const baseParticlesVisible = stage.ambientParticleItems.filter((it) => it.mesh.visible).length;
    const baseHemi = stage.hemiLight.intensity;
    const baseExposure = stage.renderer.toneMappingExposure;

    // Apply compiled 3D upgrades (motion 1.75x, camera 1.75x, particles 95%, bright_clean, worker 1.7x)
    stage.applyEngineUpgrades({
      motionIntensity: 1.75,
      cameraDynamicLevel: 1.75,
      ambientParticles: 0.95,
      lightingPreset: "bright_clean",
      workerIdleEnergy: 1.7
    });
    const hemiAfterOnce = stage.hemiLight.intensity;
    // Call applyEngineUpgrades a 2nd time to verify lightingPreset is idempotent (no compounding!)
    stage.applyEngineUpgrades({ motionIntensity: 1.75 });
    const hemiAfterTwice = stage.hemiLight.intensity;

    stage.lastCamSceneKey = "";
    stage.renderFrame(sc, "UpgradeTest", 1.2, 1.0);
    const upCamX = stage.camera.position.x;
    const upWorkerY = stage.worker.hips.position.y;
    const upNodeRotY = stage.customNodes[0].mesh.rotation.y;
    const upParticlesVisible = stage.ambientParticleItems.filter((it) => it.mesh.visible).length;
    const upExposure = stage.renderer.toneMappingExposure;

    report.checks = {
      baseParticlesVisible,
      upParticlesVisible,
      particlesIncreased: upParticlesVisible > baseParticlesVisible && upParticlesVisible >= 28,
      cameraMovedMoreDynamically: Math.abs(upCamX - baseCamX) > 0.02,
      workerMovedLivelier: Math.abs(upWorkerY - baseWorkerY) > 0.005,
      staticNodeGainedMicroLife: Math.abs(upNodeRotY - baseNodeRotY) > 0.005,
      brightCleanLiftedExposureAndHemi: upExposure > baseExposure && hemiAfterOnce > baseHemi,
      lightingAdjustmentIdempotent: Math.abs(hemiAfterTwice - hemiAfterOnce) < 0.0001
    };
    report.ok = Object.values(report.checks).every((v) => v === true || typeof v === "number");
  } catch (err) {
    report.errors.push(err?.stack || String(err));
  }
  await fetch("/report-scene3d", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(report)
  });
}
run();
</script>
</body>
</html>`;

  const VERIFY_APP_HARNESS = `
<script>
(() => {
  const report = { ok: false, checks: {}, errors: [] };
  window.alert = (m) => report.errors.push("alert: " + m);
  window.addEventListener("error", (e) => report.errors.push("error: " + (e?.message || e)));
  window.addEventListener("unhandledrejection", (e) => report.errors.push("rejection: " + (e?.reason?.message || e?.reason || e)));

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function waitFor(fn, ms = 20000) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const v = fn();
      if (v) return v;
      await sleep(70);
    }
    throw new Error("waitFor timeout");
  }

  window.addEventListener("load", async () => {
    try {
      await waitFor(() => (document.getElementById("sceneCounterDisplay")?.textContent || "").includes("Menunggu topikmu"), 15000);
      await sleep(150);

      // 1. Verify switching renderMode auto-syncs feedback tab, AND manual click override works
      const tab2d = document.getElementById("feedbackModeTab2d");
      const tab3d = document.getElementById("feedbackModeTab3d");
      const classicRadio = document.querySelector('input[name="renderMode"][value="classic_3d"]');
      classicRadio.checked = true;
      classicRadio.dispatchEvent(new Event("change", { bubbles: true }));
      await sleep(80);
      report.checks.autoSelected3dTab = tab3d.classList.contains("active") && !tab2d.classList.contains("active");

      // Manual click back to 2D tab and submit a 2D comment
      tab2d.click();
      await sleep(50);
      report.checks.manualSwitchTo2dTab = tab2d.classList.contains("active");
      const noteEl = document.getElementById("globalFeedbackNoteInput");
      noteEl.value = "Karakter anime jadi chibi banget";
      document.getElementById("globalRateWeirdBtn").click();
      await waitFor(() => !document.getElementById("globalRateWeirdBtn").disabled, 8000);
      await sleep(100);
      const status2dText = document.getElementById("globalFeedbackStatus")?.textContent || "";
      report.checks.status2dHasBadge = status2dText.includes("[🎨 2D]");

      // Switch to 3D tab and submit a 3D comment (verifies simplePromptInput fallback when currentScript is null)
      tab3d.click();
      await sleep(50);
      noteEl.value = "Animasi 3D kaku/statis dan kamera membosankan serta kurang efek";
      document.getElementById("globalRateWeirdBtn").click();
      await waitFor(() => !document.getElementById("globalRateWeirdBtn").disabled, 8000);
      await sleep(100);
      const status3dText = document.getElementById("globalFeedbackStatus")?.textContent || "";
      report.checks.status3dHasBadgeAndUpgrade =
        status3dText.includes("[👑 3D]") && /motion|kamera|upgrade 3d/i.test(status3dText);

      // Verify separated badge counts & separated localStorage namespaces
      const badgeTxt = document.getElementById("globalFeedbackMemoryBadge")?.textContent || "";
      report.checks.badgeTxt = badgeTxt;
      report.checks.badgeShowsSeparatedCounts = badgeTxt.includes("aturan 2D") && badgeTxt.includes("upgrade 3D");

      const mem2d = JSON.parse(localStorage.getItem("maou_feedback_memory_2d") || "[]");
      const mem3d = JSON.parse(localStorage.getItem("maou_feedback_memory_3d") || "[]");
      const eng3d = JSON.parse(localStorage.getItem("maou_engine_3d_upgrades") || "{}");
      report.checks.mem2dIsolated = mem2d.some((x) => /chibi/i.test(x.lesson)) && !mem2d.some((x) => /kaku/i.test(x.lesson));
      report.checks.mem3dIsolated = mem3d.some((x) => /kaku/i.test(x.lesson)) && !mem3d.some((x) => /chibi/i.test(x.lesson));
      report.checks.engine3dPersisted =
        eng3d.motionIntensity > 1.3 && eng3d.cameraDynamicLevel > 1.3 && eng3d.ambientParticles >= 0.7;

      // 2. Run Auto-Build in classic_3d with 4 scenes where Scene 3 hits mid-video fallback to gtts_baritone
      const autoQc = document.getElementById("toggleAutoVisionQc");
      if (autoQc) autoQc.checked = false;
      const autoExp = document.getElementById("toggleAutoExportMp4");
      if (autoExp) autoExp.checked = false;

      document.getElementById("simplePromptInput").value = "Tes Konsistensi Suara dan 3D Upgrade";
      document.getElementById("autoBuildVideoBtn").click();
      await waitFor(() =>
        (document.getElementById("videoTitleDisplay")?.textContent || "").includes("UJI 4 SCENE") &&
        !document.getElementById("autoBuildVideoBtn").disabled,
        30000
      );
      await sleep(300);

      // Verify all 4 scenes in UI audioStatus show unified locked Baritone after Scene 3 fallback triggered re-synthesis!
      const statuses = [0, 1, 2, 3].map((i) => document.getElementById("audioStatus_" + i)?.textContent || "");
      report.checks.sceneAudioStatuses = statuses;
      report.checks.all4ScenesUnifiedAfterMidVideoFallback = statuses.every((s) => s.includes("Baritone -5.6st"));

      report.ok = Boolean(
        report.checks.autoSelected3dTab &&
        report.checks.manualSwitchTo2dTab &&
        report.checks.status2dHasBadge &&
        report.checks.status3dHasBadgeAndUpgrade &&
        report.checks.badgeShowsSeparatedCounts &&
        report.checks.mem2dIsolated &&
        report.checks.mem3dIsolated &&
        report.checks.engine3dPersisted &&
        report.checks.all4ScenesUnifiedAfterMidVideoFallback &&
        report.errors.length === 0
      );
    } catch (err) {
      report.errors.push(err?.stack || String(err));
    }
    await fetch("/report-app", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(report)
    });
  });
})();
</script>`;

  let resolveS3dReport, resolveAppReport;
  const s3dPromise = new Promise((r) => (resolveS3dReport = r));
  const appPromise = new Promise((r) => (resolveAppReport = r));

  const serverTelemetry = {
    scriptReqBody: null,
    feedbackReqBodies: [],
    ttsCalls: []
  };

  const server = http.createServer(async (req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    const readJson = async () => {
      const ch = [];
      for await (const c of req) ch.push(c);
      return JSON.parse(Buffer.concat(ch).toString("utf-8") || "{}");
    };

    if (urlPath === "/verify-scene3d") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(VERIFY_SCENE3D_UPGRADE_HTML);
    }
    if (urlPath === "/verify-app") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(
        INDEX_HTML.replace(
          '<script type="module" src="/app.js"></script>',
          VERIFY_APP_HARNESS + '\n  <script type="module" src="/app.js"></script>'
        )
      );
    }
    if (urlPath === "/report-scene3d" && req.method === "POST") {
      const body = await readJson();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end('{"ok":true}');
      resolveS3dReport(body);
      return;
    }
    if (urlPath === "/report-app" && req.method === "POST") {
      const body = await readJson();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end('{"ok":true}');
      resolveAppReport(body);
      return;
    }

    if (urlPath === "/api/config") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ ok: true, requiresPin: false, geminiConfigured: true }));
    }
    if (urlPath === "/api/models" || urlPath === "/api/director/playbook") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ ok: true, playbook: { version: 1 }, mistakes: [], history: [{ version: 1, is_active: true }] }));
    }
    if (urlPath === "/api/director/feedback" && req.method === "POST") {
      const body = await readJson();
      serverTelemetry.feedbackReqBodies.push(body);
      const out = await recordSceneFeedback(body);
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(out));
    }
    if (urlPath === "/api/research-and-script" && req.method === "POST") {
      const body = await readJson();
      serverTelemetry.scriptReqBody = body;
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({
        ok: true,
        title: "UJI 4 SCENE KONSISTENSI SUARA",
        topic: body.prompt || "Test",
        aiEngine: "verify-stub",
        research: ["Uji konsistensi suara 4 scene"],
        scenes: [
          { sceneNumber: 1, phase: "HOOK", narration: "Scene satu mulai eksperimen tiga dimensi.", componentLabel: "S1", visual: { heroObject: "custom_stage", stage3d: { environment: "wood_desk", cameraShot: "isometric_cutaway", objects: [{ kind: "box", x: 0, y: 0.4, z: 0 }] } } },
          { sceneNumber: 2, phase: "TAPI", narration: "Scene dua masalah mulai muncul di mesin.", componentLabel: "S2", visual: { heroObject: "custom_stage", stage3d: { environment: "wood_desk", cameraShot: "side_inspection", objects: [{ kind: "box", x: 0, y: 0.4, z: 0 }] } } },
          { sceneNumber: 3, phase: "JADI", narration: "Scene tiga kena simulasi limit dan fallback.", componentLabel: "S3", visual: { heroObject: "custom_stage", stage3d: { environment: "wood_desk", cameraShot: "hero_low", objects: [{ kind: "box", x: 0, y: 0.4, z: 0 }] } } },
          { sceneNumber: 4, phase: "CLIMAX", narration: "Scene empat selamat semua suara kini seragam.", componentLabel: "S4", visual: { heroObject: "custom_stage", stage3d: { environment: "wood_desk", cameraShot: "closeup_hands", objects: [{ kind: "box", x: 0, y: 0.4, z: 0 }] } } }
        ]
      }));
    }
    if (urlPath === "/api/tts" && req.method === "POST") {
      const body = await readJson();
      const callIdx = serverTelemetry.ttsCalls.length;
      serverTelemetry.ttsCalls.push({
        idx: callIdx,
        ts: Date.now(),
        text: body.text,
        geminiTtsModel: body.geminiTtsModel,
        lockedProvider: body.lockedProvider,
        disableModelRotation: body.disableModelRotation,
        forceGttsFallback: body.forceGttsFallback
      });

      // Simulate Scene 1 & Scene 2 succeeding with Gemini, then Scene 3 hitting 429 emergency fallback to gtts_baritone!
      if (body.forceGttsFallback || body.lockedProvider === "gtts_baritone" || callIdx >= 2) {
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({
          ok: true,
          provider: "gtts_baritone",
          model: "translate_tts+client_wsola_dsp",
          audioBase64: TEST_WAV_B64,
          audioSegmentsBase64: [TEST_WAV_B64],
          mimeType: "audio/wav",
          applyClientBaritoneDsp: true,
          cached: false
        }));
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({
        ok: true,
        provider: "gemini_free",
        model: "gemini-3.1-flash-tts-preview",
        voiceName: "Algenib",
        estimatedMatchPct: 91,
        audioBase64: TEST_WAV_B64,
        mimeType: "audio/wav",
        cached: false
      }));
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

  function spawnChrome(url, profName) {
    const prof = path.join(OUT_DIR, profName);
    fs.mkdirSync(prof, { recursive: true });
    return spawn(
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
        url
      ],
      { stdio: ["ignore", "pipe", "pipe"] }
    );
  }

  let ch1, ch2;
  try {
    ch1 = spawnChrome(`http://127.0.0.1:${port}/verify-scene3d`, "prof_s3d");
    const s3dReport = await Promise.race([
      s3dPromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error("scene3d verify timeout")), 30000))
    ]);
    ch1.kill();

    ch2 = spawnChrome(`http://127.0.0.1:${port}/verify-app`, "prof_app");
    const appReport = await Promise.race([
      appPromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error("app verify timeout")), 45000))
    ]);
    ch2.kill();

    // Server-side telemetry assertions
    const fb2dReq = serverTelemetry.feedbackReqBodies.find((b) => b.targetMode === "anime_mappa");
    const fb3dReq = serverTelemetry.feedbackReqBodies.find((b) => b.targetMode === "classic_3d");
    assert.ok(fb2dReq, "Must receive feedback POST with targetMode=anime_mappa");
    assert.ok(fb3dReq, "Must receive feedback POST with targetMode=classic_3d");

    assert.equal(serverTelemetry.scriptReqBody?.renderMode, "classic_3d", "research-and-script must receive renderMode=classic_3d");
    assert.ok(
      (serverTelemetry.scriptReqBody?.styleMemoryHints || []).some((h) => /kaku/i.test(h)),
      "research-and-script must receive 3D feedback hints"
    );
    assert.ok(
      !(serverTelemetry.scriptReqBody?.styleMemoryHints || []).some((h) => /chibi/i.test(h)),
      "research-and-script for classic_3d must NEVER leak 2D feedback hints"
    );

    assert.ok(serverTelemetry.ttsCalls.length === 6, `Expected 6 TTS calls (4 initial + 2 re-synth), got ${serverTelemetry.ttsCalls.length}`);
    assert.equal(serverTelemetry.ttsCalls[1].geminiTtsModel, "gemini-3.1-flash-tts-preview", "Scene 2 must lock Scene 1 Gemini model");
    assert.equal(serverTelemetry.ttsCalls[1].disableModelRotation, true, "Must disable round-robin rotation per scene");
    const gap01 = serverTelemetry.ttsCalls[1].ts - serverTelemetry.ttsCalls[0].ts;
    assert.ok(gap01 >= 850, `Expected safe pacing delay >= 850ms between TTS requests, got ${gap01}ms`);
    assert.equal(serverTelemetry.ttsCalls[3].lockedProvider, "gtts_baritone", "Scene 4 must lock fallback provider");
    assert.equal(serverTelemetry.ttsCalls[4].lockedProvider, "gtts_baritone", "Re-synth Scene 1 must use locked fallback provider");
    assert.equal(serverTelemetry.ttsCalls[5].lockedProvider, "gtts_baritone", "Re-synth Scene 2 must use locked fallback provider");

    console.log(JSON.stringify({
      s3dOk: s3dReport.ok,
      s3dChecks: s3dReport.checks,
      s3dErrors: s3dReport.errors,
      appOk: appReport.ok,
      appChecks: appReport.checks,
      appErrors: appReport.errors,
      ttsCallsCount: serverTelemetry.ttsCalls.length,
      ttsPacingGap01Ms: gap01,
      ttsCallSequence: serverTelemetry.ttsCalls.map((c) => ({
        idx: c.idx,
        geminiTtsModel: c.geminiTtsModel,
        lockedProvider: c.lockedProvider,
        forceGttsFallback: c.forceGttsFallback
      }))
    }, null, 2));

    assert.equal(s3dReport.ok, true, "scene3d WebGL upgrade suite must pass");
    assert.equal(appReport.ok, true, "app UI + TTS fallback reconciliation suite must pass");
    console.log("🎉 ALL TTS LOCK & 2D/3D FEEDBACK SELF-UPGRADE VERIFICATIONS PASSED!");
  } finally {
    if (ch1) ch1.kill();
    if (ch2) ch2.kill();
    server.close();
  }
} finally {
  try {
    fs.rmSync(OUT_DIR, { recursive: true, force: true });
  } catch {
    // Ignore locked temp profile files on Windows exit
  }
}
