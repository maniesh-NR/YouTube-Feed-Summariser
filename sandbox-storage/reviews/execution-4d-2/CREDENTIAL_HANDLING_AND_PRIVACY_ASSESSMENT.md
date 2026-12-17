# Execution 4D-2 — `I-01` Credential Handling, Ephemeral Token Architecture & Privacy Assessment

- **Execution ID:** `execution-4d-2-compatibility-and-publication-hygiene`
- **Architecture Rule Preserved:** Retained pure client-side BYO-key operation (zero mandatory hosted backend or broad auth rewrite in `4D-2`). UI `••••` masking is **never** equated to encryption at rest, and remaining credential-handling risks are explicitly marked for owner release disposition rather than waived on the owner's behalf.

---

## 1. Revalidation Summary Across All Credential Paths (`v2.12.0`)

| Surface | Revalidated Behavior in `4D-2` | Status |
|---|---|---|
| **REST Transport (`x-goog-api-key`)** | Verified live `/v1beta/models` and `:generateContent` authenticate via `x-goog-api-key` header (zero URL `?key=` on REST). Invalid-key probe `400` stripped cleanly by `redactSensitiveLogText()` (`rawErrorContainsFakeKey: false`). | Preserved & Live-Tested |
| **Live WebSocket (`BidiGenerateContent`)** | Browser `WebSocket` constructor still requires `?key=<apiKey>` on `wss://` because browsers forbid custom WebSocket request headers. Fixed object-argument `setup` bug so Live session establishes cleanly. Logs redact `?key=` & `AIza*`. | Accepted Architectural Limitation |
| **Local Storage (`GM_getValue` / `localStorage`)** | Userscript `GM_getValue('keys')` relies on TM/VM extension isolation (plaintext under profile). Simulator `localStorage['yt_sim_api_keys']` is **plaintext JSON** (`••••` is display masking only); all `App.tsx` direct `localStorage.setItem` calls now route safely through `STORE-OBS-02` future-schema guards. | Accepted Limitation (Require Owner Signoff) |
| **Exports & Privacy Hygiene** | Default Settings JSON export (`includeApiKeys: false`) omits API keys and warns when toggled on. Public source & `dist/` cleaned of all 12 `public/assets/aistudio/` pastes (`verifyPublicationHygiene()` enforces zero non-synthetic secrets). | Hardened in `4D-2` |
| **Test Surface Isolation** | `__YTAIS_TEST_HARNESS_CAPABILITY__` checks lexical closures only (`hasGenuineHarnessBinding`), rejecting `window`/`globalThis` injection from host YouTube scripts. | Intact (`SEC-OBS-04`) |

---

## 2. Gemini Ephemeral Tokens Architecture Contrast (`Section 18` Research)

Verified directly against current Google Gemini API documentation (`client.auth_tokens.create()` on `v1alpha`):

| Property | 1. Direct Client-Side BYO-Key *(Current App)* | 2. Trusted Backend Ephemeral Token Provisioning (`v1alpha/auth_tokens`) | 3. Full Server-Side API Proxying |
|---|---|---|---|
| **How Live WSS Connects** | Client connects directly to `generativelanguage.googleapis.com/.../BidiGenerateContent?key=<long-lived-key>` | Tiny stateless server calls `auth_tokens.create()` with owner key, returns short-lived single-session `auth_tokens/...` string; client connects directly to `BidiGenerateContentConstrained?access_token=<ephemeral-token>` | Client sends audio/text to owner backend, which maintains persistent upstream connection to Gemini and relays every frame |
| **Media / Audio Relay Load** | Zero server relay | **Zero media relay** (ephemeral-token minting service does *not* proxy the Live API conversation!) | Full bandwidth/latency relay on owner server |
| **Key Exposure Window** | Long-lived user key held in extension/`localStorage` & WSS URL query | Short-lived constrained token (`uses=1`, short TTL) — permanent key never touches client DOM/WSS | Permanent key never touches client at all |
| **Hosting Cost / User Model** | Zero developer infrastructure; each user uses own free Gemini quota | Requires developer-hosted authenticated minting endpoint + developer/user OAuth billing attribution | Requires full stateful WebSocket backend + billing/abuse controls |

- **Assessment:** Ephemeral tokens (`auth_tokens.create()`) represent a valuable **optional future security enhancement (`Execution 5+`)** for an authenticated SaaS/hosted companion backend because they eliminate permanent client keys on Live WebSocket connections *without* forcing the backend to proxy real-time audio/video streams. However, adding it to a standalone serverless Tampermonkey userscript would force hosted backend dependency and remove zero-server BYO-key operation, so preserving BYO-key now is the right architectural decision.

---

## 3. Release Risk-Disposition Summary (`I-01`)
- **Disposition:** **`Accepted limitation, subject to final release approval`**.
- **Owner Must Explicitly Accept Prior to Public Release (`v2.12.0`):**
  1. Live WebSocket `?key=` URL query presence inside active user network traces.
  2. Plaintext extension/`localStorage` storage under user browser profiles (`README.md` prominently advises dedicated billing-capped keys and forbids untrusted shared-machine Simulator use).
  3. Remote Git history caveat (`96d7d9d6` contains historical Nov 3 / Nov 4 HTML captures until overwritten/purged on GitHub).
