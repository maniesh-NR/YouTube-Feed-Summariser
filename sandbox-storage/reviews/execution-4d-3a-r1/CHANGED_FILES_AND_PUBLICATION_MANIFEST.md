# Execution 4D-3A-R1 — Changed Files & Publication Manifest Summary

- **Execution ID:** `execution-4d-3a-r1-preservation-and-remote-ci-reconciliation`
- **Version:** `2.12.0` *(strictly locked — unchanged)*
- **Dependency Lockfile:** `bun.lock` (`6757d8c30bded2aa714d1de35e813c004ee17f5589d8261da6eda11bee6fae7f`, unchanged)

---

## 1. Functional UI & Userscript Additions (One-Click Copy Markdown Bundle)

| File | Summary of Change |
|---|---|
| `youtube-feed-summariser.user.js` | Added `async function copyMarkdownBundle(win)` (`window.__yt_summariser_test.copyMarkdownBundle`), `SummaryWindow.prototype.copyAsMarkdown()`, `.yt-export-copy-md-btn` in `openExportMenu()`, and scrollable overflow guard on `.yt-export-popover`. |
| `src/App.tsx` | Extracted `buildVideoMarkdownBundle(video, mode)`, added `handleCopyMarkdown(video, mode)` using `copyTextWithFallback()`, toast confirmation, and polite ARIA live region announcement; wired `onCopyMarkdown` into `FloatingSummaryWindow`. |
| `src/components/FloatingSummaryWindow.tsx` | Added `.yt-export-copy-md-btn` inside the export popover, `.yt-overflow-copy-md-btn` inside the compact overflow menu, and forwarded `onCopyMarkdown` into `ReadabilityModal`. |
| `src/components/ReadabilityModal.tsx` | Added `.yt-readability-copy-md-btn` (`Copy .md`) quick action in the modal toolbar when `onCopyMarkdown` is provided. |

---

## 2. CI, Integrity & Verification Hardening (`CI-OBS-01`, `CI-OBS-02`, `PUB-OBS-03`)

| File | Summary of Change |
|---|---|
| `src/utils/userscript-helpers.test.ts` | Isolated Backup CLI Test `38` into ephemeral tmpdir fixtures (`finally` cleaned); added Test `132` covering 4 metadata/archive layouts; added Test `133` verifying userscript & Simulator Copy Markdown Bundle parity. |
| `scripts/adversarial-gate.mjs` | Added `sanitizeDiagnosticText()` & `extractFailureDiagnostics()` to extract every middle TAP `not ok` test failure (name, assertion type, expected/actual, stack, exit code, totals) within a bounded buffer while redacting secrets and local paths (`CI-OBS-02`). |
| `scripts/release-integrity.mjs` | Added `verifyPublicationTreeHygiene()` + `--publication-tree` CLI mode distinguishing `git-tracked` (`git ls-files -z`), `sanitized-export`, and `local-workspace` modes, rejecting tracked `.tar.gz`/quarantine/unclassified files (`PUB-OBS-03`). |
| `src/utils/harness-verification.test.ts` | Added `Tests 4D-3A.1..4D-3A.6` covering middle-stream TAP extraction, secret scrubbing, tracked-archive rejection even when `.gitignore` ignores `.tar.gz`, matching `sourceManifestDigest` override prevention, and local-workspace allowance. |
| `package.json` & `.github/workflows/ci.yml` | Added `verify:publication-tree` npm script and enforced `npm run verify:publication-tree` in the GitHub Actions CI job before gate execution. |
| `test_menu_and_ui.js`, `test_simulator_ui.js`, `run_all_tests.js` | Added Playwright E2E coverage for `.yt-export-copy-md-btn` and `.yt-readability-copy-md-btn` (`1,246 -> 1,250` total assertions across `5/5` suites). |

---

## 3. Governance, Documentation & `4D-3B` Handoff Updates

| File | Summary of Change |
|---|---|
| `scripts/host-compat-verify.mjs` & `scripts/run-host-compat.ps1` | Updated default execution ID to `execution-4d-3b-host-compatibility`, default report path to `sandbox-storage/reviews/execution-4d-3b/HOST_COMPAT_RUN_RESULT.json`, and updated `C-18` to cover one-click Copy Markdown Bundle. |
| `sandbox-storage/memory/execution-manifest.json` | Updated `publicationState` with verified remote `HEAD` / CI run `49990356817` and registered `execution-4d-3a-r1-preservation-and-remote-ci-reconciliation`. |
| `README.md` & `PROJECT_MEMORY.md` | Documented `4D-3A-R1`, `verify:publication-tree`, `Copy Markdown Bundle` parity, and `4D-3B` handoff status. |
| `sandbox-storage/reviews/execution-4d-3a-r1/*` | Created all `18` reconciliation, CI forensic, publication hygiene, preservation, acceptance criteria, and `4D-3B` handoff artifacts. |

*Authoritative final file count and `sourceManifestDigest` are recorded post-verification in `PUBLICATION_MANIFEST.json` and `RECOVERY_METADATA.md`.*
