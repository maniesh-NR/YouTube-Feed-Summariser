# Execution 4D-3A-R1 — Resumable Execution Journal

- **Execution ID:** `execution-4d-3a-r1-preservation-and-remote-ci-reconciliation`
- **Target Version:** `2.12.0`

## Chronological Milestones

1. **Preflight & Loss Audit (`completed`):** Verified environment tools (`node v22.24.0`, `bun 1.4.5`, `git 2.34.1`, `756G` free), locked `bun.lock` (`6757d8...`), documented absence of the `30` prior `.tar.gz` archives and `12` quarantined uploads prior to session start, and captured `snap-20261217-094526-pre-4d-3a-r1` (`171` files, `1,134,087` B, `6539a8...`).
2. **Remote Baseline & CI Reconciliation (`completed`):** Inspected `maniesh-NR/YouTube-Feed-Summariser` (`main` `HEAD` `fcecd4b6914546cf94cd0b2fc0d2cc06cd4d5081`, `0` new commits). Verified `162/162` manifest files matched; identified `12` non-manifest blobs including tracked `sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz` (`3,332,636` B); reproduced Backup CLI Test `38` metadata-without-archive failure (`170/171`).
3. **`CI-OBS-01` & `CI-OBS-02` Remediations (`completed`):** Isolated Test `38` into ephemeral temp fixtures, added Test `132` covering all 4 backup metadata/archive scenarios, and implemented `extractFailureDiagnostics()` + `sanitizeDiagnosticText()` in `scripts/adversarial-gate.mjs` + Tests `4D-3A.1..3`.
4. **`PUB-OBS-03` Hardening (`completed`):** Separated `computeSourceManifestDigest()` from `verifyPublicationTreeHygiene()` (`git-tracked`, `sanitized-export`, `local-workspace`), added `npm run verify:publication-tree` to `package.json` & `.github/workflows/ci.yml`, and added Tests `4D-3A.4..6`.
5. **One-Click Copy Markdown Bundle UI & Tests (`completed`):** Added `.yt-export-copy-md-btn`, `.yt-overflow-copy-md-btn`, and `.yt-readability-copy-md-btn` across both Simulator (`App.tsx`, `FloatingSummaryWindow.tsx`, `ReadabilityModal.tsx`) and `youtube-feed-summariser.user.js`; added Test `133` and Playwright E2E assertions (`1246 -> 1250`), visually verified desktop & mobile menus via Chromium Playwright (`http://localhost:3000`).
6. **Workstream E & Off-Box Bundle (`completed`):** Privately inspected remote-tracked `snap-20261115-...tar.gz` (`57` entries, `37` non-synthetic `AIza` strings + `2` session HTML captures) without leaking secrets; built `sandbox-storage/quarantine/off-box-transfer/off-box-preservation-4d-3a-r1.tar.gz` (`120` files, `1,397,953` B, `ed9dcf...`).
7. **Clean Candidate Staging & Layout Matrix (`completed`):** Packaged sanitized tarball outside `/app/applet`, tested workspace, clean Git checkout, sanitized staging export, and `git add -f` `.tar.gz` rejection (exit `2`).
8. **Closeout Deliverables & Final Regression (`completed`):** Updated `4D-3B` handoff scripts/docs, wrote all `18` `4D-3A-R1` deliverables, ran full post-edit verification suite, and archived final `prompt-end-4d-3a-r1` checkpoint.
