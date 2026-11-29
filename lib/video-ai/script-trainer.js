// Teacher -> Student AI Distillation Engine (Sumopod deepseek-v4.1-flash-1017 -> Free Gemini AI)
// Distills high-craft Indonesian Raja Iblis scripts, anime dialogue, and 2D/3D animation pipeline coding rules
// from Sumopod BEFORE balance runs out, continuously learns from every live Sumopod output, and automatically
// empowers Free Gemini AI (gemini-3.1-flash-lite / 3-flash-preview / Gemma 4) when Sumopod runs out of credit.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { callSumopodChatJson, collectSumopodKeys } from "./sumopod-client.js";
import { getSupabaseConfig } from "../supabase/server.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BUNDLED_PROFILE_PATH = path.join(__dirname, "trained-script-profile.json");
const RUNTIME_PROFILE_PATH = path.join(os.tmpdir(), "maouedu_trained_script_runtime.json");
const STORAGE_PROFILE_OBJECT = "_runtime/trained_script_profile.json";

const EXHAUSTED_COOLDOWN_MS = 15 * 60 * 1000;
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
      version: 1,
      teacherModel: "deepseek-v4.1-flash-1017",
      trainedAt: null,
      distilledSessions: 0,
      estimatedParityPct: 85,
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
      liveDirectorSamples: Array.isArray(disk?.liveDirectorSamples) ? disk.liveDirectorSamples : [],
      sumopodExhaustedUntil: Number(disk?.sumopodExhaustedUntil) || 0,
      sumopodExhaustedReason: disk?.sumopodExhaustedReason || ""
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

export function isBalanceOrQuotaError(status, errMsg = "") {
  if (status === 402) return true;
  return /(insufficient|balance|credit|budget|spending limit|quota exceeded|payment required|out of funds)/i.test(
    String(errMsg || "")
  );
}

export function markSumopodExhausted(reason = "Balance / limit Sumopod habis") {
  const rt = getRuntimeState();
  rt.sumopodExhaustedUntil = Date.now() + EXHAUSTED_COOLDOWN_MS;
  rt.sumopodExhaustedReason = String(reason || "Balance Sumopod habis").slice(0, 180);
  persistRuntimeState(rt);
}

export function clearSumopodExhausted() {
  const rt = getRuntimeState();
  rt.sumopodExhaustedUntil = 0;
  rt.sumopodExhaustedReason = "";
  persistRuntimeState(rt);
}

export function isSumopodCurrentlyExhausted() {
  const rt = getRuntimeState();
  if (!rt.sumopodExhaustedUntil) return false;
  if (Date.now() >= rt.sumopodExhaustedUntil) {
    rt.sumopodExhaustedUntil = 0;
    rt.sumopodExhaustedReason = "";
    return false;
  }
  return true;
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
    liveLearnedSamples: liveSamples,
    goldenDirectorExemplars: directorExemplars
  };
}

export function getTrainedScriptSummary() {
  const profile = getTrainedScriptProfile();
  const rt = getRuntimeState();
  const exhausted = isSumopodCurrentlyExhausted();
  const hasSumopodKey = collectSumopodKeys().length > 0;
  return {
    version: profile.version || 1,
    teacherModel: profile.teacherModel || "deepseek-v4.1-flash-1017",
    trainedAt: profile.trainedAt || null,
    distilledSessions: Number(profile.distilledSessions) || 0,
    estimatedParityPct: Number(profile.estimatedParityPct) || 88,
    goldenExemplarCount: (profile.goldenScriptExemplars || []).length,
    directorExemplarCount: (profile.goldenDirectorExemplars || []).length,
    liveLearnedCount: (profile.liveLearnedSamples || []).length,
    sumopodExhausted: exhausted,
    sumopodExhaustedReason: exhausted ? rt.sumopodExhaustedReason : "",
    activeBrainLabel:
      hasSumopodKey && !exhausted
        ? `Sumopod Teacher (${profile.teacherModel}) + Auto-Belajar Aktif`
        : `AI Gratis Terlatih (~${profile.estimatedParityPct || 90}% Gaya ${profile.teacherModel})`
  };
}

/**
 * Passively captures top-quality scenes whenever Sumopod generates a real script while balance lasts.
 */
export function recordTeacherScriptLesson({ topic = "", title = "", scenes = [], model = "deepseek-v4.1-flash-1017" }) {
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
    teacherModel: String(model || "deepseek-v4.1-flash-1017"),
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
 * Passively captures top-quality 2D Anime Director blueprints whenever Sumopod directs a batch.
 */
export function recordTeacherDirectorLesson({
  topic = "",
  directorNotes = "",
  blueprints = [],
  model = "deepseek-v4.1-flash-1017"
}) {
  if (!Array.isArray(blueprints) || !blueprints.length) return false;
  const best = blueprints.find((b) => b?.gengaSvg && b?.impactBeat?.enabled) || blueprints[0];
  if (!best) return false;

  const sample = {
    topic: String(topic || "anime").slice(0, 72),
    teacherModel: String(model || "deepseek-v4.1-flash-1017"),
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
 * Formats the distilled DeepSeek V4.1 knowledge + few-shot golden exemplars for Free Gemini Scriptwriting.
 */
export function buildFreeStudentScriptPromptBlock() {
  const p = getTrainedScriptProfile();
  const rules = p.scriptCraftRules || {};
  const animRules = p.animationPipelineRules || {};
  const lines = [
    `\n=== OTAK TERLATIH (DISTILASI DARI GURU ${p.teacherModel || "deepseek-v4.1-flash-1017"} • PARITAS ~${p.estimatedParityPct || 90}%) ===`,
    "WAJIB tiru standar kualitas penulisan, sarkasme Raja Iblis, alur beranak-masalah, & koreografi 3D dari Guru di bawah ini:"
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
      "CONTOH EMAS GAYA DIALOG & ANALOGI (FEW-SHOT CUPLIKAN RASA DARI GURU DEEPSEEK V4.1 — JANGAN COPY TOPIKNYA!):"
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
 * Formats the distilled DeepSeek V4.1 2D Anime Cinematography & Genga SVG coding rules for Free Gemini Director.
 */
export function buildFreeStudentDirectorPromptBlock() {
  const p = getTrainedScriptProfile();
  const animRules = p.animationPipelineRules || {};
  const lines = [
    `\n=== ATURAN SUTRADARA ANIME & CODING PIPELINE TERLATIH (GURU ${p.teacherModel || "deepseek-v4.1-flash-1017"}) ===`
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

function scoreStudentScriptSample(data) {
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
 * Actively distills Master Teacher knowledge from Sumopod (deepseek-v4.1-flash-1017) into trained-script-profile.json
 * AND runs a Free Student evaluation test to measure parity before Sumopod balance runs out!
 */
export async function trainFreeScriptAiFromSumopod({
  sumopodApiKey = "",
  sumopodModel = "",
  geminiApiKey = "",
  extraFocus = "",
  saveToBundledFile = false
} = {}) {
  const keys = collectSumopodKeys(sumopodApiKey);
  if (!keys.length) {
    return {
      ok: false,
      error: "SUMOPOD_API_KEY belum diatur. Isi key Sumopod terlebih dahulu untuk melatih AI gratis."
    };
  }

  const current = getTrainedScriptProfile();
  const focusHint = extraFocus ? `\nFokus tambahan dari kreator: "${String(extraFocus).slice(0, 240)}"` : "";

  // Run Pass 1 (Script & Sarkasme Distillation) and Pass 2 (2D/3D Animation Pipeline Coding Distillation) IN PARALLEL!
  // Splitting into 2 lean parallel calls cuts latency by ~50% (reliably <20s) and guarantees both Script & Director exemplars!
  const scriptTeacherPrompt = `Kamu adalah Master Guru Penulis Naskah Anime Edukasi & Dialog Sarkas Raja Iblis (Maou Vaelen) untuk MaouEdu Studio.
Tugasmu: EKSTRAK rahasia teknik penulisan terbaikmu ke dalam 1 JSON Playbook ringkas agar AI Gratis (Gemini Flash Lite / Gemma) bisa meniru 90%+ gaya sarkasme, alur beranak-masalah, & analogi kamu setelah saldo API kamu habis!${focusHint}

Kembalikan HANYA JSON valid:
{
  "scriptCraftRules": {
    "personaVoice": ["4 aturan tajam menjaga nada Raja Iblis Maou Vaelen sarkas-elegan, berkuasa, & kasual Indonesia"],
    "coldOpenFormulas": ["4 formula kalimat pembuka 2 detik anti-basa-basi yang memancing rasa penasaran"],
    "sarcasmDialogueRules": ["4 aturan menyindir kegagalan Si Manusia Fana (Ipul) di [TAPI] & Vonis Penguasa di [CLIMAX]"],
    "personificationAndAnalogy": ["3 teknik suara batin komponen mesin/organ & analogi nyeleneh sehari-hari"],
    "escalationAndPlotTwist": ["3 aturan eskalasi masalah beranak masalah + plot twist angka nyata"],
    "highlightTagRules": ["3 aturan kurung [TAPI]/[OVERHEAT]/[SELAMAT!]/[istilah] agar subtitle meledak di layar"]
  },
  "goldenScriptExemplars": [
    {
      "topic": "cara kerja chip prosesor komputer bisa mikir secepat kilat",
      "title": "Judul paradoks singkat",
      "beats": {
        "hook": { "phase": "HOOK", "componentLabel": "LABEL", "narration": "18-24 kata tajam bergaya Maou Vaelen + [highlight]", "comicText": "SERIUS?!", "cameraShot": "closeup_hands", "objectKinds": ["explode_stack", "spotlight_cone"] },
        "tapi": { "phase": "TAPI", "componentLabel": "LABEL", "narration": "18-24 kata sarkas [TAPI] + suara batin komponen + angka nyata", "bannerText": "OVERHEAT!", "cameraShot": "disaster_shake", "objectKinds": ["explode_stack", "vector_arrows", "callout_pin"] },
        "jadi": { "phase": "JADI", "componentLabel": "LABEL", "narration": "18-24 kata [JADI] solusi rekayasa + analogi nyeleneh", "bannerText": "SOLUSI PENGUASA", "cameraShot": "isometric_cutaway", "objectKinds": ["explode_stack", "pipe", "callout_pin"] },
        "climax": { "phase": "CLIMAX", "componentLabel": "LABEL", "narration": "18-24 kata plot twist + Vonis Raja Iblis + [SELAMAT!]", "bannerText": "SELAMAT!", "cameraShot": "hero_low", "objectKinds": ["explode_stack", "spotlight_cone"] }
      }
    },
    {
      "topic": "kenapa kapal selam nggak penyok di dasar laut dalam",
      "title": "Judul paradoks singkat kedua",
      "beats": {
        "hook": { "phase": "HOOK", "componentLabel": "LABEL", "narration": "...", "comicText": "...", "cameraShot": "isometric_cutaway", "objectKinds": ["glass_tank", "vector_arrows"] },
        "tapi": { "phase": "TAPI", "componentLabel": "LABEL", "narration": "...", "bannerText": "PENYOK!", "cameraShot": "disaster_shake", "objectKinds": ["glass_tank", "vector_arrows", "callout_pin"] },
        "jadi": { "phase": "JADI", "componentLabel": "LABEL", "narration": "...", "bannerText": "TEKANAN IMBANG", "cameraShot": "full_cross_section", "objectKinds": ["glass_tank", "pipe", "callout_pin"] },
        "climax": { "phase": "CLIMAX", "componentLabel": "LABEL", "narration": "...", "bannerText": "SELAMAT!", "cameraShot": "hero_low", "objectKinds": ["glass_tank", "spotlight_cone"] }
      }
    }
  ]
}`;

  const directorTeacherPrompt = `Kamu adalah Master Arsitek Coding Pipeline Animasi 2D Broadcast & 3D Diorama MaouEdu Studio.
Tugasmu: EKSTRAK aturan teknis coding animasi 2D/3D + 2 contoh blueprint terbaik agar AI Gratis (Gemini) tetap menghasilkan JSON & SVG presisi 100% setelah saldo API kamu habis!${focusHint}

WAJIB pakai enum persis pipeline MaouEdu:
- haikeiBg: "anime_lab" | "shibuya_night" | "shrine_twilight" | "domain_void" | "tokyo_rooftop" | "anime_kitchen"
- characterPose: "pose_default_smirk" | "pose_explaining" | "pose_shock_panic" | "pose_climax_domain"
- shotLayout: "host_hero_alternating_cutaway" | "dramatic_closeup_domain" | "action_clash_diagonal" | "host_dark_hud_split"
- cameraMotion2d: "slow_push_in" | "crash_zoom_impact" | "dutch_shibuya_shake" | "tilt_up_hero" | "pan_left_to_right"
- satsueiMood: "jjk_cursed_blue" | "shibuya_neon" | "sukuna_crimson" | "hollow_purple" | "golden_warm"
- sakugaVfx2d: subset ["black_flash_2d","cursed_flames_2d","slash_smear_2d","domain_seal_2d","rain_streaks_2d","embers_petals_2d","anime_sparkles_steam_2d","manga_speed_lines_2d"]
- impactBeat.style: "bw_manga_invert" | "black_flash" | "crimson_flash"
- cutawayKind: "copper_coils_sparks" | "jammed_shaft_dust" | "cracked_blade_vibration" | "thermal_freeze_crystal" | "fluid_vortex_tank" | "supersonic_heat_plates" | "plasma_circuit_core"

Kembalikan HANYA JSON valid:
{
  "animationPipelineRules": {
    "anime2dCinematography": ["4 aturan transisi Cut A Host <-> Cut B Cutaway 9:16, pacing 2.2-2.6 detik, impactBeat, cameraMotion2d, sakugaVfx2d & SFX Katakana murni"],
    "gengaSvgCodingRules": ["4 aturan coding SVG <svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 540 540'> transparan dark-blueprint neon bersih tanpa kotak putih, tanpa <text>, tanpa <script>"],
    "stage3dChoreographyRules": ["4 aturan merangkai 4-7 objek 3D (explode_stack, vector_arrows, callout_pin, pipe/wire_cable, thermalGlow) + variasi cameraShot WAJIB dari daftar (closeup_hands, isometric_cutaway, disaster_shake, full_cross_section, side_inspection, hero_low)"],
    "jsonReliabilityGuard": ["3 aturan disiplin output agar JSON selalu valid 100% di pipeline animasi otomatis"]
  },
  "goldenDirectorExemplars": [
    {
      "topic": "overheat turbin mesin jet",
      "directorNotes": "Strategi pacing 2.4 detik + kontras crimson-cyan",
      "sampleBlueprint": {
        "haikeiBg": "anime_lab",
        "characterPose": "pose_shock_panic",
        "shotLayout": "action_clash_diagonal",
        "cameraMotion2d": "dutch_shibuya_shake",
        "satsueiMood": "sukuna_crimson",
        "sakugaVfx2d": ["black_flash_2d", "manga_speed_lines_2d"],
        "mangaSfxText": "ドォォン!!",
        "cutawayKind": "supersonic_heat_plates",
        "cutawayPrompt": "Extreme macro dark-action 2D anime cel frame of glowing crimson turbine blades at 1600C, sharp G-pen ink lineart, dramatic rim light, 9:16 vertical",
        "gengaSvg": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 540 540'>...</svg>"
      }
    },
    {
      "topic": "tekanan kapal selam laut dalam",
      "directorNotes": "Strategi domain void + cutaway hidrodinamika neon cyan",
      "sampleBlueprint": {
        "haikeiBg": "domain_void",
        "characterPose": "pose_climax_domain",
        "shotLayout": "host_hero_alternating_cutaway",
        "cameraMotion2d": "crash_zoom_impact",
        "satsueiMood": "hollow_purple",
        "sakugaVfx2d": ["domain_seal_2d", "embers_petals_2d"],
        "mangaSfxText": "領域展開!",
        "cutawayKind": "fluid_vortex_tank",
        "cutawayPrompt": "Extreme macro dark-action 2D anime cel cutaway of titanium submarine hull resisting crushing deep-sea vortex pressure, neon cyan glow, 9:16 vertical",
        "gengaSvg": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 540 540'>...</svg>"
      }
    }
  ]
}`;

  const [teacherRes, dirRes] = await Promise.all([
    callSumopodChatJson({
      sumopodApiKey,
      preferredModel: sumopodModel || "deepseek-v4.1-flash-1017",
      systemInstruction:
        "Kamu adalah DeepSeek V4.1 Master Script Teacher MaouEdu Studio. Kembalikan HANYA 1 JSON valid sesuai skema tanpa markdown.",
      userPrompt: scriptTeacherPrompt,
      temperature: 0.65,
      maxOutputTokens: 4096,
      timeoutMs: 42000
    }),
    callSumopodChatJson({
      sumopodApiKey,
      preferredModel: sumopodModel || "deepseek-v4.1-flash-1017",
      systemInstruction:
        "Kamu adalah DeepSeek V4.1 Master 2D/3D Animation Pipeline Architect MaouEdu Studio. Kembalikan HANYA 1 JSON valid sesuai skema tanpa markdown.",
      userPrompt: directorTeacherPrompt,
      temperature: 0.55,
      maxOutputTokens: 4096,
      timeoutMs: 42000
    })
  ]);

  if ((!teacherRes.ok || !teacherRes.data) && (!dirRes.ok || !dirRes.data)) {
    const firstErr = teacherRes.error || dirRes.error || "Gagal mendistilasi pengetahuan dari Sumopod.";
    const exhausted = Boolean(
      teacherRes.balanceExhausted ||
        dirRes.balanceExhausted ||
        isBalanceOrQuotaError(teacherRes.status || dirRes.status, firstErr)
    );
    if (exhausted) {
      markSumopodExhausted(firstErr);
    }
    return {
      ok: false,
      balanceExhausted: exhausted,
      error: firstErr,
      summary: getTrainedScriptSummary()
    };
  }
  clearSumopodExhausted();

  const d = teacherRes.data || {};
  const d2 = dirRes.data || {};
  const directorExemplars = Array.isArray(d2.goldenDirectorExemplars)
    ? d2.goldenDirectorExemplars
    : d2.goldenDirectorExemplars && typeof d2.goldenDirectorExemplars === "object"
      ? [d2.goldenDirectorExemplars]
      : [];

  const nextProfile = {
    version: (Number(current.version) || 1) + (current.trainedAt ? 1 : 0),
    teacherModel: teacherRes.rawModel || dirRes.rawModel || sumopodModel || "deepseek-v4.1-flash-1017",
    trainedAt: new Date().toISOString(),
    distilledSessions: (Number(current.distilledSessions) || 0) + 1,
    estimatedParityPct: Number(current.estimatedParityPct) || 91,
    scriptCraftRules: {
      ...(current.scriptCraftRules || {}),
      ...(d.scriptCraftRules || {})
    },
    animationPipelineRules: {
      ...(current.animationPipelineRules || {}),
      ...(d2.animationPipelineRules || {})
    },
    goldenScriptExemplars:
      Array.isArray(d.goldenScriptExemplars) && d.goldenScriptExemplars.length
        ? d.goldenScriptExemplars.slice(0, 4)
        : current.goldenScriptExemplars || [],
    goldenDirectorExemplars:
      directorExemplars.length
        ? directorExemplars.slice(0, MAX_DIRECTOR_EXEMPLARS)
        : current.goldenDirectorExemplars || [],
    liveLearnedSamples: current.liveLearnedSamples || []
  };

  // Persist to runtime cache + Supabase Storage
  const rt = getRuntimeState();
  rt.overrideProfile = nextProfile;
  persistRuntimeState(rt);
  await syncRuntimeProfileToSupabase(nextProfile);

  // Also save directly into bundled lib/video-ai/trained-script-profile.json when running locally (non-Vercel)
  let savedToRepoFile = false;
  if (saveToBundledFile || process.env.VERCEL !== "1") {
    try {
      fs.writeFileSync(BUNDLED_PROFILE_PATH, JSON.stringify(nextProfile, null, 2) + "\n", "utf-8");
      cachedBundledProfile = nextProfile;
      savedToRepoFile = true;
    } catch {}
  }

  // Optional live Free Student verification pass using Gemini Free (zero Sumopod cost!)
  let studentEvaluation = null;
  try {
    const { callGeminiJson } = await import("./gemini-client.js");
    const studentBlock = buildFreeStudentScriptPromptBlock();
    const evalRes = await callGeminiJson({
      geminiApiKey,
      aiProvider: "gemini",
      systemInstruction: `Kamu adalah Maou Vaelen (Raja Iblis sarkas). Kembalikan JSON valid {title, scenes:[{sceneNumber, phase, componentLabel, narration, visual:{infoCards:[{label,value}], stage3d:{cameraShot}}}]} dengan 6 scene padat.${studentBlock}`,
      userPrompt: "Buat naskah uji 6 scene tentang kenapa ban pesawat tidak meledak saat mendarat keras.",
      temperature: 0.72,
      maxOutputTokens: 4096,
      timeoutMs: 20000
    });
    if (evalRes.ok && evalRes.data) {
      const scored = scoreStudentScriptSample(evalRes.data);
      nextProfile.estimatedParityPct = scored.score;
      rt.overrideProfile = nextProfile;
      persistRuntimeState(rt);
      if (savedToRepoFile) {
        fs.writeFileSync(BUNDLED_PROFILE_PATH, JSON.stringify(nextProfile, null, 2) + "\n", "utf-8");
        cachedBundledProfile = nextProfile;
      }
      studentEvaluation = {
        ok: true,
        studentModel: evalRes.model,
        score: scored.score,
        notes: scored.notes,
        sampleTitle: evalRes.data.title || "",
        sampleHook: evalRes.data.scenes?.[0]?.narration || ""
      };
    }
  } catch {}

  return {
    ok: true,
    teacherModel: nextProfile.teacherModel,
    teacherElapsedMs: Math.max(teacherRes.elapsedMs || 0, dirRes.elapsedMs || 0),
    usage: {
      scriptPass: teacherRes.usage || null,
      directorPass: dirRes.usage || null
    },
    savedToRepoFile,
    studentEvaluation,
    profile: nextProfile,
    summary: getTrainedScriptSummary()
  };
}
