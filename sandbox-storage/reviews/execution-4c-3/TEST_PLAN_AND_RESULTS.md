# Execution 4C-3 — Test Plan and Verification Results

- **Execution ID:** `execution-4c-3-storage-integrity-and-retention`
- **Version Locked:** `2.12.0`
- **Verification Scope:** All tests executed **after final code edits** (`src/components/PodcastStudioPanel.tsx`, `youtube-feed-summariser.user.js`, `src/utils/*`, `test_*.js`).

---

## 1. Automated Verification Summary

| Check Suite | Command | Result | Coverage & Count |
|---|---|---|---|
| **Userscript Syntax** | `node --check youtube-feed-summariser.user.js` | **PASS** | Zero syntax errors across `37,082` lines |
| **Unit, VM Parity & Integration Contracts** | `npm run test:unit` | **156 / 156 PASS** | `5` clipboard + `136` helper/VM parity/harness/sim-storage (`Tests 1–130`, incl. `Tests 129–130`) + `15` VM contracts (`F-10A..F-10D`, incl. `F-10D.9` & `F-10D.10`) |
| **TypeScript Static Check** | `npm run lint` (`tsc --noEmit`) | **PASS** | Strictly typed `userscript-helpers.ts`, `simulator-storage.ts`, `App.tsx`, and test suites |
| **Production Build** | `npm run build` (`vite build`) | **PASS** (`1.06s`) | Zero unresolved modules; dist bundle clean |
| **Suite 1 (Userscript UI)** | `node run_all_tests.js` | **808 / 808 PASS** | Added **Check 76** (`M-03/M-04/ASYNC-OBS-02`: orphan adoption, dangling prune, Class A/E & open window preservation during clear, legacy podcast normalization, future schema deferral) |
| **Suite 2 (Cache & Cross-Tab)** | `node run_all_tests.js` | **19 / 19 PASS** | Added **Check 18** (`M-03/M-04`: `120 -> 100` LRU cache capping, `505 -> 500` `ai_made` cap, async epoch suppression preventing post-clear resurrection, `QuotaExceededError` recovery, corrupted JSON tolerance) |
| **Suite 3 (API & Transcripts)** | `node run_all_tests.js` | **40 / 40 PASS** | Unchanged & passing |
| **Suite 4 (Ask & Images)** | `node run_all_tests.js` | **41 / 41 PASS** | Unchanged & passing |
| **Suite 5 (Simulator UI & Parity)** | `node run_all_tests.js` | **338 / 338 PASS** | Added **Section 30** (History persist/delete/reload durability, Class E legacy Q&A + Class A draft/chat survival across Clear All + reload, AI-only podcast cleanup, corrupted JSON & future schema v2 deferral, zero console errors) |
| **Total Playwright E2E** | `node run_all_tests.js` | **1,246 / 1,246 PASS** (`225.05s`) | 5/5 suites (`countMismatch: false` across all suites) |
| **Live Browser Verification (`playwright-cli`)** | `playwright-cli` vs `http://localhost:3000` | **PASS** (`0` console errors) | Desktop (`1440x900`: home grid, History dock & modal, `Clear All History?` `alertdialog` Escape dismissal) & Mobile (`390x844` responsive stacking); `.playwright-cli/` cleaned afterward |

---

## 2. Newly Added 4C-3 Regression Tests

1. **Unit & AUD-08 VM Parity (`src/utils/userscript-helpers.test.ts` — Tests `129` & `130`):**
   - **Test 129:** Tests `STORAGE_SCHEMA_VERSION`, `MANAGED_SUMMARY_CACHE_PREFIXES`, `parseStoredJsonSafe`, `estimateSerializedBytes`, `isQuotaExceededError`, `classifyStorageKeyRetention`, `hasPodcastUserInteractions`, `normalizeLegacyPodcastEpisode`, `reconcileCacheIndexSnapshot`, `planBoundedEviction` (deterministic equal-timestamp tie-breaking + `all_protected`), `pruneAiMadeCacheEntries`, `pruneModelsCacheMap`, `evaluateStorageSchemaState`, `isFutureStorageSchemaDeferred`, and asserts exact AUD-08 VM parity against `youtube-feed-summariser.user.js`.
   - **Test 130:** Tests `simulator-storage.ts` directly for v0 -> v1 migration, interrupted migration crash recovery, future v2 schema read-only deferral, `cache_max` & byte-budget LRU eviction, `40`-podcast cap preserving Class E Q&A episodes, `ai_made` (`500`) & `models_cache` (`25`/7d TTL) pruning, `Clear All History` open-window & Class A/E retention, legacy `pod_legacy_*` normalization, `QuotaExceededError` handling, and corrupted JSON resilience.
2. **Userscript VM Contracts (`src/utils/integration-contracts.test.ts` — Tests `F-10D.9` & `F-10D.10`):**
   - **F-10D.9:** Exercises real `clearAllCache()`, `reconcileCacheIndex()`, orphan adoption, dangling key pruning, `openForVideo()` window preservation (`closed: false`), Class E Q&A podcast protection, Class A `keys`/`chat:`/`draft:` preservation, and H-04 async epoch write suppression in the live userscript VM.
   - **F-10D.10:** Exercises userscript startup schema migration (`status: 'in_progress'` -> recovered `'complete'`), `v2` future-schema read-only guard on `safeGmSet` / `safeGmDelete`, unknown key preservation, `ai_made` (`508 -> 500`), stale `models_cache` pruning, and `normalizeLegacyPodcastEpisode` deterministic `pod_legacy_*` compatibility.
3. **E2E (`test_cache_and_tabs.js` Check `18`, `test_menu_and_ui.js` Check `76`, `test_simulator_ui.js` Section `30`):**
   - Verified full real Chromium execution in both injected YouTube fixture (`harness.js`) and Vite Simulator (`http://localhost:3000`).
