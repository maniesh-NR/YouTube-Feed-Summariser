# Modular Userscript Source (`userscript/src/`)

This directory splits `youtube-feed-summariser.user.js` into 108 cohesive domain modules ordered by `userscript/manifest.json`:

| Module | Domain |
|---|---|
| `00a-config-and-telemetry-redaction.js` | Metadata header, test bootstrap allowlist, `CONFIG`, telemetry redaction & async workflow guards |
| `00b-overlay-tiers-and-runtime-caches.js` | Overlay tier priority/ARIA/Escape/focus-trap core, defaults & bounded LRU runtime caches |
| `01a-storage-taxonomy-and-eviction.js` | Storage namespace classification, retention taxonomy, podcast retention & bounded eviction |
| `01b-storage-reconcile-and-gm-wrappers.js` | Cache index reconciliation, cache clear, model cache pruning, migration eval & safe `GM_*` wrappers |
| `02a1-dom-helpers-and-icons.js` | Trusted-Types DOM builders & SVG icon helpers |
| `02a2-math-formatting-and-editorial.js` | Math/LaTeX formatting, editorial blocks & chapter chunking helpers |
| `02b1a-chapters-and-chunking.js` | Chapter parsing/chunking, map-reduce, timeline scrubber & chapter jump helpers |
| `02b1b-markdown-and-obsidian-export.js` | Markdown/Obsidian bundle formatting & starred-turn Markdown/JSON exports |
| `02b2a-pdf-speech-and-subtitles.js` | PDF/JSON/text exports, speech prep, transcript cues, SRT/VTT & transcript word/reading-time stats |
| `02b2b-followup-metrics-and-batch-export.js` | Follow-up token metrics, search helpers & batch export |
| `03a1a-podcast-script-generation.js` | Multi-host Podcast Studio core, host pool, roster prompt & turn generation |
| `03a1b-podcast-host-prompts.js` | Multi-part podcast generation, chunked continuation prompts & turn reconciliation |
| `03a2a-podcast-turns-and-waveforms.js` | Header display titles, turn versions, deterministic Q&A & multi-speaker waveform math |
| `03a2b-podcast-audio-export.js` | Multi-speaker waveform canvas presets, pitch nearest match, turn filtering & Markdown/JSON exports |
| `03b1a-storage-persistence-and-keys.js` | Storage/persistence helpers, API keys, global options & UI/Gen formatting presets |
| `03b1b-theme-customization-and-palettes.js` | Material You pastel accent palettes, color wheel math, continue audio minimize & history pinning |
| `03b2a-models-tts-and-voice-profiles.js` | Model catalogs, Gemini error classification, WAV/TTS builders & custom voice profile helpers |
| `03b2b-followup-branches-stars-and-search.js` | Follow-up turn deletion/branching/starring, branch search & Decisions helpers |
| `04a1-frames-and-themes.js` | Heatmap/most-replayed parsing, representative frame extraction, app theme mode & Material You accent tokens |
| `04a2a-titles-personas-and-watch-title.js` | Alt-title modes, timestamp cues, channel title rules, summary personas, AI-made tags & watch-page title setters |
| `04a2b-watch-revert-and-thumbnails.js` | Watch-page title revert, paired AI thumbnail frame application/restoration & watch-page observers |
| `04b1a-alt-titles-drafts-and-history-prefs.js` | Alt-title/draft caches, history visibility/scope & response ratings |
| `04b1b-window-bounds-and-interactions.js` | Floating window bounds, keyboard adjustments & drag/resize interactions |
| `04b2a-cache-index-rw-and-clear.js` | Summary cache key parsing, metadata, index reconciliation & bounded read/write/clear |
| `04b2b-dearrow-title-formatting-and-state.js` | Background alt-title deferral, mutation signals, DeArrow title formatting & DOM classification |
| `04c-history-search-and-tags.js` | Cross-video history multi-token search, Q&A hit snippets, facet counts & tag filtering |
| `04d-command-palette-and-shortcuts.js` | Command palette actions, recents/favorites & keyboard shortcuts helpers |
| `04e-prompt-templates.js` | Custom summary prompt templates, built-in quick presets & cross-tab sync helpers |
| `05a-settings-export-and-sanitization.js` | Settings export/import schema validation, API key normalization & prototype-safe sanitization |
| `05b1-transcript-extract-and-title-heuristics.js` | Caption track extraction, sponsor/promo stripping & descriptive alt-title heuristics |
| `05b2a-alt-title-models-and-metadata.js` | Alt-title & fact-check model candidates, watch metadata extraction & synthetic media detection |
| `05b2b-alt-title-visual-context.js` | Storyboards, storyboard frame geometry, visual marker tokenization & fallback injection |
| `05c-cache-prefs-and-podcast-store.js` | Chat cache index, model/translate/TTS/podcast preferences & episode persistence |
| `05d1-tts-playback-and-voice-helpers.js` | TTS playback validation, rate/sentence helpers, voice input capability & window keyboard shortcuts |
| `05d2-url-security-media-and-settings-io.js` | URL/image security (`H-01`), exclusive media arbitration & settings JSON export/import |
| `05e1-async-abort-models-and-decisions.js` | Async cancellation (`H-04`), model availability cache & Decisions API coordinator |
| `05e2-dearrow-decisions-and-gemini-raw.js` | DeArrow Decisions comparison/scheduling & raw Gemini/Interactions REST calls |
| `05f-storyboard-frames-and-commons.js` | Storyboard & heatmap caching/fetching, best thumbnail frame selection, Commons SVG schematic & image search |
| `05g1-transcript-fetch-routes.js` | `fetchWithTimeout`, Route A/B transcript fetch, iframe media silencer & `getTranscriptText` |
| `05g2-youtube-ask-provider.js` | YouTube Ask semaphore, DOM-to-Markdown conversion & `runYouTubeAsk` provider |
| `06a1-markdown-dom-renderer.js` | Markdown DOM renderer & visual card builders (frames, Wikimedia Commons & AI illustrations) |
| `06a2-factcheck-and-visual-coordinator.js` | Fact-check pass & independent visual coordinator pass |
| `06b1-tts-translate-and-ai-images.js` | Neural TTS ladder, Gemini translation, podcast turn audio & AI image pipeline |
| `06b2-fallback-policy-and-producer.js` | Model fallback ladder, retry policy runner & core `produce()` pipeline |
| `07a1a-overlay-manager-and-focus-trap.js` | Overlay manager, live announcements, global toast & modal focus traps |
| `07a1b-window-constructor-and-core-jobs.js` | `SummaryWindow` constructor, serialization, prompt builders, `onDone` & async cancel/job start |
| `07a2a1-window-dock-bounds-and-lifecycle.js` | Dock tabs, focus/minimize/close lifecycle, window bounds & drag/resize interactions |
| `07a2a2-window-player-seek-and-modal.js` | Watch `<video>` playback cue sync, `seekPlayer`, window mount/modal & focus restoration |
| `07a2b-window-header-and-title-controls.js` | SummaryWindow header UI, AI/original title toggle & regeneration, status line & translated TTS progress |
| `07b1a-window-toolbar-and-options-row.js` | Summary toolbar & options row controls (mode, source, model, persona, template) |
| `07b1b-window-tts-controls-and-voices.js` | TTS controls bar, voice picker & speed/volume/pitch setters |
| `07b2a1-window-tts-cue-highlight-and-timers.js` | Transcript TTS/playback cue highlighting, Web Speech progress timer & TTS playback plan |
| `07b2a2-window-tts-start-pause-and-stop.js` | Core neural/browser TTS `startTts`, `pauseTts`, `resumeTts` & `stopTts` lifecycle |
| `07b2b-window-tts-seek-waveform-and-ui.js` | TTS sentence rewind/skip stepping, rate/mute controls, waveform animation & TTS toolbar UI sync |
| `07c1a-window-advanced-panel-and-selects.js` | Checkbox/select helpers, advanced panel & follow-up model select populator |
| `07c1b-window-composer-and-incremental-sync.js` | Follow-up composer layout, recovery/live bars, usage meters & incremental UI sync |
| `07c2a1-window-live-session-and-voice.js` | Follow-up Gemini live WebSocket sessions, cancellation & voice mic input |
| `07c2a2-window-followup-query-execution.js` | Follow-up REST query dispatch, YouTube Ask fallback & decision coordinator |
| `07c2b-window-followup-turns-branches-and-translate.js` | Follow-up send/regenerate/delete/branch/star workflows, version stepping & translation |
| `07d1a-window-body-core-and-modes.js` | Body render signature, podcast/transcript/summary body layout & main response rating bar |
| `07d1b1-window-body-factcheck-and-thread-bar.js` | Fact-check verification box, sources, visual gallery & follow-up thread header bar |
| `07d1b2-window-body-turns-and-scroll.js` | Follow-up Q&A turn rendering, copy/branch/star actions & thread scroll helper |
| `07d2a-window-ratings-and-transcript-search.js` | Response rating bar, transcript search/stats/jump toolbar & subtitle exports |
| `07d2b-window-transcript-body-and-speech.js` | Transcript body rendering, cue jump/copy actions, follow-up highlights & per-turn speech |
| `07e1a1-window-podcast-hosts-and-prefetch.js` | Podcast mode switching, host customization, cancellation & lookahead audio prefetch |
| `07e1a2-window-podcast-script-and-turns.js` | Multi-host Podcast script generation, continuation, turn filtering & script exports |
| `07e1b1-window-podcast-audio-player.js` | Multi-host Podcast neural/WebSpeech audio playback loop & transport controls |
| `07e1b2-window-podcast-waveform-and-voice.js` | Podcast waveform DOM sync, listener voice input & Q&A host interaction |
| `07e2-window-podcast-ui.js` | Multi-host Podcast Studio UI, host roster customization, waveform visualizer & turn cards |
| `07f1-window-mode-and-theme-sync.js` | Mode/cache sync, Readability toggle & YouTube theme observer |
| `07f2-window-readability-view.js` | Clean Readability reader view layout & controls |
| `07f3-window-exports-and-render-all.js` | Export popover menu, export actions & `renderAll` |
| `08a1a1-settings-dialog-shell-and-search.js` | Settings Control Center dialog shell, live quick search, category tabs & toggle helpers |
| `08a1a2-settings-dialog-appearance-and-accent.js` | Settings UI accent color wheel/palettes, Material You theme & typography/formatting controls |
| `08a1b1-settings-dialog-summaries-and-templates.js` | Settings Video Summaries & custom prompt template manager (with JSON export/import) |
| `08a1b2-settings-dialog-language-and-titles.js` | Settings Summary Output Language & Alt Titles section |
| `08a2a-settings-dialog-podcast-tts-and-history.js` | Settings dialog Podcast, Transcription/TTS & History/Dock sections |
| `08a2b-settings-dialog-keys-and-transfer.js` | Settings dialog API Keys, Custom Models & Import/Export sections |
| `08b1a1-dock-fullscreen-and-history-tab.js` | Fullscreen dock sync, History dock tab & History dialog mode/tag/persona filter toolbar |
| `08b1a2-history-dialog-shell-and-filters.js` | History dialog floating shell, search bar, batch export bar & keyboard navigation |
| `08b1b-history-dialog-list-and-cards.js` | History dialog card builder & list renderer with pinning, multi-select, snippets & actions |
| `08b2-menus-lightbox-and-confirm.js` | Quick Menu floating window, image lightbox modal & custom Shadow DOM confirm dialog |
| `08b3-launcher-and-feed-menu.js` | Topbar launcher button, `openForVideo` entrypoint & YouTube 3-dot feed menu integration |
| `08c1-command-palette-modal.js` | Command palette modal, action execution, pinning & recent history persistence |
| `08c2-keyboard-shortcuts-dialog.js` | Keyboard shortcuts cheat sheet dialog & overlay integration |
| `09a1-alt-titles-generation.js` | Alt-title generation, model cooldown jitter, concurrency limiter & key ordering |
| `09a2a-dearrow-formatting-and-thumbnails.js` | DeArrow title formatting, comparison/DOM element helpers & paired thumbnail helpers |
| `09a2b-dearrow-dom-inspection-and-sync.js` | DeArrow DOM/SVG detection & syncing, paired AI thumbnail frames & card state resets |
| `09b1a-feed-cards-and-rules.js` | Channel rules UI, feed card processing & revert to non-AI titles |
| `09b1b-feed-ai-titles-and-refresh.js` | AI/DeArrow title switching, regeneration & feed card refresh |
| `09b2a-feed-visibility-and-queue.js` | Feed IntersectionObserver visibility gating & chunked idle processing queue |
| `09b2b-feed-mutations-and-css.js` | Feed MutationObserver batching, navigation observers & injected feed CSS |
| `10a1a-styles-tokens-dock-and-floating-shell.js` | Shadow DOM stylesheet tokens, dock tabs, floating window shell & resize handle CSS |
| `10a1b-styles-win-header-compact-and-ratings.js` | Window header, overflow menu, responsive compact breakpoints & response rating bar CSS |
| `10a2-styles-podcast-studio.js` | FEAT-07 Interactive Multi-Host Podcast Studio & waveform preset CSS |
| `10a3a-styles-toolbar-and-tts-controls.js` | Window titlebar, toolbar & TTS progress/control bar CSS |
| `10a3b-styles-toast-and-transcript.js` | TTS toast, transcript search/stats/highlight, compact spacing & Hide promos/SRT/VTT/Copy/Jump CSS |
| `10b1a-styles-controls-visuals-and-lightbox.js` | Buttons, options, visual cards & image lightbox CSS |
| `10b1b-styles-confirm-factcheck-and-thread.js` | Confirm dialog, fact-check box, advanced panel & follow-up thread CSS |
| `10b2a-styles-composer-and-settings.js` | Composer, follow-up thread header & Settings Control Center CSS |
| `10b2b-styles-dialogs-and-history.js` | API keys dialog, quick menu, action pills & History dock/dialog CSS |
| `10c1-styles-readability-and-exports.js` | Readability themes, export popover & typography styling |
| `10c2a-styles-light-theme-palette.js` | Material You light theme overrides & playback cue highlight styles |
| `10c2b-styles-command-palette-and-shadow.js` | Command Palette / Shortcuts CSS & `ensureHostAndShadow()` |
| `11a-events-sync-and-commands.js` | Keyboard/global events, cross-tab `GM_addValueChangeListener` sync, monitor loop & menu commands |
| `11b1-migration-and-init.js` | Storage schema migration, startup reconciliation & `onDomReady` bootstrap |
| `11b2-test-surface-core.js` | Core `window.__yt_summariser_test` surface exports |
| `11b3-test-surface-extended.js` | Extended `window.__yt_summariser_test` surface exports |

## Commands

- Assemble single-file userscript: `npm run build:userscript`
- Verify zero drift against `youtube-feed-summariser.user.js`: `npm run verify:userscript-sync`
