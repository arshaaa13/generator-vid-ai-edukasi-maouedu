// Unified Gemini Model Catalog & Live API Sync Registry for MaouEdu AI Studio
// Exposes ALL Gemini model families available on the user's Gemini API Key:
// - Text / Multimodal / Reasoning / Script / Director / Vision QC (Gemini 4, 3.x, Omni, Pro, Gemma 4)
// - Image Generation (All 8 Nano Banana / Gemini Image models)
// - Text-to-Speech (All 5 Gemini TTS models: style-aware + literal)
// - Music (Lyria 3 / 3.5), Deep Research, Live Audio / Genie 4, Embeddings, & Specialized

// Zero-import pure module so gemini-client.js, gemini-tts-engine.js, and maou-engine.js can import cleanly with zero circular dependencies!
function cleanKeyLocal(raw = "") {
  return String(raw || "")
    .trim()
    .replace(/^[A-Z0-9_]+=/, "")
    .replace(/^['"]|['"]$/g, "")
    .trim();
}

function collectKeysLocal(browserKey = "") {
  const split = (v) => String(v || "").split(/[,;\n]+/).map(cleanKeyLocal).filter(Boolean);
  return Array.from(
    new Set([
      ...split(browserKey),
      ...split(process.env.GEMINI_API_KEY),
      ...split(process.env.GEMINI_API_KEY_2),
      ...split(process.env.GEMINI_API_KEY_BACKUP)
    ])
  );
}

export const GEMINI_TEXT_CATALOG = [
  // Gemini 4 Flagship Series
  { id: "gemini-4-neon", label: "Gemini 4 Neon (Flagship)", group: "Gemini 4 Flagship", tier: "Flagship" },
  { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen (Flagship)", group: "Gemini 4 Flagship", tier: "Flagship" },
  { id: "gemini-4-carbon", label: "Gemini 4 Carbon (Flagship)", group: "Gemini 4 Flagship", tier: "Flagship" },
  { id: "gemini-4-argon", label: "Gemini 4 Argon (Flagship)", group: "Gemini 4 Flagship", tier: "Flagship" },

  // Gemini 3.x Flash & Pro Series
  { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash", group: "Gemini 3.x Flash & Pro", tier: "Flash" },
  { id: "gemini-3.7-flash", label: "Gemini 3.7 Flash", group: "Gemini 3.x Flash & Pro", tier: "Flash" },
  { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash", group: "Gemini 3.x Flash & Pro", tier: "Flash" },
  { id: "gemini-3.5-flash", label: "Gemini 3.5 Flash", group: "Gemini 3.x Flash & Pro", tier: "Flash" },
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite (Cepat • Free OK)", group: "Gemini 3.x Flash & Pro", tier: "Free OK" },
  { id: "gemini-3.1-pro-preview", label: "Gemini 3.1 Pro Preview", group: "Gemini 3.x Flash & Pro", tier: "Pro" },
  { id: "gemini-3.1-pro-preview-customtools", label: "Gemini 3.1 Pro Custom Tools", group: "Gemini 3.x Flash & Pro", tier: "Pro" },
  { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash Lite (Tercepat • Free OK)", group: "Gemini 3.x Flash & Pro", tier: "Free OK" },
  { id: "gemini-3.1-flash-lite-preview", label: "Gemini 3.1 Flash Lite Preview", group: "Gemini 3.x Flash & Pro", tier: "Flash" },
  { id: "gemini-3-flash-preview", label: "Gemini 3 Flash Preview (Cepat • Free OK)", group: "Gemini 3.x Flash & Pro", tier: "Free OK" },
  { id: "gemini-pro-latest", label: "Gemini Pro Latest", group: "Gemini 3.x Flash & Pro", tier: "Pro" },
  { id: "gemini-flash-latest", label: "Gemini Flash Latest", group: "Gemini 3.x Flash & Pro", tier: "Flash" },
  { id: "gemini-flash-lite-latest", label: "Gemini Flash-Lite Latest (Free OK)", group: "Gemini 3.x Flash & Pro", tier: "Free OK" },

  // Gemini Omni & Gemma 4
  { id: "gemini-omni-1.2-flash", label: "Gemini Omni 1.2 Flash", group: "Gemini Omni & Gemma 4", tier: "Omni" },
  { id: "gemini-omni-1.1-flash", label: "Gemini Omni 1.1 Flash", group: "Gemini Omni & Gemma 4", tier: "Omni" },
  { id: "gemini-omni-flash-preview", label: "Gemini Omni Flash Preview", group: "Gemini Omni & Gemma 4", tier: "Omni" },
  { id: "gemma-4-31b-it", label: "Gemma 4 31B IT", group: "Gemini Omni & Gemma 4", tier: "Open" },
  { id: "gemma-4-26b-a4b-it", label: "Gemma 4 26B A4B IT (Free OK)", group: "Gemini Omni & Gemma 4", tier: "Free OK" },

  // Legacy 2.5 (available for legacy/paid projects)
  { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro (Legacy)", group: "Gemini 2.5 Legacy", tier: "Legacy" },
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash (Legacy)", group: "Gemini 2.5 Legacy", tier: "Legacy" },
  { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite (Legacy)", group: "Gemini 2.5 Legacy", tier: "Legacy" }
];

export const GEMINI_IMAGE_CATALOG = [
  { id: "gemini-nano-banana-2.1", label: "Nano Banana 2.1 (Terbaru)", group: "Image / Nano Banana", tier: "Latest" },
  { id: "gemini-3.1-flash-image", label: "Nano Banana 2 (Gemini 3.1 Flash Image)", group: "Image / Nano Banana", tier: "Image" },
  { id: "gemini-3.1-flash-image-preview", label: "Nano Banana 2 Preview", group: "Image / Nano Banana", tier: "Preview" },
  { id: "gemini-3.1-flash-lite-image", label: "Nano Banana 2 Lite (Cepat)", group: "Image / Nano Banana", tier: "Lite" },
  { id: "gemini-3-pro-image", label: "Nano Banana Pro (Gemini 3 Pro Image)", group: "Image / Nano Banana", tier: "Pro" },
  { id: "gemini-3-pro-image-preview", label: "Nano Banana Pro Preview", group: "Image / Nano Banana", tier: "Preview" },
  { id: "nano-banana-pro-preview", label: "Nano Banana Pro Alias", group: "Image / Nano Banana", tier: "Preview" },
  { id: "gemini-2.5-flash-image", label: "Nano Banana (Gemini 2.5 Flash Image)", group: "Image / Nano Banana", tier: "Standard" }
];

export const GEMINI_TTS_CATALOG = [
  { id: "gemini-3.1-flash-tts-preview", label: "Gemini 3.1 Flash TTS Preview (Akting Sarkas • Free OK)", group: "Gemini TTS", tier: "Style-Aware" },
  { id: "gemini-2.5-flash-preview-tts", label: "Gemini 2.5 Flash Preview TTS (Akting Sarkas • Free OK)", group: "Gemini TTS", tier: "Style-Aware" },
  { id: "gemini-3.8-flash-lite-tts", label: "Gemini 3.8 Flash Lite TTS (Cepat • Free OK)", group: "Gemini TTS", tier: "Literal" },
  { id: "gemini-3.8-flash-tts", label: "Gemini 3.8 Flash TTS (Jernih • Free OK)", group: "Gemini TTS", tier: "Literal" },
  { id: "gemini-2.5-pro-preview-tts", label: "Gemini 2.5 Pro Preview TTS (Pro Akting)", group: "Gemini TTS", tier: "Pro" }
];

export const GEMINI_MUSIC_CATALOG = [
  { id: "lyria-3.5", label: "Lyria 3.5 (Music Generation)", group: "Musik / Lyria", tier: "Music" },
  { id: "lyria-3-pro-preview", label: "Lyria 3 Pro Preview", group: "Musik / Lyria", tier: "Music" },
  { id: "lyria-3-clip-preview", label: "Lyria 3 Clip Preview", group: "Musik / Lyria", tier: "Music" },
  { id: "lyria-realtime-exp", label: "Lyria Realtime Experimental", group: "Musik / Lyria", tier: "Realtime" }
];

export const GEMINI_SPECIALIZED_CATALOG = [
  { id: "deep-research-max-preview-04-2026", label: "Deep Research Max Preview", group: "Research & Agent", tier: "Research" },
  { id: "deep-research-preview-04-2026", label: "Deep Research Preview", group: "Research & Agent", tier: "Research" },
  { id: "antigravity-preview-latest", label: "Antigravity Agent Preview Latest", group: "Research & Agent", tier: "Agent" },
  { id: "antigravity-preview-09-2026", label: "Antigravity Agent Preview 09-2026", group: "Research & Agent", tier: "Agent" },
  { id: "antigravity-preview-05-2026", label: "Antigravity Agent Preview 05-2026", group: "Research & Agent", tier: "Agent" },
  { id: "gemini-3.8-live", label: "Gemini 3.8 Live", group: "Live & Native Audio", tier: "Live" },
  { id: "gemini-3.8-live-extended-thinking", label: "Gemini 3.8 Live Extended Thinking", group: "Live & Native Audio", tier: "Live" },
  { id: "gemini-3.1-flash-live-preview", label: "Gemini 3.1 Flash Live Preview", group: "Live & Native Audio", tier: "Live" },
  { id: "gemini-2.5-flash-native-audio-latest", label: "Gemini 2.5 Flash Native Audio Latest", group: "Live & Native Audio", tier: "Audio" },
  { id: "gemini-3.5-transcribe", label: "Gemini 3.5 Transcribe", group: "Live & Native Audio", tier: "Transcribe" },
  { id: "gemini-3.5-transcribe-live", label: "Gemini 3.5 Transcribe Live", group: "Live & Native Audio", tier: "Live" },
  { id: "gemini-3.5-live-translate-preview", label: "Gemini 3.5 Live Translate Preview", group: "Live & Native Audio", tier: "Live" },
  { id: "genie-4", label: "Genie 4 (Interactive Worlds)", group: "Interactive & Specialized", tier: "World" },
  { id: "gemini-robotics-er-2-preview", label: "Gemini Robotics-ER 2 Preview", group: "Interactive & Specialized", tier: "Robotics" },
  { id: "gemini-robotics-er-2-streaming-preview", label: "Gemini Robotics-ER 2 Streaming", group: "Interactive & Specialized", tier: "Robotics" },
  { id: "gemini-2.5-computer-use-preview-10-2025", label: "Gemini 2.5 Computer Use Preview", group: "Interactive & Specialized", tier: "Agent" },
  { id: "gemini-decision-1", label: "Gemini Decision 1", group: "Interactive & Specialized", tier: "Decision" },
  { id: "gemini-embedding-2", label: "Gemini Embedding 2", group: "Embeddings", tier: "Embedding" },
  { id: "gemini-embedding-2-preview", label: "Gemini Embedding 2 Preview", group: "Embeddings", tier: "Embedding" },
  { id: "gemini-embedding-001", label: "Gemini Embedding 001", group: "Embeddings", tier: "Embedding" }
];

// Smart Auto-Router order: fastest verified Free-Tier models first, then 3.x Flash, then Gemini 4 / Pro / Omni!
export const GEMINI_TEXT_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-3-flash-preview",
  "gemini-flash-lite-latest",
  "gemini-3.5-flash-lite",
  "gemma-4-26b-a4b-it",
  "gemini-3.8-flash",
  "gemini-3.7-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash",
  "gemini-3.1-flash-lite-preview",
  "gemini-flash-latest",
  "gemma-4-31b-it",
  "gemini-4-hydrogen",
  "gemini-4-neon",
  "gemini-4-carbon",
  "gemini-4-argon",
  "gemini-3.1-pro-preview",
  "gemini-3.1-pro-preview-customtools",
  "gemini-pro-latest",
  "gemini-omni-1.2-flash",
  "gemini-omni-1.1-flash",
  "gemini-omni-flash-preview"
];

export const GEMINI_IMAGE_ALL_MODELS = GEMINI_IMAGE_CATALOG.map((m) => m.id);
export const GEMINI_TTS_ALL_MODELS = GEMINI_TTS_CATALOG.map((m) => m.id);

export function cleanModelId(raw = "") {
  const s = String(raw || "")
    .trim()
    .replace(/^models\//i, "");
  if (!s || s === "auto" || !/^[a-zA-Z0-9._-]+$/.test(s)) return "";
  return s;
}

export function resolveOrderedModels(preferredModel = "", fallbackList = GEMINI_TEXT_MODELS) {
  const pref = cleanModelId(preferredModel);
  const base = Array.isArray(fallbackList) && fallbackList.length ? fallbackList : GEMINI_TEXT_MODELS;
  if (!pref) return [...base];
  return [pref, ...base.filter((m) => m !== pref)];
}

export function getBuiltinGeminiCatalog() {
  const all = [
    ...GEMINI_TEXT_CATALOG.map((m) => ({ ...m, category: "text" })),
    ...GEMINI_IMAGE_CATALOG.map((m) => ({ ...m, category: "image" })),
    ...GEMINI_TTS_CATALOG.map((m) => ({ ...m, category: "tts" })),
    ...GEMINI_MUSIC_CATALOG.map((m) => ({ ...m, category: "music" })),
    ...GEMINI_SPECIALIZED_CATALOG.map((m) => ({ ...m, category: "specialized" }))
  ];
  return {
    source: "builtin_catalog",
    total: all.length,
    categories: {
      text: GEMINI_TEXT_CATALOG,
      image: GEMINI_IMAGE_CATALOG,
      tts: GEMINI_TTS_CATALOG,
      music: GEMINI_MUSIC_CATALOG,
      specialized: GEMINI_SPECIALIZED_CATALOG
    },
    models: all
  };
}

function classifyLiveModel(id, displayName = "", methods = []) {
  const lower = id.toLowerCase();
  if (/tts/i.test(lower)) return { category: "tts", group: "Gemini TTS" };
  if (/image|nano-banana|imagen/i.test(lower)) return { category: "image", group: "Image / Nano Banana" };
  if (/lyria/i.test(lower)) return { category: "music", group: "Musik / Lyria" };
  if (
    /embedding|live|native-audio|transcribe|genie|robotics|computer-use|decision|deep-research|antigravity|^aqa$/i.test(lower) ||
    !methods.includes("generateContent")
  ) {
    return {
      category: "specialized",
      group: /embedding/i.test(lower)
        ? "Embeddings"
        : /live|native-audio|transcribe/i.test(lower)
          ? "Live & Native Audio"
          : /research|antigravity/i.test(lower)
            ? "Research & Agent"
            : "Interactive & Specialized"
    };
  }
  const group = /^gemini-4/i.test(lower)
    ? "Gemini 4 Flagship"
    : /omni|gemma/i.test(lower)
      ? "Gemini Omni & Gemma 4"
      : /2\.5/i.test(lower)
        ? "Gemini 2.5 Legacy"
        : "Gemini 3.x Flash & Pro";
  return { category: "text", group };
}

export async function fetchLiveGeminiModels(geminiApiKey = "") {
  const builtin = getBuiltinGeminiCatalog();
  const keys = collectKeysLocal(geminiApiKey);
  if (!keys.length) {
    return { ok: true, ...builtin, warning: "GEMINI_API_KEY belum diatur — menampilkan katalog bawaan lengkap." };
  }

  const knownMeta = new Map(builtin.models.map((m) => [m.id, m]));
  let lastErr = "";

  for (const key of keys) {
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(key)}`,
        { signal: AbortSignal.timeout(10000) }
      );
      if (!resp.ok) {
        lastErr = `HTTP ${resp.status}`;
        continue;
      }
      const data = await resp.json();
      const rawModels = Array.isArray(data?.models) ? data.models : [];
      if (!rawModels.length) continue;

      const categories = { text: [], image: [], tts: [], music: [], specialized: [] };
      const all = [];
      const seen = new Set();

      for (const raw of rawModels) {
        const id = cleanModelId(raw.name || "");
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const methods = Array.isArray(raw.supportedGenerationMethods) ? raw.supportedGenerationMethods : [];
        const known = knownMeta.get(id);
        const cls = known
          ? { category: known.category, group: known.group }
          : classifyLiveModel(id, raw.displayName, methods);
        const entry = {
          id,
          label: known?.label || raw.displayName || id,
          group: cls.group,
          tier: known?.tier || (methods.includes("generateContent") ? "Live API" : "Special"),
          category: cls.category,
          methods
        };
        categories[cls.category]?.push(entry);
        all.push(entry);
      }

      // Sort text models cleanly: Gemini 4 -> Gemini 3.x -> Omni/Gemma -> Legacy 2.5
      const groupOrder = {
        "Gemini 4 Flagship": 0,
        "Gemini 3.x Flash & Pro": 1,
        "Gemini Omni & Gemma 4": 2,
        "Gemini 2.5 Legacy": 3
      };
      categories.text.sort((a, b) => (groupOrder[a.group] ?? 9) - (groupOrder[b.group] ?? 9));

      return {
        ok: true,
        source: "live_api",
        total: all.length,
        categories,
        models: all,
        warning: null
      };
    } catch (err) {
      lastErr = err?.message || "Gagal menghubungi Gemini API";
    }
  }

  return {
    ok: true,
    ...builtin,
    warning: `Sync live gagal (${lastErr}) — menampilkan katalog lengkap bawaan.`
  };
}
