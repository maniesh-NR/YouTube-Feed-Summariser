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
  .yt-settings-search-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 16px;
    border-bottom: 1px solid var(--md-sys-color-outline-variant, rgba(255,255,255,0.1));
    background: var(--md-sys-color-surface-container, #1e2128);
    flex-shrink: 0;
  }
  .yt-settings-search-input {
    flex: 1;
    min-width: 0;
    background: transparent;
    border: none;
    color: var(--md-sys-color-on-surface, #e2e2e9);
    font-size: 12px;
    outline: none;
    padding: 3px 0;
  }
  .yt-settings-search-input::placeholder {
    color: var(--md-sys-color-on-surface-variant, #c3c6cf);
    opacity: 0.8;
  }
  .yt-settings-search-clear-btn {
    background: transparent;
    border: none;
    color: var(--md-sys-color-on-surface-variant, #c3c6cf);
    cursor: pointer;
    padding: 2px 6px;
    border-radius: 6px;
    font-size: 15px;
    line-height: 1;
  }
  .yt-settings-search-clear-btn:hover {
    color: var(--md-sys-color-on-surface, #fff);
    background: var(--md-sys-color-surface-container-high, rgba(255,255,255,0.08));
  }
  .yt-settings-search-clear-btn:focus-visible {
    outline: 2px solid var(--md-sys-color-primary, #a3c9ff);
    outline-offset: 1px;
  }
  .yt-settings-search-count {
    font-size: 10px;
    font-family: monospace;
    padding: 2px 8px;
    border-radius: 999px;
    border: 1px solid var(--md-sys-color-outline-variant, rgba(255, 255, 255, 0.14));
    background: var(--md-sys-color-surface-container-high, rgba(255, 255, 255, 0.06));
    color: var(--md-sys-color-on-surface-variant, #c3c6cf);
    white-space: nowrap;
    flex-shrink: 0;
  }
  .yt-settings-search-count.active {
    background: var(--md-sys-color-primary-container, rgba(62, 166, 255, 0.2));
    color: var(--md-sys-color-on-primary-container, #dbeafe);
    border-color: var(--md-sys-color-primary, #3ea6ff);
    font-weight: 600;
  }
  .yt-settings-search-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 32px 16px;
    border: 1px dashed var(--md-sys-color-outline-variant, rgba(255,255,255,0.16));
    border-radius: 16px;
    background: var(--md-sys-color-surface-container, rgba(255,255,255,0.03));
    color: var(--md-sys-color-on-surface-variant, #c3c6cf);
    font-size: 12px;
    text-align: center;
  }
  .yt-settings-search-hidden {
    display: none !important;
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
