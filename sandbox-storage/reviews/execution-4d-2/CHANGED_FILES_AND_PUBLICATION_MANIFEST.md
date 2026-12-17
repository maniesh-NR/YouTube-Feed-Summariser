# Execution 4D-2 — Changed Files & Publication Manifest (`Section 29` & `Section 31`)

- **Execution ID:** `execution-4d-2-compatibility-and-publication-hygiene`
- **Repository / Branch / Version:** `maniesh-NR/YouTube-Feed-Summariser` / `main` / `2.12.0` *(locked; no version bump, no release tags)*
- **Suggested Eventual Git Commit Message:**
  `security: sanitize publication artifacts, remediate dependencies and verify browser compatibility`

---

## 1. Complete Changed, Created & Quarantined File Inventory (`4D-2`)

### A. Modified Tracked Source, Build, CI & Governance Files (`14`)
1. `package.json` — Removed unused `@google/genai` (`^2.4.0`), remediating `DEP-OBS-01` (`GHSA-37g9-w4hg-h9qr` via `ws@8.22.0`); version stays `2.12.0`.
2. `bun.lock` — Regenerated cleanly (`sha256: 6757d8c30bded2aa714d1de35e813c004ee17f5589d8261da6eda11bee6fae7f`, `0` audit advisories).
3. `.gitignore` — Added mandatory privacy & build exclusions (`public/assets/aistudio/`, `sandbox-storage/backups/*.tar.gz`, `sandbox-storage/quarantine/`, `.env`, `.playwright-cli/`, `.tempmediaStorage/`, `.aistudio/`).
4. `.github/workflows/ci.yml` — Pinned all 4 third-party actions (`actions/checkout`, `actions/setup-node`, `oven-sh/setup-bun`, `actions/upload-artifact`) to immutable 40-char commit SHAs.
5. `youtube-feed-summariser.user.js` — Fixed `buildLiveFollowUpSetupPayload` / `startLiveFollowUpSession` options-object & `outputTranscription` handling; eliminated raw `GM_setValue`/`GM_deleteValue` bypasses under future-schema deferral (`STORE-OBS-02`); exposed safe setters in `__yt_summariser_test`.
6. `src/utils/userscript-helpers.ts` — Synchronized `buildLiveFollowUpSetupPayload` / `extractLiveServerOutputText` fixes for TS & `AUD-08` parity.
7. `src/utils/simulator-storage.ts` — Added `safeSimSetString`, `safeSimRemove`, and updated `saveSimDraft` to honor `ytais_storage_schema.version > 1` read-only protection (`STORE-OBS-02`).
8. `src/App.tsx` — Replaced all `50` raw `localStorage.setItem` / `localStorage.removeItem` calls with `safeSimSetString` / `safeSimRemove` / `saveSimDraft`.
9. `src/utils/userscript-helpers.test.ts` — Added Test `131` (Live setup object/string signatures + `outputTranscription` + `simulator-storage` future-schema write blocks) and made Test `38` self-contained when local `.tar.gz` backups are absent in clean checkouts/CI.
10. `src/utils/integration-contracts.test.ts` — Added `F-10D.11` source-to-sink static enforcement covering 100% of userscript & Simulator storage mutations.
11. `src/utils/harness-verification.test.ts` — Added `4D-2.1` & `4D-2.2` hygiene/CI-SHA/dry-run tests and upgraded `createTempStorageFixture` + `createMiniCandidateRepoFixture` for `execution-4d-2` artifacts and clean-checkout fallback synthesis.
12. `scripts/release-integrity.mjs` — Added `MANIFEST_EXCLUSION_PATTERNS`, `verifyPublicationHygiene()`, CI commit-SHA enforcement (`workflowWarnings`), and `4D-2` execution verification rules.
13. `scripts/sandbox-backup.mjs` — Excluded `sandbox-storage/quarantine/**` and `public/assets/aistudio/**` from future `.tar.gz` recovery archives.
14. `sandbox-storage/memory/workflow-policy.json`, `sandbox-storage/memory/execution-manifest.json`, `README.md`, `PROJECT_MEMORY.md` *(4 additional governance/docs files — total **17** modified workspace files including these 4)*.

### B. Newly Created Tracked Scripts & `4D-2` Governance Deliverables (`22`)
- **Host Compatibility Launcher & Automation (`2`):**
  - `scripts/host-compat-verify.mjs` (Playwright/Edge/Chrome/Firefox host runner + dry-run matrix + bounded `GEMINI_API_KEY` & Wikimedia Commons probes; `C-01..C-19` aligned 1:1)
  - `scripts/run-host-compat.ps1` (Windows PowerShell isolated temporary profile launcher; never echoes keys into logs or history)
- **Tracked `sandbox-storage/reviews/execution-4d-2/` Artifacts (`20`):**
  - `BASELINE_AND_PREFLIGHT.md`, `PUBLICATION_PRIVACY_REPORT.md`, `SANITIZED_ATTACHMENT_INVENTORY.md`, `PRIVATE_QUARANTINE_MANIFEST.json`, `ARCHIVE_SEPARATION_PLAN.md`, `DEP_OBS_01_REMEDIATION.md`, `CI_ACTION_PROVENANCE.md`, `ENVIRONMENT_CAPABILITIES.md`, `COMPATIBILITY_MATRIX_RESULTS.md`, `LIVE_SERVICE_RESULTS.md`, `HOST_ASSISTED_COMPATIBILITY_HANDOFF.md`, `CREDENTIAL_HANDLING_AND_PRIVACY_ASSESSMENT.md`, `RESIDUAL_OBSERVATION_REGISTER.md`, `EXECUTION_4D_2_ACCEPTANCE_CRITERIA.json`, `CLEAN_PUBLICATION_STAGING_VERIFICATION.md`, `TEST_PLAN_AND_RESULTS.md`, `ADVERSARIAL_REVIEW.md`, `CHANGED_FILES_AND_PUBLICATION_MANIFEST.md`, `EXECUTION_4D_2_FINAL_REPORT.md`, `EXECUTION_4D_2_JOURNAL.md`.

### C. Deleted from Publishable Tree & Privately Quarantined (`12` Files, `8,210,130` Bytes)
- Removed `public/assets/aistudio/*` (`12` legacy upload files) and deleted `public/assets/`.
- Quarantined verbatim under excluded `/sandbox-storage/quarantine/aistudio-attachments/` with SHA-256 inventory in `PRIVATE_QUARANTINE_MANIFEST.json` (`Paste_November_03*`, `Paste_November_04*`, `Paste_October_26*`, `Paste_October_28*`, `Paste_October_29*`, `Paste_December_14*`, `Paste_December_15*`, `Paste_December_16*`, `update_memory_fc1c8389.py`).

### D. Volatile & Excluded Local Closeout / Runtime Artifacts (NOT for Publication)
- **Manifest-Excluded Closeout Receipts:** `sandbox-storage/reviews/execution-4d-2/PUBLICATION_MANIFEST.json`, `sandbox-storage/reviews/execution-4d-2/RECOVERY_METADATA.md`.
- **Private Archives & Telemetry:** `sandbox-storage/backups/*.tar.gz`, `sandbox-storage/quarantine/**`, `sandbox-storage/memory/state.json`, `sandbox-storage/memory/episodes.jsonl`, `sandbox-storage/reviews/consensus-ledger.json`, `.aistudio/`, `.env` *(if present)*, `node_modules/`, `dist/`, `coverage/`.

---

## 2. Publication Classes & AI Studio Publish Guidance (`Section 31`)

- **Class A (Publish to public `maniesh-NR/YouTube-Feed-Summariser`):** All files enumerated by `collectManifestFiles()` (authoritative exact list & SHA-256 hashes generated in `PUBLICATION_MANIFEST.json`). Includes zero secrets, zero quarantine files, zero tarballs.
- **Class B (Local recovery only — DO NOT publish):** `sandbox-storage/backups/*.tar.gz`, `sandbox-storage/quarantine/**`, `RECOVERY_METADATA.md`.
- **Class C (Runtime volatile — DO NOT publish):** `node_modules/`, `dist/`, `coverage/`, `.playwright-cli/`, `.tempmediaStorage/`, `.aistudio/`, `state.json`, `episodes.jsonl`, `consensus-ledger.json`.
- **AI Studio Publication Limitation & Blocker:** AI Studio workspaces without an initialized local `.git` push workflow may sync workspace trees directly rather than reading `.gitignore`. **Do NOT use an unfiltered workspace push while `sandbox-storage/backups/*.tar.gz` or `sandbox-storage/quarantine/` remain in `/app/applet`.** Instead:
  1. First copy/archive `sandbox-storage/backups/` and `sandbox-storage/quarantine/` to durable **off-box private storage**.
  2. Export **only** the `Class A` file list in `PUBLICATION_MANIFEST.json` (`collectManifestFiles()`) into a clean local git clone of `maniesh-NR/YouTube-Feed-Summariser`, verify `computeSourceManifestDigest` & `bun install --frozen-lockfile`, decide on `96d7d9d6` Git history rewrite vs forward commit, push, and verify green remote CI `verify`.
