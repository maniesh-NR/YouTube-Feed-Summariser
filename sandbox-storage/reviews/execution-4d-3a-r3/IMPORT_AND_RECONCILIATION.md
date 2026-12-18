# Execution 4D-3A-R3 — Import & Repository Reconciliation Report

- **Execution ID:** `execution-4d-3a-r3-windows-import-and-ci-closure`
- **Application Version:** `2.12.0` (locked)

---

## 1. Remote HEAD Audit (`64570a9343358d5eca89499d24ed471aa808d00f`)

The owner/Windows session imported the R2 candidate files and pushed commit `64570a9343358d5eca89499d24ed471aa808d00f` directly to `main` at `2026-12-17T12:58:54Z`.

### File-by-File Comparison (`/app/applet` vs. Remote `64570a93`):
- **Manifest File Count:** Both trees contain exactly `196` manifest files.
- **Identical Files:** `195 / 196` files have identical byte contents and SHA-256 digests.
- **Single Minor Text Diff:** `scripts/run-host-compat.ps1` (`1,420` bytes locally with LF vs. `1,459` bytes on remote with CRLF; handled invariant by `.gitattributes`).
- **All R2 Code Changes Present on Remote:**
  - `package.json` (`vite ^8.4.4`, `dev:local`, cross-platform `clean`).
  - `vite.config.ts` (`resolveDefaultDevHost` binding `127.0.0.1` outside sandboxes).
  - `bun.lock` (SHA-256 `d1f4a07b1b30966c50ad581b437104c5aefe3c3db649da5640f8fff41371e8e2`).
  - `.gitattributes` (`* text=auto eol=lf`).
  - `scripts/adversarial-gate.mjs` (`resolveProcessSpec`, CRLF split, Windows entrypoint).
  - `scripts/sandbox-backup.mjs` (`validateSafeRelPath`, CRLF split, backslash normalization).
  - `scripts/release-integrity.mjs` (`EXECUTION_[^/]+_ACCEPTANCE_CRITERIA.json`).
  - `src/utils/harness-verification.test.ts` (Tests `4D-3A-R2.1..4D-3A-R2.3`).
  - `test_simulator_ui.js` (`fileURLToPath`).

---

## 2. Identified Discrepancy & Tracked Prohibited Path

While the source files were pushed to `main`, the **Git untrack operation was missed**:
- **Tracked Prohibited Archive:**
  `sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz` (`3,332,636` bytes, SHA-256 `6911f72a2323b117ac7fe7988d62585ebed99b630da6e6f92f510dc2235d3a1a`) remained tracked in Git!
- **Consequence:**
  When CI triggered on `64570a93...`, Step 6 (`npm run verify:integrity`) ran `verifyPublicationTreeHygiene(root)`. In `git-tracked` mode, it inspected `git ls-files -z`, encountered `snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz`, classified it as `prohibited-backup-archive`, and failed the step with exit code 2.

---

## 3. Approved vs. Prohibited Inventory Summary

| Path | Classification | Git Tracked on 64570a93 | Required Status | Action |
|---|---|---|---|---|
| `196 manifest source files` | `source-manifest-file` | Tracked | Allowed | Keep tracked |
| `sandbox-storage/backups/snap-20261115...tar.gz` | `prohibited-backup-archive` | **Tracked (BUG)** | **Prohibited** | **Untrack via `git rm --cached`** |
| `sandbox-storage/quarantine/**` | `prohibited-quarantine-artifact` | Not tracked | Prohibited | Excluded (.gitignore) |
| `public/assets/aistudio/**` | `prohibited-legacy-aistudio-upload` | Not tracked | Prohibited | Excluded (.gitignore) |
| `sandbox-storage/backups/index.json` | `approved-backup-metadata` | Tracked | Approved | Keep tracked |
| `sandbox-storage/backups/latest.json` | `approved-backup-metadata` | Tracked | Approved | Keep tracked |
| `sandbox-storage/reviews/consensus-ledger.json` | `approved-governance-receipt` | Tracked | Approved | Keep tracked |
| `sandbox-storage/reviews/execution-*/PUBLICATION_MANIFEST.json` | `approved-publication-receipt` | Tracked | Approved | Keep tracked |
| `sandbox-storage/reviews/execution-*/RECOVERY_METADATA.md` | `approved-recovery-receipt` | Tracked | Approved | Keep tracked |
