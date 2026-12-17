# Execution 4D-3A-R1 — Environment Capabilities & Boundaries

- **Execution ID:** `execution-4d-3a-r1-preservation-and-remote-ci-reconciliation`
- **Container OS:** Linux (`/app/applet`, `756G` available disk)
- **Runtimes & CLI Tools:**
  - Node.js: `v22.24.0`
  - Bun: `1.4.5` (matching CI setup & `bun.lock`)
  - npm: `10.9.9`
  - Git: `2.34.1` (capable of read-only remote inspection against `github.com/maniesh-NR/YouTube-Feed-Summariser.git` into ephemeral `/tmp` directories)
  - GNU tar: `1.34` + Node `crypto` SHA-256 verification
  - Playwright: Headless Chromium + Chromium shell for E2E suites (`1250/1250`) and visual inspection (`http://localhost:3000`)

## Capability Boundaries (Honest Disclosure)

1. **GitHub Authentication / Push Capability:** No GitHub push credentials are configured in the sandbox; all GitHub checks are strictly read-only (`git ls-remote` / read-only `git clone` to `/tmp` with immediate cleanup).
2. **External Durable Storage:** No external cloud bucket, SSH destination, or off-box filesystem is mounted in this container. Off-box transfer requires owner download from `sandbox-storage/quarantine/off-box-transfer/off-box-preservation-4d-3a-r1.tar.gz` and destination SHA-256 verification.
3. **Host Compatibility Scope (`4D-3B`):** Intentionally out of scope for `4D-3A-R1`. Windows/macOS desktop extension managers (Tampermonkey, Violentmonkey, `ajayyy/DeArrow`), Firefox desktop, Safari WebKit, physical mic, and OS speech voices remain gated on Execution `4D-3B`.
