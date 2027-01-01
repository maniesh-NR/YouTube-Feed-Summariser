  .yt-transcript-hide-sponsors-btn,
  .yt-transcript-density-btn,
  .yt-transcript-copy-btn,
  .yt-transcript-copy-filtered-btn,
  .yt-transcript-export-srt-btn,
  .yt-transcript-export-vtt-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 8px;
    border-radius: 6px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.06);
    color: #bbb;
    font-size: 11px;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
    transition: background 0.15s, color 0.15s;
  }
  .yt-transcript-copy-filtered-btn {
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.16));
    border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.45));
    color: var(--md-sys-color-primary, #3ea6ff);
  }
  .yt-transcript-copy-filtered-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .yt-transcript-hide-sponsors-btn:hover,
  .yt-transcript-density-btn:hover,
  .yt-transcript-copy-btn:hover,
  .yt-transcript-copy-filtered-btn:hover:not(:disabled),
  .yt-transcript-export-srt-btn:hover,
  .yt-transcript-export-vtt-btn:hover {
    background: rgba(255, 255, 255, 0.12);
    color: #fff;
  }
  .yt-transcript-hide-sponsors-btn.active,
  .yt-transcript-density-btn.active {
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.18));
    border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.48));
    color: var(--md-sys-color-primary, #3ea6ff);
  }
  .yt-transcript-switch-track {
    position: relative;
    display: inline-flex;
    align-items: center;
    width: 24px;
    height: 14px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.22);
    transition: background 0.16s ease;
    flex-shrink: 0;
  }
  .yt-transcript-switch-thumb {
    width: 10px;
    height: 10px;
    border-radius: 999px;
    background: #fff;
    transform: translateX(2px);
    transition: transform 0.16s ease;
  }
  .yt-transcript-hide-sponsors-btn.active .yt-transcript-switch-track {
    background: var(--md-sys-color-primary, #3ea6ff);
  }
  .yt-transcript-hide-sponsors-btn.active .yt-transcript-switch-thumb {
    transform: translateX(12px);
  }
  .yt-transcript-sponsor-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 10px;
    margin-bottom: 8px;
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    background: rgba(255, 255, 255, 0.05);
    color: #c2cad6;
    font-size: 11px;
  }
  .yt-transcript-sponsor-show-btn {
    border: none;
    background: transparent;
    color: var(--md-sys-color-primary, #3ea6ff);
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    padding: 0;
  }
  .yt-transcript-sponsor-show-btn:hover {
    text-decoration: underline;
  }
  .yt-transcript-jump-form {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 3px 2px 8px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(0, 0, 0, 0.25);
  }
  .yt-transcript-jump-form:focus-within {
    border-color: var(--md-sys-color-primary, #3ea6ff);
  }
  .yt-transcript-jump-input {
    width: 48px;
    border: none;
    background: transparent;
    color: var(--md-sys-color-on-surface, #f1f1f1);
    font-size: 11px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums;
    outline: none;
  }
  .yt-transcript-jump-input::placeholder {
    color: rgba(255, 255, 255, 0.45);
  }
  .yt-transcript-jump-btn {
    padding: 2px 8px;
    border-radius: 999px;
    border: none;
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.2));
    color: var(--md-sys-color-primary, #3ea6ff);
    font-size: 10px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s;
  }
  .yt-transcript-jump-btn:hover {
    background: rgba(62, 166, 255, 0.32);
  }
  .yt-transcript-jump-flash {
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.2)) !important;
    outline: 1px solid var(--md-sys-color-primary, #3ea6ff);
    border-radius: 6px;
  }
  .yt-transcript-cue-jump-btn {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 1px 5px;
    margin-right: 6px;
    border-radius: 4px;
    border: 1px solid var(--yt-accent-border, rgba(62, 166, 255, 0.35));
    background: rgba(62, 166, 255, 0.08);
    color: var(--md-sys-color-primary, #3ea6ff);
    font-size: 10px;
    font-weight: 600;
    cursor: pointer;
    vertical-align: middle;
    transition: background 0.15s;
  }
  .yt-transcript-cue-jump-btn:hover {
    background: rgba(62, 166, 255, 0.22);
  }
  .yt-transcript-cue-copy-btn {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 1px 5px;
    margin-right: 6px;
    border-radius: 4px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(255, 255, 255, 0.05);
    color: var(--md-sys-color-on-surface-variant, #c3c6cf);
    font-size: 10px;
    font-weight: 600;
    cursor: pointer;
    vertical-align: middle;
    transition: background 0.15s, color 0.15s, border-color 0.15s;
  }
  .yt-transcript-cue-copy-btn:hover {
    background: rgba(255, 255, 255, 0.14);
    color: #fff;
  }
  .yt-transcript-cue-copy-btn.copied {
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.2));
    border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.45));
    color: var(--md-sys-color-primary, #3ea6ff);
  }
  .yt-player-seek-badge {
    position: absolute;
    top: 8px;
    left: 10px;
    z-index: 4;
    padding: 3px 8px;
    border-radius: 6px;
    background: rgba(10, 10, 12, 0.85);
    border: 1px solid var(--yt-accent-border, rgba(62, 166, 255, 0.45));
    color: var(--md-sys-color-primary, #3ea6ff);
    font-size: 11px;
    font-family: monospace;
    font-weight: 600;
  }