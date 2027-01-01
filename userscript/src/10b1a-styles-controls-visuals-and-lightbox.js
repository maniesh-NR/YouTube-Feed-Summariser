  .yt-spacer {
    flex: 1;
  }
  .yt-primary-btn {
    background: var(--md-sys-color-primary, var(--yt-spec-call-to-action, #3ea6ff));
    color: var(--md-sys-color-on-primary, #0f0f0f);
    border: none;
    border-radius: 18px;
    font-size: 13px;
    font-weight: 600;
    padding: 6px 16px;
    cursor: pointer;
    transition: opacity 0.2s;
  }
  .yt-primary-btn:hover {
    opacity: 0.9;
  }
  .yt-sec-btn {
    background: rgba(255,255,255,0.1);
    color: var(--yt-spec-text-primary, #f1f1f1);
    border: none;
    border-radius: 18px;
    font-size: 12px;
    padding: 6px 14px;
    cursor: pointer;
  }
  .yt-sec-btn:hover {
    background: rgba(255,255,255,0.18);
  }
  .yt-ask-fallback-btn {
    background: linear-gradient(135deg, #7c4dff, var(--md-sys-color-primary, #3ea6ff)) !important;
    color: #fff !important;
    font-weight: 600;
    box-shadow: 0 2px 8px rgba(124, 77, 255, 0.4);
  }
  .yt-ask-fallback-btn:hover {
    filter: brightness(1.1);
  }
  .yt-options-row {
    font-size: 12px;
    color: var(--yt-spec-text-secondary, #aaa);
  }
  .yt-checkbox-label {
    display: flex;
    align-items: center;
    gap: 4px;
    cursor: pointer;
  }
  .yt-checkbox-label.off {
    opacity: 0.4;
    pointer-events: none;
  }
  .yt-link-btn {
    background: transparent;
    border: none;
    color: var(--yt-spec-call-to-action, #3ea6ff);
    font-size: 12px;
    cursor: pointer;
  }
  .yt-adv-panel {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 12px;
    padding: 12px 16px;
    background: rgba(0,0,0,0.25);
    border-bottom: 1px solid rgba(255,255,255,0.08);
    max-height: 36vh;
    overflow-y: auto;
  }
  .yt-adv-group {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .yt-adv-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--yt-spec-text-primary, #f1f1f1);
    border-bottom: 1px solid rgba(255,255,255,0.05);
    padding-bottom: 4px;
  }
  .yt-adv-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 11px;
    gap: 8px;
  }
  .yt-adv-select {
    max-width: 130px;
    padding: 2px 4px;
  }
  .yt-player-slot {
    position: relative;
    width: 100%;
    aspect-ratio: 16/9;
    max-height: 280px;
    background: #000;
    border-bottom: 1px solid rgba(255,255,255,0.08);
  }
  .yt-player-iframe {
    width: 100%;
    height: 100%;
    border: none;
  }
  .yt-player-close-btn {
    position: absolute;
    top: 8px;
    right: 8px;
    z-index: 10;
    background: rgba(0,0,0,0.7);
    color: #fff;
    border: none;
    border-radius: 50%;
    padding: 6px;
    cursor: pointer;
  }
  .yt-window-body {
    flex: 1;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .yt-loading-view {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 48px 16px;
    text-align: center;
  }
  .yt-loading-text {
    font-size: 15px;
    font-weight: 500;
    margin-bottom: 6px;
  }
  .yt-loading-phase {
    font-size: 13px;
    color: var(--yt-spec-call-to-action, #3ea6ff);
    margin-bottom: 12px;
  }
  .yt-loading-tip {
    font-size: 12px;
    color: var(--yt-spec-text-secondary, #aaa);
    max-width: 380px;
  }
  .yt-error-view {
    padding: 24px;
    background: rgba(168, 32, 26, 0.15);
    border: 1px solid rgba(168, 32, 26, 0.4);
    border-radius: 12px;
  }
  .yt-error-title {
    font-size: 15px;
    font-weight: 600;
    color: #ff8580;
    margin-bottom: 8px;
  }
  .yt-error-msg {
    font-size: 13px;
    line-height: 1.5;
    white-space: pre-wrap;
    margin-bottom: 16px;
  }
  .yt-error-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .yt-notes-wrap {
    background: var(--md-sys-color-tertiary-container);
    color: var(--md-sys-color-on-tertiary-container);
    border: 1px solid var(--md-sys-color-outline-variant);
    padding: 10px 14px;
    border-radius: 12px;
    font-size: 12px;
    line-height: 1.4;
  }
  .yt-note-line {
    margin: 2px 0;
  }
  .yt-markdown-body {
    font-family: var(--yt-gen-font, inherit);
    font-size: var(--yt-gen-font-size, 14px);
    line-height: var(--yt-gen-line-height, 1.6);
  }
  .yt-md-p {
    margin: var(--yt-gen-para-gap, 8px) 0;
  }
  .yt-md-list {
    margin: var(--yt-gen-para-gap, 8px) 0;
    padding-left: 20px;
  }
  .yt-md-nested-li {
    margin-left: 16px;
    list-style-type: circle;
  }