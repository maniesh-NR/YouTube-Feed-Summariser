# Modular Userscript Source (`userscript/src/`)

This directory splits `youtube-feed-summariser.user.js` into 64 cohesive domain modules ordered by `userscript/manifest.json`:

| Module | Domain |
|---|---|
| `00-core-bootstrap-and-overlay.js` | Metadata header, test bootstrap allowlist, safe diagnostics, overlay stacking/ARIA/Escape/focus-trap core |
| `01-storage-and-retention.js` | Storage namespace classification, retention taxonomy, cache index reconciliation, safe `GM_*` wrappers |
| `02a-dom-icons-and-formatting.js` | Trusted-Types DOM builders, SVG icons, math formatting, editorial blocks & chapter chunking |
| `02b1-chapters-and-markdown-export.js` | Chapter parsing/chunking, map-reduce, timeline scrubber & Markdown/Obsidian/starred exports |
| `02b2-pdf-speech-and-batch-export.js` | PDF/JSON/text exports, speech prep, transcript cues, follow-up search & batch export |
| `03a1-podcast-script-and-prompts.js` | Multi-host Podcast Studio core, prompt builders, script parsing, chunking & continuation turns |
| `03a2-podcast-turns-waveforms-and-exports.js` | Header display-title helpers, podcast Q&A splicing, waveform rendering, turn filtering & Markdown/JSON exports |
| `03b1-persistence-and-themes.js` | Storage/persistence helpers, TTS & theme/formatting prefs, waveform math & Material You accent math |
| `03b2-models-tts-and-followup.js` | Model catalogs, Gemini error classification, WAV/TTS builders, follow-up turns/branches & Decisions helpers |
| `04a1-frames-and-themes.js` | Heatmap/most-replayed parsing, representative frame extraction, app theme mode & Material You accent tokens |
| `04a2-titles-personas-and-watch.js` | Alt-title modes, timestamp cues, channel title rules, summary personas, AI-made tags & watch-page title syncing |
| `04b1-window-bounds-and-history-prefs.js` | Alt-title/draft caches, history visibility/scope/ratings, floating window bounds & drag/resize interactions |
| `04b2-summary-cache-and-invalidation.js` | Summary cache key parsing, metadata, index reconciliation & async invalidation epochs |
| `04c-history-search-and-tags.js` | Cross-video history multi-token search, Q&A hit snippets, facet counts & tag filtering |
| `04d-command-palette-and-shortcuts.js` | Command palette actions, recents/favorites & keyboard shortcuts helpers |
| `04e-prompt-templates.js` | Custom summary prompt templates, built-in quick presets & cross-tab sync helpers |
| `05a-settings-export-and-sanitization.js` | Settings export/import schema validation, API key normalization & prototype-safe sanitization |
| `05b1-transcript-extract-and-title-heuristics.js` | Caption track extraction, sponsor/promo stripping & descriptive alt-title heuristics |
| `05b2-alt-title-models-metadata-and-visuals.js` | Alt-title/fact-check model selection, watch metadata extraction, storyboards & visual markers |
| `05c-cache-prefs-and-podcast-store.js` | Chat cache index, model/translate/TTS/podcast preferences & episode persistence |
| `05d1-tts-playback-and-voice-helpers.js` | TTS playback validation, rate/sentence helpers, voice input capability & window keyboard shortcuts |
| `05d2-url-security-media-and-settings-io.js` | URL/image security (`H-01`), exclusive media arbitration & settings JSON export/import |
| `05e-async-gemini-and-decisions.js` | Async cancellation (`H-04`), model availability cache, Decisions coordinator, DeArrow comparison & Gemini API calls |
| `05f-storyboard-frames-and-commons.js` | Storyboard & heatmap caching/fetching, best thumbnail frame selection, Commons SVG schematic & image search |
| `05g-transcript-fetch-and-youtube-ask.js` | `fetchWithTimeout`, Route A/B transcript fetch, iframe media silencer, `getTranscriptText` & YouTube Ask provider |
| `06a-markdown-factcheck-and-visuals.js` | Markdown DOM renderer, visual card builders, fact-check pass & visual coordinator |
| `06b-tts-images-and-producer.js` | Neural TTS & translation helpers, AI image pipeline, fallback retry policy & core `produce()` |
| `07a1-overlay-manager-and-window-core.js` | Overlay manager, focus traps, `SummaryWindow` constructor, serialization, prompt builders, `onDone` & async cancel/job start |
| `07a2a-window-dock-bounds-and-player.js` | Dock tabs, focus/minimize/close lifecycle, window bounds/drag/resize, player seeking & modals |
| `07a2b-window-header-and-title-controls.js` | SummaryWindow header UI, AI/original title toggle & regeneration, status line & translated TTS progress |
| `07b1-window-toolbar-and-tts-controls.js` | Summary toolbar, options row, TTS controls bar, voice picker & speed/volume/pitch setters |
| `07b2a-window-tts-core-playback.js` | Transcript cue highlighting, Web Speech progress timer & core neural/browser TTS start/pause/resume/stop |
| `07b2b-window-tts-seek-waveform-and-ui.js` | TTS sentence rewind/skip stepping, rate/mute controls, waveform animation & TTS toolbar UI sync |
| `07c1-window-composer-and-options.js` | Advanced panel, options controls, follow-up composer layout, usage meters & incremental UI sync |
| `07c2a-window-followup-live-voice-and-query.js` | Follow-up Gemini live WebSocket sessions, voice mic input & REST query dispatch |
| `07c2b-window-followup-turns-branches-and-translate.js` | Follow-up send/regenerate/delete/branch/star workflows, version stepping & translation |
| `07d1a-window-body-core-and-modes.js` | Body render signature, podcast/transcript/summary body layout & main response rating bar |
| `07d1b-window-body-factcheck-and-followup.js` | Fact-check verification box, sources, visual gallery & follow-up turns rendering |
| `07d2-window-ratings-transcript-and-speech.js` | Response rating bar, transcript search/highlight, follow-up highlights & per-turn speech |
| `07e1a-window-podcast-generation.js` | Multi-host Podcast Studio mode switching, script generation, continuation & Markdown/JSON exports |
| `07e1b-window-podcast-playback.js` | Multi-host Podcast Studio playback, audio prefetch, Q&A interactions, voice input & cancellation |
| `07e2-window-podcast-ui.js` | Multi-host Podcast Studio UI, host roster customization, waveform visualizer & turn cards |
| `07f-window-readability-and-exports.js` | Mode/cache sync, Readability view, YouTube theme observer, export menu & `renderAll` |
| `08a1a-settings-dialog-shell-and-appearance.js` | Settings Control Center dialog shell, live quick search, category tabs & Appearance/Formatting section |
| `08a1b-settings-dialog-summaries-and-titles.js` | Settings Video Summaries, custom prompt template manager (with JSON export/import) & Alt Titles section |
| `08a2-settings-dialog-media-and-keys.js` | Settings dialog Podcast, Transcription/TTS, History/Dock, API Keys, Custom Models & Import/Export sections |
| `08b1-dock-and-history-dialog.js` | Fullscreen dock sync & History dialog with pinning, multi-select bulk delete, and batch export |
| `08b2-menus-lightbox-and-confirm.js` | Quick Menu floating window, image lightbox modal & custom Shadow DOM confirm dialog |
| `08b3-launcher-and-feed-menu.js` | Topbar launcher button, `openForVideo` entrypoint & YouTube 3-dot feed menu integration |
| `09a1-alt-titles-generation.js` | Alt-title generation, model cooldown jitter, concurrency limiter & key ordering |
| `09a2-dearrow-and-thumbnails.js` | DeArrow DOM/SVG detection & syncing, paired AI thumbnail frames & card state resets |
| `09b1-feed-cards-and-titles.js` | Channel rules UI, feed card processing, AI/DeArrow title switching & card refresh |
| `09b2-feed-observers-and-css.js` | Feed visibility/mutation observers, idle scheduling & injected feed CSS |
| `10a1-styles-tokens-and-shell.js` | Shadow DOM stylesheet tokens, window shell, ratings & theme-sepia base CSS |
| `10a2-styles-podcast-studio.js` | FEAT-07 Interactive Multi-Host Podcast Studio & waveform preset CSS |
| `10a3-styles-toolbar-tts-and-transcript.js` | Window titlebar, toolbar, TTS progress/controls & transcript search/highlight CSS |
| `10b1-styles-controls-and-thread.js` | Buttons, options, advanced panel & follow-up thread CSS |
| `10b2a-styles-composer-and-settings.js` | Composer, follow-up thread header & Settings Control Center CSS |
| `10b2b-styles-dialogs-and-history.js` | API keys dialog, quick menu, action pills & History dock/dialog CSS |
| `10c1-styles-readability-and-exports.js` | Readability themes, export popover & typography styling |
| `10c2-styles-light-theme-palette-and-shadow.js` | Material You light overrides, Command Palette / Shortcuts CSS & `ensureHostAndShadow()` |
| `11a-events-sync-and-commands.js` | Keyboard/global events, cross-tab `GM_addValueChangeListener` sync, monitor loop & menu commands |
| `11b-migration-init-and-tests.js` | Storage schema migration, startup reconciliation, `onDomReady` bootstrap & test surface |

## Commands

- Assemble single-file userscript: `npm run build:userscript`
- Verify zero drift against `youtube-feed-summariser.user.js`: `npm run verify:userscript-sync`
