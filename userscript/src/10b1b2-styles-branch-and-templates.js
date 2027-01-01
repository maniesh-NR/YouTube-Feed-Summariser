  .yt-branch-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 6px 0 8px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    margin-bottom: 8px;
  }
  .yt-branch-chip {
    display: inline-flex;
    align-items: center;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.14);
    overflow: hidden;
    max-width: 240px;
  }
  .yt-branch-chip.active {
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.22));
    border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.55));
  }
  .yt-branch-switch-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: transparent;
    border: none;
    color: inherit;
    font-size: 11px;
    padding: 2px 7px;
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .yt-branch-del-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: none;
    border-left: 1px solid rgba(255, 255, 255, 0.1);
    color: inherit;
    opacity: 0.65;
    padding: 2px 5px;
    cursor: pointer;
  }
  .yt-branch-del-btn:hover {
    opacity: 1;
  }
  .yt-thread-star-filter-btn,
  .yt-thread-star-export-btn,
  .yt-thread-star-export-json-btn,
  .yt-thread-star-import-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    padding: 3px 8px;
    white-space: nowrap;
  }
  .yt-thread-empty-import-row {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    margin-top: 10px;
    padding-top: 8px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
  }
  .yt-thread-star-filter-btn.active,
  .yt-turn-star-btn.active {
    background: rgba(245, 158, 11, 0.18);
    border-color: rgba(245, 158, 11, 0.55);
    color: #fbbf24;
    font-weight: 600;
  }
  .yt-followup-busy {
    font-size: 12px;
    color: var(--yt-spec-call-to-action, #3ea6ff);
    font-style: italic;
    padding: 6px 12px;
  }
  .yt-prompt-template-select {
    max-width: 170px;
  }
  .yt-template-manager {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    margin: 6px 0 10px;
    border-radius: 10px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.03);
  }
  .yt-template-preset-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .yt-template-chip {
    padding: 4px 10px;
    font-size: 11px;
    font-weight: 500;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.05);
    color: inherit;
    cursor: pointer;
  }
  .yt-template-chip.active {
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.22));
    border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.55));
    font-weight: 600;
  }
  .yt-template-custom-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .yt-template-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 7px 10px;
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.03);
  }
  .yt-template-item.active {
    border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.55));
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.1));
  }
  .yt-template-item-meta {
    display: flex;
    flex-direction: column;
    min-width: 0;
    font-size: 11px;
  }
  .yt-template-item-desc {
    opacity: 0.72;
    font-size: 10.5px;
  }
  .yt-template-item-actions {
    display: flex;
    gap: 4px;
    flex-shrink: 0;
  }
  .yt-template-empty {
    font-size: 11px;
    opacity: 0.7;
  }
  .yt-template-form {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: 6px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
  }
  .yt-template-instruction-input {
    resize: vertical;
    min-height: 58px;
  }
  .yt-template-form-actions {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .yt-template-status {
    font-size: 11px;
    opacity: 0.85;
  }
  .yt-template-status.is-error {
    color: #f87171;
  }
