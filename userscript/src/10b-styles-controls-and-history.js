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
  .yt-confirm-dialog-scrim {
    z-index: 2147482900;
    padding: 20px;
  }
  .yt-confirm-dialog-box {
    width: min(440px, 92vw);
    background: var(--md-sys-color-surface-container-low, #191c22);
    color: var(--md-sys-color-on-surface, #e2e2e9);
    border: 1px solid var(--md-sys-color-outline-variant, #43474e);
    border-radius: 20px;
    padding: 20px;
    box-shadow: 0 24px 64px rgba(0,0,0,0.62);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .yt-confirm-dialog-title {
    font-size: 16px;
    font-weight: 600;
    line-height: 1.3;
    color: var(--md-sys-color-on-surface, #e2e2e9);
  }
  .yt-confirm-dialog-message {
    font-size: 13px;
    line-height: 1.5;
    color: var(--md-sys-color-on-surface-variant, #c4c6d0);
  }
  .yt-confirm-dialog-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 8px;
  }
  .yt-confirm-cancel-btn:focus-visible,
  .yt-confirm-accept-btn:focus-visible {
    outline: 2px solid var(--md-sys-color-primary, #a3c9ff);
    outline-offset: 2px;
  }
  .yt-confirm-danger-btn {
    background: var(--md-sys-color-error-container, #93000a);
    color: var(--md-sys-color-on-error-container, #ffdad6);
    border: 1px solid rgba(255, 180, 171, 0.35);
  }
  .yt-confirm-danger-btn:hover {
    filter: brightness(1.08);
  }
  .yt-fact-box {
    margin-top: 16px;
    background: rgba(129,199,132,0.06);
    border: 1px solid rgba(129,199,132,0.28);
    border-radius: 12px;
    padding: 12px 14px;
  }
  .yt-fact-box.yt-fact-error {
    background: rgba(244,67,54,0.08);
    border-color: rgba(244,67,54,0.32);
  }
  .yt-fact-box.yt-fact-off,
  .yt-fact-box.yt-fact-pending {
    background: rgba(255,255,255,0.03);
    border-color: rgba(255,255,255,0.12);
  }
  .yt-fact-header-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 8px;
  }
  .yt-fact-header {
    font-size: 14px;
    font-weight: 600;
    margin-bottom: 6px;
    color: #81c784;
  }
  .yt-fact-header-row .yt-fact-header {
    margin-bottom: 0;
  }
  .yt-fact-model-badge {
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(129,199,132,0.14);
    color: #a5d6a7;
    font-weight: 500;
  }
  .yt-fact-status-line {
    font-size: 12.5px;
    line-height: 1.45;
    color: var(--yt-spec-text-secondary, #cfcfcf);
  }
  .yt-fact-error-msg {
    font-size: 12.5px;
    line-height: 1.45;
    color: #ef9a9a;
  }
  .yt-fact-box.yt-fact-error .yt-fact-header {
    color: #ef9a9a;
  }
  .yt-sources-consulted {
    margin-top: 10px;
    font-size: 11px;
    border-top: 1px solid rgba(255,255,255,0.08);
    padding-top: 8px;
  }
  .yt-sources-title {
    font-weight: 600;
    margin-bottom: 4px;
  }
  .yt-source-item {
    margin: 2px 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .yt-fact-recheck-bar {
    margin-top: 10px;
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    flex-wrap: wrap;
  }
  .yt-thread-wrap {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 16px;
  }
  .yt-bubble {
    max-width: 80%;
    padding: 10px 14px;
    border-radius: 12px;
    font-size: 13px;
    line-height: 1.4;
  }
  .yt-user-bubble {
    align-self: flex-end;
    background: var(--md-sys-color-primary, var(--yt-spec-call-to-action, #3ea6ff));
    color: var(--md-sys-color-on-primary, #0f0f0f);
    font-weight: 500;
    border-bottom-right-radius: 2px;
  }
  .yt-turn-user-row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
  }
  .yt-turn-user-text {
    flex: 1;
    min-width: 0;
  }
  .yt-turn-edit-btn {
    background: rgba(0, 0, 0, 0.14);
    border: 1px solid rgba(0, 0, 0, 0.18);
    color: inherit;
    border-radius: 6px;
    padding: 3px 5px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    opacity: 0.8;
  }
  .yt-turn-edit-btn:hover {
    opacity: 1;
    background: rgba(0, 0, 0, 0.24);
  }
  .yt-turn-edit-box {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 220px;
  }
  .yt-turn-edit-input {
    width: 100%;
    box-sizing: border-box;
    border-radius: 8px;
    border: 1px solid rgba(0, 0, 0, 0.25);
    background: rgba(255, 255, 255, 0.92);
    color: #0f0f0f;
    padding: 6px 8px;
    font-size: 12.5px;
    font-family: inherit;
    resize: vertical;
  }
  .yt-turn-edit-actions {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
  }
  .yt-ans-bubble {
    align-self: flex-start;
    background: var(--yt-spec-badge-chip-background, rgba(255,255,255,0.08));
    color: var(--yt-spec-text-primary, #f1f1f1);
    border-bottom-left-radius: 2px;
  }
  .yt-turn-ans-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-top: 8px;
    padding-top: 6px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
  }
  .yt-turn-ver-pager {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 999px;
    padding: 2px 6px;
  }
  .yt-turn-ver-btn {
    background: transparent;
    border: none;
    color: inherit;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 2px;
    border-radius: 50%;
  }
  .yt-turn-ver-btn:disabled {
    opacity: 0.35;
    cursor: default;
  }
  .yt-turn-ver-label {
    font-size: 11px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    padding: 0 3px;
  }
  .yt-turn-model-pill {
    font-size: 10.5px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.07);
    color: #94a3b8;
  }
  .yt-turn-regen-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: rgba(255, 255, 255, 0.07);
    border: 1px solid rgba(255, 255, 255, 0.14);
    color: inherit;
    border-radius: 999px;
    padding: 2px 8px;
    font-size: 11px;
    cursor: pointer;
  }
  .yt-turn-regen-btn:hover {
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.2));
    border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.45));
  }
  .yt-turn-regen-btn.active,
  .yt-turn-tts-btn.active {
    background: var(--yt-accent-tint, rgba(62, 166, 255, 0.25));
    border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.6));
    color: var(--yt-spec-call-to-action, #3ea6ff);
    font-weight: 600;
  }
  .yt-followup-busy {
    font-size: 12px;
    color: var(--yt-spec-call-to-action, #3ea6ff);
    font-style: italic;
    padding: 6px 12px;
  }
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

