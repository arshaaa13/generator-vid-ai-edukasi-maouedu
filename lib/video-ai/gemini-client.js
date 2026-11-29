// Unified Gemini Multimodal Transport & Model Router for MaouEdu Video AI Engine
// Supports Text-to-JSON Cinematography, 3D Rig Synthesis, and Multimodal Vision Self-Critique

export function cleanApiKey(raw = "") {
  return String(raw || "")
    .trim()
    .replace(/^[A-Z0-9_]+=/, "")
    .replace(/^['"]|['"]$/g, "")
    .trim();
}

function splitMultiKeys(raw = "") {
  return String(raw || "")
    .split(/[,;\n]+/)
    .map((part) => cleanApiKey(part))
    .filter(Boolean);
}

export function collectGeminiKeys(browserKey = "") {
  return Array.from(
    new Set([
      ...splitMultiKeys(browserKey),
      ...splitMultiKeys(process.env.GEMINI_API_KEY),
      ...splitMultiKeys(process.env.GEMINI_API_KEY_2),
      ...splitMultiKeys(process.env.GEMINI_API_KEY_BACKUP)
    ])
  );
}

import { GEMINI_TEXT_MODELS, resolveOrderedModels } from "./gemini-models.js";
import { callSumopodChatJson, cleanSumopodKey, collectSumopodKeys } from "./sumopod-client.js";
import {
  clearSumopodExhausted,
  isBalanceOrQuotaError,
  isSumopodCurrentlyExhausted,
  markSumopodExhausted
} from "./script-trainer.js";

// All active Gemini text/multimodal models ordered fastest free-tier first, then 3.x Flash, Gemini 4 Flagship, Pro & Omni
export const GEMINI_VIDEO_MODELS = GEMINI_TEXT_MODELS;

export async function callGeminiJson({
  geminiApiKey = "",
  sumopodApiKey = "",
  sumopodModel = "",
  aiProvider = "auto",
  systemInstruction = "",
  userPrompt = "",
  parts = null,
  temperature = 0.72,
  maxOutputTokens = 16384,
  timeoutMs = 24000,
  models = GEMINI_VIDEO_MODELS,
  preferredModel = ""
}) {
  const normalizedProvider = String(aiProvider || process.env.DEFAULT_AI_PROVIDER || "auto")
    .trim()
    .toLowerCase();
  const hasSumopod = collectSumopodKeys(sumopodApiKey).length > 0;
  const explicitGemini = Boolean(
    preferredModel && preferredModel !== "auto" && !String(preferredModel).startsWith("sumopod:")
  );
  const customBrowserSumopodKey = cleanSumopodKey(sumopodApiKey);
  const hasFreshCustomKey = Boolean(
    customBrowserSumopodKey && customBrowserSumopodKey !== cleanSumopodKey(process.env.SUMOPOD_API_KEY)
  );
  const skipExhaustedSumopod = !hasFreshCustomKey && isSumopodCurrentlyExhausted();
  let sumopodFallbackNotice = null;

  if (normalizedProvider === "sumopod" || (normalizedProvider === "auto" && hasSumopod && !explicitGemini)) {
    if (skipExhaustedSumopod) {
      sumopodFallbackNotice =
        "Saldo/limit Sumopod sedang habis — otomatis memakai AI Gratis Terlatih (Gemini).";
    } else {
      const sumRes = await callSumopodChatJson({
        sumopodApiKey,
        preferredModel:
          sumopodModel ||
          (String(preferredModel).startsWith("sumopod:")
            ? String(preferredModel).replace(/^sumopod:/, "")
            : ""),
        systemInstruction,
        userPrompt,
        parts,
        temperature,
        maxOutputTokens,
        timeoutMs: Math.max(timeoutMs, 30000)
      });
      if (sumRes.ok) {
        clearSumopodExhausted();
        return sumRes;
      }
      const isExhausted = Boolean(
        sumRes.balanceExhausted || isBalanceOrQuotaError(sumRes.status, sumRes.error)
      );
      if (isExhausted) {
        markSumopodExhausted(sumRes.error);
        sumopodFallbackNotice =
          "Saldo Sumopod habis — otomatis beralih ke AI Gratis Terlatih (distilasi DeepSeek V4.1)!";
      } else if (normalizedProvider === "sumopod") {
        return sumRes;
      }
    }
  }

  const candidateKeys = collectGeminiKeys(geminiApiKey);
  if (!candidateKeys.length) {
    return { ok: false, data: null, model: null, elapsedMs: 0, error: "GEMINI_API_KEY belum diatur." };
  }

  const orderedModels = resolveOrderedModels(preferredModel, models);
  const contentParts = Array.isArray(parts) && parts.length ? parts : [{ text: userPrompt }];
  const body = {
    contents: [{ role: "user", parts: contentParts }],
    generationConfig: {
      responseMimeType: "application/json",
      temperature,
      maxOutputTokens
    }
  };
  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  let lastError = "Gemini tidak mengembalikan JSON valid.";
  for (const key of candidateKeys) {
    for (const model of orderedModels) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const t0 = Date.now();
        try {
          const resp = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
              key
            )}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
              signal: AbortSignal.timeout(timeoutMs)
            }
          );

          if (resp.ok) {
            const rawJson = await resp.json();
            const resParts = rawJson?.candidates?.[0]?.content?.parts || [];
            const textOut = resParts
              .filter((p) => p?.text && !p?.thought)
              .map((p) => p.text)
              .join("\n");
            const match = textOut.match(/\{[\s\S]*\}/);
            if (match) {
              const parsed = JSON.parse(match[0]);
              return {
                ok: true,
                data: parsed,
                model,
                provider: "gemini",
                trainedStudentMode: true,
                sumopodFallbackNotice,
                elapsedMs: Date.now() - t0,
                error: null
              };
            }
            lastError = `${model}: respons tidak berisi JSON valid`;
            break;
          }

          const errSnippet = await resp.text().catch(() => "");
          lastError = `${model} HTTP ${resp.status}: ${errSnippet.slice(0, 140)}`;
          if (resp.status === 503 && attempt === 0) {
            await new Promise((r) => setTimeout(r, 700));
            continue;
          }
          break;
        } catch (err) {
          lastError = `${model}: ${err.message}`;
          break;
        }
      }
    }
  }

  return { ok: false, data: null, model: null, elapsedMs: 0, error: lastError };
}
