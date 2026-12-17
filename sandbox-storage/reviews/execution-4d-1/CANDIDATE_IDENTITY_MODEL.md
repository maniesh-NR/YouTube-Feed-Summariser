# Candidate Source Identity & Evidence Binding Model (`GOV-OBS-01`)

- **Finding Addressed:** `GOV-OBS-01` (*Ambiguous baseline identification conflating snapshot IDs with Git SHAs and unbound verification evidence*)
- **Implemented Module:** `scripts/release-integrity.mjs` (`computeCandidateIdentity`, `computeSourceManifestDigest`, `classifyBaselineReference`, `verifyRecordedExecutionEvidence`)

---

## 1. Strict Separation of Five Repository Identities

| Concept | Field / Representation | Current 4D-1 Value / State |
|---|---|---|
| **1. Historical Remote Baseline** | `publicationState.historicalRemoteCommitSha` / `historicalRemoteCiRunId` | Git SHA `96d7d9d656e093f5e921202d89164b4861def19a` (Execution 3E, CI run `48043809781` on `2026-12-08`) |
| **2. Local Baseline Checkpoint** | `baselineReference` (`kind: "local-snapshot"`, `localSnapshotId`) vs `gitCommitSha` | `snap-20261214-201004-prompt-end-4c-3` (and pre-4D-1 `snap-20261215-162632-pre-4d-1`); **never** impersonates a Git SHA |
| **3. Exact Verified Implementation Candidate** | `candidateIdentity.sourceManifestDigest`, `sourceFileCount`, `lockfileSha256`, `packageVersion`, `localCheckpointId`, `localArchiveSha256` | Deterministically hashes tracked code, tests, CI, scripts, packaging, docs, and manifest definitions (`bun.lock` + `2.12.0` locked) |
| **4. Future Published Commit** | `gitCommitSha` + `gitDirty` (live via `git rev-parse HEAD` when `.git` exists) | `null` (`gitRepositoryPresent: false` — local sandbox without `.git`, `publicationStatus: "publication-pending"`) |
| **5. Exact Remote CI Verification Target** | `verificationTargetIdentity` + `remoteCiStatus` | Set to exact execution/PR commit only after remote push & workflow completion (`remoteCiStatus: "historical-3e-only"` locally) |

---

## 2. Deterministic Hashing & Circular-Dependency Avoidance

`computeSourceManifestDigest()` sorts and hashes:
- All root-level source/config/test/doc files (`youtube-feed-summariser.user.js`, `package.json`, `bun.lock`, `metadata.json`, `index.html`, `vite.config.ts`, `tsconfig.json`, `harness.js`, `shim.js`, `watch.js`, `run_all_tests.js`, `test_*.js`, `README.md`, `PROJECT_MEMORY.md`, `WORKFLOW.md`, `LICENSE`, `.gitignore`, `.env.example`)
- Subtrees: `src/**`, `scripts/**`, `.github/**`, `YouTube-Feed-Summariser/**`
- Static governance schemas & acceptance records: `sandbox-storage/memory/workflow-policy.json`, `roadmap.json`, `execution-manifest.json`, `reviews/*-assessment.json`, `reviews/*/EXECUTION_*_ACCEPTANCE_CRITERIA.json`, plus review markdown reports.

**Intentional Exclusions (Zero Circular Hash Loops):**
- `node_modules/**`, `dist/**`, `.git/**`, `.playwright-cli/**`, `.tempmediaStorage/**`, `.aistudio/**`
- `sandbox-storage/backups/**` (rotating `.tar.gz` archives, `index.json`, `latest.json`)
- Mutable post-verification / post-backup runtime ledgers & generated provenance manifests:
  - `sandbox-storage/memory/state.json`
  - `sandbox-storage/memory/episodes.jsonl`
  - `sandbox-storage/reviews/consensus-ledger.json`
  - `sandbox-storage/reviews/**/PUBLICATION_MANIFEST.json`
  - `sandbox-storage/reviews/**/RECOVERY_METADATA.md`

Because these runtime outputs are excluded from `sourceManifestDigest`, running `npm run backup` or `npm run harness:gate` records `sourceManifestDigest` cleanly without mutating the digest it just signed—while modifying any runtime script, source file, dependency lockfile, CI workflow, test, doc, or acceptance criteria invalidates cached evidence immediately (`verifyRecordedExecutionEvidence`).

---

## 3. Backward Compatibility for `--baseline-commit`

`classifyBaselineReference(raw)` preserves the existing `--baseline-commit` CLI flag for tooling compatibility while classifying:
- `^[0-9a-f]{40}$` -> `kind: "git-commit"`, `gitCommitSha` populated, `localSnapshotId: null`
- `^snap-` -> `kind: "local-snapshot"`, `localSnapshotId` populated, `gitCommitSha: null`
- Any other non-empty token -> `kind: "other"`, `gitCommitSha: null`
