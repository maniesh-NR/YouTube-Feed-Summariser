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

