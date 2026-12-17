# Execution 4D-1 — Baseline, Preflight & Resumable Anchor

- **Execution ID:** `execution-4d-1-release-engineering-and-governance`
- **Repository / Branch:** `maniesh-NR/YouTube-Feed-Summariser` / `main`
- **Workspace:** `/app/applet`
- **Authoritative Version:** `2.12.0` (verified locked across `package.json`, `metadata.json`, `youtube-feed-summariser.user.js` `@version` & `CONFIG.version`, `index.html`, `SettingsDocsTabs.tsx`, `FeedSimulatorGrid.tsx`, `src/App.tsx`, `run_all_tests.js`)
- **Historical Remote Baseline:** Commit `96d7d9d656e093f5e921202d89164b4861def19a` (`chore: advance to execution-3e-tts-findings`, GitHub Actions run `48043809781`, `2026-12-08`; remote remains at 3E with no local `.git` or GitHub credentials)

---

## 1. Adopted Local Baseline (`snap-20261214-201004-prompt-end-4c-3`)

Verified via `node scripts/sandbox-backup.mjs --verify latest`:
- **Snapshot ID:** `snap-20261214-201004-prompt-end-4c-3`
- **Archive Path:** `sandbox-storage/backups/snap-20261214-201004-prompt-end-4c-3.tar.gz`
- **File Count:** `248` (`archivedEntryCount: 248`)
- **Archive Size:** `15,621,381` bytes
- **Archive SHA-256:** `a2838913c726deea1d935f598ad7decb3a394f2a275b88d5a1e2ee945e1e225c`
- **Workspace Digest (`sandbox-backup.mjs`):** `7702b0095e731f53914b65504e8c3a07bdf072e99d6ce04c888836bf2aa72d1d`

### Post-4C-3 Diff Accounting (`--diff latest`)
Comparing workspace at 4D-1 start against `snap-20261214-201004-prompt-end-4c-3`:
- **Added (`4` files):**
  1. `public/assets/aistudio/Paste_December_15__2026_-_10_53PM_7a7e043f` (4D-1 instruction brief)
  2. `.aistudio/artifacts/brain/881212fd-6abb-4b09-9543-2596bfb25ca8/.system_generated/logs/media/step_554_media_0.txt` (AI Studio attachment log)
  3. `.tempmediaStorage/tooltip-desktop-hover.png` & `.tempmediaStorage/tooltip-mobile-hover.png` (prior tooltip verification captures)
- **Modified (`3` files):**
  1. `src/App.tsx` (+37/-1 lines: prior Turn 9 header version tooltip on `header span.flex-shrink-0`, lines 5077–5115)
  2. `sandbox-storage/memory/state.json` (written *after* `tar` read inside `sandbox-backup.mjs` to record `lastBackup`)
  3. `sandbox-storage/memory/episodes.jsonl` (+1 `backup` episode appended *after* `tar` read)

---

## 2. Pre-4D-1 Checkpoint & Baseline Verification Results

Created and verified before any 4D-1 edits:
- **Pre-4D-1 Snapshot ID:** `snap-20261215-162632-pre-4d-1`
- **Archive Path:** `sandbox-storage/backups/snap-20261215-162632-pre-4d-1.tar.gz`
- **File Count:** `252` (`archivedEntryCount: 252`)
- **Archive Size:** `15,865,989` bytes
- **Archive SHA-256:** `4dfd2989f8105e7b1a070b9715341882c8bb28d6c9fc72381233f36d496fe7d1`
- **Workspace Digest:** `056b14fca8367a48ac6928b56d833d22fbe9b33d5e51beb72d43f116b3acb27b`

**Preflight checks (all PASS):**
- `node --check youtube-feed-summariser.user.js` -> PASS
- `npm run test:unit` -> PASS (`156/156`)
- `npm run lint` (`tsc --noEmit`) -> PASS
- `npm run build` (`vite build`) -> PASS
- `npm run harness:status` -> PASS
- Recovered 4C-2 closeout metrics directly from `execution-4c-2/{EXECUTION_4C_2_FINAL_REPORT.md,EXECUTION_4C_2_ACCEPTANCE_CRITERIA.json}` (`152/152` unit/VM/contract, `1237/1237` E2E across 5 suites `[805, 17, 40, 41, 334]`, H-03 20-burst benchmark `146.1ms -> 30.9ms`, `442 -> 2` childList mutations, `0` removed scrims/iframes) and 4C-3 (`156/156` unit, `1246/1246` E2E `[808, 19, 40, 41, 338]`).

---

## 3. Finding on 4C-3 Acceptance Record & Gate Invocation

Inspection of `sandbox-storage/reviews/consensus-ledger.json` (`:991–1061`), `sandbox-storage/memory/state.json` (`:31–50, 286–305`), and `execution-4c-3/EXECUTION_4C_3_FINAL_REPORT.md` confirms:
- 4C-3 explicitly ran `npm run harness:gate -- --execution=execution-4c-3-storage-integrity-and-retention --baseline-commit=snap-20261213-105502-prompt-end-4c-2 --scope=M-03,M-04`, recording `156/156` unit and `1246/1246` E2E into `ledger.executions['execution-4c-3-storage-integrity-and-retention']` and `state.latestExecution`.
- However, `adversarial-gate.mjs` accepted that `--execution` ID without validating against a manifest/acceptance record (`EXECUTION_4C_3_ACCEPTANCE_CRITERIA.json`), hardcoded `roleConsensusPassed = true`, stored a snapshot ID inside `baselineCommit`, and CI (`.github/workflows/ci.yml:51`) ran bare `npm run harness:gate` which fell back to `stage-5-offline-export-bundle` (`historicalStagePreserved: true`, `persisted: false`)—leaving post-3E execution state unverified in CI (`M-05`).
