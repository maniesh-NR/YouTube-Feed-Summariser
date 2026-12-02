# YouTube Feed Summariser (Gemini) — v2.12.0

A Chromium/Firefox browser **userscript** (`youtube-feed-summariser.user.js`) paired with an interactive **React 19 + Vite 8 Simulator** for testing and previewing features without an active YouTube session. It brings dockable Gemini video summaries, transcripts, non-clickbait title & representative frame replacement, multi-host podcasts, fact-checking, live voice Q&A, and offline exports directly onto YouTube feeds and watch pages.

> **Project scope note:** There is no Python CLI application in this repository. All user-facing functionality lives in the browser userscript (`/youtube-feed-summariser.user.js`), shared helper core (`/src/utils/userscript-helpers.ts`), and React Simulator (`/src`). `/update_memory.py` is solely an optional maintenance helper that syncs recent Git commit diffs into `/PROJECT_MEMORY.md`.

---

## Table of Contents
1. [Supported Userscript Managers & Browsers](#supported-userscript-managers--browsers)
2. [Installation & Updating](#installation--updating)
3. [Gemini API Configuration & Requirements](#gemini-api-configuration--requirements)
4. [Main Features](#main-features)
5. [Supported Workflows & Export Functionality](#supported-workflows--export-functionality)
6. [Development Setup & Commands](#development-setup--commands)
7. [Testing & Validation Procedures](#testing--validation-procedures)
8. [Troubleshooting & Known Limitations](#troubleshooting--known-limitations)

---

## Supported Userscript Managers & Browsers

- **Target site:** `https://www.youtube.com/*` (`@noframes`, `@run-at document-idle`)
- **Supported userscript managers:**
  - **Tampermonkey** (primary target; Chrome/Chromium, Edge, Brave, Firefox)
  - **Violentmonkey** (supported; Chromium/Firefox)
- **Required `GM_*` grants declared in `youtube-feed-summariser.user.js`:**
  - `GM_xmlhttpRequest`, `GM_getValue`, `GM_setValue`, `GM_deleteValue`, `GM_listValues`, `GM_addValueChangeListener`, `GM_registerMenuCommand`, `GM_addStyle`, `GM_setClipboard`
- **Declared `@connect` domains:**
  - `generativelanguage.googleapis.com` (Gemini REST API requests)
  - `commons.wikimedia.org` (fallback inline visual lookups)

Automated end-to-end verification in this repository targets headless **Chromium** via Playwright (`harness.js` + `shim.js`).

---

## Installation & Updating

### Install in Tampermonkey or Violentmonkey
1. Open your userscript manager dashboard (**Tampermonkey** or **Violentmonkey**) and choose **Create a new script** (or use the **Userscript Code** tab in the local Simulator and click **Copy to Clipboard**).
2. Paste the full contents of `/youtube-feed-summariser.user.js` (version `2.12.0`).
3. Verify the metadata header keeps:
   ```js
   // @name         YouTube Feed Summariser (Gemini)
   // @namespace    local.yt-feed-summariser
   // @version      2.12.0
   ```
4. Save (`Ctrl+S` / `Cmd+S`) and reload YouTube (`https://www.youtube.com/`).

### Updating an Existing Installation
- Paste the updated `youtube-feed-summariser.user.js` over your existing script while preserving `@name` (`YouTube Feed Summariser (Gemini)`) and `@namespace` (`local.yt-feed-summariser`). Matching headers preserve stored API keys, preferences, per-channel title rules, response ratings, and cached summaries in `GM_*` storage.
- Optionally back up your configuration first via **Settings & Appearance -> Export Settings (`.json`)**.

---

## Gemini API Configuration & Requirements

1. **Configuring API Keys:**
   - Open the Tampermonkey/Violentmonkey extension menu on YouTube and select **Manage Gemini API keys**, or open **Settings & Appearance -> API Keys & Custom Models** (inside the top-left Quick Menu or any summary window titlebar).
   - Add one or more Gemini API keys from Google AI Studio. Multiple keys support automatic key failover on quota or rate errors.
   - Keys are stored locally by the userscript manager (`GM_setValue`) or browser (`localStorage` in the Simulator). No API keys are hardcoded or transmitted anywhere other than Google's Gemini API (`generativelanguage.googleapis.com`).
   - `.env.example` documents `GEMINI_API_KEY` and `APP_URL` for hosted AI Studio builds; the standalone browser userscript itself reads keys configured in **Manage Gemini API keys**.

2. **Model Catalog & Fallback Ladders (Free-Tier Configured in `CONFIG`):**
   - **Text / Summarize / Fact-Check / Follow-up ladder:** `gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3-flash-preview`, `gemini-flash-latest`, `gemini-flash-lite-latest`, `gemma-4-31b-it`, `gemma-4-26b-a4b-it`
   - **Transcription:** `gemini-3.5-transcribe`, `gemini-3.5-transcribe-live`, `gemini-3.5-live-translate-preview`
   - **Text-to-Speech & Podcast Audio:** `gemini-3.8-flash-tts`, `gemini-3.8-flash-tts-preview`, `gemini-2.5-flash-preview-tts`, `gemini-2.5-pro-preview-tts` (plus browser Web Speech API fallback and Voice Design studio profiles)
   - **Translation:** `gemini-3.5-live-translate-preview` (with ladder fallback)
   - **Real-Time Live Q&A:** `gemini-3.8-live`, `gemini-3.8-live-extended-thinking`
   - **Inline Visuals / Diagrams:** `gemini-3.1-flash-lite-image` (`Nano Banana 2 Lite`), plus storyboard video frames and Wikimedia Commons search
   - **Coordinator Decisions:** `gemini-decision-1` (compares DeArrow vs. original titles for formatting-only copies and selects the best representative candidate video frame before falling back to YouTube's `"most replayed"` heatmap peak)

3. **Zero-Quota Alternative (YouTube Ask):**
   - When configured to use YouTube's built-in **Ask** provider, requests attempt YouTube Ask first and automatically fall back to your Gemini API ladder if Ask is unavailable, rate-limited, or times out.

---

## Main Features

- **In-Feed & Watch Page Integration (`Summarize`, `Transcript`, `Podcast`):**
  - Injects menu actions into YouTube card 3-dot menus and top-left launcher (`data-ytais-launcher`) without opening videos.
  - Strict **Trusted Types / CSP** compliance (`h()` / `hSvg()` / `clearEl()`, zero `innerHTML` or blocking `alert()` dialogs) isolated inside a Shadow DOM host (`#yt-ai-summary-host`).
- **Multi-Window Floating Workspace:**
  - Drag headers, resize from all 8 edges/corners, adjust windows with keyboard arrows, minimize to the bottom-right dock (auto-hidden when fullscreen is active), focus-scale active windows, and monitor unread/playback status directly on minimized tabs.
  - Minimized **History** dock tab rendered at `80%` opacity with configurable visibility (`always`, `with_tabs`, `never`) and page scope (`home_only` vs. `all_pages`).
- **Non-Clickbait Titles, DeArrow Coexistence & Paired Representative Frame Thumbnails:**
  - Automatically replaces clickbait feed and watch-page titles (`on` / `manual` / `off` modes) while respecting per-channel rules (`Default`, `Exempt`, `Always AI`) and keeping music videos exempt from automatic on-load replacement (with manual toggle available).
  - Detects active `ajayyy/DeArrow` custom titles vs. thumbnail-only clones, uses `gemini-decision-1` to spot formatting-only DeArrow copies of the original YouTube title, displays genuine DeArrow titles by default, and provides **Switch** and **Regenerate** controls next to the title.
  - Pairs the generated AI title with a representative frame from the video selected by `gemini-decision-1` (falling back to YouTube's `"most replayed"` heatmap segment and storyboard frame crops) and switches the thumbnail + title cleanly as a pair when toggling back to the original.
  - Detects YouTube `"AI"` synthetic media badges and places an `"ⓘ AI: synthetic media"` pill in the upper-right thumbnail corner with hover tooltip `"Ai: content was made with Ai"`.
- **Interactive Summaries, Transcripts, Visuals & Fact-Check:**
  - Clickable `[MM:SS]` timestamps seek the player and sync active transcript cues with **Follow-Along** lock.
  - **Summary Personas:** `Executive Brief`, `Deep Technical / Code`, `Study Quiz & Flashcards`, and `Chronological Timeline`.
  - **Long-Video Chunking (>45 min):** Chapter-aware or 20-minute map-reduce synthesis with clickable chapter navigation bars.
  - **Automatic & On-Demand Fact-Check:** Grounded claim verification with inline states (`loading`, `done`, `error`, `off`).
  - **Follow-Up Q&A & Live Mode:** Persistent per-video chat threads, model selector with automatic fallback ladder, non-freezing inline retry/switch recovery, prompt editing & version pagination (`< 1 / N >`), on-window translation, and Thumbs Up/Down response ratings with notes.
- **TTS & Multi-Host Podcast Studio:**
  - Synthesizes single-voice readouts and multi-host NotebookLM-style podcast conversations with lookahead turn pre-fetching, PCM-to-WAV wrapping, live canvas waveform visualizer, speed/pitch/volume controls, and optional continued playback while minimized.
- **Material You Personalization:**
  - 3-state `System` / `Light` / `Dark` theme synced across tabs, interactive UI accent color wheel + 12 pastel presets, and separate UI & Generated Text typography controls.

---

## Supported Workflows & Export Functionality

1. **Readability Mode & Rich JSON Export (`formatSummaryExportJson`):**
   - Distraction-free reader (`Light`, `Sepia`, `Dark`) with plain/rich text toggle, timestamp/speech math formatting, Q&A threads, response ratings, TTS metadata, and JSON download/copy.
2. **Offline Markdown / Obsidian Bundle (`.md`) (`formatSummaryExportMarkdown`):**
   - Self-contained Markdown export with YAML frontmatter, clickable timestamp links, Unicode math symbols, chapters, fact-check citations, follow-up Q&A history, and Thumbs Up/Down ratings/notes.
3. **Settings Export & Import (`.json`) (`yt-feed-summariser-settings` v1):**
   - Export all preferences, formatting profiles, per-channel rules, personas, custom models, and custom voice profiles as `.json` (download or copy).
   - **Include API keys in export** toggle is **OFF by default** and surfaces a warning banner when enabled.
   - Import validates format, version, schema bounds, and payload size (512 KB cap) before applying settings across tabs.

---

## Development Setup & Commands

### Prerequisites
- **Node.js** `22+` and **npm** (or **Bun** `1.x` for reproducible lockfile installs via `bun.lock`)
- **Python 3** (optional; only needed if running `update_memory.py` with an initialized Git repository)

### Install Dependencies
```bash
bun install --frozen-lockfile
```
For local development without Bun:
```bash
npm install
```

### Package Scripts (`package.json`)
| Command | Action | Purpose |
|---|---|---|
| `npm run dev` | `vite --port=3000 --host=0.0.0.0` | Start the interactive React Simulator on port `3000` |
| `npm run build` | `vite build` | Build production assets into `dist/` |
| `npm run preview` | `vite preview` | Preview the built production app |
| `npm run lint` | `tsc --noEmit` | Run TypeScript type checking |
| `npm run test:unit` | `tsx --test src/utils/clipboard.test.ts src/utils/userscript-helpers.test.ts` | Run clipboard and userscript helper unit & VM parity tests |
| `npm run test:all` | `node --check youtube-feed-summariser.user.js && npm run test:unit && node run_all_tests.js` | Run userscript syntax check, unit tests, and full 5-suite Playwright E2E suite |
| `npm run clean` | `rm -rf dist server.js` | Remove `dist/` build artifacts |
| `npm run backup` | `node scripts/sandbox-backup.mjs` | Create a prompt-end verified `.tar.gz` workspace snapshot |
| `npm run backup:verify` | `node scripts/sandbox-backup.mjs --verify latest` | Verify SHA-256 and archive integrity of the latest snapshot |
| `npm run harness:status` | `node scripts/harness-memory.mjs status` | Print current sandbox stage, consensus status, and backup ledger |
| `npm run harness:gate` | `node scripts/adversarial-gate.mjs` | Verify adversarial consensus and run mandatory syntax, unit, lint, build, and E2E checks |

### Additional Repository Utilities
- **Snapshot diff & selective restore (`scripts/sandbox-backup.mjs`):**
  - `node scripts/sandbox-backup.mjs --diff latest` — Diff current workspace against the latest snapshot
  - `node scripts/sandbox-backup.mjs --restore latest --file <relative-path> --dry-run` — Preview selective file restore
- **Memory log sync (`update_memory.py`):**
  - `python3 update_memory.py` — Updates `PROJECT_MEMORY.md` from recent Git commits (exits cleanly with `[!] No git history or changes found to update.` when no `.git` history exists).

---

## Testing & Validation Procedures

Run all verification commands from the repository root:

1. **Full Automated Verification (`test:all`):**
   ```bash
   npm run test:all
   ```
   Executes userscript syntax validation (`node --check youtube-feed-summariser.user.js`), unit & VM parity tests (`68` tests across `clipboard.test.ts` and `userscript-helpers.test.ts`), and all 5 Playwright Chromium E2E suites (`node run_all_tests.js`, `1088` checks across `test_menu_and_ui.js`, `test_cache_and_tabs.js`, `test_pipeline_and_api.js`, `test_ask_and_images.js`, and `test_simulator_ui.js`), failing immediately on any error.

2. **Individual Checks:**
   - Syntax check: `node --check youtube-feed-summariser.user.js`
   - Unit & parity tests: `npm run test:unit`
   - TypeScript lint & production build: `npm run lint && npm run build`

3. **Harness Consensus & Adversarial Gate:**
   ```bash
   npm run harness:gate -- --stage=stage-5-offline-export-bundle
   ```
   Executes all mandatory automated checks (`syntax`, `unit`, `lint`, `build`, `e2e`) by default, validates `sandbox-storage/memory/roadmap.json` `requiredChecks` for the target stage, and blocks if any mandatory or roadmap-required check fails, is skipped, or is unsupported. Passing `--skip-e2e` enters reduced-check mode (`verificationMode: "reduced"`), marks `fullyVerified: false`, and never passes the gate.

4. **GitHub Actions CI (`.github/workflows/ci.yml`):**
   Runs on pushes and pull requests to `main` / `master`: installs dependencies reproducibly with `bun install --frozen-lockfile`, installs Playwright Chromium, checks harness status (`npm run harness:status`), and runs `npm run harness:gate` (executing userscript syntax check, unit & parity tests, `npm run lint`, `npm run build`, and Playwright E2E once without duplicate E2E runs).

---

## Troubleshooting & Known Limitations

- **Userscript shows outdated behavior or storage resets after update:**
  Confirm `@name` (`YouTube Feed Summariser (Gemini)`) and `@namespace` (`local.yt-feed-summariser`) were preserved when updating the script. Changing either alters the extension storage partition.
- **No AI title appears on initial feed load or API errors occur:**
  - Verify at least one valid Gemini API key is saved in **Manage Gemini API keys**, and check that your userscript manager allows `@connect generativelanguage.googleapis.com`.
  - Background feed alt-title generation intentionally skips `/watch` iframe fallbacks (`allowIframeFallback: false`) so hidden videos do not silently autoplay or throttle the browser; if captions/metadata are absent for an uncached video, trigger **Summarize** or click the title-switch/regenerate button manually.
  - Transient `429` / rate-limit or unavailable model errors trigger per-model cooldowns and walk down `CONFIG.fallbackLadder`. Use inline **Try Next Free Model**, **Reset Cooldowns**, or the Tampermonkey **Re-check available Gemini models** command if needed.
- **`gemini-decision-1` unavailable for an API key/project:**
  If the `v1beta/decisions` endpoint returns unavailable/unsupported for your key, the userscript automatically reverts for the current session to deterministic title comparison and YouTube `"most replayed"` heatmap fallback.
- **Trusted Types CSP & YouTube Polymer DOM updates:**
  YouTube enforces strict Trusted Types and recycles feed card DOM nodes during SPA navigation. Keep all userscript DOM modifications using `h()` / `hSvg()` / `clearEl()`. If a YouTube UI rollout breaks selectors on a specific surface, open **Summarize** directly from the 3-dot card menu or report the DOM structure change.
- **Development Server HMR Disabled in Container:**
  `vite.config.ts` disables HMR when `DISABLE_HMR=true`. Restart the dev server (`npm run dev`) after code edits to preview updated React Simulator bundles.
- **Git History Not Initialized in Sandbox:**
  This workspace does not currently contain a `.git` repository, so `python3 update_memory.py` reports no Git history until `git init` and commits are created.
