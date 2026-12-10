# Execution 4A & 4A-R2 Evidence Register

This register explicitly separates **owner-supplied historical Execution 4A claims**, **independently source-reviewed evidence**, **unavailable ephemeral checkpoint artifacts**, and **Execution 4A-R2 review of retained unpublished workspace features**.

---

## 1. Repository, Baseline Commit & Remote CI Verification

| Evidence Item | Source & Method | Result | Classification |
|---|---|---|---|
| Repository `maniesh-NR/YouTube-Feed-Summariser`, branch `main` HEAD | Queried GitHub REST API (`commits/main`) during Execution 4A-R2 | Confirmed `96d7d9d656e093f5e921202d89164b4861def19a` (`chore: advance to execution-3e-tts-findings`) | Independently verified via remote API |
| GitHub Actions Run `48043809781` (`CI Verification`) | Queried GitHub Actions API (`actions/runs/48043809781`) during Execution 4A-R2 | `status: completed`, `conclusion: success`, `head_sha: 96d7d9d656e093f5e921202d89164b4861def19a`, `created_at: 2026-12-08T10:50:32Z`, `updated_at: 2026-12-08T10:54:10Z` | Independently verified via remote API |
| Application version `2.12.0` | Inspected `package.json:4`, `metadata.json:3`, userscript `@version` | Version confirmed `2.12.0` unchanged | Independently verified in workspace |
| Local `.git` absence & sandbox backup model | Checked workspace root and `scripts/sandbox-backup.mjs` | No `.git` directory in `/app/applet`; sandbox backup uses `sandbox-storage/backups/*.tar.gz` | Independently verified in workspace |

---

## 2. Historical Execution 3E Snapshot & Pre-4A-R2 Preservation Evidence

| Evidence Item | Source & Method | Result | Classification |
|---|---|---|---|
| Execution 3E baseline archive `snap-20261208-103124-prompt-end` | Read `sandbox-storage/backups/index.json` + verified via `sandbox-backup.mjs` | `178` files, `13,172,731` bytes, archive SHA-256 `74a30c3b56c7dfb23544b6833d1a81c2b00db1cbd3fad7504ce3df4b08260465`, `verified: true` | Independently verified on disk |
| Execution 4A original `/tmp/yt-checkpoints/` archives & manifests | Checked sandbox `/tmp` during 4A-R2 preflight | Absent across sandbox session reset; cannot be re-hashed or independently verified | **Unavailable (Disclosed Gap)** |
| Pre-4A-R2 baseline checkpoint `snap-20261210-092303-pre-4a-r2` | Created via `npm run backup` and read back via `npm run backup:verify` prior to any 4A-R2 writes | `187` files, `14,233,384` bytes, archive SHA-256 `d8e0c33b2b8cb3f344811d5f70687037185bb0c7bae8f2721665153d5244c0de`, workspace digest `b486d8183969d84498b230cf504d04ab7c66ee1150146bd1f66e5eb3964855da`, `verified: true` | Newly created & verified in 4A-R2 |
| Pre-4A-R2 file diff vs. 3E baseline (`snap-20261208-103124-prompt-end`) | Executed `sandbox-backup.mjs --diff --id snap-20261208-103124-prompt-end` against pre-4A-R2 workspace | Added: 9 verification screenshots (`.aistudio/artifacts/.../*.png|.jpg`); Removed: 0; Modified app/test files: 6 (`src/App.tsx`, `src/components/FloatingSummaryWindow.tsx`, `src/components/HistoryDock.tsx`, `src/utils/userscript-helpers.ts`, `src/utils/userscript-helpers.test.ts`, `youtube-feed-summariser.user.js`), plus `state.json`/`episodes.jsonl` from backup step | Independently verified on disk |

---

## 3. Independently Verified Source Evidence for Historical Audit Findings

All findings in `FINDINGS_REGISTER.json` were verified directly against `youtube-feed-summariser.user.js`, `src/components/*`, `src/App.tsx`, `.github/workflows/ci.yml`, `scripts/adversarial-gate.mjs`, and `metadata.json`:

- **`H-01`**: `youtube-feed-summariser.user.js` (`3E: 10950, 12273, 12283, 12291, 12308, 14808, 15137` | `4A-R2: 11061, 12273, 12394, 12402, 12419, 14930, 15288`); `src/components/FloatingSummaryWindow.tsx` (`3E: 1789, 2312` | `4A-R2: 1860, 2383-2385`); `src/components/ReadabilityModal.tsx:475`.
- **`H-02`**: `youtube-feed-summariser.user.js:182` (`debug: true`), `:12074-12080` (Ask timeout `outerHTML` dump), `3E: 32365` / `4A-R2: 32606` (`window.__yt_summariser_test = { ... }`). Sandbox isolation qualifier verified against `@grant` userscript vs. single-realm contexts.
- **`H-03`**: `youtube-feed-summariser.user.js` `3E: 21757-21762` / `4A-R2: 21950-21955` (`renderAll()` -> `this.showModal()` when `maximizedWindow === this`) and `3E: 14707-14710` / `4A-R2: 14826-14829` (`showModal()` scrim removal + full rebuild). Live DOM focus-loss severity is source-derived rather than reproduced via a live failure trace during 4A.
- **`H-04`**:
  - `runFactCheck()` (`3E: 14170` | `4A-R2: 14285`) verified to have `if (this.closed) return;` at `:14303` & `:14329`, lacking AbortController/request-ownership/text-identity check.
  - `translateCurrentContent()` (`3E: 18692` | `4A-R2: 18884`) verified to have `if (this.closed) return;` at `:18898`, `:18906`, `:18911` (`translating = false` in `finally` at `:18909`), lacking cancellation/mode-switch guard.
  - `submitPodcastInteraction()` (`3E: 20622` | `4A-R2: 20815`) verified to have **neither** post-await `this.closed` guard nor cancellation/episode-identity guard after `await callGeminiRaw(...)` (`:20842`), mutating `this.podcastEpisode`, persisting `writePodcastEpisode`, rendering, and starting `playPodcastFromTurn` (`:20890-20899`).
  - Contrasted with `generatePodcastFromSummary()` (`4A-R2: 20181, 20203`) and `continuePodcastGeneration()` (`4A-R2: 20250, 20272, 20285`) which already check `genToken !== this.podcastGenToken || this.closed`.
- **`M-01`–`M-05`, `L-01`–`L-02`, `I-01`–`I-02`, `ARCH-OBS-01`**: Verified directly at cited lines (`confirm()` at `3E: 24029` / `4A-R2: 24222`, Gemini Live `wsUrl ?key=` at `3E: 17878` / `4A-R2: 18070`, `localStorage.getItem('yt_sim_api_keys')` at `src/App.tsx:984-992`, `.github/workflows/ci.yml:51`, `scripts/adversarial-gate.mjs:873`, `metadata.json`, `YouTube-Feed-Summariser/`, `README.md`, and `PROJECT_MEMORY.md`).

---

## 4. Historical vs. Owner-Supplied Quantitative Claims

| Historical Claim | Source | Verification Status in 4A-R2 |
|---|---|---|
| Execution 3E passed `131/131` unit tests and `1174/1174` E2E checks across `5/5` suites on commit `96d7d9d656e093f5e921202d89164b4861def19a` | Recorded in `sandbox-storage/memory/state.json`, `consensus-ledger.json`, `episodes.jsonl`, and confirmed by green CI Run `48043809781` | **Verified** against preserved governance logs and GitHub Actions API (**inherited by Execution 4A rather than re-run during 4A**) |
| Execution 4A local preflight reported `131/131` unit tests and no code changes before session ended; E2E `1174/1174` was inherited from 3E | Supplied in owner Execution 4A source materials | **Historically Attributed** (original Execution 4A `/tmp` logs unavailable; superseded on current workspace by full Execution 4A-R2 verification in `VERIFICATION_RESULTS.md`) |

---

## 5. Workstream C: Independently Inspected Evidence for Retained Unpublished Features

Direct source inspection of the 6 modified app/test files vs. Execution 3E baseline confirmed:
1. **Header Translated-Transcript TTS Progress Bar**:
   - Helper `computeTranslatedTranscriptTtsProgress(...)` added in `src/utils/userscript-helpers.ts` and mirrored cleanly in `youtube-feed-summariser.user.js:9078`.
   - Simulator renders `[data-testid="header-translated-tts-progress"]` in `src/components/FloatingSummaryWindow.tsx:748`; `src/App.tsx:2458-2462` synchronizes `ttsSentenceIndexRef` without double-counting intervals; dock resume uses `resolveSimulatorTtsText(vid)` at `src/App.tsx:5032`.
   - Userscript updates header progress indicator on render/progress/highlight at `youtube-feed-summariser.user.js:15173, 15373, 16229`.
2. **Continued TTS / Podcast Audio on Minimize & Settings Toggle**:
   - Persistent `continueAudioOnMinimize` setting (default `true`) exposed in React Settings / `App.tsx:474, 1614, 1760, 5228` and userscript `youtube-feed-summariser.user.js:9322`.
   - Toggling `setContinueAudioOnMinimize(false)` immediately stops active/paused audio on already-minimized windows (`src/App.tsx:5229`, `youtube-feed-summariser.user.js:9322`); `closeWindow` (`src/App.tsx:4065-4069`) and `SummaryWindow.close()` (`youtube-feed-summariser.user.js:14614-14648`) cleanly terminate audio upon close.
   - Unit/VM parity tests (`114` and `115` / `AUD-08`) plus `test_simulator_ui.js` Section 13 (`926-977`) cover helper parity and basic minimize toggle persistence; however, Playwright E2E assertions for `[data-testid="header-translated-tts-progress"]`, toggling off `continueAudioOnMinimize` mid-playback while already minimized, and userscript minimize parity remain tracked under **`WC-OBS-01` (open)**.

