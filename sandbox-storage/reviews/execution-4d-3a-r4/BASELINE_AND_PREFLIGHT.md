# Execution 4D-3A-R4 — Baseline & Environment Preflight

- **Execution ID:** `execution-4d-3a-r4-definitive-publication-and-ci-closure`
- **Repository:** `https://github.com/maniesh-NR/YouTube-Feed-Summariser` (`main`)
- **Application Version:** `2.12.0` (strictly locked)
- **Classification:** `BLOCKED — SPECIFIC EXTERNAL DEPENDENCY`
- **Local Candidate Status:** `CORRECTIVE CANDIDATE VERIFIED — PENDING WINDOWS PUSH AND DRAFT PR`

---

## 1. Environment Capabilities & Boundaries

This execution ran in the **AI Studio Linux sandbox container** (`Linux localhost 4.19.0-gvisor x86_64 GNU/Linux`, `/app/applet`).

| Capability / Resource | Value in this Container | Windows Host Requirement |
|---|---|---|
| OS & Architecture | Linux x86_64 (gVisor container) | Windows 11/10 64-bit |
| Available Disk Space | `755G` free on root filesystem | Adequate NTFS free space on chosen drive |
| Node.js Version | `v22.24.0` | Node `22.x` |
| Bun Version | `1.4.5` (pinned in `.github/workflows/ci.yml`) | Bun `1.4.5` matching `bun.lock` |
| Git Version | `2.34.1` (read-only HTTPS clone capability) | Git for Windows with Git Credential Manager |
| GitHub CLI (`gh`) | Not installed; no write credentials | `gh` CLI with authenticated write access |
| Local Checkpoint Directory | `sandbox-storage/backups/` (`.gitignore`d) | Restricted backup folder outside working tree |
| Private Quarantine Directory | `sandbox-storage/quarantine/recovered-history/` | Restricted private recovery folder |

---

## 2. Remote Baseline Audit (GitHub `main`)

Audited remote repository `https://github.com/maniesh-NR/YouTube-Feed-Summariser`:

- **Remote `main` HEAD:** `64570a9343358d5eca89499d24ed471aa808d00f`
- **Commit Details:** "chore: bump Vite and harden cross-platform dev scripts"
- **Latest Remote CI Run:** `https://github.com/maniesh-NR/YouTube-Feed-Summariser/actions/runs/50058409228`
- **Remote CI Conclusion:** `failure`
- **Failure Point:** Step 6 `Verify dependency lockfile consistency & release integrity` (`exit code 2`)
- **Root Cause Confirmed:**
  `sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz` (`3,332,636` bytes, SHA-256 `6911f72a2323b117ac7fe7988d62585ebed99b630da6e6f92f510dc2235d3a1a`) remains tracked in the Git repository tree on `main` at commit `64570a9343358d5eca89499d24ed471aa808d00f`.
- **Candidate Integrity Digest:**
  `sourceManifestDigest`: `fa5aeb11dc2592041821b8154fbda01e5b19da1ffcb81edddd87aadf24a5a6ad` (196 manifest files, unchanged by untracking the prohibited archive).

---

## 3. Pre-Execution Checkpoint (`CP0`)

- **Prior Checkpoint ID:** `snap-20261217-134550-prompt-end-4d-3a-r3`
- **Archive File:** `sandbox-storage/backups/snap-20261217-134550-prompt-end-4d-3a-r3.tar.gz` (`1,217,120` B, SHA-256 `fb7cf5a2cbdb70258cb0a905da671a53ae95b1a039755b05a7e6b06329e46a59`, `219` entries)
- **Verification Status:** Verified on disk and recorded in backup registry.
