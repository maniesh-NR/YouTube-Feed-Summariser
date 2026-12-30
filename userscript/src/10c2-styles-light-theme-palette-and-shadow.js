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
  :host(.yt-ui-light) .yt-history-tag-btn {
    background: var(--md-sys-color-surface);
    color: var(--md-sys-color-on-surface-variant);
    border-color: var(--md-sys-color-outline-variant);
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
  :host(.yt-ui-light) .yt-podcast-turn {
    background: var(--md-sys-color-surface);
    border-color: var(--md-sys-color-outline-variant);
    color: var(--md-sys-color-on-surface);
  }
  :host(.yt-ui-light) .yt-podcast-player-card {
    background: var(--md-sys-color-primary-container);
    border-color: var(--md-sys-color-primary);
    color: var(--md-sys-color-on-primary-container);
  }
  :host(.yt-ui-light) .yt-podcast-now-playing,
  :host(.yt-ui-light) .yt-chapter-ts,
  :host(.yt-ui-light) .yt-ts-link {
    color: var(--md-sys-color-primary);
  }
  :host(.yt-ui-light) .yt-dock-btn {
    color: inherit;
  }
  :host(.yt-ui-light) .yt-dock-history-title {
    color: var(--md-sys-color-primary);
  }
  :host(.yt-ui-light) .yt-accent-swatch {
    border-color: rgba(25, 28, 32, 0.2);
  }
  :host(.yt-ui-light) .yt-accent-swatch.active {
    border-color: #191c20;
  }
  :host(.yt-ui-light) .yt-visual-card {
    background: var(--md-sys-color-surface-container-low);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-visual-caption,
  :host(.yt-ui-light) .yt-fact-status-line {
    color: var(--md-sys-color-on-surface-variant);
  }
  :host(.yt-ui-light) .yt-fact-box {
    background: #eef7ee;
    border-color: #a5d6a7;
    color: var(--md-sys-color-on-surface);
  }
  :host(.yt-ui-light) .yt-fact-header {
    color: #1b5e20;
  }
  :host(.yt-ui-light) .yt-fact-model-badge {
    background: #d7ecd8;
    color: #1b5e20;
  }
  :host(.yt-ui-light) .yt-fact-box.yt-fact-error {
    background: #ffebee;
    border-color: #ef9a9a;
  }
  :host(.yt-ui-light) .yt-fact-box.yt-fact-error .yt-fact-header,
  :host(.yt-ui-light) .yt-fact-error-msg {
    color: #b71c1c;
  }
  :host(.yt-ui-light) .yt-fact-box.yt-fact-off,
  :host(.yt-ui-light) .yt-fact-box.yt-fact-pending {
    background: var(--md-sys-color-surface-container-low);
    border-color: var(--md-sys-color-outline-variant);
  }
  /* Command Palette & Keyboard Shortcuts Overlay */
  .yt-cmd-palette-scrim,
  .yt-shortcuts-scrim {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.58);
    backdrop-filter: blur(4px);
    display: flex;
    justify-content: center;
    align-items: flex-start;
    padding: 10vh 14px 16px;
    box-sizing: border-box;
    pointer-events: auto;
  }
  .yt-shortcuts-scrim {
    align-items: center;
    padding: 16px;
  }
  .yt-cmd-palette-dialog,
  .yt-shortcuts-dialog {
    width: min(560px, 100%);
    max-height: 78vh;
    background: #181a1f;
    color: #f1f5f9;
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 16px;
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .yt-shortcuts-dialog {
    width: min(680px, 100%);
    max-height: 82vh;
  }
  .yt-cmd-palette-search-row,
  .yt-shortcuts-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 14px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  }
  .yt-cmd-palette-input {
    flex: 1;
    min-width: 0;
    background: transparent;
    border: none;
    color: inherit;
    font-size: 13.5px;
    outline: none;
  }
  .yt-cmd-palette-count {
    font-size: 10.5px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    color: #94a3b8;
    white-space: nowrap;
  }
  .yt-cmd-palette-icon-btn {
    width: 28px;
    height: 28px;
    border-radius: 999px;
    border: 1px solid transparent;
    background: transparent;
    color: #cbd5e1;
    font-size: 18px;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
  }
  .yt-cmd-palette-icon-btn:hover {
    background: rgba(255, 255, 255, 0.1);
    color: #fff;
  }
  .yt-cmd-palette-list {
    flex: 1;
    overflow-y: auto;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .yt-cmd-palette-section {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 6px;
  }
  .yt-cmd-palette-section:last-child {
    margin-bottom: 0;
  }
  .yt-cmd-palette-section-hdr {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 4px 10px 2px;
  }
  .yt-cmd-palette-section-label {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--md-sys-color-primary, #7dd3fc);
  }
  .yt-cmd-palette-clear-btn {
    background: transparent;
    border: none;
    color: #94a3b8;
    font-size: 10px;
    font-weight: 500;
    cursor: pointer;
    padding: 2px 4px;
    border-radius: 4px;
  }
  .yt-cmd-palette-clear-btn:hover {
    color: #f8fafc;
    text-decoration: underline;
  }
  .yt-cmd-palette-row {
    display: flex;
    align-items: center;
    gap: 4px;
    border-radius: 10px;
    border: 1px solid transparent;
    transition: background 0.12s ease, border-color 0.12s ease;
  }
  .yt-cmd-palette-row.active,
  .yt-cmd-palette-row:hover {
    background: rgba(56, 189, 248, 0.14);
    border-color: rgba(56, 189, 248, 0.38);
  }
  .yt-cmd-palette-item {
    flex: 1;
    min-width: 0;
    text-align: left;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 9px 10px;
    border-radius: 10px;
    border: none;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
  .yt-cmd-palette-pin-btn {
    flex-shrink: 0;
    width: 28px;
    height: 28px;
    margin-right: 4px;
    border-radius: 8px;
    border: none;
    background: transparent;
    color: #94a3b8;
    font-size: 14px;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background 0.12s ease, color 0.12s ease;
  }
  .yt-cmd-palette-pin-btn:hover {
    background: rgba(255, 255, 255, 0.1);
    color: #f8fafc;
  }
  .yt-cmd-palette-pin-btn.pinned {
    color: #fbbf24;
  }
  .yt-cmd-palette-pin-btn.pinned:hover {
    background: rgba(251, 191, 36, 0.16);
    color: #fcd34d;
  }
  .yt-cmd-palette-item-main {
    min-width: 0;
    flex: 1;
  }
  .yt-cmd-palette-item-top {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .yt-cmd-palette-item-title {
    font-size: 12.5px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .yt-cmd-palette-item-cat {
    font-size: 10px;
    padding: 1px 6px;
    border-radius: 5px;
    background: rgba(255, 255, 255, 0.08);
    color: #94a3b8;
    flex-shrink: 0;
  }
  .yt-cmd-palette-item-desc {
    font-size: 11px;
    color: #94a3b8;
    margin-top: 2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .yt-cmd-palette-empty {
    padding: 28px 16px;
    text-align: center;
    font-size: 12px;
    color: #94a3b8;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
  }
  .yt-cmd-palette-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 9px 14px;
    font-size: 11px;
    color: #94a3b8;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(0, 0, 0, 0.24);
  }
  .yt-cmd-palette-link-btn {
    background: transparent;
    border: none;
    color: var(--md-sys-color-primary, #7dd3fc);
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    padding: 2px 4px;
    border-radius: 4px;
  }
  .yt-cmd-palette-link-btn:hover {
    text-decoration: underline;
  }
  .yt-kbd {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 10px;
    font-weight: 600;
    padding: 2px 6px;
    border-radius: 5px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: rgba(255, 255, 255, 0.08);
    color: #e2e8f0;
    white-space: nowrap;
  }
  .yt-shortcuts-title {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
  }
  .yt-shortcuts-subtitle {
    margin: 2px 0 0;
    font-size: 11px;
    color: #94a3b8;
  }
  .yt-shortcuts-grid {
    flex: 1;
    overflow-y: auto;
    padding: 14px;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  @media (max-width: 560px) {
    .yt-shortcuts-grid {
      grid-template-columns: 1fr;
    }
  }
  .yt-shortcuts-section {
    border: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.03);
    border-radius: 12px;
    padding: 10px 12px;
  }
  .yt-shortcuts-scope {
    margin: 0 0 8px;
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--md-sys-color-primary, #7dd3fc);
  }
  .yt-shortcuts-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  .yt-shortcuts-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    font-size: 11.5px;
  }
  .yt-shortcuts-keys {
    display: inline-flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 4px;
    flex-shrink: 0;
  }
  .yt-cmd-palette-item:focus-visible,
  .yt-cmd-palette-pin-btn:focus-visible,
  .yt-cmd-palette-clear-btn:focus-visible,
  .yt-cmd-palette-icon-btn:focus-visible,
  .yt-cmd-palette-link-btn:focus-visible {
    outline: 2px solid var(--md-sys-color-primary, #3ea6ff);
    outline-offset: 2px;
  }
  :host(.yt-ui-light) .yt-cmd-palette-dialog,
  :host(.yt-ui-light) .yt-shortcuts-dialog {
    background: var(--md-sys-color-surface-container-high);
    color: var(--md-sys-color-on-surface);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-cmd-palette-search-row,
  :host(.yt-ui-light) .yt-shortcuts-header,
  :host(.yt-ui-light) .yt-cmd-palette-footer {
    border-color: var(--md-sys-color-outline-variant);
    background: var(--md-sys-color-surface-container);
  }
  :host(.yt-ui-light) .yt-cmd-palette-clear-btn {
    color: var(--md-sys-color-on-surface-variant);
  }
  :host(.yt-ui-light) .yt-cmd-palette-clear-btn:hover,
  :host(.yt-ui-light) .yt-cmd-palette-pin-btn:hover {
    color: var(--md-sys-color-on-surface);
    background: var(--md-sys-color-surface-container-highest);
  }
  :host(.yt-ui-light) .yt-cmd-palette-pin-btn.pinned {
    color: #b45309;
  }
  :host(.yt-ui-light) .yt-cmd-palette-row.active,
  :host(.yt-ui-light) .yt-cmd-palette-row:hover {
    background: var(--md-sys-color-secondary-container);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-shortcuts-section {
    background: var(--md-sys-color-surface-container-low);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-kbd {
    background: var(--md-sys-color-surface-container-highest);
    border-color: var(--md-sys-color-outline-variant);
    color: var(--md-sys-color-on-surface);
  }
  @media (prefers-reduced-motion: reduce) {
    .yt-cmd-palette-row,
    .yt-cmd-palette-pin-btn,
    .yt-cmd-palette-item {
      transition: none !important;
    }
  }
  `;

  function ensureHostAndShadow() {
    if (!document.documentElement) return false;
    let host = document.getElementById('yt-ai-summary-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'yt-ai-summary-host';
      document.documentElement.appendChild(host);
    }
    if (!shadowRoot) {
      shadowRoot = host.attachShadow({ mode: 'open' });
      const styleEl = document.createElement('style');
      styleEl.textContent = CSS_TEXT;
      shadowRoot.appendChild(styleEl);

      dockContainer = h('div', { className: 'yt-dock' });
      modalsContainer = h('div', { className: 'yt-modals' });
      liveRegionEl = h('div', {
        className: 'yt-live-region',
        'data-ytais-live-region': 'true',
        'aria-live': 'polite',
        'aria-atomic': 'true'
      });
      shadowRoot.appendChild(dockContainer);
      shadowRoot.appendChild(modalsContainer);
      shadowRoot.appendChild(liveRegionEl);
      updateDockHistoryTab();
    }
    applyShadowAppTheme();
    ensureAppThemeMediaListener();
    if (typeof syncFullscreenDockVisibility === 'function') syncFullscreenDockVisibility();
    return true;
  }
