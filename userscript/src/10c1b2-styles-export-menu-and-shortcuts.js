  .yt-readability-progress-track {
    position: sticky;
    top: 46px;
    z-index: 19;
    width: 100%;
    height: 3px;
    background: rgba(255, 255, 255, 0.1);
    flex-shrink: 0;
  }
  .yt-readability-progress-fill {
    height: 100%;
    width: 0%;
    background: var(--md-sys-color-primary, #3ea6ff);
    transition: width 0.15s ease;
  }
  .yt-readability-progress-pct {
    font-size: 11px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    padding: 2px 8px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.06);
    color: #d4d4d8;
    font-variant-numeric: tabular-nums;
  }
  .yt-readability-toc-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    overflow-x: auto;
    padding: 8px 10px;
    margin: 0 0 18px 0;
    border-radius: 12px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    background: rgba(255, 255, 255, 0.04);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  .yt-readability-toc-label {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #a1a1aa;
    margin-right: 4px;
    flex-shrink: 0;
  }
  .yt-readability-toc-item {
    padding: 3px 10px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.06);
    color: #e4e4e7;
    font-size: 11px;
    font-weight: 500;
    white-space: nowrap;
    flex-shrink: 0;
    cursor: pointer;
  }
  .yt-readability-toc-item.active {
    background: var(--md-sys-color-primary, #3ea6ff);
    color: var(--md-sys-color-on-primary, #001d35);
    border-color: transparent;
    font-weight: 600;
  }
  .yt-readability-container.theme-light .yt-readability-toc-bar,
  .yt-readability-container.theme-light .yt-readability-toc-item,
  .yt-readability-container.theme-light .yt-readability-progress-pct {
    background: #ffffff !important;
    border-color: #d0d7de !important;
    color: #1f2328 !important;
  }
  .yt-readability-container.theme-light .yt-readability-toc-item.active {
    background: #0969da !important;
    color: #ffffff !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-toc-bar,
  .yt-readability-container.theme-sepia .yt-readability-toc-item,
  .yt-readability-container.theme-sepia .yt-readability-progress-pct {
    background: #efe5cd !important;
    border-color: #d8c8a6 !important;
    color: #433422 !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-toc-item.active {
    background: #7a4d10 !important;
    color: #ffffff !important;
  }
  /* Export Popover Dropdown */
  .yt-export-popover {
    position: absolute;
    z-index: 60;
    width: 290px;
    max-height: calc(100% - 64px);
    overflow-y: auto;
    background: #1f1f1f;
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 12px;
    box-shadow: 0 12px 36px rgba(0, 0, 0, 0.75);
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    animation: ytPopIn 0.15s ease-out;
  }
  @keyframes ytPopIn {
    from { opacity: 0; transform: translateY(-4px) scale(0.97); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  .yt-export-header {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: #888;
    padding: 6px 10px 4px 10px;
  }
  .yt-export-item {
    display: flex;
    align-items: center;
    gap: 10px;
    background: transparent;
    border: none;
    color: #f1f1f1;
    text-align: left;
    padding: 8px 10px;
    border-radius: 8px;
    cursor: pointer;
    transition: background 0.12s ease;
  }
  .yt-export-item:hover {
    background: rgba(255, 255, 255, 0.08);
  }
  .yt-export-item-text {
    flex: 1;
    min-width: 0;
  }
  .yt-export-item-title {
    font-size: 13px;
    font-weight: 500;
    color: #f1f1f1;
    line-height: 1.3;
  }
  .yt-export-item-sub {
    font-size: 11px;
    color: var(--md-sys-color-on-surface-variant);
    margin-top: 1px;
  }
  .yt-win-shortcuts-btn {
    font-size: 12px;
    font-weight: 700;
    min-width: 26px;
    justify-content: center;
  }
  .yt-win-shortcuts-btn.active {
    background: var(--md-sys-color-primary-container, rgba(62, 166, 255, 0.22));
    color: var(--md-sys-color-on-primary-container, #d3e4ff);
  }
  .yt-win-shortcuts-popover {
    position: absolute;
    top: 48px;
    right: 12px;
    z-index: 65;
    width: 310px;
    max-width: calc(100% - 24px);
    max-height: 65%;
    overflow-y: auto;
    background: var(--md-sys-color-surface-container-high, #1f2229);
    color: var(--md-sys-color-on-surface, #e2e2e9);
    border: 1px solid var(--md-sys-color-outline-variant, rgba(255, 255, 255, 0.16));
    border-radius: 14px;
    box-shadow: 0 14px 40px rgba(0, 0, 0, 0.72);
    padding: 12px;
    animation: ytPopIn 0.14s ease-out;
  }
  .yt-win-shortcuts-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    padding-bottom: 8px;
    margin-bottom: 8px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  }
  .yt-win-shortcuts-head strong {
    display: block;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--md-sys-color-primary, #a3c9ff);
  }
  .yt-win-shortcuts-sub {
    display: block;
    font-size: 10px;
    color: var(--md-sys-color-on-surface-variant, #a8b0bf);
  }
  .yt-win-shortcuts-close {
    background: transparent;
    border: none;
    color: inherit;
    font-size: 16px;
    line-height: 1;
    cursor: pointer;
    padding: 2px 6px;
    border-radius: 6px;
  }
  .yt-win-shortcuts-close:hover {
    background: rgba(255, 255, 255, 0.1);
  }
  .yt-win-shortcuts-body {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .yt-win-shortcuts-scope {
    margin: 0 0 4px 0;
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--md-sys-color-on-surface-variant, #a8b0bf);
  }
  .yt-shortcuts-search-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 18px 8px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }
  .yt-shortcuts-search-wrap {
    position: relative;
    flex: 1;
    display: flex;
    align-items: center;
  }
  .yt-win-shortcuts-search-wrap {
    margin-bottom: 8px;
  }
  .yt-shortcuts-search-input {
    width: 100%;
    padding: 6px 26px 6px 10px;
    border-radius: 999px;
    border: 1px solid var(--md-sys-color-outline-variant, rgba(255, 255, 255, 0.18));
    background: var(--md-sys-color-surface-container, #171a21);
    color: var(--md-sys-color-on-surface, #e2e2e9);
    font-size: 12px;
    outline: none;
  }
  .yt-shortcuts-search-input:focus {
    border-color: var(--md-sys-color-primary, #a3c9ff);
  }
  .yt-shortcuts-search-clear {
    position: absolute;
    right: 6px;
    background: transparent;
    border: none;
    color: var(--md-sys-color-on-surface-variant, #a8b0bf);
    font-size: 14px;
    line-height: 1;
    cursor: pointer;
    padding: 2px 5px;
    border-radius: 999px;
    align-items: center;
    justify-content: center;
  }
  .yt-shortcuts-search-clear:hover {
    background: rgba(255, 255, 255, 0.1);
    color: var(--md-sys-color-on-surface, #e2e2e9);
  }
  .yt-shortcuts-search-count {
    font-size: 11px;
    color: var(--md-sys-color-on-surface-variant, #a8b0bf);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .yt-shortcuts-empty {
    margin: 0;
    padding: 16px 8px;
    text-align: center;
    font-size: 12px;
    color: var(--md-sys-color-on-surface-variant, #a8b0bf);
  }
  @media (prefers-reduced-motion: reduce) {
    .yt-win-shortcuts-popover { animation: none; }
  }
