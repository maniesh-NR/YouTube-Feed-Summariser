# Execution 4D-3A-R1 — Publication Tree Hygiene Remediation (`PUB-OBS-03`)

- **Target Modules:** `scripts/release-integrity.mjs`, `package.json`, `.github/workflows/ci.yml`

---

## 1. Responsibility Separation

`scripts/release-integrity.mjs` previously conflated **source candidate identity** (`collectManifestFiles()` -> `computeSourceManifestDigest()`) with **publication-tree cleanliness** (`verifyPublicationHygiene()`), leaving Git-tracked files outside `collectManifestFiles()` (such as `sandbox-storage/backups/snap-20261115-...tar.gz`) uninspected.

In `4D-3A-R1`, the two responsibilities are explicitly separated:

1. **Candidate Identity (`computeSourceManifestDigest`):** Computes deterministic SHA-256 over publishable manifest entries only.
2. **Publication-Tree Hygiene (`verifyPublicationTreeHygiene` / `npm run verify:publication-tree`):**
   - **`git-tracked` mode (used automatically when `.git` exists, including GitHub Actions CI):** Enumerates every tracked file via `git ls-files -z`. Rejects prohibited paths even when `.gitignore` ignores them, and rejects any unclassified extra path not covered by either the publication manifest or the explicit governance allowlist (`APPROVED_GOVERNANCE_CLASSIFICATIONS`).
   - **`sanitized-export` mode (used for sterile staging tarballs without `.git`):** Walks the complete directory tree (never just `collectManifestFiles()`) and enforces zero prohibited paths, zero unclassified extra files, and full secret scanning.
   - **`local-workspace` mode (used when working locally without `.git`):** Permits owner-local private artifacts marked `localPrivateAllowed: true` (`sandbox-storage/backups/*.tar.gz`, `sandbox-storage/quarantine/**`, `.aistudio/**`) while still failing immediately on non-allowed prohibited files (`.env` credentials, raw `public/assets/aistudio/` uploads, leaked keys/session cookies inside review docs or source).

---

## 2. Explicit Prohibited Classifications & CI Enforcement

`PROHIBITED_PUBLICATION_CLASSIFICATIONS` blocks:
- `sandbox-storage/backups/*.tar.gz` & any `*.tar.gz` bundle
- `sandbox-storage/quarantine/**`
- `public/assets/aistudio/**`
- `.aistudio/**`
- Non-synthetic `.env*` files (allowing only `.env.example` / `.env.synthetic.example`)
- Runtime temporary storage (`.playwright-cli/**`, `.tempmediaStorage/**`)
- Raw attachment captures (`Paste_*`) & private transfer bundles (`off-box-transfer*`, `private-preservation-bundle*`)

`.github/workflows/ci.yml` now executes `npm run verify:publication-tree` unconditionally in addition to `npm run verify:integrity` and `npm run harness:gate:release`.

**Contract Verification (`Tests 4D-3A.4 .. 4D-3A.6`):** Proved that (a) a `.tar.gz` force-added via `git add -f` despite `.gitignore` triggers exit code `2` even when `sourceManifestDigest` matches, (b) untracked local private archives succeed in `local-workspace` mode, and (c) stray unclassified files fail in both `git-tracked` and `sanitized-export` modes.
