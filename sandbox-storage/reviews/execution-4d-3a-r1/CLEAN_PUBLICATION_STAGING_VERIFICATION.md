# Execution 4D-3A-R1 — Clean Publication Staging & Multi-Layout Verification (`PUB-OBS-03`)

- **Execution ID:** `execution-4d-3a-r1-preservation-and-remote-ci-reconciliation`
- **Version:** `2.12.0`

---

## 1. Separately Packaged Sanitized Source Candidate

Extracted strictly via `collectManifestFiles()` (`177` pre-this-file manifest entries) into an ephemeral `/tmp/yfs-step7-*` directory outside `/app/applet`, packaged into `yfs-sanitized-candidate-4d-3a-r1.tar.gz`, read back with `tar -tzf`, verified for prohibited exclusions, and cleaned up in `finally`:

- **Staged `sourceManifestDigest` (`177`-entry pass):** `c7319af83d0a10a3108fd594a528c3eaa3254999d14ec8051c119b8d0b33947d`
- **Digest Parity (`workspace === sanitized-export === clean-git-checkout`):** **`true`**
- **Packaged Tarball Size:** `1,130,719` bytes (`177/177` verified entries on `tar -tzf` read-back)
- **Packaged Tarball SHA-256:** `43c2ffe5126a50fa640a4149774b7c9b24fa116227022cd4bd6bf0c8aa27bffb`
- **Forbidden Paths Present (`forbiddenPresent`):** `[]` (`sandbox-storage/backups/`, `sandbox-storage/quarantine/`, `public/assets/aistudio/`, `.git/`, `.playwright-cli/`, `.tempmediaStorage/`, `.aistudio/`, `dist/`, `coverage/`, `.env` all absent)

*(Adding this report brings the final publishable manifest to `178` files; the finalized post-edit `sourceManifestDigest` and bundle hashes are bound after final edits in `PUBLICATION_MANIFEST.json` and `RECOVERY_METADATA.md`.)*

---

## 2. Four-Scenario Verification Matrix (`local`, `git-clean`, `sanitized-export`, `tracked-archive-leak`)

| Scenario | Mode & Checked Paths | Verification Steps Executed | Outcome |
|---|---|---|---|
| **1. Local Dev Workspace** (`/app/applet`, no `.git`) | `local-workspace` (`177` manifest + local governance) | `npm run verify:publication-tree` & `npm run verify:integrity` | **PASS** (`ok: true`; private quarantine/backups permitted locally without exposing in manifest) |
| **2. Clean Git Checkout** (simulated remote checkout with tracked `latest.json` & `index.json` and zero `.tar.gz`) | `git-tracked` (`183` tracked paths) | `git ls-files` audit + `verify:integrity` + `userscript-helpers.test.ts` (`Test 38` & `132`) | **PASS** (`ok: true`, `128/128` helpers/backup tests pass despite absent `.tar.gz`) |
| **3. Sterile Sanitized Staging Export** (`/tmp` no `.git`, no backups/quarantine) | `sanitized-export` (`177` full-tree files) | `--publication-tree --mode=sanitized-export`, `bun install --frozen-lockfile`, `node --check`, `npm run lint`, `npm run test:unit` (`179/179`), `npm run build` (`dist/assets/aistudio` absent) | **PASS** (`ok: true`, `179/179` unit tests passed) |
| **4. Negative Tracked-Archive Leak** (`git add -f sandbox-storage/backups/snap-leaked.tar.gz`) | `git-tracked` | Added `.gitignore`-matched `.tar.gz` via `git add -f` while preserving identical `sourceManifestDigest`; ran `node scripts/release-integrity.mjs --publication-tree` | **PASS (Rejected Exit `2`)** (`prohibited-backup-archive` detected even with matching `sourceManifestDigest`) |
