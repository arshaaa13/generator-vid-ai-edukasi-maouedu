/**
 * MASTER PROMPT — AI ANIMATION GENERATOR UPGRADE
 * Comprehensive Automated Acceptance & Regression Verification Suite (Tests 1–8)
 *
 * Verifies:
 * 1. Scene 1: Character Walking (walk_approach) — root locomotion, 2-segment thigh/knee/ankle gait, tracking camera
 * 2. Scene 2: Character Picking Up Object (pickup_drink) — 6 ordered steps, 2-bone arm IK reach, finger curl grasp, socket object lift to mouth & return
 * 3. Scene 3: Character Interacting with Environment (push_slide friction + drop_release ballistic gravity & floor bounce, zero penetration)
 * 4. Multi-Scene Same Character Generation (4 chained scenes + cross-scene continuity)
 * 5. Character Consistency Engine across 3D (ipul_worker) & 2D MAPPA (mc_default.jpg / maou_overlord) + 2D Sakuga squash-stretch & pose transition
 * 6. 9-Pillar Auto Vision QC + Surgical Single-Scene Regeneration (regenerates ONLY flagged scene)
 * 7. Audio-Video Synchronization (< 25ms drift) + Compressor/Soft-Limiter Zero Audio Clipping
 * 8. Real Deterministic 30 FPS H.264 + AAC MP4 Binary Export (ftyp/moov/mdat/avc1/mp4a) + Blank-Frame Guard + Multi-Aspect-Ratio (9:16 & 16:9)
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import { enrichScript, regenerateSingleSceneInScript } from "../lib/maou-engine.js";
import { evaluateSceneWithDirectorGate } from "../lib/video-ai/director-brain.js";
import { critiqueAndRefineRenderedFrame } from "../lib/video-ai/visual-critic.js";
import { validateCharacterIdentity } from "../public/animation-core/character-consistency.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const OUT_DIR = path.join(ROOT, "out_verify_master_upgrade");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml"
};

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
  throw new Error("Chrome/Edge executable tidak ditemukan untuk pengujian WebGL & WebCodecs.");
}

// ============================================================================
// PART 1: NODE BACKEND TESTS (Schema, Multi-Scene Consistency, 9-Pillar QC, Single-Scene Regen)
// ============================================================================
async function runBackendSuites() {
  console.log("▶ [Backend 1/2] Verifying Multi-Scene Animation Schema, Character Consistency & Continuity...");

  const rawMultiScript = {
    title: "EKSPERIMEN FISIKA & INTERAKSI OBJEK",
    topic: "eksperimen gelas dan kotak fisika",
    scenes: [
      {
        sceneNumber: 1,
        phase: "HOOK",
        narration: "Ipul [berjalan mendekat] ke meja laboratorium untuk memulai eksperimen.",
        visual: {
          heroObject: "custom_stage",
          workerAction: "walk_approach",
          stage3d: {
            environment: "lab_bench",
            cameraShot: "tracking_shot",
            objects: [{ id: "cup_1", kind: "cup_mug", x: 0.1, y: 0, z: 0.05, color: "#38bdf8" }]
          }
        }
      },
      {
        sceneNumber: 2,
        phase: "TAPI",
        narration: "TAPI saat Ipul [mengambil gelas] lalu mengangkat dan meminum larutan, suhunya mendadak berubah!",
        visual: {
          heroObject: "custom_stage",
          workerAction: "pickup_drink",
          stage3d: {
            environment: "lab_bench",
            cameraShot: "medium_shot",
            objects: [{ id: "cup_1", kind: "cup_mug", x: 0.1, y: 0, z: 0.05, color: "#ef4444" }]
          }
        }
      },
      {
        sceneNumber: 3,
        phase: "JADI",
        narration: "JADI Ipul [mendorong kotak] isolator ke tengah meja agar reaksi stabil.",
        visual: {
          heroObject: "custom_stage",
          workerAction: "push_slide",
          stage3d: {
            environment: "lab_bench",
            cameraShot: "orbit_inspect",
            objects: [{ id: "crate_1", kind: "box", x: 0.0, y: 0, z: 0.06, w: 0.34, h: 0.28, d: 0.30, color: "#f59e0b" }]
          }
        }
      },
      {
        sceneNumber: 4,
        phase: "CLIMAX",
        narration: "SELAMAT! Eksperimen berhasil sempurna dan sistem aman terkendali!",
        visual: {
          heroObject: "custom_stage",
          workerAction: "celebrate",
          stage3d: {
            environment: "lab_bench",
            cameraShot: "hero_climax_push",
            objects: [{ id: "crate_1", kind: "box", x: 0.32, y: 0, z: 0.06, w: 0.34, h: 0.28, d: 0.30, color: "#10b981" }]
          }
        }
      }
    ]
  };

  const enriched = enrichScript(rawMultiScript, "eksperimen gelas dan kotak fisika");
  assert.equal(enriched.animationPlanValid, true, "Multi-scene animationPlanValid must be true");
  assert.equal(enriched.scenes.length, 4);

  const hashes = new Set();
  for (let i = 0; i < enriched.scenes.length; i++) {
    const sc = enriched.scenes[i];
    const plan = sc.animationPlan;
    assert.ok(plan, `Scene #${i + 1} must have animationPlan`);
    for (const key of [
      "sceneDescription",
      "characterIdentity",
      "characterAction",
      "motionInstructions",
      "objectInteraction",
      "facialExpression",
      "cameraDirection",
      "environment",
      "lighting",
      "durationSec",
      "transition",
      "voiceSync"
    ]) {
      assert.ok(plan[key] !== undefined && plan[key] !== null, `Scene #${i + 1} missing animationPlan.${key}`);
    }
    const idCheck = validateCharacterIdentity(plan.characterIdentity, enriched.characterConsistencyLocks.classic_3d);
    assert.equal(idCheck.consistent, true, `Scene #${i + 1} characterIdentity invalid: ${JSON.stringify(idCheck.driftIssues)}`);
    hashes.add(plan.characterIdentity.identityHash);
    if (i > 0) {
      assert.ok(
        plan.motionInstructions.continuityFromPrev?.prevActivity,
        `Scene #${i + 1} must link continuityFromPrev from Scene #${i}`
      );
    }
  }
  assert.equal(hashes.size, 1, `All 4 scenes must share 1 exact characterIdentityHash, got ${hashes.size}`);
  assert.equal(enriched.scenes[0].animationPlan.motionInstructions.activity, "walk_approach");
  assert.equal(enriched.scenes[1].animationPlan.motionInstructions.activity, "pickup_drink");
  assert.equal(enriched.scenes[2].animationPlan.motionInstructions.activity, "push_slide");
  assert.equal(enriched.scenes[3].animationPlan.motionInstructions.activity, "celebrate_victory");
  assert.equal(
    enriched.scenes[1].animationPlan.motionInstructions.steps.length,
    6,
    "pickup_drink must have 6 ordered motion steps (look -> reach -> grasp -> lift -> drink -> place)"
  );
  console.log("  ✅ Multi-Scene Schema, Character Identity Hash Lock & Cross-Scene Continuity PASSED!");

  // Dedicated drop_release scene enriched through the real Director pipeline (real steps, real plan)
  const dropRaw = {
    title: "UJI GRAVITASI",
    topic: "uji gravitasi bola",
    scenes: [1, 2, 3, 4].map((n) => ({
      sceneNumber: n,
      phase: n === 1 ? "HOOK" : n === 4 ? "CLIMAX" : "JADI",
      narration: n === 1 ? "Ipul [menjatuhkan] bola uji ke meja untuk melihat gravitasi dan pantulan." : "Pengamatan lanjutan nomor " + n + " pada meja laboratorium.",
      visual: {
        heroObject: "custom_stage",
        workerAction: n === 1 ? "drop" : "inspect",
        stage3d: {
          environment: "lab_bench",
          cameraShot: n === 1 ? "medium_shot" : "orbit_inspect",
          objects: [{ id: "ball_1", kind: "sphere", x: 0.08, y: 0, z: 0.05, radius: 0.11, color: "#f43f5e" }]
        }
      }
    }))
  };
  const dropEnriched = enrichScript(dropRaw, "uji gravitasi bola");
  assert.equal(dropEnriched.scenes[0].animationPlan.motionInstructions.activity, "drop_release");
  enriched.__dropScene = dropEnriched.scenes[0];

  console.log("▶ [Backend 2/2] Verifying 9-Pillar Auto Vision QC & Surgical Single-Scene Regeneration...");
  const tinyPngDataUrl =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

  const qc9Pillars = [
    "character_consistency",
    "motion_smoothness",
    "anatomical_accuracy",
    "object_interaction",
    "frame_to_frame_consistency",
    "camera_stability",
    "lighting_consistency",
    "visual_artifacts",
    "scene_continuity"
  ];

  const gateRes = await evaluateSceneWithDirectorGate({
    frameDataUrl: tinyPngDataUrl,
    frameStartDataUrl: tinyPngDataUrl,
    frameEndDataUrl: tinyPngDataUrl,
    motionTelemetry: { activity: "pickup_drink", ikReachedTarget: true },
    targetMode: "classic_3d",
    scene: enriched.scenes[1],
    topic: enriched.topic,
    sceneIndex: 1,
    geminiApiKey: ""
  });
  assert.equal(gateRes.ok, true);
  assert.ok(gateRes.productionQc9, "Director Gate must return productionQc9");
  for (const p of qc9Pillars) {
    assert.ok(
      typeof gateRes.productionQc9[p] === "number" && gateRes.productionQc9[p] >= 1 && gateRes.productionQc9[p] <= 100,
      `Missing or invalid 9-pillar score '${p}' in Director Gate`
    );
  }

  const statelessQc = await critiqueAndRefineRenderedFrame({
    frameDataUrl: tinyPngDataUrl,
    frameStartDataUrl: tinyPngDataUrl,
    frameEndDataUrl: tinyPngDataUrl,
    motionTelemetry: { activity: "pickup_drink", ikReachedTarget: true },
    sceneIndex: 1,
    scene: enriched.scenes[1],
    topic: enriched.topic,
    geminiApiKey: ""
  });
  assert.equal(statelessQc.ok, true);
  for (const p of qc9Pillars) {
    assert.ok(
      typeof statelessQc.productionQc9?.[p] === "number",
      `Missing 9-pillar score '${p}' in stateless visual-critic`
    );
  }

  // Snapshot untouched scenes #0, #2 (minus its re-linked continuity), #3 before regenerating ONLY scene #1
  const stripContinuity = (sc) => {
    const c = JSON.parse(JSON.stringify(sc));
    if (c.animationPlan?.motionInstructions) delete c.animationPlan.motionInstructions.continuityFromPrev;
    return JSON.stringify(c);
  };
  const snapshot0 = JSON.stringify(enriched.scenes[0]);
  const snapshot2 = stripContinuity(enriched.scenes[2]);
  const snapshot3 = JSON.stringify(enriched.scenes[3]);
  const lockHash = enriched.scenes[1].animationPlan.characterIdentity.identityHash;

  const regenRes = await regenerateSingleSceneInScript({
    scriptObj: enriched,
    sceneIndex: 1,
    defects: ["hand_grip_offset", "camera_framing"],
    reason: "Perbaiki posisi tangan memegang gelas pada Scene #2",
    renderMode: "classic_3d",
    geminiApiKey: "",
    sumopodApiKey: ""
  });
  assert.equal(regenRes.ok, true);
  assert.equal(regenRes.regeneratedSceneIndex, 1);
  assert.equal(regenRes.onlyTargetSceneModified, true);
  assert.equal(JSON.stringify(enriched.scenes[0]), snapshot0, "Scene #1 must remain 100% untouched!");
  assert.equal(stripContinuity(enriched.scenes[2]), snapshot2, "Scene #3 must remain untouched (only continuity link refreshed)!");
  assert.equal(JSON.stringify(enriched.scenes[3]), snapshot3, "Scene #4 must remain 100% untouched!");
  assert.equal(regenRes.scene.regeneratedSingleScene, true);
  assert.equal(
    regenRes.scene.animationPlan.characterIdentity.identityHash,
    lockHash,
    "Regenerated scene must preserve exact Character Identity Hash!"
  );
  assert.notEqual(
    regenRes.scene.visual.stage3d.cameraShot,
    enriched.scenes[2].visual.stage3d.cameraShot,
    "Regenerated scene must pick a camera shot different from its neighbor"
  );
  console.log("  ✅ 9-Pillar Vision QC & Surgical Single-Scene Regeneration PASSED!");

  return enriched;
}

// ============================================================================
// PART 2: HEADLESS CHROME WEBGL (3D + 2D) & WEBCODECS MP4 EXPORT ACCEPTANCE TESTS
// ============================================================================
async function runBrowserWebGlAndMp4Suites(enrichedScript) {
  console.log("▶ [Browser WebGL & MP4] Launching Headless Chrome for Tests 1, 2, 3, 4, 5, 7 & 8...");
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  let resolveReport;
  const reportPromise = new Promise((res) => {
    resolveReport = res;
  });

  const server = http.createServer(async (req, res) => {
    const urlPath = req.url.split("?")[0];

    if (urlPath === "/__report_master" && req.method === "POST") {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      resolveReport(parsed);
      return;
    }

    if (urlPath === "/verify-master") {
      const html = `<!doctype html><html><head>
        <meta charset="utf-8" />
        <script type="importmap">
          {
            "imports": {
              "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
              "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"
            }
          }
        </script>
      </head><body>
      <script type="module">
        const report = (msg) =>
          fetch("/__report_master", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ok: false, error: msg })
          });
        window.addEventListener("error", (e) => report("window.onerror: " + (e.message || e)));
        window.addEventListener("unhandledrejection", (e) => report("unhandledrejection: " + (e.reason?.stack || e.reason)));
        let Maou3DStage, MaouAnimeMappaEngine, exportDeterministicMp4Video;

        const SCRIPT = ${JSON.stringify(enrichedScript)};

        function arrayBufferToBase64(buffer) {
          const bytes = new Uint8Array(buffer);
          let binary = "";
          const chunk = 0x8000;
          for (let i = 0; i < bytes.length; i += chunk) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
          }
          return btoa(binary);
        }

        function createSyntheticSpeechBuffer(durationSec = 1.2, freq = 155, peakAmp = 0.85) {
          const sr = 48000;
          const len = Math.floor(sr * durationSec);
          const ctx = new OfflineAudioContext(1, len, sr);
          const buf = ctx.createBuffer(1, len, sr);
          const ch = buf.getChannelData(0);
          for (let i = 0; i < len; i++) {
            const t = i / sr;
            const env = Math.min(1, t / 0.04) * Math.min(1, (durationSec - t) / 0.05);
            ch[i] = Math.sin(2 * Math.PI * freq * t) * peakAmp * env;
          }
          return buf;
        }

        (async () => {
          try {
            ({ Maou3DStage } = await import("/scene3d.js"));
            ({ MaouAnimeMappaEngine } = await import("/anime-mappa-engine.js"));
            ({ exportDeterministicMp4Video } = await import("/video-engine/mp4-video-exporter.js"));
            const stage = new Maou3DStage(540, 960);

            // ----------------------------------------------------------------
            // TEST 1: CHARACTER WALKING SCENE (walk_approach + tracking_shot)
            // ----------------------------------------------------------------
            const walkScene = SCRIPT.scenes[0];
            const walkSamples = [];
            const walkDur = 4.0;
            for (let i = 0; i <= 20; i++) {
              const t = (i / 20) * walkDur;
              stage.renderFrame(walkScene, SCRIPT.topic, t, t, 0.35, walkDur);
              walkSamples.push(JSON.parse(JSON.stringify(stage.lastFrameTelemetry)));
            }

            // ----------------------------------------------------------------
            // TEST 2: CHARACTER PICKING UP OBJECT (pickup_drink 6 steps + IK + finger grasp)
            // ----------------------------------------------------------------
            const pickupScene = SCRIPT.scenes[1];
            const pickupSamples = [];
            const pickupDur = 4.8;
            for (let i = 0; i <= 30; i++) {
              const t = (i / 30) * pickupDur;
              stage.renderFrame(pickupScene, SCRIPT.topic, 10 + t, t, 0.45, pickupDur);
              pickupSamples.push(JSON.parse(JSON.stringify(stage.lastFrameTelemetry)));
            }

            // ----------------------------------------------------------------
            // TEST 3A: ENVIRONMENT INTERACTION — PUSH / SLIDE WITH FRICTION
            // ----------------------------------------------------------------
            const pushScene = SCRIPT.scenes[2];
            const pushSamples = [];
            const pushDur = 4.4;
            for (let i = 0; i <= 22; i++) {
              const t = (i / 22) * pushDur;
              stage.renderFrame(pushScene, SCRIPT.topic, 20 + t, t, 0.4, pushDur);
              pushSamples.push(JSON.parse(JSON.stringify(stage.lastFrameTelemetry)));
            }

            // ----------------------------------------------------------------
            // TEST 3B: ENVIRONMENT INTERACTION — DROP / GRAVITY + FLOOR BOUNCE
            // ----------------------------------------------------------------
            const dropScene = SCRIPT.__dropScene;
            const dropSamples = [];
            const dropDur = 4.0;
            for (let i = 0; i <= 28; i++) {
              const t = (i / 28) * dropDur;
              stage.renderFrame(dropScene, SCRIPT.topic, 30 + t, t, 0.3, dropDur);
              dropSamples.push(JSON.parse(JSON.stringify(stage.lastFrameTelemetry)));
            }

            // ----------------------------------------------------------------
            // TEST 4 & 5: MULTI-SCENE CHARACTER CONSISTENCY (3D + 2D MAPPA SAKUGA)
            // ----------------------------------------------------------------
            const multiScene3dHashes = [];
            for (let idx = 0; idx < SCRIPT.scenes.length; idx++) {
              stage.renderFrame(SCRIPT.scenes[idx], SCRIPT.topic, idx * 5 + 1.5, 1.5, 0.4, 4.5);
              multiScene3dHashes.push(stage.lastFrameTelemetry.characterIdentityHash);
            }

            const mappa = new MaouAnimeMappaEngine(540, 960);
            await Promise.all(mappa.preloadPromises);
            const bpWalk = {
              engine: "anime-mappa-2d",
              haikeiBg: "anime_lab",
              characterPose: "pose_default_smirk",
              shotLayout: "dramatic_closeup_domain",
              enableAlternatingCutaway: false,
              characterConsistencyLock: { identityHash: "maou_lock_hash_v1" },
              animationPlan: {
                motionInstructions: { activity: "walk_approach" },
                facialExpression: { gazeTarget: "target_object" }
              }
            };
            const bpShock = {
              ...bpWalk,
              characterPose: "pose_shock_panic",
              animationPlan: {
                motionInstructions: { activity: "panic_recoil" },
                facialExpression: { gazeTarget: "camera" }
              }
            };
            mappa.renderFrame(bpWalk, "s2d_1", 1.0, 1.0, 4.0, 0.4, { showCharacter: true });
            const tel2dWalk = JSON.parse(JSON.stringify(mappa.last2DTelemetry));
            // Switch pose at t=1.06, then sample mid-transition at t=1.12 -> verify smooth pose blend (0 < alpha < 1) & settle at t=1.30
            mappa.renderFrame(bpShock, "s2d_2", 1.06, 0.06, 4.0, 0.65, { showCharacter: true });
            mappa.renderFrame(bpShock, "s2d_2", 1.12, 0.12, 4.0, 0.65, { showCharacter: true });
            const tel2dShockTransition = JSON.parse(JSON.stringify(mappa.last2DTelemetry));
            mappa.renderFrame(bpShock, "s2d_2", 1.30, 0.30, 4.0, 0.65, { showCharacter: true });
            const tel2dShockSettled = JSON.parse(JSON.stringify(mappa.last2DTelemetry));

            // ----------------------------------------------------------------
            // TEST 7 & 8: REAL 30 FPS DETERMINISTIC MP4 EXPORT (9:16 + 16:9 + ANTI-CLIPPING + BLANK-FRAME GUARD)
            // ----------------------------------------------------------------
            const exportCanvas = document.createElement("canvas");
            exportCanvas.width = 360;
            exportCanvas.height = 640;
            const ectx = exportCanvas.getContext("2d");
            stage.resize(360, 640);

            // Include an intentionally hot 1.38 peak signal on scene 1 to test compressor + soft-limiter!
            const timings916 = [
              { sceneIndex: 0, durationSec: 0.8, audioBuffer: createSyntheticSpeechBuffer(0.75, 145, 0.82) },
              { sceneIndex: 1, durationSec: 0.9, audioBuffer: createSyntheticSpeechBuffer(0.85, 175, 1.38) },
              { sceneIndex: 2, durationSec: 0.8, audioBuffer: createSyntheticSpeechBuffer(0.75, 160, 0.88) }
            ];

            let injectedBlankOnce = false;
            const mp4Vertical = await exportDeterministicMp4Video({
              canvas: exportCanvas,
              sceneTimings: timings916,
              fps: 30,
              width: 360,
              height: 640,
              includeBgm: true,
              renderAtTime: async ({ sceneIndex, tSec, sceneElapsedSec, sceneDurationSec }) => {
                if (!injectedBlankOnce && tSec >= 0.40) {
                  // Deliberately clear exportCanvas to transparent zero once to verify Blank-Frame Guard!
                  injectedBlankOnce = true;
                  ectx.clearRect(0, 0, exportCanvas.width, exportCanvas.height);
                  return;
                }
                const sc = SCRIPT.scenes[sceneIndex] || SCRIPT.scenes[0];
                stage.renderFrame(sc, SCRIPT.topic, tSec, sceneElapsedSec, 0.5, sceneDurationSec);
                ectx.drawImage(stage.domElement, 0, 0, exportCanvas.width, exportCanvas.height);
              }
            });

            const mp4BytesB64 = mp4Vertical.ok
              ? arrayBufferToBase64(await mp4Vertical.blob.arrayBuffer())
              : null;

            // Also verify 16:9 Landscape aspect ratio export
            exportCanvas.width = 640;
            exportCanvas.height = 360;
            stage.resize(640, 360);
            const mp4Landscape = await exportDeterministicMp4Video({
              canvas: exportCanvas,
              sceneTimings: [{ sceneIndex: 0, durationSec: 0.6, audioBuffer: createSyntheticSpeechBuffer(0.55, 150, 0.75) }],
              fps: 30,
              width: 640,
              height: 360,
              includeBgm: false,
              renderAtTime: async ({ sceneIndex, tSec, sceneElapsedSec, sceneDurationSec }) => {
                const sc = SCRIPT.scenes[sceneIndex] || SCRIPT.scenes[0];
                stage.renderFrame(sc, SCRIPT.topic, tSec, sceneElapsedSec, 0.4, sceneDurationSec);
                ectx.drawImage(stage.domElement, 0, 0, exportCanvas.width, exportCanvas.height);
              }
            });

            await fetch("/__report_master", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ok: true,
                walkSamples,
                pickupSamples,
                pushSamples,
                dropSamples,
                multiScene3dHashes,
                tel2dWalk,
                tel2dShockTransition,
                tel2dShockSettled,
                mp4VerticalMeta: {
                  ok: mp4Vertical.ok,
                  reason: mp4Vertical.reason || null,
                  width: mp4Vertical.width,
                  height: mp4Vertical.height,
                  aspectRatio: mp4Vertical.aspectRatio,
                  fps: mp4Vertical.fps,
                  frames: mp4Vertical.frames,
                  videoDurationSec: mp4Vertical.videoDurationSec,
                  audioDurationSec: mp4Vertical.audioDurationSec,
                  avSyncDeltaMs: mp4Vertical.avSyncDeltaMs,
                  maxAudioPeak: mp4Vertical.maxAudioPeak,
                  clippedSamplesPrevented: mp4Vertical.clippedSamplesPrevented,
                  blankFramesPrevented: mp4Vertical.blankFramesPrevented,
                  hasAudio: mp4Vertical.hasAudio,
                  byteLength: mp4Vertical.blob?.size || 0
                },
                mp4BytesB64,
                mp4LandscapeMeta: {
                  ok: mp4Landscape.ok,
                  width: mp4Landscape.width,
                  height: mp4Landscape.height,
                  aspectRatio: mp4Landscape.aspectRatio,
                  frames: mp4Landscape.frames,
                  byteLength: mp4Landscape.blob?.size || 0
                }
              })
            });
          } catch (err) {
            await fetch("/__report_master", {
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
  const prof = path.join(OUT_DIR, "prof_master");
  fs.mkdirSync(prof, { recursive: true });

  const chrome = spawn(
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
      `http://127.0.0.1:${port}/verify-master`
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  try {
    const rep = await Promise.race([
      reportPromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error("Headless Chrome master verify timeout (120s)")), 120000))
    ]);
    if (!rep.ok) {
      throw new Error(`Browser harness error:\n${rep.error}`);
    }

    // ----------------------------------------------------------------------
    // ASSERT TEST 1: WALKING SCENE
    // ----------------------------------------------------------------------
    const wStart = rep.walkSamples[0];
    const wEnd = rep.walkSamples[rep.walkSamples.length - 1];
    const walkDisp = Math.hypot(
      wEnd.worker.rootX - wStart.worker.rootX,
      wEnd.worker.rootZ - wStart.worker.rootZ
    );
    const maxLKnee = Math.max(...rep.walkSamples.map((s) => s.worker.leftKneeRotX));
    const maxRKnee = Math.max(...rep.walkSamples.map((s) => s.worker.rightKneeRotX));
    const hasOppositeStride = rep.walkSamples.some(
      (s) => s.worker.leftLegRotX * s.worker.rightLegRotX < -0.02
    );
    const camTrackDisp = Math.hypot(wEnd.camera.x - wStart.camera.x, wEnd.camera.z - wStart.camera.z);

    assert.ok(walkDisp > 0.5, `Walking character must translate >0.5m, got ${walkDisp.toFixed(3)}m`);
    assert.ok(maxLKnee > 0.3 && maxRKnee > 0.3, `Articulated knees must flex >0.3 rad during walk, got L=${maxLKnee}, R=${maxRKnee}`);
    assert.ok(hasOppositeStride, "Left and right thighs must swing in opposite phases during walking gait");
    assert.equal(wStart.activity, "walk_approach", `Telemetry activity must be walk_approach, got ${wStart.activity}`);
    assert.ok(camTrackDisp > 0.1, `Camera must move while following walking character (>0.1m), got ${camTrackDisp.toFixed(3)}m`);
    console.log(
      `  ✅ [Test 1: Character Walking] PASSED! (displacement=${walkDisp.toFixed(2)}m, kneeFlex=${maxLKnee.toFixed(2)}rad, camMove=${camTrackDisp.toFixed(2)}m, shot=${wStart.shot})`
    );

    // ----------------------------------------------------------------------
    // ASSERT TEST 2: PICKING UP & DRINKING OBJECT (6 STEPS + IK + FINGER GRASP)
    // ----------------------------------------------------------------------
    assert.equal(rep.pickupSamples[0].activity, "pickup_drink");
    const stepsSeen = Array.from(new Set(rep.pickupSamples.map((s) => s.motionStep)));
    for (const expectedStep of ["look_at_object", "reach_hand_ik", "open_grasp", "lift_object", "bring_to_mouth", "return_place"]) {
      assert.ok(
        stepsSeen.includes(expectedStep),
        `pickup_drink missing sub-step '${expectedStep}', saw: ${JSON.stringify(stepsSeen)}`
      );
    }
    const ikReachedAny = rep.pickupSamples.some((s) => s.worker.ikReachedTarget === true);
    assert.ok(ikReachedAny, "Analytical 2-bone arm IK must reach the target cup!");

    const minCurl = Math.min(...rep.pickupSamples.map((s) => s.worker.rightFingerCurl));
    const maxCurl = Math.max(...rep.pickupSamples.map((s) => s.worker.rightFingerCurl));
    assert.ok(minCurl <= 0.25 && maxCurl >= 0.85, `Fingers must open (${minCurl}) then curl closed (${maxCurl}) on grasp!`);

    const cupFrames = rep.pickupSamples.filter((s) => s.interactedObject?.pos);
    assert.ok(cupFrames.length > 10, "Interacted cup telemetry must be present");
    const cupYs = cupFrames.map((s) => s.interactedObject.pos[1]);
    const startCupY = cupYs[0];
    const maxCupRise = Math.max(...cupYs) - startCupY;
    const endCupDelta = Math.abs(cupYs[cupYs.length - 1] - startCupY);
    assert.ok(maxCupRise > 0.2, `Cup must be lifted toward mouth (>0.2m rise), got ${maxCupRise.toFixed(3)}m`);
    assert.ok(endCupDelta < 0.06, `Cup must be placed back on table at end (delta<0.06m), got ${endCupDelta.toFixed(3)}m`);

    // Palm-to-object contact lock while carried
    const carriedFrames = rep.pickupSamples.filter((s) => s.interactedObject?.reaction === "carried");
    assert.ok(carriedFrames.length > 0, "Cup must be in 'carried' state during lift/bring-to-mouth");
    let maxHandObjDist = 0;
    for (const cf of carriedFrames) {
      const [hx, hy, hz] = cf.worker.handWorldPos;
      const [ox, oy, oz] = cf.interactedObject.pos;
      maxHandObjDist = Math.max(maxHandObjDist, Math.hypot(hx - ox, hy - oy, hz - oz));
    }
    assert.ok(maxHandObjDist < 0.15, `Carried cup must stay near rightHandSocket (<0.15m), got max ${maxHandObjDist.toFixed(3)}m`);
    console.log(
      `  ✅ [Test 2: Picking Up & Drinking Object] PASSED! (6 steps, IK reached, fingerCurl ${minCurl.toFixed(2)}→${maxCurl.toFixed(2)}, cupRise=${maxCupRise.toFixed(2)}m, handLock<=${maxHandObjDist.toFixed(3)}m)`
    );

    // ----------------------------------------------------------------------
    // ASSERT TEST 3: ENVIRONMENT INTERACTION (PUSH FRICTION + DROP GRAVITY BOUNCE)
    // ----------------------------------------------------------------------
    const pushFrames = rep.pushSamples.filter((s) => s.interactedObject?.pos);
    assert.equal(rep.pushSamples[0].activity, "push_slide");
    const pushXs = pushFrames.map((s) => s.interactedObject.pos[0]);
    const pushYs = pushFrames.map((s) => s.interactedObject.pos[1]);
    const pushSlide = pushXs[pushXs.length - 1] - pushXs[0];
    assert.ok(pushSlide > 0.12, `Pushed crate must slide >0.12m, got ${pushSlide.toFixed(3)}m`);
    assert.ok(Math.min(...pushYs) >= pushYs[0] - 0.005, "Pushed crate must never sink below its support surface");
    assert.ok(pushFrames.some((s) => s.interactedObject.reaction === "pushed"));

    assert.equal(rep.dropSamples[0].activity, "drop_release");
    const dropFrames = rep.dropSamples.filter((s) => s.interactedObject?.pos);
    const dropYs = dropFrames.map((s) => s.interactedObject.pos[1]);
    const supportY = dropFrames[0].interactedObject.supportContactY ?? dropYs[dropYs.length - 1];
    const maxDropRise = Math.max(...dropYs) - supportY;
    const minDropRel = Math.min(...dropYs) - supportY;
    const finalDropRel = dropYs[dropYs.length - 1] - supportY;
    assert.ok(dropFrames.some((s) => s.interactedObject.reaction === "dropped"), "Ball must enter 'dropped' (gravity) state");
    assert.ok(maxDropRise > 0.25, `Dropped ball must start elevated (>0.25m above support), got ${maxDropRise.toFixed(3)}m`);
    assert.ok(minDropRel >= -0.005, `Dropped ball must never penetrate floor/support, rel minY=${minDropRel.toFixed(4)}`);
    assert.ok(Math.abs(finalDropRel) <= 0.05, `Dropped ball must settle grounded after damped bounce, rel finalY=${finalDropRel.toFixed(4)}`);
    console.log(
      `  ✅ [Test 3: Environment Physics Interaction] PASSED! (pushSlide=+${pushSlide.toFixed(2)}m, dropPeak=+${maxDropRise.toFixed(2)}m → rest=${finalDropRel.toFixed(3)}m, g=9.81 analytic)`
    );

    // ----------------------------------------------------------------------
    // ASSERT TEST 4 & 5: MULTI-SCENE CONSISTENCY (3D + 2D MAPPA)
    // ----------------------------------------------------------------------
    assert.equal(new Set(rep.multiScene3dHashes).size, 1, "3D WebGL characterIdentityHash must stay identical across all 4 scenes");
    assert.equal(rep.tel2dWalk.characterAnchorId, "mc_default.jpg");
    assert.equal(rep.tel2dWalk.characterIdentityHash, "maou_lock_hash_v1");
    assert.equal(rep.tel2dShockTransition.characterIdentityHash, "maou_lock_hash_v1");
    assert.ok(
      rep.tel2dShockTransition.poseTransitionAlpha > 0.2 && rep.tel2dShockTransition.poseTransitionAlpha < 0.8,
      `2D pose switch must blend via smooth anticipation transition (0.2 < alpha < 0.8), got ${rep.tel2dShockTransition.poseTransitionAlpha}`
    );
    assert.equal(rep.tel2dShockSettled.poseTransitionAlpha, 1, "2D pose transition must complete cleanly to 1.0 after 0.18s");
    const volProduct = rep.tel2dWalk.stretchY * rep.tel2dWalk.squashX * rep.tel2dWalk.squashX;
    assert.ok(Math.abs(volProduct - 1.0) < 0.02, `2D squash-and-stretch must preserve volume (~1.0), got ${volProduct.toFixed(4)}`);
    console.log(
      `  ✅ [Tests 4 & 5: Multi-Scene Character Consistency & 2D Sakuga Motion] PASSED! (3D hash=${rep.multiScene3dHashes[0]}, 2D anchor=${rep.tel2dWalk.characterAnchorId})`
    );

    // ----------------------------------------------------------------------
    // ASSERT TEST 7 & 8: DETERMINISTIC 30 FPS MP4 EXPORT, AV SYNC & BINARY BOXES
    // ----------------------------------------------------------------------
    const m916 = rep.mp4VerticalMeta;
    assert.equal(m916.ok, true, `9:16 MP4 export failed: ${m916.reason}`);
    assert.equal(m916.fps, 30);
    assert.equal(m916.aspectRatio, "9:16");
    assert.equal(m916.frames, 75, `Expected 75 frames for 2.5s @ 30fps, got ${m916.frames}`);
    assert.equal(m916.hasAudio, true, "MP4 export must include encoded AAC audio track");
    assert.ok(m916.avSyncDeltaMs < 25, `AV sync delta must be < 25ms, got ${m916.avSyncDeltaMs}ms`);
    assert.ok(m916.maxAudioPeak > 0.5 && m916.maxAudioPeak <= 0.985, `Audio peak must be soft-limited <=0.985 (zero clipping), got ${m916.maxAudioPeak}`);
    assert.ok(m916.blankFramesPrevented >= 1, `Blank-Frame Guard must catch & heal injected empty frame, got ${m916.blankFramesPrevented}`);
    assert.ok(m916.byteLength > 15000, `Exported MP4 binary size must be >15 KB, got ${m916.byteLength} bytes`);

    const mp4Buf = Buffer.from(rep.mp4BytesB64, "base64");
    const ascii = mp4Buf.toString("latin1");
    for (const boxTag of ["ftyp", "moov", "trak", "avc1", "mp4a", "mdat"]) {
      assert.ok(ascii.includes(boxTag), `Exported MP4 binary missing ISO-BMFF '${boxTag}' atom!`);
    }

    const m169 = rep.mp4LandscapeMeta;
    assert.equal(m169.ok, true);
    assert.equal(m169.aspectRatio, "16:9");
    assert.equal(m169.frames, 18);
    assert.ok(m169.byteLength > 8000);

    console.log(
      `  ✅ [Tests 7 & 8: Deterministic 30 FPS MP4 Export & AV Sync] PASSED! (9:16=${m916.byteLength}B, 16:9=${m169.byteLength}B, avDelta=${m916.avSyncDeltaMs}ms, peak=${m916.maxAudioPeak}, blankHealed=${m916.blankFramesPrevented})`
    );
  } finally {
    try {
      chrome.kill();
    } catch {}
    server.close();
    await new Promise((r) => setTimeout(r, 400));
    try {
      fs.rmSync(OUT_DIR, { recursive: true, force: true });
    } catch {}
  }
}

(async () => {
  try {
    const enriched = await runBackendSuites();
    await runBrowserWebGlAndMp4Suites(enriched);
    console.log("\n🎉 ALL 8 MASTER PROMPT ACCEPTANCE TESTS PASSED 100%!");
    process.exit(0);
  } catch (err) {
    console.error("\n❌ MASTER PROMPT VERIFICATION FAILED:", err);
    process.exit(1);
  }
})();
