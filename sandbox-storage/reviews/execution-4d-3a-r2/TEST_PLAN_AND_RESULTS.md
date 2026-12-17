# Execution 4D-3A-R2 — Test Plan & Verification Results

- **Execution ID:** `execution-4d-3a-r2-recovery-security-and-ci-closure`
- **Version:** `2.12.0` (locked)
- **Overall Classification:** `LOCALLY VERIFIED — REMOTE CI PENDING`

---

## 1. Security, Hygiene & Portability Verification Matrix

| Check / Suite | Scope Covered | Expected Result | Observed Status |
|---|---|---|---|
| `git bundle verify` (`repo-history-pre-cleanup.bundle`) | All `27` commits & `8` refs pre-cleanup (`426,039,661` B) | Exit `0` | Passed (`exit 0`) |
| `sha256sum -c RECOVERY_SHA256SUMS.txt` | `25` recovered backups + `10` attachments + `bundle` (`36` files) | `36/36` OK | Passed (`36/36` matched) |
| `bun audit --json` | Dependency advisories after Vite `8.4.4` / Rolldown `1.5.1` | `{}` (`exit 0`) | Passed (`0` advisories) |
| `bun install --frozen-lockfile` | Reproducible install matching `bun.lock` (`d1f4a07...e8e2`) | Exit `0` | Passed |
| `npm run lint` (`tsc --noEmit`) | TypeScript strict type-check across app + scripts + tests | Exit `0` | Passed |
| `npm run test:unit` | Unit suite including `4D-3A-R2.1`, `4D-3A-R2.2`, `4D-3A-R2.3` & Copy Markdown regressions | `182/182` pass | Passed (`182/182`) |
| `node run_all_tests.js` / `harness:gate:release` | Syntax (`189` ms) + Build (`1,999` ms) + Lint (`2,634` ms) + Unit (`182/182`) + Full Playwright E2E (`5/5` suites) | `1250/1250` pass, exit `0` | Passed (`1250/1250` across `5/5` suites; exit `0`) |
| Layout 1: Remote `f814b162` baseline hygiene check | Reproduces CI run `50030480902` failure on `snap-20261115` | Exit `2` failure | Passed (`exit 2` reproduced on `f814b162`) |
| Layout 2: Clean Git checkout (`git rm --cached` on `f814b162`) | Untracked `snap-20261115` + `4D-3A-R2` overlay in `git-tracked` mode | `verify:publication-tree` exit `0` | Passed (`exit 0` in `git-tracked` mode; `33/33` integrity artifacts OK) |
| Layout 3: Sterile `sanitized-export` build & unit suite | Zero `.git`/quarantine/backups tree (`196` manifest files, `--mode=sanitized-export`) | Frozen install + lint + build + unit + audit pass | Passed (`exit 0`; `182/182` unit; `0` audit advisories) |
| Layout 4: Negative tracked-archive fixture | Staging `.tar.gz` via `git add -f` in Git repo | Exit `2` rejection | Passed (`exit 2` rejected) |
| `scripts/host-compat-verify.mjs --dry-run` | `4D-3B` dry-run harness check without modifying browser state | Exit `0` | Passed (`exit 0`, `19` checks listed as `PENDING_HOST`) |
| Native Windows Host Execution & Remote GitHub Actions PR | Windows laptop OpenCode run + pushed PR CI run | `conclusion: success` | **PENDING — outside container** |
