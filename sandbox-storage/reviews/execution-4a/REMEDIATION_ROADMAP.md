# Prioritized Remediation & Release-Readiness Roadmap (Executions 4B – 4D)

This roadmap sequences remediation of all confirmed findings from baseline `96d7d9d656e093f5e921202d89164b4861def19a` plus optional test coverage follow-ups for the retained unpublished features. Every execution batch should remain independently verifiable through syntax, lint, unit, build, Playwright E2E, and `adversarial-gate.mjs --execution=...`.

---

## Execution 4B — Security & Production Hygiene Hardening (Pre-Beta Blockers)

> **Execution Gate:** Must begin from a published, CI-verified commit containing Execution 4A-R2 retained features and audit records (not directly on unresolved pre-publication local state). Also see `sandbox-storage/reviews/execution-4b/EXECUTION_4B_PREFLIGHT_AND_BLOCKER.md`.

**Target Scope:** `H-01`, `H-02`, `M-01`, plus optional `WC-OBS-01` targeted Playwright UI tests

1. **`H-01` Safe External URL Validation & Window Isolation:**
   - Introduce shared URL sanitization helpers (`safeExternalUrl` / `isSafeHttpUrl` / `isSafeGeneratedImageUrl` / `sanitizeYouTubeVideoId`) exported in `src/utils/userscript-helpers.ts` and mirrored in `youtube-feed-summariser.user.js`.
   - Enforce `http:` / `https:` on Wikimedia `res.fileUrl`, `imgData.url`, markdown `[text](url)` anchors (`12273`), and fact-check / Ask citation `uri` links across `FloatingSummaryWindow.tsx`, `HistoryDock.tsx`, `ReadabilityModal.tsx`, and userscript `window.open()` / `<a href>` builders; use an in-app safe image lightbox for generated `data:image/*` diagrams instead of top-level `window.open(imgData.url)`.
   - Add `'noopener,noreferrer'` and `encodeURIComponent(this.videoId)` to userscript `window.open(...)` watch links (`14930, 15288`) and anchor builders, and align `FloatingSummaryWindow.tsx:2385` `rel="noreferrer"` -> `rel="noopener noreferrer"`.
2. **`H-02` Production Debug Flag & Test Surface Hardening:**
   - Default `CONFIG.debug = false` (`youtube-feed-summariser.user.js:182`), remove raw `outerHTML.slice(0, 2500)` DOM dumps from `console.warn` (`12074-12080`), gate non-error `console.warn` calls behind debug mode, and ensure debug logs redact URL query `?key=` values (`18070`).
   - Replace unconditional `window.__yt_summariser_test` (`32606`) attachment with an authenticated/test-harness-only activation boundary coordinated with `harness.js` / `shim.js` so normal browsing sessions do not attach test harnesses unnecessarily.
3. **`M-01` Non-Blocking Cache Clear Confirmation:**
   - Replace native `confirm('Clear all cached summaries? ...')` (`24222`) with an accessible in-shadow confirmation dialog aligned with React Simulator UX and `setupKeyboardListeners` Escape priority.
4. **`WC-OBS-01` Targeted Playwright UI Regression Tests (May Co-Land in 4B Once Published):**
   - Expand `test_simulator_ui.js` (beyond existing Section 13 basic minimize-audio tests) and `test_menu_and_ui.js` to cover `[data-testid="header-translated-tts-progress"]` across all playback/scrub/re-open states and disabling `"Continue audio when minimized"` while playing/paused in minimized state.
5. **Verification Gate:** Unit/VM tests covering invalid scheme rejection (`javascript:`, `data:text/html`, empty/relative URLs), `CONFIG.debug === false` default, conditional test hook exposure, log redaction, and Playwright E2E assertions for non-blocking cache-clear dialog and `WC-OBS-01`.

---

## Execution 4C — Async Concurrency, Rendering Stability & Storage Resilience

> **Note:** If workspace churn risks keeping PR/CI cycles large, split cleanly into **4C-1** (`H-03`, `H-04`) and **4C-2** (`M-02`, `M-03`, `M-04`).

**Target Scope:** `H-03`, `H-04`, `M-02`, `M-03`, `M-04`

1. **`H-04` Unified Async Cancellation & Stale-Response Ownership:**
   - Add per-request `requestToken`, `AbortController`, and post-await `this.closed` + active `videoId` / `mode` / `text` / `podcastGenToken` validation to:
     - `submitPodcastInteraction()` (`youtube-feed-summariser.user.js:20815` — highest priority because post-await `this.closed` guard is currently absent and triggers cache write + audio playback at `:20896-20899`),
     - `runFactCheck()` (`:14285` — upgrade existing `this.closed` check with request-token & summary-text identity check + abort signal),
     - `translateCurrentContent()` (`:18884` — upgrade existing `this.closed` check with request-token, mode-identity check, and abort signal).
2. **`H-03` Surgical Rendering in `SummaryWindow.renderAll()`:**
   - Stop calling full scrim-teardown `this.showModal()` on routine `renderAll()` refreshes when the modal container already exists; delegate selectively to `renderHeader()`, `renderToolbar()`, `renderBody()`, and `renderDockTab()` while preserving active focus, input values, and scroll offsets.
3. **`M-02` Unified Modal Stack & Escape Handling:**
   - Define deterministic top-most modal Escape priority and test teardown/cleanup across stacked settings, key-manager, confirmation, readability, and summary windows.
4. **`M-03` & `M-04` Storage Scoping & Bounded Eviction:**
   - Clarify UI copy/controls distinguishing `Clear Cached Summaries` (`clearAllCache()`) vs. optional secondary state cleanup (`follow-up history`, `podcast episodes`, `AI tags`).
   - Enforce bounded LRU eviction caps inside `writePodcastEpisode()` (`:8573`) and `setVideoAiMadeTag()` (`:5026`) with quota-exceeded recovery.

---

## Execution 4D — Governance, Documentation, Coverage & Final Release Readiness

**Target Scope:** `M-05`, `L-01`, `L-02`, `I-01` (long-term credential disclosure/hardening), `I-02`, `ARCH-OBS-01` tracking, Live Verification Checklist

1. **`M-05` CI Execution-Scope & Governance Integrity Check:**
   - Retain non-destructive Stage 5 preservation check (`npm run harness:gate`) in `.github/workflows/ci.yml` while adding an automated validation step confirming active execution records, backup manifest integrity, and ledger schema consistency.
2. **`L-01` & `L-02` Packaging & Documentation Hygiene:**
   - Audit and document/prune `YouTube-Feed-Summariser/` legacy files after owner license review.
   - Clarify Simulator vs. standalone userscript capabilities around `metadata.json` (`MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API`), `I-01` (`?key=` Gemini Live WebSocket query auth & `localStorage` Simulator key storage disclosures), and `I-02` external endpoint/privacy disclosures.
   - Refresh `README.md` and `PROJECT_MEMORY.md` test counts to match post-3E/4B baselines.
3. **Any Remaining `WC-OBS-01` Cross-Runtime Parity Gaps (if not completed in 4B):**
   - Complete any remaining Playwright assertions across Simulator and Userscript minimized-audio + header progress UI parity.
4. **Mandatory Pre-Release Manual / Real-Browser Checklist:**
   - Live `youtube.com` SPA navigation test under Tampermonkey AND Violentmonkey (`@grant` sandbox verification for `H-02`).
   - Live Gemini summary, streaming translation, grounded Google Search fact-check, and 2-host/3-host podcast generation + voice/text Q&A interruption test (`H-04`).
   - Live Web Speech playback across Chrome + Firefox/Safari + minimized-window background audio toggle check.
   - Storage upgrade & quota-stress smoke verification (`M-03`/`M-04`).
