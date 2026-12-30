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
  .yt-md-code-wrap {
    margin: var(--yt-gen-para-gap, 8px) 0;
    border: 1px solid rgba(255,255,255,0.14);
    border-radius: 8px;
    overflow: hidden;
    background: rgba(0,0,0,0.3);
  }
  .yt-md-code-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 10px;
    background: rgba(255,255,255,0.06);
    border-bottom: 1px solid rgba(255,255,255,0.1);
    font-size: 11px;
  }
  .yt-md-code-lang {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    opacity: 0.78;
  }
  .yt-md-code-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .yt-md-code-copy,
  .yt-md-code-wrap-btn {
    background: transparent;
    color: inherit;
    border: 1px solid rgba(255,255,255,0.18);
    border-radius: 5px;
    padding: 2px 7px;
    font-size: 10px;
    cursor: pointer;
  }
  .yt-md-code-copy:hover,
  .yt-md-code-wrap-btn:hover {
    background: rgba(255,255,255,0.12);
  }
  .yt-md-code-wrap-btn[aria-pressed="true"] {
    background: rgba(62,166,255,0.2);
    border-color: var(--yt-spec-call-to-action, #3ea6ff);
  }
  .yt-md-code-pre {
    margin: 0;
    padding: 10px;
    overflow-x: auto;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    line-height: 1.5;
    white-space: pre;
  }
  .yt-md-code-pre.yt-md-code-wrapped {
    white-space: pre-wrap;
    word-break: break-word;
    overflow-x: hidden;
  }
  .yt-md-table-wrap {
    margin: var(--yt-gen-para-gap, 8px) 0;
    overflow-x: auto;
    border: 1px solid rgba(255,255,255,0.14);
    border-radius: 8px;
    background: rgba(0,0,0,0.22);
  }
  .yt-md-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
  }
  .yt-md-table th,
  .yt-md-table td {
    padding: 6px 10px;
    border-bottom: 1px solid rgba(255,255,255,0.08);
    vertical-align: top;
  }
  .yt-md-table th {
    font-weight: 600;
    background: rgba(255,255,255,0.06);
  }
  .yt-md-table tbody tr:last-child td {
    border-bottom: none;
  }
  .yt-md-strike {
    text-decoration: line-through;
    opacity: 0.75;
  }
  .yt-md-checklist-li {
    list-style: none;
    display: flex;
    align-items: flex-start;
    gap: 6px;
    margin-left: -14px;
  }
  .yt-md-check-box {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 14px;
    height: 14px;
    margin-top: 3px;
    flex-shrink: 0;
    border-radius: 3px;
    border: 1px solid rgba(255,255,255,0.35);
    font-size: 10px;
    line-height: 1;
  }
  .yt-md-check-box.checked {
    background: var(--yt-spec-call-to-action, #3ea6ff);
    border-color: var(--yt-spec-call-to-action, #3ea6ff);
    color: #0f0f0f;
    font-weight: 700;
  }
  .yt-md-check-done {
    opacity: 0.8;
  }
  .yt-md-blockquote {
    margin: var(--yt-gen-para-gap, 8px) 0;
    padding: 2px 0 2px 10px;
    border-left: 3px solid var(--yt-spec-call-to-action, #3ea6ff);
    opacity: 0.88;
    font-style: italic;
  }
  .yt-ts-link {
    color: var(--yt-spec-call-to-action, #3ea6ff);
    text-decoration: none;
    font-weight: 500;
    cursor: pointer;
  }
  .yt-ts-link:hover {
    text-decoration: underline;
  }
  .yt-ext-link {
    color: #64b5f6;
    text-decoration: none;
  }
  .yt-ext-link:hover {
    text-decoration: underline;
  }
  .yt-visual-card {
    margin: 12px 0;
    background: rgba(255,255,255,0.05);
    border: 1px solid rgba(255,255,255,0.1);
    border-radius: 10px;
    overflow: hidden;
    max-width: 440px;
  }
  .yt-frame-preview {
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 9;
    min-height: 150px;
    cursor: pointer;
    background-color: #111;
    background-repeat: no-repeat;
    overflow: hidden;
  }
  .yt-frame-fallback-img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    transition: opacity 0.2s ease;
  }
  .yt-frame-badge {
    position: absolute;
    bottom: 8px;
    left: 8px;
    z-index: 2;
    background: rgba(0,0,0,0.78);
    color: #fff;
    font-size: 11px;
    font-weight: 600;
    padding: 3px 8px;
    border-radius: 6px;
  }
  .yt-commons-fallback {
    padding: 10px 10px 4px;
    color: inherit;
  }
  .yt-commons-fallback-svg {
    width: 100%;
    height: auto;
    display: block;
    border-radius: 6px;
  }
  .yt-commons-loading {
    padding: 14px 12px;
    font-size: 12px;
    color: var(--yt-spec-text-secondary, #aaa);
  }
  .yt-visual-caption {
    padding: 8px 10px;
    font-size: 12px;
    color: var(--yt-spec-text-secondary, #bbb);
    line-height: 1.4;
  }
  .yt-commons-img, .yt-ai-img {
    width: 100%;
    display: block;
    cursor: pointer;
  }
  .yt-ai-image-fallback {
    padding: 14px 12px;
    font-size: 12px;
    color: var(--yt-spec-text-secondary, #b8c2cc);
    background: rgba(255,255,255,0.03);
    border-bottom: 1px solid rgba(255,255,255,0.08);
  }
  .yt-ext-link-disabled {
    opacity: 0.72;
    cursor: default;
    text-decoration: none;
  }
  .yt-image-lightbox-scrim {
    z-index: 2147482700;
    padding: 20px;
  }
  .yt-image-lightbox-box {
    width: min(860px, 92vw);
    max-height: 90vh;
    background: var(--md-sys-color-surface-container-low, #191c22);
    color: var(--md-sys-color-on-surface, #e2e2e9);
    border: 1px solid var(--md-sys-color-outline-variant, #43474e);
    border-radius: 20px;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    box-shadow: 0 24px 64px rgba(0,0,0,0.62);
  }
  .yt-image-lightbox-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--md-sys-color-outline-variant, #43474e);
  }
  .yt-image-lightbox-title {
    font-size: 13px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .yt-image-lightbox-stage {
    padding: 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0,0,0,0.35);
    overflow: auto;
    max-height: 70vh;
  }
  .yt-image-lightbox-img {
    max-width: 100%;
    max-height: 65vh;
    border-radius: 10px;
    display: block;
  }
  .yt-image-lightbox-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 10px 16px;
    border-top: 1px solid var(--md-sys-color-outline-variant, #43474e);
    font-size: 12px;
  }
  .yt-image-lightbox-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }