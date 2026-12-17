# Execution 4D-2 — Live Service Verification Results (`Gemini`, `Wikimedia`, `YouTube`)

- **Authorization & Safety Rule:** All live checks used bounded, minimal public/synthetic requests via the authorized sandbox `GEMINI_API_KEY` environment variable. **Zero credentials, `?key=` URLs, private tokens, or account cookies were written to source files, tests, logs, or reports.**

---

## 1. Live Gemini Model Discovery (`/v1beta/models`)
- **HTTP Status:** `200 OK` (`71` total models returned).
- **Configured Model Inventory Check (`17` unique model IDs across `CONFIG`):**
  - **Present / Live (`16/17`):**
    - Text / Summarize / Follow-up / Fact-Check (`8/8`): `gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3-flash-preview`, `gemini-flash-latest`, `gemini-flash-lite-latest`, `gemma-4-31b-it`, `gemma-4-26b-a4b-it`
    - Transcribe (`3/3`): `gemini-3.5-transcribe`, `gemini-3.5-transcribe-live`, `gemini-3.5-live-translate-preview`
    - Image (`1/1`): `gemini-3.1-flash-lite-image`
    - Live (`2/2`): `gemini-3.8-live`, `gemini-3.8-live-extended-thinking`
    - TTS (`3/4`): `gemini-3.8-flash-tts` *(primary default)*, `gemini-2.5-flash-preview-tts`, `gemini-2.5-pro-preview-tts`
  - **Absent (`1/17`):** `gemini-3.8-flash-tts-preview` (`TTS_MODELS` index `1`, second fallback). Kept in `TTS_MODELS` solely to preserve 4-model UI dropdown parity; primary `gemini-3.8-flash-tts` and lower rungs are live and retry/cascade past HTTP `404` without blocking playback.

## 2. Live Gemini REST (`generateContent` & Error Sanitization)
- **Valid bounded call (`gemini-flash-lite-latest`):** `200 OK`, reply `"OK"` (`9` total tokens).
- **Invalid-key diagnostic call (disposable synthetic fake string):** Returned HTTP `400 INVALID_ARGUMENT`; `redactSensitiveLogText()` scrubbed key patterns cleanly (`rawErrorContainsFakeKey: false`).

## 3. Live Gemini Live WebSocket (`v1alpha...BidiGenerateContent`)
- **Defect Uncovered & Remediated (`C-13`):**
  - Pre-fix `buildLiveFollowUpSetupPayload` / `startLiveFollowUpSession` accepted string parameters while an options-object call signature produced malformed `setup.model = "models/[object Object]"`, and server audio/text transcription frames needed `serverContent.outputTranscription.text` extraction.
  - Applied synchronized fix across `youtube-feed-summariser.user.js` and `src/utils/userscript-helpers.ts`, verified via Unit Test `131` (AUD-08 VM parity) & Contract Test `F-10D.11`.
- **Live Verification Post-Fix:**
  - Handshake with `setup: { model: "models/gemini-3.8-live", generationConfig: { responseModalities: ["AUDIO"] } }` returned **`{"setupComplete": {}}`** and closed cleanly (`code: 1000`, `ok: true`).
  - Verified server rejects text-only modality on `gemini-3.8-live` with WebSocket close `1007` (aligning cleanly with `AUDIO` + `outputAudioTranscription: {}` setup payload).

## 4. Authoritative Gemini Ephemeral Token Research (`Section 18`)
- Confirmed via `ai.google.dev` Gemini API documentation (`client.auth_tokens.create()` in `v1alpha`): short-lived constrained `auth_tokens/...` tokens can authenticate `BidiGenerateContentConstrained?access_token=...` without exposing permanent API keys in client memory/URLs **or** requiring the backend to relay full media/audio streams — documented as a future architecture enhancement under `I-01`.

## 5. Live Wikimedia Commons API (`commons.wikimedia.org`)
- **Bounded public search (`"solar panel"` / `srnamespace=6` + `imageinfo`):** `200 OK`, returned `3` licensed results (`CC BY-SA 4.0` and `CC0`).
- **Helper Resolution:** All `3/3` results passed production `resolveCommonsVisualAsset()` & `safeExternalUrl()` (`ok: true`, `useFallback: false`, `hasThumbUrl: true`, `hasFileUrl: true`).

## 6. Live YouTube Watch DOM & CSP / Trusted Types Check
- **Target:** Public video `https://www.youtube.com/watch?v=aqz-KE-bpKQ` (*Big Buck Bunny* CC): `200 OK`.
- **DOM & Policy Observations:**
  - Response header enforces `require-trusted-types-for 'script'`.
  - In browser context: `window.trustedTypes: true`, `defaultPolicy: false`, `ytd-watch-metadata: true`, `video.html5-main-video: true`, `#above-the-fold: true`, `#below: true`.
  - Confirms userscript's strict zero-`innerHTML` (`h()`/`hSvg()`/`clearEl()`) policy aligns with live YouTube enforcement and core watch anchors remain intact.
