# Execution 4D-3A-R1 — Gate Observability Remediation (`CI-OBS-02`)

- **Target Module:** `scripts/adversarial-gate.mjs`

---

## 1. Defect Diagnosed

Previously, `defaultRunCheck()` truncated failed subprocess output using a naive head-plus-tail character window (`outputTail`). During the `49990356817` CI run (`170/171`), the single `not ok 38 - ...` failure fell inside the dropped middle slice of the 171-test TAP stream, making the CI console and uploaded JSON artifact omit the failing test name, error type, and assertion message.

---

## 2. Remediation Implemented

Added `sanitizeDiagnosticText()` and `extractFailureDiagnostics()` in `scripts/adversarial-gate.mjs`:

1. **Structured Failure Extraction Across Full TAP Stream (Zero Dropped Middle Failures):**
   - Parses every `not ok <N> - <name>` block anywhere in stdout/stderr together with its YAML diagnostic block (`error:`, `name:` / `code:`, `expected:`, `actual:`, and bounded stack frames).
   - Captures `failureDetails`: `{ exitCode, totals: { tests, pass, fail, skipped }, failingTests, totalFailingExtracted, truncated }`.
   - Builds bounded console/report `boundedError` (strictly capped at `maxErrorChars = 7500`) combining the totals header, extracted failing test block(s), and bounded output tail.
   - Prevents raw unbounded log uploads (`maxBuffer` kept bounded, no full raw log artifact dump).

2. **Secret & Environment Redaction (`sanitizeDiagnosticText()`):**
   - Scrubs Google `?key=` query parameters, `x-goog-api-key`, `Authorization: Bearer ...`, `Cookie:` headers, `AIza...` tokens, `ghp_`/`github_pat_` tokens, raw `Paste_*` filenames, `<ytd-...>`/HTML DOM captures, and local home paths (`/home/...`, `/Users/...`, `C:\Users\...`).

3. **Regression Coverage (`Test 4D-3A.2` & `4D-3A.3` in `src/utils/harness-verification.test.ts`):**
   - Simulates a synthetic 200-test TAP stream with failure `#95` buried in the middle and embedded fake secrets, asserting that Test `#95`, `AssertionError`, expected/actual values, exit code, and totals (`199/200`) survive truncation while secrets and home paths are scrubbed.
