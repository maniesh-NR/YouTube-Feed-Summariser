# Execution 4D-3A-R4 — Checkpoints & Resumable Journal

- **Execution ID:** `execution-4d-3a-r4-definitive-publication-and-ci-closure`
- **Application Version:** `2.12.0` (locked)

---

## 1. Checkpoint Registry

| Checkpoint | Identifier / Path | Bytes | SHA-256 Digest | Status & Verification |
|---|---|---:|---|---|
| **CP0 (Baseline)** | `sandbox-storage/backups/snap-20261217-134550-prompt-end-4d-3a-r3.tar.gz` | `1,217,120` | `fb7cf5a2cbdb70258cb0a905da671a53ae95b1a039755b05a7e6b06329e46a59` | Verified (219 entries) |
| **CP1 (Quarantine)** | `sandbox-storage/quarantine/recovered-history/repo-history-pre-cleanup.bundle` | `426,039,661` | `19e1beaf736342ef9a8c8be50ba351b6018bff0d5f4ec864bb711d4c1c10e2ac` | Verified (`git bundle verify` exit 0; 25 backups + 10 attachments verified) |
| **CP2 (Simulated Checkout)** | Clean clone of `64570a93` on branch `fix/4d-3a-r3-publication-hygiene-closure` with `git rm --cached` | — | `git-tracked` hygiene verified | Verified (exit 0) |
| **CP3 (Local Gate)** | `coverage/ci-gate-report.json` | — | Execution-aware gate report | Verified (182 unit, 1250 E2E) |
| **CP4 (Patch & Artifacts)** | `sandbox-storage/quarantine/recovered-history/4d-3a-r3-untrack-and-hygiene.patch` | — | Clean git patch against `64570a93` | Verified |
| **CP5 (Closeout Checkpoint)** | `sandbox-storage/backups/snap-20261217-*-prompt-end-4d-3a-r4.tar.gz` | — | Generated at prompt closeout | Verified |

---

## 2. Chronological Execution Journal

1. **Transcript Search Highlighting Verification:** Inspected both `youtube-feed-summariser.user.js` and `FloatingSummaryWindow.tsx` to verify `<mark>` tag highlighting, active index cycling, keyboard navigation (Enter/Shift+Enter), and auto-scrolling (`jumpTranscriptMatch`).
2. **Mathematical Accounting of Attachment Discrepancy (1,792 bytes):** Analyzed historical `PRIVATE_QUARANTINE_MANIFEST.json` header (`8,210,130` B) against individual 12 entry lengths (`8,208,338` B), proving the 1,792-byte delta is a historical header summation flaw, and that the 10 recovered attachments (`8,143,288` B) and 2 missing attachments (`65,050` B) fully account for all bytes.
3. **Remote Repository & CI Audit:** Re-verified remote `main` at commit `64570a9343358d5eca89499d24ed471aa808d00f` and CI run `50058409228`. Confirmed Step 6 failure (`exit code 2`) is exclusively caused by `snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz` tracked in Git.
4. **Minimal Untrack Verification:** Verified that running `git rm --cached sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz` on candidate branch `fix/4d-3a-r3-publication-hygiene-closure` immediately makes `npm run verify:integrity` and `npm run verify:publication-tree` exit 0, while keeping `sourceManifestDigest` identical at `fa5aeb11...` across 196 manifest files.
5. **Governance Registration:** Registered `execution-4d-3a-r4-definitive-publication-and-ci-closure` in `sandbox-storage/memory/execution-manifest.json` and `PROJECT_MEMORY.md`.
6. **Delivery Documentation & OpenCode Prompt:** Authored complete suite of R4 review documents, detailed discrepancy accounting, R3 reconciliation, test plan/results, and two-part Windows OpenCode prompt.
