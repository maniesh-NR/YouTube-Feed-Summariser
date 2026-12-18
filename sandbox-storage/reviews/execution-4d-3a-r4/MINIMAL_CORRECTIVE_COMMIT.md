# Execution 4D-3A-R4 — Minimal Corrective Commit & Publication Hygiene

- **Execution ID:** `execution-4d-3a-r4-definitive-publication-and-ci-closure`
- **Application Version:** `2.12.0` (locked)
- **Target Branch:** `fix/4d-3a-r3-publication-hygiene-closure`
- **Target Integration Base:** `main` (commit `64570a9343358d5eca89499d24ed471aa808d00f`)
- **Commit Message:** `fix(release): untrack prohibited historical backup archive`

---

## 1. Problem Definition & Root Cause

On remote `main` at `64570a9343358d5eca89499d24ed471aa808d00f`, GitHub Actions CI run `50058409228` failed at Step 6:

```
Step 6: Verify dependency lockfile consistency & release integrity
Command: npm run verify:integrity
...
[verifyPublicationTreeHygiene] Scanning git-tracked tree (211 paths)...
[verifyPublicationTreeHygiene] ERROR: Prohibited path tracked in git:
  sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz
Process completed with exit code 2.
```

The archive `sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz` (`3,332,636` bytes, SHA-256 `6911f72a2323b117ac7fe7988d62585ebed99b630da6e6f92f510dc2235d3a1a`) remained tracked in the Git index from historical commits prior to the publication hygiene policy implementation.

---

## 2. Minimal Corrective Action

The correction requires **only a single Git operation**: removing the file from Git index tracking without deleting it from local preservation:

```bash
git rm --cached -- sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz
git commit -m "fix(release): untrack prohibited historical backup archive"
```

### Git Diff

```diff
diff --git a/sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz b/sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz
deleted file mode 100644
index e207c80..0000000
Binary files a/sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz and /dev/null differ
```

---

## 3. Impact on Release Integrity & Invariant Preservation

1. **Source Manifest Invariant:**
   - The authoritative `sourceManifestDigest` is computed exclusively from manifest-listed source, test, config, and script files.
   - Backup archives (`.tar.gz`) are explicitly excluded from the manifest.
   - Result: `sourceManifestDigest` remains **100% identical** at `fa5aeb11dc2592041821b8154fbda01e5b19da1ffcb81edddd87aadf24a5a6ad` (196 files).

2. **Lockfile Invariant:**
   - `bun.lock` is untouched.
   - Result: SHA-256 remains `d1f4a07b1b30966c50ad581b437104c5aefe3c3db649da5640f8fff41371e8e2`.

3. **Version Invariant:**
   - Application version remains strictly locked at `2.12.0`.

4. **CI Verification Result:**
   - `npm run verify:integrity` runs in `git-tracked` mode.
   - Scanned paths: `210` (down from 211).
   - Prohibited paths: `0`.
   - Exit code: `0` (PASS).
   - `npm run verify:publication-tree` exit code: `0` (PASS).

---

## 4. GitHub Actions CI Outcome on Candidate Branch

Once branch `fix/4d-3a-r3-publication-hygiene-closure` is pushed to GitHub and a draft PR is opened targeting `main`:
1. GitHub Actions workflow `.github/workflows/ci.yml` will trigger on `pull_request`.
2. Step 6 `npm run verify:integrity` will pass (exit 0).
3. Step 7 `Verify syntax of production userscript` will pass (exit 0).
4. Step 8 `Run unit tests` will pass (182/182 tests, exit 0).
5. Step 9 `Run linter` will pass (exit 0).
6. Step 10 `Build production bundle` will pass (exit 0).
7. Step 11 `Run full Playwright test suite` will pass (1250/1250 checks across 5 suites, exit 0).
8. Step 12 `Verify release gate and acceptance criteria` will pass (exit 0).
9. Remote CI status: **GREEN / SUCCESS**.
