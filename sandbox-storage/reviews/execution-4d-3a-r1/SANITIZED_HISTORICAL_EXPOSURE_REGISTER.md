# Execution 4D-3A-R1 — Sanitized Historical Exposure Register (Workstream E)

- **Scope:** Read-only private forensic analysis of remote `maniesh-NR/YouTube-Feed-Summariser` (`main` `HEAD` `fcecd4b6914546cf94cd0b2fc0d2cc06cd4d5081`) conducted in an ephemeral `/tmp` workspace (removed immediately after inspection).
- **Zero Raw Secret Disclosure:** No raw API keys, session tokens, cookies, email addresses, or HTML DOM dumps are recorded in this register.

---

## 1. Tracked Archive at `HEAD`: `sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz`

- **Status on `main` `HEAD`:** Tracked blob `bcfb4e24751e27dd3d9e2b4830291112d093d97f`
- **Size / SHA-256:** `3,332,636` bytes / `6911f72a2323b117ac7fe7988d62585ebed99b630da6e6f92f510dc2235d3a1a`
- **Last Modified Commit:** `bc30c675f876e69871b3dfbcb0ea15df6e2dfa31` (`2026-11-25T16:25:16+06:30`)
- **Archive Contents (`57` total entries):** `36` source files, `12` `.aistudio/` images, `8` `public/assets/aistudio/` attachment captures, `1` `.env.example`

### Sanitized Secret & Session Exposure Inside Tracked Archive

| Archived Entry Path | Size (Bytes) | Finding Summary (Redacted) |
|---|---:|---|
| `public/assets/aistudio/Paste_November_03__2026_-_6_43PM_ba4065ed` | 3,263,813 | `18` non-synthetic Google API key strings (`AIzaSy... [REDACTED]`) + authenticated YouTube session configuration fields (`USER_ACCOUNT_NAME`, `DATASYNC_ID`, `DELEGATED_SESSION_ID`) and session cookie markers |
| `public/assets/aistudio/Paste_November_04__2026_-_8_28PM_04533bdb` | 3,255,714 | `18` non-synthetic Google API key strings (`AIzaSy... [REDACTED]`) + authenticated YouTube session configuration fields (`USER_ACCOUNT_NAME`, `DATASYNC_ID`, `DELEGATED_SESSION_ID`) and session cookie markers |
| `public/assets/aistudio/Paste_October_29__2026_-_5_52PM_e9396afe` | 53,986 | `1` non-synthetic Google API key string (`AIzaSy... [REDACTED]`) |

---

## 2. Full Git History Exposure Inventory (`26` Total Commits)

- **Commits touching prohibited artifact paths directly in diffs:** `14` commits (with historical trees retaining `.tar.gz` or attachment artifacts across `25` of `26` commits prior to forward cleanup).
- **Unique `.tar.gz` backup paths in history:** `53` paths.
- **Unique `public/assets/aistudio/` paths in history:** `10` paths.

---

## 3. Owner Remediation & Key Rotation Runbook (Not Executed by Agent)

Because `4D-3A-R1` prohibits rewriting GitHub history or mutating remote branches autonomously, the repository owner should complete **both** steps below before declaring full remote remediation:

1. **Key & Session Hygiene (Urgent):**
   - Revoke / rotate any active Google API keys embedded in the November 3–4 / October 29 YouTube page captures and revoke/sign out any persistent Google/YouTube browser sessions associated with those historical captures.
   - *(Note: The October/November YouTube `INNERTUBE_API_KEY` values in public watch HTML are typically Google/YouTube public web client keys, whereas any personal Gemini keys or authenticated cookies/DATASYNC/delegated-session identifiers in those captures warrant immediate rotation/sign-out verification.)*

2. **GitHub Tree & History Cleanup:**
   - **Forward push (`HEAD` cleanup):** Sync the sanitized `4D-3A-R1` workspace and remove `sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz` from `main` via `git rm --cached` + commit so `npm run verify:publication-tree` passes on `main`.
   - **History rewrite (recommended to purge historical blobs):** Coordinate an intentional rewrite using `git-filter-repo` (never uncoordinated force-push):
     ```bash
     git filter-repo --invert-paths \
       --path-glob 'sandbox-storage/backups/*.tar.gz' \
       --path 'public/assets/aistudio' \
       --path '.aistudio'
     ```
   - After force-pushing the rewritten branch under coordination with collaborators, contact GitHub Support if cached commits/PR diffs still serve historical blobs.
