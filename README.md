# YouTube Feed Summariser (Gemini) — v2.12.0

A Chromium/Firefox browser **userscript** (`youtube-feed-summariser.user.js`) paired with an interactive **React 19 + Vite 8 Simulator** for testing and previewing features without an active YouTube session. It brings dockable Gemini video summaries, transcripts, non-clickbait title & representative frame replacement, multi-host podcasts, fact-checking, live voice Q&A, and offline exports directly onto YouTube feeds and watch pages.

> **Release & Compatibility Status (`v2.12.0`):** Local implementation and automated verification through **Execution 4D-3A-R2** run cleanly in headless Chromium / Node harnesses (`CI-OBS-01`, `CI-OBS-02`, `PUB-OBS-03`, `vite@8.4.4` / `GHSA-p4f5-76q4-ffq7` remediation, loopback `127.0.0.1` dev host default, and Windows portability hardening), **but public distribution release remains BLOCKED** pending Windows/GitHub push & PR CI closure (`f814b162` still carries tracked `snap-20261115` until pushed), **Execution 4D-3B** real browser / Tampermonkey / Violentmonkey / live Gemini compatibility verification, off-box private archive confirmation, historical cleanup decision (**Execution 4D-3C**), and independent review signoff (`REV-OBS-01`).

> **Package & Provenance Note (`L-01`):**
> - All active runtime code lives in `/youtube-feed-summariser.user.js` (browser userscript), `/src/utils/userscript-helpers.ts` (shared helper core), and `/src` (Vite React Simulator).
> - `/YouTube-Feed-Summariser/` is a preserved historical upstream attribution & MIT license directory (`README.md`, `TAGS.md`, `LICENSE`, identical to root `/LICENSE`) containing zero active runtime files.
> - `/metadata.json` retains `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` solely as Google AI Studio Build host metadata; neither the standalone userscript nor the Simulator runs a backend Gemini proxy server.
> - `/update_memory.py` is an optional Git commit sync helper that exits cleanly when `.git` is absent.

---

## Table of Contents
1. [Supported Userscript Managers & Browsers](#supported-userscript-managers--browsers)
2. [Installation & Updating](#installation--updating)
3. [Gemini API Configuration, Privacy & External Origins](#gemini-api-configuration-privacy--external-origins)
4. [Implemented Features & Safeguards](#implemented-features--safeguards)
5. [Supported Workflows & Export Functionality](#supported-workflows--export-functionality)
6. [Development Setup & Commands](#development-setup--commands)
7. [Testing, CI & Acceptance Governance](#testing-ci--acceptance-governance)
8. [Troubleshooting & Known Limitations](#troubleshooting--known-limitations)

---

## Supported Userscript Managers & Browsers

- **Target site:** `https://www.youtube.com/*` (`@noframes`, `@run-at document-idle`)
- **Target userscript managers:**
  - **Tampermonkey** (Chromium desktop browsers & Firefox)
  - **Violentmonkey** (Chromium desktop browsers & Firefox)
- **Required `GM_*` grants declared in `youtube-feed-summariser.user.js`:**
  - `GM_xmlhttpRequest`, `GM_getValue`, `GM_setValue`, `GM_deleteValue`, `GM_listValues`, `GM_addValueChangeListener`, `GM_registerMenuCommand`, `GM_addStyle`, `GM_setClipboard`
- **Declared `@connect` domains:**
  - `generativelanguage.googleapis.com` (Gemini REST requests)
  - `commons.wikimedia.org` (optional fallback inline visual lookups)

Automated E2E verification in this workspace targets headless **Chromium** via Playwright (`harness.js` + `shim.js` + Vite Simulator). Real-world live-browser, Tampermonkey/Violentmonkey, Firefox, and live API verification is tracked separately in `sandbox-storage/reviews/execution-4d-1/COMPATIBILITY_TEST_MATRIX_4D2.md` (**Execution 4D-2**).

---

## Installation & Updating

### Install in Tampermonkey or Violentmonkey
1. Open your userscript manager dashboard (**Tampermonkey** or **Violentmonkey**) and choose **Create a new script** (or open the **Userscript Code** tab in the local Simulator and click **Copy to Clipboard**).
2. Paste the full contents of `/youtube-feed-summariser.user.js` (version `2.12.0`).
3. Confirm the header preserves:
   ```js
   // @name         YouTube Feed Summariser (Gemini)
   // @namespace    local.yt-feed-summariser
   // @version      2.12.0
   ```
4. Save (`Ctrl+S` / `Cmd+S`) and reload YouTube (`https://www.youtube.com/`).

### Updating an Existing Installation
- Paste updated `youtube-feed-summariser.user.js` over your existing script while keeping `@name` (`YouTube Feed Summariser (Gemini)`) and `@namespace` (`local.yt-feed-summariser`) unchanged so `GM_*` API keys, preferences, per-channel rules, follow-up chats, podcast interactions, and cached summaries migrate seamlessly (`ytais_storage_schema` v1).
- Older podcast episodes stored without `episodeId` or `updatedAt` load lazily via deterministic `pod_legacy_*` normalization without corrupting existing data.
- Back up settings first via **Settings & Appearance -> Export Settings (`.json`)** (note API keys stay excluded unless explicitly opted in).

---

## Gemini API Configuration, Privacy & External Origins

### Configuring & Securing API Keys
1. Open the extension menu on YouTube and select **Manage Gemini API keys**, or open **Settings & Appearance -> API Keys & Custom Models** from the top-left Quick Menu (`data-ytais-launcher`) or summary window titlebar.
2. Add one or more personal **Gemini API keys** from Google AI Studio (create a dedicated billing-capped key rather than an unconstrained production key). Multiple keys enable automatic rotation/failover on quota/rate errors.
3. `.env.example` documents `GEMINI_API_KEY` and `APP_URL` only for hosted AI Studio container metadata; standalone browser userscript and Simulator runs use keys entered in settings.

### Credential Trust Boundaries & Limitations (`I-01`)
- **Gemini REST Authentication (`x-goog-api-key`):** Summary, transcript, translation, fact-check, image generation, TTS, and `gemini-decision-1` REST calls send the user API key inside the `x-goog-api-key` HTTP header.
- **Gemini Live WebSocket (`?key=` URL parameter):** Because browser `WebSocket` constructors cannot attach custom HTTP auth headers, Live Q&A connects to `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?key=...`. Treat Live network captures carefully; local loggers scrub keys from strings (`redactSensitiveLogText`).
- **Storage Isolation Caveat (Masking Is NOT Encryption):**
  - Userscript profiles store keys via `GM_setValue('keys', ...)` inside the userscript manager's isolated storage (unencrypted beyond browser/OS profile protection).
  - The React Simulator persists test/preview keys in browser **`localStorage['yt_sim_api_keys']`** as **plaintext JSON**. `••••` display masking (`SettingsModal`) and `<input type="password">` hide characters visually only and **do NOT encrypt keys at rest**. Never store production keys in shared/untrusted Simulator browser sessions.
- **Exports:** Settings JSON export (`yt-feed-summariser-settings` v1) **excludes API keys by default**; enabling *"Include API keys in export"* emits plaintext credentials and displays a warning banner.
- **Key Rotation & Revocation:** If a key is suspected exposed (e.g., via shared settings JSON, devtools trace, or workstation compromise), revoke/delete it immediately in **Google AI Studio** and replace it in **Manage Gemini API keys**.

### External Origins & Data Flows (`I-02`)
| Origin | Direction & Purpose | Notes |
|---|---|---|
| `https://www.youtube.com` | Local host DOM/caption extraction & player sync | Authenticated in-tab browser origin; no developer server telemetry |
| `https://i.ytimg.com` | Storyboard frame crops & fallback thumbnails | Requested with `referrerPolicy="no-referrer"` |
| `https://generativelanguage.googleapis.com` (`https:` + `wss:`) | Gemini REST & Live API requests using user's BYO key | User prompt/title/transcript sent directly to Google Gemini API |
| `https://commons.wikimedia.org` | Optional offline/diagram visual search & safe image links | `safeExternalUrl` validated; `noopener noreferrer` links |
| `ajayyy/DeArrow` DOM | Read-only coexistence with DeArrow `.cbCustomTitle` DOM nodes | Preserves DeArrow titles; optional text comparison if Decision model active |
| `https://fonts.googleapis.com` / `fonts.gstatic.com` | React Simulator UI fonts (`index.html` only) | Not requested by standalone `.user.js` |

### Model Catalog & Fallback Ladders (`CONFIG`)
- **Text / Summarize / Fact-Check / Follow-Up Ladder:** `gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3-flash-preview`, `gemini-flash-latest`, `gemini-flash-lite-latest`, `gemma-4-31b-it`, `gemma-4-26b-a4b-it`
- **Transcription:** `gemini-3.5-transcribe`, `gemini-3.5-transcribe-live`, `gemini-3.5-live-translate-preview`
- **TTS & Podcast Audio:** `gemini-3.8-flash-tts`, `gemini-3.8-flash-tts-preview`, `gemini-2.5-flash-preview-tts`, `gemini-2.5-pro-preview-tts` (plus browser `speechSynthesis` fallback and Voice Design studio profiles)
- **Translation:** `gemini-3.5-live-translate-preview`
- **Real-Time Live Q&A:** `gemini-3.8-live`, `gemini-3.8-live-extended-thinking`
- **Inline Visuals / Diagrams:** `gemini-3.1-flash-lite-image` (`Nano Banana 2 Lite`), plus storyboard frames & Wikimedia Commons fallback
- **Coordinator Decisions:** `gemini-decision-1` (compares DeArrow vs. original titles for formatting-only duplicates and selects representative frames before `"most replayed"` heatmap fallback)

---

## Implemented Features & Safeguards

- **Multi-Window Summary Workspace:**
  - Drag headers, resize from all 8 edges/corners, move/resize via keyboard arrows, focus-scale (`1.015x`), and minimize to the bottom-right dock (`80%` opacity History dock tab with `always` / `with_tabs` / `never` visibility and automatic fullscreen hiding).
- **Non-Clickbait Titles, DeArrow Coexistence & Paired Thumbnails:**
  - `on` / `manual` / `off` title generation, per-channel `Default` / `Exempt` / `Always AI` rules, music exemption with manual icon toggle, DeArrow detection + Switch + Regenerate controls, paired representative/heatmap thumbnails, and `"ⓘ AI: synthetic media"` corner badges.
- **Translation & Translated TTS Progress:**
  - Non-locking rapid target-language switching (`translateCurrentContent` request sequences + cancellation), side-by-side translated transcript view, and synchronized header TTS progress bar (`header-translated-tts-progress`).
- **Podcast Generation, Continuation & Interactive Q&A:**
  - Multi-host scripted episodes with lookahead audio pre-fetching, PCM-to-WAV wrapping, episode-scoped Q&A interruption/resumption (`episodeId`), and progressive multi-part continuation.
- **Minimized Audio Playback:**
  - `continue_audio_on_minimize` (default `true`) keeps TTS/Podcast playback running smoothly with dock Pause/Resume/Stop mini-controls while always halting playback cleanly upon window close.
- **Voice Recognition & Speech Limitations:**
  - Uses browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) where supported (primarily Chromium desktop with mic permission); unsupported browsers (e.g., Firefox or restricted sandboxes) surface safe capability warnings rather than failing silently.
- **Safe External URLs & Image Previews:**
  - Strict `safeExternalUrl` (`http:` / `https:` only, no embedded `@` credentials) + `noopener noreferrer` + `referrerPolicy="no-referrer"`, `isSafeGeneratedImageUrl` validation, and portaled in-app **Image Lightbox** preview modal.
- **PDF, Clipboard & Export Security:**
  - Readability print/PDF formatting (`Light`, `Sepia`, `Dark`), `copyTextSafely()` / `copyTextWithFallback()` cascading `GM_setClipboard` -> Clipboard API -> textarea `execCommand` fallback, rich JSON export (`formatSummaryExportJson`), offline Markdown/Obsidian export (`formatSummaryExportMarkdown`), and a one-click **Copy Markdown Bundle** quick action in the export popover (`.yt-export-copy-md-btn`), compact header overflow menu (`.yt-overflow-copy-md-btn`), and Readability bar (`.yt-readability-copy-md-btn`).
- **Asynchronous Lifecycle Cancellation & Incremental DOM Updates:**
  - Request sequence tokens + `AbortController` cancellation + cache epoch guards (`isCacheWriteSuppressed`) prevent closed/superseded requests from leaking audio or overwriting cleared cache.
  - Incremental `SummaryWindow.renderAll()` (`computeBodyRenderSignature`) preserves in-progress chat drafts, inline edit selections, `scrollTop`, and embedded player `<iframe>`s across updates.
- **Unified Dialog, Focus & Escape Arbitration:**
  - `activeOverlayStack` with monotonic `DIALOG_Z_INDEX_TIERS`, single top-most Escape dismissal, modal Tab focus trapping, opener focus restoration, strict Trusted Types compliance (`h()`, `hSvg()`, `clearEl()`, zero `innerHTML`), and zero blocking `alert()` / `confirm()` dialogs.
- **Storage Retention, Schema Protection & Clear Semantics:**
  - Class A–E retention taxonomy enforces bounded LRU + approximate byte ceilings (`100` / ~4 MiB summaries with `>750 KiB` compaction dropping generated images first, `40` / ~2 MiB regenerable podcasts preserving user Q&A, `500` alt-titles & `ai_made`, `25` / 7d `models_cache`, `>7d` stale non-busy `win:*` cleanup).
  - **"Clear Cached Summaries"** preserves open windows, Class A settings/API keys/rules/ratings, and Class E follow-up chats/user Q&A/drafts.
  - `ytais_storage_schema` v1 migration recovers cleanly from interruptions, defers writes cleanly on unknown future schemas (`version > 1`), recovers from `QuotaExceededError`, and maintains `O(1)` dock badge counts via `cache_index`/`cache_meta`.
- **Production Debug Hygiene & Test Isolation:**
  - `CONFIG.debug` defaults to `false`; opt-in debugging uses `redactSensitiveLogText()` / `sanitizeLogArg()` and stripped diagnostic payloads; internal test overrides accept only lexical `__YTAIS_TEST_HARNESS_CAPABILITY__` closures while scrubbing legacy `window.__yt_summariser_test_*` globals.

---

## Development Setup & Commands

### Prerequisites
- **Node.js** `22+` and **npm**
- **Bun** `1.4.5` (`bun.lock` lockfile) for deterministic installs

### Install Dependencies
```bash
bun install --frozen-lockfile
```

### Package Scripts (`package.json`)
| Command | Action | Purpose |
|---|---|---|
| `npm run dev` | `vite --port=3000` | Start interactive React Simulator on port `3000` (binds `127.0.0.1` locally; `0.0.0.0` only inside managed sandboxes or via `dev:aistudio`) |
| `npm run dev:local` | `vite --port=3000 --host=127.0.0.1` | Explicitly bind local Simulator dev server to loopback `127.0.0.1` |
| `npm run dev:aistudio` | `vite --port=3000 --host=0.0.0.0` | Explicit container/proxy host binding for managed AI Studio preview |
| `npm run build` | `vite build` | Build production Simulator bundle into `dist/` |
| `npm run preview` | `vite preview` | Preview built Simulator |
| `npm run lint` | `tsc --noEmit` | Run TypeScript type check |
| `npm run test:unit` | `tsx --test src/utils/*.test.ts` | Run clipboard, helper VM parity, harness/CI regression, and integration contract tests |
| `npm run test:all` | `node --check ... && npm run test:unit && node run_all_tests.js` | Run syntax check, unit/VM/contract tests, and all 5 Playwright Chromium E2E suites |
| `npm run verify:integrity` | `node scripts/release-integrity.mjs` | Verify `execution-manifest.json`, version consistency (`2.12.0`), CI workflow security/structure, backup metadata, and required artifacts |
| `npm run verify:publication-tree` | `node scripts/release-integrity.mjs --publication-tree` | Enforce `PUB-OBS-03` tracked/staged publication-tree hygiene (rejecting tracked archives, raw attachments, `.env`, secrets) |
| `npm run harness:status` | `node scripts/harness-memory.mjs status` | Show active execution, Stage 5 history, candidate identity digest, and release governance status |
| `npm run harness:gate` | `node scripts/adversarial-gate.mjs` | Run execution-aware verification & gate for `execution-manifest.json` `activeExecutionId` (no silent Stage 5 fallback) |
| `npm run harness:gate:release` | `node scripts/adversarial-gate.mjs --current` | Explicitly verify current active release candidate execution (invoked by CI with `--no-write`) |
| `npm run harness:gate:historical` | `node scripts/adversarial-gate.mjs --stage=stage-5-offline-export-bundle` | Preserve & read-only verify historical Stage 5 consensus |
| `npm run backup` | `node scripts/sandbox-backup.mjs` | Create verified local `.tar.gz` snapshot in `sandbox-storage/backups/` |
| `npm run backup:verify` | `node scripts/sandbox-backup.mjs --verify latest` | Verify SHA-256 and archive integrity of latest local snapshot |

---

## Testing, CI & Acceptance Governance

1. **Automated Unit, VM Parity, Integration Contracts & Infrastructure Tests (`npm run test:unit`):**
   - Covers `src/utils/clipboard.test.ts`, `src/utils/userscript-helpers.test.ts`, `src/utils/harness-verification.test.ts` (including execution-aware gate, candidate identity, CI SHA pinning, `CI-OBS-01`/`02` observability, `PUB-OBS-03` publication-tree hygiene, Vite security/loopback default, Windows portability contracts, and failure-propagation checks), and `src/utils/integration-contracts.test.ts`.
   - Run `npm run test:unit` / `npm run test:all` for live counts.
2. **Execution-Aware Verification Gate (`npm run harness:gate` / `harness:gate:release`):**
   - Resolves `activeExecutionId` from `sandbox-storage/memory/execution-manifest.json` (`execution-4d-3a-r3-windows-import-and-ci-closure`), computes deterministic `candidateIdentity.sourceManifestDigest` + `lockfileSha256`, validates version lock (`2.12.0`), publication hygiene, acceptance criteria (`EXECUTION_4D_3A_R3_ACCEPTANCE_CRITERIA.json`), and required artifacts, surfaces bounded mid-stream failure diagnostics (`CI-OBS-02`), and executes `syntax`, `unit`, `lint`, `build`, and all `5` Playwright Chromium E2E suites without `--skip-e2e`.
   - Use `--verify-recorded` or `--expected-source-digest=<sha256>` to detect stale verification evidence after file edits.
3. **GitHub Actions CI (`.github/workflows/ci.yml`):**
   - Enforces `permissions: contents: read`, immutable 40-char commit-SHA-pinned actions (`actions/checkout`, `actions/setup-node`, `oven-sh/setup-bun`, `actions/upload-artifact`), pinned `bun-version: '1.4.5'`, `bun install --frozen-lockfile`, `npm run verify:integrity`, `npm run verify:publication-tree`, `npm run harness:status`, `npm run harness:gate:release -- --no-write --report-out=coverage/ci-gate-report.json`, and diagnostic artifact upload (`if: always()`). Does **not** require local-only backup archives or real Gemini keys.
4. **Host-Assisted Real Browser & Extension Verification (`scripts/host-compat-verify.mjs` / `scripts/run-host-compat.ps1`):**
   - Launches an isolated temporary profile without accessing personal browser data or logging API keys to disk/history; tracks `C-01..C-19` host verification in `sandbox-storage/reviews/execution-4d-3a-r3/HOST_COMPATIBILITY_HANDOFF.md` (**Execution 4D-3B**).

---

## Troubleshooting & Known Limitations

- **Storage/key isolation on update:** Always preserve `@name` and `@namespace` when updating `.user.js`.
- **Byte-budget eviction approximation:** Storage quota budgeting uses `JSON.stringify().length` character counts rather than UTF-8 byte encoding (heavy CJK/emoji caches may measure smaller than UTF-8 storage bytes).
- **Local vs. Remote Release State:** Absence of `.git` in this sandbox means Git commit SHAs bind only upon owner GitHub publication; `.tar.gz` archives (`sandbox-storage/backups/`), `sandbox-storage/quarantine/`, and `.aistudio/` stay excluded via `.gitignore` and rejected by `verify:publication-tree` if ever tracked or staged. Remote `main` (`64570a9343358d5eca89499d24ed471aa808d00f`) still retains `snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz` at `HEAD`; untrack via `git rm --cached` on candidate branch to close CI run `50058409228`. See `sandbox-storage/reviews/execution-4d-3a-r3/CI_FAILURE_ANALYSIS_50058409228.md` and `PUBLICATION_AND_UNTRACK_REMEDIATION.md`.
- **Browser / API Compatibility Boundary:** Headless mocked Playwright tests do not verify real Tampermonkey/Violentmonkey `@grant`/`GM_xmlhttpRequest.abort()` behavior, Firefox/Safari speech engines, or Chromium/Firefox extension DeArrow races — see `sandbox-storage/reviews/execution-4d-2/COMPATIBILITY_MATRIX_RESULTS.md` and `sandbox-storage/reviews/execution-4d-3a-r3/HOST_COMPATIBILITY_HANDOFF.md`.
- **Container HMR Disabled:** `vite.config.ts` disables HMR when `DISABLE_HMR=true`. Restart the dev server to preview Simulator updates.
