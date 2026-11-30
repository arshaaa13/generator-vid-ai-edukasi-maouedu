// Zero-Quota Browser-Side Neural Indonesian Male TTS (Official MIT Piper VITS ONNX: id_ID-news_tts-medium)
// Runs 100% client-side in WebAssembly (no COOP/COEP headers required, no API keys, no quota limits, no DRM).
// Downloads the 22.05kHz Indonesian male neural voice once from official rhasspy/piper-voices on HuggingFace,
// caches it permanently in browser OPFS / Cache Storage, and reuses the ONNX session across scenes (<1s/scene).

const MODEL_BASE =
  "https://huggingface.co/rhasspy/piper-voices/resolve/main/id/id_ID/news_tts/medium";
const MODEL_ONNX_URL = `${MODEL_BASE}/id_ID-news_tts-medium.onnx`;
const MODEL_CONFIG_URL = `${MODEL_BASE}/id_ID-news_tts-medium.onnx.json`;

const ORT_MODULE_URL = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/+esm";
const ORT_WASM_BASE = "https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/";
const PHONEMIZE_MODULE_URL =
  "https://cdn.jsdelivr.net/npm/@diffusionstudio/vits-web@1.0.3/dist/piper-DeOu3H9E.js/+esm";
const PHONEMIZE_WASM_BASE =
  "https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize";

const OPFS_DIR_NAME = "maouedu-piper-neural";
const CACHE_STORAGE_NAME = "maouedu-piper-neural-v1";

let ortMod = null;
let phonemizeMod = null;
let cachedConfig = null;
let cachedSession = null;
let initPromise = null;
let synthQueue = Promise.resolve();

async function readCachedBlob(url) {
  const filename = url.split("/").pop();
  try {
    if (navigator?.storage?.getDirectory) {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle(OPFS_DIR_NAME, { create: true });
      const handle = await dir.getFileHandle(filename);
      const file = await handle.getFile();
      if (file && file.size > 1000) return file;
    }
  } catch {}
  try {
    if (typeof caches !== "undefined") {
      const cache = await caches.open(CACHE_STORAGE_NAME);
      const hit = await cache.match(url);
      if (hit && hit.ok) {
        const blob = await hit.blob();
        if (blob && blob.size > 1000) return blob;
      }
    }
  } catch {}
  return null;
}

async function writeCachedBlob(url, blob) {
  const filename = url.split("/").pop();
  try {
    if (navigator?.storage?.getDirectory) {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle(OPFS_DIR_NAME, { create: true });
      const handle = await dir.getFileHandle(filename, { create: true });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    }
  } catch {}
  try {
    if (typeof caches !== "undefined") {
      const cache = await caches.open(CACHE_STORAGE_NAME);
      await cache.put(url, new Response(blob, { headers: { "Content-Type": blob.type || "application/octet-stream" } }));
    }
  } catch {}
}

async function fetchWithProgress(url, onProgress) {
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Gagal mengunduh aset Neural TTS (${resp.status}): ${url.split("/").pop()}`);
  }
  const total = Number(resp.headers.get("Content-Length") || 0);
  const reader = resp.body?.getReader?.();
  if (!reader) {
    return await resp.blob();
  }
  const chunks = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    if (onProgress && total > 0) {
      onProgress({ loaded, total, pct: Math.min(99, Math.round((loaded * 100) / total)) });
    }
  }
  return new Blob(chunks, { type: resp.headers.get("Content-Type") || "application/octet-stream" });
}

async function loadOrFetchBlob(url, onProgress) {
  const hit = await readCachedBlob(url);
  if (hit) return hit;
  const blob = await fetchWithProgress(url, onProgress);
  await writeCachedBlob(url, blob);
  return blob;
}

function cleanIndonesianForPiper(rawText = "") {
  return String(rawText || "")
    .replace(/\[([^\]]+)\]/g, "$1")
    .replace(/[“”"]/g, "")
    .replace(/[—–]/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitIntoBalancedSentences(text = "") {
  const cleaned = cleanIndonesianForPiper(text);
  if (!cleaned) return [];
  const rawParts = cleaned.split(/(?<=[.!?])\s+/).filter(Boolean);
  const out = [];
  let buf = "";
  for (const part of rawParts) {
    const next = buf ? `${buf} ${part}` : part;
    if (next.length > 210 && buf) {
      out.push(buf);
      buf = part;
    } else {
      buf = next;
    }
  }
  if (buf) out.push(buf);
  return out;
}

function resolveProsodyScales(config, presetId = "maou_overlord", phase = "JADI") {
  const baseNoise = Number(config?.inference?.noise_scale ?? 0.667);
  let lengthScale = Number(config?.inference?.length_scale ?? 1.0);
  const baseNoiseW = Number(config?.inference?.noise_w ?? 0.8);

  if (presetId === "maou_overlord") lengthScale *= 1.04;
  else if (presetId === "maou_narrator") lengthScale *= 1.08;
  else if (presetId === "maou_intense") lengthScale *= 0.94;
  else if (presetId === "maou_chill") lengthScale *= 1.01;

  const p = String(phase || "JADI").toUpperCase();
  if (p === "HOOK") lengthScale *= 0.96;
  else if (p === "TAPI") lengthScale *= 0.93;
  else if (p === "CLIMAX") lengthScale *= 1.01;

  lengthScale = Math.max(0.82, Math.min(1.22, lengthScale));
  return { noiseScale: baseNoise, lengthScale, noiseW: baseNoiseW };
}

async function ensurePiperReady(onProgress) {
  if (cachedSession && cachedConfig && ortMod && phonemizeMod) return;
  if (initPromise) return await initPromise;

  initPromise = (async () => {
    const [pMod, oMod] = await Promise.all([
      import(PHONEMIZE_MODULE_URL),
      import(ORT_MODULE_URL)
    ]);
    phonemizeMod = pMod;
    ortMod = oMod;

    // Single-threaded WASM works reliably across all browsers without requiring COOP/COEP headers
    ortMod.env.allowLocalModels = false;
    ortMod.env.wasm.numThreads = 1;
    ortMod.env.wasm.wasmPaths = ORT_WASM_BASE;

    const cfgBlob = await loadOrFetchBlob(MODEL_CONFIG_URL);
    cachedConfig = JSON.parse(await cfgBlob.text());

    const modelBlob = await loadOrFetchBlob(MODEL_ONNX_URL, onProgress);
    const modelBytes = new Uint8Array(await modelBlob.arrayBuffer());
    cachedSession = await ortMod.InferenceSession.create(modelBytes, {
      executionProviders: ["wasm"]
    });
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return await initPromise;
}

async function phonemizeIndonesianToIds(sentence, config) {
  const voiceCode = config?.espeak?.voice || "id";
  const inputJson = JSON.stringify([{ text: sentence }]);
  const phonemeResult = await new Promise((resolve, reject) => {
    let settled = false;
    phonemizeMod
      .createPiperPhonemize({
        print: (line) => {
          if (settled) return;
          try {
            const parsed = JSON.parse(line);
            if (Array.isArray(parsed?.phoneme_ids) || Array.isArray(parsed?.phonemes)) {
              settled = true;
              resolve(parsed);
            }
          } catch {}
        },
        printErr: (errLine) => {
          if (!settled && /error|fatal/i.test(String(errLine || ""))) {
            settled = true;
            reject(new Error(String(errLine)));
          }
        },
        locateFile: (file) => {
          if (file.endsWith(".wasm")) return `${PHONEMIZE_WASM_BASE}.wasm`;
          if (file.endsWith(".data")) return `${PHONEMIZE_WASM_BASE}.data`;
          return file;
        }
      })
      .then((instance) => {
        instance.callMain([
          "-l",
          voiceCode,
          "--input",
          inputJson,
          "--espeak_data",
          "/espeak-ng-data"
        ]);
        if (!settled) {
          settled = true;
          reject(new Error("Piper phonemizer tidak mengembalikan phoneme_ids."));
        }
      })
      .catch((err) => {
        if (!settled) {
          settled = true;
          reject(err);
        }
      });
  });

  // Prefer mapping IPA phonemes through the model's exact phoneme_id_map when available,
  // falling back directly to phonemizer's built-in phoneme_ids.
  const idMap = config?.phoneme_id_map;
  if (Array.isArray(phonemeResult?.phonemes) && idMap && typeof idMap === "object") {
    const bos = idMap["^"] || [1];
    const eos = idMap["$"] || [2];
    const pad = idMap["_"] || [0];
    const mapped = [...bos];
    for (const ph of phonemeResult.phonemes) {
      const ids = idMap[ph];
      if (Array.isArray(ids)) {
        mapped.push(...ids, ...pad);
      }
    }
    mapped.push(...eos);
    if (mapped.length > 4) return mapped;
  }

  return phonemeResult.phoneme_ids;
}

/**
 * Synthesizes natural Indonesian male neural speech (22.05kHz Float32 PCM) locally in the browser.
 * Serialized through an internal queue so parallel scene requests reuse the single ONNX session safely.
 */
export async function synthesizeIndonesianNeuralPcm({
  text = "",
  presetId = "maou_overlord",
  phase = "JADI",
  onProgress = null
} = {}) {
  const sentences = splitIntoBalancedSentences(text);
  if (!sentences.length) {
    throw new Error("Teks kosong untuk Neural TTS Indonesia.");
  }

  const runTask = async () => {
    await ensurePiperReady(onProgress);

    const sampleRate = Number(cachedConfig?.audio?.sample_rate || 22050);
    const { noiseScale, lengthScale, noiseW } = resolveProsodyScales(cachedConfig, presetId, phase);
    const pauseSamples = Math.round(sampleRate * 0.14);
    const segments = [];
    let totalLen = 0;

    for (let sIdx = 0; sIdx < sentences.length; sIdx++) {
      const ids = await phonemizeIndonesianToIds(sentences[sIdx], cachedConfig);
      if (!ids || ids.length < 2) continue;

      const inputTensor = new ortMod.Tensor(
        "int64",
        BigInt64Array.from(ids.map((n) => BigInt(n))),
        [1, ids.length]
      );
      const lenTensor = new ortMod.Tensor("int64", BigInt64Array.from([BigInt(ids.length)]), [1]);
      const scalesTensor = new ortMod.Tensor(
        "float32",
        new Float32Array([noiseScale, lengthScale, noiseW]),
        [3]
      );

      const feeds = {
        input: inputTensor,
        input_lengths: lenTensor,
        scales: scalesTensor
      };
      if (cachedConfig?.speaker_id_map && Object.keys(cachedConfig.speaker_id_map).length > 0) {
        feeds.sid = new ortMod.Tensor("int64", BigInt64Array.from([0n]), [1]);
      }

      const results = await cachedSession.run(feeds);
      const pcm = results?.output?.data;
      if (pcm && pcm.length) {
        const copy = new Float32Array(pcm.length);
        copy.set(pcm);
        segments.push(copy);
        totalLen += copy.length;
        if (sIdx < sentences.length - 1) {
          segments.push(new Float32Array(pauseSamples));
          totalLen += pauseSamples;
        }
      }
    }

    if (!totalLen) {
      throw new Error("Piper Neural TTS menghasilkan audio kosong.");
    }

    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const seg of segments) {
      merged.set(seg, offset);
      offset += seg.length;
    }

    return {
      samples: merged,
      sampleRate,
      voiceId: "id_ID-news_tts-medium",
      durationSec: Number((merged.length / sampleRate).toFixed(2))
    };
  };

  // Serialize ONNX session execution to avoid concurrent session.run() contention
  const taskPromise = synthQueue.then(runTask, runTask);
  synthQueue = taskPromise.catch(() => {});
  return await taskPromise;
}

export async function isIndonesianNeuralCached() {
  const hit = await readCachedBlob(MODEL_ONNX_URL);
  return Boolean(hit);
}
