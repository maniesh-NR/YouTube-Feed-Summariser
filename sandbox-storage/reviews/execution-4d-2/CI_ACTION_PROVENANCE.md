# Execution 4D-2 — CI Workflow Supply-Chain Action Provenance

- **Workflow File:** `.github/workflows/ci.yml`
- **Security Hardening Preserved:** `permissions: contents: read`, `concurrency` cancellation, no `pull_request_target`, pinned `bun-version: '1.4.5'`, `bun install --frozen-lockfile`, `npm run verify:integrity`, `npm run harness:gate:release -- --no-write --report-out=coverage/ci-gate-report.json`.
- **SHA Pinning Result (`verifyCiWorkflowConfig`):** `workflowOk: true`, **`workflowWarnings: []`** (zero unpinned tag warnings).

| Step | Action Repository | Tag Resolved | Immutable 40-Char Commit SHA | Dereference / Verification Notes |
|---|---|---|---|---|
| Checkout repository | `actions/checkout` | `v4.4.0` | `11d5960a326750d5838078e36cf38b85af677262` | Verified upstream tag object dereference to commit SHA; human comment `# v4.4.0` preserved |
| Setup Node.js 22 | `actions/setup-node` | `v4.4.0` | `49933ea5288caeca8642d1e84afbd3f7d6820020` | Verified upstream tag object dereference to commit SHA; human comment `# v4.4.0` preserved |
| Setup Bun | `oven-sh/setup-bun` | `v2.2.0` | `0c5077e51419868618aeaa5fe8019c62421857d6` | Verified upstream tag object dereference to commit SHA; human comment `# v2.2.0` preserved |
| Upload CI Gate Report | `actions/upload-artifact` | `v4.6.2` | `ea165f8d65b6e75b540449e92b4886f43607fa02` | Verified upstream tag object dereference to commit SHA; human comment `# v4.6.2` preserved |

- **Enforcement:** Regression test `4D-2.2` in `src/utils/harness-verification.test.ts` asserts `workflowWarnings` is empty (`[]`) for `.github/workflows/ci.yml` and confirms tag-only mutations still emit warnings.
- **Limitation:** Remote GitHub Actions execution itself remains `historical-3e-only` (run `48043809781`) until this candidate tree is pushed to GitHub.
