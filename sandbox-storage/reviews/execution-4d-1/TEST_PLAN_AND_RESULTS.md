# Execution 4D-1 — Test Plan, Execution Matrix & Verification Results

- **Execution ID:** `execution-4d-1-release-engineering-and-governance`
- **Target Version:** `2.12.0` (strictly locked)
- **Unit & Integration Test Expansion:** `src/utils/harness-verification.test.ts` updated with **`11` new `4D-1.*` tests** (`4D-1.1` through `4D-1.11`, covering all `16` Section 12 regression requirements plus negative CLI subprocess exit-code tests), lifting `npm run test:unit` from `156` -> **`167`** passing tests (`+11`, `0` skipped, `0` failed).

---

## 1. Automated Verification Runs & Negative CI Gate Checks

| Check | Command | Observed Outcome | Timing / Count |
|---|---|---|---|
| Userscript syntax | `node --check youtube-feed-summariser.user.js` | **PASS (`exit 0`)** | Zero syntax errors |
| Integrity & CI invariants | `npm run verify:integrity` | **PASS (`ok: true`, `exit 0`)** | `136` tracked files hashed (`sourceManifestDigest`), `lockfileSha256` bound, `v2.12.0` uniform across 7 version fields, `ci.yml` valid, `11/11` required artifacts present |
| Unit & harness contracts | `npm run test:unit` | **PASS (`167/167`)** | `+11` new `4D-1.*` checks added over `4C-3`'s `156` |
| TypeScript check | `npm run lint` (`tsc --noEmit`) | **PASS (`exit 0`)** | `0` diagnostics |
| Production SPA build | `npm run build` (`vite build`) | **PASS (`exit 0`)** | Built cleanly into `/dist/` (`1676` modules) |
| Non-destructive Historical Stage 5 | `npm run harness:gate:historical -- --no-write` | **PASS (`exit 0`)** | `historicalStagePreserved: true`, `persisted: false`, preserved `stage-5` (`83/83` unit, `1088/1088` E2E), verified current candidate `167/167` unit + `1246/1246` E2E across `5/5` suites (`212.1s`), `syntax`, `lint`, `build` |
| Negative: unknown execution | `node scripts/adversarial-gate.mjs --execution=nonexistent-4d1-target --no-write` | **PASS (`exit 2` blocked)** | Blocked with `GATE BLOCKED: Unknown or unregistered execution ID` (no Stage 5 fallback) |
| Negative: blocked execution | `node scripts/adversarial-gate.mjs --execution=execution-4b-security-and-production-hardening --no-write` | **PASS (`exit 2` blocked)** | Blocked with `GATE BLOCKED: ... non-approvable status "blocked-in-preflight"` |
| Negative: digest mismatch | `node scripts/adversarial-gate.mjs --expected-source-digest=0000... --no-write` | **PASS (`exit 2` blocked)** | Blocked with `GATE BLOCKED: Candidate sourceManifestDigest mismatch` |
| Final Execution-Aware Gate | `npm run harness:gate -- --execution=execution-4d-1-release-engineering-and-governance --baseline-commit=snap-20261214-201004-prompt-end-4c-3 --scope=M-05,GOV-OBS-01,L-01,L-02,I-01,I-02-PREP` | Executed after finalizing included docs | Records exact final `sourceManifestDigest` + `167/167` + `1246/1246` in `consensus-ledger.json` & `state.json` |
| CI-Equivalent Dry Run | `npm run harness:gate:release -- --no-write --report-out=coverage/ci-gate-report.json` | Executed after final gate | Exercises exact `.github/workflows/ci.yml` invocation (`--current --no-write`) |
| Stale-Evidence Check | `npm run verify:integrity -- --verify-recorded=execution-4d-1-release-engineering-and-governance` | Executed post-backup | Proves `staleEvidence: false` (`recordedDigest === currentDigest`) even after `prompt-end-4d-1` backup |

---

## 2. Five-Suite Playwright E2E Breakdown (`node run_all_tests.js`)

| Suite ID | Suite Title | Total Checks | Result |
|---|---|---|---|
| `suite-1-menu-and-ui` | Menu Integration & UI Mechanics | `808` | **808/808 PASS** |
| `suite-2-cache-and-tabs` | Caching & Cross-Tab Synchronization | `19` | **19/19 PASS** |
| `suite-3-pipeline-and-api` | Gemini API Pipeline, Options, & Transcripts | `40` | **40/40 PASS** |
| `suite-4-ask-and-images` | YouTube Ask Provider & Image Pipeline | `41` | **41/41 PASS** |
| `suite-5-simulator-ui` | React Simulator Parity, Accessibility & Mobile Stress | `338` | **338/338 PASS** |
| **Total** | **All 5 Playwright Suites** | **`1246`** | **`1246/1246 PASS` (`0` failed, `0` skipped, `0` unsupported, `0` not_executed)** |

---

## 3. New `4D-1.*` Regression Coverage Summary (`harness-verification.test.ts`)

1. `4D-1.1`: Default/bare gate resolves `execution-manifest.json` `activeExecutionId` (never silently falls back to Stage 5).
2. `4D-1.2`: `--execution=nonexistent` fails closed (`exitCode 2`, `unknown_execution_id`).
3. `4D-1.3`: `--execution` targeting `blocked` / `halted` / `partial` fails closed (`exitCode 2`).
4. `4D-1.4`: Explicitly passing `--stage=stage-5-offline-export-bundle` preserves historical Stage 5 cleanly (`historicalStagePreserved: true`, `persisted: false`).
5. `4D-1.5`: Version consistency fails on drift (`package.json`, `metadata.json`, `index.html`, userscript `@version`/`CONFIG.version`, `execution-manifest.json`).
6. `4D-1.6`: Acceptance criteria validator fails on incomplete criteria, duplicate IDs, and contradictory pass/releaseApproved claims.
7. `4D-1.7`: `.github/workflows/ci.yml` structural YAML parser validates `contents: read`, pinned `bun-version: 1.4.5`, frozen lockfile, `harness:gate:release`, no `pull_request_target`, no Stage 5 release fallback, and no local tarball reliance; live repo CI config passes cleanly.
8. `4D-1.8`: `computeCandidateIdentity()` + `--verify-recorded` binds `sourceManifestDigest` + `lockfileSha256` and rejects stale evidence when any tracked file changes without mutating digest on excluded ledger/backup paths.
9. `4D-1.9`: `classifyBaselineReference()` distinguishes 40-hex Git SHAs from `snap-*` checkpoints; backup index verification passes when local tarballs are absent in CI unless `requireArchives: true`.
10. `4D-1.10`: Subprocess CLI execution (`execFileSync`) confirms exit code `2` on nonexistent execution ID, blocked execution `4B`, digest mismatch, and exit code `0` on `scripts/release-integrity.mjs`.
11. `4D-1.11`: Execution `4D-1` acceptance record (`17` criteria) & `verifyExecutionIntegrity()` pass against current repo state.
