# Modular Userscript Source (`userscript/src/`)

This directory splits the 37,600-line `youtube-feed-summariser.user.js` runtime into 40+ cohesive domain modules ordered by `userscript/manifest.json`:

| Module | Domain |
|---|---|
| `00-core-bootstrap-and-overlay.js` | Metadata header, test bootstrap allowlist, safe diagnostics, overlay stacking/ARIA/Escape/focus-trap core |
| `01-storage-and-retention.js` | Storage namespace classification, retention taxonomy, cache index reconciliation, safe `GM_*` wrappers |
| `02a-dom-icons-and-formatting.js` | Trusted-Types DOM builders, SVG icons, math formatting, editorial blocks & chapter chunking |
| `02b-chapters-exports-and-speech.js` | Text/JSON/Markdown/PDF exports, speech prep, transcript cues & follow-up search |
| `03a-podcast-core.js` | Multi-host Podcast Studio core, prompt builders, deterministic episode fallback & follow-up version helpers |
| `03b1-persistence-and-themes.js` | Storage/persistence helpers, TTS & theme/formatting prefs, waveform math & Material You accent math |
| `03b2-models-tts-and-followup.js` | Model catalogs, Gemini error classification, WAV/TTS builders, follow-up turns/branches & Decisions helpers |
| `04a-frames-themes-personas-watch.js` | Heatmap/frame selection, app theme/accent tokens, alt-title modes, summary personas & watch-page title syncing |
| `04b-caches-ratings-and-window-bounds.js` | Alt-title/draft caches, history visibility/scope/ratings, floating window bounds & drag/resize interactions |
| `04c-history-search-and-tags.js` | Cross-video history multi-token search, Q&A hit snippets, facet counts & tag filtering |
| `05a-settings-export-and-sanitization.js` | Settings export/import schema validation, API key normalization & prototype-safe sanitization |
| `05b-transcript-parsing-and-alt-titles.js` | Caption track parsing, sponsor stripping, alt-title generation, watch metadata & visual markers |
| `05c-cache-prefs-and-podcast-store.js` | Chat cache index, model/translate/TTS/podcast preferences & episode persistence |
| `05d-tts-voice-and-url-security.js` | TTS playback/rate helpers, voice input capability, URL/image security (`H-01`) & exclusive media |
| `05e-async-gemini-and-decisions.js` | Async cancellation (`H-04`), model availability cache, Decisions coordinator, DeArrow comparison & Gemini API calls |
| `05f-storyboard-frames-and-commons.js` | Storyboard & heatmap caching/fetching, best thumbnail frame selection, Commons SVG schematic & image search |
| `05g-transcript-fetch-and-youtube-ask.js` | `fetchWithTimeout`, Route A/B transcript fetch, iframe media silencer, `getTranscriptText` & YouTube Ask provider |
| `06a-markdown-factcheck-and-visuals.js` | Markdown DOM renderer, visual card builders, fact-check pass & visual coordinator |
| `06b-tts-images-and-producer.js` | Neural TTS & translation helpers, AI image pipeline, fallback retry policy & core `produce()` |
| `07a1-overlay-manager-and-window-core.js` | Overlay manager, focus traps, `SummaryWindow` constructor, serialization, prompt builders, `onDone` & async cancel/job start |
| `07a2-window-dock-bounds-and-header.js` | Dock tabs, focus/minimize/close lifecycle, window bounds/drag/resize, player seeking, modals & header UI |
| `07b1-window-toolbar-and-tts-controls.js` | Summary toolbar, options row, TTS controls bar, voice picker & speed/volume/pitch setters |
| `07b2-window-tts-playback-engine.js` | Transcript cue highlighting, Web Speech progress timer, neural/browser TTS playback engine, waveform animation & TTS UI sync |
| `07c1-window-composer-and-options.js` | Advanced panel, options controls, follow-up composer layout, usage meters & incremental UI sync |
| `07c2-window-followup-engine.js` | Follow-up query dispatch, Gemini live WS sessions, voice mic input, turn manipulation & translation |
| `07d1-window-body-render.js` | Body render signature & `renderBody` summary/transcript/follow-up layout |
| `07d2-window-ratings-transcript-and-speech.js` | Response rating bar, transcript search/highlight, follow-up highlights & per-turn speech |
| `07e1-window-podcast-engine.js` | Multi-host Podcast Studio generation, playback, audio prefetch, voice input & cancellation |
| `07e2-window-podcast-ui.js` | Multi-host Podcast Studio UI, host roster customization, waveform visualizer & turn cards |
| `07f-window-readability-and-exports.js` | Mode/cache sync, Readability view, YouTube theme observer, export menu & `renderAll` |
| `08a1-settings-dialog-general.js` | Settings Control Center dialog shell, category filter, Appearance, Video Summaries & Alt Titles sections |
| `08a2-settings-dialog-media-and-keys.js` | Settings dialog Podcast, Transcription/TTS, History/Dock, API Keys, Custom Models & Import/Export sections |
| `08b-dialogs-menus-and-chrome.js` | Fullscreen dock sync, History dialog, Quick Menu, lightbox, confirm dialog, topbar & 3-dot menu integration |
| `09a-alt-titles-and-thumbnails.js` | Alt-title generation, DeArrow DOM/SVG detection & syncing, paired AI thumbnail frames |
| `09b1-feed-cards-and-titles.js` | Channel rules UI, feed card processing, AI/DeArrow title switching & card refresh |
| `09b2-feed-observers-and-css.js` | Feed visibility/mutation observers, idle scheduling & injected feed CSS |
| `10a1-styles-tokens-and-shell.js` | Shadow DOM stylesheet tokens, window shell, ratings & theme-sepia base CSS |
| `10a2-styles-podcast-and-transcript.js` | FEAT-07 Podcast Studio & transcript highlight CSS |
| `10b1-styles-controls-and-thread.js` | Buttons, options, advanced panel & follow-up thread CSS |
| `10b2-styles-composer-and-history.js` | Composer, context badges & History dock/dialog CSS |
| `10c-styles-readability-themes-and-shadow.js` | Readability themes, export popover, Material You light overrides & `ensureHostAndShadow()` |
| `11-events-sync-and-init.js` | Keyboard/global events, cross-tab `GM_addValueChangeListener` sync, startup reconciliation & bootstrap |

## Commands

- Assemble single-file userscript: `npm run build:userscript`
- Verify zero drift against `youtube-feed-summariser.user.js`: `npm run verify:userscript-sync`
