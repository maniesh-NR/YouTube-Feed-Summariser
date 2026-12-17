# Execution 4D-3A-R1 — Remote Baseline Reconciliation

- **Repository:** `https://github.com/maniesh-NR/YouTube-Feed-Summariser`
- **Target Branch:** `main`
- **Verified Remote `HEAD`:** `fcecd4b6914546cf94cd0b2fc0d2cc06cd4d5081` (`2026-12-17T06:15:07+00:00`, `"chore: update dependencies and documentation for release v2.12.0"`)
- **Commit Count:** `26` commits total on `main`; `0` new commits since the externally inspected baseline (`git ls-remote` re-verified live).
- **Associated Remote CI Run:** `49990356817` — Conclusion: **`failure`**

---

## 1. Remote Tree vs. `4D-2` Publication Manifest Reconciliation

- **`4D-2` Authoritative `sourceManifestDigest`:** `981fc44298e23b123f27b73a24f86f4d73431195b5b434a27e3c9bf9d8523f85`
- **Manifest-Listed Files Compared Against Remote `HEAD`:** `162 / 162` matched bit-for-bit (`0` missing, `0` SHA-256 mismatches).
- **Total Files Tracked on Remote `main` `HEAD`:** `174` blobs (`162` source manifest + `12` extra non-manifest paths).

### Why `release-integrity.mjs` Did Not Catch the Remote Failure

Matching `sourceManifestDigest` proves only that the `162` manifest-included files match their expected digests. It did **not** verify the full Git-tracked tree (`git ls-files`), because `collectManifestFiles()` explicitly skipped `sandbox-storage/backups/**`. As a result, a prohibited historical backup archive already committed in an earlier push remained tracked on remote `main` `HEAD` despite `.gitignore` excluding future untracked additions.

---

## 2. Classification of the `12` Non-Manifest Remote Files at `HEAD`

| Remote Tracked Path | Bytes | Classification | Verdict |
|---|---:|---|---|
| `sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz` | 3,332,636 | `prohibited-backup-archive` | **REJECTED (`PUB-OBS-03`)** — historical tarball tracked on `HEAD`, contains non-synthetic Google API key strings and authenticated YouTube session HTML in old `Paste_*` entries |
| `sandbox-storage/README.md` | 1,439 | `approved-governance-doc` | Permitted |
| `sandbox-storage/backups/index.json` | 17,830 | `approved-backup-metadata` | Permitted (references missing local archives -> triggered `CI-OBS-01` in Test 38) |
| `sandbox-storage/backups/latest.json` | 550 | `approved-backup-metadata` | Permitted (points to absent `snap-20261216-135044-prompt-end-4d-2.tar.gz`) |
| `sandbox-storage/memory/episodes.jsonl` | 25,694 | `approved-governance-runtime-log` | Permitted |
| `sandbox-storage/memory/state.json` | 19,622 | `approved-governance-runtime-state` | Permitted |
| `sandbox-storage/reviews/consensus-ledger.json` | 37,761 | `approved-governance-receipt` | Permitted |
| `sandbox-storage/reviews/execution-4a/PUBLICATION_MANIFEST.json` | 3,951 | `approved-publication-receipt` | Permitted |
| `sandbox-storage/reviews/execution-4d-1/PUBLICATION_MANIFEST.json` | 2,788 | `approved-publication-receipt` | Permitted |
| `sandbox-storage/reviews/execution-4d-1/RECOVERY_METADATA.md` | 2,457 | `approved-recovery-receipt` | Permitted |
| `sandbox-storage/reviews/execution-4d-2/PUBLICATION_MANIFEST.json` | 35,243 | `approved-publication-receipt` | Permitted |
| `sandbox-storage/reviews/execution-4d-2/RECOVERY_METADATA.md` | 3,485 | `approved-recovery-receipt` | Permitted |

---

## 3. Remote CI Failure Root Cause (`run 49990356817`)

1. **Direct Failure (`CI-OBS-01`):** Unit test suite reported `170/171` passed; Backup CLI Test 38 inspected `sandbox-storage/backups/latest.json` in the GitHub checkout, found metadata pointing to `snap-20261216-135044-prompt-end-4d-2.tar.gz` (correctly omitted from Git), and crashed reading the absent `.tar.gz`.
2. **Diagnostic Blind Spot (`CI-OBS-02`):** `scripts/adversarial-gate.mjs` truncated unit-test output via simple head+tail slicing when total output exceeded buffer cap, hiding the middle `not ok` TAP block in CI logs.
3. **Publication Hygiene Gap (`PUB-OBS-03`):** `.github/workflows/ci.yml` lacked a full `git ls-files` tree audit (`npm run verify:publication-tree`), letting `snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz` stay on `main`.
