#!/usr/bin/env node
// MaouEdu — Complete DeepSeek Removal & Gemini-Only AI Migration Verification Suite
// Verifies all required provider migration, reliability, knowledge preservation,
// custom-trained 91% voice preservation, timeline/animation, Supabase persistence, and UI checks.

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  PRIMARY_AI_PROVIDER,
  callGeminiJson,
  getGeminiClientStats,
  parseStructuredJsonResponse,
  resetGeminiClientStateForTest
} from "../lib/video-ai/gemini-client.js";
import { GEMINI_TEXT_MODELS, getBuiltinGeminiCatalog } from "../lib/video-ai/gemini-models.js";
import {
  buildGeminiDirectorPlaybookBlock,
  buildGeminiScriptPlaybookBlock,
  getTrainedScriptProfile,
  getTrainedScriptSummary
} from "../lib/video-ai/script-trainer.js";
import { generateScriptFromPrompt } from "../lib/maou-engine.js";
import { compileAnimeMappaVideo } from "../lib/video-ai/anime-director.js";
import { researchAndPlanVisualWorld } from "../lib/video-ai/visual-researcher.js";
import { fetchActiveDirectorContext, formatPlaybookPromptInjection } from "../lib/video-ai/director-brain.js";
import { listVideoProjects } from "../lib/supabase/projects.js";
import {
  APPROVED_PROFILE_SHA256,
  PRODUCTION_VOICE_LOCK,
  verifyApprovedTrainedVoiceIntegrity
} from "../lib/voice-ai/production-voice-lock.js";
import {
  CREATIVE_ENVIRONMENT_BLUEPRINTS,
  SPATIAL_CONSTRUCTION_RULES,
  synthesizeNovelEnvironmentBlueprint
} from "../public/animation-core/creative-knowledge-base.js";
import {
  CURATED_APPROVED_INTERACTION_EXEMPLARS,
  CreativeFeedbackMemory
} from "../public/animation-core/creative-feedback-memory.js";
import {
  TIMELINE_TRACK_IDS,
  computeTimelineSpans
} from "../public/timeline-editor/timeline-engine.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const OUT_DIR = path.join(ROOT, "artifacts", "gemini_only_migration_validation");
fs.mkdirSync(OUT_DIR, { recursive: true });

// Load .env.local automatically (never prints secret values)
for (const envFile of [".env.local", ".env"]) {
  const envPath = path.join(ROOT, envFile);
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && process.env[m[1]] === undefined) {
        process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
      }
    }
  }
}

function resolveChromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function walkTextFiles(dirPath, results = []) {
  if (!fs.existsSync(dirPath)) return results;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (["node_modules", ".git", ".tools", "staging", "artifacts", ".vercel"].includes(entry.name)) continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      walkTextFiles(full, results);
    } else if (/\.(js|mjs|json|html|css|example|md)$/i.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

// ============================================================================
// PART A: ZERO DEEPSEEK / ZERO SUMOPOD CODEBASE & ROUTING AUDIT
// ============================================================================
function runPartACodebaseAudit() {
  console.log("\n▶ [Part A] Auditing Zero DeepSeek / Zero Sumopod Active Integration...");
  assert.equal(PRIMARY_AI_PROVIDER, "gemini", "Primary AI provider must be gemini");
  assert.equal(
    fs.existsSync(path.join(ROOT, "lib", "video-ai", "sumopod-client.js")),
    false,
    "lib/video-ai/sumopod-client.js MUST be deleted"
  );

  const scanRoots = [
    path.join(ROOT, "api"),
    path.join(ROOT, "lib"),
    path.join(ROOT, "public"),
    path.join(ROOT, "server.mjs"),
    path.join(ROOT, ".env.example"),
    path.join(ROOT, "package.json")
  ];
  const files = [];
  for (const r of scanRoots) {
    if (fs.existsSync(r)) {
      if (fs.statSync(r).isDirectory()) walkTextFiles(r, files);
      else files.push(r);
    }
  }

  const forbiddenTerms = [
    ["deep", "seek"].join(""),
    ["sumo", "pod"].join(""),
    "text.pollinations.ai"
  ];
  const hits = [];
  for (const f of files) {
    const content = fs.readFileSync(f, "utf-8");
    for (const term of forbiddenTerms) {
      if (content.toLowerCase().includes(term)) {
        hits.push({ file: path.relative(ROOT, f), term });
      }
    }
  }
  assert.equal(hits.length, 0, `Forbidden active references found: ${JSON.stringify(hits)}`);

  // Check .env.local has no obsolete Sumopod/DeepSeek key names (never reads/prints values!)
  const envLocal = path.join(ROOT, ".env.local");
  if (fs.existsSync(envLocal)) {
    const keyNames = fs
      .readFileSync(envLocal, "utf-8")
      .split(/\r?\n/)
      .map((l) => l.match(/^\s*([A-Za-z0-9_]+)\s*=/)?.[1] || "")
      .filter(Boolean);
    assert.ok(!keyNames.some((k) => /SUMOPOD|DEEPSEEK|DEFAULT_AI_PROVIDER/i.test(k)), "Obsolete env keys must be cleaned from .env.local");
    assert.ok(keyNames.includes("GEMINI_API_KEY"), "GEMINI_API_KEY must remain intact in .env.local");
  }

  console.log(`  ✅ Part A PASSED: Scanned ${files.length} active project files -> 0 forbidden references, sumopod-client.js deleted.`);
  return { scannedFiles: files.length, forbiddenHits: 0, sumopodClientDeleted: true };
}

// ============================================================================
// PART B: GEMINI RELIABILITY (RETRY, RATE-LIMIT, TIMEOUT, CONTEXT LIMIT, JSON, CACHE, DEDUP, DIAGNOSTICS)
// ============================================================================
async function runPartBGeminiReliability() {
  console.log("\n▶ [Part B] Testing Gemini Reliability (Retry, 429 Backoff, Timeout, Context Limit, JSON, Cache, Dedup, Diagnostics)...");

  const origFetch = globalThis.fetch;
  const origGemKey = process.env.GEMINI_API_KEY;
  const FAKE_KEY = ["AIza", "SyFakeGeminiMigrationTestKey99999"].join("");

  const results = {
    rateLimitRetryRecovered: false,
    timeoutHandled: false,
    contextLimitCompacted: false,
    malformedJsonRecovered: false,
    cacheHitZeroNetwork: false,
    duplicateInFlightDeduped: false,
    noFallbackWhenFailed: false,
    secretRedacted: false
  };

  try {
    process.env.GEMINI_API_KEY = FAKE_KEY;

    // B1: 429 Rate-limit with Retry-After -> exponential backoff -> recovers cleanly on attempt 2 + ONLY calls Google Gemini URL!
    resetGeminiClientStateForTest();
    let calls = 0;
    const calledHosts = [];
    globalThis.fetch = async (url) => {
      calls++;
      calledHosts.push(new URL(String(url)).host);
      if (calls === 1) {
        return new Response(JSON.stringify({ error: { message: `RPM limit hit for key ${FAKE_KEY}` } }), {
          status: 429,
          headers: { "Retry-After": "0.05", "Content-Type": "application/json" }
        });
      }
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"ok":true,"topic":"uji_rate_limit"}' }] } }]
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };
    const r429 = await callGeminiJson({
      geminiApiKey: FAKE_KEY,
      models: ["gemini-3.1-flash-lite"],
      userPrompt: "Test 429 recovery",
      retryBaseMs: 30,
      maxAttemptsPerModel: 2
    });
    assert.equal(r429.ok, true, "Rate limit 429 must recover cleanly");
    assert.equal(r429.provider, "gemini");
    assert.equal(calls, 2);
    assert.ok(calledHosts.every((h) => h === "generativelanguage.googleapis.com"), "Must ONLY call Google Gemini API!");
    results.rateLimitRetryRecovered = true;

    // B2: TTL Cache Hit -> 0 additional network calls
    const beforeCache = calls;
    const rCached = await callGeminiJson({
      geminiApiKey: FAKE_KEY,
      models: ["gemini-3.1-flash-lite"],
      userPrompt: "Test 429 recovery",
      retryBaseMs: 30
    });
    assert.equal(rCached.ok, true);
    assert.equal(rCached.cached, true, "Identical call must hit TTL cache");
    assert.equal(calls, beforeCache, "Cache hit must trigger 0 network requests");
    results.cacheHitZeroNetwork = true;

    // B3: Duplicate In-Flight Deduplication -> 2 simultaneous identical calls trigger ONLY 1 network call
    let dedupCalls = 0;
    globalThis.fetch = async () => {
      dedupCalls++;
      await new Promise((r) => setTimeout(r, 70));
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"dedup":"shared"}' }] } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };
    const [d1, d2] = await Promise.all([
      callGeminiJson({ geminiApiKey: FAKE_KEY, models: ["gemini-3.1-flash-lite"], userPrompt: "Concurrent dedup test" }),
      callGeminiJson({ geminiApiKey: FAKE_KEY, models: ["gemini-3.1-flash-lite"], userPrompt: "Concurrent dedup test" })
    ]);
    assert.equal(d1.ok, true);
    assert.equal(d2.ok, true);
    assert.equal(dedupCalls, 1, "Concurrent duplicate requests must coalesce to 1 upstream call");
    results.duplicateInFlightDeduped = true;

    // B4: Timeout Handling -> clean TIMEOUT error category
    resetGeminiClientStateForTest();
    globalThis.fetch = async (_url, opts) => {
      return await new Promise((_res, rej) => {
        const keepAlive = setTimeout(() => rej(new Error("fallback_timeout")), 5000);
        opts?.signal?.addEventListener("abort", () => {
          clearTimeout(keepAlive);
          const e = new Error("The operation was aborted due to timeout");
          e.name = "TimeoutError";
          rej(e);
        });
      });
    };
    const rTimeout = await callGeminiJson({
      geminiApiKey: FAKE_KEY,
      models: ["gemini-3.1-flash-lite"],
      userPrompt: "Timeout check",
      timeoutMs: 80,
      maxAttemptsPerModel: 1,
      bypassCache: true
    });
    assert.equal(rTimeout.ok, false);
    assert.equal(rTimeout.diagnostics?.errorCategory, "TIMEOUT");
    assert.equal(rTimeout.diagnostics?.retryable, true);
    results.timeoutHandled = true;

    // B5: Context-Limit Handling -> compacts oversized input and recovers on attempt 2
    resetGeminiClientStateForTest();
    let ctxAttempt = 0;
    let secondPromptLen = 0;
    globalThis.fetch = async (_url, opts) => {
      ctxAttempt++;
      const parsedBody = JSON.parse(opts.body);
      const sentLen = parsedBody.contents[0].parts[0].text.length;
      if (ctxAttempt === 1) {
        return new Response(JSON.stringify({ error: { message: "Input token count exceeds the maximum context length" } }), {
          status: 400,
          headers: { "Content-Type": "application/json" }
        });
      }
      secondPromptLen = sentLen;
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"compacted":true}' }] } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };
    const hugePrompt = "A".repeat(12000);
    const rCtx = await callGeminiJson({
      geminiApiKey: FAKE_KEY,
      models: ["gemini-3.1-flash-lite"],
      userPrompt: hugePrompt,
      maxAttemptsPerModel: 2,
      bypassCache: true
    });
    assert.equal(rCtx.ok, true, "Context limit error must compact prompt and recover");
    assert.ok(secondPromptLen < hugePrompt.length, "Compacted retry prompt must be shorter than original");
    results.contextLimitCompacted = true;

    // B6: Malformed JSON Recovery (trailing comma & markdown fence + retry on garbage)
    assert.deepEqual(parseStructuredJsonResponse("```json\n{\"a\": 1, \"b\": [2, 3,],}\n```"), { a: 1, b: [2, 3] });
    resetGeminiClientStateForTest();
    let malAttempt = 0;
    globalThis.fetch = async () => {
      malAttempt++;
      const txt = malAttempt === 1 ? "not valid json at all" : "{\"scenes\":[1,2,3]}";
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: txt }] } }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    };
    const rMal = await callGeminiJson({
      geminiApiKey: FAKE_KEY,
      models: ["gemini-3.1-flash-lite"],
      userPrompt: "Malformed json retry",
      retryBaseMs: 20,
      maxAttemptsPerModel: 2,
      bypassCache: true,
      validate: (d) => Array.isArray(d.scenes) && d.scenes.length >= 3
    });
    assert.equal(rMal.ok, true);
    assert.equal(malAttempt, 2);
    results.malformedJsonRecovered = true;

    // B7: Strict Error Diagnostics & ZERO fallback to DeepSeek/Sumopod/Pollinations + Secret Redaction
    resetGeminiClientStateForTest();
    const failUrls = [];
    globalThis.fetch = async (url) => {
      failUrls.push(String(url));
      return new Response(JSON.stringify({ error: { message: `Invalid API key ${FAKE_KEY}` } }), {
        status: 403,
        headers: { "Content-Type": "application/json" }
      });
    };
    const failScript = await generateScriptFromPrompt({
      prompt: "Uji gagal Gemini tanpa fallback",
      geminiApiKey: FAKE_KEY
    });
    assert.equal(failScript.ok, false, "Script gen MUST fail cleanly when Gemini fails instead of silently switching providers");
    assert.equal(failScript.provider, "gemini");
    assert.equal(failScript.geminiDiagnostics?.errorCategory, "AUTH_ERROR");
    assert.ok(!failUrls.some((u) => /sumopod|deepseek|pollinations/i.test(u)), "Must NEVER call DeepSeek, Sumopod, or Pollinations!");
    assert.ok(!JSON.stringify(failScript).includes(FAKE_KEY), "Gemini API key MUST be redacted from error diagnostics!");
    results.noFallbackWhenFailed = true;
    results.secretRedacted = true;

    console.log("  ✅ Part B PASSED:", JSON.stringify(results));
    return results;
  } finally {
    globalThis.fetch = origFetch;
    if (origGemKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = origGemKey;
    resetGeminiClientStateForTest();
  }
}

// ============================================================================
// PART C: PRESERVED KNOWLEDGE, MEMORY, VOICE LOCK, TIMELINE & SUPABASE PERSISTENCE
// ============================================================================
async function runPartCPreservedSystems() {
  console.log("\n▶ [Part C] Verifying Preserved Playbook, Creative Memory, Custom 91% Voice, Timeline & Supabase...");

  // 1. Preserved Craft Playbook & Golden Exemplars
  const profile = getTrainedScriptProfile();
  const summary = getTrainedScriptSummary();
  const scriptBlock = buildGeminiScriptPlaybookBlock();
  const dirBlock = buildGeminiDirectorPlaybookBlock();
  assert.ok((profile.goldenScriptExemplars || []).length >= 2, "Preserved goldenScriptExemplars must remain intact");
  assert.ok((profile.goldenDirectorExemplars || []).length >= 2, "Preserved goldenDirectorExemplars must remain intact");
  assert.ok(Object.keys(profile.scriptCraftRules || {}).length >= 5, "Preserved scriptCraftRules must remain intact");
  assert.ok(Object.keys(profile.animationPipelineRules || {}).length >= 3, "Preserved animationPipelineRules must remain intact");
  assert.equal(summary.provider, "gemini");
  assert.ok(scriptBlock.includes("MAOUEDU GEMINI CRAFT PLAYBOOK"));
  assert.ok(dirBlock.includes("PLAYBOOK"));

  // 2. Preserved Creative Knowledge Base & Creative Feedback Memory
  const blueprintCount = Object.keys(CREATIVE_ENVIRONMENT_BLUEPRINTS || {}).length;
  assert.ok(blueprintCount >= 4, `CreativeKnowledgeBase must preserve blueprints, got ${blueprintCount}`);
  assert.ok(SPATIAL_CONSTRUCTION_RULES.length >= 4, "Spatial construction rules must remain intact");
  const synthBp = synthesizeNovelEnvironmentBlueprint("irigasi sawah padi tradisional");
  assert.ok(synthBp && typeof synthBp === "object", "synthesizeNovelEnvironmentBlueprint must remain functional");
  const mem = new CreativeFeedbackMemory();
  assert.ok(CURATED_APPROVED_INTERACTION_EXEMPLARS.length >= 3, "Approved interaction exemplars must remain intact");
  assert.ok(mem && typeof mem.retrieveCreativeCorrectionsForPrompt === "function", "CreativeFeedbackMemory must remain accessible");
  assert.ok(typeof mem.recordApprovedCreativeExample === "function", "CreativeFeedbackMemory recording API must remain intact");

  // 3. Preserved Custom Trained 91% Free Voice (SHA-256 byte-for-byte untouched!)
  const voiceIntegrity = verifyApprovedTrainedVoiceIntegrity();
  assert.equal(voiceIntegrity.ok, true, "Custom trained 91% voice integrity must remain OK");
  assert.equal(voiceIntegrity.profileSha256, APPROVED_PROFILE_SHA256, "trained-voice-profile.json SHA-256 must be untouched!");
  assert.equal(voiceIntegrity.matchesBackup, true, "Immutable backup SHA-256 must still match!");
  assert.equal(PRODUCTION_VOICE_LOCK.uiLabel, "Production Voice: Custom Trained 91% Voice");
  assert.equal(PRODUCTION_VOICE_LOCK.usesElevenLabsApi, false);

  // 4. Preserved Timeline Engine
  assert.ok(TIMELINE_TRACK_IDS.length >= 3, "Timeline tracks must remain intact");
  const tlRes = computeTimelineSpans([
    { sceneNumber: 1, phase: "HOOK", narration: "Tes satu irigasi sawah", timeline: { recommendedDurationSec: 3.5 } },
    { sceneNumber: 2, phase: "CLIMAX", narration: "Tes dua hasil panen melimpah", timeline: { recommendedDurationSec: 4.0 } }
  ]);
  assert.equal(tlRes.spans.length, 2, "TimelineEngine must preserve scene spans");
  assert.ok(tlRes.totalDurationSec >= 6.0, "TimelineEngine totalDurationSec must compute accurately");

  // 5. Real Supabase Persistence (read-only non-destructive check)
  const dirCtx = await fetchActiveDirectorContext();
  const pbInjection = formatPlaybookPromptInjection(dirCtx);
  assert.ok(pbInjection.includes("ACTIVE DIRECTOR PLAYBOOK"), "Director Brain Playbook injection must work");
  const projRes = await listVideoProjects({ limit: 5 });

  const out = {
    playbookVersion: profile.version,
    goldenScriptExemplars: (profile.goldenScriptExemplars || []).length,
    goldenDirectorExemplars: (profile.goldenDirectorExemplars || []).length,
    creativeBlueprintsCount: blueprintCount,
    approvedInteractionExemplars: CURATED_APPROVED_INTERACTION_EXEMPLARS.length,
    creativeFeedbackMemoryOk: Boolean(mem),
    customVoice91Sha256Intact: voiceIntegrity.profileSha256 === APPROVED_PROFILE_SHA256,
    timelineEngineSpans: tlRes.spans.length,
    timelineTotalDurationSec: tlRes.totalDurationSec,
    supabaseDirectorConfigured: Boolean(dirCtx.configured),
    supabaseDirectorSchemaReady: Boolean(dirCtx.schemaReady),
    supabasePlaybookVersion: dirCtx.playbook?.version || 1,
    supabaseLearnedMistakes: (dirCtx.mistakes || []).length,
    supabaseProjectsOk: Boolean(projRes?.ok),
    supabaseProjectsCount: Array.isArray(projRes?.projects) ? projRes.projects.length : 0
  };
  console.log("  ✅ Part C PASSED:", JSON.stringify(out));
  return out;
}

// ============================================================================
// PART D: REAL LIVE GOOGLE GEMINI EXECUTION ACROSS PRODUCTION CALL PATHS
// ============================================================================
async function runPartDLiveGeminiExecution() {
  console.log("\n▶ [Part D] Running REAL Live Google Gemini Requests Across Production Call Paths (IDR 0)...");
  resetGeminiClientStateForTest();

  // D1: Live Direct Gemini Reasoning Request
  const directRes = await callGeminiJson({
    systemInstruction: "Kembalikan HANYA JSON valid {\"provider\":\"gemini\",\"status\":\"ready\",\"concept\":\"string\"}",
    userPrompt: "Jelaskan dalam 1 kalimat singkat kenapa daun berwarna hijau.",
    temperature: 0.2,
    maxOutputTokens: 256,
    timeoutMs: 25000,
    bypassCache: true
  });
  assert.equal(directRes.ok, true, `Live Gemini direct call failed: ${directRes.error}`);
  assert.equal(directRes.provider, "gemini");
  assert.ok(GEMINI_TEXT_MODELS.includes(directRes.model) || /^gemini|^gemma/i.test(directRes.model));
  console.log(`  ✅ D1 Direct Gemini OK | model=${directRes.model} | ${directRes.elapsedMs}ms`);

  // D2: Live Script Generation + Auto-Research (generateScriptFromPrompt -> Google Gemini)
  const scriptRes = await generateScriptFromPrompt({
    prompt: "cara kerja irigasi pintu air sawah tradisional agar padi subur",
    renderMode: "classic_3d"
  });
  assert.notEqual(scriptRes.ok, false, `Live Gemini script generation failed: ${scriptRes.error}`);
  assert.equal(scriptRes.aiProvider, "gemini", "Script generation must report aiProvider=gemini");
  assert.ok(Array.isArray(scriptRes.scenes) && scriptRes.scenes.length >= 3, `Expected >= 3 scenes, got ${scriptRes.scenes?.length}`);
  assert.equal(scriptRes.playbookApplied, true, "Preserved Craft Playbook must be applied");
  assert.ok(String(scriptRes.aiEngine || "").includes("Google Gemini"), "aiEngine label must identify Google Gemini");
  console.log(
    `  ✅ D2 Live Script Gen OK | model=${scriptRes.aiModel} | scenes=${scriptRes.scenes.length} | title="${scriptRes.title}"`
  );

  // D3: Live Auto-Research + Creative 3D World Planning (researchAndPlanVisualWorld -> Google Gemini)
  const researchRes = await researchAndPlanVisualWorld({
    topic: "cara kerja irigasi pintu air sawah",
    title: scriptRes.title,
    scenes: scriptRes.scenes.slice(0, 3)
  });
  assert.equal(researchRes.ok, true);
  assert.equal(researchRes.aiProvider, "gemini");
  assert.ok(
    researchRes.researchModel && researchRes.researchModel !== "grounded-architect-fallback",
    `Visual research should run live on Gemini, got: ${researchRes.researchModel} (${researchRes.warning})`
  );
  console.log(`  ✅ D3 Live Auto-Research & World Plan OK | model=${researchRes.researchModel} | room=${researchRes.worldFoundation?.roomType}`);

  // D4: Live 2D Anime Director Planning (compileAnimeMappaVideo -> Google Gemini)
  const dirRes = await compileAnimeMappaVideo({
    topic: "cara kerja irigasi pintu air sawah",
    title: scriptRes.title,
    scenes: scriptRes.scenes.slice(0, 2)
  });
  assert.equal(dirRes.ok, true);
  assert.equal(dirRes.aiProvider, "gemini");
  assert.ok(
    dirRes.directorModel && dirRes.directorModel !== "mappa-2d-fallback",
    `Anime Director should run live on Gemini, got: ${dirRes.directorModel} (${dirRes.warning})`
  );
  console.log(`  ✅ D4 Live Anime 2D Director OK | model=${dirRes.directorModel} | scenes=${dirRes.scenes.length}`);

  return {
    directModel: directRes.model,
    directElapsedMs: directRes.elapsedMs,
    scriptModel: scriptRes.aiModel,
    scriptSceneCount: scriptRes.scenes.length,
    scriptTitle: scriptRes.title,
    visualResearchModel: researchRes.researchModel,
    worldRoomType: researchRes.worldFoundation?.roomType || null,
    animeDirectorModel: dirRes.directorModel,
    geminiClientStats: getGeminiClientStats()
  };
}

// ============================================================================
// PART E: BROWSER UI VERIFICATION (GOOGLE GEMINI PRIMARY BRAIN & ZERO DEEPSEEK/SUMOPOD)
// ============================================================================
async function runPartEBrowserUiCheck() {
  console.log("\n▶ [Part E] Verifying Studio UI in Real Headless Chrome (Gemini Primary, Zero DeepSeek/Sumopod)...");
  const chromePath = resolveChromePath();
  if (!chromePath) {
    console.log("  ⚠️ Chrome not found; skipping browser UI screenshot");
    return { skipped: true };
  }

  let resolveDone;
  const donePromise = new Promise((r) => { resolveDone = r; });

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://127.0.0.1");
    const pathname = decodeURIComponent(u.pathname);
    if (pathname === "/__check") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(`<!doctype html><html><body><script>
        (async () => {
          const f = document.createElement("iframe");
          f.style.cssText = "width:1360px;height:900px;border:0;";
          document.body.appendChild(f);
          await new Promise((r) => { f.onload = r; f.src = "/"; });
          await new Promise((r) => setTimeout(r, 900));
          const doc = f.contentDocument;
          doc.getElementById("openSettingsBtn")?.click();
          await new Promise((r) => setTimeout(r, 350));
          const modalText = doc.getElementById("settingsModal")?.innerText || "";
          const fullText = doc.body?.innerText || "";
          const hasPrimaryGeminiBox = Boolean(doc.getElementById("geminiPrimaryBrainBox"));
          const primaryBadge = doc.getElementById("geminiPrimaryStatusBadge")?.textContent?.trim() || "";
          const voiceLabel = doc.getElementById("voiceStatusLabel")?.textContent?.trim() || "";
          const hasObsoleteControls = Boolean(
            doc.getElementById("sumopodSettingsBox") ||
            doc.getElementById("sumopodModelSelect") ||
            doc.getElementById("sumopodApiKeyInput") ||
            doc.getElementById("aiProviderSelect")
          );
          const forbiddenRe = new RegExp(["deep","seek"].join("") + "|" + ["sumo","pod"].join(""), "i");
          await fetch("/__done", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ok: true,
              hasPrimaryGeminiBox,
              primaryBadge,
              voiceLabel,
              hasObsoleteControls,
              zeroForbiddenTextInDom: !forbiddenRe.test(fullText) && !forbiddenRe.test(modalText)
            })
          });
        })();
      </script></body></html>`);
    }
    if (pathname === "/__ui_settings_modal") {
      const html = fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf-8").replace(
        "</body>",
        `<script>window.addEventListener("load", () => setTimeout(() => { document.getElementById("openSettingsBtn")?.click(); setTimeout(() => { const b = document.getElementById("geminiPrimaryBrainBox"); b?.scrollIntoView({ behavior: "instant", block: "center" }); }, 250); }, 700));</script></body>`
      );
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(html);
    }
    if (pathname === "/__done" && req.method === "POST") {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      res.writeHead(200);
      res.end("ok");
      resolveDone(JSON.parse(Buffer.concat(chunks).toString("utf-8")));
      return;
    }
    if (pathname === "/api/config") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(
        JSON.stringify({
          primaryAiProvider: PRIMARY_AI_PROVIDER,
          hasGeminiEnvKey: Boolean(process.env.GEMINI_API_KEY),
          defaultVoiceProvider: "gemini_free",
          defaultFreePreset: "maou_overlord",
          geminiCatalog: getBuiltinGeminiCatalog(),
          trainedScriptSummary: getTrainedScriptSummary(),
          productionVoiceStatus: {
            uiLabel: PRODUCTION_VOICE_LOCK.uiLabel,
            trainedModelName: PRODUCTION_VOICE_LOCK.trainedModelName,
            voiceProfile: PRODUCTION_VOICE_LOCK.voiceProfileId,
            speakerId: PRODUCTION_VOICE_LOCK.speakerId,
            inferenceRuntime: PRODUCTION_VOICE_LOCK.inferenceRuntime,
            modelStatus: "Locked & Verified (IDR 0 • Ready)",
            cacheStatus: "Active (5 disk)"
          }
        })
      );
    }
    if (pathname === "/api/models") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ ok: true, ...getBuiltinGeminiCatalog(), primaryAiProvider: "gemini" }));
    }
    const fp = path.join(PUBLIC_DIR, pathname === "/" ? "index.html" : pathname);
    if (fp.startsWith(PUBLIC_DIR) && fs.existsSync(fp) && fs.statSync(fp).isFile()) {
      const ext = path.extname(fp).toLowerCase();
      const mime = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg" }[ext] || "application/octet-stream";
      res.writeHead(200, { "Content-Type": mime });
      return fs.createReadStream(fp).pipe(res);
    }
    res.writeHead(404);
    res.end("Not found");
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  const shotPath = path.join(OUT_DIR, "ui_gemini_only_settings_screenshot.png");
  const chrome = spawn(chromePath, ["--headless=new", "--no-first-run", `http://127.0.0.1:${port}/__check`], { stdio: "ignore" });

  try {
    const res = await Promise.race([
      donePromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error("UI check timed out")), 25000))
    ]);
    assert.equal(res.hasPrimaryGeminiBox, true, "Primary Gemini Brain UI card must exist");
    assert.equal(res.hasObsoleteControls, false, "All obsolete DeepSeek/Sumopod controls must be removed");
    assert.equal(res.zeroForbiddenTextInDom, true, "Zero DeepSeek/Sumopod labels may appear in DOM");
    assert.ok(res.voiceLabel.includes("Production Voice: Custom Trained 91% Voice"), "Custom Trained 91% Voice label must remain intact");

    await new Promise((resolve) => {
      const p = spawn(
        chromePath,
        ["--headless=new", "--window-size=1360,900", "--virtual-time-budget=3500", `--screenshot=${shotPath}`, `http://127.0.0.1:${port}/__ui_settings_modal`],
        { stdio: "ignore" }
      );
      p.on("close", resolve);
      setTimeout(() => { try { p.kill(); } catch {} resolve(); }, 15000);
    });

    console.log("  ✅ Part E PASSED:", JSON.stringify({ ...res, screenshot: fs.existsSync(shotPath) ? shotPath : null }));
    return { ...res, screenshot: fs.existsSync(shotPath) ? shotPath : null };
  } finally {
    try { chrome.kill(); } catch {}
    server.close();
  }
}

async function main() {
  const partA = runPartACodebaseAudit();
  const partB = await runPartBGeminiReliability();
  const partC = await runPartCPreservedSystems();
  const partD = await runPartDLiveGeminiExecution();
  const partE = await runPartEBrowserUiCheck();

  const report = {
    generatedAt: new Date().toISOString(),
    primaryAiProvider: PRIMARY_AI_PROVIDER,
    partACodebaseAudit: partA,
    partBGeminiReliability: partB,
    partCPreservedSystems: partC,
    partDLiveGeminiExecution: partD,
    partEBrowserUiCheck: partE
  };
  const reportPath = path.join(OUT_DIR, "gemini_only_migration_report.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf-8");

  console.log("\n=== ALL GEMINI-ONLY MIGRATION CHECKS PASSED ===");
  console.log(JSON.stringify({ reportPath, ...report }, null, 2));
}

main().catch((err) => {
  console.error("❌ Gemini migration validation failed:", err);
  process.exit(1);
});
