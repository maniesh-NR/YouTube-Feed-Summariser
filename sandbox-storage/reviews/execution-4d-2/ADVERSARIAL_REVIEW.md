# Execution 4D-2 — Self-Adversarial Review (`Section 28` & `REV-OBS-01`)

- **Reviewer Attribution Disclosure:** **Single-agent self-adversarial review (`single-agent-self-review-only`).** No independent external human reviewer or independent second agent audited these diffs. Per policy, **`REV-OBS-01` remains explicitly UNVERIFIED** and `releaseApproved` remains `false`.

---

## 14-Point Adversarial Review Findings

1. **Sensitive Artifact Leakage (`PUB-OBS-01`):**
   - *Critique:* Could legacy user HTML/JSON uploads still leak through Vite `public/`, tests, `dist/`, or manifest collectors?
   - *Result:* All `12` attachments (`8,210,130` bytes) moved out of `public/assets/aistudio/` into `sandbox-storage/quarantine/aistudio-attachments/`; `public/assets/` deleted; fresh `dist/` verified empty of `aistudio/` artifacts; `verifyPublicationHygiene()` actively scans `100%` of `collectManifestFiles()`. **Critical Caveat:** GitHub remote commit `96d7d9d656e093f5e921202d89164b4861def19a` retains the 9 historical Oct/Nov files until the owner commits/rewrites Git history remotely.
2. **Incomplete Publication Exclusions (`PUB-OBS-02`):**
   - *Critique:* Did `.gitignore`, backup scripts, or manifest excludes miss sensitive files or volatile runtime dirs?
   - *Result:* `.gitignore`, `workflow-policy.json`, `sandbox-backup.mjs`, and `release-integrity.mjs` (`MANIFEST_EXCLUSION_PATTERNS`) exclude `.tar.gz` backups, `quarantine/`, `public/assets/aistudio/`, `.env`, `.playwright-cli/`, `.tempmediaStorage/`, `.aistudio/`. Verified in isolated clean staging (`forbiddenExists: []`).
3. **Sensitive Content Inside Archive Files:**
   - *Critique:* Pre-4D-2 `.tar.gz` archives (`29` snapshots before `pre-4d-2` + `pre-4d-2`) physically retain historical copies of `public/assets/aistudio/`.
   - *Result:* Deliberately preserved privately inside `sandbox-storage/backups/` (and excluded from public manifests and `.gitignore`) per rollback-safety requirements, while post-cleanup snapshot `prompt-end-4d-2` excludes `quarantine/` and drops archive size from `~15.9 MB` to `~1.1 MB`. Do NOT upload `sandbox-storage/backups/*.tar.gz` to a public remote.
4. **Dependency Remediation Correctness (`DEP-OBS-01`):**
   - *Critique:* Did removing `@google/genai` break any import or leave indirect `ws` advisories?
   - *Result:* Verified `0` references to `@google/genai` across TS/JS/userscript sources; `bun.lock` regenerated (`6757d8...`), `bun audit --json` returns `{}` (`0` advisories), and `tsc --noEmit` + `vite build` + `171` unit tests + `1,246` E2E tests pass.
5. **Candidate Identity Gaps (`GOV-OBS-01`):**
   - *Critique:* Does excluding `PUBLICATION_MANIFEST.json`, `RECOVERY_METADATA.md`, and volatile state cause digest mismatch between `/app/applet` and a clean checkout?
   - *Result:* Clean staging simulation proved bit-for-bit identical `sourceManifestDigest` (`9085eb...`) and caught earlier fixture omissions in `harness-verification.test.ts` (`createTempStorageFixture` skipping `.md` files in `reviews/execution-4d-2/`, caught and fixed during `4D-2`).
6. **CI Acceptance Bypasses (`L-01`, `4D-1` Continuity):**
   - *Critique:* Are `.github/workflows/ci.yml` actions immutable and does CI enforce fail-closed verification?
   - *Result:* All 4 CI actions pinned to 40-char commit SHAs (`0` `workflowWarnings`); `ci.yml` invokes `npm run harness:gate:release -- --require-archives=false` cleanly; negative CLI checks confirm exit `2` on unknown IDs, mismatched digests, and blocked/halted executions.
7. **Incorrect Compatibility Classifications (`C-01..C-19`):**
   - *Critique:* Were any mocked `harness.js` checks inflated to `PASS`? Also catch script-vs-doc drift!
   - *Result:* Self-review caught an ID/label mismatch between an early draft of `scripts/host-compat-verify.mjs` (`C-02`..`C-19`) and `COMPATIBILITY_TEST_MATRIX_4D2.md` (`C-02`..`C-19`) and aligned `host-compat-verify.mjs` 1:1 with the authoritative specification. Strictly `3 PASS` / `8 PARTIAL` / `8 BLOCKED`; `hostCompatibilityCompleted: false`.
8. **Authentication Exposure (`I-01` / `SEC-OBS-05`):**
   - *Critique:* Is Live WebSocket `?key=` or plaintext browser key storage minimized away prematurely?
   - *Result:* No. `CREDENTIAL_HANDLING_AND_PRIVACY_ASSESSMENT.md` candidly documents client BYO-key exposure (`?key=` on WebSocket handshake, plaintext `GM_getValue` / `localStorage`), evaluates Gemini `v1alpha/auth_tokens` ephemeral tokens as a future backend option, and retains `Accepted limitation, subject to final release approval`.
9. **Userscript-Manager Isolation (`SEC-OBS-04`, `C-04`, `C-05`):**
   - *Critique:* Can mocked `shim.js` prove Tampermonkey `@connect` prompts or Violentmonkey sandbox boundaries?
   - *Result:* No; explicitly classified `BLOCKED` and handed off to `HOST_ASSISTED_COMPATIBILITY_HANDOFF.md` + `scripts/run-host-compat.ps1`. Verified zero raw `outerHTML` / `innerHTML` / page-global test-hook leaks locally (`SEC-OBS-04`).
10. **Storage Migration & `STORE-OBS-02`:**
    - *Critique:* Did legacy paths still bypass `safeGmSet` or `simulator-storage.ts` under future-schema deferral (`version > 1`)?
    - *Result:* Yes — initial code inspection caught remaining direct `GM_setValue`/`GM_deleteValue` helpers in `.user.js` and `50` raw `localStorage.setItem`/`removeItem` calls in `src/App.tsx`. All were routed through `safeGmSet`/`safeGmDelete` and `safeSimSetString`/`safeSimRemove`/`saveSimDraft` with regression tests (`Test 131`, `F-10D.11`). Physical TM/VM upgrade still requires host `C-17`.
11. **Cross-Tab Consistency (`STORE-OBS-01`, `C-10`):**
    - *Critique:* Simulator/Node `vm` tests verify 0-echo-loop logic, not physical Chrome/Firefox extension cross-tab latency.
    - *Result:* Classified `C-10` as `BLOCKED` pending real host 2-tab test.
12. **Async Cancellation & Live WebSocket Fix (`ASYNC-OBS-03`, `C-13`):**
    - *Critique:* Why did live `gemini-3.8-live` testing expose a bug missed by earlier mocked tests?
    - *Result:* Earlier mocked tests only tested string arguments to `buildLiveFollowUpSetupPayload` / `startLiveFollowUpSession`, whereas real interactive sessions could pass options objects (`models/[object Object]`) and needed `serverContent.outputTranscription.text` extraction. Fixed in `.user.js` + `userscript-helpers.ts` (`Test 131`) and verified live against `wss://generativelanguage.googleapis.com` (`{"setupComplete": {}}`), while real `GM_xmlhttpRequest.abort()` remains `ASYNC-OBS-03-HOST-ABORT` (`C-04`).
13. **External URL Handling (`SEC-OBS-01`):**
    - *Critique:* Do Wikimedia Commons live payloads satisfy scheme/link safety?
    - *Result:* Verified `3/3` live `commons.wikimedia.org` results through `resolveCommonsVisualAsset()` and `safeExternalUrl()`; `noopener noreferrer` + `no-referrer` enforced, noting target site trust beyond scheme validation cannot be guaranteed statically.
14. **Regression Test Quality:**
    - *Critique:* Were any assertions weakened or test files skipped?
    - *Result:* Zero weakened assertions, zero skipped tests (`171/171` unit, `1,246/1,246` E2E), and `createMiniCandidateRepoFixture()` was upgraded so `execution-4d-2` integrity tests run end-to-end against full isolated fixtures.

**Self-Adversarial Disposition:** Approve **sandbox workstream completion only** (`sandbox-verified-host-compat-pending`). Public release and `releaseApproved` MUST remain **`false`** until host compatibility (`C-01..C-19`), owner privacy/Git-history disposition (`96d7d9d6`), independent review (`REV-OBS-01`), and owner security signoff (`I-01`) complete.
