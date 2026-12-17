# Execution 4D-2 — Regression Test Plan & Verification Results (`Section 27`)

- **Execution ID:** `execution-4d-2-compatibility-and-publication-hygiene`
- **Version:** `2.12.0`
- **New `4D-2` Automated Tests Added:**
  1. `Test 131` (`src/utils/userscript-helpers.test.ts`): Verifies `buildLiveFollowUpSetupPayload` options-object & legacy string call signatures plus `outputTranscription` extraction in both TS helpers and Node `vm` userscript (`AUD-08`), and verifies `simulator-storage.ts` `safeSimSetString` / `safeSimRemove` / `saveSimDraft` honor `ytais_storage_schema.version > 1` read-only protection (`STORE-OBS-02`).
  2. `F-10D.11` (`src/utils/integration-contracts.test.ts`): Static + contract enforcement that `youtube-feed-summariser.user.js` has zero direct `GM_setValue`/`GM_deleteValue` bypasses outside `safeGmSet`/`safeGmDelete`, and `src/App.tsx` has zero raw `localStorage.setItem`/`removeItem` bypasses outside `simulator-storage.ts`.
  3. `4D-2.1` & `4D-2.2` (`src/utils/harness-verification.test.ts`): Enforces `verifyPublicationHygiene()` against leaked upload directories, API keys, tokens, private keys, and raw YouTube DOM captures, plus SHA-pinned GitHub Actions enforcement in `verifyCiWorkflowConfig()` and `host-compat-verify.mjs --dry-run` `C-01..C-19` integrity. Also updated `createTempStorageFixture()` and `createMiniCandidateRepoFixture()` for `execution-4d-2` artifact coverage.

---

## 1. Regression Verification Summary

| Suite / Command | Outcome | Counts / Exact Metrics |
|---|---|---|
| `node --check youtube-feed-summariser.user.js` | **PASS** | Exit `0` |
| `npm run lint` (`tsc --noEmit`) | **PASS** | Exit `0`, `0` TypeScript errors |
| `npm run test:unit` (`tsx --test` across `4` test files) | **PASS** | **`171/171`** passed (`0` failed, `0` skipped; up from `167` in `4D-1`) |
| — `src/utils/clipboard.test.ts` | PASS | `5/5` tests |
| — `src/utils/userscript-helpers.test.ts` | PASS | Included (`Tests 1..131` across helpers & `AUD-08` VM parity) |
| — `src/utils/integration-contracts.test.ts` | PASS | `11/11` contracts (`F-10D.1`–`F-10D.11`) |
| — `src/utils/harness-verification.test.ts` | PASS | Included (`F-09.*`, `4D-1.*`, `4D-2.1`, `4D-2.2`) |
| `npm run build` (`vite build`) | **PASS** | `dist/index.html` (`2.38 kB`), `dist/assets/index-*.css` (`69.14 kB`), `dist/assets/index-*.js` (`1,084.13 kB`); zero `dist/assets/aistudio/` files |
| `node run_all_tests.js` (Full Playwright E2E) | **PASS** | **`1,246/1,246`** across `5/5` suites (`0` failed, `0` skipped, `0` unsupported) |
| — Suite 1 (`test_menu_and_ui.js`) | PASS | `808/808` |
| — Suite 2 (`test_cache_and_tabs.js`) | PASS | `19/19` |
| — Suite 3 (`test_pipeline_and_api.js`) | PASS | `40/40` |
| — Suite 4 (`test_ask_and_images.js`) | PASS | `41/41` |
| — Suite 5 (`test_simulator_ui.js`) | PASS | `338/338` |
| `bun audit --json` | **PASS** | `{}` (`0` advisories) |
| `npm run verify:integrity` | **PASS** | `ok: true`, `version.ok: true` (`2.12.0`), `workflowOk: true` (`0` warnings), `hygieneOk: true` (`0` errors) |
| `scripts/adversarial-gate.mjs` negative CLI checks | **PASS** | Unknown execution (`exitCode: 2`), digest mismatch (`exitCode: 2`), `4B` blocked (`exitCode: 2`), `4A-R1` halted (`exitCode: 2`) |
| `node scripts/host-compat-verify.mjs --dry-run` | **PASS** | Outputs structured `19` `PENDING_HOST` matrix checks (`C-01..C-19`) |
| Sanitized distribution privacy scan (`grep` over `dist/`) | **PASS** | `0` `aistudio`, `0` real API keys, `0` account names |
| Clean staging simulation (`CLEAN_PUBLICATION_STAGING_VERIFICATION.md`) | **PASS** | Matching `sourceManifestDigest`, `171/171` unit, `1,246/1,246` E2E, `dist/` clean |

*Final post-closeout-doc runs of `verify:integrity`, `test:all`, `lint`, `build`, `harness:gate`, `backup:verify`, `verify:integrity --verify-recorded --require-archives`, `harness:status`, `compile_applet`, and `lint_applet` execute after writing all 6 tracked closeout docs so `verifyRecordedExecutionEvidence()` binds with `staleEvidence: false`.*
