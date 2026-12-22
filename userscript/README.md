# Modular Userscript Source (`userscript/src/`)

This directory splits the 37,143-line `youtube-feed-summariser.user.js` runtime into 20 cohesive domain modules ordered by `userscript/manifest.json`:

| Module | Domain |
|---|---|
| `00-core-bootstrap-and-overlay.js` | Metadata header, test bootstrap allowlist, safe diagnostics, overlay stacking/ARIA/Escape/focus-trap core |
| `01-storage-and-retention.js` | Storage namespace classification, retention taxonomy, cache index reconciliation, safe `GM_*` wrappers |
| `02-dom-format-and-exports.js` | Trusted-Types DOM builders, math/editorial formatting, chapter chunking, Text/JSON/Markdown exporters |
| `03-podcast-and-persistence.js` | Multi-host Podcast Studio core, theme/accent palettes, Gemini error/TTS/live/decision & DeArrow comparison helpers |
| `04-frames-features-and-window-bounds.js` | Heatmap/frame selection, FEAT-01/02/03, floating window bounds & drag/resize interactions |
| `05a-settings-export-and-sanitization.js` | Settings export/import schema validation, API key normalization & prototype-safe sanitization |
| `05b-transcript-parsing-and-alt-titles.js` | Caption track parsing, sponsor stripping, alt-title generation, watch metadata & visual markers |
| `05c-cache-prefs-and-podcast-store.js` | Chat cache index, model/translate/TTS/podcast preferences & episode persistence |
| `05d-tts-voice-and-url-security.js` | TTS playback/rate helpers, voice input capability, URL/image security (`H-01`) & exclusive media |
| `05e-async-gemini-media-and-transcript-fetch.js` | Async cancellation (`H-04`), Gemini & Decisions API calls, storyboard frames, transcript fetch & YouTube Ask |
| `06-renderer-media-and-producer.js` | Markdown DOM renderer, fact-check pass, visual coordinator, neural TTS & image pipelines, core producer |
| `07a-overlay-and-window-shell.js` | Overlay manager, focus traps, `SummaryWindow` constructor, persistence, async workflows, dock tabs, bounds/header |
| `07b-window-toolbar-and-tts.js` | Summary toolbar, options row, TTS controls, Web Speech progress timers, waveform animation, rate/mute/feedback |
| `07c-window-composer-and-followups.js` | Advanced panel, follow-up composer, live WS follow-ups, voice input, follow-up lifecycle & translation |
| `07d-window-body-and-transcript.js` | Body render signature, `renderBody`, response rating bar, transcript search/highlight & match jumping |
| `07e-window-podcast-readability-and-exports.js` | Multi-host Podcast Studio UI, Readability view, YouTube theme sync, export menu & `renderAll` |
| `08-dialogs-menus-and-chrome.js` | Settings Control Center, History dialog, Quick Menu, lightbox, confirm dialog, 3-dot menu integration |
| `09-alt-titles-and-feed.js` | Auto-title generation, DeArrow coexistence, feed card processing & Watch Page sync |
| `10-styles-and-shadow-root.js` | Shadow DOM stylesheet & Material You CSS tokens |
| `11-events-sync-and-init.js` | Keyboard/global events, cross-tab `GM_addValueChangeListener` sync, startup reconciliation & bootstrap |

## Commands

- Assemble single-file userscript: `npm run build:userscript`
- Verify zero drift against `youtube-feed-summariser.user.js`: `npm run verify:userscript-sync`
