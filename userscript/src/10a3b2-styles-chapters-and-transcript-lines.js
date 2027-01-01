  .yt-chapter-bar {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    margin-bottom: 12px;
    background: var(--md-sys-color-surface-container, rgba(255, 255, 255, 0.04));
    border: 1px solid var(--md-sys-color-outline-variant, rgba(255, 255, 255, 0.12));
    border-radius: 12px;
  }
  .yt-chapter-header-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .yt-chapter-meta-left {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px;
    min-width: 0;
  }
  .yt-chapter-meta {
    font-size: 11.5px;
    font-weight: 600;
    color: var(--md-sys-color-on-surface, #e2e2e9);
    font-variant-numeric: tabular-nums;
  }
  .yt-chapter-active-readout {
    font-size: 11.5px;
    font-weight: 500;
    color: var(--md-sys-color-primary, #a3c9ff);
    font-variant-numeric: tabular-nums;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 240px;
  }
  .yt-chapter-chunk-tag {
    font-size: 11px;
    color: var(--md-sys-color-on-surface-variant, #c3c6cf);
  }
  .yt-chapter-nav-group {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }
  .yt-chapter-prev-btn,
  .yt-chapter-next-btn {
    padding: 3px 8px;
    min-height: 26px;
    border-radius: 8px;
    border: 1px solid var(--md-sys-color-outline-variant, rgba(255, 255, 255, 0.16));
    background: var(--md-sys-color-surface-container-low, rgba(24, 24, 27, 0.9));
    color: var(--md-sys-color-on-surface, #e4e4e7);
    font-size: 11px;
    font-weight: 500;
    cursor: pointer;
    transition: border-color 0.15s, background 0.15s;
  }
  .yt-chapter-prev-btn:hover,
  .yt-chapter-next-btn:hover {
    border-color: var(--md-sys-color-primary, #a3c9ff);
    background: var(--md-sys-color-surface-container-high, rgba(62, 166, 255, 0.12));
  }
  .yt-chapter-prev-btn:focus-visible,
  .yt-chapter-next-btn:focus-visible,
  .yt-chapter-scrubber-seg:focus-visible,
  .yt-chapter-btn:focus-visible {
    outline: 2px solid var(--md-sys-color-primary, #a3c9ff);
    outline-offset: 2px;
  }
  .yt-chapter-scrubber {
    display: flex;
    align-items: stretch;
    gap: 3px;
    width: 100%;
    height: 24px;
    padding: 3px;
    border-radius: 9px;
    background: var(--md-sys-color-surface-container-low, rgba(16, 18, 24, 0.8));
    border: 1px solid var(--md-sys-color-outline-variant, rgba(255, 255, 255, 0.12));
    box-sizing: border-box;
  }
  .yt-chapter-scrubber-seg {
    min-width: 14px;
    height: 100%;
    border: none;
    border-radius: 5px;
    background: var(--md-sys-color-surface-container-highest, rgba(255, 255, 255, 0.16));
    cursor: pointer;
    padding: 0;
    transition: background 0.15s, transform 0.12s;
  }
  .yt-chapter-scrubber-seg:hover {
    background: var(--yt-accent-tint, rgba(163, 201, 255, 0.45));
  }
  .yt-chapter-scrubber-seg.past {
    background: rgba(163, 201, 255, 0.5);
  }
  .yt-chapter-scrubber-seg.active {
    background: var(--md-sys-color-primary, #a3c9ff);
    box-shadow: 0 0 0 1px var(--md-sys-color-primary, #a3c9ff);
  }
  .yt-chapter-list {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .yt-chapter-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 9px;
    min-height: 28px;
    border-radius: 9px;
    border: 1px solid var(--md-sys-color-outline-variant, rgba(255, 255, 255, 0.14));
    background: var(--md-sys-color-surface-container-low, rgba(24, 24, 27, 0.9));
    color: var(--md-sys-color-on-surface, #e4e4e7);
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
    max-width: 100%;
    transition: border-color 0.15s, background 0.15s, color 0.15s;
  }
  .yt-chapter-btn:hover {
    border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.55));
    background: var(--md-sys-color-surface-container-high, rgba(62, 166, 255, 0.12));
  }
  .yt-chapter-btn.active {
    border-color: var(--md-sys-color-primary, #a3c9ff);
    background: var(--md-sys-color-primary-container, rgba(62, 166, 255, 0.22));
    color: var(--md-sys-color-on-primary-container, #d3e4ff);
    font-weight: 600;
  }
  .yt-chapter-ts {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums;
    font-size: 11px;
    color: var(--md-sys-color-primary, #a3c9ff);
    font-weight: 600;
  }
  .yt-chapter-btn.active .yt-chapter-ts {
    color: var(--md-sys-color-on-primary-container, #d3e4ff);
  }
  .yt-chapter-title {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .yt-section-jump-target {
    outline: 2px solid var(--md-sys-color-primary, #a3c9ff);
    outline-offset: 2px;
    border-radius: 6px;
    background: var(--md-sys-color-primary-container, rgba(62, 166, 255, 0.18));
    transition: outline-color 0.25s ease, background 0.25s ease;
  }
  @media (prefers-reduced-motion: reduce) {
    .yt-section-jump-target,
    .yt-chapter-scrubber-seg,
    .yt-chapter-btn,
    .yt-speaking-indicator,
    .yt-playback-indicator,
    .yt-podcast-turn,
    .yt-podcast-export-btn,
    .yt-podcast-preset-btn,
    .yt-podcast-speaker-channel,
    .yt-podcast-host-preview-btn {
      transition: none !important;
      animation: none !important;
    }
  }
  .yt-transcript-line {
    padding: 6px 8px;
    margin-bottom: 3px;
    border-radius: 6px;
    line-height: 1.6;
    transition: background 0.15s, padding 0.15s, line-height 0.15s;
  }
  .yt-transcript-container.yt-transcript-compact .yt-transcript-line {
    padding: 1px 6px;
    margin-bottom: 0;
    line-height: 1.28;
    border-radius: 4px;
  }
  .yt-transcript-container.yt-transcript-compact .yt-transcript-line.yt-transcript-line-speaking {
    padding: 3px 8px !important;
  }
  .yt-transcript-line:hover {
    background: rgba(255, 255, 255, 0.04);
  }
  .yt-transcript-line.yt-transcript-line-speaking {
    background: var(--md-sys-color-primary-container) !important;
    border: 1px solid var(--md-sys-color-primary) !important;
    padding: 6px 10px !important;
    border-radius: 10px;
    transition: all 0.2s ease;
  }
  .yt-transcript-line.yt-transcript-line-speaking .yt-ts-link {
    color: var(--md-sys-color-on-primary-container) !important;
    font-weight: 700 !important;
  }
  .yt-transcript-line.yt-transcript-line-speaking .yt-transcript-text {
    color: var(--md-sys-color-on-primary-container) !important;
    font-weight: 500 !important;
  }
  .yt-speaking-indicator,
  .yt-playback-indicator {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    vertical-align: middle;
    margin-right: 6px;
    color: var(--md-sys-color-primary, #3ea6ff);
  }
  .yt-speaking-indicator {
    animation: yt-pulse-speaking 1.2s infinite ease-in-out;
  }
  .yt-playback-indicator {
    font-size: 10px;
    font-weight: 600;
    padding: 1px 6px;
    border-radius: 999px;
    background: var(--md-sys-color-surface-container-highest, rgba(62, 166, 255, 0.16));
    color: var(--md-sys-color-on-primary-container, #d3e4ff);
    border: 1px solid var(--md-sys-color-primary, #3ea6ff);
  }
  @keyframes yt-pulse-speaking {
    0%, 100% { opacity: 0.7; transform: scale(0.95); }
    50% { opacity: 1; transform: scale(1.1); }
  }
  .yt-transcript-highlight {
    background: #fbc02d;
    color: #000;
    padding: 1px 3px;
    border-radius: 3px;
    font-weight: 600;
  }
  .yt-transcript-highlight.active {
    background: #ff7043;
    color: #fff;
    outline: 2px solid #fff;
  }
  .yt-icon-tool-btn {
    background: transparent;
    border: none;
    color: var(--yt-spec-text-secondary, #aaa);
    padding: 6px;
    border-radius: 4px;
    cursor: pointer;
    display: flex;
    align-items: center;
  }
  .yt-icon-tool-btn:hover {
    background: rgba(255,255,255,0.1);
    color: #fff;
  }
