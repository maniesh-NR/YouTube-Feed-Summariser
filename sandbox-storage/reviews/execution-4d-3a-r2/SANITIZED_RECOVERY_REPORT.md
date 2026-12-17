# Execution 4D-3A-R2 — Sanitized Historical Recovery Report (Workstreams A & B)

**Zero Secrets Policy:** All raw tokens, query-parameterized URLs, session fields, DOM captures, and account identifiers remain strictly isolated inside `.gitignore`d quarantine (`sandbox-storage/quarantine/recovered-history/`). None appear in this report.

---

## 1. Recovery Scope & Integrity Totals

Using read-only Git cloning of remote `https://github.com/maniesh-NR/YouTube-Feed-Summariser` (`27` commits reachable up to `f814b1621b126715ae4ad055b18f4ae393fbcc60`) prior to any cleanup:

1. **Full Pre-Cleanup Git Bundle (`repo-history-pre-cleanup.bundle`)**
   - **Size:** `426,039,661` bytes (`406.3 MiB`)
   - **SHA-256:** `19e1beaf736342ef9a8c8be50ba351b6018bff0d5f4ec864bb711d4c1c10e2ac`
   - **Verification:** Passed `git bundle verify` inside a clean bare repository (`exit 0`, `8` bundle refs, `27` reachable commits, `63` distinct `.tar.gz` Git blobs preserved offline prior to any rewrite).

2. **Historical Backup Archives (`25 / 30` Recovered)**
   - **Recovered & SHA-256 Verified:** `25` archives totaling `347,810,462` bytes (sourced from pre-cleanup Git commit `3c3440ae3b66061230cbf31479a3a353285fa2fc`), with `0` unsafe/path-traversal tar members detected across all `25` archives.
   - **Unavailable (`5 / 30`):** `5` archives (`49,966,051` bytes) created locally after `3c3440ae` during `4D-1` / `4D-2` before the previous sandbox reset:
     - `snap-20261215-162632-pre-4d-1` (`15,865,989` B)
     - `snap-20261215-165503-prompt-end-4d-1` (`15,929,992` B)
     - `snap-20261216-125257-pre-4d-2` (`15,942,350` B)
     - `snap-20261216-133413-prompt-end` (`1,108,045` B)
     - `snap-20261216-135044-prompt-end-4d-2` (`1,119,675` B)
     These were excluded from publication and never pushed to GitHub; unless present on the owner's workstation/cloud storage, they cannot be reconstructed inside the container.

3. **Quarantined AI Studio Attachments (`10 / 12` Recovered)**
   - **Recovered & SHA-256 Verified:** `10` attachments totaling `8,143,288` bytes extracted from pre-cleanup Git blob objects and verified against expected SHA-256 digests.
   - **Unavailable (`2 / 12`):** `Paste_December_15__2026_-_10_53PM_7a7e043f` (`31,449` B) and `Paste_December_16__2026_-_7_20PM_288ba462` (`33,601` B) — both classified as non-secret `prompt-specification` captures whose prompt text was preserved in conversation history while the original raw binary files were lost during sandbox reset.
   - **Manifest Accounting Note:** The earlier `PRIVATE_QUARANTINE_MANIFEST.json` header recorded `totalBytes = 8,210,130`, whereas summing the 12 individual entry sizes equals `8,208,338` (`1,792`-byte discrepancy documented transparently).

---

## 2. Sanitized Forensic Findings Summary (Drives `4D-3C` Decision Brief)

- **Owner Gemini Keys (`generativelanguage.googleapis.com`):** **`0` found** across all `10` recovered attachments and source history.
- **Authenticated YouTube DOM / Session Captures (`2` files):** `Paste_November_03__2026_-_6_43PM_ba4065ed` and `Paste_November_04__2026_-_8_28PM_04533bdb` contain full authenticated YouTube HTML captures including private session identifiers (`USER_ACCOUNT_NAME`, `DATASYNC_ID`, `DELEGATED_SESSION_ID`) plus `18` embedded public YouTube web-client `INNERTUBE_API_KEY` values (`5` distinct public client key tokens).
- **Direct Data API v3 Query Capture (`1` file):** `Paste_October_29__2026_-_5_52PM_e9396afe` contains `1` direct `youtube/v3/videos?...` URL carrying an API query key parameter. Because this key was exposed in public Git history (`<= 3c3440ae`), the owner should inspect its GCP project origin and revoke/restrict it immediately if owner-provisioned.
- **Sanitized Workspace Verification:** `npm run verify:publication-tree` confirmed `0` secret patterns and `0` legacy `public/assets/aistudio/` files remain anywhere in publishable source or `sandbox-storage/reviews/**`.
