# Daftar Lengkap Model Gemini di Proyek MaouEdu AI

File ini adalah daftar referensi cepat semua jenis model Google Gemini yang terdaftar dan terhubung di dalam proyek ini (sumber utama: `lib/video-ai/gemini-models.js`, `lib/video-ai/veo-hero-adapter.js`, dan sinkronisasi live via `/api/models`).

---

## 1. Model Teks, Riset, Naskah, Sutradara 2D/3D & Vision QC (`GEMINI_TEXT_CATALOG` — 25 Model)
Digunakan oleh: `lib/video-ai/gemini-client.js`, `lib/maou-engine.js`, `lib/video-ai/anime-director.js`, `lib/video-ai/visual-researcher.js`, `lib/video-ai/visual-critic.js`, `lib/video-ai/director-brain.js`, `lib/voice-ai/voice-trainer.js`.

### Gemini 4 Flagship
| Model ID | Nama / Keterangan | Tier |
| --- | --- | --- |
| `gemini-4-neon` | Gemini 4 Neon (Flagship) | Flagship |
| `gemini-4-hydrogen` | Gemini 4 Hydrogen (Flagship) | Flagship |
| `gemini-4-carbon` | Gemini 4 Carbon (Flagship) | Flagship |
| `gemini-4-argon` | Gemini 4 Argon (Flagship) | Flagship |

### Gemini 3.x Flash & Pro
| Model ID | Nama / Keterangan | Tier |
| --- | --- | --- |
| `gemini-3.8-flash` | Gemini 3.8 Flash | Flash |
| `gemini-3.7-flash` | Gemini 3.7 Flash | Flash |
| `gemini-3.6-flash` | Gemini 3.6 Flash | Flash |
| `gemini-3.5-flash` | Gemini 3.5 Flash | Flash |
| `gemini-3.5-flash-lite` | Gemini 3.5 Flash Lite (Cepat • Free OK) | Free OK |
| `gemini-3.1-pro-preview` | Gemini 3.1 Pro Preview | Pro |
| `gemini-3.1-pro-preview-customtools` | Gemini 3.1 Pro Custom Tools | Pro |
| `gemini-3.1-flash-lite` | Gemini 3.1 Flash Lite (Tercepat • Free OK) | Free OK |
| `gemini-3.1-flash-lite-preview` | Gemini 3.1 Flash Lite Preview | Flash |
| `gemini-3-flash-preview` | Gemini 3 Flash Preview (Cepat • Free OK) | Free OK |
| `gemini-pro-latest` | Gemini Pro Latest | Pro |
| `gemini-flash-latest` | Gemini Flash Latest | Flash |
| `gemini-flash-lite-latest` | Gemini Flash-Lite Latest (Free OK) | Free OK |

### Gemini Omni & Gemma 4
| Model ID | Nama / Keterangan | Tier |
| --- | --- | --- |
| `gemini-omni-1.2-flash` | Gemini Omni 1.2 Flash | Omni |
| `gemini-omni-1.1-flash` | Gemini Omni 1.1 Flash | Omni |
| `gemini-omni-flash-preview` | Gemini Omni Flash Preview | Omni |
| `gemma-4-31b-it` | Gemma 4 31B IT | Open |
| `gemma-4-26b-a4b-it` | Gemma 4 26B A4B IT (Free OK) | Free OK |

### Gemini 2.5 Legacy *(pilihan manual untuk project legacy/berbayar)*
| Model ID | Nama / Keterangan | Tier |
| --- | --- | --- |
| `gemini-2.5-pro` | Gemini 2.5 Pro (Legacy) | Legacy |
| `gemini-2.5-flash` | Gemini 2.5 Flash (Legacy) | Legacy |
| `gemini-2.5-flash-lite` | Gemini 2.5 Flash-Lite (Legacy) | Legacy |

---

## 2. Model Gambar / Cutaway — Nano Banana (`GEMINI_IMAGE_CATALOG` — 8 Model)
Digunakan oleh: `lib/video-ai/mappa-asset-generator.js` & `lib/gemini-video-renderer.js`.

| Model ID | Nama / Keterangan | Tier |
| --- | --- | --- |
| `gemini-nano-banana-2.1` | Nano Banana 2.1 (Terbaru) | Latest |
| `gemini-3.1-flash-image` | Nano Banana 2 (Gemini 3.1 Flash Image) | Image |
| `gemini-3.1-flash-image-preview` | Nano Banana 2 Preview | Preview |
| `gemini-3.1-flash-lite-image` | Nano Banana 2 Lite (Cepat) | Lite |
| `gemini-3-pro-image` | Nano Banana Pro (Gemini 3 Pro Image) | Pro |
| `gemini-3-pro-image-preview` | Nano Banana Pro Preview | Preview |
| `nano-banana-pro-preview` | Nano Banana Pro Alias | Preview |
| `gemini-2.5-flash-image` | Nano Banana (Gemini 2.5 Flash Image) | Standard |

---

## 3. Model Suara Gratis / Text-to-Speech (`GEMINI_TTS_CATALOG` — 5 Model)
Digunakan oleh: `lib/voice-ai/gemini-tts-engine.js` (+ rotasi otomatis & Broadcast PCM DSP).

| Model ID | Nama / Keterangan | Mode Prompt |
| --- | --- | --- |
| `gemini-3.1-flash-tts-preview` | Gemini 3.1 Flash TTS Preview (Akting Sarkas • Free OK) | Style-Aware |
| `gemini-2.5-flash-preview-tts` | Gemini 2.5 Flash Preview TTS (Akting Sarkas • Free OK) | Style-Aware |
| `gemini-3.8-flash-lite-tts` | Gemini 3.8 Flash Lite TTS (Cepat • Free OK) | Literal (Teks ID murni) |
| `gemini-3.8-flash-tts` | Gemini 3.8 Flash TTS (Jernih • Free OK) | Literal (Teks ID murni) |
| `gemini-2.5-pro-preview-tts` | Gemini 2.5 Pro Preview TTS (Pro Akting) | Style-Aware (Pro) |

---

## 4. Model Video Hero-Shot — Google Veo (`VEO_HERO_MODELS` — 2 Model)
Digunakan oleh: `lib/video-ai/veo-hero-adapter.js` *(opsional, aktif jika `ENABLE_VEO_HERO_SHOTS=true`)*.

| Model ID | Keterangan |
| --- | --- |
| `veo-3.0-fast-generate-preview` | Veo 3.0 Fast Image-to-Video |
| `veo-2.0-generate-001` | Veo 2.0 Image-to-Video |

---

## 5. Model Musik — Lyria (`GEMINI_MUSIC_CATALOG` — 4 Model)
Terdaftar di katalog `lib/video-ai/gemini-models.js` & disinkronkan lewat `/api/models`.

| Model ID | Nama / Keterangan | Tier |
| --- | --- | --- |
| `lyria-3.5` | Lyria 3.5 (Music Generation) | Music |
| `lyria-3-pro-preview` | Lyria 3 Pro Preview | Music |
| `lyria-3-clip-preview` | Lyria 3 Clip Preview | Music |
| `lyria-realtime-exp` | Lyria Realtime Experimental | Realtime |

---

## 6. Model Research, Live Audio, Interaktif & Embeddings (`GEMINI_SPECIALIZED_CATALOG` — 20 Model)
Terdaftar di `lib/video-ai/gemini-models.js` & tersinkron otomatis lewat `/api/models`:

- **Research & Agent:**
  - `deep-research-max-preview-04-2026`
  - `deep-research-preview-04-2026`
  - `antigravity-preview-latest`
  - `antigravity-preview-09-2026`
  - `antigravity-preview-05-2026`
- **Live & Native Audio:**
  - `gemini-3.8-live`
  - `gemini-3.8-live-extended-thinking`
  - `gemini-3.1-flash-live-preview`
  - `gemini-2.5-flash-native-audio-latest`
  - `gemini-3.5-transcribe`
  - `gemini-3.5-transcribe-live`
  - `gemini-3.5-live-translate-preview`
- **Interactive & Specialized:**
  - `genie-4` (Interactive Worlds)
  - `gemini-robotics-er-2-preview`
  - `gemini-robotics-er-2-streaming-preview`
  - `gemini-2.5-computer-use-preview-10-2025`
  - `gemini-decision-1`
- **Embeddings:**
  - `gemini-embedding-2`
  - `gemini-embedding-2-preview`
  - `gemini-embedding-001`

---

## 7. Tambahan Otomatis dari Live Sync `/api/models`
Saat tombol **🔄 Sync Live Semua Model dari API Gemini** diklik di menu **⚙️ API & Voice**, endpoint `/api/models` juga otomatis menarik model tambahan yang aktif di API key (termasuk `gemini-2.5-flash-native-audio-preview-09-2025`, `gemini-2.5-flash-native-audio-preview-12-2025`, `aqa`, dan model baru apa pun yang dirilis Google ke depannya).
