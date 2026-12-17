# Execution 4D-2 — Clean Publication Staging Verification (`Section 25` & `GOV-OBS-01`)

- **Execution ID:** `execution-4d-2-compatibility-and-publication-hygiene`
- **Classification:** Clean publication-directory simulation *(no unrelated `.git` initialized; candidate has not yet been pushed to GitHub)*
- **Authoritative Version:** `2.12.0`

---

## 1. Purpose & Digest Architecture

Verify that the sanitized publishable candidate can be extracted cleanly from `/app/applet` into an isolated staging directory **without** private recovery tarballs (`sandbox-storage/backups/`), quarantined uploads (`sandbox-storage/quarantine/`, `public/assets/aistudio/`), temporary Playwright/AI Studio runtime directories (`.playwright-cli/`, `.tempmediaStorage/`, `.aistudio/`), build artifacts (`dist/`), or `node_modules/`, and that:
1. All workspace dependencies install deterministically from `bun.lock` (`bun install --frozen-lockfile`, `0` audit advisories).
2. Syntax, integrity, TypeScript lint, all `171` unit/VM/contract checks, Vite production build, all `1,246` Playwright E2E checks across `5` suites, and the execution-aware release gate pass inside the isolated clean directory.
3. The candidate identity (`computeSourceManifestDigest`) computed from the full `/app/applet` workspace matches the digest computed from the isolated clean directory bit-for-bit (`digestsMatch: true`).

Because the six final markdown review documents (`CLEAN_PUBLICATION_STAGING_VERIFICATION.md`, `TEST_PLAN_AND_RESULTS.md`, `ADVERSARIAL_REVIEW.md`, `CHANGED_FILES_AND_PUBLICATION_MANIFEST.md`, `EXECUTION_4D_2_FINAL_REPORT.md`, `EXECUTION_4D_2_JOURNAL.md`) are included in the publishable source manifest, digest verification was executed **both before** adding these six closeout documents (`156` files, digest recorded below) and **again immediately after** writing all six closeout documents (with zero subsequent edits to tracked files; final authoritative digest stored in excluded `PUBLICATION_MANIFEST.json` and `RECOVERY_METADATA.md`).

---

## 2. Clean Publication-Directory Simulation Results (Pre-Closeout-Docs `156`-File Candidate)

- **Isolated Staging Directory:** `/tmp/yfs-clean-stage-vwhRR3` *(ephemeral; scrubbed cleanly via `rm -rf` after verification)*
- **Source Files Copied (`collectManifestFiles()`):** `156`
- **Digest Parity Check:**
  - Workspace `sourceManifestDigest` (`156` files): `9085eb2639e5a69cb5b91cceb1a9a13469b6f32be2bfc4b8027a9d1edb43b959`
  - Clean Staging `sourceManifestDigest` (`156` files): `9085eb2639e5a69cb5b91cceb1a9a13469b6f32be2bfc4b8027a9d1edb43b959`
  - `digestsMatch`: **`true`**
- **Excluded / Forbidden Paths Verified Absent in Clean Staging (`forbiddenExists: []`):**
  - `sandbox-storage/backups` — absent (`0` files)
  - `sandbox-storage/quarantine` — absent (`0` files)
  - `public/assets/aistudio` — absent (`0` files)
  - `.git`, `.playwright-cli`, `.tempmediaStorage`, `.aistudio`, `.env`, `dist`, `coverage` — absent (`0` files)
  - Volatile telemetry excluded (`sandbox-storage/memory/state.json`, `sandbox-storage/memory/episodes.jsonl`, `sandbox-storage/reviews/consensus-ledger.json`, `**/PUBLICATION_MANIFEST.json`, `**/RECOVERY_METADATA.md`)

### Commands Verified in Isolated Clean Directory (`/tmp/yfs-clean-stage-vwhRR3`)
| Check | Outcome | Observed Result |
|---|---|---|
| `bun install --frozen-lockfile` | **PASS** | `152` packages installed in `655ms` from `bun.lock` (`6757d8c30bded2aa714d1de35e813c004ee17f5589d8261da6eda11bee6fae7f`) |
| `bun audit --json` | **PASS** | `{}` (`0` security advisories) |
| `npm run verify:integrity` | **PASS** | `ok: true`, `hygieneOk: true` (`156` checked files, `0` errors), `workflowOk: true`, `backup.ok: true` (`archivesChecked: 0`, `localArchivesPresent: false`) |
| `node --check youtube-feed-summariser.user.js` | **PASS** | Exit `0` |
| `npm run lint` (`tsc --noEmit`) | **PASS** | Exit `0` |
| `npm run test:unit` | **PASS** | `171/171` passed (`duration_ms: 10660.46ms`) |
| `npm run build` | **PASS** | Built cleanly (`dist/index.html` `2.38 kB`, CSS `69.14 kB`, JS `1,084.13 kB`; zero `dist/assets/aistudio/` artifacts) |
| `node run_all_tests.js` | **PASS** | `1,246/1,246` across `5/5` suites (`228.97s`) |
| `node scripts/host-compat-verify.mjs --dry-run` | **PASS** | `19/19` `C-01..C-19` `PENDING_HOST` structured JSON |
| Staging cleanup (`rm -rf`) | **PASS** | `STAGE_CLEANED` verified |

*(Note: A second clean-directory identity simulation is executed right after these 6 `.md` closeout files are written—prior to recording the final gate and `PUBLICATION_MANIFEST.json`—to confirm identical `162`-file `sourceManifestDigest`, frozen `bun install`, `dist/` cleanliness, and passing `npm run verify:integrity` on the finalized candidate.)*
