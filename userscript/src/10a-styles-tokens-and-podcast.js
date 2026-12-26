  // --- STYLES & SHADOW ROOT SETUP (§2) ---
  const CSS_TEXT = `
  :host, :host(.yt-ui-dark) {
    all: initial;
    font-family: var(--yt-ui-font, "DM Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif);
    font-size: var(--yt-ui-font-size, 13px);
    color-scheme: dark;
    --yt-ui-font: "DM Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    --yt-ui-font-size: 13px;
    --yt-ui-density-pad: 12px;
    --yt-gen-font: "DM Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    --yt-gen-font-size: 14px;
    --yt-gen-line-height: 1.6;
    --yt-gen-para-gap: 8px;
    --md-sys-color-surface: #111318;
    --md-sys-color-surface-container-low: #191c22;
    --md-sys-color-surface-container: #1d2026;
    --md-sys-color-surface-container-high: #282a31;
    --md-sys-color-surface-container-highest: #33353c;
    --md-sys-color-on-surface: #e2e2e9;
    --md-sys-color-on-surface-variant: #c3c6cf;
    --md-sys-color-primary: #a3c9ff;
    --md-sys-color-on-primary: #00315d;
    --md-sys-color-primary-container: #1b4876;
    --md-sys-color-on-primary-container: #d3e4ff;
    --md-sys-color-secondary-container: #394857;
    --md-sys-color-on-secondary-container: #d5e4f7;
    --md-sys-color-tertiary-container: #523f5f;
    --md-sys-color-on-tertiary-container: #f2daff;
    --md-sys-color-outline: #8d9199;
    --md-sys-color-outline-variant: #43474e;
    --md-sys-color-error-container: #93000a;
    --md-sys-color-on-error: #ffb4ab;
    --yt-spec-base-background: #191c22;
    --yt-spec-text-primary: #e2e2e9;
    --yt-spec-text-secondary: #c3c6cf;
    --yt-spec-call-to-action: #a3c9ff;
    --yt-spec-10-percent-layer: rgba(163, 201, 255, 0.14);
    --yt-spec-badge-chip-background: #282a31;
    --yt-accent-tint: rgba(163, 201, 255, 0.16);
    --yt-accent-tint-strong: rgba(163, 201, 255, 0.28);
    --yt-accent-border: rgba(163, 201, 255, 0.48);
    --yt-accent-border-strong: rgba(163, 201, 255, 0.72);
  }
  :host(.yt-ui-light) {
    color-scheme: light;
    --md-sys-color-surface: #f9f9ff;
    --md-sys-color-surface-container-low: #f3f3fa;
    --md-sys-color-surface-container: #ededf4;
    --md-sys-color-surface-container-high: #e7e8ee;
    --md-sys-color-surface-container-highest: #e1e2e9;
    --md-sys-color-on-surface: #191c20;
    --md-sys-color-on-surface-variant: #43474e;
    --md-sys-color-primary: #2d628c;
    --md-sys-color-on-primary: #ffffff;
    --md-sys-color-primary-container: #cce5ff;
    --md-sys-color-on-primary-container: #001d32;
    --md-sys-color-secondary-container: #d5e4f7;
    --md-sys-color-on-secondary-container: #0e1d2a;
    --md-sys-color-tertiary-container: #f2daff;
    --md-sys-color-on-tertiary-container: #241432;
    --md-sys-color-outline: #73777f;
    --md-sys-color-outline-variant: #c3c6cf;
    --md-sys-color-error-container: #ffdad6;
    --md-sys-color-on-error: #93000a;
    --yt-spec-base-background: #f3f3fa;
    --yt-spec-text-primary: #191c20;
    --yt-spec-text-secondary: #43474e;
    --yt-spec-call-to-action: #2d628c;
    --yt-spec-10-percent-layer: rgba(45, 98, 140, 0.12);
    --yt-spec-badge-chip-background: #e7e8ee;
    --yt-accent-tint: rgba(45, 98, 140, 0.12);
    --yt-accent-tint-strong: rgba(45, 98, 140, 0.22);
    --yt-accent-border: rgba(45, 98, 140, 0.42);
    --yt-accent-border-strong: rgba(45, 98, 140, 0.68);
  }
  .yt-app-theme-group {
    display: inline-flex;
    align-items: center;
    background: var(--md-sys-color-surface-container-highest);
    border: 1px solid var(--md-sys-color-outline-variant);
    border-radius: 999px;
    padding: 2px;
    gap: 2px;
  }
  .yt-app-theme-btn,
  .yt-m3-seg-btn {
    border: none;
    background: transparent;
    color: var(--md-sys-color-on-surface-variant);
    font-size: 11px;
    font-weight: 600;
    padding: 4px 10px;
    border-radius: 999px;
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease;
  }
  .yt-app-theme-btn:hover,
  .yt-m3-seg-btn:hover {
    color: var(--md-sys-color-on-surface);
  }
  .yt-app-theme-btn.active,
  .yt-m3-seg-btn.active {
    background: var(--md-sys-color-secondary-container);
    color: var(--md-sys-color-on-secondary-container);
  }
  .yt-transcript-processing-panel {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: var(--md-sys-color-surface-container-high);
    border: 1px solid var(--md-sys-color-outline-variant);
    border-radius: 999px;
    padding: 2px 6px;
  }
  .yt-tp-label {
    font-size: 11px;
    color: var(--md-sys-color-on-surface-variant);
    font-weight: 500;
    margin-right: 2px;
  }
  .yt-tp-btn {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 2px 8px;
    border-radius: 999px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--md-sys-color-on-surface-variant);
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.15s;
  }
  .yt-tp-btn:hover {
    background: var(--md-sys-color-surface-container-highest);
    color: var(--md-sys-color-on-surface);
  }
  .yt-tp-btn.active {
    background: var(--md-sys-color-primary-container);
    border-color: var(--md-sys-color-primary);
    color: var(--md-sys-color-on-primary-container);
  }
  .yt-dock {
    position: fixed;
    right: 24px;
    bottom: 0;
    z-index: 2147482000;
    display: flex;
    flex-direction: row;
    gap: 8px;
    align-items: flex-end;
    pointer-events: auto;
  }
  :host([data-ytais-fullscreen="true"]) .yt-dock,
  .yt-dock.yt-dock-fullscreen-hidden {
    display: none !important;
    visibility: hidden !important;
    pointer-events: none !important;
  }
  .yt-dock-tab {
    flex: 0 1 320px;
    min-width: 150px;
    height: 38px;
    border-radius: 14px 14px 0 0;
    background: var(--md-sys-color-surface-container-high);
    color: var(--md-sys-color-on-surface);
    border: 1px solid var(--md-sys-color-outline-variant);
    border-bottom: none;
    display: flex;
    align-items: center;
    padding: 0 10px;
    gap: 8px;
    cursor: pointer;
    box-shadow: 0 -2px 10px rgba(0,0,0,0.22);
    user-select: none;
    transition: background 0.2s, border-color 0.2s;
  }
  @media (max-width: 640px) {
    .yt-dock {
      left: 12px;
      right: 12px;
      bottom: calc(12px + env(safe-area-inset-bottom, 0px));
      justify-content: flex-end;
      max-width: calc(100vw - 24px);
      overflow-x: auto;
      pointer-events: none;
    }
    .yt-dock-tab {
      pointer-events: auto;
      height: 36px;
      min-width: 0;
      border-radius: 999px;
      border-bottom: 1px solid var(--md-sys-color-outline-variant);
      padding: 0 12px;
      box-shadow: 0 4px 14px rgba(0,0,0,0.28);
    }
    .yt-dock-history-tab {
      flex: 0 0 auto;
      border-bottom: 1px solid var(--yt-accent-border, rgba(62, 166, 255, 0.45));
    }
  }
  .yt-dock-tab.audio-playing {
    border-color: var(--md-sys-color-primary);
    background: var(--md-sys-color-primary-container);
    color: var(--md-sys-color-on-primary-container);
  }
  .yt-dock-tab.audio-paused {
    border-color: var(--yt-accent-border, var(--md-sys-color-outline));
  }
  .yt-dock-tab.error {
    background: var(--md-sys-color-error-container);
    color: var(--md-sys-color-on-error);
  }
  .yt-dock-tab.unread {
    background: var(--md-sys-color-tertiary-container);
    color: var(--md-sys-color-on-tertiary-container);
    animation: ytPulse 1.5s infinite 3;
    font-weight: 600;
  }
  @keyframes ytPulse {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(1.03); }
  }
  .yt-dock-status-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .yt-dock-title {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 14px;
    font-weight: 500;
  }
  .yt-dock-audio-controls {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    flex-shrink: 0;
  }
  .yt-dock-audio-badge {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.02em;
    padding: 2px 6px;
    border-radius: 999px;
    background: var(--md-sys-color-primary);
    color: var(--md-sys-color-on-primary);
    white-space: nowrap;
  }
  .yt-dock-tab.audio-paused .yt-dock-audio-badge {
    background: var(--md-sys-color-secondary-container);
    color: var(--md-sys-color-on-secondary-container);
  }
  .yt-dock-btn {
    background: transparent;
    border: none;
    color: inherit;
    cursor: pointer;
    padding: 4px;
    border-radius: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    opacity: 0.85;
  }
  .yt-dock-btn:hover {
    opacity: 1;
    background: var(--yt-accent-tint-strong, rgba(255,255,255,0.15));
  }
  .yt-spinner {
    width: 14px;
    height: 14px;
    border: 2px solid rgba(255,255,255,0.3);
    border-top-color: #fff;
    border-radius: 50%;
    animation: ytSpin 0.8s linear infinite;
  }
  .yt-big-spinner {
    width: 36px;
    height: 36px;
    border: 3px solid rgba(255,255,255,0.2);
    border-top-color: var(--yt-spec-call-to-action, #3ea6ff);
    border-radius: 50%;
    animation: ytSpin 0.8s linear infinite;
    margin-bottom: 12px;
  }
  @keyframes ytSpin {
    to { transform: rotate(360deg); }
  }
  .yt-modal-scrim {
    position: fixed;
    inset: 0;
    z-index: 2147482700;
    background: rgba(0,0,0,0.6);
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: auto;
  }
  .yt-modal-scrim.yt-floating-scrim {
    background: transparent;
    pointer-events: none;
    display: block;
    z-index: 2147481000;
  }
  .yt-window-box {
    box-sizing: border-box;
    width: min(940px, 94vw);
    height: min(calc(100vh - 110px), 900px);
    background: var(--md-sys-color-surface-container-low, #191c22);
    color: var(--md-sys-color-on-surface, #e2e2e9);
    border-radius: 24px;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    box-shadow: 0 12px 36px rgba(0,0,0,0.45);
    border: 1px solid var(--md-sys-color-outline-variant, #43474e);
  }
  .yt-window-box.yt-floating-window,
  .yt-key-dialog-box.yt-floating-window {
    position: fixed;
    pointer-events: auto;
    min-width: 340px;
    min-height: 300px;
    max-width: calc(100vw - 24px);
    max-height: calc(100vh - 64px);
    transform-origin: center center;
    transition: transform 0.22s cubic-bezier(0.2, 0, 0, 1), box-shadow 0.22s cubic-bezier(0.2, 0, 0, 1), border-color 0.2s ease;
  }
  .yt-window-box.yt-floating-window.focused,
  .yt-key-dialog-box.yt-floating-window.focused {
    border-color: var(--md-sys-color-primary, #a3c9ff);
    box-shadow: 0 24px 60px -10px rgba(0, 0, 0, 0.56);
  }
  @media (min-width: 640px) {
    .yt-window-box.yt-floating-window.focused,
    .yt-key-dialog-box.yt-floating-window.focused {
      transform: scale(1.015);
    }
  }
  .yt-dock-tab.active-focus {
    outline: 2px solid var(--md-sys-color-primary);
    background: var(--md-sys-color-primary-container);
    color: var(--md-sys-color-on-primary-container);
  }
  .yt-resize-handle {
    position: absolute;
    z-index: 30;
  }
  .yt-resize-handle:focus-visible, .yt-win-drag-grip:focus-visible {
    outline: 2px solid var(--md-sys-color-primary, #3ea6ff);
    outline-offset: -2px;
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.25));
  }
  .yt-resize-handle-n {
    top: 0;
    left: 16px;
    right: 16px;
    height: 6px;
    cursor: ns-resize;
  }
  .yt-resize-handle-e {
    top: 12px;
    right: 0;
    width: 6px;
    bottom: 16px;
    cursor: ew-resize;
  }
  .yt-resize-handle-w {
    top: 12px;
    left: 0;
    width: 6px;
    bottom: 16px;
    cursor: ew-resize;
  }
  .yt-resize-handle-s {
    left: 16px;
    right: 16px;
    bottom: 0;
    height: 6px;
    cursor: ns-resize;
  }
  .yt-resize-handle-nw {
    left: 0;
    top: 0;
    width: 14px;
    height: 14px;
    cursor: nwse-resize;
  }
  .yt-resize-handle-ne {
    right: 0;
    top: 0;
    width: 14px;
    height: 14px;
    cursor: nesw-resize;
  }
  .yt-resize-handle-se {
    right: 0;
    bottom: 0;
    width: 14px;
    height: 14px;
    cursor: nwse-resize;
    background: radial-gradient(circle at 75% 75%, rgba(255,255,255,0.45) 1.5px, transparent 1.5px);
  }
  .yt-resize-handle-sw {
    left: 0;
    bottom: 0;
    width: 14px;
    height: 14px;
    cursor: nesw-resize;
  }
  .yt-win-drag-grip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: none;
    color: rgba(255, 255, 255, 0.5);
    padding: 4px;
    margin-right: 6px;
    border-radius: 6px;
    cursor: grab;
    flex-shrink: 0;
  }
  .yt-win-drag-grip:hover {
    color: #fff;
    background: rgba(255, 255, 255, 0.08);
  }
  .yt-win-drag-grip:active {
    cursor: grabbing;
  }
  .yt-live-region {
    position: fixed;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
  .yt-global-toast {
    position: fixed;
    top: 20px;
    left: 50%;
    transform: translateX(-50%) translateY(-10px);
    z-index: 2147483600;
    background: rgba(24, 24, 28, 0.96);
    color: #f8fafc;
    border: 1px solid var(--yt-accent-border, rgba(62, 166, 255, 0.45));
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.65);
    border-radius: 999px;
    padding: 8px 18px;
    font-size: 13px;
    font-weight: 600;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.18s ease, transform 0.18s ease;
    max-width: calc(100vw - 24px);
    text-align: center;
  }
  .yt-global-toast.yt-global-toast-show {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
  }
  @media (max-width: 420px) {
    .yt-window-box.yt-floating-window,
    .yt-key-dialog-box.yt-floating-window {
      min-width: min(340px, calc(100vw - 16px));
      max-width: calc(100vw - 16px);
      border-radius: 12px;
    }
    .yt-win-header {
      padding: 10px 12px;
    }
  }
  .yt-win-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    border-bottom: 1px solid rgba(255,255,255,0.08);
    cursor: grab;
    user-select: none;
  }
  .yt-win-header:active {
    cursor: grabbing;
  }
  .yt-win-overflow-btn {
    display: none;
  }
  .yt-win-overflow-menu {
    position: absolute;
    z-index: 60;
    width: 240px;
    background: #1f1f1f;
    border: 1px solid rgba(255, 255, 255, 0.16);
    border-radius: 12px;
    box-shadow: 0 12px 36px rgba(0, 0, 0, 0.8);
    padding: 6px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .yt-compact-options-bar {
    display: none;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .yt-options-row.yt-options-collapsed {
    display: none !important;
  }
  .yt-window-box.yt-win-compact .yt-win-header {
    padding: 8px 10px;
  }
  .yt-window-box.yt-win-compact .yt-win-title {
    font-size: 14px;
    -webkit-line-clamp: 1;
  }
  .yt-window-box.yt-win-compact .yt-win-header-btns {
    gap: 2px;
    margin-left: 6px;
  }
  .yt-window-box.yt-win-compact .yt-win-secondary-btn {
    display: none !important;
  }
  .yt-window-box.yt-win-compact .yt-win-overflow-btn {
    display: flex;
  }
  .yt-window-box.yt-win-compact .yt-compact-options-bar {
    display: flex;
  }
  .yt-window-box.yt-win-compact .yt-win-toolbar {
    padding: 6px 10px;
    gap: 6px;
  }
  .yt-window-box.yt-win-compact .yt-tts-shortcuts-hint,
  .yt-window-box.yt-win-medium .yt-tts-shortcuts-hint,
  .yt-window-box.yt-tts-compact .yt-tts-shortcuts-hint,
  .yt-window-box.yt-win-compact .yt-tts-rewind-btn span,
  .yt-window-box.yt-win-compact .yt-tts-skip-btn span,
  .yt-window-box.yt-win-compact .yt-tts-stop-btn span,
  .yt-window-box.yt-win-compact .yt-tts-skip-silence-label {
    display: none;
  }
  .yt-window-box.yt-tts-compact .yt-tts-group,
  .yt-window-box.yt-win-compact .yt-tts-group {
    flex: 1 1 100%;
    flex-wrap: wrap;
    max-width: 100%;
    border-radius: 10px;
    padding: 3px 5px;
    gap: 3px;
  }
  .yt-window-box.yt-tts-compact .yt-tts-btn,
  .yt-window-box.yt-win-compact .yt-tts-btn {
    padding: 3px 6px;
    font-size: 11px;
    gap: 3px;
  }
  .yt-window-box.yt-tts-compact .yt-tts-volume-slider,
  .yt-window-box.yt-tts-compact .yt-tts-pitch-slider {
    width: 46px;
  }
  .yt-window-box.yt-win-compact .yt-tts-speed-btns {
    display: none;
  }
  .yt-window-box.yt-win-compact .yt-tts-volume-slider,
  .yt-window-box.yt-win-compact .yt-tts-pitch-slider,
  .yt-window-box.yt-win-compact .yt-tts-speed-slider {
    width: 40px;
  }
  .yt-window-box.yt-win-compact .yt-tts-waveform-canvas {
    width: 52px;
  }
  .yt-window-box.yt-win-compact .yt-tts-voice-select {
    max-width: 100%;
    min-width: 96px;
    flex: 1 1 115px;
  }
  .yt-window-box.yt-tts-narrow .yt-tts-waveform-canvas {
    width: 44px;
  }
  .yt-window-box.yt-tts-narrow .yt-tts-volume-slider,
  .yt-window-box.yt-tts-narrow .yt-tts-pitch-slider,
  .yt-window-box.yt-tts-narrow .yt-tts-speed-slider {
    width: 36px;
  }
  .yt-window-box.yt-win-compact .yt-adv-panel {
    grid-template-columns: 1fr;
  }
  .yt-window-box.yt-win-compact .yt-composer-wrap {
    flex-wrap: wrap;
    padding: 8px 10px;
  }
  .yt-window-box.yt-win-compact .yt-composer-textarea {
    flex: 1 1 100%;
    min-width: 0;
  }
  .yt-window-box.yt-win-compact .yt-readability-theme-group {
    display: none;
  }
  .yt-window-box.yt-win-compact .yt-readability-theme-select {
    display: inline-block;
  }
  .yt-window-box.yt-win-compact .yt-readability-stats {
    display: none;
  }
  .yt-window-box.yt-win-short .yt-win-header {
    padding: 6px 12px;
  }
  .yt-window-box.yt-win-short .yt-win-toolbar {
    padding: 5px 12px;
    gap: 4px;
    max-height: 45%;
    overflow-y: auto;
    overflow-x: hidden;
  }
  .yt-window-box.yt-win-short .yt-summary-page-bar {
    padding: 5px 8px;
    margin-bottom: 6px;
  }
  .yt-rating-bar {
    margin-top: 14px;
    padding: 8px 12px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.1);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .yt-rating-bar.compact {
    margin-top: 8px;
    padding: 5px 8px;
    background: rgba(255, 255, 255, 0.03);
  }
  .yt-rating-left {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .yt-rating-label {
    font-size: 12px;
    color: var(--yt-spec-text-secondary, #aaa);
    font-weight: 500;
  }
  .yt-rating-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 10px;
    border-radius: 14px;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.14);
    color: var(--yt-spec-text-primary, #f1f1f1);
    transition: all 0.15s ease;
  }
  .yt-rating-btn:hover {
    background: rgba(255, 255, 255, 0.14);
  }
  .yt-rating-up-btn.active {
    background: rgba(34, 197, 94, 0.22);
    border-color: #22c55e;
    color: #4ade80;
  }
  .yt-rating-down-btn.active {
    background: rgba(239, 68, 68, 0.22);
    border-color: #ef4444;
    color: #f87171;
  }
  .yt-rating-status {
    font-size: 11px;
    color: #9ca3af;
  }
  .yt-rating-note-wrap {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .yt-rating-note-input {
    flex: 1;
    min-width: 140px;
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(255, 255, 255, 0.15);
    border-radius: 6px;
    color: #f1f1f1;
    font-size: 11px;
    padding: 4px 8px;
    outline: none;
  }
  .yt-rating-note-save-btn {
    padding: 4px 10px;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 600;
    background: var(--md-sys-color-primary, #3ea6ff);
    color: var(--md-sys-color-on-primary, #0f0f0f);
    border: none;
    cursor: pointer;
  }
  .yt-window-box.yt-theme-light .yt-rating-bar {
    background: rgba(0, 0, 0, 0.03);
    border-color: #d0d7de;
  }
  .yt-window-box.yt-theme-light .yt-rating-label,
  .yt-window-box.yt-theme-light .yt-rating-status {
    color: #57606a;
  }
  .yt-window-box.yt-theme-light .yt-rating-btn {
    background: #ffffff;
    border-color: #d0d7de;
    color: #1f2328;
  }
  .yt-window-box.yt-theme-sepia .yt-rating-bar {
    background: rgba(67, 52, 34, 0.05);
    border-color: #d8c8a6;
  }
  .yt-window-box.yt-theme-sepia .yt-rating-label,
  .yt-window-box.yt-theme-sepia .yt-rating-status {
    color: #5c4b37;
  }
  .yt-window-box.yt-theme-sepia .yt-rating-btn {
    background: #efe5cd;
    border-color: #d8c8a6;
    color: #433422;
  }
  /* FEAT-07: Interactive Multi-Host Podcast Studio Styles */
  .yt-podcast-studio {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }
  .yt-podcast-setup-card,
  .yt-podcast-player-card,
  .yt-podcast-qa-bar {
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 10px;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: 0;
    box-sizing: border-box;
  }
  .yt-podcast-setup-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .yt-podcast-title {
    font-size: 14px;
    font-weight: 700;
    color: #f8fafc;
  }
  .yt-podcast-subtitle {
    font-size: 11.5px;
    color: #94a3b8;
    margin-top: 2px;
  }
  .yt-podcast-host-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .yt-podcast-host-label {
    font-size: 11.5px;
    font-weight: 600;
    color: #cbd5e1;
  }
  .yt-podcast-count-btn {
    padding: 4px 9px;
    min-width: 28px;
    font-weight: 700;
  }
  .yt-podcast-hosts-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
    gap: 8px;
  }
  .yt-podcast-host-card {
    display: flex;
    align-items: center;
    gap: 8px;
    background: rgba(0, 0, 0, 0.28);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 8px;
    padding: 6px 8px;
    min-width: 0;
  }
  .yt-podcast-host-avatar {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 1px solid transparent;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: 700;
    flex-shrink: 0;
  }
  .yt-podcast-host-meta {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .yt-podcast-host-name-input {
    width: 100%;
    min-width: 0;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 4px;
    color: #f1f5f9;
    font-size: 12px;
    font-weight: 600;
    padding: 1px 4px;
    outline: none;
  }
  .yt-podcast-host-name-input:focus {
    border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.6));
    background: rgba(255, 255, 255, 0.05);
  }
  .yt-podcast-host-role {
    font-size: 10.5px;
    color: #94a3b8;
    padding-left: 4px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .yt-podcast-host-voice-select {
    font-size: 10.5px;
    padding: 2px 4px;
    max-width: 78px;
  }
  .yt-podcast-player-card {
    background: var(--yt-accent-tint, rgba(14, 165, 233, 0.08));
    border-color: var(--yt-accent-border, rgba(56, 189, 248, 0.25));
  }
  .yt-podcast-ep-title {
    font-size: 13px;
    font-weight: 600;
    color: #e2e8f0;
  }
  .yt-podcast-now-playing {
    font-size: 11.5px;
    color: var(--md-sys-color-primary, #7dd3fc);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    margin-top: 2px;
  }
  .yt-podcast-player-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .yt-podcast-qa-bar {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 10px;
  }
  .yt-podcast-qa-input {
    flex: 1 1 180px;
    min-width: 0;
    background: rgba(0, 0, 0, 0.35);
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 18px;
    padding: 7px 14px;
    color: #f1f5f9;
    font-size: 12.5px;
    outline: none;
  }
  .yt-podcast-qa-input:focus {
    border-color: var(--md-sys-color-primary, #3ea6ff);
  }
  .yt-podcast-dialogue-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .yt-podcast-turn {
    padding: 10px 12px;
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.08);
    background: rgba(255, 255, 255, 0.03);
    cursor: pointer;
    transition: border-color 0.15s, background 0.15s;
  }
  .yt-podcast-turn:hover {
    background: rgba(255, 255, 255, 0.06);
  }
  .yt-podcast-turn.active {
    border-color: var(--yt-accent-border-strong, rgba(56, 189, 248, 0.65));
    background: var(--yt-accent-tint, rgba(56, 189, 248, 0.12));
  }
  .yt-podcast-turn-user {
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.14));
    border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.4));
    cursor: default;
  }
  .yt-podcast-turn-reply {
    border-color: rgba(52, 211, 153, 0.4);
    background: rgba(52, 211, 153, 0.08);
  }
  .yt-podcast-turn-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-bottom: 4px;
  }
  .yt-podcast-turn-speaker {
    font-size: 12px;
    font-weight: 700;
  }
  .yt-podcast-turn-role {
    font-size: 10.5px;
    color: #94a3b8;
  }
  .yt-podcast-ts-jump {
    background: transparent;
    border: none;
    font-size: 11px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    padding: 0 2px;
  }
  .yt-podcast-turn-text {
    font-size: 13px;
    line-height: 1.5;
    color: #e2e8f0;
  }
  .yt-podcast-empty {
    padding: 20px 14px;
    text-align: center;
    font-size: 13px;
    color: #94a3b8;
    border: 1px dashed rgba(255, 255, 255, 0.15);
    border-radius: 10px;
  }
  .yt-win-compact .yt-podcast-hosts-grid {
    grid-template-columns: 1fr;
  }
  .yt-podcast-gen-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    margin-top: 4px;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    background: rgba(56, 189, 248, 0.16);
    color: #7dd3fc;
    border: 1px solid rgba(56, 189, 248, 0.35);
    width: fit-content;
  }
  .yt-win-title-col {
    flex: 1;
    min-width: 0;
  }
  .yt-win-title-row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    min-width: 0;
  }
  .yt-win-title-switch-btn,
  .yt-win-title-regen-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 8px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: rgba(255, 255, 255, 0.08);
    color: var(--yt-spec-text-primary, #f1f1f1);
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    flex-shrink: 0;
    margin-top: 1px;
    transition: background 0.15s, border-color 0.15s, opacity 0.15s;
  }
  .yt-win-title-regen-btn {
    padding: 4px 6px;
  }
  .yt-win-title-switch-btn:hover,
  .yt-win-title-regen-btn:hover {
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.22));
    border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.55));
  }
  .yt-win-title-regen-btn.loading svg {
    animation: yt-spin 0.9s linear infinite;
  }
  .yt-win-title-switch-btn.active-ai {
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.18));
    border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.5));
    color: var(--md-sys-color-primary, #7dd3fc);
  }
  .yt-win-title {
    font-size: 16px;
    font-weight: 600;
    line-height: 1.3;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    flex: 1;
    min-width: 0;
  }
  .yt-win-status-line {
    font-size: 12px;
    color: var(--yt-spec-text-secondary, #aaa);
    margin-top: 2px;
  }
  .yt-header-tts-progress {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 5px;
    max-width: 100%;
    min-width: 0;
  }
  .yt-header-tts-progress-track {
    flex: 1 1 auto;
    min-width: 52px;
    max-width: 144px;
    height: 6px;
    border-radius: 999px;
    background: var(--md-sys-color-surface-container-highest, rgba(255,255,255,0.12));
    overflow: hidden;
    border: 1px solid var(--md-sys-color-outline-variant, rgba(255,255,255,0.14));
  }
  .yt-header-tts-progress-fill {
    height: 100%;
    border-radius: 999px;
    background: var(--md-sys-color-outline, rgba(255,255,255,0.45));
    transition: width 180ms ease, background-color 180ms ease;
  }
  .yt-header-tts-progress.playing .yt-header-tts-progress-fill {
    background: var(--md-sys-color-primary, #8ab4f8);
  }
  .yt-header-tts-progress.paused .yt-header-tts-progress-fill {
    background: var(--md-sys-color-tertiary, #c4b5fd);
  }
  .yt-header-tts-progress-label {
    font-size: 10px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
    color: var(--yt-spec-text-secondary, #aaa);
  }
  .yt-header-tts-progress.playing .yt-header-tts-progress-label {
    color: var(--md-sys-color-primary, #8ab4f8);
    font-weight: 600;
  }
  .yt-header-tts-progress.paused .yt-header-tts-progress-label {
    color: var(--md-sys-color-tertiary, #c4b5fd);
    font-weight: 500;
  }
  .yt-win-header-btns {
    display: flex;
    gap: 8px;
    margin-left: 12px;
  }
  .yt-win-btn {
    background: transparent;
    border: none;
    color: var(--yt-spec-text-primary, #f1f1f1);
    cursor: pointer;
    padding: 6px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .yt-win-btn:hover {
    background: var(--yt-spec-10-percent-layer, rgba(255,255,255,0.1));
  }
  .yt-win-btn.copied {
    color: #81c784 !important;
    background: rgba(129, 199, 132, 0.2) !important;
  }
  .yt-win-toolbar {
    padding: 8px 16px;
    border-bottom: 1px solid rgba(255,255,255,0.08);
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
    flex-shrink: 0;
  }
  .yt-toolbar-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
  }
  .yt-segmented-btn {
    display: flex;
    border-radius: 8px;
    background: rgba(255,255,255,0.08);
    overflow: hidden;
  }
  .yt-seg-btn {
    background: transparent;
    border: none;
    color: var(--yt-spec-text-secondary, #aaa);
    font-size: 12px;
    font-weight: 500;
    padding: 6px 12px;
    cursor: pointer;
  }
  .yt-seg-btn.active {
    background: var(--yt-spec-10-percent-layer, rgba(255,255,255,0.15));
    color: var(--yt-spec-text-primary, #f1f1f1);
  }
  .yt-control-wrap {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    max-width: 100%;
  }
  :host, .yt-window-box, .yt-select, .yt-adv-select, .yt-key-dialog-box {
    color-scheme: dark;
  }
  .yt-select {
    color-scheme: dark;
    background: #212121;
    color: var(--yt-spec-text-primary, #f1f1f1);
    border: 1px solid rgba(255,255,255,0.15);
    border-radius: 8px;
    font-size: 12px;
    padding: 6px 8px;
    cursor: pointer;
    max-width: min(220px, 100%);
    min-width: 0;
  }
  .yt-select option, .yt-select optgroup, .yt-adv-select option, .yt-adv-select optgroup {
    background-color: #212121 !important;
    color: #f1f1f1 !important;
    color-scheme: dark;
  }
  .yt-select optgroup, .yt-adv-select optgroup {
    background-color: #181818 !important;
    color: var(--md-sys-color-primary, #3ea6ff) !important;
    font-weight: 600;
  }
  .yt-tts-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    background: rgba(255,255,255,0.08);
    border: 1px solid rgba(255,255,255,0.12);
    border-radius: 16px;
    padding: 3px 6px;
    gap: 3px 4px;
    max-width: 100%;
    min-width: 0;
    flex: 0 1 auto;
    box-sizing: border-box;
  }
  .yt-tts-btn {
    background: transparent;
    border: none;
    color: var(--yt-spec-text-primary, #f1f1f1);
    font-size: 12px;
    font-weight: 500;
    padding: 4px 10px;
    border-radius: 14px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    transition: background 0.15s, color 0.15s;
  }
  .yt-tts-btn:hover:not(:disabled) {
    background: rgba(255,255,255,0.12);
  }
  .yt-tts-btn.active {
    background: var(--md-sys-color-primary, #3ea6ff);
    color: var(--md-sys-color-on-primary, #0f0f0f);
    font-weight: 600;
  }
  .yt-tts-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .yt-tts-speed-btn {
    padding: 3px 8px;
    font-family: monospace;
    font-size: 11px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.15);
    color: var(--yt-spec-text-primary, #fff);
  }
  .yt-tts-speed-btn:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.15);
    border-color: rgba(56, 189, 248, 0.4);
  }
  .yt-tts-speed-indicator {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    display: inline-block;
    flex-shrink: 0;
    transition: all 0.2s ease;
  }
  .yt-tts-speed-indicator.speed-normal {
    background: #38bdf8;
    box-shadow: 0 0 6px rgba(56, 189, 248, 0.8);
  }
  .yt-tts-speed-indicator.speed-boost {
    background: #f59e0b;
    box-shadow: 0 0 6px rgba(245, 158, 11, 0.85);
  }
  .yt-tts-speed-indicator.speed-slow {
    background: #c084fc;
    box-shadow: 0 0 6px rgba(192, 132, 252, 0.85);
  }
  .yt-tts-skip-silence-btn {
    padding: 3px 8px;
    font-size: 11px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.12);
    gap: 4px;
  }
  .yt-tts-skip-silence-btn:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.1);
  }
  .yt-tts-skip-silence-btn.active {
    background: rgba(56, 189, 248, 0.2);
    border-color: rgba(56, 189, 248, 0.45);
    color: #38bdf8;
    font-weight: 600;
  }
  .yt-tts-waveform-wrap {
    display: inline-flex;
    align-items: center;
    position: relative;
    height: 24px;
    padding: 0 4px;
    background: rgba(0, 0, 0, 0.25);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 6px;
    overflow: hidden;
    vertical-align: middle;
    margin: 0 2px;
    transition: border-color 0.2s ease, background 0.2s ease;
  }
  .yt-tts-waveform-wrap.playing {
    background: rgba(56, 189, 248, 0.08);
    border-color: rgba(56, 189, 248, 0.25);
  }
  .yt-tts-waveform-canvas {
    display: block;
    width: 68px;
    height: 18px;
  }
  .yt-tts-waveform-bars {
    display: none;
    align-items: center;
    gap: 2px;
    height: 18px;
  }
  .yt-tts-waveform-bar {
    width: 3px;
    height: 3px;
    min-height: 2px;
    max-height: 16px;
    background: #38bdf8;
    border-radius: 1.5px;
    transition: height 0.08s ease;
  }
  .yt-tts-volume-wrap {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 0 4px;
    height: 26px;
    max-width: 100%;
    min-width: 0;
  }
  .yt-tts-volume-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--yt-spec-text-secondary, #aaa);
    opacity: 0.85;
    flex-shrink: 0;
  }
  .yt-tts-volume-slider {
    -webkit-appearance: none;
    appearance: none;
    width: 58px;
    height: 4px;
    background: rgba(255, 255, 255, 0.25);
    border-radius: 2px;
    outline: none;
    cursor: pointer;
    vertical-align: middle;
    margin: 0;
    transition: background 0.15s;
  }
  .yt-tts-volume-slider:hover {
    background: rgba(255, 255, 255, 0.4);
  }
  .yt-tts-volume-slider::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--md-sys-color-primary, #3ea6ff);
    cursor: pointer;
    box-shadow: 0 1px 3px rgba(0,0,0,0.5);
    transition: transform 0.1s;
  }
  .yt-tts-volume-slider::-webkit-slider-thumb:hover {
    transform: scale(1.2);
  }
  .yt-tts-volume-slider::-moz-range-thumb {
    width: 10px;
    height: 10px;
    border: none;
    border-radius: 50%;
    background: var(--md-sys-color-primary, #3ea6ff);
    cursor: pointer;
  }
  .yt-tts-volume-label {
    font-size: 10px;
    font-family: monospace;
    color: var(--yt-spec-text-secondary, #aaa);
    min-width: 28px;
    text-align: right;
  }
  .yt-tts-pitch-wrap {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 0 4px;
    height: 26px;
    max-width: 100%;
    min-width: 0;
  }
  .yt-tts-pitch-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--yt-spec-text-secondary, #aaa);
    opacity: 0.85;
    flex-shrink: 0;
  }
  .yt-tts-pitch-slider {
    -webkit-appearance: none;
    appearance: none;
    width: 54px;
    height: 4px;
    background: rgba(255, 255, 255, 0.25);
    border-radius: 2px;
    outline: none;
    cursor: pointer;
    vertical-align: middle;
    margin: 0;
    transition: background 0.15s;
  }
  .yt-tts-pitch-slider:hover {
    background: rgba(255, 255, 255, 0.4);
  }
  .yt-tts-pitch-slider::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #a855f7;
    cursor: pointer;
    box-shadow: 0 1px 3px rgba(0,0,0,0.5);
    transition: transform 0.1s;
  }
  .yt-tts-pitch-slider::-webkit-slider-thumb:hover {
    transform: scale(1.2);
  }
  .yt-tts-pitch-slider::-moz-range-thumb {
    width: 10px;
    height: 10px;
    border: none;
    border-radius: 50%;
    background: #a855f7;
    cursor: pointer;
  }
  .yt-tts-pitch-label {
    font-size: 10px;
    font-family: monospace;
    color: var(--yt-spec-text-secondary, #aaa);
    min-width: 28px;
    text-align: right;
  }
  .yt-readability-export-json-btn {
    border-color: rgba(168, 85, 247, 0.35) !important;
    color: #c084fc !important;
  }
  .yt-readability-export-json-btn:hover {
    background: rgba(168, 85, 247, 0.15) !important;
  }
  .yt-tts-speed-wrap {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 6px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 14px;
    padding: 2px 6px;
    max-width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }
  .yt-tts-speed-btns {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px;
    max-width: 100%;
    min-width: 0;
  }
  .yt-tts-rate-pill {
    background: transparent;
    border: none;
    color: #aaa;
    font-size: 10px;
    font-weight: 600;
    padding: 2px 5px;
    border-radius: 8px;
    cursor: pointer;
    transition: background 0.15s, color 0.15s;
    line-height: 1.2;
  }
  .yt-tts-rate-pill:hover {
    background: rgba(255, 255, 255, 0.12);
    color: #fff;
  }
  .yt-tts-rate-pill.active {
    background: var(--md-sys-color-primary, #3ea6ff);
    color: var(--md-sys-color-on-primary, #000);
    font-weight: 700;
  }
  .yt-tts-rate-pill:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .yt-tts-slider-row {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border-left: 1px solid rgba(255, 255, 255, 0.08);
    padding-left: 6px;
  }
  .yt-tts-speed-slider {
    -webkit-appearance: none;
    appearance: none;
    width: 44px;
    height: 3px;
    border-radius: 2px;
    background: rgba(255, 255, 255, 0.25);
    outline: none;
    cursor: pointer;
    vertical-align: middle;
    margin: 0;
    transition: background 0.15s;
  }
  .yt-tts-speed-slider:hover {
    background: rgba(255, 255, 255, 0.4);
  }
  .yt-tts-speed-slider::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--md-sys-color-primary, #3ea6ff);
    cursor: pointer;
  }
  .yt-tts-speed-slider::-moz-range-thumb {
    width: 10px;
    height: 10px;
    border: none;
    border-radius: 50%;
    background: var(--md-sys-color-primary, #3ea6ff);
    cursor: pointer;
  }
  .yt-tts-speed-label {
    font-size: 10px;
    font-family: monospace;
    color: #aaa;
    min-width: 22px;
    text-align: right;
  }
  .yt-tts-voice-select {
    max-width: min(175px, 100%);
    min-width: 0;
    flex: 0 1 160px;
    box-sizing: border-box;
    padding: 3px 8px;
    font-size: 11px;
    height: 26px;
    border-radius: 13px;
    border: 1px solid rgba(255,255,255,0.15);
    background: #212121;
    color: #f1f1f1;
    color-scheme: dark;
  }
  .yt-tts-rewind-btn, .yt-tts-skip-btn {
    padding: 4px 7px;
    font-family: monospace;
    font-size: 11px;
    font-weight: 600;
  }
  .yt-tts-shortcuts-hint {
    display: inline-flex;
    align-items: center;
    font-size: 10px;
    color: var(--yt-spec-text-secondary, #888);
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 10px;
    padding: 2px 7px;
    margin-left: 2px;
    cursor: help;
    user-select: none;
    letter-spacing: 0.2px;
    transition: color 0.15s, background 0.15s;
  }
  .yt-tts-shortcuts-hint:hover {
    color: var(--md-sys-color-primary, #3ea6ff);
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.1));
    border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.25));
  }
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
  .yt-chapter-bar {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px;
    margin-bottom: 10px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 8px;
  }
  .yt-chapter-meta {
    font-size: 11px;
    font-weight: 600;
    color: #93c5fd;
    letter-spacing: 0.2px;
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
    padding: 4px 8px;
    border-radius: 6px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(24, 24, 27, 0.9);
    color: #e4e4e7;
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
    max-width: 100%;
    transition: border-color 0.15s, background 0.15s, color 0.15s;
  }
  .yt-chapter-btn:hover {
    border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.55));
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.12));
    color: #fff;
  }
  .yt-chapter-btn.active {
    border-color: var(--md-sys-color-primary, #3ea6ff);
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.2));
    color: var(--md-sys-color-primary, #7dd3fc);
  }
  .yt-chapter-ts {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums;
    font-size: 11px;
    color: var(--md-sys-color-primary, #3ea6ff);
    font-weight: 600;
  }
  .yt-chapter-title {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .yt-transcript-line {
    padding: 4px 6px;
    border-radius: 4px;
    line-height: 1.5;
    transition: background 0.15s;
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
  .yt-speaking-indicator {
    display: inline-flex;
    align-items: center;
    vertical-align: middle;
    margin-right: 6px;
    color: var(--md-sys-color-primary, #3ea6ff);
    animation: yt-pulse-speaking 1.2s infinite ease-in-out;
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
