# Execution 4D-1 — Changed Files & Publication Manifest Overview

- **Execution ID:** `execution-4d-1-release-engineering-and-governance`
- **Version:** `2.12.0` (unchanged)
- **Publication Status:** `publication-pending` (local workspace has NO `.git` and NO GitHub credentials)
- **Historical Remote Baseline:** `96d7d9d656e093f5e921202d89164b4861def19a` (`execution-3e-tts-findings`, GH Actions run `48043809781`)
- **Pre-4D-1 Diff Base:** `snap-20261215-162632-pre-4d-1` (adopted local `4C-3` closeout baseline: `snap-20261214-201004-prompt-end-4c-3`)

---

## 1. Exact Workspace Scope Modified in `4D-1` (Zero Runtime Userscript/UI Changes)

### Modified Files
1. `.github/workflows/ci.yml` — Hardened permissions (`contents: read`), concurrency cancellation, pinned `bun-version: 1.4.5`, frozen install, `npm run verify:integrity`, `npm run harness:gate:release -- --no-write --report-out=coverage/ci-gate-report.json`, and CI report artifact upload.
2. `package.json` — Added `"harness:gate:release"`, `"harness:gate:historical"`, `"verify:integrity"`; kept `"version": "2.12.0"`.
3. `README.md` — Reconciled all 14 implemented workflows, `I-01` credential/privacy warnings, `L-01` metadata & `YouTube-Feed-Summariser/` notes, current verification commands, and removed stale `68`/`1088` claims.
4. `PROJECT_MEMORY.md` — Recorded `4D-1` milestone, updated §3 Verification Contracts & Publication Boundary, preserved 1–4C-3 history verbatim.
5. `scripts/adversarial-gate.mjs` — Replaced silent Stage 5 fallback with execution-aware resolution against `execution-manifest.json`, strict acceptance validation, `candidateIdentity` / `baselineReference` / `--verify-recorded` / `--expected-source-digest` enforcement, and `historicalStagePreserved` opt-in support (`--stage=...`).
6. `scripts/harness-memory.mjs` — Surfaced execution manifest, `activeExecutionId`, publication vs local status separation, and grouped `'completed-locally-verified'` cleanly.
7. `src/utils/harness-verification.test.ts` — Updated temp fixture copy + added 11 `4D-1.*` regression tests covering all 16 Section 12 requirements + subprocess exit codes (`156` -> `167` tests).
8. `sandbox-storage/memory/roadmap.json` — Preserved Stages `0–5` unchanged while linking `executionManifestPath` and `historicalStageTrackNote`.
9. `sandbox-storage/memory/state.json` & `sandbox-storage/memory/episodes.jsonl` — Updated by harness gate & backup tooling (`executions`, `latestExecution`, `lastBackup`; pre-existing stages & 1–4C-3 counts intact).

### Created Files
1. `scripts/release-integrity.mjs` — Source manifest hashing (`collectManifestFiles`, `computeSourceManifestDigest`, `computeCandidateIdentity`), baseline classification, version consistency verifier, structural CI workflow validator, acceptance criteria validator, backup integrity checker, and `--verify-recorded` stale-evidence guard.
2. `sandbox-storage/memory/execution-manifest.json` — Authoritative manifest registering `3B`..`4D-1`, version lock (`2.12.0`), publication state, required checks, and required artifacts.
3. `sandbox-storage/reviews/execution-4d-1/` (`21` review/audit/evidence files + closeout excluded `RECOVERY_METADATA.md` & `PUBLICATION_MANIFEST.json`):
   - `BASELINE_AND_PREFLIGHT.md`
   - `CI_AND_VERIFICATION_ARCHITECTURE_INVENTORY.md`
   - `INTEGRITY_AND_BACKUP_REVIEW.md`
   - `METADATA_AND_PACKAGE_PROVENANCE.md`
   - `DEPENDENCY_REVIEW.md`
   - `EXECUTION_AWARE_VERIFICATION_DESIGN.md`
   - `CANDIDATE_IDENTITY_MODEL.md`
   - `CI_REMEDIATION_AND_VERIFICATION.md`
   - `CREDENTIAL_HANDLING_AND_PRIVACY_ASSESSMENT.md`
   - `CONSOLIDATED_FINDING_REGISTER.md`
   - `RESIDUAL_OBSERVATION_REGISTER.md`
   - `COMPATIBILITY_TEST_MATRIX_4D2.md`
   - `RELEASE_ACCEPTANCE_CHECKLIST.md`
   - `DOCUMENTATION_RECONCILIATION.md`
   - `EXECUTION_4D_1_ACCEPTANCE_CRITERIA.json`
   - `TEST_PLAN_AND_RESULTS.md`
   - `ADVERSARIAL_REVIEW.md`
   - `CHANGED_FILES_AND_PUBLICATION_MANIFEST.md`
   - `EXECUTION_4D_1_FINAL_REPORT.md`
   - `EXECUTION_4D_1_JOURNAL.md`
   - *(Closeout excluded metadata files generated right after final gate & backup: `RECOVERY_METADATA.md`, `PUBLICATION_MANIFEST.json`)*

---

## 2. Publication Hygiene Checklist Before GitHub Push

- **Include on `main`:** `youtube-feed-summariser.user.js`, `src/**`, `scripts/**`, `.github/workflows/ci.yml`, `package.json`, `bun.lock`, `metadata.json`, `index.html`, `vite.config.ts`, `tsconfig.json`, `LICENSE`, `README.md`, `PROJECT_MEMORY.md`, `YouTube-Feed-Summariser/**`, `sandbox-storage/memory/execution-manifest.json`, `roadmap.json`, `workflow-policy.json`, `state.json`, `episodes.jsonl`, `sandbox-storage/reviews/**`, `run_all_tests.js`, `test_*.js`, `fixtures/**`, `harness.js`, `.env.example`, `.gitignore`.
- **Exclude via `.gitignore` / clean before public push (owner review required):**
  1. `sandbox-storage/backups/*.tar.gz` (`~390 MiB` local archives — keep `.json` manifests if desired, never commit 390 MiB of historical tarballs).
  2. Transient workspace dirs: `dist/`, `node_modules/`, `coverage/`, `.playwright-cli/`, `.tempmediaStorage/`, `.aistudio/`.
  3. **Flagged Legacy Attachments Requiring Owner Scrub Decision:**
     - `public/assets/aistudio/Paste_October_29__2026_-_5_52PM_e9396afe`
     - `public/assets/aistudio/Paste_November_03__2026_-_6_43PM_ba4065ed`
     - `public/assets/aistudio/Paste_November_04__2026_-_8_28PM_04533bdb`
     *(Contain pasted YouTube page HTML snippets with `USER_ACCOUNT_NAME` `Maniesh Ramanayake` and public web-client keys).*
- **Recommended Conventional Commit Message (Once Reviewed & Ready to Publish):**
  `ci: enforce execution-aware verification and reconcile release documentation`
