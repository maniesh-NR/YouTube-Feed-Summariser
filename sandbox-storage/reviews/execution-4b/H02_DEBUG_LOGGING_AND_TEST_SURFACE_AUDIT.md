# Execution 4B / 4B-R2 Spec — `H-02` Production Debug Hygiene, Log Redaction & Test Surface Lockdown

- **Finding:** `H-02` (High)
- **Status:** **IMPLEMENTED & LOCALLY VERIFIED (Execution 4B-R2)** — Publication pending AI Studio GitHub push; superseded earlier 4B preflight halt notice.

---

## 1. Current State Inventory

### 1A. `CONFIG.debug` and Console Logging (`youtube-feed-summariser.user.js`)
- **Production default flag (`:182`):** `CONFIG.debug = true` ships enabled by default.
- **High-sensitivity ungated log (`:12074-12080`):**
  On Ask send timeout, unconditionally calls:
  ```js
  console.warn('Ask: could not send the prompt', {
    tried: sentMethod,
    textareaChars: ta.value.length,
    send: { ... },
    formFound: Boolean(form),
    htmlSnippet: doc.querySelector('yt-chat-input-view-model, .chat-input-view')?.outerHTML?.slice(0, 2500)
  });
  ```
  - Dumps up to 2,500 chars of raw host-page DOM (`outerHTML`) regardless of `CONFIG.debug`, violating privacy/minimal-logging hygiene, and the error message (`:12082`) tells end users `"Details were written to the browser console"`.
- **Other ungated `console.warn` sites observed:**
  - `:1839` (`[YTAIS] Print error:`), `:1848` (`[YTAIS] PDF export error:`), `:9590` (`[YTAIS] Async error in ...`),
  - `:10081`, `:10271`, `:10947` (YouTube fetch/transcript/Wikimedia warnings),
  - `:12621` (Fact-check model retry warn), `:16590` & `:17026` (`TTS error:`), `:25314` (Alt-title retry warn).
- **WebSocket `?key=` Query Parameter Exposure Risk (`:18070`, linked to `I-01`):**
  `wsUrl` embeds `?key=${encodeURIComponent(keyObj.key)}` on `BidiGenerateContent`. While currently guarded by a comment (`Never log wsUrl`), any future debug log or error stack containing URLs could leak keys unless centralized log redaction scrubs `([?&]key=)[^&\s"']+` and `x-goog-api-key` headers.

### 1B. Test Surface Coupling (`youtube-feed-summariser.user.js:186-197`, `:32606`, `harness.js:55-61`, `:192-219`)
- **Current mechanism:**
  - `harness.js:57` sets `window.__yt_summariser_test_bootstrap = mergedOverrides` via `context.addInitScript` right before `shim.js` and `youtube-feed-summariser.user.js`.
  - Userscript `:186-197` reads and deletes `window.__yt_summariser_test_bootstrap` and merges allowlisted timing overrides into `CONFIG`.
  - However, userscript `:32606` **unconditionally** assigns `window.__yt_summariser_test = { openForVideo, activeWindows, CONFIG, SummaryWindow, ... }` (~100 internal methods/handles, ignoring its own comment `// Expose test helper if window.__yt_summariser_test_hook is requested`).
  - Meanwhile `harness.js:194-213` (`assertTestConfigApplied(page)`) checks `window.__yt_summariser_test` and expects `window.__yt_summariser_test_bootstrap` to have been consumed.

---

## 2. Target Hardening Architecture for Post-Publication Execution 4B

1. **Production Debug Flag & Centralized Redacting Logger:**
   - Set `CONFIG.debug: false` by default (`youtube-feed-summariser.user.js:182`).
   - Add `redactSensitiveLogText(str)` & `debugLog` / `debugWarn` helpers (exported & parity-tested via `src/utils/userscript-helpers.ts`):
     - Automatically masks `?key=...` / `&key=...`, `AIza...` Gemini API key patterns, and `Authorization` / `x-goog-api-key` tokens.
     - Replaces raw `outerHTML.slice(0, 2500)` in Ask timeout diagnostics (`:12074-12080`) with non-DOM diagnostic counters (`{ tried, textareaChars, sendDisabled, formFound, debugOnly }` logged only when `CONFIG.debug === true`) and adjusts `:12082` user message so it no longer directs normal users to raw DOM console dumps.
     - Gates fallback/retry diagnostic `console.warn` sites behind `CONFIG.debug` (preserving actionable user-facing UI errors without flooding production DevTools).
     - Note that `appliedTestBootstrap.overrides` only accepts allowlisted timing/concurrency keys (never arbitrary unknown keys), plus optionally allows `debug: true` strictly in automated test bootstraps if needed while defaulting production `false`.

2. **Test Surface Lockdown & Execution-Realm Honesty (`window.__yt_summariser_test`):**
   - In standard production runs (when Playwright harness bootstrap is NOT active), **do NOT** create or attach `window.__yt_summariser_test` (even inside an isolated `@grant` realm).
   - Coordinate strictly with `harness.js` / `shim.js`:
     - Replace the naive mutable global assumption (`// Expose test helper if window.__yt_summariser_test_hook is requested`) with an explicit test-mode opt-in sealed at initialization (`allowlisted bootstrap` from `harness.js` / `shim.js` — e.g., consuming `window.__yt_summariser_test_bootstrap` AND exposing `window.__yt_summariser_test` **only** when valid test bootstrap metadata/shim capability is confirmed during startup before any async page code runs).
     - **Important Realm Limitation (Transparent Documentation):** Because `harness.js` executes E2E tests via Playwright `context.addInitScript` inside the browser page realm rather than inside a Tampermonkey browser extension sandbox, any test hook read by `page.evaluate(...)` must cross cleanly in test sessions; gating attachment strictly to test-bootstrap sessions ensures **zero** test hook attachment in all real Tampermonkey/Violentmonkey user sessions, while `@grant` isolation continues to protect real userscript sessions from host page scripts.
