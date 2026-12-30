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