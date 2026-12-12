# Execution 4B / 4B-R2 Spec — `H-01` External URL Source-to-Sink Inventory & Sanitization Policy

- **Finding:** `H-01` (High)
- **Status:** **IMPLEMENTED & LOCALLY VERIFIED (Execution 4B-R2)** — Publication pending AI Studio GitHub push; superseded earlier 4B preflight halt notice.

---

## 1. Shared URL & Media Policy Specification

When Execution 4B implementation resumes after publication, define and export shared pure helpers in `src/utils/userscript-helpers.ts` with 1:1 VM-tested parity in `youtube-feed-summariser.user.js`:

1. **`safeExternalUrl(rawUrl, options?)` / `isSafeHttpUrl(rawUrl)`**
   - Trim whitespace and strip ASCII control chars (`\u0000-\u001F`, `\u007F`) before parsing.
   - Reject scheme-relative URLs (`//example.com`), bare relative paths (unless explicitly opted in for `/watch?v=...` internal handlers), empty strings, and dangerous/unsupported schemes (`javascript:`, `vbscript:`, `file:`, `data:`, `blob:`, `about:`).
   - Parse with `new URL(candidate)` and accept **strictly** `protocol === 'http:' || protocol === 'https:'` with non-empty `hostname`.
   - Normalize/return canonicalized `url.href`; return `null` on failure.

2. **`sanitizeYouTubeVideoId(rawId)`**
   - Reject empty strings, path separators (`/`, `\`), query/fragment delimiters (`?`, `#`, `&`), and whitespace.
   - Accept standard YouTube IDs (`^[A-Za-z0-9_-]{1,64}$`, covering both standard 11-char IDs and test fixture IDs like `v1`, `D_quantum_101`).
   - All external watch URLs MUST use `encodeURIComponent(validId)` or fall back safely to disabled UI / no-op instead of interpolated raw `videoId`.

3. **`isSafeGeneratedImageUrl(rawUrl)`**
   - Separate from external navigation URLs!
   - Allows:
     - Verified HTTP(S) image URLs via `safeExternalUrl(rawUrl)`, OR
     - Strictly matched raster data URLs `^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$` (explicitly rejecting `data:image/svg+xml` and `data:text/html` for untrusted AI/model payloads).
   - **Never** pass generated `data:image/*` URLs to `window.open(...)` — clicking a generated image card opens an in-app accessible **Image Lightbox / Modal** inside the shadow DOM / React Simulator (`max-width`, download button via internal `blob:`, Escape/close support).

---

## 2. Exhaustive Source-to-Sink Inventory

| # | Runtime | Source Expression | Current Line (3E / Current) | Sink | Classification | Planned 4B Action |
|---|---|---|---|---|---|---|
| 1 | Userscript | `imgData.url` (`win.images['i' + marker.index]`) | `12308` / `12419` | `onclick: () => window.open(imgData.url, '_blank', 'noopener,noreferrer')` & `<img src>` | `GENERATED_IMAGE_PREVIEW` (High risk if `window.open` navigates top-level `data:` or malicious URL) | Validate `<img src>` via `isSafeGeneratedImageUrl`; replace `window.open` click handler with in-shadow image lightbox + validated download. |
| 2 | Userscript | `res.fileUrl` (Wikimedia Commons API `info.descriptionurl \|\| p.fullurl`) | `10950`, `12283`, `12291` / `11061`, `12394`, `12402` | `window.open(res.fileUrl, '_blank', 'noopener,noreferrer')` & `<a href={res.fileUrl}>` | `EXTERNAL_HTTP_API` | Normalize `res.fileUrl` through `safeExternalUrl` before assigning anchor `href` or `onclick`; fall back to safe encoded `searchPageUrl` / plain text if invalid. |
| 3 | Userscript | `res.thumbUrl` (Wikimedia Commons API `info.thumburl`) | `10949`, `12389` | `<img src={res.thumbUrl}>` | `EXTERNAL_HTTP_API` | Validate `thumbUrl` with `safeExternalUrl` inside `searchCommons()` before returning; invoke `renderCommonsFallback()` if missing/unsafe. |
| 4 | Userscript | `match[6]` (Markdown `[text](https?:...)`) & `domToMarkdown` `/redirect?q=` unwrap | `12273`, `11785` | `<a href={match[6]} target="_blank" rel="noopener noreferrer">` | `UNTRUSTED_MARKDOWN_LINK` | Run `safeExternalUrl(finalHref)` in `domToMarkdown` AND inside `renderMarkdownToDom` before rendering `<a>`; render plain `<span>` if invalid. |
| 5 | Userscript | `s.uri` (Fact-check / grounding sources) | `19302`, `21758` (grep verify exact anchors) | `<a href={s.uri}>` | `EXTERNAL_GROUNDED_SOURCE` | Pass `s.uri` through `safeExternalUrl`; render disabled/non-link label if invalid. |
| 6 | Userscript | `https://www.youtube.com/watch?v=${this.videoId}` in header/title actions | `14808`, `15137` / `14930`, `15288` | `window.open(..., '_blank')` | `YOUTUBE_WATCH_POPUP` (missing `noopener,noreferrer` & `encodeURIComponent`) | Use `safeWatchUrl(this.videoId)` + `'noopener,noreferrer'` in `window.open`; verify `win.opener === null` intent. |
| 7 | Userscript | `https://www.youtube.com/watch?v=${item.videoId}` (Dock/History anchors) | `19075`, `24306`, `24355` | `<a href="..." target="_blank" rel="noopener noreferrer">` | `YOUTUBE_WATCH_ANCHOR` (unencoded `videoId`) | Use `safeWatchUrl(item.videoId)` (`encodeURIComponent(validId)`). |
| 8 | Userscript | `blobUrl = URL.createObjectURL(blob)` (`downloadBlobFile` / export `.txt` / `.md` / `.json`) | `1041`, `1134`, `1589`, `23792` | Synthetic `<a download href={blobUrl}>` | `INTERNAL_TRUSTED_BLOB` | **Allow explicitly** — self-created download object URLs revoked after click; do not restrict with `safeExternalUrl`. |
| 9 | Userscript | `buildCommonsSchematicSvg` | `12369` | Local SVG DOM node (`createElementNS`) | `INTERNAL_TRUSTED_SVG` | **Allow explicitly** — static/escaped local SVG fallback with no network URI execution. |
| 10 | Simulator (`FloatingSummaryWindow.tsx`) | `src.uri` (Fact-Check sources), `s.uri` (Ask Follow-up sources) | `1789`, `2312` / `1860`, `2383` | `<a href={uri} target="_blank" rel="...">` | `EXTERNAL_GROUNDED_SOURCE` | Gate with `safeExternalUrl`; if invalid render `<span>` with text only; upgrade `:2385` `rel="noreferrer"` -> `rel="noopener noreferrer"`. |
| 11 | Simulator (`FloatingSummaryWindow.tsx`) | `turn.imageUri` (Ask diagram preview) | `2364-2376` | `<img src={turn.imageUri}>` | `GENERATED_IMAGE_PREVIEW` | Validate `isSafeGeneratedImageUrl(turn.imageUri)`; add click-to-enlarge safe in-app lightbox modal (never `window.open(dataUrl)`). |
| 12 | Simulator (`FloatingSummaryWindow.tsx`) | `https://www.youtube.com/watch?v=${video.id}` | `679`, `924`, `1022`, `1384` | `<a href>` / thumbnail / open watch link | `YOUTUBE_WATCH_ANCHOR` | Use shared `safeWatchUrl(video.id)` with `encodeURIComponent` and `rel="noopener noreferrer"`. |
| 13 | Simulator (`FloatingSummaryWindow.tsx`) | Wikimedia `https://commons.wikimedia.org/...?search=...` | `1753` | `<a href>` | `ENCODED_STATIC_SEARCH_URL` | Keep `encodeURIComponent` + `rel="noopener noreferrer"`. |
| 14 | Simulator (`HistoryDock.tsx`) | `https://www.youtube.com/watch?v=${item.id}` | `250`, `288` | `<a href target="_blank" rel="noopener noreferrer">` | `YOUTUBE_WATCH_ANCHOR` | Use shared `safeWatchUrl(item.id)`. |
| 15 | Simulator (`ReadabilityModal.tsx`) | `s.uri` (Fact-check sources) | `475` | `<a href={s.uri} target="_blank" rel="noopener noreferrer">` | `EXTERNAL_GROUNDED_SOURCE` | Filter/sanitize `s.uri` with `safeExternalUrl`; render plain span if rejected. |

---

## 3. Residual Risk Disclosure

Client-side URL scheme validation guarantees that `javascript:`, `data:text/html`, `vbscript:`, `file:`, and malformed schemes are neutralized at render/open sinks and that external tabs receive `noopener noreferrer` opener isolation. It **cannot** guarantee the safety of content hosted on third-party HTTP(S) destinations returned by grounded web search or Wikimedia redirects beyond scheme enforcement.
