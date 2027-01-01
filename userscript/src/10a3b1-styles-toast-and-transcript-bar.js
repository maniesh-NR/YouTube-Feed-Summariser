  .yt-tts-toast {
    position: absolute;
    top: 100px;
    left: 50%;
    transform: translateX(-50%) translateY(-6px);
    background: rgba(18, 18, 22, 0.94);
    color: #f1f1f1;
    border: 1px solid rgba(255, 255, 255, 0.18);
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.7);
    padding: 6px 14px;
    border-radius: 20px;
    font-size: 12px;
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 8px;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.16s ease, transform 0.16s ease;
    z-index: 2147482050;
    letter-spacing: 0.3px;
    backdrop-filter: blur(8px);
  }
  .yt-tts-toast.yt-tts-toast-show {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
  }
  .yt-transcript-search-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 10px;
    margin-bottom: 12px;
    flex-wrap: wrap;
  }
  .yt-transcript-input-wrap {
    display: flex;
    align-items: center;
    gap: 6px;
    background: #212121;
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 8px;
    padding: 4px 8px;
    flex: 1;
    min-width: 200px;
  }
  .yt-transcript-search-input {
    background: transparent;
    border: none;
    color: #f1f1f1;
    font-size: 12px;
    outline: none;
    width: 100%;
  }
  .yt-transcript-search-input::placeholder {
    color: #888;
  }
  .yt-transcript-clear-btn {
    background: transparent;
    border: none;
    color: #888;
    cursor: pointer;
    padding: 2px;
    border-radius: 50%;
    display: flex;
    align-items: center;
  }
  .yt-transcript-clear-btn:hover {
    color: #fff;
    background: rgba(255, 255, 255, 0.1);
  }
  .yt-transcript-match-count {
    font-size: 11px;
    color: #aaa;
    font-family: monospace;
    white-space: nowrap;
  }
  .yt-transcript-nav-btn {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.12);
    color: #f1f1f1;
    border-radius: 6px;
    padding: 3px 8px;
    font-size: 10px;
    cursor: pointer;
    transition: background 0.15s;
  }
  .yt-transcript-nav-btn:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.15);
  }
  .yt-transcript-nav-btn:disabled {
    opacity: 0.3;
    cursor: not-allowed;
  }
  .yt-transcript-stats-badge {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    background: rgba(255, 255, 255, 0.05);
    color: #b7c0ce;
    font-size: 10.5px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .yt-follow-along-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 9px;
    border-radius: 6px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.06);
    color: #bbb;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }
  .yt-follow-along-btn.active {
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.18));
    border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.48));
    color: var(--md-sys-color-primary, #3ea6ff);
  }
  .yt-transcript-sync-cue-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 9px;
    border-radius: 6px;
    border: 1px solid var(--yt-accent-border, rgba(62, 166, 255, 0.55));
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.2));
    color: var(--md-sys-color-primary, #3ea6ff);
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    transition: background 0.15s, border-color 0.15s;
  }
  .yt-transcript-sync-cue-btn:hover {
    background: rgba(62, 166, 255, 0.3);
  }
  .yt-transcript-speed-group {
    display: inline-flex;
    align-items: center;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.12);
    overflow: hidden;
  }
  .yt-transcript-speed-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 3px 6px;
    font-size: 11px;
    font-weight: 500;
    line-height: 1;
    color: #a0aab8;
    background: transparent;
    border: none;
    border-right: 1px solid rgba(255, 255, 255, 0.08);
    cursor: pointer;
    transition: background 0.15s, color 0.15s;
    user-select: none;
  }
  .yt-transcript-speed-btn:last-child {
    border-right: none;
  }
  .yt-transcript-speed-btn:hover {
    background: rgba(255, 255, 255, 0.1);
    color: #fff;
  }
  .yt-transcript-speed-btn.active {
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.22));
    color: var(--md-sys-color-primary, #3ea6ff);
    font-weight: 600;
  }
  @keyframes yt-tx-fs-pulse {
    0% { box-shadow: 0 0 0 2px var(--md-sys-color-primary, #3ea6ff); transform: scale(1.06); }
    100% { box-shadow: 0 0 0 0 transparent; transform: scale(1); }
  }
  .yt-transcript-font-group {
    display: inline-flex;
    align-items: center;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.08);
    border: 1.5px solid rgba(255, 255, 255, 0.28);
    overflow: hidden;
    transition: border-color 180ms ease, box-shadow 180ms ease, background 180ms ease;
  }
  .yt-transcript-font-group:focus-within,
  .yt-transcript-font-group[data-changing="true"] {
    border-color: var(--md-sys-color-primary, #3ea6ff);
    box-shadow: 0 0 0 2px rgba(62, 166, 255, 0.35);
  }
  .yt-transcript-font-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 4px 7px;
    font-size: 11px;
    font-weight: 700;
    line-height: 1;
    color: #f8fafc;
    background: transparent;
    border: none;
    cursor: pointer;
    transition: background 160ms ease, color 160ms ease, transform 120ms ease, opacity 160ms ease;
    user-select: none;
  }
  .yt-transcript-font-btn:hover:not(:disabled) {
    background: rgba(62, 166, 255, 0.28);
    color: #fff;
  }
  .yt-transcript-font-btn:active:not(:disabled) {
    transform: scale(0.93);
  }
  .yt-transcript-font-btn:focus-visible {
    outline: 2px solid var(--md-sys-color-primary, #3ea6ff);
    outline-offset: -2px;
  }
  .yt-transcript-font-btn:disabled {
    color: #94a3b8;
    opacity: 0.38;
    cursor: not-allowed;
  }
  .yt-transcript-font-readout {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    padding: 2px 7px;
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.22));
    color: #e0f2fe;
    border-left: 1px solid rgba(255, 255, 255, 0.18);
    border-right: 1px solid rgba(255, 255, 255, 0.18);
    transition: background 180ms ease, color 180ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
    user-select: none;
  }
  .yt-transcript-font-readout[data-changing="true"] {
    background: var(--md-sys-color-primary, #3ea6ff);
    color: #0b1120;
    animation: yt-tx-fs-pulse 260ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .yt-transcript-font-group[data-last-dir="dec"] .yt-transcript-font-dec-btn,
  .yt-transcript-font-group[data-last-dir="inc"] .yt-transcript-font-inc-btn {
    background: var(--md-sys-color-primary, #3ea6ff);
    color: #0b1120;
    transform: scale(0.96);
  }
  .yt-transcript-font-size-label {
    font-size: 10px;
    font-weight: 700;
    line-height: 1;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums;
    user-select: none;
  }
  .yt-transcript-font-scale {
    display: inline-flex;
    align-items: flex-end;
    gap: 2px;
    height: 7px;
  }
  .yt-transcript-font-scale-dot {
    display: inline-block;
    width: 3px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.32);
    transition: background 180ms ease, opacity 180ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .yt-transcript-font-scale-dot.filled {
    background: currentColor;
    opacity: 1;
  }
  .yt-transcript-font-scale-dot.current {
    transform: scaleY(1.18);
  }
  .yt-transcript-container {
    transition: border-color 220ms ease, box-shadow 220ms ease;
  }
  .yt-transcript-container.yt-tx-fs-changing {
    border-color: var(--md-sys-color-primary, #3ea6ff);
    box-shadow: 0 0 0 2px rgba(62, 166, 255, 0.25);
  }
  .yt-transcript-container .yt-transcript-line {
    transition: font-size 180ms cubic-bezier(0.22, 1, 0.36, 1), line-height 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .yt-transcript-container.yt-tx-fs-11 .yt-transcript-line { font-size: 11px; line-height: 1.45; }
  .yt-transcript-container.yt-tx-fs-12 .yt-transcript-line { font-size: 12px; line-height: 1.5; }
  .yt-transcript-container.yt-tx-fs-13 .yt-transcript-line { font-size: 13px; line-height: 1.55; }
  .yt-transcript-container.yt-tx-fs-14 .yt-transcript-line { font-size: 14px; line-height: 1.58; }
  .yt-transcript-container.yt-tx-fs-16 .yt-transcript-line { font-size: 16px; line-height: 1.62; }
  .yt-transcript-progress-wrap {
    position: relative; display: flex; align-items: center; gap: 8px; padding: 4px 2px 6px;
  }
  .yt-transcript-progress-track {
    position: relative; flex: 1; height: 10px; display: flex; align-items: center; cursor: pointer;
    border-radius: 999px; background: transparent;
  }
  .yt-transcript-progress-track:focus-visible { outline: 2px solid var(--md-sys-color-primary, #3ea6ff); outline-offset: 2px; }
  .yt-transcript-progress-rail {
    width: 100%; height: 5px; border-radius: 999px; background: rgba(255, 255, 255, 0.14); overflow: hidden;
  }
  .yt-transcript-progress-fill {
    height: 100%; border-radius: 999px; background: var(--md-sys-color-primary, #3ea6ff);
    transition: width 150ms ease-out;
  }
  .yt-transcript-progress-tooltip {
    position: absolute; bottom: calc(100% + 4px); transform: translateX(-50%); pointer-events: none;
    padding: 3px 7px; border-radius: 6px; background: #1e293b; color: #f8fafc;
    border: 1px solid rgba(255, 255, 255, 0.22); box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
    font-size: 10px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    white-space: nowrap; max-width: 240px; overflow: hidden; text-overflow: ellipsis; z-index: 30;
  }
  .yt-transcript-progress-label {
    font-size: 10px; font-weight: 700; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums; color: #cbd5e1; white-space: nowrap;
  }
  @media (prefers-reduced-motion: reduce) {
    .yt-transcript-font-group,
    .yt-transcript-font-btn,
    .yt-transcript-font-readout,
    .yt-transcript-font-scale-dot,
    .yt-transcript-progress-fill,
    .yt-transcript-container,
    .yt-transcript-container .yt-transcript-line {
      transition-duration: 0.01ms !important;
      animation-duration: 0.01ms !important;
    }
  }
