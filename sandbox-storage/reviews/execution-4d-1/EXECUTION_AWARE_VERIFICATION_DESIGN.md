# Execution-Aware Verification Architecture (`M-05`)

- **Findings Addressed:** `M-05` (*CI harness gate defaults to preserved Stage 5 verification without enforcing execution-specific scope checks*)
- **Implemented Modules:** `sandbox-storage/memory/execution-manifest.json`, `scripts/release-integrity.mjs`, `scripts/adversarial-gate.mjs`, `scripts/harness-memory.mjs`, `.github/workflows/ci.yml`, `package.json`

---

## 1. Unified Authoritative Selection Model (No Conflicting Sources of Truth)

| Target Mode | CLI Invocation | Resolution Rule | Historical Stage 5 Impact |
|---|---|---|---|
| **Execution-Aware Default / CI Release Gate** | `npm run harness:gate`, `npm run harness:gate:release`, `--current`, `--release-candidate`, `--execution=<id>` | Reads `sandbox-storage/memory/execution-manifest.json`. Uses `--execution=<id>` if specified, else `manifest.activeExecutionId`. **Never** falls back to Stage 5. | Untouched (`ledger.stages['stage-5-offline-export-bundle']` and `state.lastVerification` preserved cleanly). |
| **Explicit Historical Stage Verification** | `--stage=stage-5-offline-export-bundle` or `npm run harness:gate:historical` | Backward-compatible Stage 0–5 schema validation (`STAGE_SCHEMAS`, `<stage>-assessment.json`). Completed stages remain non-destructively preserved (`historicalStagePreserved: true`, `persisted: false`) unless `--overwrite-completed`. | Verified read-only with original consensus record preserved intact. |

---

## 2. Fail-Closed Rejection Conditions (`exitCode = 2`)

In execution-aware mode, `evaluateAdversarialGate` rejects and blocks promotion on any of the following:
1. **Missing / Malformed Manifest (`invalid_execution_manifest`):** Missing or non-JSON `execution-manifest.json` or missing `authoritativeVersion` / `activeExecutionId` / `executions` map.
2. **Unknown / Unregistered Execution ID (`unknown_execution_id`):** Arbitrary strings or IDs absent from `execution-manifest.json`.
3. **Blocked / Halted / Partial / Superseded Status (`blocked_or_partial_execution`):** Executions whose status is `blocked*`, `halted*`, `partial*`, `superseded`, `failed`, or carries an unresolved `blocker` in `state.json` / `consensus-ledger.json` (e.g., `execution-4b-security-and-production-hardening`).
4. **Version Mismatch (`execution_version_mismatch` / `integrity:version-and-ci`):** Version mismatch across `package.json`, `metadata.json`, `youtube-feed-summariser.user.js` (`@version` & `CONFIG.version`), `index.html`, `execution-manifest.json`, or `EXECUTION_*_ACCEPTANCE_CRITERIA.json`.
5. **Missing / Malformed / Contradictory / Incomplete Acceptance Criteria (`invalid_or_incomplete_acceptance_criteria`):** Missing criteria file, duplicate/invalid criterion statuses, `failed`/`blocked`/`pending`/`open`/`not_executed` criteria, claiming `passed`/`consensusReached: true` while criteria fail, or claiming `releaseApproved: true` while unpublished.
6. **Candidate Source Identity Mismatch or Stale Evidence (`candidate_identity_mismatch` / `stale_recorded_evidence`):** `--expected-source-digest` mismatch against live `sourceManifestDigest`, or `--verify-recorded` finding modified source/lockfile bytes since recorded run.
7. **Failed / Skipped / Unsupported Mandatory Tests (`integrity:version-and-ci`, `syntax`, `unit`, `lint`, `build`, `e2e`):** `--skip-e2e` / `--reduced` sets `fullyVerified = false` and exits `2`; missing or inconsistent `E2E_SUMMARY_JSON` fails `validateE2eStructuredSummary`.
8. **Missing / Corrupted Required Artifacts:** Missing declared `requiredArtifacts`, invalid CI workflow config (`.github/workflows/ci.yml`), or corrupted local backup archive metadata when present.
