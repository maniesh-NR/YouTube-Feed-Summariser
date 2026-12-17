# Execution 4D-3A-R1 — Recovery Metadata

- **Execution ID:** `execution-4d-3a-r1-preservation-and-remote-ci-reconciliation`
- **Repository / Branch / Version:** `maniesh-NR/YouTube-Feed-Summariser` / `main` / `2.12.0`
- **Remote Baseline Commit Verified:** `fcecd4b6914546cf94cd0b2fc0d2cc06cd4d5081` (`CI run 49990356817`)
- **Manifest Exclusion Note:** `**/RECOVERY_METADATA.md` and `**/PUBLICATION_MANIFEST.json` are excluded from `sourceManifestDigest` so post-backup recovery receipts preserve `staleEvidence: false`.

---

## 1. Authoritative Final Checkpoint & Identity Digests

- **Final Prompt-End Snapshot ID:** `snap-20261217-101719-prompt-end-4d-3a-r1`
- **Archive Path:** `sandbox-storage/backups/snap-20261217-101719-prompt-end-4d-3a-r1.tar.gz`
- **Archived File Count:** `187` (`archivedEntryCount: 187`)
- **Archive Size:** `1,163,983` bytes
- **Archive SHA-256:** `cf61e94c2dd67c2795b5e5a50500cfa212255f664042b32b2c264c66212fc9a7`
- **Backup Workspace Digest (`sandbox-backup.mjs`):** `f188eb18ebaf66357bd39eacf0f1faa3c8debc3eecc2d4504947d63e25e41fbc`
- **Candidate Source Manifest Digest (`release-integrity.mjs`):** `582e369697ba3296b45d5852a831bf7d6468665e84d64595c30884ad12209709` (`178` publishable manifest files)
- **Dependency Lockfile (`bun.lock`) SHA-256:** `6757d8c30bded2aa714d1de35e813c004ee17f5589d8261da6eda11bee6fae7f`

### Prior Anchors & Private Off-Box Transfer Bundle
- **Pre-`4D-3A-R1` Checkpoint (`snap-20261217-094526-pre-4d-3a-r1`):** `171` entries, `1,134,087` bytes, archive SHA-256 `6539a807c7b1dbb1b138a7e55ce389d344b9968ca2a4f27133bc7942abf4f686`, workspace digest `d4ccbc9f6f47731b301e98909fcb633dd5e52b55dc6e21fb8e95b97a328011b8`.
- **Private Off-Box Bundle (`sandbox-storage/quarantine/off-box-transfer/off-box-preservation-4d-3a-r1.tar.gz`):** `120` entries, `1,397,953` bytes, SHA-256 `ed9dcfec5e17404e04a339f3365b9957693659243f151c155bd78f346bac3cb2` *(owner download & off-box destination hash verification pending)*.
- **Pre-Session Loss Note:** The `30` historical backup tarballs (`397,776,513` B, through `snap-20261216-135044-prompt-end-4d-2`) and `12` quarantined attachments (`8,210,130` B) had already been evicted from this sandbox prior to session start.

---

## 2. Verification & Recovery Commands

```bash
npm run backup:verify
npm run verify:integrity -- --verify-recorded=execution-4d-3a-r1-preservation-and-remote-ci-reconciliation --require-archives
npm run verify:publication-tree
```
