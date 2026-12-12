#!/usr/bin/env node
// Traces api/tts.js and api/config.js with @vercel/nft (the same file tracer Vercel uses for Node functions)
// and reports whether the approved voice profile + DSP engine land in each function bundle.
// Usage: node scripts/trace_vercel_bundle_inclusion.mjs <path-to-nft-node_modules-parent>
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nftHome = process.argv[2];
if (!nftHome) {
  console.error("Missing nft install dir argument");
  process.exit(2);
}
const require = createRequire(path.join(nftHome, "package.json"));
const { nodeFileTrace } = require("@vercel/nft");

const MUST_INCLUDE = [
  "lib/voice-ai/trained-voice-profile.json",
  "lib/voice-ai/audio-dsp.js",
  "lib/voice-ai/backups/trained-voice-profile.v1.0.0.approved.backup.json",
  "lib/voice-ai/backups/audio-dsp.v1.0.0.approved.backup.js"
];
const sha = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");

const result = { sourceSha256: {}, functions: {} };
for (const rel of MUST_INCLUDE) result.sourceSha256[rel] = sha(path.join(ROOT, rel));

let allOk = true;
for (const entry of ["api/tts.js", "api/config.js"]) {
  const { fileList, warnings } = await nodeFileTrace([path.join(ROOT, entry)], { base: ROOT, processCwd: ROOT });
  const files = [...fileList].map((f) => f.replace(/\\/g, "/"));
  const included = {};
  for (const rel of MUST_INCLUDE) {
    const present = files.includes(rel);
    included[rel] = { present, sha256: present ? sha(path.join(ROOT, rel)) : null, matchesSource: present && sha(path.join(ROOT, rel)) === result.sourceSha256[rel] };
    if (!present || !included[rel].matchesSource) allOk = false;
  }
  result.functions[entry] = { tracedFileCount: files.length, warningsCount: warnings.size, included };
}
result.allRequiredFilesInBothBundles = allOk;
console.log(JSON.stringify(result, null, 2));
process.exit(allOk ? 0 : 1);
