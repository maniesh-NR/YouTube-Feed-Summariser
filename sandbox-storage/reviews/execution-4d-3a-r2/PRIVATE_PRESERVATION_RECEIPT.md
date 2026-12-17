# Execution 4D-3A-R2 — Private Preservation Receipt & Off-Box Transfer Procedure

**Preservation Boundary:** All recovered private artifacts remain strictly excluded from publishable manifests, sanitized exports, and Git commits.

---

## 1. Container Quarantine Inventory (`sandbox-storage/quarantine/recovered-history/`)

| Artifact / Group | Count | Total Bytes | Integrity Verification |
|---|---:|---:|---|
| `repo-history-pre-cleanup.bundle` | 1 | `426,039,661` | SHA-256 `19e1beaf...c10e2ac`, `git bundle verify` exit `0` |
| `backups/snap-*.tar.gz` | 25 | `347,810,462` | `25/25` SHA-256 exact match (`RECOVERY_SHA256SUMS.txt`), `0` unsafe members |
| `attachments/*` | 10 | `8,143,288` | `10/10` SHA-256 exact match (`RECOVERY_SHA256SUMS.txt`) |
| `RECOVERY_SHA256SUMS.txt` | 1 | — | Covers all `36` recovered files |
| `RECOVERY_LEDGER_PRIVATE.json` | 1 | — | Private provenance + bundle verification ledger |
| `4d-3a-r2-candidate-changes.patch` | 1 | Generated in Step 6 | Clean git patch against `f814b162` |

In addition, current workspace checkpoints under `sandbox-storage/backups/` remain `.gitignore`d locally:
- `snap-20261217-094526-pre-4d-3a-r1.tar.gz` (`1,134,087` B)
- `snap-20261217-101719-prompt-end-4d-3a-r1.tar.gz` (`1,163,983` B)
- `snap-20261217-103030-pre-4d-3a-r2.tar.gz` (`1,178,239` B, SHA-256 `c9c6232c02dec4d906abbcde3a2b0f8ad14fb4f736ec4ebf6ca23f2008cf3f7b`)
- Plus the `4D-3A-R2` closeout snapshot generated at prompt completion.

---

## 2. Explicit Off-Box Transfer & Owner Verification Procedure

Because the AI Studio container cannot write directly to the owner's Windows `Downloads/` directory or cloud vault, **`privateTransferStatus` remains `quarantine-recovery-verified-in-sandbox-off-box-download-pending`** until the owner completes these steps on Windows:

1. Download or copy out of the workspace:
   - `sandbox-storage/quarantine/recovered-history/` (contains the `426 MB` Git bundle, `25` recovered backups, `10` recovered attachments, `RECOVERY_SHA256SUMS.txt`, and `4d-3a-r2-candidate-changes.patch`).
   - Latest closeout snapshot from `sandbox-storage/backups/` (`snap-20261217-*-prompt-end-4d-3a-r2.tar.gz`).
2. Store outside Git working trees in restricted owner storage (e.g., `C:\Users\<Owner>\Private-Backups\YouTube-Feed-Summariser\`).
3. Verify every transferred file at destination in PowerShell:
   ```powershell
   Get-Content .\RECOVERY_SHA256SUMS.txt | ForEach-Object {
     $expected, $rel = $_ -split '\s+', 2
     $actual = (Get-FileHash -Algorithm SHA256 $rel).Hash.ToLower()
     if ($actual -ne $expected) { throw "Checksum mismatch: $rel" }
   }
   Write-Host "All 36 recovered private artifacts verified at off-box destination."
   ```
4. Never commit `sandbox-storage/quarantine/`, `sandbox-storage/backups/*.tar.gz`, or raw bundles into any public branch.
