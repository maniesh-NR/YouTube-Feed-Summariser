# Recovery & Provenance Record — Execution 4A-R2

## 1. Repository & Verified Baseline Provenance

- **Repository:** `maniesh-NR/YouTube-Feed-Summariser`
- **Published Branch:** `main`
- **Verified Execution 3E / Historical Audit Baseline SHA:** `96d7d9d656e093f5e921202d89164b4861def19a`
- **Baseline Commit Message:** `chore: advance to execution-3e-tts-findings`
- **Remote CI Run Verified:** `48043809781` (`CI Verification`, `status: completed`, `conclusion: success`, `head_sha: 96d7d9d656e093f5e921202d89164b4861def19a`, `created_at: 2026-12-08T10:50:32Z`, `updated_at: 2026-12-08T10:54:10Z`)
- **Authoritative Version:** `2.12.0` (`package.json`, `metadata.json`, userscript `@version`)
- **Workspace Git State:** `/app/applet` contains no `.git` directory. Durable state tracking uses `sandbox-storage/backups/` archives and SHA-256 manifests.

---

## 2. Durable Checkpoint Chain

1. **Historical Execution 3E Baseline Snapshot:**
   - **ID:** `snap-20261208-103124-prompt-end`
   - **Archive:** `sandbox-storage/backups/snap-20261208-103124-prompt-end.tar.gz`
   - **Stage:** `execution-3e-tts-findings`
   - **Files / Bytes:** `178` files, `13,172,731` bytes
   - **Archive SHA-256:** `74a30c3b56c7dfb23544b6833d1a81c2b00db1cbd3fad7504ce3df4b08260465`
   - **Verified:** `true`
   - **Status:** Preserved intact on disk (do **not** restore over retained unpublished feature changes).

2. **Pre-4A-R2 Safety Checkpoint (Taken Before Any 4A-R2 Edits):**
   - **ID:** `snap-20261210-092303-pre-4a-r2`
   - **Archive:** `sandbox-storage/backups/snap-20261210-092303-pre-4a-r2.tar.gz`
   - **Created At:** `2026-12-10T09:23:04.361Z`
   - **Files / Bytes:** `187` files, `14,233,384` bytes
   - **Workspace Digest:** `b486d8183969d84498b230cf504d04ab7c66ee1150146bd1f66e5eb3964855da`
   - **Archive SHA-256:** `d8e0c33b2b8cb3f344811d5f70687037185bb0c7bae8f2721665153d5244c0de`
   - **Verified:** `true` (captured exact pre-4A-R2 workspace including the 6 modified unpublished feature files and 9 verification media files).

3. **Ephemeral Historical Execution 4A `/tmp/yt-checkpoints/` Artifacts:**
   - **Status:** Unavailable (did not survive sandbox reset prior to Execution 4A-R2). Not relied upon for Execution 4A-R2 integrity or verification claims.

4. **Final Execution 4A-R2 Prompt-End Checkpoint:**
   - Created after finalizing these documentation and governance files via `npm run backup -- --label="prompt-end-4a-r2" --stage="execution-4a-r2"` and verified via `npm run backup:verify`.
   - Exact final archive ID, archive SHA-256, and file count are recorded in `sandbox-storage/backups/latest.json`, `sandbox-storage/backups/index.json`, and the Execution 4A-R2 final closeout report.

---

## 3. Exact Workspace File Checksums (SHA-256)

### A. Unpublished Feature Files (Identical Pre-4A-R2 Through Post-4A-R2)

| File | Bytes | SHA-256 |
|---|---|---|
| `src/App.tsx` | `220,994` | `f5fac9e63595abef6a3a1fdc63b87e953be3acfe23d2af10bc0900909ca5a1cb` |
| `src/components/FloatingSummaryWindow.tsx` | `146,544` | `d6281515edb19f713e8ed3045a9836fe22bd05e74ab326d9900f30b676d9a2dc` |
| `src/components/HistoryDock.tsx` | `25,571` | `4d750bbbe652d8d05e91a4fa5efbc49ecf15dd93ea486c08995a56284e92b7d7` |
| `src/utils/userscript-helpers.ts` | `263,129` | `6db0d5ce1ef7c6fdf63d7f7d0e78886283b663da881e5cb4ffa070e0ab2c7ef0` |
| `src/utils/userscript-helpers.test.ts` | `386,384` | `7da36f37e3f1bc6c8ec4f05f0333ee6e6efca7239112f46dbc7ec77d1a465d16` |
| `youtube-feed-summariser.user.js` | `1,207,052` | `635682cb11dde3e5ccd44994ef6de31d16e8116e918138044fe04bde4557f954` |

### B. Reconstructed Execution 4A / 4A-R2 Audit Files (Static After Creation)

| File | Bytes | SHA-256 |
|---|---|---|
| `sandbox-storage/reviews/execution-4a/AUDIT_REPORT.md` | `16,294` | `4d694d51a85925641dc4994b578fa78e7386a2ff81fbb19c11680a490a61ec85` |
| `sandbox-storage/reviews/execution-4a/FINDINGS_REGISTER.json` | `14,386` | `6a84f08cfac785cdd5fe705d69d8033da2ba61d1e985fa061b077c3447fa878a` |
| `sandbox-storage/reviews/execution-4a/EVIDENCE_REGISTER.md` | `7,826` | `9b3fc55298e64d79bec5edbb54c426ad3deb7ae06a62c7563dd3df9ecb644ea6` |
| `sandbox-storage/reviews/execution-4a/VERIFICATION_RESULTS.md` | `4,787` | `30e47bcbaff12ee7e7ad7b5faeb17cc3e9ba890aa448bc322d3e1974fb14e8ed` |
| `sandbox-storage/reviews/execution-4a/LIMITATIONS.md` | `3,767` | `4b8854dabbd5514cc7acc33c70a419b81cc504029afe5d1f51e82710a71d0bcb` |
| `sandbox-storage/reviews/execution-4a/REMEDIATION_ROADMAP.md` | `5,932` | `7da962488c853f48048548f5e1f959269cf33c550bd71951e4deb28e3c2ee40b` |

### C. Governance Records (Pre-Final-Backup Digests; `state.json` & `episodes.jsonl` Advance Upon Final Backup)

| File | Pre-Backup Bytes | Pre-Backup SHA-256 |
|---|---|---|
| `sandbox-storage/memory/state.json` | `7,203` | `1551392979660da77ccdd19b69d014db62e07259816197ebb8ac089653384842` |
| `sandbox-storage/memory/episodes.jsonl` | `18,853` | `369b312eca68a3206af7996707778133b252af3f3f03a00761b9526f845e40ea` |
| `sandbox-storage/reviews/consensus-ledger.json` | `19,591` | `4a9de8a7880e2a0ebf51891629b06dbdfbf36fb6bf27ce5a2cc3f4e2e12caecd` |

*(See `sandbox-storage/backups/latest.json` and the Execution 4A-R2 closeout summary for exact post-backup archive SHA-256.)*

---

## 4. Exact Recovery & Diff Commands

- **Verify latest durable checkpoint:**
  `npm run backup:verify`
- **Verify a specific historical checkpoint:**
  `node scripts/sandbox-backup.mjs --verify snap-20261210-092303-pre-4a-r2`
  `node scripts/sandbox-backup.mjs --verify snap-20261208-103124-prompt-end`
- **Inspect workspace drift relative to Execution 3E baseline (read-only):**
  `node scripts/sandbox-backup.mjs --diff --id snap-20261208-103124-prompt-end`
- **Inspect workspace drift relative to pre-4A-R2 snapshot (read-only):**
  `node scripts/sandbox-backup.mjs --diff --id snap-20261210-092303-pre-4a-r2`
- **Emergency restore to pre-4A-R2 state (retaining unpublished features, before 4A-R2 docs):**
  `node scripts/sandbox-backup.mjs --restore --id snap-20261210-092303-pre-4a-r2`
