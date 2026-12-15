# Execution 4C-2 — Test Plan, Benchmark Comparison & Verification Results

- **Execution ID:** `execution-4c-2-rendering-and-dialog-lifecycle`
- **Scope:** Finding **H-03** (Rendering & DOM Preservation) & Finding **M-02** (Dialog/Overlay Ownership, Escape/Keyboard Arbitration, Accessibility & Stacking)
- **Version Locked:** `2.12.0`
- **Pre-4C-2 Snapshot:** `snap-20261213-053932-pre-4c-2` (`216` files, SHA-256 `deb0af442108407f6c9aed369af3cba51dab966a6cd33d5c1a1d23cd3d0dfc1a`)

---

## 1. H-03 20-Burst `renderAll()` Benchmark (Before vs. After Remediation)

Executed via headless Chromium (`createHarness({ headless: true })`) running `20` rapid background `win.renderAll()` updates while an embedded `<iframe>` player, scrolled reader body (`scrollTop = 180`), active composer focus, selection range `[6, 12]`, and unsent draft (`"Unsent baseline draft"`) are live:

| Metric | Before 4C-2 (Baseline) | After 4C-2 (Final Edit) | Delta / Improvement |
|---|---:|---:|---|
| Burst iterations | `20` | `20` | — |
| Elapsed time (`20` calls) | `146.1 ms` | `30.9 ms` | **`-78.9%` (`4.73x` faster)** |
| `MutationObserver` `childList` mutations | `442` | `2` | **`-99.5%` reduction** |
| Modal scrims removed from DOM | `20` | `0` | **`100%` eliminated** |
| Connected `<iframe>` players removed | `1` | `0` | **`100%` preserved** |
| `sameConnectedIframe` | `false` | `true` | Restored |
| `sameScrimInstance` | `false` | `true` | Restored |
| `sameWindowBoxInstance` | `false` | `true` | Restored |
| `sameComposerInstance` | `false` | `true` | Restored |
| `composerDraftPreserved` | `false` | `true` | Restored |
| `composerFocusPreserved` | `false` | `true` | Restored |
| `composerSelectionPreserved` (`[6, 12]`) | `false` | `true` | Restored |
| `bodyScrollPreserved` (`180`) | `false` | `true` | Restored |

---

## 2. Full Verification Matrix (Executed Strictly After Final Code Edit)

| Layer | Command / File | Coverage & Additions | Result |
|---|---|---|---|
| Userscript Syntax | `node --check youtube-feed-summariser.user.js` | Full userscript parse/syntax validation | **PASS** |
| Unit, VM Parity & Contracts | `npm run test:unit` (`152/152`) | Added **Tests 127 & 128** (`userscript-helpers.test.ts`: `DIALOG_Z_INDEX_TIERS`, `computeTieredOverlayZIndex`, `resolveEscapeDismissTarget`, `resolveFocusFallbackTarget`, `computeFocusTrapStep`, `resolveRenderAllAction`, `resolvePreserveBodyScrollTop` + AUD-08 1:1 parity + architectural wiring) & **Contracts `F-10B`, `F-10D.7`, `F-10D.8`** (`integration-contracts.test.ts`: live DOM/player/composer/scroll preservation, closed/minimized non-resurrection, overlay stack/detached scrim/Escape priority/focus restoration) | **PASS (`152/152`, 0 failed)** |
| TypeScript Lint | `npm run lint` (`tsc --noEmit`) | Strict TS type checking across `src/*` | **PASS** |
| Production Build | `npm run build` (`vite build`) | Production client bundle compilation (`dist/` in `1.10s`) | **PASS** |
| Userscript Chromium E2E | `run_all_tests.js` -> Suite 1 (`test_menu_and_ui.js`) | Added **Checks 74–75** (`+8`: H-03 incremental `renderAll()`, player `iframe`, composer draft/focus/selection, scroll, minimized/closed guards; M-02 stacked `History -> Settings -> Confirm`, detached opener fallback, monotonic z-index) | **PASS (`805/805`)** |
| Cross-Tab Sync E2E | `run_all_tests.js` -> Suite 2 (`test_cache_and_tabs.js`) | Cross-tab minimized `.unread` green highlight, background completion, close sync | **PASS (`17/17`)** |
| Gemini Pipeline E2E | `run_all_tests.js` -> Suite 3 (`test_pipeline_and_api.js`) | API ladder, options, transcript extraction | **PASS (`40/40`)** |
| Ask & Image E2E | `run_all_tests.js` -> Suite 4 (`test_ask_and_images.js`) | Ask fallback & image pipelines | **PASS (`41/41`)** |
| React Simulator E2E | `run_all_tests.js` -> Suite 5 (`test_simulator_ui.js`) | Added **Sections 28–29** (`+6`: Simulator M-02 disjoint z-index tiers, Settings `Shift+Tab` trap, portaled lightbox under `document.body`, Escape unwinding with/without windows; H-03 composer/body/draft/selection/scroll preservation, `0` console/page errors) | **PASS (`334/334`)** |
| Full E2E Aggregate | `node run_all_tests.js` (`223.78s`) | All 5 Chromium Playwright suites (`805 + 17 + 40 + 41 + 334`) | **PASS (`1237/1237`, 5/5 suites, 0 failed/skipped)** |
| Live Browser Check | `playwright-cli` on `http://localhost:3000` | Desktop (`1440x900`) floating window + stacked Confirm/Settings/History/QuickMenu/Dock + Settings `Shift+Tab` trap + Escape unwind; Mobile (`390x844`) responsive stack (`scrollW === clientW`, 0 horizontal overflow); visual screenshot inspection; `playwright-cli console` (`0` errors, `0` warnings); `.playwright-cli/` cleaned | **PASS** |
