# L-01 — Metadata Accuracy, Package Organization & Historical Artifact Provenance

- **Finding:** `L-01` (*Metadata capability declaration and nested `YouTube-Feed-Summariser/` directory provenance*)
- **Authoritative Version:** `2.12.0` (verified locked identically across all manifests and UI surfaces)

---

## 1. AI Studio `metadata.json` Assessment

Current `/metadata.json`:
```json
{
  "name": "YouTube Feed Summariser (Gemini)",
  "description": "Tampermonkey and Violentmonkey userscript v2.12.0 with dockable Gemini video summaries, DeArrow-aware non-clickbait titles paired with representative frame and heatmap thumbnails, interactive transcripts, multi-host podcasts, and Readability/Markdown/JSON exports.",
  "requestFramePermissions": [],
  "majorCapabilities": ["MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API"]
}
```
- **Assessment of `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API`:**
  - Inspected `/app/applet` server/runtime code: there is **no** Express server entrypoint (`server.ts`/`server.js`), no `/api/*` backend proxy routes, and no runtime import of `@google/genai` or `express`/`dotenv`.
  - Both the **Userscript** (`youtube-feed-summariser.user.js`) and the **React Simulator** (`src/App.tsx`) operate purely client-side using user-supplied Gemini API keys (`GM_setValue` / `localStorage`) calling Google's Gemini endpoints directly (`generativelanguage.googleapis.com` via `GM_xmlhttpRequest`, `fetch`, or `WebSocket`).
  - However, `metadata.json` is proprietary **Google AI Studio Build** host platform metadata, and platform build constraints explicitly mandate retaining `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` for AI Studio container compatibility.
  - **Disposition (L-01 Action):** **Preserve `metadata.json` unchanged** (do NOT remove `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` without authoritative platform documentation confirming safe removal) and explicitly document in `README.md` and `PROJECT_MEMORY.md` that this declaration reflects AI Studio Build host metadata rather than a server-side Gemini proxy in the standalone browser userscript or Vite SPA.

---

## 2. Historical `YouTube-Feed-Summariser/` Directory Provenance

Inspected `/YouTube-Feed-Summariser/`:
- Contains exactly 3 static metadata/documentation files (`LICENSE`, `README.md`, `TAGS.md`) and **zero** `.py` source files, `requirements.txt`, or `summarize.py`.
- `diff -u LICENSE YouTube-Feed-Summariser/LICENSE` confirms **byte-for-byte identical** MIT License (`Copyright (c) 2026 Maniesh NR`) to root `/LICENSE`.
- `YouTube-Feed-Summariser/README.md` (`36` lines) describes a conceptual/template Python CLI utility (`python summarize.py <youtube-playlist-url>`, `pip install -r requirements.txt`) matching `TAGS.md` (`youtube`, `summarization`, `api`, `python`).
- **Provenance Classification:** Retained **historical upstream repository / pre-userscript template artifact** carrying the original `MIT License © 2026 Maniesh NR` attribution and initial repo metadata. It is **not** part of the Vite build (`dist/`), TypeScript Simulator runtime, or `youtube-feed-summariser.user.js` distribution.
- **Disposition:** Preserve `YouTube-Feed-Summariser/` intact (no deletion of historical attribution or license material) and clarify its non-runtime historical provenance cleanly in `/README.md` and `/PROJECT_MEMORY.md`. Also ensure `tsconfig.json` / packaging notes reflect that only `/youtube-feed-summariser.user.js` is distributed to Tampermonkey/Violentmonkey and only `src/` -> `dist/` is compiled for the React Simulator.

---

## 3. Package, Build & Entry-Point Organization

| File / Surface | Current Role | Accuracy & Version Check (`2.12.0`) |
|---|---|---|
| `youtube-feed-summariser.user.js` | Standalone Tampermonkey/Violentmonkey distribution artifact (`@name YouTube Feed Summariser (Gemini)`, `@namespace local.yt-feed-summariser`, `@match https://www.youtube.com/*`, `@noframes`, `@run-at document-idle`) | `@version 2.12.0`, `CONFIG.version: '2.12.0'` — **Exact Match** |
| `package.json` | Root workspace & build/test manifest (`"name": "react-example"`, `"private": true`, `"type": "module"`) | `"version": "2.12.0"` — **Exact Match** (note `"name": "react-example"` reflects AI Studio React starter provenance; kept `"private": true` cleanly) |
| `index.html` | Vite SPA HTML entrypoint for React Simulator | Title & description align with `2.12.0` and `metadata.json` — **Exact Match** |
| `vite.config.ts` | Static SPA build with `@vitejs/plugin-react` & `@tailwindcss/vite`; HMR gated via `DISABLE_HMR` | Builds clean `dist/` (`index.html` + hashed JS/CSS assets) — **Clean** |
| `tsconfig.json` | `tsc --noEmit` config (`excludes: ["dist"]`) | Clean (`0` errors on `npm run lint`) |
| `.env.example` | Documents `GEMINI_API_KEY` & `APP_URL` template env vars for AI Studio hosted mode | Safe (contains no live secrets) |
| `update_memory.py` | Optional local Git commit log sync helper for `PROJECT_MEMORY.md` | Gracefully exits when `.git` absent |
| `dist/` | Ignored build output (`.gitignore` excludes `dist/`) | Clean single-bundle SPA output; zero test fixtures or `.user.js` leaks into bundle |
| Included vs. Excluded Public Artifacts Note | `sandbox-storage/backups/*.tar.gz` (`390.05 MiB`), `.tempmediaStorage/`, `.aistudio/`, and historical HTML pastes (`public/assets/aistudio/Paste_*`) are NOT currently ignored by `.gitignore` | Preserved locally untouched in 4D-1; explicitly flagged in Publication Manifest & Checklist for owner `.gitignore` review before GitHub push |
