# Execution 4D-3A-R1 — Off-Box Private Preservation & Transfer Procedure

- **Preservation Status:** `off-box-bundle-built-owner-transfer-pending`
- **Blocker:** This sandbox container has no mounted persistent cloud bucket, SSH destination, or external volume. Off-box preservation **cannot** be claimed complete until the owner downloads the bundle below and verifies its SHA-256 at the private destination.

---

## 1. Private Off-Box Bundle Location & Digest

- **Bundle Path (in private local quarantine):** `sandbox-storage/quarantine/off-box-transfer/off-box-preservation-4d-3a-r1.tar.gz`
- **Checksum Sidecar:** `sandbox-storage/quarantine/off-box-transfer/off-box-preservation-4d-3a-r1.tar.gz.sha256`
- **Entries:** `120` preserved files (`pre-4d-3a-r1` checkpoint `.tar.gz`, `index.json`, `latest.json`, `sandbox-storage/memory/*`, `consensus-ledger.json`, prior `execution-4a..4d-2` review records)
- **Exact Size:** `1,397,953` bytes
- **SHA-256:** `ed9dcfec5e17404e04a339f3365b9957693659243f151c155bd78f346bac3cb2`

*(Note: Because the 30 prior `.tar.gz` tarballs and 12 quarantined upload files had already been evicted prior to this session starting, they are absent from this container and documented honestly in `PRIVATE_PRESERVATION_MANIFEST.json`. Never upload this bundle to GitHub.)*

---

## 2. Explicit Owner Download & Destination Verification Steps

1. **Copy to Private Durable Storage** (e.g., encrypted local drive or private vault outside `/app/applet` and outside any Git clone):
   ```powershell
   # After downloading from AI Studio / workspace into a private folder:
   Get-FileHash .\off-box-preservation-4d-3a-r1.tar.gz -Algorithm SHA256
   ```
   Or on Linux/macOS:
   ```bash
   sha256sum -c off-box-preservation-4d-3a-r1.tar.gz.sha256
   tar -tzf off-box-preservation-4d-3a-r1.tar.gz | wc -l
   ```
2. **Confirm Parity:**
   - Expected SHA-256: `ed9dcfec5e17404e04a339f3365b9957693659243f151c155bd78f346bac3cb2`
   - Expected entry count: `120`
3. **Also Preserve the Post-Closeout `prompt-end-4d-3a-r1` Checkpoint:**
   - Download `sandbox-storage/backups/snap-*-prompt-end-4d-3a-r1.tar.gz` recorded in `RECOVERY_METADATA.md` and keep all `.tar.gz` archives strictly outside public Git commits.
