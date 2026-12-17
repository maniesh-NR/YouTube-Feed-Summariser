# Execution 4D-3A-R1 — CI Failure Reproduction and Fix (`CI-OBS-01`)

- **Observed Remote Failure:** GitHub Actions run `49990356817` on commit `fcecd4b6914546cf94cd0b2fc0d2cc06cd4d5081` failed with `Unit tests: FAIL (170/171)` while `Syntax`, `Lint`, `Build`, and `Playwright E2E (1246/1246)` passed.

---

## 1. Root Cause Reproduction

Backup CLI Test `38` in `src/utils/userscript-helpers.test.ts` checked whether `sandbox-storage/backups/latest.json` existed in the repository root (`fs.existsSync(latestPath)`). When `latest.json` existed—as on the GitHub checkout where `latest.json` & `index.json` are tracked metadata while `*.tar.gz` archives are excluded from Git—Test `38` ran `node scripts/sandbox-backup.mjs --verify` against the live repository metadata without verifying whether the referenced `.tar.gz` archive existed. That threw:

```text
Archive missing: /.../sandbox-storage/backups/snap-20261216-135044-prompt-end-4d-2.tar.gz
```

Independently reproducing the remote layout (tracked `latest.json` + `index.json` with zero `.tar.gz` files present) before fixing Test `38` confirmed Test `38` alone accounted for the `170/171` CI failure (`100%` match).

---

## 2. Deterministic Remediation

1. **Test `38` Isolation (`src/utils/userscript-helpers.test.ts`):**
   - Refactored Test `38` so it **always** executes inside an isolated temporary workspace root (`fs.mkdtempSync(os.tmpdir())`) with `finally` cleanup, completely decoupled from whatever `sandbox-storage/backups/` metadata or tarballs exist in the checkout.
   - Exercises end-to-end backup creation, `index.json` & `latest.json` metadata persistence, `sha256` verification, snapshot-to-workspace diff (`--diff`), selective dry-run restoration (`--restore=... --dry-run`), missing archive error rejection, corrupted archive checksum rejection, and path-traversal restoration rejection.

2. **New `CI-OBS-01` Layout Regression Suite (`Test 132`):**
   - Explicitly tests all four workspace/checkout layouts in isolated temp roots:
     1. **No backup metadata** (`backups/` absent -> clean creation + verification pass).
     2. **Metadata present (`latest.json` + `index.json`), referenced `.tar.gz` archive absent** (exact remote GitHub checkout layout -> `--verify` returns nonzero exit + `"Archive missing"` diagnostic without corrupting metadata, and standalone creation/verification passes).
     3. **Metadata present with valid isolated archive** (checksum & entry-count verified).
     4. **Stale or malformed metadata** (`latest.json` pointing to corrupted JSON / missing fields -> deterministic rejection).
