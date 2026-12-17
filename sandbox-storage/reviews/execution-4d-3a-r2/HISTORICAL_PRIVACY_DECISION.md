# Execution 4D-3C Decision Brief — Historical Privacy & Public Git History Cleanup

**Important Scope Rule:** Per Execution `4D-3A-R2`, **public Git history was NOT rewritten automatically**. A complete pre-cleanup Git bundle (`repo-history-pre-cleanup.bundle`, `426,039,661` B, SHA-256 `19e1beaf736342ef9a8c8be50ba351b6018bff0d5f4ec864bb711d4c1c10e2ac`) is already preserved offline in quarantine so the owner can execute either option safely without data loss.

---

## 1. Exact Exposure Inventory Recovered From Git History (`<= 3c3440ae`)

1. **Historical Backup Archives (`30` historical snapshots referenced; `25` recovered from bundle + current `snap-20261115...tar.gz` on `main`):**
   - `3,332,636`–`15.6 MB` gzipped tarballs bloating `main` clone size to `~426 MB` (`63` `.tar.gz` Git blobs across reachable history).
   - Earlier snapshots contain nested source/attachment captures prior to quarantine separation.
2. **Quarantined AI Studio Attachments Present in Older Git Commits (`10` recovered blobs under old `public/assets/aistudio/`):**
   - **`0` Owner Gemini API Keys (`generativelanguage.googleapis.com`):** None found in recovered attachments or source history.
   - **Authenticated YouTube DOM Captures (`2` files):** `Paste_November_03__2026_-_6_43PM_ba4065ed` and `Paste_November_04__2026_-_8_28PM_04533bdb` embed authenticated YouTube session/account metadata (`USER_ACCOUNT_NAME`, `DATASYNC_ID`, `DELEGATED_SESSION_ID`) plus `18` standard public YouTube web-client `INNERTUBE_API_KEY` client strings (`5` unique public web client keys).
   - **Credentialed Data API v3 Query Capture (`1` file):** `Paste_October_29__2026_-_5_52PM_e9396afe` contains `1` direct `youtube/v3/videos?...` URL carrying a query-parameterized API key. If that key belongs to an owner Google Cloud project, it must be **treated as publicly compromised** because it existed in public Git history.

---

## 2. Immediate Owner Key Hygiene Checklist

1. **GCP Console Check & Rotation:** Check Google Cloud Credentials for the project associated with the `Paste_October_29` YouTube Data API v3 URL; if owner-owned, **revoke/rotate that key immediately** and apply strict API + referrer/bundle restrictions on its replacement.
2. **Google / YouTube Session Hygiene:** Although raw cookie jars were absent from scanned patterns, the November 3 & 4 DOM captures contain `DATASYNC_ID`, `DELEGATED_SESSION_ID`, and `USER_ACCOUNT_NAME`. Reviewing Google Account active sessions / password security is good defense-in-depth, and purging those two commits from public history eliminates ongoing scraping exposure.
3. **Standard YouTube Public Web Client Keys:** The `INNERTUBE_API_KEY` client strings are standard public YouTube frontend identifiers shipped in every YouTube page load, not personal Gemini credentials; they still merit exclusion solely via removing those legacy DOM captures from public history.

---

## 3. Two Repository Remediation Options (Owner Decision Required)

| Dimension | Option A: Clean `git-filter-repo` History Rewrite on Existing Repo | Option B: Retire/Private-Archive Current Repo + Fresh Single-Commit Public Repo |
|---|---|---|
| **GitHub URL / Stars / Issues Preservation** | Keeps `maniesh-NR/YouTube-Feed-Summariser` slug and existing PR/Issue numbers | Requires new repo or deleting/recreating repo; breaks old clone/star links |
| **Clone Size Reduction** | Shrinks repo from `~426 MB` to `< 3 MB` once GC finishes | Guaranteed `< 3 MB` clean history from commit 1 |
| **Residual Cache Risk on GitHub** | Old commit SHAs may persist in forks, PR refs, or GitHub blob cache until GitHub Support purges views | Old public repo deleted/made private; zero fork-pull risk from fresh repo |
| **Reversibility** | Fully reversible locally via quarantined `repo-history-pre-cleanup.bundle` | Fully reversible via bundle; requires updating remote URL |
| **Operational Effort** | Medium (`git filter-repo` + force-push `main` + file GitHub Support cache purge ticket) | Low (push sanitized export tree to fresh clean `main`, archive/delete legacy repo) |

---

## 4. Safe Execution Runbook If Selecting Option A (`git-filter-repo`)

1. Confirm `repo-history-pre-cleanup.bundle` (`426,039,661` B, SHA-256 `19e1beaf...c10e2ac`) is stored off-box outside the working clone.
2. Install `git-filter-repo`, clone a **fresh mirror** into a temporary path, and run:
   ```powershell
   git clone --mirror https://github.com/maniesh-NR/YouTube-Feed-Summariser.git yfs-mirror.git
   cd yfs-mirror.git
   git filter-repo --force --invert-paths `
     --path-glob 'sandbox-storage/backups/*.tar.gz' `
     --path-glob 'public/assets/aistudio/*' `
     --path-glob 'sandbox-storage/quarantine/*'
   ```
3. Inspect `git count-objects -vH` and run `npm run verify:publication-tree` on a checked-out copy to verify `0` `.tar.gz` and `0` `Paste_*` blobs remain in history.
4.Coordinate any maintainers/forks, force-push cleaned `main` (`git push --force origin main`), invalidate local shallow clones (`git fetch --all --prune`), and submit a **GitHub Support Sensitive Data Removal / Cache Purge** request listing the old commit SHAs (`<= f814b162`) and forks.
