# CI Remediation & Verification Details (`.github/workflows/ci.yml`)

- **Updated Workflow:** `.github/workflows/ci.yml`
- **Structural Validator:** `verifyCiWorkflowConfig()` in `scripts/release-integrity.mjs` (`npm run verify:integrity`)

---

## 1. Key Remediations Applied

1. **Replaced Unscoped Stage 5 Default with Explicit Release-Candidate Gate:**
   - Replaced bare `npm run harness:gate` (which previously defaulted to Stage 5 preservation) with:
     1. `npm run verify:integrity` (`scripts/release-integrity.mjs`) — validates version lock (`2.12.0`), manifest schema, `.github/workflows/ci.yml` structural constraints, and backup manifest consistency without failing when local-only `.tar.gz` archives are absent in a remote checkout.
     2. `npm run harness:gate:release -- --no-write --report-out=coverage/ci-gate-report.json` — resolves `activeExecutionId` (`execution-4d-1-release-engineering-and-governance`), verifies `EXECUTION_4D_1_ACCEPTANCE_CRITERIA.json`, binds `candidateIdentity` (`sourceManifestDigest` + `bun.lock` SHA-256 + `github.sha` when `.git` present), and runs `integrity:version-and-ci`, `syntax`, `unit`, `lint`, `build`, and full 5-suite Playwright E2E **once** without duplicate execution.
2. **Deterministic Tooling Pinning:**
   - Replaced `bun-version: latest` with `bun-version: '1.4.5'` (matching verified local `bun v1.4.5` & `bun.lock` `lockfileVersion: 2`), alongside `bun install --frozen-lockfile`.
   - Kept `node-version: '22'` and `timeout-minutes: 20`.
3. **Diagnostic Artifact Preservation (`actions/upload-artifact@v4`):**
   - Added `if: always()` step uploading `coverage/ci-gate-report.json` (`retention-days: 14`, zero secrets/credentials).
4. **Least Privilege & Fork Safety:**
   - Kept top-level `permissions: contents: read`, triggers `push` (`main`, `master`), `pull_request` (`main`, `master`), and `workflow_dispatch`; zero `pull_request_target` or repository secrets required for mocked CI.

---

## 2. Documented Limitations (Honest Workflow Disclosure)

1. **Third-Party Action Commit-SHA Pinning:** Actions (`actions/checkout@v4`, `actions/setup-node@v4`, `oven-sh/setup-bun@v2`, `actions/upload-artifact@v4`) remain pinned at major `@v4`/`@v2` tags because offline sandbox rules prohibit fabricating unverified 40-char Git commit SHAs without authenticated GitHub tag resolution. `verifyCiWorkflowConfig` emits explicit warnings noting this supply-chain hardening recommendation prior to public release.
2. **Offline Local CI Equivalence Boundary:** Local verification can execute every command in `.github/workflows/ci.yml` except GitHub-hosted runner VM provisioning (`ubuntu-latest`), GitHub token/OIDC boundary checks, and `actions/upload-artifact`. Local passes MUST NOT be reported as executed GitHub Actions runs (`remoteCiStatus` stays `historical-3e-only` until push + live remote workflow success).
