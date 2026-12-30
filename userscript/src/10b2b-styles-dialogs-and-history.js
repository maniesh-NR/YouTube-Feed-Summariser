  .yt-dialog-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .yt-dialog-header h3 {
    margin: 0;
    font-size: 16px;
  }
  .yt-dialog-info {
    font-size: 12px;
    color: var(--md-sys-color-on-surface-variant, #aaa);
    line-height: 1.4;
  }
  .yt-keys-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-height: 200px;
    overflow-y: auto;
  }
  .yt-key-row {
    display: flex;
    align-items: center;
    gap: 8px;
    background: var(--md-sys-color-surface-container-high, rgba(255,255,255,0.05));
    padding: 6px 10px;
    border-radius: 10px;
  }
  .yt-input {
    background: rgba(255,255,255,0.08);
    border: 1px solid rgba(255,255,255,0.1);
    border-radius: 6px;
    color: var(--md-sys-color-on-surface, #fff);
    padding: 6px 10px;
    font-size: 12px;
    outline: none;
  }
  .yt-key-name-input {
    flex: 1;
  }
  .yt-key-mask {
    font-size: 12px;
    color: #aaa;
    font-family: monospace;
  }
  .yt-del-btn {
    background: rgba(168, 32, 26, 0.4);
    color: #ff8580;
  }
  .yt-add-key-form {
    display: flex;
    flex-direction: column;
    gap: 8px;
    border-top: 1px solid var(--md-sys-color-outline-variant, rgba(255,255,255,0.08));
    padding-top: 12px;
  }
  .yt-quick-menu-box {
    border-radius: 18px;
    padding: 0;
  }
  .yt-quick-menu-body {
    padding: var(--yt-ui-density-pad, 12px);
    display: flex;
    flex-direction: column;
    gap: 8px;
    overflow-y: auto;
    flex: 1;
  }
  .yt-quick-menu-item {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    text-align: left;
    background: var(--md-sys-color-surface-container-high, rgba(255,255,255,0.06));
    border: 1px solid var(--md-sys-color-outline-variant, rgba(255,255,255,0.1));
    border-radius: 12px;
    padding: 10px 12px;
    color: var(--md-sys-color-on-surface, #e2e2e9);
    cursor: pointer;
    transition: background 0.15s ease, border-color 0.15s ease;
  }
  .yt-quick-menu-item:hover {
    background: var(--md-sys-color-secondary-container, rgba(163, 201, 255, 0.18));
    border-color: var(--md-sys-color-primary, #a3c9ff);
  }
  .yt-quick-menu-item-title {
    font-size: 13px;
    font-weight: 600;
  }
  .yt-quick-menu-item-sub {
    font-size: 11px;
    color: var(--md-sys-color-on-surface-variant, #c3c6cf);
  }

  /* History dock tab */
  .yt-dock-history-tab {
    background: rgba(0, 74, 119, 0.8);
    background: color-mix(in srgb, var(--md-sys-color-primary-container, #004a77) 80%, transparent);
    color: var(--md-sys-color-on-primary-container, #d3e4ff);
    border: 1px solid var(--yt-accent-border, rgba(62, 166, 255, 0.45));
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
  }
  .yt-dock-history-tab:hover {
    background: rgba(0, 74, 119, 0.9);
    background: color-mix(in srgb, var(--md-sys-color-primary-container, #004a77) 90%, transparent);
  }
  .yt-dock-history-title {
    font-weight: 600;
    color: var(--md-sys-color-on-primary-container, var(--md-sys-color-primary, #e0e7ff));
  }
  .yt-settings-transfer-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 8px;
    padding-top: 10px;
    border-top: 1px solid var(--md-sys-color-outline-variant, rgba(255,255,255,0.12));
  }
  .yt-export-keys-warning {
    padding: 7px 10px;
    border-radius: 10px;
    font-size: 11px;
    line-height: 1.4;
    background: rgba(245, 158, 11, 0.14);
    border: 1px solid rgba(245, 158, 11, 0.42);
    color: var(--md-sys-color-on-surface, #fde68a);
  }
  .yt-settings-transfer-status {
    padding: 8px 10px;
    border-radius: 10px;
    font-size: 12px;
    background: var(--md-sys-color-primary-container, rgba(62, 166, 255, 0.2));
    color: var(--md-sys-color-on-primary-container, #d3e4ff);
    border: 1px solid var(--yt-accent-border, rgba(62, 166, 255, 0.35));
  }
  .yt-settings-transfer-status.is-error {
    background: var(--md-sys-color-error-container, rgba(239, 68, 68, 0.2));
    color: var(--md-sys-color-on-error-container, #fecaca);
    border-color: rgba(239, 68, 68, 0.45);
  }
  .yt-dock-open-history-btn {
    opacity: 0.8;
  }
  .yt-dock-open-history-btn:hover {
    opacity: 1;
    background: rgba(255,255,255,0.15);
  }

  /* Clickable title anchor */
  .yt-win-title-link {
    text-decoration: none;
    color: inherit;
    cursor: pointer;
    display: inline-block;
    transition: color 0.15s ease;
  }
  .yt-win-title-link:hover {
    color: var(--yt-spec-call-to-action, #3ea6ff);
    text-decoration: underline;
  }

  /* Summary page top bar & Action pills */
  .yt-summary-page-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.07);
    border-radius: 8px;
    margin-bottom: 12px;
    flex-wrap: wrap;
  }
  .yt-action-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 11px;
    border-radius: 14px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    text-decoration: none;
    transition: all 0.15s ease;
    border: 1px solid rgba(255, 255, 255, 0.12);
    background: rgba(255, 255, 255, 0.06);
    color: var(--yt-spec-text-primary, #f1f1f1);
  }
  .yt-action-pill:hover {
    background: rgba(255, 255, 255, 0.14);
    border-color: rgba(255, 255, 255, 0.25);
    color: #fff;
  }
  .yt-open-video-pill {
    color: #93c5fd;
    border-color: rgba(147, 197, 253, 0.3);
    background: rgba(59, 130, 246, 0.1);
  }
  .yt-open-video-pill:hover {
    background: rgba(59, 130, 246, 0.2);
    border-color: rgba(147, 197, 253, 0.5);
    color: #bfdbfe;
  }
  .yt-history-pill {
    color: #d8b4fe;
    border-color: rgba(216, 180, 254, 0.3);
    background: rgba(168, 85, 247, 0.1);
  }
  .yt-history-pill:hover {
    background: rgba(168, 85, 247, 0.2);
    border-color: rgba(216, 180, 254, 0.5);
    color: #e9d5ff;
  }

  /* History Dialog Floating Window (Movable, Resizable & Theme-Synced) */
  .yt-history-dialog-box {
    background: var(--md-sys-color-surface-container-low, #191c22);
    color: var(--md-sys-color-on-surface, #e2e2e9);
    font-family: var(--yt-ui-font, inherit);
    font-size: var(--yt-ui-font-size, 13px);
    border-radius: 20px;
    padding: 0;
    box-shadow: 0 16px 48px rgba(0,0,0,0.65);
    border: 1px solid var(--md-sys-color-outline-variant, rgba(255,255,255,0.12));
    display: flex;
    flex-direction: column;
    gap: 0;
  }
  .yt-history-search-bar {
    display: flex;
    align-items: center;
    background: var(--md-sys-color-surface-container-high, rgba(255, 255, 255, 0.05));
    border: 1px solid var(--md-sys-color-outline-variant, rgba(255, 255, 255, 0.12));
    border-radius: 10px;
    padding: 2px 10px;
    margin: 12px 16px 8px 16px;
  }
  .yt-history-search-input {
    flex: 1;
    background: transparent;
    border: none;
    outline: none;
    color: var(--md-sys-color-on-surface, #fff);
    padding: 8px 6px;
    font-size: 13px;
  }
  .yt-history-filter-bar {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0 16px 8px 16px;
  }
  .yt-history-mode-row,
  .yt-history-tag-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .yt-history-mode-btn,
  .yt-history-tag-btn {
    background: var(--md-sys-color-surface-container, rgba(255, 255, 255, 0.04));
    border: 1px solid var(--md-sys-color-outline-variant, rgba(255, 255, 255, 0.14));
    border-radius: 8px;
    color: var(--md-sys-color-on-surface-variant, #b8bcc8);
    font-size: 11px;
    font-weight: 500;
    padding: 4px 8px;
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
  }
  .yt-history-mode-btn:hover,
  .yt-history-tag-btn:hover {
    color: var(--md-sys-color-on-surface, #fff);
    border-color: var(--md-sys-color-primary, #3ea6ff);
  }
  .yt-history-mode-btn.active {
    background: var(--md-sys-color-primary-container, rgba(62, 166, 255, 0.2));
    color: var(--md-sys-color-on-primary-container, #dbeafe);
    border-color: var(--md-sys-color-primary, #3ea6ff);
  }
  .yt-history-tag-btn.active {
    background: var(--md-sys-color-secondary-container, rgba(168, 85, 247, 0.2));
    color: var(--md-sys-color-on-secondary-container, #f3e8ff);
    border-color: var(--md-sys-color-primary, #a855f7);
  }
  .yt-history-persona-select,
  .yt-history-sort-select {
    font-size: 11px !important;
    padding: 4px 8px !important;
    border-radius: 8px !important;
  }
  .yt-history-reset-filters-btn {
    font-size: 11px !important;
    padding: 4px 8px !important;
    color: var(--md-sys-color-primary, #3ea6ff) !important;
  }
  .yt-history-selection-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-top: 4px;
  }
  .yt-history-selection-left {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .yt-history-select-all-btn,
  .yt-history-clear-selection-btn {
    font-size: 11px !important;
    padding: 4px 9px !important;
  }
  .yt-history-selected-count {
    font-size: 11px;
    font-weight: 600;
    color: var(--md-sys-color-primary, #3ea6ff);
    font-variant-numeric: tabular-nums;
  }
  .yt-history-bulk-delete-btn {
    display: inline-flex !important;
    align-items: center;
    gap: 5px;
    font-size: 11px !important;
    font-weight: 600 !important;
    padding: 4px 10px !important;
    border-radius: 999px !important;
  }
  .yt-history-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    overflow-y: auto;
    flex: 1;
    padding: 6px 16px 12px 16px;
  }
  .yt-history-card {
    display: flex;
    align-items: center;
    gap: 12px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 10px;
    padding: 10px;
    transition: background 0.15s ease, border-color 0.15s ease;
  }
  .yt-history-card:hover {
    background: rgba(255, 255, 255, 0.07);
    border-color: rgba(255, 255, 255, 0.15);
  }
  .yt-history-card.is-pinned {
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.1));
    border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.42));
  }
  .yt-history-card.is-keyboard-active {
    background: var(--md-sys-color-secondary-container, rgba(62, 166, 255, 0.16));
    border-color: var(--md-sys-color-primary, #3ea6ff);
    box-shadow: 0 0 0 2px var(--yt-accent-border, rgba(62, 166, 255, 0.45));
  }
  .yt-history-select-checkbox {
    width: 15px;
    height: 15px;
    flex-shrink: 0;
    cursor: pointer;
    accent-color: var(--md-sys-color-primary, #3ea6ff);
  }
  .yt-history-pinned-badge {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 1px 6px;
    border-radius: 4px;
    font-size: 10px;
    font-weight: 600;
    background: var(--md-sys-color-primary-container, rgba(62, 166, 255, 0.22));
    color: var(--md-sys-color-on-primary-container, #dbeafe);
  }
  .yt-history-pin-btn {
    padding: 6px 8px !important;
    border-radius: 999px !important;
  }
  .yt-history-pin-btn.is-pinned {
    background: var(--md-sys-color-primary-container, rgba(62, 166, 255, 0.24)) !important;
    color: var(--md-sys-color-on-primary-container, #dbeafe) !important;
    border-color: var(--md-sys-color-primary, #3ea6ff) !important;
  }
  .yt-history-thumb-wrap {
    width: 96px;
    height: 54px;
    flex-shrink: 0;
    border-radius: 6px;
    overflow: hidden;
    background: #1a1a1a;
    cursor: pointer;
  }
  .yt-history-thumb {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .yt-history-info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .yt-history-item-title {
    font-size: 13px;
    font-weight: 600;
    color: #f1f1f1;
    text-decoration: none;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .yt-history-item-title:hover {
    color: var(--yt-spec-call-to-action, #3ea6ff);
    text-decoration: underline;
  }
  .yt-history-item-meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    font-size: 11px;
    color: #888;
  }
  .yt-history-badge {
    padding: 1px 6px;
    border-radius: 4px;
    font-size: 10px;
    font-weight: 500;
    text-transform: uppercase;
    letter-spacing: 0.4px;
  }
  .yt-history-badge.mode {
    background: rgba(62, 166, 255, 0.18);
    color: #70baff;
  }
  .yt-history-badge.model {
    background: rgba(168, 85, 247, 0.18);
    color: #c084fc;
  }
  .yt-history-badge.persona {
    background: rgba(148, 163, 184, 0.18);
    color: #cbd5e1;
  }
  .yt-history-trait-badge {
    padding: 1px 6px;
    border-radius: 4px;
    font-size: 10px;
    font-weight: 500;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.14);
    color: #e2e8f0;
  }
  .yt-history-date {
    color: #888;
  }
  .yt-history-snippet {
    font-size: 12px;
    color: #aaa;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    line-height: 1.3;
  }
  .yt-history-qa-match {
    font-size: 11px;
    color: var(--md-sys-color-primary, #70baff);
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.12));
    border: 1px solid var(--yt-accent-border, rgba(62, 166, 255, 0.3));
    border-radius: 6px;
    padding: 2px 8px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .yt-history-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }
  .yt-history-reopen-btn {
    padding: 6px 12px !important;
    font-size: 12px !important;
  }
  .yt-history-video-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 6px 10px !important;
    font-size: 12px !important;
    text-decoration: none;
  }
  .yt-history-del-btn {
    padding: 6px 8px !important;
    color: #ff8580 !important;
  }
  .yt-history-empty {
    padding: 32px 16px;
    text-align: center;
    color: #888;
    font-size: 13px;
    line-height: 1.5;
  }
  .yt-history-batch-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 16px;
    border-top: 1px solid var(--md-sys-color-outline-variant, rgba(255, 255, 255, 0.08));
    background: var(--md-sys-color-surface-container-low, rgba(255, 255, 255, 0.02));
    font-size: 11.5px;
  }
  .yt-history-batch-summary {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--md-sys-color-on-surface-variant, #a1a1aa);
    font-variant-numeric: tabular-nums;
  }
  .yt-history-batch-status {
    color: var(--md-sys-color-primary, #3ea6ff);
    font-weight: 600;
  }
  .yt-history-batch-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .yt-history-batch-btn {
    display: inline-flex !important;
    align-items: center;
    gap: 5px;
    padding: 5px 10px !important;
    font-size: 11.5px !important;
    border-radius: 999px !important;
    white-space: nowrap;
  }
  .yt-history-batch-btn:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .yt-history-footer {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    border-top: 1px solid var(--md-sys-color-outline-variant, rgba(255, 255, 255, 0.08));
    padding: 12px 16px;
    background: var(--md-sys-color-surface-container, rgba(0,0,0,0.15));
  }
  .yt-history-kbd-hint {
    font-size: 11px;
    color: var(--md-sys-color-on-surface-variant, #9aa0a6);
  }
  @media (max-width: 560px) {
    .yt-history-card {
      flex-wrap: wrap;
      align-items: flex-start;
    }
    .yt-history-actions {
      width: 100%;
      justify-content: flex-end;
      flex-wrap: wrap;
    }
  }

