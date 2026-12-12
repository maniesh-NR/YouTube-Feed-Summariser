# Execution 4B-R2 Recovery & Publication Guide

## Current Workspace State

Execution 4B-R2 (`execution-4b-r2-local-baseline-and-security-remediation`) is **COMPLETE and LOCALLY VERIFIED** against local baseline checkpoint `snap-20261210-105451-prompt-end-4b-blocked-preflight` / `snap-20261210-141333-pre-4b-r2`.

- **Remote `main` on `maniesh-NR/YouTube-Feed-Summariser`:** Still at Execution 3E historical commit `96d7d9d656e093f5e921202d89164b4861def19a` (CI Run `#48043809781`).
- **Workspace Status:** Ready for publication via AI Studio's built-in GitHub integration; `EXECUTION 4B-R2 COMPLETE — LOCALLY VERIFIED — PUBLICATION PENDING`.
- **Application Version:** `2.12.0` (locked across `package.json`, `metadata.json`, `youtube-feed-summariser.user.js`).

---

## Mandatory Steps for Public Release Acceptance

1. **Publish Workspace via AI Studio GitHub Integration:**
   - Open AI Studio's built-in GitHub integration panel and push the complete local workspace to `maniesh-NR/YouTube-Feed-Summariser` (`main`).
   - Suggested commit message:
     `security: remediate H-01, H-02, M-01 and add WC-OBS-01 regression coverage (v2.12.0)`
2. **Confirm Remote GitHub Actions CI Run:**
   - Verify the remote `CI` workflow passes on the newly pushed commit SHA on `main`.
3. **Recovery from Local Checkpoints (if sandbox resets before GitHub push):**
   - Inspect available checkpoints: `npm run backup:list`
   - Verify archive integrity: `npm run backup:verify`
   - Restore selectively or completely: `node scripts/sandbox-backup.mjs --restore=latest`
