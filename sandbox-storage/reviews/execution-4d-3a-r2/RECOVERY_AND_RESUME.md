# Execution 4D-3A-R2 — Recovery & Resume Guide

Follow this sequence to resume cleanly after sandbox interruption or when continuing on Windows:

1. **Locate Authoritative Checkpoints & Quarantine:**
   - Pre-`4D-3A-R2` checkpoint: `sandbox-storage/backups/snap-20261217-103030-pre-4d-3a-r2.tar.gz` (SHA-256 `c9c6232c02dec4d906abbcde3a2b0f8ad14fb4f736ec4ebf6ca23f2008cf3f7b`)
   - Closeout `4D-3A-R2` checkpoint: see `sandbox-storage/backups/latest.json`
   - Offline Git history & recovered private archive vault: `sandbox-storage/quarantine/recovered-history/` (`repo-history-pre-cleanup.bundle`, `25` backups, `10` attachments, `RECOVERY_SHA256SUMS.txt`, `4d-3a-r2-candidate-changes.patch`)
2. **Verify Workspace State in `< 60s`:**
   ```bash
   bun install --frozen-lockfile
   bun audit --json
   npm run verify:integrity
   npm run verify:publication-tree
   npm run harness:status
   ```
3. **If Resuming to Finish GitHub Draft PR & Remote CI Closure on Windows:**
   - Paste **Part A** of `sandbox-storage/reviews/execution-4d-3a-r2/EXECUTION_4D_3B_OPENCODE_PROMPT.md` into OpenCode on your Windows laptop.
   - Verify SHA-256 checksums off-box using `RECOVERY_SHA256SUMS.txt`.
   - Clone `https://github.com/maniesh-NR/YouTube-Feed-Summariser`, branch `fix/4d-3a-r2-publication-and-dependency-security`, run `git rm --cached sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz`, apply `4d-3a-r2-candidate-changes.patch`, verify `verify:publication-tree` exits `0`, push, open draft PR, and wait for green Actions CI.
4. **If Resuming for `Execution 4D-3B` Host Browser Compatibility:**
   - Only begin after remote CI passes and `HISTORICAL_PRIVACY_DECISION.md` (`4D-3C`) API-key hygiene is addressed; execute **Part B** of `EXECUTION_4D_3B_OPENCODE_PROMPT.md`.
