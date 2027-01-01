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