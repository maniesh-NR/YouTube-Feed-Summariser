# Execution 4D-3A-R2 — Publication Hygiene & Tracked Archive Remediation

- **Target Remote Failure:** GitHub Actions run `50030480902` on `main` (`f814b1621b126715ae4ad055b18f4ae393fbcc60`) failed at `Verify Git-tracked publication tree hygiene (PUB-OBS-03)` with `exit code 2`.
- **Root Cause:** Remote `main` still tracked `sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz` (`3,332,636` B, SHA-256 `6911f72a2323b117ac7fe7988d62585ebed99b630da6e6f92f510dc2235d3a1a`) alongside untracked/stale commit history predating `.gitignore` enforcement.

---

## 1. Local & Simulated Git Remediation Implemented

1. **`.gitignore` + `.gitattributes` Enforcement:**
   - `.gitignore` retains mandatory exclusions: `.env*`, `.playwright-cli/`, `.tempmediaStorage/`, `.aistudio/`, `sandbox-storage/backups/*.tar.gz`, `sandbox-storage/quarantine/`, `public/assets/aistudio/`.
   - Added `.gitattributes` (`* text=auto eol=lf` + CRLF rules for `*.ps1`/`*.bat`/`*.cmd` + explicit binary markers for `.tar.gz`/`.bundle`/assets) so Git checkouts on Windows preserve identical `sourceManifestDigest` and `bun.lock` SHA-256 hashes.
2. **Governance Classification Hardening (`scripts/release-integrity.mjs`):**
   - Added generic `sandbox-storage/reviews/execution-[^/]+/EXECUTION_[^/]+_ACCEPTANCE_CRITERIA.json` matching in `APPROVED_GOVERNANCE_CLASSIFICATIONS` alongside `PUBLICATION_MANIFEST.json`, `RECOVERY_METADATA.md`, and backup metadata `index.json` / `latest.json`.
3. **Quarantined Legacy Uploads:**
   - `public/assets/aistudio/` remains empty in publishable source (`0` files).
4. **Clean Git Checkout Verification Against `f814b162`:**
   - Confirmed cloning remote `f814b162` immediately reproduces CI run `50030480902` failure (`exit 2` listing `snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz`).
   - Applying `git rm --cached sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz` + committing clean `4D-3A-R2` candidate files makes `npm run verify:publication-tree` exit `0` in `git-tracked` mode, while negative regression check (`git add -f sandbox-storage/backups/snap-test.tar.gz`) exits `2`.

---

## 2. Required Windows / Owner Push Commands (Live Remote Closure)

Because this container has no push credentials for GitHub, execute on Windows inside your clean checkout before pushing branch `fix/4d-3a-r2-publication-and-dependency-security`:

```powershell
git fetch origin main
git checkout -b fix/4d-3a-r2-publication-and-dependency-security origin/main
git rm --cached --ignore-unmatch sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz
git apply --check .\sandbox-storage\quarantine\recovered-history\4d-3a-r2-candidate-changes.patch
git apply .\sandbox-storage\quarantine\recovered-history\4d-3a-r2-candidate-changes.patch
bun install --frozen-lockfile
npm run verify:integrity
npm run verify:publication-tree
git status --short
git commit -m "fix(release): remediate Vite CVE, harden Windows portability, and untrack backup tarball (v2.12.0)"
git push -u origin fix/4d-3a-r2-publication-and-dependency-security
gh pr create --draft --base main --title "fix(release): remediate Vite advisory, publication hygiene & Windows portability (4D-3A-R2)" --body "Remediates tracked tarball from f814b162, upgrades Vite 8.3.5 -> 8.4.4 (rolldown 1.5.1), hardens Windows script portability, adds .gitattributes, and defaults dev host to 127.0.0.1. Version 2.12.0 locked."
```
