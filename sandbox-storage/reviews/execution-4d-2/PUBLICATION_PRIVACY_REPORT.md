# Execution 4D-2 — Publication Privacy Assessment & Cleanup Report (`PUB-OBS-01`)

- **Execution ID:** `execution-4d-2-compatibility-and-publication-hygiene`
- **Version:** `2.12.0`
- **Policy:** Never print raw PII, raw HTML snapshots, authentication headers/cookies, non-synthetic API keys, or `$GEMINI_API_KEY` values.

---

## 1. Investigation of `public/assets/aistudio/` Legacy Attachments

Prior to `4D-2`, `/public/assets/aistudio/` contained `12` user-pasted AI Studio attachment files (`8,019` KiB total; `8,210,130` bytes) copied into Vite `public/` and historically eligible for `dist/assets/aistudio/` bundling:

- **Application Source References:** **Zero (`0`)** imports or references in `/youtube-feed-summariser.user.js`, `/src/**`, `/scripts/**`, or Playwright test runners (`/run_all_tests.js`, `/test_*.js`).
- **Sensitive Categories Identified (Redacted / Classified Without Exposing Secrets):**
  1. **Authenticated YouTube DOM Snapshots (`Paste_November_03__2026_-_6_43PM_ba4065ed`, `Paste_November_04__2026_-_8_28PM_04533bdb`):** Large (`~3.26 MB` each) raw pasted YouTube HTML captures containing account-identifying YouTube config fields (`USER_ACCOUNT_NAME`, `DATASYNC_ID`), session-adjacent client telemetry parameters, and `18` `AIza*` client key occurrences (YouTube web-client public keys such as `LINK_API_KEY`, `VOZ_API_KEY`, `INNERTUBE_API_KEY` mixed inside raw authenticated DOM config).
  2. **Early YouTube Feed HTML Snippets (`Paste_October_26__2026_-_8_12PM_2c17fd44`, `Paste_October_26__2026_-_8_32AM_f3f27ec4`, `Paste_October_29__2026_-_5_52PM_e9396afe`):** Contain `INNERTUBE_API_KEY` / YouTube client keys (`LINK_API_KEY` / `VOZ_API_KEY`) and `1` `AIza*` YouTube web-client key in `October_29`; zero `Cookie` / `SAPISID` / `SID` HTTP headers detected.
  3. **Instruction Briefs & Text Logs (`Paste_October_28__2026_-_3_03PM_bb4eb4eb`, `Paste_November_04__2026_-_8_33PM_e4d62a20`, `Paste_November_04__2026_-_8_35PM_d0e44ab0`, `Paste_December_14_*`, `Paste_December_15_*`, `Paste_December_16_*`, `update_memory_fc1c8389.py`):** Contain prompt briefs, CSS/UI excerpts, and helper scripts (`0` `AIza*`, `0` cookies, `0` account names).
- **Private Owner Gemini Keys / GitHub PATs / Private Keys:** **Zero (`0`)** detected anywhere in the 12 attachments, workspace source, `src/`, `dist/`, tests, scripts, or `sandbox-storage/reviews/`.

---

## 2. Quarantine & Workspace Scrub Results

1. **Private Preservation First:** Moved all `12` attachments verbatim (zero byte loss, SHA-256 verified) to `/sandbox-storage/quarantine/aistudio-attachments/`. Full file inventory, byte sizes, and SHA-256 hashes are recorded in `PRIVATE_QUARANTINE_MANIFEST.json` and summarized safely in `SANITIZED_ATTACHMENT_INVENTORY.md`.
2. **Removed from Publishable Directories:** Deleted `/public/assets/aistudio/` and empty `/public/assets/` completely. Verified `dist/assets/` contains zero `aistudio/` assets after fresh `npm run build`.
3. **Permanent Exclusion Rules:** Added `.gitignore`, `workflow-policy.json`, `scripts/sandbox-backup.mjs`, and `scripts/release-integrity.mjs` rules blocking `public/assets/aistudio/` and `sandbox-storage/quarantine/` from `collectManifestFiles()`, backup archives, clean staging, and Git commits.
4. **Automated Privacy Gate (`verifyPublicationHygiene()`):** `scripts/release-integrity.mjs` now scans every file in `collectManifestFiles()` on every `npm run verify:integrity` and `npm run harness:gate` run for:
   - Any leftover file under `public/assets/aistudio/`
   - Missing required `.gitignore` exclusions
   - Private key headers (`-----BEGIN ... PRIVATE KEY-----`)
   - GitHub tokens (`ghp_*`, `github_pat_*`)
   - Non-synthetic `AIza*` Google API keys
   - Raw YouTube `USER_ACCOUNT_NAME` / `DATASYNC_ID` session captures outside test fixtures

---

## 3. Historical Remote Commit (`96d7d9d6`) & Local Tarball Disclosure

- **Already-Published Remote History (`96d7d9d656e093f5e921202d89164b4861def19a`, `execution-3e-tts-findings`):** Because GitHub remote `main` at commit `96d7d9d6` pre-dates this cleanup, the **9 historical October/November `public/assets/aistudio/` files already exist in Git object history on GitHub** (though they are removed from the current candidate tree).
- **Retained Local Archives (`sandbox-storage/backups/*.tar.gz`):** Pre-4D-2 local recovery `.tar.gz` snapshots inside `sandbox-storage/backups/` remain private local archives and are excluded via `.gitignore` (`sandbox-storage/backups/*.tar.gz`) and `MANIFEST_EXCLUSION_PATTERNS`. Deleting historical archives in-sandbox is explicitly prohibited until an off-box durable backup is confirmed.
- **Required Owner Pre-Release Git History Decision:**
  - *Option A (Recommended for clean public tree & Git history):* Publish from a clean orphan/squashed commit onto a protected branch or rewrite `main` history (`git filter-repo --path public/assets/aistudio --invert-paths` followed by coordinated force-push if collaborators approve) to purge the historical Nov 3 / Nov 4 authenticated DOM blobs from public Git history.
  - *Option B (Forward-only scrub):* Commit the removal cleanly on `main` (removing the files from `HEAD` and `dist/`), recognizing old commit `96d7d9d6` retains history unless rewritten.
