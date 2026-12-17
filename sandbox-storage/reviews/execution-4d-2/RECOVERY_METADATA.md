# Execution 4D-2 — Recovery Metadata (`Section 30`)

- **Execution ID:** `execution-4d-2-compatibility-and-publication-hygiene`
- **Repository / Branch / Version:** `maniesh-NR/YouTube-Feed-Summariser` / `main` / `2.12.0`
- **Historical Git Baseline Commit (remote):** `96d7d9d656e093f5e921202d89164b4861def19a`
- **Manifest Exclusion Note:** This file (`**/RECOVERY_METADATA.md`) and `**/PUBLICATION_MANIFEST.json` are excluded from `sourceManifestDigest` so recording post-backup digests preserves `staleEvidence: false`.

---

## 1. Authoritative Final Checkpoint & Identity Digests

- **Final Prompt-End Snapshot ID:** `snap-20261216-135044-prompt-end-4d-2`
- **Archive Path:** `sandbox-storage/backups/snap-20261216-135044-prompt-end-4d-2.tar.gz`
- **Archived File Count:** `169` (`archivedEntryCount: 169`)
- **Archive Size:** `1,119,675` bytes (`~1.07 MiB`, post-quarantine; private uploads no longer embedded in new archives)
- **Archive SHA-256:** `69f10c4dd2a37c46d1be61824ea867ca4360e8e16271954b046d235c24dfc360`
- **Backup Workspace Digest (`sandbox-backup.mjs`):** `f852287d51f87785f0e60cd9db199d58781c592bb9b7c71`
- **Candidate Source Manifest Digest (`release-integrity.mjs`):** `981fc44298e23b123f27b73a24f86f4d73431195b5b434a27e3c9bf9d8523f85` (`162` publishable manifest files)
- **Dependency Lockfile (`bun.lock`) SHA-256:** `6757d8c30bded2aa714d1de35e813c004ee17f5589d8261da6eda11bee6fae7f`

### Prior Anchors Preserved
- **Pre-`4D-2` Anchor (`snap-20261216-125257-pre-4d-2`):** `277` files, `15,942,350` bytes, archive SHA-256 `fd8dbfb8ffc9fce7835c21e356ce8a1cb6fb0ff8c27f0a5cf8e038a9ca992715`, workspace digest `093fc7ac59b9f508697fa251e7ee82e04dca79111eb95bc964476d741e9de712`.
- **`4D-1` Closeout Anchor (`snap-20261215-165503-prompt-end-4d-1`):** `274` files, `15,929,992` bytes, archive SHA-256 `f012baa512cf172257e13ab88e4ee846e4cf5a479dbfd015bc37103f282cf575`, `sourceManifestDigest` `141fbacd29861062d0311c090dbe7c4cdf127c84c2062921f3fc0dcf49b798cb` (`140` files), `bun.lock` SHA-256 `281400e90649b6f7d2f8b192b048f8e6bd621005d5f03d95d0b3e98f6ec7e660`.
- **Total Retained Private Backup Tarballs:** `30` files under `sandbox-storage/backups/` totaling `397,776,513` bytes (`~379.35 MiB`).
- **Private Quarantined Legacy Uploads:** `12` files (`8,210,130` bytes) preserved verbatim under `sandbox-storage/quarantine/aistudio-attachments/` and indexed in `PRIVATE_QUARANTINE_MANIFEST.json`.

---

## 2. Recovery & Selective Export Procedures

1. **Verify Checkpoint Integrity in Sandbox:**
   ```bash
   npm run backup:verify
   npm run verify:integrity -- --verify-recorded=execution-4d-2-compatibility-and-publication-hygiene --require-archives
   ```
2. **Inspect Snapshot Diff or Dry-Run File Restore:**
   ```bash
   node scripts/sandbox-backup.mjs --diff=snap-20261216-125257-pre-4d-2
   node scripts/sandbox-backup.mjs --restore=snap-20261216-135044-prompt-end-4d-2 --file=package.json --dry-run
   ```
3. **Full Recovery from Prompt-End Archive:**
   - Extract `sandbox-storage/backups/snap-20261216-135044-prompt-end-4d-2.tar.gz` after verifying SHA-256 `69f10c4dd2a37c46d1be61824ea867ca4360e8e16271954b046d235c24dfc360`, then run `bun install --frozen-lockfile`.
4. **Private Durable Off-Box Storage Warning:**
   - Move/copy `sandbox-storage/backups/*.tar.gz` and `sandbox-storage/quarantine/` to durable private external storage before publishing `/app/applet` or purging sandbox state. Never push `.tar.gz` archives or `quarantine/` to GitHub.
