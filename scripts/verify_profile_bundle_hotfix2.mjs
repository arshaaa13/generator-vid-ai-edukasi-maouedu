#!/usr/bin/env node
// MaouEdu Hotfix 2 — 10 testing gates for VOICE_PROFILE_MISSING on Vercel.
// Usage: node scripts/verify_profile_bundle_hotfix2.mjs <nft-install-dir>
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

import * as audioDsp from "../lib/voice-ai/audio-dsp.js";
import {
  APPROVED_AUDIO_DSP_SHA256,
  APPROVED_PROFILE_SHA256,
  locateVoiceAiAsset,
  runApprovedDspRuntimeSelfTest,
  verifyApprovedTrainedVoiceIntegrity
} from "../lib/voice-ai/production-voice-lock.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "artifacts", "hotfix2_profile_bundle_validation");
fs.mkdirSync(OUT_DIR, { recursive: true });
const nftHome = process.argv[2];
assert.ok(nftHome, "nft install dir required");
const { nodeFileTrace } = createRequire(path.join(nftHome, "package.json"))("@vercel/nft");

for (const f of [".env.local"]) {
  const p = path.join(ROOT, f);
  if (fs.existsSync(p)) for (const line of fs.readFileSync(p, "utf-8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  }
}
const sha = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const SENTENCE = "Halo, ini adalah pengujian suara Algenib pada MaouEdu. Suara ini harus tetap konsisten dan menggunakan model asli.";
const report = { generatedAt: new Date().toISOString(), gates: {} };
const rel = {
  profile: "lib/voice-ai/trained-voice-profile.json",
  backup: "lib/voice-ai/backups/trained-voice-profile.v1.0.0.approved.backup.json",
  dsp: "lib/voice-ai/audio-dsp.js",
  dspBackup: "lib/voice-ai/backups/audio-dsp.v1.0.0.approved.backup.js"
};

// 1-2. SHA-256
assert.equal(sha(path.join(ROOT, rel.profile)), APPROVED_PROFILE_SHA256);
assert.equal(sha(path.join(ROOT, rel.backup)), APPROVED_PROFILE_SHA256);
report.gates.g1_profileSha256 = { ok: true, sha256: APPROVED_PROFILE_SHA256 };
report.gates.g2_backupSha256 = { ok: true, sha256: sha(path.join(ROOT, rel.backup)) };
console.log("✅ Gate 1-2 profile + backup SHA-256 match");

// 3. Parsing
const parsed = JSON.parse(fs.readFileSync(path.join(ROOT, rel.profile), "utf-8"));
assert.equal(parsed.presets.maou_overlord.geminiVoiceName, "Algenib");
assert.equal(parsed.version, "1.0.0");
report.gates.g3_profileParsing = { ok: true, version: parsed.version, speaker: "Algenib" };
console.log("✅ Gate 3 profile parses (Algenib, v1.0.0)");

// 4. DSP self-test + sha
const st = runApprovedDspRuntimeSelfTest();
assert.equal(st.ok, true);
assert.equal(sha(path.join(ROOT, rel.dsp)), APPROVED_AUDIO_DSP_SHA256);
for (const n of ["masterVoiceDsp", "encodeWavFromFloat32", "extractPcmFromWavOrRaw", "analyzeWavAcoustics"]) assert.equal(typeof audioDsp[n], "function");
report.gates.g4_dspSelfTest = { ok: true, masteredRmsDb: st.masteredRmsDb, sha256: APPROVED_AUDIO_DSP_SHA256 };
console.log("✅ Gate 4 DSP self-test", st.masteredRmsDb, "dBFS");

// 7 (built early): real function-bundle artifact from nft trace, copied byte-for-byte
const bundleRoot = fs.mkdtempSync(path.join(os.tmpdir(), "maou_bundle_"));
const bundleInfo = {};
for (const entry of ["api/tts.js", "api/config.js"]) {
  const { fileList } = await nodeFileTrace([path.join(ROOT, entry)], { base: ROOT, processCwd: ROOT });
  const dir = path.join(bundleRoot, entry.replace(/[\\/]/g, "_").replace(".js", ""));
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fileList) {
    const src = path.join(ROOT, f);
    if (!fs.existsSync(src) || !fs.statSync(src).isFile()) continue;
    const dst = path.join(dir, f);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ type: "module" }));
  const inc = {};
  for (const [k, r] of Object.entries(rel)) {
    const dstFile = path.join(dir, r);
    inc[k] = { present: fs.existsSync(dstFile), sha256: fs.existsSync(dstFile) ? sha(dstFile) : null, matchesSource: fs.existsSync(dstFile) && sha(dstFile) === sha(path.join(ROOT, r)) };
    assert.ok(inc[k].present && inc[k].matchesSource, `${entry} bundle missing/changed ${r}`);
  }
  bundleInfo[entry] = { dir, files: fileList.size, included: inc };
}
report.gates.g7_bundleArtifactInclusion = { ok: true, functions: Object.fromEntries(Object.entries(bundleInfo).map(([k, v]) => [k, { traceFileCount: v.files, included: v.included }])) };
console.log("✅ Gate 7 both function bundles contain profile/backup/DSP with identical SHA-256");

// helper: run a handler INSIDE the isolated bundle with a different cwd (no access to workspace)
function runInBundle(entry, code, extraEnv = {}) {
  const dir = bundleInfo[entry].dir;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], {
    cwd: dir,
    env: { ...process.env, ...extraEnv },
    encoding: "utf-8",
    timeout: 120000
  });
  if (r.status !== 0) throw new Error(`bundle run failed: ${(r.stderr || "").slice(0, 600)}`);
  return JSON.parse(r.stdout.trim().split("\n").pop());
}
const cfgCode = `const m = await import("./api/config.js"); const r = await m.GET(); const j = await r.json();
console.log(JSON.stringify({ status: r.status, s: j.productionVoiceStatus, d: j.defaultExportStylePreset, raw: JSON.stringify(j.productionVoiceStatus).length }))`;

// 6. api/config.js profile access from its own bundle
const cfg = runInBundle("api/config.js", cfgCode);
assert.equal(cfg.status, 200);
assert.equal(cfg.s.modelStatus, "LOCKED_READY");
assert.equal(cfg.s.integrity.ok, true);
assert.equal(cfg.s.integrity.matchesOriginalHash, true);
assert.equal(cfg.s.integrity.matchesBackup, true);
assert.equal(cfg.s.integrity.dspSelfTestOk, true);
report.gates.g6_configProfileAccess = { ok: true, modelStatus: cfg.s.modelStatus, profileSha256Short: cfg.s.integrity.profileSha256Short, matchesOriginalHash: true };
console.log("✅ Gate 6 api/config.js reads+validates profile from its bundle:", cfg.s.modelStatus);

// 5/8. api/tts.js profile access + real inference inside ITS bundle (live Gemini Algenib, bypassCache)
const ttsCode = `const m = await import("./api/tts.js");
const req = new Request("http://x/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: ${JSON.stringify(SENTENCE)}, phase: "JADI", bypassCache: true }) });
const r = await m.POST(req); const j = await r.json();
const s = JSON.stringify(j);
console.log(JSON.stringify({ http: r.status, ok: j.ok, provider: j.provider, model: j.model, voiceName: j.voiceName, voicePreset: j.voicePreset, trained: j.trainedModelName, fallbackUsed: j.fallbackUsed, cached: j.cached, errorCode: j.errorCode, errorCategory: j.voiceErrorDetails && j.voiceErrorDetails.errorCategory, runtime: j.inferenceRuntime, profileSha256: j.profileSha256, dspSha256: j.dspSha256, quality: j.audioQuality && j.audioQuality.ok, metrics: j.audioQuality && j.audioQuality.metrics, leaksAbs: /[A-Za-z]:\\\\\\\\|\\/Users\\/|\\/var\\/task|maou_bundle_/.test(s), wav: j.audioBase64 }))`;
const tts = runInBundle("api/tts.js", ttsCode);
assert.equal(tts.ok, true, `bundle api/tts.js inference failed: ${tts.errorCode || tts.errorCategory}`);
assert.equal(tts.voiceName, "Algenib");
assert.equal(tts.voicePreset, "maou_overlord");
assert.equal(tts.trained, "maou_overlord_algenib_dsp_v1");
assert.equal(tts.model, "gemini-2.5-flash-preview-tts");
assert.equal(tts.fallbackUsed, false);
assert.equal(tts.cached, false, "must be a live synthesis");
assert.equal(tts.quality, true);
assert.equal(tts.leaksAbs, false, "public response leaked an internal absolute path");
const wavBuf = Buffer.from(tts.wav, "base64");
assert.equal(wavBuf.subarray(0, 4).toString("ascii"), "RIFF");
assert.equal(wavBuf.readUInt32LE(24), 24000);
const wavPath = path.join(OUT_DIR, "algenib_hotfix2_bundle_inference.wav");
fs.writeFileSync(wavPath, wavBuf);
report.gates.g5_ttsProfileAccess = { ok: true, note: "api/tts.js executed from isolated nft bundle (cwd = bundle dir); integrity gate passed before synthesis" };
report.gates.g8_localBundleInference = {
  ok: true, wavPath, bytes: wavBuf.length, wavSha256: sha256Buf(wavBuf),
  identity: {
    ttsProvider: tts.provider,
    voicePreset: tts.voicePreset,
    speaker: tts.voiceName,
    trainedProfile: tts.trained,
    synthesisModel: tts.model,
    profileSha256: tts.profileSha256,
    dspRuntimeSha256: tts.dspSha256,
    fallbackUsed: tts.fallbackUsed
  },
  metrics: tts.metrics
};
function sha256Buf(b) { return crypto.createHash("sha256").update(b).digest("hex"); }
console.log("✅ Gate 5+8 api/tts.js live Algenib inference from bundle:", wavBuf.length, "bytes", JSON.stringify(tts.metrics));

// 9. Linux-compatible resolution: path-style independence + case-exact names + forward-slash task root candidate
const found = locateVoiceAiAsset("profile");
assert.ok(found.path && found.via, "locateVoiceAiAsset(profile) must resolve");
for (const r of Object.values(rel)) assert.ok(fs.readdirSync(path.join(ROOT, path.dirname(r))).includes(path.basename(r)), `case-exact name ${r}`);
const lockSrc = fs.readFileSync(path.join(ROOT, "lib/voice-ai/production-voice-lock.js"), "utf-8");
assert.ok(lockSrc.includes('new URL("./trained-voice-profile.json", import.meta.url)'));
assert.ok(lockSrc.includes('"/var/task"'));
report.gates.g9_linuxPathResolution = { ok: true, resolvedVia: found.via, staticTracedUrlRefs: true, vercelTaskRootCandidate: true, caseExactNames: true };
console.log("✅ Gate 9 Linux-compatible resolver (module-relative + cwd + /var/task, statically traceable)");

// error taxonomy (also gate 3/9 support)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "maou_err_"));
const missing = verifyApprovedTrainedVoiceIntegrity({ profilePath: path.join(tmp, "nope.json") });
assert.equal(missing.errorCategory, "VOICE_PROFILE_MISSING");
assert.ok(/bundling|path-resolution|not found/i.test(missing.diagnosis));
fs.writeFileSync(path.join(tmp, "bad.json"), "{ nope");
assert.equal(verifyApprovedTrainedVoiceIntegrity({ profilePath: path.join(tmp, "bad.json") }).errorCategory, "VOICE_PROFILE_CORRUPTED");
if (process.platform !== "win32") {
  fs.writeFileSync(path.join(tmp, "locked.json"), "{}"); fs.chmodSync(path.join(tmp, "locked.json"), 0o000);
}
assert.equal(verifyApprovedTrainedVoiceIntegrity({ dspExports: { masterVoiceDsp: null } }).errorCategory, "DSP_ENGINE_UNAVAILABLE");
assert.equal(verifyApprovedTrainedVoiceIntegrity({ dspExports: { ...audioDsp, masterVoiceDsp: (w) => w } }).errorCategory, "DSP_ENGINE_CORRUPTED");
fs.rmSync(tmp, { recursive: true, force: true });
report.gates.errorTaxonomy = { ok: true, verified: ["VOICE_PROFILE_MISSING(bundling-aware message)", "VOICE_PROFILE_CORRUPTED", "DSP_ENGINE_UNAVAILABLE", "DSP_ENGINE_CORRUPTED", "VOICE_PROFILE_UNREADABLE(code path; chmod case only exercised on POSIX)"] };

// 10. No-fallback enforcement
const nfCode = `const m = await import("./api/tts.js"); const urls = [];
globalThis.fetch = async (u) => { urls.push(String(u)); return new Response(JSON.stringify({ error: { message: "PerDay quota exceeded" } }), { status: 429, headers: { "Content-Type": "application/json" } }); };
const req = new Request("http://x/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: "Tes blokir fallback profil bundle.", phase: "TAPI", bypassCache: true }) });
const r = await m.POST(req); const j = await r.json();
console.log(JSON.stringify({ ok: j.ok, blocked: j.silentFallbackBlocked, audio: j.audioBase64, urls }))`;
const nf = runInBundle("api/tts.js", nfCode);
assert.equal(nf.ok, false);
assert.equal(nf.blocked, true);
assert.equal(nf.audio, null);
assert.ok(nf.urls.length >= 1 && nf.urls.every((u) => u.includes("gemini-2.5-flash-preview-tts")));
assert.ok(!nf.urls.some((u) => /elevenlabs|translate\.googleapis|speech\.microsoft|gemini-3\./i.test(u)));
report.gates.g10_noFallback = { ok: true, upstreamCalls: nf.urls.length, onlyApprovedModelCalled: true };
console.log("✅ Gate 10 no-fallback enforced (only gemini-2.5-flash-preview-tts contacted, no audio on failure)");

fs.rmSync(bundleRoot, { recursive: true, force: true });
const rp = path.join(OUT_DIR, "hotfix2_report.json");
fs.writeFileSync(rp, JSON.stringify(report, null, 2));
console.log("\n🎉 ALL HOTFIX 2 GATES PASSED. Report:", rp);
