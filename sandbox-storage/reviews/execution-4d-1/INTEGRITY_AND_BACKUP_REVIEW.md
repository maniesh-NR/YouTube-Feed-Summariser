# Integrity, Backup & Publication Inventory (`Execution 4D-1`)

## 1. Existing Sandbox Backup Inventory (`sandbox-storage/backups/`)

Audited directly against `sandbox-storage/backups/index.json` and filesystem sizes (`Pre-4D-1` state after `snap-20261215-162632-pre-4d-1`):
- **Retained Archive Count:** **`30`** `.tar.gz` archives (exact cap `maxRetainedSnapshots: 30` in `sandbox-storage/memory/workflow-policy.json:9`).
- **Aggregate Size:** **`408,992,736` bytes (`390.05 MiB`)** across the `30` retained archives (~`391M` on disk including `index.json` + `latest.json`).
- **Size Range:** Min `10,947,007` bytes (`10.44 MiB`, `snap-20261127-101017-prompt-end.tar.gz`) to Max `15,865,989` bytes (`15.13 MiB`, `snap-20261215-162632-pre-4d-1.tar.gz`).
- **Oldest Retained:** `snap-20261127-101017-prompt-end` (note: creating `pre-4d-1` rotated out `snap-20261126-112621-prompt-end` under FIFO cap 30; creating final `prompt-end-4d-1` will naturally rotate out `snap-20261127-101017-prompt-end` per existing policy—do NOT manually delete any historical archive).

### Recovery vs. Historical Evidence Role
- **Required for Immediate Local Rollback / Baseline Recovery:**
  - `snap-20261214-201004-prompt-end-4c-3` (4C-3 closeout baseline: `248` files, `15,621,381` bytes, `a2838913...`)
  - `snap-20261215-162632-pre-4d-1` (Pre-4D-1 baseline: `252` files, `15,865,989` bytes, `4dfd2989...`)
  - `snap-20261215-*-prompt-end-4d-1` (Final 4D-1 deliverable checkpoint once created)
- **Historical Execution Boundary Checkpoints (`4A-R2`..`4C-3` milestone & prompt-end archives):** Preserve milestone provenance across sandboxes where `.git` was absent.
- **Earlier Stage 1–3E Snapshots (`snap-20261127-*` .. `snap-20261208-*`):** Historical development snapshots already superseded on remote `3E` (`96d7d9d6`) and subsequent checkpoints; retained up to policy cap `30`.

---

## 2. Integrity Verification Dimensions (Strict Distinction)

| Dimension | What It Proves | What It Does **NOT** Prove |
|---|---|---|
| **Archive Checksum (`sha256File`)** | Exact bit-for-bit integrity of the `.tar.gz` bytes matching `index.json`. | Does not prove the archive survived outside this sandbox or matches current live edits. |
| **Archive Content Verification (`tar -tzf` + readback extract)** | Archive decompresses cleanly and member count matches `fileCount`. | Does not prove off-box availability or runtime correctness without tests. |
| **Manifest Completeness (`index.json` + `latest.json` + `state.json`)** | Checksum, `workspaceDigest`, file count, byte size, and stage metadata match across ledger files. | Must account for `sandbox-backup.mjs` post-tar metadata ordering (see §3). |
| **Current Workspace Comparison (`--diff latest`)** | Identifies added, modified, removed files and line deltas vs a verified archive. | Raw diff flags expected generated files if not documented. |
| **Recovery Testing (`--restore --dry-run` / temp extract)** | Proves selective file or snapshot extraction actually recreates identical SHA-256 bytes without path traversal (`validateSafeRelPath`). | Live overwrite must never discard newer verified work. |
| **Off-Box Durability** | **Zero** off-box durability currently exists: `.tar.gz` archives live inside the same container filesystem (`/app/applet/sandbox-storage/backups/`) and there is no remote push yet. | Local `--verify latest` never substitutes for GitHub publication or external backup storage. |

---

## 3. Legitimate Post-Backup Delta Quirk in `scripts/sandbox-backup.mjs`

Inspection of `scripts/sandbox-backup.mjs:469-543` reveals why `--diff latest` run *immediately* after `npm run backup` always reports `2` modified metadata files:
1. Lines `469–475`: `walkFiles()` + `tar -czf` snapshot `state.json` and `episodes.jsonl` **before** updating them.
2. Lines `512–542`: `sandbox-backup.mjs` then writes the new `lastBackup` record into `sandbox-storage/memory/state.json` and appends the `backup` entry to `sandbox-storage/memory/episodes.jsonl`.
- **Classification:** Expected, benign provenance metadata ordering (not corruption or tampering).
- **Candidate Identity Implication (`GOV-OBS-01`):** `computeSourceManifest()` MUST exclude `sandbox-storage/backups/**`, `node_modules/**`, `dist/**`, `.playwright-cli/**`, and volatile post-backup/verification report counters inside `state.json` / `episodes.jsonl` / `consensus-ledger.json` (or separate immutable source digest from mutable execution/backup ledgers) so verifying a snapshot or running the gate never invalidates its own source digest!

---

## 4. Publication Impact, GitHub Limits & Retention Strategy

- **GitHub Per-File Limit vs. Aggregate Bloat:** Every individual `.tar.gz` archive (`10.44 MiB`–`15.13 MiB`) is well below GitHub's `100 MiB` hard per-file block limit, **however**:
  - `.gitignore` currently does **not** ignore `sandbox-storage/backups/` or `*.tar.gz`.
  - Pushing `30` binary `.tar.gz` archives to `main` would add **~390 MiB** immediately to Git object history (plus `~15 MiB` per future prompt-end snapshot), degrading `git clone`, CI checkout times, and GitHub's `<1 GiB` recommended repository health threshold within ~40 additional snapshots.
- **CI Non-Reliance Rule:** GitHub Actions CI (`.github/workflows/ci.yml`) runs `contents: read` on checked-out source and **MUST NOT** depend on `sandbox-storage/backups/*.tar.gz` or local snapshot existence. Instead, CI validates tracked source, lockfile, version consistency, tests, and execution manifests, while local sandbox verification optionally validates backup index integrity when archives exist.
- **Credential & Private Artifact Hygiene Check (`AIza...` Scan):**
  - Scanned all workspace files outside `node_modules/`, `dist/`, `sandbox-storage/backups/`, and `.git/`.
  - **Zero** real owner Gemini API keys exist anywhere in source, scripts, governance ledgers, or tests (all `AIza*` strings in tests are synthetic placeholders like `AIzaTest...` / `AIzaSyDummy...`).
  - **Actionable Publication Note:** Legacy pasted media attachments in `public/assets/aistudio/Paste_October_29__2026_-_5_52PM_e9396afe`, `Paste_November_03__2026_-_6_43PM_ba4065ed`, and `Paste_November_04__2026_-_8_28PM_04533bdb` contain raw pasted YouTube HTML snapshots including `USER_ACCOUNT_NAME` (`Maniesh Ramanayake`) and YouTube's public web-client `INNERTUBE_API_KEY` / `LINK_API_KEY` / `VOZ_API_KEY` config strings, plus `.tempmediaStorage/` & `.aistudio/artifacts/` transient files. Owner should review `.gitignore` / publication scope for `sandbox-storage/backups/*.tar.gz` and transient paste/media attachments before final public GitHub publication (preserved untouched during `4D-1` per policy).
- **Recommended Long-Term Retention Policy (Requires Explicit Owner Approval Beyond 4D-1):** Keep lightweight JSON metadata (`index.json`, `latest.json`, `state.json`, `reviews/*`) in Git, ignore/exclude `sandbox-storage/backups/*.tar.gz` from Git history via `.gitignore` + release/off-box artifact storage after Git history begins, and retain only key milestone archives off-box once published to GitHub.
