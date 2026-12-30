  /* Readability Mode & Distraction-Free Typography Layout */
  .yt-win-btn.yt-win-readability-btn.active {
    color: var(--md-sys-color-primary, #3ea6ff) !important;
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.2)) !important;
  }
  .yt-window-box.yt-readability-active .yt-win-toolbar,
  .yt-window-box.yt-readability-active .yt-adv-panel,
  .yt-window-box.yt-readability-active .yt-composer-wrap,
  .yt-window-box.yt-readability-active .yt-summary-page-bar {
    display: none !important;
  }
  .yt-window-box.yt-readability-active .yt-window-body {
    padding: 0;
    background: #0f0f0f;
  }
  .yt-readability-container {
    display: flex;
    flex-direction: column;
    min-height: 100%;
    background: #0f0f0f;
  }
  .yt-readability-bar {
    position: sticky;
    top: 0;
    z-index: 20;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 20px;
    background: rgba(18, 18, 18, 0.95);
    backdrop-filter: blur(8px);
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    flex-wrap: wrap;
  }
  .yt-readability-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.12);
    color: #f1f1f1;
    font-size: 12px;
    font-weight: 500;
    padding: 5px 12px;
    border-radius: 14px;
    cursor: pointer;
    transition: background 0.15s, border-color 0.15s;
  }
  .yt-readability-btn:hover {
    background: rgba(255, 255, 255, 0.12);
    border-color: rgba(255, 255, 255, 0.22);
  }
  .yt-readability-exit-btn {
    color: #ff8580;
    border-color: rgba(255, 133, 128, 0.3);
  }
  .yt-readability-exit-btn:hover {
    background: rgba(255, 133, 128, 0.15);
  }
  .yt-readability-sync-theme-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    font-weight: 600;
    padding: 5px 11px;
    border-radius: 14px;
    cursor: pointer;
    transition: all 0.15s ease;
  }
  .yt-readability-sync-theme-btn.active {
    background: rgba(14, 165, 233, 0.22) !important;
    border-color: #0ea5e9 !important;
    color: #38bdf8 !important;
    box-shadow: 0 0 8px rgba(14, 165, 233, 0.25);
  }
  .yt-readability-sync-theme-btn svg {
    transition: transform 0.3s ease;
  }
  .yt-readability-sync-theme-btn.active svg {
    transform: rotate(180deg);
  }
  .yt-readability-divider {
    width: 1px;
    height: 18px;
    background: rgba(255, 255, 255, 0.12);
    margin: 0 4px;
  }
  .yt-readability-theme-group {
    display: inline-flex;
    align-items: center;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 14px;
    overflow: hidden;
  }
  .yt-readability-theme-btn {
    background: transparent;
    border: none;
    color: #bbb;
    font-size: 11px;
    font-weight: 600;
    padding: 5px 10px;
    cursor: pointer;
    transition: background 0.15s, color 0.15s;
  }
  .yt-readability-theme-btn:hover {
    background: rgba(255, 255, 255, 0.12);
    color: #fff;
  }
  .yt-readability-theme-btn.active {
    background: var(--md-sys-color-primary, #3ea6ff);
    color: var(--md-sys-color-on-primary, #000);
    font-weight: 700;
  }
  .yt-readability-theme-select {
    display: none;
    height: 26px;
    padding: 2px 8px;
    font-size: 11px;
    border-radius: 13px;
    background: rgba(255, 255, 255, 0.08);
    color: #fff;
    border: 1px solid rgba(255, 255, 255, 0.15);
  }
  @media (max-width: 640px) {
    .yt-readability-theme-group { display: none; }
    .yt-readability-theme-select { display: inline-block; }
  }
  .yt-readability-size-group {
    display: inline-flex;
    align-items: center;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 14px;
    overflow: hidden;
  }
  .yt-readability-size-btn {
    background: transparent;
    border: none;
    color: #ddd;
    font-size: 11px;
    font-weight: 700;
    padding: 5px 9px;
    cursor: pointer;
  }
  .yt-readability-size-btn:hover {
    background: rgba(255, 255, 255, 0.14);
    color: #fff;
  }
  .yt-readability-size-label {
    font-size: 11px;
    font-family: monospace;
    color: #aaa;
    padding: 0 4px;
    border-left: 1px solid rgba(255, 255, 255, 0.08);
    border-right: 1px solid rgba(255, 255, 255, 0.08);
  }
  .yt-readability-stats {
    font-size: 12px;
    color: #aaa;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  .yt-readability-content {
    max-width: 720px;
    width: 100%;
    margin: 0 auto;
    padding: 40px 24px 80px 24px;
    line-height: 1.85;
    color: #e4e4e7;
    box-sizing: border-box;
  }
  .yt-readability-content.font-serif {
    font-family: Charter, Georgia, "Times New Roman", Cambria, serif;
    letter-spacing: 0.01em;
  }
  .yt-readability-content.font-sans {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    letter-spacing: normal;
  }
  .yt-readability-header {
    margin-bottom: 32px;
    padding-bottom: 20px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.12);
  }
  .yt-readability-type-badge {
    display: inline-block;
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.75px;
    color: var(--md-sys-color-primary, #3ea6ff);
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.12));
    border: 1px solid var(--yt-accent-border, rgba(62, 166, 255, 0.25));
    padding: 3px 8px;
    border-radius: 4px;
    margin-bottom: 10px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  .yt-readability-title {
    font-size: 1.7em;
    font-weight: 700;
    line-height: 1.3;
    margin: 0 0 10px 0;
    color: #fff;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  .yt-readability-meta {
    font-size: 12px;
    color: #888;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  .yt-readability-h2 {
    font-size: 1.35em;
    font-weight: 700;
    margin: 36px 0 14px 0;
    color: #fff;
    padding-bottom: 6px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  .yt-readability-h3 {
    font-size: 1.15em;
    font-weight: 600;
    margin: 24px 0 10px 0;
    color: #f4f4f5;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  .yt-readability-p {
    margin: 0 0 18px 0;
    color: #d4d4d8;
  }
  .yt-readability-ul, .yt-readability-ol {
    margin: 0 0 20px 0;
    padding-left: 28px;
  }
  .yt-readability-li {
    margin-bottom: 8px;
    color: #d4d4d8;
  }
  .yt-readability-tx-line {
    margin-bottom: 12px;
    color: #d4d4d8;
  }
  .yt-readability-ts {
    display: inline-block;
    color: var(--md-sys-color-primary, #3ea6ff);
    font-family: monospace;
    font-size: 0.9em;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.1));
    padding: 1px 6px;
    border-radius: 4px;
    margin-right: 6px;
  }
  .yt-readability-ts:hover {
    background: var(--yt-accent-tint-strong, rgba(62, 166, 255, 0.25));
    text-decoration: underline;
  }
  .yt-readability-fact-box {
    margin-top: 40px;
    padding: 20px;
    background: rgba(34, 197, 94, 0.06);
    border: 1px solid rgba(34, 197, 94, 0.2);
    border-radius: 12px;
  }
  .yt-readability-qa-section {
    margin-top: 40px;
    padding-top: 20px;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
  }
  .yt-readability-qa-item {
    margin-bottom: 18px;
    padding-bottom: 14px;
    border-bottom: 1px dashed rgba(255, 255, 255, 0.08);
  }
  .yt-readability-q {
    font-weight: 600;
    color: #93c5fd;
    margin-bottom: 6px;
  }
  .yt-readability-a {
    color: #d4d4d8;
    margin: 0;
  }

  /* --- Readability Themes (System, Light, Sepia, Dark) --- */
  /* Light Theme */
  .yt-readability-container.theme-light,
  .yt-window-box.yt-theme-light .yt-readability-container {
    background: #fdfbf7 !important;
    color: #1f2328 !important;
  }
  .yt-readability-container.theme-light .yt-readability-bar,
  .yt-window-box.yt-theme-light .yt-readability-bar {
    background: rgba(246, 244, 238, 0.96) !important;
    border-bottom: 1px solid #e1ded5 !important;
  }
  .yt-readability-container.theme-light .yt-readability-btn,
  .yt-window-box.yt-theme-light .yt-readability-btn {
    background: #ffffff !important;
    border-color: #d0d7de !important;
    color: #1f2328 !important;
  }
  .yt-readability-container.theme-light .yt-readability-btn:hover,
  .yt-window-box.yt-theme-light .yt-readability-btn:hover {
    background: #f3f4f6 !important;
  }
  .yt-readability-container.theme-light .yt-readability-theme-btn,
  .yt-window-box.yt-theme-light .yt-readability-theme-btn {
    color: #57606a !important;
  }
  .yt-readability-container.theme-light .yt-readability-theme-btn.active,
  .yt-window-box.yt-theme-light .yt-readability-theme-btn.active {
    background: #0969da !important;
    color: #ffffff !important;
  }
  .yt-readability-container.theme-light .yt-readability-theme-select,
  .yt-window-box.yt-theme-light .yt-readability-theme-select {
    background: #ffffff !important;
    border-color: #d0d7de !important;
    color: #1f2328 !important;
    color-scheme: light;
  }
  .yt-readability-container.theme-light .yt-readability-size-group,
  .yt-window-box.yt-theme-light .yt-readability-size-group {
    background: #ffffff !important;
    border-color: #d0d7de !important;
  }
  .yt-readability-container.theme-light .yt-readability-size-btn,
  .yt-window-box.yt-theme-light .yt-readability-size-btn {
    color: #1f2328 !important;
  }
  .yt-readability-container.theme-light .yt-readability-size-label,
  .yt-window-box.yt-theme-light .yt-readability-size-label {
    color: #57606a !important;
    border-color: #d0d7de !important;
  }
  .yt-readability-container.theme-light .yt-readability-stats,
  .yt-window-box.yt-theme-light .yt-readability-stats {
    color: #57606a !important;
  }
  .yt-readability-container.theme-light .yt-readability-title,
  .yt-window-box.yt-theme-light .yt-readability-title {
    color: #0f1419 !important;
  }
  .yt-readability-container.theme-light .yt-readability-meta,
  .yt-window-box.yt-theme-light .yt-readability-meta {
    color: #57606a !important;
  }
  .yt-readability-container.theme-light .yt-readability-header,
  .yt-window-box.yt-theme-light .yt-readability-header {
    border-bottom: 1px solid #e1ded5 !important;
  }
  .yt-readability-container.theme-light .yt-readability-h2,
  .yt-window-box.yt-theme-light .yt-readability-h2 {
    color: #0f1419 !important;
    border-bottom: 1px solid #e1ded5 !important;
  }
  .yt-readability-container.theme-light .yt-readability-h3,
  .yt-window-box.yt-theme-light .yt-readability-h3 {
    color: #1f2328 !important;
  }
  .yt-readability-container.theme-light .yt-readability-p,
  .yt-readability-container.theme-light .yt-readability-li,
  .yt-readability-container.theme-light .yt-readability-tx-line,
  .yt-window-box.yt-theme-light .yt-readability-p,
  .yt-window-box.yt-theme-light .yt-readability-li,
  .yt-window-box.yt-theme-light .yt-readability-tx-line {
    color: #24292f !important;
  }
  .yt-readability-container.theme-light .yt-readability-ts,
  .yt-window-box.yt-theme-light .yt-readability-ts {
    color: #0969da !important;
    background: #ddf4ff !important;
  }
  .yt-readability-container.theme-light .yt-readability-type-badge,
  .yt-window-box.yt-theme-light .yt-readability-type-badge {
    background: #ddf4ff !important;
    color: #0969da !important;
    border-color: #54aeff !important;
  }
  .yt-readability-container.theme-light .yt-readability-fact-box,
  .yt-window-box.yt-theme-light .yt-readability-fact-box {
    background: #f6fdf7 !important;
    border-color: #8fe09b !important;
    color: #1a7f37 !important;
  }

  /* Sepia Theme */
  .yt-readability-container.theme-sepia,
  .yt-window-box.yt-theme-sepia .yt-readability-container {
    background: #f4ecd8 !important;
    color: #433422 !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-bar,
  .yt-window-box.yt-theme-sepia .yt-readability-bar {
    background: rgba(234, 224, 200, 0.96) !important;
    border-bottom: 1px solid #d8c8a6 !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-btn,
  .yt-window-box.yt-theme-sepia .yt-readability-btn {
    background: #efe5cd !important;
    border-color: #d8c8a6 !important;
    color: #433422 !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-btn:hover,
  .yt-window-box.yt-theme-sepia .yt-readability-btn:hover {
    background: #e3d5b8 !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-theme-btn,
  .yt-window-box.yt-theme-sepia .yt-readability-theme-btn {
    color: #5c4b37 !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-theme-btn.active,
  .yt-window-box.yt-theme-sepia .yt-readability-theme-btn.active {
    background: #7a4d10 !important;
    color: #ffffff !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-theme-select,
  .yt-window-box.yt-theme-sepia .yt-readability-theme-select {
    background: #efe5cd !important;
    border-color: #d8c8a6 !important;
    color: #433422 !important;
    color-scheme: light;
  }
  .yt-readability-container.theme-sepia .yt-readability-size-group,
  .yt-window-box.yt-theme-sepia .yt-readability-size-group {
    background: #efe5cd !important;
    border-color: #d8c8a6 !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-size-btn,
  .yt-window-box.yt-theme-sepia .yt-readability-size-btn {
    color: #433422 !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-size-label,
  .yt-window-box.yt-theme-sepia .yt-readability-size-label {
    color: #7c6a53 !important;
    border-color: #d8c8a6 !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-stats,
  .yt-window-box.yt-theme-sepia .yt-readability-stats {
    color: #7c6a53 !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-title,
  .yt-window-box.yt-theme-sepia .yt-readability-title {
    color: #2c1d0c !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-meta,
  .yt-window-box.yt-theme-sepia .yt-readability-meta {
    color: #7c6a53 !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-header,
  .yt-window-box.yt-theme-sepia .yt-readability-header {
    border-bottom: 1px solid #d8c8a6 !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-h2,
  .yt-window-box.yt-theme-sepia .yt-readability-h2 {
    color: #2c1d0c !important;
    border-bottom: 1px solid #d8c8a6 !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-h3,
  .yt-window-box.yt-theme-sepia .yt-readability-h3 {
    color: #382715 !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-p,
  .yt-readability-container.theme-sepia .yt-readability-li,
  .yt-readability-container.theme-sepia .yt-readability-tx-line,
  .yt-window-box.yt-theme-sepia .yt-readability-p,
  .yt-window-box.yt-theme-sepia .yt-readability-li,
  .yt-window-box.yt-theme-sepia .yt-readability-tx-line {
    color: #433422 !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-ts,
  .yt-window-box.yt-theme-sepia .yt-readability-ts {
    color: #7a4d10 !important;
    background: #e5d7b5 !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-type-badge,
  .yt-window-box.yt-theme-sepia .yt-readability-type-badge {
    background: #e9dec2 !important;
    color: #7a4d10 !important;
    border-color: #c9b48c !important;
  }
  .yt-readability-container.theme-sepia .yt-readability-fact-box,
  .yt-window-box.yt-theme-sepia .yt-readability-fact-box {
    background: #e8eed9 !important;
    border-color: #b8cb98 !important;
    color: #325016 !important;
  }

  /* Dark Theme (High Contrast) */
  .yt-readability-container.theme-dark,
  .yt-window-box.yt-theme-dark .yt-readability-container {
    background: #0a0a0c !important;
    color: #f4f4f5 !important;
  }
  .yt-readability-container.theme-dark .yt-readability-bar,
  .yt-window-box.yt-theme-dark .yt-readability-bar {
    background: rgba(14, 14, 18, 0.96) !important;
    border-bottom: 1px solid #27272a !important;
  }
  .yt-readability-container.theme-dark .yt-readability-theme-btn.active,
  .yt-window-box.yt-theme-dark .yt-readability-theme-btn.active {
    background: var(--md-sys-color-primary, #3ea6ff) !important;
    color: var(--md-sys-color-on-primary, #000000) !important;
  }

  /* System Theme: Automatically adjusts based on user preference */
  @media (prefers-color-scheme: light) {
    .yt-readability-container.theme-system,
    .yt-window-box.yt-theme-system .yt-readability-container {
      background: #fdfbf7 !important;
      color: #1f2328 !important;
    }
    .yt-readability-container.theme-system .yt-readability-bar,
    .yt-window-box.yt-theme-system .yt-readability-bar {
      background: rgba(246, 244, 238, 0.96) !important;
      border-bottom: 1px solid #e1ded5 !important;
    }
    .yt-readability-container.theme-system .yt-readability-btn,
    .yt-window-box.yt-theme-system .yt-readability-btn {
      background: #ffffff !important;
      border-color: #d0d7de !important;
      color: #1f2328 !important;
    }
    .yt-readability-container.theme-system .yt-readability-theme-select,
    .yt-window-box.yt-theme-system .yt-readability-theme-select {
      background: #ffffff !important;
      border-color: #d0d7de !important;
      color: #1f2328 !important;
    }
    .yt-readability-container.theme-system .yt-readability-title,
    .yt-readability-container.theme-system .yt-readability-h2 {
      color: #0f1419 !important;
    }
    .yt-readability-container.theme-system .yt-readability-p,
    .yt-readability-container.theme-system .yt-readability-li {
      color: #24292f !important;
    }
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