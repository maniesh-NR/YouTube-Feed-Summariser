# Execution 4D-3A-R2 — CI Regression & Execution-Aware Gate Verification

This document verifies every continuous integration workflow requirement from `4D-3A-R1` (`CI-OBS-01`, `CI-OBS-02`, `PUB-OBS-03`) and validates the newly added `4D-3A-R2` protections.

---

## 1. `.github/workflows/ci.yml` Audit

- **Action SHA Pinning:** `actions/checkout`, `actions/setup-node`, `oven-sh/setup-bun`, and `actions/upload-artifact` are pinned to immutable 40-character commit SHAs.
- **Locked Tooling:** Node `22`, Bun `1.4.5`, frozen dependency install (`bun install --frozen-lockfile`).
- **Minimal Permissions:** Top-level `permissions: contents: read` (no privileged `pull_request_target` or write tokens).
- **Mandatory Gate Sequence:**
  1. `bun install --frozen-lockfile`
  2. `npm run verify:integrity`
  3. `npm run verify:publication-tree` (`PUB-OBS-03`)
  4. `npx --no-install playwright install --with-deps chromium`
  5. `npm run harness:status`
  6. `npm run harness:gate:release -- --no-write --report-out=coverage/ci-gate-report.json`

---

## 2. Remediations & Regression Coverage Verified

1. **Gate Execution-Awareness (`CI-OBS-01`):** `harness:gate` and `harness:gate:release` resolve `activeExecutionId` dynamically from `sandbox-storage/memory/execution-manifest.json` (`execution-4d-3a-r2-recovery-security-and-ci-closure`), fail if any criterion status is non-passing, and exit non-zero on missing required checks.
2. **Candidate Identity Reporting (`CI-OBS-02`):** CI gate output emits both `sourceManifestDigest` (`candidateIdentity.sourceManifestDigest`) and `bun.lock` SHA-256 (`d1f4a07b1b30966c50ad581b437104c5aefe3c3db649da5640f8fff41371e8e2`).
3. **Publication Tree Enforcement (`PUB-OBS-03`):**
   - Inspects `git ls-files -z` in `git-tracked` mode and fails exit `2` if any `.tar.gz`, `quarantine/`, `.aistudio/`, `.env` secret, `public/assets/aistudio/`, or unclassified file is tracked.
   - Scans all publishable files **including `sandbox-storage/reviews/**`** for private keys, GitHub tokens, real Google API keys, `?key=` query strings, raw YouTube session JSON (`USER_ACCOUNT_NAME`, `DATASYNC_ID`, `DELEGATED_SESSION_ID`), session cookies (`SAPISID`), and raw DOM payloads.
   - Supports generic `EXECUTION_[^/]+_ACCEPTANCE_CRITERIA.json` governance receipt classification across executions.
4. **Functional Regressions Verified in Gate:**
   - **Copy Markdown Bundle (Workstream F):** Tested across both the Floating Summary export menu (`.yt-export-copy-md-btn`) and the Readability modal (`.yt-readability-copy-md-btn`) in unit + Playwright simulator E2E suites.
   - **Vite/Rolldown Security (`4D-3A-R2.1`) & Windows Portability (`4D-3A-R2.2`) & Quarantine Classification (`4D-3A-R2.3`):** Covered in `src/utils/harness-verification.test.ts` (part of `npm run test:unit`).
