# Execution 4D-2 — Sanitized Attachment Inventory

- **Quarantine Location:** `sandbox-storage/quarantine/aistudio-attachments/` *(excluded from `.gitignore`, backups, `collectManifestFiles()`, and public publication)*
- **Original Location Removed:** `public/assets/aistudio/` *(0 files remaining)*
- **Total Quarantined Files:** `12` (`8,210,130` bytes / `~7.83 MiB`)

| # | Filename | Bytes | Lines | Content Classification | Account / Web-Client Fields Detected (No Raw Values Printed) | Disposition |
|---|---|---|---|---|---|---|
| 1 | `Paste_October_26__2026_-_8_32AM_f3f27ec4` | 44,610 | 244 | Partial YouTube page DOM excerpt | `hasYtKeys: true` (`0` `AIza*`, `0` account names, `0` cookies) | Quarantined; excluded from repo |
| 2 | `Paste_October_26__2026_-_8_12PM_2c17fd44` | 473,195 | 4,440 | YouTube feed HTML capture | `hasYtKeys: true` (`0` `AIza*`, `0` account names, `0` cookies) | Quarantined; excluded from repo |
| 3 | `Paste_October_28__2026_-_3_03PM_bb4eb4eb` | 66,366 | 1,220 | Instruction / design text snippet | None (`0` keys, `0` cookies, `0` account fields) | Quarantined; excluded from repo |
| 4 | `Paste_October_29__2026_-_5_52PM_e9396afe` | 53,986 | 922 | YouTube DOM snippet | `1` public web-client `AIza*` match; `0` account names, `0` cookies | Quarantined; excluded from repo |
| 5 | `Paste_November_03__2026_-_6_43PM_ba4065ed` | 3,263,813 | 3,586 | Full authenticated YouTube HTML snapshot | `hasUserAccount: true`, `hasYtKeys: true`, `18` `AIza*` YouTube web-client matches (`0` cookies) | Quarantined; excluded; owner Git-history review flagged |
| 6 | `Paste_November_04__2026_-_8_28PM_04533bdb` | 3,255,714 | 2,361 | Full authenticated YouTube HTML snapshot | `hasUserAccount: true`, `hasYtKeys: true`, `18` `AIza*` YouTube web-client matches (`0` cookies) | Quarantined; excluded; owner Git-history review flagged |
| 7 | `Paste_November_04__2026_-_8_33PM_e4d62a20` | 487,585 | 852 | UI/prompt text capture | None detected (`0` keys, `0` account names, `0` cookies) | Quarantined; excluded from repo |
| 8 | `Paste_November_04__2026_-_8_35PM_d0e44ab0` | 460,361 | 759 | UI/prompt text capture | None detected (`0` keys, `0` account names, `0` cookies) | Quarantined; excluded from repo |
| 9 | `update_memory_fc1c8389.py` | 2,533 | 68 | Historical Python upload helper (redundant to `/update_memory.py`) | None detected | Quarantined; excluded from repo |
| 10 | `Paste_December_14__2026_-_10_42AM_8e7fec8c` | 35,125 | 1,140 | Execution 4A/4D instruction prompt text | None detected | Quarantined; excluded from repo |
| 11 | `Paste_December_15__2026_-_10_53PM_7a7e043f` | 31,449 | 965 | Execution 4D-1 instruction prompt text | None detected | Quarantined; excluded from repo |
| 12 | `Paste_December_16__2026_-_7_20PM_288ba462` | 33,601 | 1,072 | Execution 4D-2 instruction prompt text | None detected | Quarantined; excluded from repo |

- **Synthetic Replacement Needed?** **No.** None of the 12 attachments are imported by runtime or tests (`harness.js` & `fixtures/` use minimal synthetic DOM fixtures).
