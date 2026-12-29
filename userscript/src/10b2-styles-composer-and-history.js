  .yt-composer-wrap {
    padding: var(--yt-ui-density-pad, 10px) 16px;
    border-top: 1px solid rgba(255,255,255,0.08);
    display: flex;
    flex-direction: column;
    gap: 8px;
    align-items: stretch;
    background: var(--md-sys-color-surface-container, #1d2026);
  }
  .yt-composer-input-row {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
    width: 100%;
  }
  .yt-composer-mode-group {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px;
    border-radius: 999px;
    background: rgba(255,255,255,0.06);
    border: 1px solid rgba(255,255,255,0.1);
  }
  .yt-composer-mode-btn {
    border: none;
    background: transparent;
    color: var(--yt-spec-text-secondary, #aaa);
    font-size: 11px;
    font-weight: 600;
    padding: 4px 10px;
    border-radius: 999px;
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease;
  }
  .yt-composer-mode-btn.active {
    background: var(--md-sys-color-primary, var(--yt-spec-call-to-action, #3ea6ff));
    color: var(--md-sys-color-on-primary, #0f0f0f);
  }
  .yt-composer-live-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    padding: 6px 10px;
    border-radius: 10px;
    background: var(--yt-accent-tint, rgba(62,166,255,0.1));
    border: 1px solid var(--yt-accent-border, rgba(62,166,255,0.3));
  }
  .yt-live-status-pill {
    font-size: 11px;
    font-weight: 600;
    color: var(--md-sys-color-primary, #3ea6ff);
  }
  .yt-composer-recovery-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    padding: 6px 10px;
    border-radius: 10px;
    background: rgba(239, 68, 68, 0.12);
    border: 1px solid rgba(239, 68, 68, 0.35);
    font-size: 12px;
  }
  .yt-composer-recovery-msg {
    color: #fca5a5;
    flex: 1;
    min-width: 160px;
  }
  .yt-composer-recovery-actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .yt-translate-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    padding: 6px 12px;
    border-radius: 12px;
    margin-bottom: 10px;
    background: rgba(255,255,255,0.04);
    border: 1px solid rgba(255,255,255,0.09);
  }
  .yt-thread-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    margin: 12px 0 6px;
    padding-bottom: 6px;
    border-bottom: 1px solid rgba(255,255,255,0.08);
    font-size: 12px;
    font-weight: 600;
  }
  .yt-thread-header-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    margin-left: auto;
  }
  .yt-thread-search-bar {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 6px;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.14);
  }
  .yt-thread-search-input {
    width: 118px;
    min-width: 80px;
    background: transparent;
    border: none;
    color: #f1f1f1;
    font-size: 11.5px;
    font-weight: 400;
    outline: none;
  }
  .yt-thread-search-input::placeholder {
    color: #8e9299;
  }
  .yt-thread-search-count {
    font-size: 10.5px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums;
    color: #a1a1aa;
    white-space: nowrap;
  }
  .yt-thread-highlight {
    background: #fde047;
    color: #111827;
    padding: 0 2px;
    border-radius: 3px;
    font-weight: 600;
  }
  .yt-thread-highlight.active {
    background: #fb923c;
    color: #09090b;
    outline: 2px solid #ffffff;
  }
  .yt-turn-delete-btn {
    background: rgba(239, 68, 68, 0.14);
    color: #fca5a5;
    border: 1px solid rgba(239, 68, 68, 0.32);
    border-radius: 8px;
    padding: 2px 7px;
    font-size: 11px;
    cursor: pointer;
  }
  .yt-turn-delete-btn:hover {
    background: rgba(239, 68, 68, 0.25);
  }
  .yt-clear-chat-btn {
    font-size: 11px;
    padding: 3px 9px;
  }
  .yt-voice-design-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px;
    border-radius: 12px;
    background: rgba(255,255,255,0.04);
    border: 1px solid rgba(255,255,255,0.1);
  }
  .yt-coord-status-badge {
    font-size: 11px;
    font-weight: 600;
    color: var(--md-sys-color-primary, #3ea6ff);
  }
  .yt-composer-model-select {
    max-width: 175px;
    font-size: 11px;
    height: 32px;
    flex-shrink: 0;
  }
  .yt-composer-textarea {
    flex: 1;
    min-width: 180px;
    background: rgba(255,255,255,0.08);
    border: 1px solid rgba(255,255,255,0.1);
    border-radius: 19px;
    padding: 8px 16px;
    color: var(--yt-spec-text-primary, #f1f1f1);
    font-family: var(--yt-ui-font, inherit);
    font-size: var(--yt-ui-font-size, 13px);
    resize: none;
    outline: none;
    line-height: 1.4;
  }
  .yt-composer-textarea:focus {
    border-color: var(--md-sys-color-primary, var(--yt-spec-call-to-action, #3ea6ff));
  }
  .yt-composer-draft-badge {
    display: none;
    align-items: center;
    gap: 4px;
    padding: 3px 8px;
    font-size: 10px;
    font-weight: 600;
    color: #fbbf24;
    background: rgba(245, 158, 11, 0.15);
    border: 1px solid rgba(245, 158, 11, 0.35);
    border-radius: 12px;
    white-space: nowrap;
    align-self: center;
  }
  .yt-composer-usage-meter {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 6px;
    padding: 0 2px;
  }
  .yt-composer-usage-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    color: var(--md-sys-color-on-surface-variant, #a8b0bf);
  }
  .yt-composer-usage-stats {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    flex-wrap: wrap;
  }
  .yt-composer-usage-status {
    font-weight: 600;
    font-size: 10px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--md-sys-color-on-surface-variant, #a8b0bf);
  }
  .yt-composer-usage-meter.level-elevated .yt-composer-usage-status {
    color: #fbbf24;
  }
  .yt-composer-usage-meter.level-critical .yt-composer-usage-status {
    color: #f87171;
  }
  .yt-composer-usage-track {
    width: 100%;
    height: 3px;
    border-radius: 999px;
    overflow: hidden;
    background: rgba(255,255,255,0.1);
  }
  .yt-composer-usage-fill {
    height: 100%;
    border-radius: 999px;
    background: var(--md-sys-color-primary, #3ea6ff);
    transition: width 0.16s ease, background-color 0.16s ease;
  }
  .yt-composer-usage-meter.level-elevated .yt-composer-usage-fill {
    background: #f59e0b;
  }
  .yt-composer-usage-meter.level-critical .yt-composer-usage-fill {
    background: #ef4444;
  }
  .yt-composer-send-btn {
    background: var(--md-sys-color-primary, var(--yt-spec-call-to-action, #3ea6ff));
    color: var(--md-sys-color-on-primary, #0f0f0f);
    border: none;
    border-radius: 18px;
    font-size: 13px;
    font-weight: 600;
    padding: 8px 16px;
    cursor: pointer;
  }
  .yt-composer-mic-btn {
    background: rgba(255,255,255,0.08);
    border: 1px solid rgba(255,255,255,0.12);
    border-radius: 50%;
    width: 36px;
    height: 36px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--yt-spec-text-secondary, #aaa);
    cursor: pointer;
    flex-shrink: 0;
    transition: all 0.2s ease;
  }
  .yt-composer-mic-btn:hover:not(:disabled) {
    background: rgba(255,255,255,0.15);
    color: var(--yt-spec-text-primary, #fff);
  }
  .yt-composer-mic-btn.yt-mic-recording {
    background: #ef4444 !important;
    color: #fff !important;
    border-color: #f87171 !important;
    box-shadow: 0 0 10px rgba(239, 68, 68, 0.6);
    animation: yt-pulse-record 1.2s infinite ease-in-out;
  }
  @keyframes yt-pulse-record {
    0%, 100% { transform: scale(1); opacity: 1; }
    50% { transform: scale(1.08); opacity: 0.85; }
  }
  .yt-composer-mic-btn:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .yt-composer-mic-btn.yt-mic-unavailable {
    opacity: 0.55;
    border-style: dashed;
  }
  .yt-composer-send-btn:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .yt-key-dialog-box {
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
    overflow: hidden;
  }
  .yt-settings-tabs {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 16px;
    border-bottom: 1px solid var(--md-sys-color-outline-variant, rgba(255,255,255,0.1));
    background: var(--md-sys-color-surface-container, #1e2128);
    overflow-x: auto;
    flex-shrink: 0;
  }
  .yt-settings-tab {
    border: 1px solid var(--md-sys-color-outline-variant, rgba(255,255,255,0.14));
    background: transparent;
    color: var(--md-sys-color-on-surface-variant, #c3c6cf);
    font-size: 11px;
    font-weight: 600;
    padding: 5px 11px;
    border-radius: 999px;
    cursor: pointer;
    white-space: nowrap;
    flex-shrink: 0;
    transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
  }
  .yt-settings-tab:hover {
    color: var(--md-sys-color-on-surface, #fff);
    background: var(--md-sys-color-surface-container-high, rgba(255,255,255,0.08));
  }
  .yt-settings-tab.active {
    background: var(--md-sys-color-primary-container, #1c4a73);
    color: var(--md-sys-color-on-primary-container, #d3e4ff);
    border-color: var(--md-sys-color-primary, #a3c9ff);
  }
  .yt-settings-scroll-body {
    overflow-y: auto;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 14px 18px 18px 18px;
  }
  .yt-settings-section-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    background: var(--md-sys-color-surface-container, rgba(255,255,255,0.03));
    border: 1px solid var(--md-sys-color-outline-variant, rgba(255,255,255,0.09));
    border-radius: 14px;
    padding: 12px;
  }
  .yt-settings-host-grid {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .yt-settings-group-title {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--md-sys-color-primary, #a3c9ff);
    margin-bottom: 2px;
  }
  .yt-setting-label {
    flex: 1;
    font-size: 12px;
    font-weight: 500;
  }
  .yt-setting-val {
    font-size: 11px;
    font-family: monospace;
    min-width: 36px;
    text-align: right;
    color: var(--md-sys-color-on-surface-variant, #c3c6cf);
  }
  .yt-setting-range {
    width: 110px;
    accent-color: var(--md-sys-color-primary, #a3c9ff);
  }
  .yt-accent-picker-card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px;
    border-radius: 12px;
    border: 1px solid var(--md-sys-color-outline-variant, rgba(255,255,255,0.12));
    background: var(--md-sys-color-surface-container-low, rgba(255,255,255,0.03));
  }
  .yt-accent-picker-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .yt-accent-reset-btn {
    padding: 4px 10px;
    font-size: 11px;
    border-radius: 8px;
  }
  .yt-accent-picker-body {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 14px;
  }
  .yt-accent-color-wheel {
    position: relative;
    width: 132px;
    height: 132px;
    border-radius: 50%;
    flex-shrink: 0;
    cursor: crosshair;
    border: 2px solid var(--md-sys-color-outline-variant, rgba(255,255,255,0.22));
    background:
      radial-gradient(circle closest-side, #ffffff 0%, rgba(255,255,255,0) 100%),
      conic-gradient(from 90deg, #ff0000 0deg, #ffff00 60deg, #00ff00 120deg, #00ffff 180deg, #0000ff 240deg, #ff00ff 300deg, #ff0000 360deg);
    box-shadow: inset 0 0 8px rgba(0,0,0,0.25);
    outline: none;
    user-select: none;
  }
  .yt-accent-color-wheel:focus-visible {
    box-shadow: 0 0 0 2px var(--md-sys-color-primary);
  }
  .yt-accent-wheel-thumb {
    position: absolute;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 2px solid #ffffff;
    box-shadow: 0 0 0 1.5px rgba(0,0,0,0.65), 0 2px 5px rgba(0,0,0,0.45);
    transform: translate(-50%, -50%);
    pointer-events: none;
  }
  .yt-accent-right-col {
    flex: 1 1 200px;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .yt-accent-swatches-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 8px;
  }
  .yt-accent-swatch {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 2px solid rgba(255,255,255,0.25);
    cursor: pointer;
    padding: 0;
    transition: transform 0.14s ease, box-shadow 0.14s ease, border-color 0.14s ease;
    box-shadow: inset 0 1px 2px rgba(255,255,255,0.4);
  }
  .yt-accent-swatch:hover {
    transform: scale(1.12);
    border-color: var(--md-sys-color-on-surface);
  }
  .yt-accent-swatch.active {
    border-color: #ffffff;
    box-shadow: 0 0 0 2px var(--md-sys-color-primary), 0 2px 8px rgba(0,0,0,0.35);
    transform: scale(1.1);
  }
  .yt-accent-inputs-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .yt-accent-color-input {
    width: 36px;
    height: 28px;
    padding: 1px;
    border-radius: 6px;
    border: 1px solid var(--md-sys-color-outline-variant);
    background: transparent;
    cursor: pointer;
  }
  .yt-accent-hex-input {
    flex: 1;
    min-width: 110px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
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
  .yt-history-persona-select {
    font-size: 11px !important;
    padding: 4px 8px !important;
    border-radius: 8px !important;
  }
  .yt-history-reset-filters-btn {
    font-size: 11px !important;
    padding: 4px 8px !important;
    color: var(--md-sys-color-primary, #3ea6ff) !important;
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
  .yt-history-footer {
    display: flex;
    align-items: center;
    gap: 8px;
    border-top: 1px solid var(--md-sys-color-outline-variant, rgba(255, 255, 255, 0.08));
    padding: 12px 16px;
    background: var(--md-sys-color-surface-container, rgba(0,0,0,0.15));
  }

