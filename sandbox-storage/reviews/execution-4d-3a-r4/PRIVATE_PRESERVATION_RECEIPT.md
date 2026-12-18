# Execution 4D-3A-R4 — Private Preservation Receipt & Transfer Verification

- **Quarantine Location:** `sandbox-storage/quarantine/recovered-history/` (`.gitignore`d, excluded from public manifest and Git commits)
- **Zero Secrets Disclosure:** No API keys, credentials, tokens, cookies, or raw YouTube session payloads are included in public assets or repository commits.

---

## 1. Verified Inventory of Preserved Historical Materials

| Category | Artifact | Count | Total Bytes | Verification Method & Status |
|---|---|---:|---:|---|
| **Git History Bundle** | `repo-history-pre-cleanup.bundle` | 1 | `426,039,661` | SHA-256 `19e1beaf736342ef9a8c8be50ba351b6018bff0d5f4ec864bb711d4c1c10e2ac`<br>`git bundle verify` passed (exit 0, 8 refs, 27 commits, 63 tar blobs) |
| **Historical Backups** | `backups/snap-*.tar.gz` | 25 | `347,810,462` | `25 / 25` SHA-256 verified against `RECOVERY_SHA256SUMS.txt`<br>0 unsafe/path-traversal members |
| **Quarantined Attachments** | `attachments/*` | 10 | `8,143,288` | `10 / 10` SHA-256 verified against `RECOVERY_SHA256SUMS.txt` |
| **Checksum Manifest** | `RECOVERY_SHA256SUMS.txt` | 1 | — | Covers all `36` recovered files (exit 0) |
| **Provenance Ledger** | `RECOVERY_LEDGER_PRIVATE.json` | 1 | — | Detailed commit and blob provenance |
| **Candidate Patch** | `4d-3a-r3-untrack-and-hygiene.patch` | 1 | — | Clean patch against `64570a93` (`sandbox-storage/quarantine/recovered-history/`) |

---

## 2. Unavailable Historical Artifacts Accounting

- **Missing Backup Archives (`5 / 30`):** `49,966,051` bytes total
  - `snap-20261215-162632-pre-4d-1` (`15,865,989` B)
  - `snap-20261215-165503-prompt-end-4d-1` (`15,929,992` B)
  - `snap-20261216-125257-pre-4d-2` (`15,942,350` B)
  - `snap-20261216-133413-prompt-end` (`1,108,045` B)
  - `snap-20261216-135044-prompt-end-4d-2` (`1,119,675` B)
  *(Created locally during 4D-1/4D-2 after remote commit 3c3440ae and lost during prior sandbox reset; not in Git history.)*
- **Missing Quarantined Attachments (`2 / 12`):** `65,050` bytes total
  - `Paste_December_15__2026_-_10_53PM_7a7e043f` (`31,449` B)
  - `Paste_December_16__2026_-_7_20PM_288ba462` (`33,601` B)
  *(Prompt specifications; prompt text preserved in conversation logs.)*

---

## 3. Off-Box Preservation Procedure for Windows Host

1. Copy `sandbox-storage/quarantine/recovered-history/` and `sandbox-storage/backups/snap-*.tar.gz` to a secure private folder outside Git working trees (e.g., `C:\Users\<Owner>\Private-Preservation\`).
2. Verify all checksums at destination using PowerShell:
   ```powershell
   Get-Content .\RECOVERY_SHA256SUMS.txt | ForEach-Object {
     $expected, $file = $_ -split '\s+', 2
     $actual = (Get-FileHash -Algorithm SHA256 $file).Hash.ToLower()
     if ($actual -ne $expected) { throw "Mismatch on $file" }
   }
   Write-Host "All 36 files verified successfully."
   ```
3. Never stage or commit `sandbox-storage/quarantine/` or `.tar.gz` files into public Git branches.
