  /* Material You Light Theme Overrides (applied when host has .yt-ui-light) */
  :host(.yt-ui-light) .yt-window-box,
  :host(.yt-ui-light) .yt-key-dialog-box,
  :host(.yt-ui-light) .yt-history-dialog-box,
  :host(.yt-ui-light) .yt-quick-menu-box {
    color-scheme: light;
    background: var(--md-sys-color-surface-container-low);
    color: var(--md-sys-color-on-surface);
    border-color: var(--md-sys-color-outline-variant);
    box-shadow: 0 12px 36px rgba(25, 28, 32, 0.14);
  }
  :host(.yt-ui-light) .yt-win-header,
  :host(.yt-ui-light) .yt-win-toolbar,
  :host(.yt-ui-light) .yt-composer-wrap,
  :host(.yt-ui-light) .yt-adv-panel,
  :host(.yt-ui-light) .yt-settings-search-row,
  :host(.yt-ui-light) .yt-settings-tabs,
  :host(.yt-ui-light) .yt-history-footer {
    background: var(--md-sys-color-surface-container);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-select,
  :host(.yt-ui-light) .yt-adv-select,
  :host(.yt-ui-light) .yt-tts-voice-select {
    color-scheme: light;
    background: var(--md-sys-color-surface);
    color: var(--md-sys-color-on-surface);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-select option,
  :host(.yt-ui-light) .yt-adv-select option {
    background-color: #f9f9ff !important;
    color: #191c20 !important;
    color-scheme: light;
  }
  :host(.yt-ui-light) .yt-select optgroup,
  :host(.yt-ui-light) .yt-adv-select optgroup {
    background-color: #ededf4 !important;
    color: var(--md-sys-color-primary, #2d628c) !important;
  }
  :host(.yt-ui-light) .yt-segmented-btn,
  :host(.yt-ui-light) .yt-tts-group,
  :host(.yt-ui-light) .yt-summary-page-bar,
  :host(.yt-ui-light) .yt-transcript-search-bar,
  :host(.yt-ui-light) .yt-chapter-bar,
  :host(.yt-ui-light) .yt-podcast-setup-card,
  :host(.yt-ui-light) .yt-podcast-qa-bar,
  :host(.yt-ui-light) .yt-history-card,
  :host(.yt-ui-light) .yt-key-row,
  :host(.yt-ui-light) .yt-quick-menu-item,
  :host(.yt-ui-light) .yt-translate-bar,
  :host(.yt-ui-light) .yt-composer-live-bar,
  :host(.yt-ui-light) .yt-voice-design-card {
    background: var(--md-sys-color-surface-container-high);
    border-color: var(--md-sys-color-outline-variant);
    color: var(--md-sys-color-on-surface);
  }
  :host(.yt-ui-light) .yt-composer-recovery-msg {
    color: #b91c1c;
  }
  :host(.yt-ui-light) .yt-composer-usage-row,
  :host(.yt-ui-light) .yt-composer-usage-status {
    color: var(--md-sys-color-on-surface-variant);
  }
  :host(.yt-ui-light) .yt-composer-usage-meter.level-elevated .yt-composer-usage-status {
    color: #b45309;
  }
  :host(.yt-ui-light) .yt-composer-usage-meter.level-critical .yt-composer-usage-status {
    color: #b91c1c;
  }
  :host(.yt-ui-light) .yt-composer-usage-track {
    background: rgba(25, 28, 32, 0.12);
  }
  :host(.yt-ui-light) .yt-turn-delete-btn {
    color: #b91c1c;
    background: rgba(239, 68, 68, 0.08);
  }
  :host(.yt-ui-light) .yt-seg-btn.active {
    background: var(--md-sys-color-secondary-container);
    color: var(--md-sys-color-on-secondary-container);
  }
  :host(.yt-ui-light) .yt-primary-btn,
  :host(.yt-ui-light) .yt-composer-send-btn,
  :host(.yt-ui-light) .yt-user-bubble {
    background: var(--md-sys-color-primary);
    color: var(--md-sys-color-on-primary);
  }
  :host(.yt-ui-light) .yt-sec-btn,
  :host(.yt-ui-light) .yt-action-pill,
  :host(.yt-ui-light) .yt-chapter-btn,
  :host(.yt-ui-light) .yt-chapter-prev-btn,
  :host(.yt-ui-light) .yt-chapter-next-btn,
  :host(.yt-ui-light) .yt-composer-mic-btn,
  :host(.yt-ui-light) .yt-tts-speed-btn,
  :host(.yt-ui-light) .yt-win-title-switch-btn,
  :host(.yt-ui-light) .yt-win-title-regen-btn,
  :host(.yt-ui-light) .yt-transcript-nav-btn,
  :host(.yt-ui-light) .yt-thread-search-prev-btn,
  :host(.yt-ui-light) .yt-thread-search-next-btn,
  :host(.yt-ui-light) .yt-turn-ver-pager,
  :host(.yt-ui-light) .yt-turn-regen-btn,
  :host(.yt-ui-light) .yt-turn-tts-btn,
  :host(.yt-ui-light) .yt-turn-branch-btn,
  :host(.yt-ui-light) .yt-turn-star-btn,
  :host(.yt-ui-light) .yt-thread-star-filter-btn,
  :host(.yt-ui-light) .yt-thread-star-export-btn,
  :host(.yt-ui-light) .yt-thread-star-export-json-btn,
  :host(.yt-ui-light) .yt-thread-star-import-btn,
  :host(.yt-ui-light) .yt-branch-chip {
    background: var(--md-sys-color-surface);
    color: var(--md-sys-color-on-surface);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-chapter-scrubber {
    background: var(--md-sys-color-surface);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-chapter-scrubber-seg {
    background: var(--md-sys-color-surface-container-highest);
  }
  :host(.yt-ui-light) .yt-chapter-scrubber-seg.past {
    background: rgba(45, 98, 140, 0.45);
  }
  :host(.yt-ui-light) .yt-chapter-scrubber-seg.active {
    background: var(--md-sys-color-primary);
  }
  :host(.yt-ui-light) .yt-thread-empty-import-row {
    border-top-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-chapter-btn.active,
  :host(.yt-ui-light) .yt-turn-regen-btn.active,
  :host(.yt-ui-light) .yt-turn-tts-btn.active,
  :host(.yt-ui-light) .yt-branch-chip.active {
    background: var(--md-sys-color-primary-container);
    color: var(--md-sys-color-on-primary-container);
    border-color: var(--md-sys-color-primary);
  }
  :host(.yt-ui-light) .yt-turn-star-btn.active,
  :host(.yt-ui-light) .yt-thread-star-filter-btn.active {
    background: rgba(245, 158, 11, 0.16);
    border-color: rgba(217, 119, 6, 0.6);
    color: #b45309;
  }
  :host(.yt-ui-light) .yt-branch-bar {
    border-bottom-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-branch-del-btn {
    border-left-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-turn-model-pill,
  :host(.yt-ui-light) .yt-podcast-gen-badge {
    background: var(--md-sys-color-secondary-container);
    color: var(--md-sys-color-on-secondary-container);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-input,
  :host(.yt-ui-light) .yt-composer-textarea,
  :host(.yt-ui-light) .yt-transcript-input-wrap,
  :host(.yt-ui-light) .yt-transcript-search-input,
  :host(.yt-ui-light) .yt-thread-search-bar,
  :host(.yt-ui-light) .yt-thread-search-input,
  :host(.yt-ui-light) .yt-history-search-bar,
  :host(.yt-ui-light) .yt-history-search-input,
  :host(.yt-ui-light) .yt-history-persona-select,
  :host(.yt-ui-light) .yt-podcast-qa-input,
  :host(.yt-ui-light) .yt-podcast-host-card,
  :host(.yt-ui-light) .yt-podcast-host-name-input {
    background: var(--md-sys-color-surface);
    color: var(--md-sys-color-on-surface);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-history-mode-btn,
  :host(.yt-ui-light) .yt-history-tag-btn,
  :host(.yt-ui-light) .yt-transcript-hide-sponsors-btn,
  :host(.yt-ui-light) .yt-transcript-density-btn,
  :host(.yt-ui-light) .yt-transcript-copy-btn,
  :host(.yt-ui-light) .yt-transcript-export-srt-btn,
  :host(.yt-ui-light) .yt-transcript-export-vtt-btn {
    background: var(--md-sys-color-surface);
    color: var(--md-sys-color-on-surface-variant);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-transcript-stats-badge {
    background: var(--md-sys-color-surface-container-low);
    color: var(--md-sys-color-on-surface-variant);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-transcript-hide-sponsors-btn:hover,
  :host(.yt-ui-light) .yt-transcript-density-btn:hover,
  :host(.yt-ui-light) .yt-transcript-copy-btn:hover,
  :host(.yt-ui-light) .yt-transcript-export-srt-btn:hover,
  :host(.yt-ui-light) .yt-transcript-export-vtt-btn:hover {
    background: var(--md-sys-color-surface-container-high);
    color: var(--md-sys-color-on-surface);
  }
  :host(.yt-ui-light) .yt-transcript-hide-sponsors-btn.active,
  :host(.yt-ui-light) .yt-transcript-density-btn.active {
    background: var(--md-sys-color-primary-container);
    color: var(--md-sys-color-on-primary-container);
    border-color: var(--md-sys-color-primary);
  }
  :host(.yt-ui-light) .yt-transcript-sync-cue-btn {
    background: var(--md-sys-color-primary-container);
    color: var(--md-sys-color-on-primary-container);
    border-color: var(--md-sys-color-primary);
  }
  :host(.yt-ui-light) .yt-transcript-speed-group {
    background: var(--md-sys-color-surface-container);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-transcript-speed-btn {
    color: var(--md-sys-color-on-surface-variant);
    border-right-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-transcript-speed-btn:hover {
    background: var(--md-sys-color-surface-container-high);
    color: var(--md-sys-color-on-surface);
  }
  :host(.yt-ui-light) .yt-transcript-speed-btn.active {
    background: var(--md-sys-color-primary-container);
    color: var(--md-sys-color-on-primary-container);
  }
  :host(.yt-ui-light) .yt-transcript-font-group {
    background: var(--md-sys-color-surface-container-high);
    border-color: var(--md-sys-color-outline);
  }
  :host(.yt-ui-light) .yt-transcript-font-btn {
    color: var(--md-sys-color-on-surface);
  }
  :host(.yt-ui-light) .yt-transcript-font-btn:hover:not(:disabled) {
    background: var(--md-sys-color-primary-container);
    color: var(--md-sys-color-on-primary-container);
  }
  :host(.yt-ui-light) .yt-transcript-font-readout {
    background: var(--md-sys-color-primary-container);
    color: var(--md-sys-color-on-primary-container);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-transcript-font-readout[data-changing="true"] {
    background: var(--md-sys-color-primary);
    color: var(--md-sys-color-on-primary);
  }
  :host(.yt-ui-light) .yt-transcript-font-size-label {
    color: inherit;
  }
  :host(.yt-ui-light) .yt-transcript-font-scale-dot {
    background: var(--md-sys-color-outline);
  }
  :host(.yt-ui-light) .yt-transcript-font-scale-dot.filled {
    background: currentColor;
  }
  :host(.yt-ui-light) .yt-transcript-switch-track {
    background: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-transcript-hide-sponsors-btn.active .yt-transcript-switch-track {
    background: var(--md-sys-color-primary);
  }
  :host(.yt-ui-light) .yt-transcript-sponsor-banner {
    background: var(--md-sys-color-surface-container-low);
    color: var(--md-sys-color-on-surface-variant);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-playback-indicator {
    background: var(--md-sys-color-primary-container);
    color: var(--md-sys-color-on-primary-container);
    border-color: var(--md-sys-color-primary);
  }
  :host(.yt-ui-light) .yt-transcript-jump-form {
    background: var(--md-sys-color-surface);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-transcript-jump-input {
    color: var(--md-sys-color-on-surface);
  }
  :host(.yt-ui-light) .yt-transcript-jump-input::placeholder {
    color: var(--md-sys-color-on-surface-variant);
  }
  :host(.yt-ui-light) .yt-transcript-jump-btn {
    background: var(--md-sys-color-primary-container);
    color: var(--md-sys-color-on-primary-container);
  }
  :host(.yt-ui-light) .yt-transcript-cue-jump-btn {
    background: var(--md-sys-color-primary-container);
    color: var(--md-sys-color-on-primary-container);
    border-color: var(--md-sys-color-primary);
  }
  :host(.yt-ui-light) .yt-transcript-cue-jump-btn:hover {
    background: color-mix(in srgb, var(--md-sys-color-primary) 22%, var(--md-sys-color-primary-container));
  }
  :host(.yt-ui-light) .yt-transcript-cue-copy-btn {
    background: var(--md-sys-color-surface);
    color: var(--md-sys-color-on-surface-variant);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-transcript-cue-copy-btn:hover {
    background: var(--md-sys-color-surface-container-high);
    color: var(--md-sys-color-on-surface);
  }
  :host(.yt-ui-light) .yt-transcript-cue-copy-btn.copied {
    background: var(--md-sys-color-primary-container);
    color: var(--md-sys-color-on-primary-container);
    border-color: var(--md-sys-color-primary);
  }
  :host(.yt-ui-light) .yt-history-mode-btn.active {
    background: var(--md-sys-color-primary-container);
    color: var(--md-sys-color-on-primary-container);
    border-color: var(--md-sys-color-primary);
  }
  :host(.yt-ui-light) .yt-history-tag-btn.active {
    background: var(--md-sys-color-secondary-container);
    color: var(--md-sys-color-on-secondary-container);
    border-color: var(--md-sys-color-primary);
  }
  :host(.yt-ui-light) .yt-history-trait-badge,
  :host(.yt-ui-light) .yt-history-badge.persona {
    background: var(--md-sys-color-surface-container-highest);
    color: var(--md-sys-color-on-surface);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-history-card.is-pinned {
    background: var(--md-sys-color-primary-container);
    border-color: var(--md-sys-color-primary);
  }
  :host(.yt-ui-light) .yt-history-pinned-badge,
  :host(.yt-ui-light) .yt-history-pin-btn.is-pinned {
    background: var(--md-sys-color-primary-container);
    color: var(--md-sys-color-on-primary-container);
    border-color: var(--md-sys-color-primary);
  }
  :host(.yt-ui-light) .yt-history-batch-bar {
    background: var(--md-sys-color-surface-container-low);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-history-batch-btn,
  :host(.yt-ui-light) .yt-history-select-all-btn,
  :host(.yt-ui-light) .yt-history-clear-selection-btn,
  :host(.yt-ui-light) .yt-history-pin-btn {
    background: var(--md-sys-color-surface);
    color: var(--md-sys-color-on-surface);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-history-qa-match {
    background: var(--md-sys-color-primary-container);
    color: var(--md-sys-color-on-primary-container);
    border-color: var(--md-sys-color-primary);
  }
  :host(.yt-ui-light) .yt-thread-search-count {
    color: var(--md-sys-color-on-surface-variant);
  }
  :host(.yt-ui-light) .yt-thread-highlight.active {
    outline: 2px solid var(--md-sys-color-on-surface);
  }
  :host(.yt-ui-light) .yt-export-popover,
  :host(.yt-ui-light) .yt-win-overflow-menu {
    background: var(--md-sys-color-surface-container-low);
    color: var(--md-sys-color-on-surface);
    border-color: var(--md-sys-color-outline-variant);
    box-shadow: 0 12px 32px rgba(25, 28, 32, 0.16);
  }
  :host(.yt-ui-light) .yt-export-item,
  :host(.yt-ui-light) .yt-export-item-title,
  :host(.yt-ui-light) .yt-podcast-title,
  :host(.yt-ui-light) .yt-podcast-ep-title,
  :host(.yt-ui-light) .yt-podcast-turn-text,
  :host(.yt-ui-light) .yt-history-item-title,
  :host(.yt-ui-light) .yt-win-drag-grip,
  :host(.yt-ui-light) .yt-win-btn {
    color: var(--md-sys-color-on-surface);
  }
  :host(.yt-ui-light) .yt-podcast-turn { background: var(--md-sys-color-surface); border-color: var(--md-sys-color-outline-variant); color: var(--md-sys-color-on-surface); }
  :host(.yt-ui-light) .yt-podcast-topic-chip,
  :host(.yt-ui-light) .yt-podcast-category-pill,
  :host(.yt-ui-light) .yt-podcast-filter-reset-btn { background: var(--md-sys-color-surface); color: var(--md-sys-color-on-surface-variant); border-color: var(--md-sys-color-outline-variant); }
  :host(.yt-ui-light) .yt-podcast-topic-chip.active,
  :host(.yt-ui-light) .yt-podcast-category-pill.active { background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); border-color: var(--md-sys-color-primary); }
  :host(.yt-ui-light) .yt-podcast-match-nav { background: #fef9c3; border-color: #ca8a04; color: #713f12; }
  :host(.yt-ui-light) .yt-podcast-search-mark { background: #fde047; color: #1c1917; box-shadow: inset 0 -1px 0 #a16207; }
  :host(.yt-ui-light) .yt-podcast-search-active-match { border-color: #ca8a04 !important; box-shadow: 0 0 0 2px rgba(202, 138, 4, 0.25); }
  :host(.yt-ui-light) .yt-podcast-search-active-match .yt-podcast-search-mark { background: #facc15; color: #09090b; }
  :host(.yt-ui-light) .yt-transcript-font-group[data-last-dir="dec"] .yt-transcript-font-dec-btn,
  :host(.yt-ui-light) .yt-transcript-font-group[data-last-dir="inc"] .yt-transcript-font-inc-btn { background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); }
  :host(.yt-ui-light) .yt-transcript-progress-rail { background: var(--md-sys-color-surface-container-highest); }
  :host(.yt-ui-light) .yt-transcript-progress-tooltip { background: var(--md-sys-color-inverse-surface); color: var(--md-sys-color-inverse-on-surface); border-color: var(--md-sys-color-outline-variant); }
  :host(.yt-ui-light) .yt-transcript-progress-label { color: var(--md-sys-color-on-surface-variant); }
  :host(.yt-ui-light) .yt-podcast-turn-topic { background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); border-color: var(--md-sys-color-outline-variant); }
  :host(.yt-ui-light) .yt-podcast-player-card { background: var(--md-sys-color-primary-container); border-color: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary-container); }
  :host(.yt-ui-light) .yt-podcast-now-playing,
  :host(.yt-ui-light) .yt-chapter-ts,
  :host(.yt-ui-light) .yt-ts-link { color: var(--md-sys-color-primary); }
  :host(.yt-ui-light) .yt-dock-btn { color: inherit; }
  :host(.yt-ui-light) .yt-dock-history-title { color: var(--md-sys-color-primary); }
  :host(.yt-ui-light) .yt-accent-swatch { border-color: rgba(25, 28, 32, 0.2); }
  :host(.yt-ui-light) .yt-accent-swatch.active { border-color: #191c20; }
  :host(.yt-ui-light) .yt-visual-card { background: var(--md-sys-color-surface-container-low); border-color: var(--md-sys-color-outline-variant); }
  :host(.yt-ui-light) .yt-visual-caption,
  :host(.yt-ui-light) .yt-fact-status-line { color: var(--md-sys-color-on-surface-variant); }
  :host(.yt-ui-light) .yt-fact-box { background: #eef7ee; border-color: #a5d6a7; color: var(--md-sys-color-on-surface); }
  :host(.yt-ui-light) .yt-fact-header { color: #1b5e20; }
  :host(.yt-ui-light) .yt-fact-model-badge { background: #d7ecd8; color: #1b5e20; }
  :host(.yt-ui-light) .yt-fact-box.yt-fact-error { background: #ffebee; border-color: #ef9a9a; }
  :host(.yt-ui-light) .yt-fact-box.yt-fact-error .yt-fact-header,
  :host(.yt-ui-light) .yt-fact-error-msg { color: #b71c1c; }
  :host(.yt-ui-light) .yt-fact-box.yt-fact-off,
  :host(.yt-ui-light) .yt-fact-box.yt-fact-pending { background: var(--md-sys-color-surface-container-low); border-color: var(--md-sys-color-outline-variant); }
