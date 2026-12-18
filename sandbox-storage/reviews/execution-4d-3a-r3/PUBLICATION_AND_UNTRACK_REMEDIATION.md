# Execution 4D-3A-R3 — Publication & Untrack Remediation Guide

This guide contains the exact, tested steps to untrack the prohibited archive and publish a clean candidate branch for passing GitHub Actions CI.

---

## 1. Remediation Patch (`4d-3a-r3-untrack-and-hygiene.patch`)

A clean Git patch has been created in:
`sandbox-storage/quarantine/recovered-history/4d-3a-r3-untrack-and-hygiene.patch`

This patch:
1. Untracks `sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz`.
2. Adds the Execution `4D-3A-R3` governance files (`EXECUTION_4D_3A_R3_ACCEPTANCE_CRITERIA.json` and review reports).
3. Updates `sandbox-storage/memory/execution-manifest.json` with execution `execution-4d-3a-r3-windows-import-and-ci-closure`.

---

## 2. Windows PowerShell Execution Procedure

Run inside your clean Git checkout on Windows:

```powershell
# 1. Ensure on latest main
git checkout main
git pull origin main
# (Confirm HEAD is 64570a9343358d5eca89499d24ed471aa808d00f)

# 2. Create candidate branch
git checkout -b fix/4d-3a-r3-publication-hygiene-closure

# 3. Explicitly remove the prohibited backup archive from Git tracking
git rm --cached sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz

# 4. Apply 4D-3A-R3 governance updates (or copy files from AI Studio export)
# (If using patch):
# git apply .\sandbox-storage\quarantine\recovered-history\4d-3a-r3-untrack-and-hygiene.patch

# 5. Verify local hygiene and release integrity
bun install --frozen-lockfile
npm run verify:integrity
npm run verify:publication-tree
# (Both must exit with code 0)

# 6. Verify Git index (confirm NO .tar.gz is tracked)
git status --short
git ls-files | Select-String "\.tar\.gz"
# (Must return empty)

# 7. Commit candidate
git commit -m "fix(release): untrack prohibited backup tarball and register 4D-3A-R3 (v2.12.0)"

# 8. Push branch
git push -u origin fix/4d-3a-r3-publication-hygiene-closure

# 9. Open Draft Pull Request targeting main
gh pr create --draft --base main `
  --title "fix(release): untrack prohibited backup archive and close release CI (4D-3A-R3)" `
  --body "Untracks snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz from Git index to resolve CI failure 50058409228 at Step 6, completes 4D-3A-R3 reconciliation, and preserves version 2.12.0 locked."
```

---

## 3. Remote CI Monitoring

Once the PR is created, GitHub Actions will trigger automatically:
- Target workflow: `.github/workflows/ci.yml` (`CI Verification`)
- Target runner: `ubuntu-latest`
- Expected outcome: All 11 steps pass (`Integrity, Lint, Build, Unit & Playwright E2E`).
