# ThoughtOS — Voice Brain & Action OS

**Say it once. ThoughtOS handles the rest.**

ThoughtOS is a sleek, Jarvis-inspired, local-first Progressive Web App (PWA) with a morphing **Dynamic Island listener** triggered by saying **"Suno"**, **"Hey Suno"**, or **"Arey Suno"** (plus Hindi variants **"सुनो"**, **"हे सुनो"**, **"अरे सुनो"**). Speak in **English, Hindi, Hinglish, or any language** — ThoughtOS saves your original audio locally, translates to English, and structures clean ideas and actionable to-dos.

## Key Features

- **Dynamic Island Listener HUD:** Morphs smoothly from a compact obsidian hardware pill at the top center into an expanded Jarvis-style acoustic listener with a counter-rotating Arc Reactor SVG, live equalizer bars, neural scan indicator, and auto-stop silence bar.
- **Multi-Trigger Hands-Free Wake Engine:** Recognizes `"suno"`, `"hey suno"`, `"arey suno"`, `"arre suno"`, `"सुनो"`, `"हे सुनो"`, `"अरे सुनो"`, or custom comma-separated phrases.
- **Original Audio Always Preserved:** Real `MediaRecorder` audio blobs stored locally in **IndexedDB**, with a custom waveform player (`1x–2x` speed, scrubbing, and audio download).
- **Multilingual → English + Verification Drawer:** Switch between **Structured Idea**, **English Translation**, and **Original Transcript (Raw)** alongside your recording. Fix any misheard word and click **Save & re-structure**.
- **Unified Stream, Actions & Ideas Workspace:** Extracted tasks land directly in the **Actions** tab with priority badges, due labels (*kal*, *aaj*, *parso*, *zaroori*, *urgent*), and clickable links back to their source thought.
- **100% Free & Local-First Engines:**
  - **Default:** Browser Speech API + local Hinglish/English structurer (zero keys, zero cost). Optional free MyMemory translation fallback for non-Latin scripts.
  - **Optional BYO Free-Tier AI:** Google Gemini, Groq Llama 3.3, or local Ollama in **Settings** (keys stored strictly in your browser).
- **Obsidian Titanium Dark & Daylight Light Themes:** Defaults to the high-contrast Jarvis Obsidian Titanium theme, switchable to Daylight Glass in one click.

## Quick Start

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Deploy Publicly for Free

Deploy this static PWA to **Vercel**, **Netlify**, or **Cloudflare Pages** (HTTPS required for microphone access and PWA install):

- **Build command:** `npm run build`
- **Output directory:** `dist`

## Native Android / iOS App (Optional)

A starter `capacitor.config.ts` (`app.thoughtos.voice`) is included:

```bash
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npx cap add android
npx cap add ios
npm run build && npx cap sync
```

> **Note on "Hey Siri"-style wake words when locked:** Mobile browsers and iOS block third-party web apps from listening while the screen is locked. On iPhone, bind a 1-step **Apple Shortcut** opening `https://your-thoughtos-domain/?capture=1` to your **Action Button** or **double Back Tap** for instant capture. On Android native builds via Capacitor, you can add a foreground wake-word service (e.g. Porcupine or Vosk).
