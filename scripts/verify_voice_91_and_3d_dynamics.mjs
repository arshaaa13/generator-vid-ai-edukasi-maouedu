/**
 * Automated QC Verification Suite:
 * 1. Indonesian TTS Technical Unit Normalization (mg/L, pH, mm, µg/L, L/menit, m/s, °C)
 * 2. 91% ElevenLabs Signature Voice (maou_overlord / Algenib + DSP) Priority, Transient 429 Retry + Key Rotation & Strict Opt-In gtts_baritone Gate
 * 3. Anti-Monotony 3D Camera Choreography & Phase-Distinct Ipul Actions in lib/maou-engine.js
 * 4. Real Headless Chrome WebGL & App Runtime Verification (public/app.js + public/scene3d.js):
 *    - Client retry preserving 91% voice & rejecting silent gtts_baritone auto-lock
 *    - Real contrasting camera angles/distances/orbits across HOOK/TAPI/JADI/CLIMAX
 *    - Distinct 3D Ipul joint choreographies per phase
 *    - Horizontal grounded fish swimming strictly inside water bounds (curated tank & custom glass_tank + GLB fish)
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  getTrainedVoiceProfile,
  normalizeIndonesianSpeechText,
  resetTtsCooldownsForTest,
  synthesizeGeminiFreeVoice
} from "../lib/voice-ai/gemini-tts-engine.js";
import { enrichScript, formatIndonesianSpeechText } from "../lib/maou-engine.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const OUT_DIR = path.join(ROOT, "out_verify_voice91_3d");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml"
};

function makeSilentPcm16Base64(sampleRate = 24000, durationSec = 0.25) {
  const numSamples = Math.floor(sampleRate * durationSec);
  const buf = Buffer.alloc(numSamples * 2);
  for (let i = 0; i < numSamples; i++) {
    const val = Math.round(Math.sin((2 * Math.PI * 140 * i) / sampleRate) * 7000);
    buf.writeInt16LE(val, i * 2);
  }
  return buf.toString("base64");
}

function makeTestWavBase64(sampleRate = 24000, durationSec = 0.3) {
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataBytes = numSamples * 2;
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
  for (let i = 0; i < numSamples; i++) {
    const val = Math.round(Math.sin((2 * Math.PI * 165 * i) / sampleRate) * 6500);
    buf.writeInt16LE(val, 44 + i * 2);
  }
  return buf.toString("base64");
}

const TEST_PCM_B64 = makeSilentPcm16Base64();
const TEST_WAV_B64 = makeTestWavBase64();

function resolveChromePath() {
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("Chrome/Edge executable tidak ditemukan untuk pengujian WebGL.");
}

// ============================================================================
// SUITE A: INDONESIAN TTS TECHNICAL UNIT NORMALIZATION
// ============================================================================
async function testSuiteANormalization() {
  console.log("▶ [Suite A] Verifying Indonesian TTS technical unit normalization...");

  const sample1 = formatIndonesianSpeechText("Kadar oksigen 5 mg/L dan pH 7,2 dengan celah 3 mm!");
  assert.ok(sample1.includes("5 miligram per liter"), `Expected '5 miligram per liter', got: ${sample1}`);
  assert.ok(sample1.includes("pe-ha 7 koma 2"), `Expected 'pe-ha 7 koma 2', got: ${sample1}`);
  assert.ok(sample1.includes("3 milimeter"), `Expected '3 milimeter', got: ${sample1}`);
  assert.ok(!/garis miring|atau L|P H/i.test(sample1), `Unexpected raw slash/pH phrasing: ${sample1}`);

  const sample2 = normalizeIndonesianSpeechText(
    "Amonia 0.5 mg/L, racun 0,02 µg/L, debit 12 L/menit, aliran 4 m/s, suhu 28°C, ukuran mm dan pH 6.8"
  );
  assert.ok(sample2.includes("0 koma 5 miligram per liter"), `Got: ${sample2}`);
  assert.ok(sample2.includes("0 koma 02 mikrogram per liter"), `Got: ${sample2}`);
  assert.ok(sample2.includes("12 liter per menit"), `Got: ${sample2}`);
  assert.ok(sample2.includes("4 meter per detik"), `Got: ${sample2}`);
  assert.ok(sample2.includes("28 derajat celcius"), `Got: ${sample2}`);
  assert.ok(sample2.includes("ukuran milimeter"), `Got: ${sample2}`);
  assert.ok(sample2.includes("pe-ha 6 koma 8"), `Got: ${sample2}`);

  const sample3 = normalizeIndonesianSpeechText("Satuan mg/L tanpa angka dan 5mg/L rapat.");
  assert.ok(sample3.includes("Satuan miligram per liter"), `Got: ${sample3}`);
  assert.ok(sample3.includes("5 miligram per liter"), `Got: ${sample3}`);

  console.log("  ✅ Suite A PASSED:", sample1);
}

// ============================================================================
// SUITE B: 91% ELEVENLABS VOICE PRIORITY, 429 RETRY + KEY ROTATION & OPT-IN GTTS
// ============================================================================
async function testSuiteBVoice91AndNoSilentGtts() {
  console.log("▶ [Suite B] Verifying 91% ElevenLabs voice retry/rotation & strict opt-in gtts_baritone...");

  const profile = getTrainedVoiceProfile();
  assert.equal(profile.defaultPresetId, "maou_overlord", "Default preset must be maou_overlord");
  assert.equal(profile.presets.maou_overlord.geminiVoiceName, "Algenib", "maou_overlord must use Algenib");
  assert.ok(profile.presets.maou_overlord.estimatedMatchPct >= 91, "Match % must be >= 91");

  const origFetch = globalThis.fetch;
  const origGemKey = process.env.GEMINI_API_KEY;
  const origGemKey2 = process.env.GEMINI_API_KEY_2;
  const origAzureKey = process.env.AZURE_SPEECH_KEY;

  try {
    process.env.AZURE_SPEECH_KEY = "";
    process.env.GEMINI_API_KEY = "AIzaSyVerifyKeyOne00000000000000001";
    process.env.GEMINI_API_KEY_2 = "AIzaSyVerifyKeyTwo00000000000000002";

    // B1: Transient 429 on first attempt -> retries with backoff and SUCCEEDS with 91% Algenib (NO gtts_baritone!)
    resetTtsCooldownsForTest();
    let callCount = 0;
    let capturedPromptText = "";
    let translateTtsCalled = false;
    globalThis.fetch = async (url, opts) => {
      const u = String(url);
      if (u.includes("translate.googleapis.com")) {
        translateTtsCalled = true;
        return new Response(Buffer.from(TEST_WAV_B64, "base64"), { status: 200 });
      }
      callCount++;
      const parsedBody = JSON.parse(opts.body);
      capturedPromptText = parsedBody?.contents?.[0]?.parts?.[0]?.text || "";
      if (callCount === 1) {
        return new Response(JSON.stringify({ error: { message: "Resource exhausted (RPM burst)" } }), {
          status: 429,
          headers: { "Content-Type": "application/json" }
        });
      }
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
    };

    const resB1 = await synthesizeGeminiFreeVoice({
      text: "Oksigen 5 mg/L dan pH 7,2 ukuran 2 mm!",
      phase: "HOOK",
      presetId: "maou_overlord",
      retryDelayMs: 25
    });
    assert.equal(resB1.ok, true, "Transient 429 must recover via retry");
    assert.equal(resB1.provider, "gemini_free", "Must preserve gemini_free 91% voice");
    assert.equal(resB1.voiceName, "Algenib", "Must keep Algenib voice");
    assert.equal(resB1.estimatedMatchPct, 91, "Must keep 91% match profile");
    assert.equal(callCount, 2, `Expected exactly 2 attempts (1 transient 429 + 1 success), got ${callCount}`);
    assert.equal(translateTtsCalled, false, "Must NEVER hit translate_tts during transient 429");
    assert.ok(capturedPromptText.includes("5 miligram per liter"), `Prompt must normalize mg/L: ${capturedPromptText}`);
    assert.ok(capturedPromptText.includes("pe-ha 7 koma 2"), `Prompt must normalize pH: ${capturedPromptText}`);
    assert.ok(capturedPromptText.includes("2 milimeter"), `Prompt must normalize mm: ${capturedPromptText}`);

    // B2: Key 1 hits permanent daily quota -> immediately rotates to Key 2 and preserves 91% Algenib!
    resetTtsCooldownsForTest();
    const keysSeen = [];
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes("VerifyKeyOne")) {
        keysSeen.push("key1");
        return new Response(JSON.stringify({ error: { message: "Quota exceeded PerDay limit" } }), { status: 429 });
      }
      if (u.includes("VerifyKeyTwo")) {
        keysSeen.push("key2");
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ inlineData: { mimeType: "audio/L16;rate=24000", data: TEST_PCM_B64 } }] } }]
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected fetch URL: ${u}`);
    };
    const resB2 = await synthesizeGeminiFreeVoice({
      text: "Rotasi API key menjaga suara 91 persen.",
      phase: "JADI",
      presetId: "maou_overlord",
      retryDelayMs: 20
    });
    assert.equal(resB2.ok, true);
    assert.equal(resB2.provider, "gemini_free");
    assert.equal(resB2.voiceName, "Algenib");
    assert.deepEqual(keysSeen, ["key1", "key2"], `Expected key1 -> key2 rotation, got ${keysSeen.join(" -> ")}`);

    // B3: ALL Gemini keys/models return 429 while allowGttsFallback is false (default) -> MUST NEVER return gtts_baritone!
    resetTtsCooldownsForTest();
    translateTtsCalled = false;
    globalThis.fetch = async (url) => {
      if (String(url).includes("translate.googleapis.com")) {
        translateTtsCalled = true;
        return new Response(Buffer.from(TEST_WAV_B64, "base64"), { status: 200 });
      }
      return new Response(JSON.stringify({ error: { message: "PerDay quota exceeded" } }), { status: 429 });
    };
    const resB3 = await synthesizeGeminiFreeVoice({
      text: "Semua kuota sedang penuh sementara.",
      phase: "TAPI",
      presetId: "maou_overlord",
      retryDelayMs: 20
    });
    assert.equal(resB3.ok, false, "Must return retryable error instead of silently returning robotic gtts_baritone");
    assert.equal(resB3.retryable, true, "Response must be marked retryable");
    assert.notEqual(resB3.provider, "gtts_baritone", "Must NEVER silently return gtts_baritone");
    assert.equal(translateTtsCalled, false, "Must NEVER call Google Translate TTS without explicit opt-in");

    // B4: Explicit opt-in (forceGttsFallback: true or allowGttsFallback: true) DOES allow emergency gtts_baritone
    resetTtsCooldownsForTest();
    translateTtsCalled = false;
    const resB4 = await synthesizeGeminiFreeVoice({
      text: "Mode darurat dipilih manual oleh user.",
      phase: "JADI",
      presetId: "maou_overlord",
      allowGttsFallback: true,
      retryDelayMs: 20
    });
    assert.equal(resB4.ok, true, "Explicit opt-in allowGttsFallback must succeed");
    assert.equal(resB4.provider, "gtts_baritone", "Explicit opt-in must activate gtts_baritone");
    assert.equal(translateTtsCalled, true, "Explicit opt-in should invoke translate_tts");

    console.log("  ✅ Suite B PASSED: 91% Algenib retry/key-rotation & strict opt-in gtts_baritone verified.");
  } finally {
    globalThis.fetch = origFetch;
    if (origGemKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = origGemKey;
    if (origGemKey2 === undefined) delete process.env.GEMINI_API_KEY_2;
    else process.env.GEMINI_API_KEY_2 = origGemKey2;
    if (origAzureKey === undefined) delete process.env.AZURE_SPEECH_KEY;
    else process.env.AZURE_SPEECH_KEY = origAzureKey;
  }
}

// ============================================================================
// SUITE C: ANTI-MONOTONY CAMERA SHOT & WORKER ACTION ENFORCEMENT IN MAOU-ENGINE
// ============================================================================
async function testSuiteCEnrichScriptAntiMonotony() {
  console.log("▶ [Suite C] Verifying anti-monotony cameraShot & phase workerAction enforcement...");

  const monotonousInput = {
    title: "Kolam Ikan Bioflok Modern",
    topic: "kolam ikan lele bioflok",
    scenes: [
      { sceneNumber: 1, phase: "HOOK", narration: "Awal eksperimen kolam ikan.", visual: { heroObject: "arowana_fish", workerAction: "build", stage3d: { environment: "backyard_cutaway", cameraShot: "isometric_cutaway", objects: [] } } },
      { sceneNumber: 2, phase: "TAPI", narration: "TAPI amonia naik 5 mg/L!", visual: { heroObject: "arowana_fish", workerAction: "build", stage3d: { environment: "backyard_cutaway", cameraShot: "isometric_cutaway", objects: [] } } },
      { sceneNumber: 3, phase: "JADI", narration: "JADI pasang aerator bakteri.", visual: { heroObject: "arowana_fish", workerAction: "build", stage3d: { environment: "backyard_cutaway", cameraShot: "isometric_cutaway", objects: [] } } },
      { sceneNumber: 4, phase: "TAPI", narration: "TAPI pH air drop ke 5,5!", visual: { heroObject: "arowana_fish", workerAction: "build", stage3d: { environment: "backyard_cutaway", cameraShot: "isometric_cutaway", objects: [] } } },
      { sceneNumber: 5, phase: "JADI", narration: "JADI tambahkan kapur dolomit.", visual: { heroObject: "arowana_fish", workerAction: "build", stage3d: { environment: "backyard_cutaway", cameraShot: "isometric_cutaway", objects: [] } } },
      { sceneNumber: 6, phase: "CLIMAX", narration: "SELAMAT! Kolam jernih panen besar!", visual: { heroObject: "arowana_fish", workerAction: "build", stage3d: { environment: "backyard_cutaway", cameraShot: "isometric_cutaway", objects: [] } } }
    ]
  };

  const enriched = enrichScript(monotonousInput, null, "kolam ikan lele bioflok");
  const shots = enriched.scenes.map((s) => s.visual.stage3d.cameraShot);
  const actions = enriched.scenes.map((s) => s.visual.workerAction);

  for (let i = 1; i < shots.length; i++) {
    assert.notEqual(shots[i], shots[i - 1], `Consecutive scenes ${i} & ${i + 1} must NOT repeat cameraShot (${shots[i]})`);
  }
  const uniqueShots = new Set(shots);
  assert.ok(uniqueShots.size >= 4, `Expected >= 4 distinct cameraShots across 6 scenes, got ${shots.join(", ")}`);
  assert.equal(shots[0], "wide_establishing", `HOOK must upgrade monotonous isometric to wide_establishing, got ${shots[0]}`);
  assert.ok(shots.includes("low_angle_hazard") || shots.includes("closeup_drama"), `TAPI must use dramatic angle: ${shots.join(", ")}`);
  assert.ok(shots.includes("orbit_inspect"), `JADI must include orbit_inspect: ${shots.join(", ")}`);
  assert.equal(shots[5], "hero_climax_push", `CLIMAX must use hero_climax_push, got ${shots[5]}`);

  assert.ok(["inspect", "pour"].includes(actions[0]), `HOOK workerAction should be inspect/pour, got ${actions[0]}`);
  assert.ok(["panic", "cover_ears"].includes(actions[1]), `TAPI workerAction should be panic/cover_ears, got ${actions[1]}`);
  assert.ok(["point_explain", "build", "stir"].includes(actions[2]), `JADI workerAction should be point_explain/build/stir, got ${actions[2]}`);
  assert.equal(actions[5], "celebrate", `CLIMAX workerAction must be celebrate, got ${actions[5]}`);

  console.log(`  ✅ Suite C PASSED: shots=[${shots.join(" → ")}], actions=[${actions.join(" → ")}]`);
}

// ============================================================================
// SUITE D: REAL HEADLESS CHROME (app.js VOICE RETRY + scene3d.js WEBGL 3D QC)
// ============================================================================
async function testSuiteDHeadlessChrome() {
  console.log("▶ [Suite D] Launching real Headless Chrome for app.js TTS retry + scene3d.js WebGL 3D physics...");
  fs.mkdirSync(OUT_DIR, { recursive: true });

  let resolveApp, rejectApp;
  const appPromise = new Promise((res, rej) => {
    resolveApp = res;
    rejectApp = rej;
  });
  let resolve3d, reject3d;
  const s3dPromise = new Promise((res, rej) => {
    resolve3d = res;
    reject3d = rej;
  });

  const ttsTelemetry = [];
  let scene3RateLimitCount = 0;

  const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url, "http://127.0.0.1");
    const urlPath = urlObj.pathname;

    const readJson = () =>
      new Promise((resolve) => {
        let raw = "";
        req.on("data", (c) => (raw += c));
        req.on("end", () => {
          try {
            resolve(JSON.parse(raw || "{}"));
          } catch {
            resolve({});
          }
        });
      });

    if (urlPath === "/__report_app" && req.method === "POST") {
      const body = await readJson();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end('{"ok":true}');
      if (body.ok) resolveApp(body);
      else rejectApp(new Error(body.error || "app browser test failed"));
      return;
    }

    if (urlPath === "/__report_3d" && req.method === "POST") {
      const body = await readJson();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end('{"ok":true}');
      if (body.ok) resolve3d(body);
      else reject3d(new Error(body.error || "scene3d browser test failed"));
      return;
    }

    if (urlPath === "/verify-app") {
      let html = fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf-8");
      const injected = `<script type="module">
        window.addEventListener("load", async () => {
          const wait = (ms) => new Promise((r) => setTimeout(r, ms));
          try {
            localStorage.clear();
            await wait(350);
            // Generate script (4 scenes) in classic_3d mode
            const radio3d = document.querySelector('input[name="renderMode"][value="classic_3d"]');
            if (radio3d) {
              radio3d.checked = true;
              radio3d.dispatchEvent(new Event("change", { bubbles: true }));
            }
            const promptEl = document.getElementById("simplePromptInput");
            promptEl.value = "cara bikin kolam ikan arwana oksigen 5 mg/L";
            // Disable auto-export/vision QC during voice verification
            const expChk = document.getElementById("toggleAutoExportMp4");
            if (expChk) expChk.checked = false;
            const qcChk = document.getElementById("toggleAutoVisionQc");
            if (qcChk) qcChk.checked = false;

            // Check UI has explicit manual gtts option & default is free:maou_overlord
            const voiceSel = document.getElementById("voiceModeSelect");
            const defaultMode = voiceSel.value;
            const hasManualGttsOpt = Array.from(voiceSel.options).some((o) => o.value.startsWith("gtts_baritone"));

            // Trigger full auto-build (calls research-and-script + ensureAllScenesConsistentAudio; Scene 3 hits transient 429 once -> must retry & keep 91% Algenib!)
            const buildBtn = document.getElementById("autoBuildVideoBtn");
            buildBtn.click();
            const t0 = Date.now();
            while (Date.now() - t0 < 25000) {
              const titleTxt = document.getElementById("videoTitleDisplay")?.textContent || "";
              const readyBadges = [0, 1, 2, 3].map((i) => document.getElementById("audioStatus_" + i)?.textContent || "");
              if (
                titleTxt.includes("UJI SUARA 91%") &&
                !buildBtn.disabled &&
                readyBadges.every((t) => t.includes("91%") && t.includes("Algenib"))
              ) {
                break;
              }
              await wait(250);
            }
            const statuses = [0, 1, 2, 3].map((i) => document.getElementById("audioStatus_" + i)?.textContent || "");
            const voiceLabel = document.getElementById("voiceStatusLabel")?.textContent || "";

            await fetch("/__report_app", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ok: true, defaultMode, hasManualGttsOpt, statuses, voiceLabel })
            });
          } catch (err) {
            await fetch("/__report_app", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ok: false, error: err?.stack || String(err) })
            });
          }
        });
      </script>`;
      html = html.replace("</body>", `${injected}</body>`);
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(html);
    }

    if (urlPath === "/verify-3d") {
      const html = `<!doctype html><html><head>
        <script type="importmap">
          {
            "imports": {
              "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
              "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"
            }
          }
        </script>
      </head><body><script type="module">
        import { Maou3DStage } from "/scene3d.js";
        (async () => {
          try {
            const stage = new Maou3DStage(540, 960);

            const makeScene = (num, phase, shot, workerAction, extra = {}) => ({
              sceneNumber: num,
              phase,
              visual: {
                heroObject: extra.heroObject || "arowana_fish",
                setting: extra.setting || "kitchen",
                workerAction,
                problemVisual: extra.problemVisual || "none",
                stage3d: {
                  environment: extra.environment || "wood_desk",
                  cameraShot: shot,
                  skyMode: phase === "TAPI" ? "heat_alert" : "day",
                  objects: extra.objects || []
                }
              }
            });

            // 1. Capture camera & Ipul telemetry across 4 distinct scenes
            const scHook = makeScene(1, "HOOK", "wide_establishing", "inspect");
            stage.renderFrame(scHook, "ikan arwana", 1.2, 1.2, 0.5);
            const telHook = JSON.parse(JSON.stringify(stage.lastFrameTelemetry));

            const scTapi = makeScene(2, "TAPI", "low_angle_hazard", "panic", { problemVisual: "fish_jumping" });
            stage.renderFrame(scTapi, "ikan arwana", 2.0, 2.0, 0.7);
            const telTapi = JSON.parse(JSON.stringify(stage.lastFrameTelemetry));

            const scJadi = makeScene(3, "JADI", "orbit_inspect", "point_explain");
            stage.renderFrame(scJadi, "ikan arwana", 0.2, 0.2, 0.4);
            const telJadiStart = JSON.parse(JSON.stringify(stage.lastFrameTelemetry));
            stage.renderFrame(scJadi, "ikan arwana", 3.6, 3.6, 0.4);
            const telJadiEnd = JSON.parse(JSON.stringify(stage.lastFrameTelemetry));

            const scClimax = makeScene(4, "CLIMAX", "hero_climax_push", "celebrate");
            stage.renderFrame(scClimax, "ikan arwana", 2.4, 2.4, 0.6);
            const telClimax = JSON.parse(JSON.stringify(stage.lastFrameTelemetry));

            // 2. Sample curated tank fish across 20 time steps (normal + fish_jumping) to verify horizontal orientation, smooth turning, and water bounds
            const curatedFishSamples = [];
            for (let k = 0; k < 20; k++) {
              const t = k * 0.28;
              stage.renderFrame(k < 10 ? scHook : scTapi, "ikan arwana", t, 1.5, 0.3);
              curatedFishSamples.push(...stage.lastFrameTelemetry.fishes);
            }

            // 3. Test custom_stage with glass_tank + fish glb_model (deliberately passed vertical rx/rz=1.5 to verify auto-horizontal lock & tank bounds!)
            const scCustomFish = makeScene(5, "JADI", "orbit_inspect", "point_explain", {
              heroObject: "custom_stage",
              objects: [
                { kind: "glass_tank", x: 0, y: 0.48, z: 0, w: 1.6, h: 0.92, d: 0.9, waterLevel: 0.75 },
                {
                  kind: "glb_model",
                  assetSlug: "barramundi_fish",
                  modelUrl: "https://invalid.local/offline_fallback_barramundi.glb",
                  x: 0.9,
                  y: 1.8,
                  z: 0.8,
                  scale: 1.5,
                  rx: 1.5,
                  rz: 1.5,
                  motion: "idle_float"
                }
              ]
            });
            const customFishSamples = [];
            for (let k = 0; k < 12; k++) {
              stage.renderFrame(scCustomFish, "akuarium bioflok", k * 0.35, 1.2, 0.2);
              customFishSamples.push(...stage.lastFrameTelemetry.fishes);
            }

            await fetch("/__report_3d", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ok: true,
                telHook,
                telTapi,
                telJadiStart,
                telJadiEnd,
                telClimax,
                curatedFishSamples,
                customFishSamples
              })
            });
          } catch (err) {
            await fetch("/__report_3d", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ ok: false, error: err?.stack || String(err) })
            });
          }
        })();
      </script></body></html>`;
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(html);
    }

    if (urlPath === "/api/config") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ ok: true, hasGeminiEnvKey: true, defaultVoiceProvider: "gemini_free", defaultFreePreset: "maou_overlord" }));
    }
    if (urlPath === "/api/models" || urlPath === "/api/comfy-lora" || urlPath === "/api/director/playbook") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ ok: true, online: false, playbook: { version: 1 }, mistakes: [], history: [] }));
    }
    if (urlPath === "/api/research-and-script" && req.method === "POST") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({
        ok: true,
        title: "UJI SUARA 91% & RETRY 429",
        topic: "kolam ikan arwana",
        aiEngine: "verify-stub",
        scenes: [
          { sceneNumber: 1, phase: "HOOK", narration: "Kadar oksigen 5 mg/L di kolam ini wajib dijaga.", visual: { heroObject: "arowana_fish", stage3d: { environment: "wood_desk", cameraShot: "wide_establishing", objects: [] } } },
          { sceneNumber: 2, phase: "TAPI", narration: "TAPI pH air turun drastis di bawah 6!", visual: { heroObject: "arowana_fish", stage3d: { environment: "wood_desk", cameraShot: "low_angle_hazard", objects: [] } } },
          { sceneNumber: 3, phase: "JADI", narration: "JADI kita pasang filter celah 3 mm untuk aerasi.", visual: { heroObject: "arowana_fish", stage3d: { environment: "wood_desk", cameraShot: "orbit_inspect", objects: [] } } },
          { sceneNumber: 4, phase: "CLIMAX", narration: "SELAMAT! Ikan sehat dan suara tetap 91 persen!", visual: { heroObject: "arowana_fish", stage3d: { environment: "wood_desk", cameraShot: "hero_climax_push", objects: [] } } }
        ]
      }));
    }
    if (urlPath === "/api/tts" && req.method === "POST") {
      const body = await readJson();
      ttsTelemetry.push({
        text: body.text,
        allowGttsFallback: body.allowGttsFallback,
        forceGttsFallback: body.forceGttsFallback,
        lockedProvider: body.lockedProvider,
        geminiTtsModel: body.geminiTtsModel,
        voicePreset: body.voicePreset
      });

      // Simulate Scene 3 hitting a transient 429 on first request -> client MUST wait & retry and preserve 91% Algenib (NO gtts_baritone!)
      if (body.text.includes("filter celah 3 mm") && scene3RateLimitCount === 0) {
        scene3RateLimitCount++;
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({
          audioBase64: null,
          provider: "gemini-tts-rate-limit",
          retryable: true,
          retryAfterMs: 120,
          status: 429,
          elevenlabsError: "Transient RPM 429 rate limit"
        }));
      }

      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({
        ok: true,
        provider: "gemini_free",
        model: "gemini-3.1-flash-tts-preview",
        voiceName: "Algenib",
        voicePreset: "maou_overlord",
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

  let chApp, ch3d;
  try {
    chApp = spawnChrome(`http://127.0.0.1:${port}/verify-app`, "prof_app");
    const appReport = await Promise.race([
      appPromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error("app verify timeout")), 35000))
    ]);
    chApp.kill();

    assert.equal(appReport.defaultMode, "free:maou_overlord", "Default UI mode must be free:maou_overlord (91% ElevenLabs)");
    assert.equal(appReport.hasManualGttsOpt, true, "UI must expose explicit manual gtts_baritone emergency option");
    assert.equal(appReport.statuses.length, 4, "All 4 scenes must have audio status");
    assert.ok(
      appReport.statuses.every((s) => s.includes("91%") && s.includes("Algenib")),
      `All 4 scenes must stay locked on 91% Algenib after transient 429 retry, got: ${JSON.stringify(appReport.statuses)}`
    );
    assert.ok(
      ttsTelemetry.every((c) => c.allowGttsFallback === false && !c.forceGttsFallback && c.lockedProvider !== "gtts_baritone"),
      `Client must NEVER send allowGttsFallback/forceGttsFallback/gtts_baritone lock in default mode: ${JSON.stringify(ttsTelemetry)}`
    );
    assert.equal(ttsTelemetry.length, 5, `Expected 5 TTS calls (4 scenes + 1 retry on Scene 3), got ${ttsTelemetry.length}`);
    console.log("  ✅ Suite D1 (app.js 91% Voice Retry + Zero Silent gTTS Lock) PASSED!");

    ch3d = spawnChrome(`http://127.0.0.1:${port}/verify-3d`, "prof_3d");
    const r3d = await Promise.race([
      s3dPromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error("scene3d verify timeout")), 35000))
    ]);
    ch3d.kill();

    // Verify Dramatic Camera Variation across shots
    const { telHook, telTapi, telJadiStart, telJadiEnd, telClimax, curatedFishSamples, customFishSamples } = r3d;
    assert.ok(
      telHook.camera.dist > telTapi.camera.dist * 1.25,
      `wide_establishing dist (${telHook.camera.dist.toFixed(2)}) must be >25% wider than low_angle_hazard (${telTapi.camera.dist.toFixed(2)})`
    );
    assert.ok(
      telHook.camera.elev > 0.44 && telTapi.camera.elev < 0.14,
      `Elevation contrast failed: wide_establishing=${telHook.camera.elev.toFixed(2)}, low_angle_hazard=${telTapi.camera.elev.toFixed(2)}`
    );
    const orbitDeltaAz = Math.abs(telJadiEnd.camera.az - telJadiStart.camera.az);
    assert.ok(
      orbitDeltaAz > 0.85,
      `orbit_inspect must sweep smoothly >0.85 rad across scene, got ${orbitDeltaAz.toFixed(2)} rad`
    );
    assert.ok(
      Math.abs(telClimax.camera.elev - telHook.camera.elev) > 0.12 &&
        Math.abs(telClimax.camera.az - telTapi.camera.az) > 0.2,
      `hero_climax_push must contrast visually with hook & hazard`
    );

    // Verify 4 Distinct Phase-Specific Ipul Gestures
    assert.equal(telHook.workerPoseProfile, "hook_inspect_lean");
    assert.equal(telTapi.workerPoseProfile, "tapi_panic_headgrip");
    assert.equal(telJadiEnd.workerPoseProfile, "jadi_point_operate");
    assert.equal(telClimax.workerPoseProfile, "climax_victory");
    assert.ok(telHook.worker.hipsRotX > 0.18, `HOOK must lean forward, got hipsRotX=${telHook.worker.hipsRotX}`);
    assert.ok(
      telTapi.worker.hipsRotX < -0.14 && telTapi.worker.rootZ < telHook.worker.rootZ - 0.15,
      `TAPI must recoil backward (rootZ tapi=${telTapi.worker.rootZ} vs hook=${telHook.worker.rootZ})`
    );
    assert.ok(
      telTapi.worker.leftForearmRotX < -1.2 && telTapi.worker.rightForearmRotX < -1.2,
      `TAPI must clasp hands to head (forearms < -1.2), got L=${telTapi.worker.leftForearmRotX}, R=${telTapi.worker.rightForearmRotX}`
    );
    assert.ok(
      Math.abs(telJadiEnd.worker.leftArmRotX - telJadiEnd.worker.rightArmRotX) > 0.25,
      `JADI must use asymmetric point+operate gesture`
    );
    assert.ok(
      telClimax.worker.leftArmRotX < -2.35 && telClimax.worker.rightArmRotX < -2.35,
      `CLIMAX must raise arms high in victory V, got L=${telClimax.worker.leftArmRotX}`
    );

    // Verify Curated Fish Horizontal Swimming, Continuous Curved Heading & Water Bounds
    assert.ok(curatedFishSamples.length >= 40, "Must capture curated fish samples");
    const uniqueCuratedYaws = new Set();
    for (const fsmp of curatedFishSamples) {
      assert.ok(Math.abs(fsmp.rx) < 0.01, `Curated fish must stay upright horizontal (rx=0), got ${fsmp.rx}`);
      assert.ok(Math.abs(fsmp.rz) <= 0.25, `Curated fish must never stand vertically (|rz|<=0.25), got ${fsmp.rz}`);
      if (fsmp.bounds) {
        assert.ok(
          fsmp.x >= fsmp.bounds.minX && fsmp.x <= fsmp.bounds.maxX,
          `Curated fish X=${fsmp.x} escaped tank [${fsmp.bounds.minX}, ${fsmp.bounds.maxX}]`
        );
        assert.ok(
          fsmp.z >= fsmp.bounds.minZ && fsmp.z <= fsmp.bounds.maxZ,
          `Curated fish Z=${fsmp.z} escaped tank [${fsmp.bounds.minZ}, ${fsmp.bounds.maxZ}]`
        );
        assert.ok(
          fsmp.y >= fsmp.bounds.minY && fsmp.y <= fsmp.bounds.maxY + 0.1,
          `Curated fish Y=${fsmp.y} soared outside water [${fsmp.bounds.minY}, ${fsmp.bounds.maxY + 0.1}]`
        );
      }
      uniqueCuratedYaws.add(Math.round(fsmp.ry * 10));
    }
    assert.ok(
      uniqueCuratedYaws.size >= 8,
      `Curated fish must turn smoothly with continuous curved heading (not abrupt 0/PI flip!), unique rounded yaws=${uniqueCuratedYaws.size}`
    );

    // Verify Custom glass_tank + Fish GLB Horizontal Lock & Water Bounds
    assert.ok(customFishSamples.length >= 10, "Must capture custom GLB fish samples");
    const uniqueCustomYaws = new Set();
    for (const cs of customFishSamples) {
      assert.ok(Math.abs(cs.rx) < 0.01, `Custom fish GLB must force rx=0 (ignore bad LLM rx=1.5), got ${cs.rx}`);
      assert.ok(Math.abs(cs.rz) <= 0.16, `Custom fish GLB must stay horizontal (|rz|<=0.16), got ${cs.rz}`);
      assert.ok(cs.bounds, "Custom fish GLB inside glass_tank must receive swimBounds");
      assert.ok(
        cs.x >= cs.bounds.minX - 0.001 && cs.x <= cs.bounds.maxX + 0.001 &&
        cs.y >= cs.bounds.minY - 0.001 && cs.y <= cs.bounds.maxY + 0.001 &&
        cs.z >= cs.bounds.minZ - 0.001 && cs.z <= cs.bounds.maxZ + 0.001,
        `Custom fish GLB escaped glass_tank water volume: pos=(${cs.x.toFixed(2)},${cs.y.toFixed(2)},${cs.z.toFixed(2)}) bounds=${JSON.stringify(cs.bounds)}`
      );
      uniqueCustomYaws.add(Math.round(cs.ry * 10));
    }
    assert.ok(
      uniqueCustomYaws.size >= 5,
      `Custom GLB fish must swim along smooth curved heading, unique yaws=${uniqueCustomYaws.size}`
    );

    console.log(
      `  ✅ Suite D2 (WebGL 3D Camera/Gestures/Fish) PASSED! ` +
        `dist: wide=${telHook.camera.dist.toFixed(2)} vs hazard=${telTapi.camera.dist.toFixed(2)}, ` +
        `orbitSweep=${orbitDeltaAz.toFixed(2)}rad, curatedYaws=${uniqueCuratedYaws.size}, customFishYaws=${uniqueCustomYaws.size}`
    );
  } finally {
    try { chApp?.kill(); } catch {}
    try { ch3d?.kill(); } catch {}
    server.close();
    try { fs.rmSync(OUT_DIR, { recursive: true, force: true }); } catch {}
  }
}

(async () => {
  await testSuiteANormalization();
  await testSuiteBVoice91AndNoSilentGtts();
  await testSuiteCEnrichScriptAntiMonotony();
  await testSuiteDHeadlessChrome();
  console.log("\n🎉 ALL VERIFICATION SUITES (A–D) PASSED 100%!");
})().catch((err) => {
  console.error("\n❌ VERIFICATION FAILED:", err);
  process.exit(1);
});
