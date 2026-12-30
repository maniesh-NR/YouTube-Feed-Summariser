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