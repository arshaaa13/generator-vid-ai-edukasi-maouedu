// Gemini Playbook & Craft Knowledge Conditioning Engine for MaouEdu AI Video Studio
// Preserves all accumulated Indonesian Raja Iblis storytelling rules, anime cinematography patterns,
// 2D/3D pipeline standards, and golden exemplars (trained-script-profile.json + Supabase runtime sync).
// Runs 100% on Google Gemini (Gemini-only primary reasoning engine).
// NOTE: This module manages prompt-level playbook rules and golden exemplars — it does NOT modify Gemini neural weights.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { callGeminiJson, collectGeminiKeys } from "./gemini-client.js";
import { getSupabaseConfig } from "../supabase/server.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BUNDLED_PROFILE_PATH = path.join(__dirname, "trained-script-profile.json");
const RUNTIME_PROFILE_PATH = path.join(os.tmpdir(), "maouedu_trained_script_runtime.json");
const STORAGE_PROFILE_OBJECT = "_runtime/trained_script_profile.json";

const MAX_LIVE_SAMPLES = 6;
const MAX_DIRECTOR_EXEMPLARS = 4;

let cachedBundledProfile = null;

function readBundledProfile() {
  if (cachedBundledProfile) return cachedBundledProfile;
  try {
    cachedBundledProfile = JSON.parse(fs.readFileSync(BUNDLED_PROFILE_PATH, "utf-8"));
    return cachedBundledProfile;
  } catch {
    return {
      version: 2,
      playbookSource: "maouedu-gemini-playbook",
      trainedAt: null,
      distilledSessions: 0,
      estimatedParityPct: 90,
      scriptCraftRules: {},
      animationPipelineRules: {},
      goldenScriptExemplars: [],
      goldenDirectorExemplars: [],
      liveLearnedSamples: []
    };
  }
}

function getRuntimeState() {
  if (!globalThis.__maouScriptTrainerRuntime) {
    let disk = null;
    try {
      if (fs.existsSync(RUNTIME_PROFILE_PATH)) {
        disk = JSON.parse(fs.readFileSync(RUNTIME_PROFILE_PATH, "utf-8"));
      }
    } catch {}
    globalThis.__maouScriptTrainerRuntime = {
      overrideProfile: disk?.overrideProfile || null,
      liveLearnedSamples: Array.isArray(disk?.liveLearnedSamples) ? disk.liveLearnedSamples : [],
      liveDirectorSamples: Array.isArray(disk?.liveDirectorSamples) ? disk.liveDirectorSamples : []
    };
  }
  return globalThis.__maouScriptTrainerRuntime;
}

function persistRuntimeState(rt) {
  try {
    fs.writeFileSync(RUNTIME_PROFILE_PATH, JSON.stringify(rt, null, 2), "utf-8");
  } catch {}
}

async function syncRuntimeProfileToSupabase(profileObj) {
  const { configured, url, secretKey } = getSupabaseConfig();
  if (!configured) return false;
  try {
    const headers = {
      apikey: secretKey,
      "Content-Type": "application/json",
      "x-upsert": "true"
    };
    if (secretKey.startsWith("eyJ")) headers.Authorization = `Bearer ${secretKey}`;
    const resp = await fetch(`${url}/storage/v1/object/director-assets/${STORAGE_PROFILE_OBJECT}`, {
      method: "POST",
      headers,
      body: JSON.stringify(profileObj),
      signal: AbortSignal.timeout(5000)
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export function getTrainedScriptProfile() {
  const bundled = readBundledProfile();
  const rt = getRuntimeState();
  const base = rt.overrideProfile ? { ...bundled, ...rt.overrideProfile } : { ...bundled };
  const liveSamples = [
    ...(Array.isArray(rt.liveLearnedSamples) ? rt.liveLearnedSamples : []),
    ...(Array.isArray(base.liveLearnedSamples) ? base.liveLearnedSamples : [])
  ].slice(0, MAX_LIVE_SAMPLES);

  const directorExemplars = [
    ...(Array.isArray(rt.liveDirectorSamples) ? rt.liveDirectorSamples : []),
    ...(Array.isArray(base.goldenDirectorExemplars) ? base.goldenDirectorExemplars : [])
  ].slice(0, MAX_DIRECTOR_EXEMPLARS);

  return {
    ...base,
    playbookSource: base.playbookSource || "maouedu-gemini-playbook",
    liveLearnedSamples: liveSamples,
    goldenDirectorExemplars: directorExemplars
  };
}

export function getTrainedScriptSummary() {
  const profile = getTrainedScriptProfile();
  const hasGeminiKey = collectGeminiKeys().length > 0;
  return {
    version: profile.version || 2,
    provider: "gemini",
    playbookSource: profile.playbookSource || "maouedu-gemini-playbook",
    trainedAt: profile.trainedAt || null,
    distilledSessions: Number(profile.distilledSessions) || 0,
    qualityScorePct: Number(profile.estimatedParityPct) || 90,
    goldenExemplarCount: (profile.goldenScriptExemplars || []).length,
    directorExemplarCount: (profile.goldenDirectorExemplars || []).length,
    liveLearnedCount: (profile.liveLearnedSamples || []).length,
    hasGeminiKey,
    activeBrainLabel: `Google Gemini (MaouEdu Craft Playbook v${profile.version || 2} • ${(profile.goldenScriptExemplars || []).length} Exemplar)`
  };
}

/**
 * Passively captures high-craft Gemini-generated script beats into live playbook memory.
 */
export function recordGeminiScriptLesson({ topic = "", title = "", scenes = [], model = "gemini" }) {
  if (!Array.isArray(scenes) || scenes.length < 3) return false;
  const pickPhase = (ph, fallbackIdx) =>
    scenes.find((s) => String(s?.phase || "").toUpperCase() === ph) || scenes[fallbackIdx] || scenes[0];

  const compactScene = (s) =>
    s
      ? {
          phase: s.phase || "HOOK",
          componentLabel: String(s.componentLabel || "").slice(0, 48),
          narration: String(s.narration || "").slice(0, 220),
          comicText: s.visual?.comicText || "",
          bannerText: s.visual?.bannerText || "",
          cameraShot: s.visual?.stage3d?.cameraShot || "",
          objectKinds: Array.isArray(s.visual?.stage3d?.objects)
            ? s.visual.stage3d.objects.slice(0, 6).map((o) => o.kind).filter(Boolean)
            : []
        }
      : null;

  const sample = {
    topic: String(topic || title || "topik").slice(0, 72),
    title: String(title || topic || "").slice(0, 96),
    sourceModel: String(model || "gemini"),
    sceneCount: scenes.length,
    capturedAt: new Date().toISOString(),
    beats: {
      hook: compactScene(scenes[0]),
      tapi: compactScene(pickPhase("TAPI", 1)),
      jadi: compactScene(pickPhase("JADI", Math.min(2, scenes.length - 1))),
      climax: compactScene(pickPhase("CLIMAX", scenes.length - 1))
    }
  };

  const rt = getRuntimeState();
  rt.liveLearnedSamples = [
    sample,
    ...rt.liveLearnedSamples.filter((x) => x.topic.toLowerCase() !== sample.topic.toLowerCase())
  ].slice(0, MAX_LIVE_SAMPLES);
  persistRuntimeState(rt);
  syncRuntimeProfileToSupabase(getTrainedScriptProfile()).catch(() => {});
  return true;
}

/**
 * Passively captures high-craft Gemini 2D Anime Director blueprints into live playbook memory.
 */
export function recordGeminiDirectorLesson({
  topic = "",
  directorNotes = "",
  blueprints = [],
  model = "gemini"
}) {
  if (!Array.isArray(blueprints) || !blueprints.length) return false;
  const best = blueprints.find((b) => b?.gengaSvg && b?.impactBeat?.enabled) || blueprints[0];
  if (!best) return false;

  const sample = {
    topic: String(topic || "anime").slice(0, 72),
    sourceModel: String(model || "gemini"),
    directorNotes: String(directorNotes || "").slice(0, 220),
    sampleBlueprint: {
      haikeiBg: best.haikeiBg,
      characterPose: best.characterPose,
      shotLayout: best.shotLayout,
      cameraMotion2d: best.cameraMotion2d,
      satsueiMood: best.satsueiMood,
      sakugaVfx2d: best.sakugaVfx2d,
      japaneseSfx: best.japaneseSfx,
      cutawayKind: best.cutawayKind,
      cutawayPrompt: String(best.cutawayPrompt || "").slice(0, 180)
    },
    capturedAt: new Date().toISOString()
  };

  const rt = getRuntimeState();
  rt.liveDirectorSamples = [
    sample,
    ...rt.liveDirectorSamples.filter((x) => x.topic.toLowerCase() !== sample.topic.toLowerCase())
  ].slice(0, MAX_DIRECTOR_EXEMPLARS);
  persistRuntimeState(rt);
  return true;
}

/**
 * Formats the preserved MaouEdu craft playbook rules + golden few-shot exemplars for Google Gemini scriptwriting.
 */
export function buildGeminiScriptPlaybookBlock() {
  const p = getTrainedScriptProfile();
  const rules = p.scriptCraftRules || {};
  const animRules = p.animationPipelineRules || {};
  const lines = [
    `\n=== MAOUEDU GEMINI CRAFT PLAYBOOK v${p.version || 2} (STANDAR KUALITAS NASKAH & ANIMASI TERKUMPUL) ===`,
    "WAJIB terapkan seluruh standar kualitas penulisan, sarkasme Raja Iblis, alur beranak-masalah, & koreografi 3D berikut:"
  ];

  const appendList = (label, arr) => {
    if (Array.isArray(arr) && arr.length) {
      lines.push(`- ${label}: ${arr.slice(0, 4).join(" | ")}`);
    }
  };
  appendList("Suara & Sarkasme Penguasa", rules.personaVoice);
  appendList("Pola Cold Open 2 Detik", rules.coldOpenFormulas);
  appendList("Dialog Sarkas & Vonis", rules.sarcasmDialogueRules);
  appendList("Personifikasi & Analogi", rules.personificationAndAnalogy);
  appendList("Eskalasi & Plot Twist", rules.escalationAndPlotTwist);
  appendList("Koreografi 3D & JSON", animRules.stage3dChoreographyRules);

  const exemplars = [...(p.liveLearnedSamples || []).slice(0, 1), ...(p.goldenScriptExemplars || []).slice(0, 2)].slice(0, 2);
  if (exemplars.length) {
    lines.push(
      "CONTOH EMAS GAYA DIALOG & ANALOGI MAOUEDU (FEW-SHOT CUPLIKAN RASA — JANGAN COPY TOPIKNYA!):"
    );
    for (const ex of exemplars) {
      const b = ex.beats || {};
      lines.push(
        `• Contoh Rasa "${ex.topic}" (Judul: "${ex.title}"):` +
          (b.hook?.narration ? `\n  - Gaya Pembuka Sarkas: "${b.hook.narration}" [comic:${b.hook.comicText || "-"}]` : "") +
          (b.tapi?.narration ? `\n  - Gaya Konflik & Suara Batin: "${b.tapi.narration}" [banner:${b.tapi.bannerText || "-"}]` : "") +
          (b.jadi?.narration ? `\n  - Gaya Solusi & Analogi: "${b.jadi.narration}" [3D:${(b.jadi.objectKinds || []).join(",") || "custom"}]` : "") +
          (b.climax?.narration ? `\n  - Gaya Vonis Penguasa: "${b.climax.narration}"` : "")
      );
    }
  }

  lines.push(
    "WAJIB PANJANG CERITA UTUH: Kembangkan array `scenes` secara lengkap & beranak-masalah menjadi 8 sampai 12 scene berurutan (HOOK -> Praktek Awal -> TAPI #1 -> JADI #1 -> TAPI #2 Masalah Baru -> JADI #2 Rekayasa -> Fakta/Angka Nyata -> Plot Twist -> CLIMAX Vonis Penguasa). DILARANG KERAS berhenti di 4 atau 5 scene!"
  );

  return lines.join("\n");
}

/**
 * Formats the preserved MaouEdu 2D Anime Cinematography & Genga SVG coding rules for Google Gemini Director.
 */
export function buildGeminiDirectorPlaybookBlock() {
  const p = getTrainedScriptProfile();
  const animRules = p.animationPipelineRules || {};
  const lines = [
    `\n=== ATURAN SUTRADARA ANIME & CODING PIPELINE MAOUEDU (PLAYBOOK v${p.version || 2}) ===`
  ];
  for (const [label, arr] of [
    ["Sinematografi Anime 2D", animRules.anime2dCinematography],
    ["Coding Genga SVG Presisi", animRules.gengaSvgCodingRules],
    ["Keamanan Struktur JSON", animRules.jsonReliabilityGuard]
  ]) {
    if (Array.isArray(arr) && arr.length) {
      lines.push(`- ${label}: ${arr.slice(0, 4).join(" | ")}`);
    }
  }

  const ex = (p.goldenDirectorExemplars || [])[0];
  if (ex?.sampleBlueprint) {
    lines.push(
      `CONTOH BLUEPRINT ANIME TERBAIK (${ex.topic}): ${JSON.stringify(ex.sampleBlueprint)}`
    );
  }
  return lines.join("\n");
}

// Backwards-compatible aliases (pointing to Gemini-native playbook functions)
export const buildFreeStudentScriptPromptBlock = buildGeminiScriptPlaybookBlock;
export const buildFreeStudentDirectorPromptBlock = buildGeminiDirectorPlaybookBlock;

function scorePlaybookScriptSample(data) {
  if (!data || !Array.isArray(data.scenes) || data.scenes.length < 3) return { score: 40, notes: "Scene terlalu sedikit" };
  let score = 55;
  const narrations = data.scenes.map((s) => String(s?.narration || "")).join(" ");
  if (data.scenes.length >= 6) score += 10;
  if (/\[TAPI\]|\[BAHAYA\]|\[OVERHEAT\]|\[BOCOR\]/i.test(narrations)) score += 8;
  if (/\[SELAMAT!\]|\[JADI\]|\[SOLUSI\]/i.test(narrations)) score += 8;
  if (/(fana|penguasa|raja iblis|ipul|serius|pantes|catet|minggir|akal)/i.test(narrations)) score += 10;
  if (data.scenes.some((s) => Array.isArray(s?.visual?.infoCards) && s.visual.infoCards.length > 0)) score += 5;
  if (data.scenes.some((s) => s?.visual?.stage3d?.cameraShot)) score += 4;
  return { score: Math.min(96, score), notes: `${data.scenes.length} scene, sarkasme & tag highlight aktif` };
}

/**
 * Refines the MaouEdu Craft Playbook (prompt rules & golden exemplars) natively using Google Gemini ONLY.
 * Does NOT fine-tune Gemini model weights — strictly updates structured prompt conditioning memory.
 */
export async function refineGeminiPlaybook({
  geminiApiKey = "",
  geminiModel = "",
  extraFocus = "",
  saveToBundledFile = false
} = {}) {
  const keys = collectGeminiKeys(geminiApiKey);
  if (!keys.length) {
    return {
      ok: false,
      error: "GEMINI_API_KEY belum diatur. Isi key Google Gemini terlebih dahulu untuk memperbarui Playbook MaouEdu."
    };
  }

  const current = getTrainedScriptProfile();
  const focusHint = extraFocus ? `\nFokus tambahan dari kreator: "${String(extraFocus).slice(0, 240)}"` : "";

  const playbookRefinePrompt = `Kamu adalah Master Penulis Naskah Anime Edukasi & Arsitek Pipeline 2D/3D MaouEdu Studio (Maou Vaelen).
Tugasmu: SEMPURNAKAN Playbook aturan penulisan naskah sarkas Raja Iblis + contoh emas naskah agar semakin tajam dan konsisten pada Google Gemini!${focusHint}
Playbook saat ini memiliki ${(current.goldenScriptExemplars || []).length} contoh emas. Pertahankan standar kualitas tinggi dan kembalikan HANYA JSON valid:
{
  "scriptCraftRules": {
    "personaVoice": ["4 aturan tajam menjaga nada Raja Iblis Maou Vaelen sarkas-elegan, berkuasa, & kasual Indonesia"],
    "coldOpenFormulas": ["4 formula kalimat pembuka 2 detik anti-basa-basi"],
    "sarcasmDialogueRules": ["4 aturan menyindir kegagalan Si Manusia Fana (Ipul) di [TAPI] & Vonis Penguasa di [CLIMAX]"],
    "personificationAndAnalogy": ["3 teknik suara batin komponen mesin/organ & analogi nyeleneh sehari-hari"],
    "escalationAndPlotTwist": ["3 aturan eskalasi masalah beranak masalah + plot twist angka nyata"],
    "highlightTagRules": ["3 aturan kurung [TAPI]/[OVERHEAT]/[SELAMAT!]/[istilah]"]
  },
  "goldenScriptExemplars": [
    {
      "topic": "topik sains/teknologi konkret",
      "title": "Judul paradoks singkat",
      "beats": {
        "hook": { "phase": "HOOK", "componentLabel": "LABEL", "narration": "18-24 kata tajam bergaya Maou Vaelen + [highlight]", "comicText": "SERIUS?!", "cameraShot": "closeup_hands", "objectKinds": ["explode_stack", "spotlight_cone"] },
        "tapi": { "phase": "TAPI", "componentLabel": "LABEL", "narration": "18-24 kata sarkas [TAPI] + suara batin komponen + angka nyata", "bannerText": "OVERHEAT!", "cameraShot": "disaster_shake", "objectKinds": ["explode_stack", "vector_arrows", "callout_pin"] },
        "jadi": { "phase": "JADI", "componentLabel": "LABEL", "narration": "18-24 kata [JADI] solusi rekayasa + analogi nyeleneh", "bannerText": "SOLUSI PENGUASA", "cameraShot": "isometric_cutaway", "objectKinds": ["explode_stack", "pipe", "callout_pin"] },
        "climax": { "phase": "CLIMAX", "componentLabel": "LABEL", "narration": "18-24 kata plot twist + Vonis Raja Iblis + [SELAMAT!]", "bannerText": "SELAMAT!", "cameraShot": "hero_low", "objectKinds": ["explode_stack", "spotlight_cone"] }
      }
    }
  ]
}`;

  const refineRes = await callGeminiJson({
    geminiApiKey,
    preferredModel: geminiModel,
    systemInstruction:
      "Kamu adalah Master Craft Playbook Architect MaouEdu Studio berbasis Google Gemini. Kembalikan HANYA 1 JSON valid sesuai skema tanpa markdown.",
    userPrompt: playbookRefinePrompt,
    temperature: 0.62,
    maxOutputTokens: 4096,
    timeoutMs: 36000,
    bypassCache: true
  });

  if (!refineRes.ok || !refineRes.data) {
    return {
      ok: false,
      error: refineRes.error || "Google Gemini gagal menyempurnakan Playbook MaouEdu.",
      diagnostics: refineRes.diagnostics || null,
      summary: getTrainedScriptSummary()
    };
  }

  const d = refineRes.data;
  const nextProfile = {
    version: (Number(current.version) || 2) + 1,
    playbookSource: `gemini:${refineRes.model}`,
    trainedAt: new Date().toISOString(),
    distilledSessions: (Number(current.distilledSessions) || 0) + 1,
    estimatedParityPct: Number(current.estimatedParityPct) || 90,
    scriptCraftRules: {
      ...(current.scriptCraftRules || {}),
      ...(d.scriptCraftRules || {})
    },
    animationPipelineRules: current.animationPipelineRules || {},
    goldenScriptExemplars:
      Array.isArray(d.goldenScriptExemplars) && d.goldenScriptExemplars.length
        ? [...d.goldenScriptExemplars.slice(0, 2), ...(current.goldenScriptExemplars || [])].slice(0, 4)
        : current.goldenScriptExemplars || [],
    goldenDirectorExemplars: current.goldenDirectorExemplars || [],
    liveLearnedSamples: current.liveLearnedSamples || []
  };

  const rt = getRuntimeState();
  rt.overrideProfile = nextProfile;
  persistRuntimeState(rt);
  await syncRuntimeProfileToSupabase(nextProfile);

  let savedToRepoFile = false;
  if (saveToBundledFile && process.env.VERCEL !== "1") {
    try {
      fs.writeFileSync(BUNDLED_PROFILE_PATH, JSON.stringify(nextProfile, null, 2) + "\n", "utf-8");
      cachedBundledProfile = nextProfile;
      savedToRepoFile = true;
    } catch {}
  }

  // Run live Gemini self-check evaluation pass (zero third-party provider!)
  let evaluation = null;
  try {
    const playbookBlock = buildGeminiScriptPlaybookBlock();
    const evalRes = await callGeminiJson({
      geminiApiKey,
      preferredModel: geminiModel,
      systemInstruction: `Kamu adalah Maou Vaelen (Raja Iblis sarkas). Kembalikan JSON valid {title, scenes:[{sceneNumber, phase, componentLabel, narration, visual:{infoCards:[{label,value}], stage3d:{cameraShot}}}]} dengan 6 scene padat.${playbookBlock}`,
      userPrompt: "Buat naskah uji 6 scene tentang kenapa ban pesawat tidak meledak saat mendarat keras.",
      temperature: 0.72,
      maxOutputTokens: 4096,
      timeoutMs: 24000,
      bypassCache: true
    });
    if (evalRes.ok && evalRes.data) {
      const scored = scorePlaybookScriptSample(evalRes.data);
      nextProfile.estimatedParityPct = scored.score;
      rt.overrideProfile = nextProfile;
      persistRuntimeState(rt);
      evaluation = {
        ok: true,
        model: evalRes.model,
        score: scored.score,
        notes: scored.notes,
        sampleTitle: evalRes.data.title || "",
        sampleHook: evalRes.data.scenes?.[0]?.narration || ""
      };
    }
  } catch {}

  return {
    ok: true,
    provider: "gemini",
    model: refineRes.model,
    elapsedMs: refineRes.elapsedMs,
    savedToRepoFile,
    evaluation,
    profile: nextProfile,
    summary: getTrainedScriptSummary()
  };
}
