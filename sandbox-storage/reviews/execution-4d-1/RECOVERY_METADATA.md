# Execution 4D-1 — Recovery & Candidate Identity Metadata

- **Execution ID:** `execution-4d-1-release-engineering-and-governance`
- **Authoritative Version:** `2.12.0`
- **Exclusion Note:** Listed in `MANIFEST_EXCLUSION_PATTERNS` so recording final snapshot metadata does not invalidate the recorded `sourceManifestDigest`.

---

## 1. Final Verified Local Prompt-End Snapshot (`prompt-end-4d-1`)

- **Snapshot ID:** `snap-20261215-165503-prompt-end-4d-1`
- **Archive Path:** `sandbox-storage/backups/snap-20261215-165503-prompt-end-4d-1.tar.gz`
- **File Count:** `274` (`archivedEntryCount: 274`)
- **Archive Size:** `15,929,992` bytes
- **Archive SHA-256:** `f012baa512cf172257e13ab88e4ee846e4cf5a479dbfd015bc37103f282cf575`
- **Workspace Digest (`sandbox-backup.mjs`):** `7d8511d94bc6961e76062fd2ed34420eaa9dd18f54f900556a93feeb2e5616a8`
- **Verification:** `npm run backup:verify` -> `verified: true`
- **Retention Ledger (`index.json`):** `30` retained `.tar.gz` archives (`413,975,721` bytes / `394.80 MiB`; oldest retained: `snap-20261129-083612-prompt-end`).

## 2. Prior Local Recovery Checkpoints

- **Pre-4D-1 Checkpoint:** `snap-20261215-162632-pre-4d-1` (`252` files, `15,865,989` bytes, SHA-256 `4dfd2989f8105e7b1a070b9715341882c8bb28d6c9fc72381233f36d496fe7d1`)
- **Adopted 4C-3 Closeout Baseline:** `snap-20261214-201004-prompt-end-4c-3` (`248` files, `15,621,381` bytes, SHA-256 `a2838913c726deea1d935f598ad7decb3a394f2a275b88d5a1e2ee945e1e225c`)

## 3. Bound Candidate Source Identity (`GOV-OBS-01`)

- **`sourceManifestDigest`:** `141fbacd29861062d0311c090dbe7c4cdf127c84c2062921f3fc0dcf49b798cb` (`140` tracked manifest files)
- **`lockfileSha256` (`bun.lock`):** `281400e90649b6f7d2f8b192b048f8e6bd621005d5f03d95d0b3e98f6ec7e660`
- **Historical Remote Baseline:** `96d7d9d656e093f5e921202d89164b4861def19a` (`execution-3e-tts-findings`, GH Actions run `48043809781`)
- **Local Git Status:** `.git` absent (`gitRepositoryPresent: false`); `publicationStatus: "publication-pending"`.

## 4. Rollback & Restore Command Reference

```bash
# Inspect verified snapshot inventory & latest archive checksum
npm run backup:verify

# Dry-run workspace restoration against prompt-end-4d-1
node scripts/sandbox-backup.mjs --restore=snap-20261215-165503-prompt-end-4d-1 --dry-run

# Verify recorded consensus evidence matches live tracked source
npm run verify:integrity -- --verify-recorded=execution-4d-1-release-engineering-and-governance
```
