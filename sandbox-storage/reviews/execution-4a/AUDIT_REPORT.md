# YouTube Feed Summariser (v2.12.0) — Execution 4A Independent Post-3.x Release-Readiness Audit (Reconstructed Record)

- **Audit Target Baseline:** `main` @ `96d7d9d656e093f5e921202d89164b4861def19a` (`chore: advance to execution-3e-tts-findings`)
- **Repository:** `maniesh-NR/YouTube-Feed-Summariser`
- **Authoritative Version:** `2.12.0`
- **Historical Audit Verification Reference:** Execution 3E snapshot `snap-20261208-103124-prompt-end` (`178` files, archive SHA-256 `74a30c3b56c7dfb23544b6833d1a81c2b00db1cbd3fad7504ce3df4b08260465`) and remote GitHub Actions CI run `48043809781` (`conclusion: success`, `head_sha: 96d7d9d656e093f5e921202d89164b4861def19a`)
- **Reconstruction Provenance:** Reconstructed on `2026-12-10` during **Execution 4A-R2** (superseding halted Execution 4A-R1) from owner-supplied Execution 4A materials and independent read-only source verification against the preserved workspace and Execution 3E backup archive.

---

## 1. Executive Release Verdict

| Release Profile | Verdict | Rationale |
|---|---|---|
| **Unrestricted Public Release** | **NO-GO** | Four **High**-severity findings remain on the verified `96d7d9d656e093f5e921202d89164b4861def19a` baseline (`H-01` unvalidated external URL scheme handling + missing `noopener,noreferrer` in selected `window.open` / anchor paths; `H-02` production-default `CONFIG.debug: true` and unconditional `window.__yt_summariser_test` hook attachment; `H-03` coarse full-modal rebuilds inside `renderAll()` causing live-DOM thrashing; `H-04` incomplete async cancellation / stale-result protection across `runFactCheck()`, `translateCurrentContent()`, and unguarded `submitPodcastInteraction()`), alongside 5 Medium findings and zero automated browser testing against live YouTube/Gemini/Extension hosts. |
| **Controlled Pre-Release / Internal Beta** | **Conditional GO** (after `H-01`–`H-04` remediation) | Core functionality, test harness hardening (Execution 3D), TTS/podcast deferred fixes (Execution 3E), and CI integrity (`48043809781`) are verified on baseline `96d7d9d656e093f5e921202d89164b4861def19a`. Controlled rollout is acceptable once `H-01`–`H-04` are remediated and verified in real browser/extension environments. |

**Confirmed Finding Summary (Baseline `96d7d9d656e093f5e921202d89164b4861def19a`):**
- **Critical / Blocker:** `0`
- **High:** `4` (`H-01`, `H-02`, `H-03`, `H-04`)
- **Medium:** `5` (`M-01`, `M-02`, `M-03`, `M-04`, `M-05`)
- **Low:** `2` (`L-01`, `L-02`)
- **Informational:** `2` (`I-01`, `I-02`)

---

## 2. Scope Boundary: Historical Audit vs. Unpublished Workspace Changes

Execution 4A strictly audited the published **Execution 3E** baseline (`96d7d9d656e093f5e921202d89164b4861def19a`).

After Execution 4A, two user-requested features were implemented locally in the workspace and retained by owner authorization:
1. A compact translated-transcript TTS progress bar in the `FloatingSummaryWindow` and userscript `SummaryWindow` headers.
2. Continued TTS and podcast audio playback when floating windows are minimized, controlled by a persistent `"Continue audio when minimized"` toggle in Settings (default `true`; disabling immediately stops active/paused audio on already-minimized windows).

Those unpublished feature modifications affect `src/App.tsx`, `src/components/FloatingSummaryWindow.tsx`, `src/components/HistoryDock.tsx`, `src/utils/userscript-helpers.ts`, `src/utils/userscript-helpers.test.ts`, and `youtube-feed-summariser.user.js`. They are **NOT** part of baseline `96d7d9d656e093f5e921202d89164b4861def19a` and are audited separately in Execution 4A-R2 Workstream C (see `EVIDENCE_REGISTER.md`, `VERIFICATION_RESULTS.md`, and `EXECUTION_4A_R2_CLOSEOUT.md`). Because lines shifted after Execution 3E (`youtube-feed-summariser.user.js` +243/-1 lines; `src/components/FloatingSummaryWindow.tsx` +72/-1 lines), both historical context and current inspected workspace line numbers are noted below.

---

## 3. High-Severity Findings (`H-01` – `H-04`)

### `H-01` — Unvalidated External URL Schemes and Incomplete `noopener,noreferrer` Enforcement
- **Severity:** High
- **Baseline:** `96d7d9d656e093f5e921202d89164b4861def19a` (also present in current retained workspace)
- **Evidence (Independently Source-Reviewed):**
  - `youtube-feed-summariser.user.js` (`3E: 10950, 12283, 12291, 12308` | `4A-R2 workspace: 11061, 12394, 12402, 12419`): `info.descriptionurl || p.fullurl` from Wikimedia API responses and `imgData.url` are passed directly into `window.open(res.fileUrl, '_blank', 'noopener,noreferrer')`, `<a href={res.fileUrl} ...>`, and `window.open(imgData.url, '_blank', 'noopener,noreferrer')` without explicit `http:` / `https:` URL-scheme validation (`validateHttpUrl`-style guard). Markdown `[text](url)` rendering (`3E/4A-R2: 12273`) also binds `href: match[6]` without scheme validation.
  - `youtube-feed-summariser.user.js` (`3E: 14808, 15137` | `4A-R2 workspace: 14930, 15288`): Opens `window.open(\`https://www.youtube.com/watch?v=${this.videoId}\`, '_blank')` without `noopener,noreferrer` window features and without `encodeURIComponent(this.videoId)`.
  - `src/components/FloatingSummaryWindow.tsx` (`3E: 1789, 2312` | `4A-R2 workspace: 1860, 2383`): Renders grounded source links `<a href={src.uri} target="_blank" rel="noopener noreferrer">` (fact-check) and `<a href={s.uri} target="_blank" rel="noreferrer">` (Ask follow-up sources — `rel="noreferrer"` generally implies `noopener` in modern browsers, though explicit `noopener noreferrer` parity and `http:`/`https:` scheme validation on `uri` are missing).
  - `src/components/ReadabilityModal.tsx` (`3E & 4A-R2: 475`): Renders `<a href={s.uri} target="_blank" rel="noopener noreferrer">` without validating that `s.uri` uses `http:` or `https:`.
- **Risk:** If an API response, markdown snippet, cached summary record, or imported JSON contains a non-HTTP(S) scheme (`javascript:`, `data:`, etc.) or malformed `videoId`, clicking external links/thumbnails can execute unexpected schemes or corrupt navigation URLs.
- **Remediation Target:** Execution 4B (`safeExternalUrl` helper enforcing `http:`/`https:`, in-app safe image preview for generated diagrams, consistent `noopener noreferrer` and `encodeURIComponent(videoId)`).

### `H-02` — Production Default `CONFIG.debug: true` and Unconditional Global Test Hook Exposure
- **Severity:** High
- **Baseline:** `96d7d9d656e093f5e921202d89164b4861def19a`
- **Evidence (Independently Source-Reviewed):**
  - `youtube-feed-summariser.user.js` (`3E & 4A-R2: 182`): Ships with `debug: true` enabled by default in `CONFIG`.
  - `youtube-feed-summariser.user.js` (`3E: 32365` | `4A-R2 workspace: 32606`): Unconditionally assigns `window.__yt_summariser_test = { ... }` whenever the userscript initializes (contrary to the preceding comment intent), even when not executing inside an automated test harness. Additionally, `askSendTimeoutMs` failure logging (`3E/4A-R2: 12074-12080`) logs `outerHTML.slice(0, 2500)` from the host page DOM without gating behind debug mode.
- **Technical Qualification (Sandbox Isolation):** In Tampermonkey/Violentmonkey when `@grant` permissions isolate the userscript sandbox from the page `unsafeWindow`, writing to `window.__yt_summariser_test` primarily populates the userscript's own global scope rather than `pageWindow` — **however**, userscript managers, `@grant` modes, and execution realms vary, and inside single-realm test/browser contexts page scripts can inspect or invoke test internals directly. Separately, `debug: true` logs verbose diagnostic state, fallback reasons, and DOM context during everyday production browsing.
- **Risk:** Excessive production console diagnostics, host-page DOM exposure on Ask timeouts, and unnecessary test-surface attachment outside test environments.
- **Remediation Target:** Execution 4B (default `CONFIG.debug: false`, log redaction, remove raw `outerHTML` dumps, and harden `window.__yt_summariser_test` gating).

### `H-03` — Coarse Full-Modal Rebuilds Inside `renderAll()` Cause DOM Thrash and Focus/Scroll Loss
- **Severity:** High
- **Baseline:** `96d7d9d656e093f5e921202d89164b4861def19a`
- **Evidence (Independently Source-Reviewed):**
  - `youtube-feed-summariser.user.js` (`3E: 21757-21762` | `4A-R2 workspace: 21950-21955`): `renderAll()` invokes `this.renderDockTab()` and, whenever `maximizedWindow === this`, unconditionally calls `this.showModal()`.
  - `youtube-feed-summariser.user.js` (`3E: 14707-14710` | `4A-R2 workspace: 14826-14829`): `showModal()` executes `this.cleanupWindowInteractions()`, removes `this.modalScrim`, and reconstructs the entire floating modal DOM (header, toolbar, advanced panel, player slot, body) from scratch.
  - Multiple async callbacks and UI triggers invoke `win.renderAll()` or `this.renderAll()` rather than targeting header/body/toolbar sub-renders.
- **Risk (Source-Derived Behavioral Assessment — Live DOM Interaction Impact Unverified in 4A):** Destroys and recreates active DOM nodes mid-interaction — likely dropping active focus, resetting scroll position, tearing down in-window media/embed state, or interrupting input typing inside follow-up/podcast Q&A fields when streaming/background updates land.
- **Remediation Target:** Execution 4C (separate targeted sub-renderers `renderHeader()`, `renderToolbar()`, `renderBody()`, `renderDockTab()`, preserving scrim/window shell and focus across updates).

### `H-04` — Incomplete Cancellation and Stale-Result Guards in Secondary Async Pipelines
- **Severity:** High
- **Baseline:** `96d7d9d656e093f5e921202d89164b4861def19a`
- **Evidence (Independently Source-Reviewed — Precision Correction Applied):**
  Direct source inspection establishes an important **per-function distinction**:
  1. **`runFactCheck()` (`youtube-feed-summariser.user.js` `3E: 14170` | `4A-R2 workspace: 14285`)**: **Already contains** post-await `if (this.closed) return;` checks after `await runFactCheckPass(...)` and in the `catch` block (`4A-R2: 14303, 14329`). What is missing is an `AbortController` / request-ownership token / `videoId` & `text` identity check so that if the user regenerates or replaces content mid-flight, the older fact-check result cannot overwrite newer `this.fact` state or persistent cache (`writeCache`).
  2. **`translateCurrentContent()` (`youtube-feed-summariser.user.js` `3E: 18692` | `4A-R2 workspace: 18884`)**: **Already contains** post-await `if (this.closed) return;` checks (`4A-R2: 18898, 18906, 18911`) while resetting `this.translating = false` in `finally` (`18909`). What is missing is cancellation signaling and a request-token/content-identity guard so mode switches (`summary` ↔ `transcript`) or source text replacements cannot receive a stale translation from an earlier request.
  3. **`submitPodcastInteraction()` (`youtube-feed-summariser.user.js` `3E: 20622` | `4A-R2 workspace: 20815`)**: **Lacks BOTH `this.closed` and episode-identity/cancellation guards** after `await callGeminiRaw(...)` (`4A-R2: 20842`). Even if the window was closed (`this.closed === true`), reset, or regenerated while the Q&A call was in flight, `submitPodcastInteraction()` continues to splice turns (`20884`), overwrite `this.podcastEpisode` (`20890`), persist via `writePodcastEpisode(this.videoId, this.podcastEpisode)` (`20896`), call `this.renderBody()` (`20897`), announce live ARIA text (`20898`), and auto-start audio playback via `this.playPodcastFromTurn(...)` (`20899`). (Contrast with `generatePodcastFromSummary()` at `4A-R2: 20181/20203` and `continuePodcastGeneration()` at `20250/20272/20285`, which *do* verify `genToken !== this.podcastGenToken || this.closed`.)
- **Risk:** Stale API responses mutating newer window modes, persisting mismatched cache/podcast records, or triggering phantom background podcast audio after a user closes a window during an interactive Q&A request.
- **Remediation Target:** Execution 4C (`requestToken` + `AbortSignal` + `this.closed` / `videoId` / `podcastGenToken` checks across all three flows, especially immediate closure/token guarding in `submitPodcastInteraction()`).

---

## 4. Medium-Severity Findings (`M-01` – `M-05`)

- **`M-01` — Blocking Browser `confirm()` in Userscript Cache Clear (`youtube-feed-summariser.user.js` `3E: 24029` | `4A-R2 workspace: 24222`):** Calls synchronous native `confirm('Clear all cached summaries? (Open windows will remain)')`. Native `confirm()` blocks the event loop, pauses userscript audio/TTS timers, cannot be styled or tested cleanly in non-dialog environments, and diverges from the React Simulator's in-app confirmation modal pattern.
- **`M-02` — Non-Uniform Modal Escape Handling & Listener Cleanup:** Escape-key handling differs across modals (e.g., React `App.tsx` `3E: 3962` / `4A-R2: 3963` minimizes the focused summary window, `FloatingSummaryWindow.tsx` `4A-R2: 2258` handles `Escape` inside voice/input contexts, and userscript dialogs register per-dialog listeners requiring careful teardown verification across stacked modals). Standardize stacked modal focus/Escape precedence and automated cleanup assertions.
- **`M-03` — Fragmented Cache Clearing Semantics (`clearAllCache()` at `youtube-feed-summariser.user.js` `3E & 4A-R2: 6425`):** `clearAllCache()` resets summary/transcript `cache_index` while intentionally preserving open windows and selective state namespaces, whereas secondary storage keys (e.g., podcast episode cache, AI-made tags, follow-up histories, UI bounds) are managed separately (`writePodcastEpisode` `8573`, `setVideoAiMadeTag` `5026`). *Qualification:* Users must not assume "Clear Cache" equates to "Clear History / Wipe All User Preferences"; however, UI labeling and storage-sweep boundaries should be explicit so orphaned secondary entries do not linger invisibly.
- **`M-04` — Unbounded Secondary Storage Growth (`writePodcastEpisode` `3E & 4A-R2: 8573`, `setVideoAiMadeTag` `3E & 4A-R2: 5026`):** Unlike the bounded summary cache index, podcast episode records and AI-made video tag maps lack strict LRU eviction or entry caps, risking `GM_setValue` / `localStorage` quota exhaustion over extended multi-month usage.
- **`M-05` — CI Invokes `npm run harness:gate` Without `--execution` Scope Auditing:** In `.github/workflows/ci.yml:51`, CI runs `npm run harness:gate` without an `--execution` argument. As implemented in `scripts/adversarial-gate.mjs:873`, targeting completed Stage 5 returns `historicalStagePreserved: true` and runs all technical checks (`syntax`, `unit`, `lint`, `build`, `e2e`) exiting `0` when green — which is intentional to preserve Stage 5 history, **but** means CI does not verify execution-specific `--execution`, `--scope`, `--baseline-commit`, or backup-manifest consistency unless explicitly invoked or augmented with a CI integrity check.

---

## 5. Low & Informational Findings (`L-01` – `L-02`, `I-01` – `I-02`) + Architecture Observation

- **`L-01` — Package Metadata, Capability Declaration & Nested Directory Provenance:**
  - `metadata.json:5` declares `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` (expected in AI Studio Build when Studio Simulator/Gemini capabilities exist, though userscript standalone runtime is BYO client key — document deployment split clearly).
  - Nested `YouTube-Feed-Summariser/` subdirectory (`LICENSE`, `README.md`, `TAGS.md`) predates recent executions; confirm provenance/necessity before retaining or removing in releases.
- **`L-02` — Stale Documentation Metrics (`README.md`, `PROJECT_MEMORY.md`):** Several narrative references cite earlier verification baselines (`68/68` unit tests, `1088/1088` E2E checks) rather than Execution 3E (`131/131` unit, `1174/1174` E2E) or current post-3E counts.
- **`I-01` — Gemini Authentication URL Query Parameter & Plaintext Browser Credential Storage (`youtube-feed-summariser.user.js` `3E: 17878` / `4A-R2: 18067-18070`, `src/App.tsx` `3E & 4A-R2: 984-992`):**
  - Standard REST requests authenticate via the `x-goog-api-key` header, whereas Gemini Multimodal Live WebSocket connections cannot attach custom HTTP headers in browser WebSocket constructors and therefore embed `?key=${encodeURIComponent(keyObj.key)}` inside `wss://generativelanguage.googleapis.com/...BidiGenerateContent` (`18070`). Query-string credentials risk exposure in client debug dumps, proxy logs, or exception diagnostics unless carefully redacted.
  - Simulator API keys are persisted in plaintext browser `localStorage` (`yt_sim_api_keys` at `src/App.tsx:984-992`), while userscript keys reside in userscript storage (`GM_getValue('keys')` at `:2882`). Any same-origin XSS in the Simulator context or compromised extension storage would expose stored keys; broader credential architecture hardening remains deferred beyond Execution 4B.
- **`I-02` — External Endpoint & Third-Party Asset Governance:** Runtime features connect to Google Gemini APIs, YouTube endpoints, DeArrow, Wikimedia Commons, and external TTS/media hosts; user privacy notices and CSP/extension permission docs should enumerate every external origin cleanly.
- **Architecture Observation (Separate from `I-01`/`I-02`): Monolithic Userscript Footprint (`youtube-feed-summariser.user.js` `3E: 32,786` lines / `4A-R2: 33,028` lines):** The single-file userscript mixes storage, Gemini API orchestration, TTS/podcast audio playback, and DOM construction, making review and modular extraction more difficult (partially mitigated by `src/utils/userscript-helpers.ts` VM parity tests).

---

## 6. Post-3.x Baseline Health Summary & Historical Verification Qualification

Verified directly on published commit `96d7d9d656e093f5e921202d89164b4861def19a`:
- Remote GitHub Actions CI run `48043809781` completed `success` on exact `head_sha` `96d7d9d656e093f5e921202d89164b4861def19a`.
- Execution 3D E2E structured summary validation (`F-09` / `F-10`) and Execution 3E deferred TTS/podcast reliability fixes (`3C-AUD-03`, `3C-R1-AUD-01..04`) are recorded resolved in `sandbox-storage/memory/state.json` and `sandbox-storage/reviews/consensus-ledger.json`.
- **Important Qualification:** Original Execution 4A was a read-only audit whose E2E results (`1174/1174` across `5/5` suites) were **inherited from the verified Execution 3E baseline (`96d7d9d656e093f5e921202d89164b4861def19a`, CI run `48043809781`) rather than re-executed** during the original 4A audit. Subsequent full E2E verification (`1174/1174`) during Execution 4A-R2 tested the post-3E workspace with the two retained unpublished features intact (`VERIFICATION_RESULTS.md`).
- Zero Critical blockers exist; moving to an unrestricted public release requires closing `H-01` through `H-04`, packaging real-browser/extension validation (`LIMITATIONS.md`), and executing the Execution `4B → 4C → 4D` remediation roadmap.

