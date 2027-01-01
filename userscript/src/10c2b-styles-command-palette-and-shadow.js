  /* Command Palette & Keyboard Shortcuts Overlay */
  .yt-cmd-palette-scrim,
  .yt-shortcuts-scrim {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.58);
    backdrop-filter: blur(4px);
    display: flex;
    justify-content: center;
    align-items: flex-start;
    padding: 10vh 14px 16px;
    box-sizing: border-box;
    pointer-events: auto;
  }
  .yt-shortcuts-scrim {
    align-items: center;
    padding: 16px;
  }
  .yt-cmd-palette-dialog,
  .yt-shortcuts-dialog {
    width: min(560px, 100%);
    max-height: 78vh;
    background: #181a1f;
    color: #f1f5f9;
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 16px;
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .yt-shortcuts-dialog {
    width: min(680px, 100%);
    max-height: 82vh;
  }
  .yt-cmd-palette-search-row,
  .yt-shortcuts-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 14px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  }
  .yt-cmd-palette-input {
    flex: 1;
    min-width: 0;
    background: transparent;
    border: none;
    color: inherit;
    font-size: 13.5px;
    outline: none;
  }
  .yt-cmd-palette-count {
    font-size: 10.5px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    color: #94a3b8;
    white-space: nowrap;
  }
  .yt-cmd-palette-icon-btn {
    width: 28px;
    height: 28px;
    border-radius: 999px;
    border: 1px solid transparent;
    background: transparent;
    color: #cbd5e1;
    font-size: 18px;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
  }
  .yt-cmd-palette-icon-btn:hover {
    background: rgba(255, 255, 255, 0.1);
    color: #fff;
  }
  .yt-cmd-palette-list {
    flex: 1;
    overflow-y: auto;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .yt-cmd-palette-section {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 6px;
  }
  .yt-cmd-palette-section:last-child {
    margin-bottom: 0;
  }
  .yt-cmd-palette-section-hdr {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 4px 10px 2px;
  }
  .yt-cmd-palette-section-label {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--md-sys-color-primary, #7dd3fc);
  }
  .yt-cmd-palette-clear-btn {
    background: transparent;
    border: none;
    color: #94a3b8;
    font-size: 10px;
    font-weight: 500;
    cursor: pointer;
    padding: 2px 4px;
    border-radius: 4px;
  }
  .yt-cmd-palette-clear-btn:hover {
    color: #f8fafc;
    text-decoration: underline;
  }
  .yt-cmd-palette-row {
    display: flex;
    align-items: center;
    gap: 4px;
    border-radius: 10px;
    border: 1px solid transparent;
    transition: background 0.12s ease, border-color 0.12s ease;
  }
  .yt-cmd-palette-row.active,
  .yt-cmd-palette-row:hover {
    background: rgba(56, 189, 248, 0.14);
    border-color: rgba(56, 189, 248, 0.38);
  }
  .yt-cmd-palette-item {
    flex: 1;
    min-width: 0;
    text-align: left;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 9px 10px;
    border-radius: 10px;
    border: none;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
  .yt-cmd-palette-pin-btn {
    flex-shrink: 0;
    width: 28px;
    height: 28px;
    margin-right: 4px;
    border-radius: 8px;
    border: none;
    background: transparent;
    color: #94a3b8;
    font-size: 14px;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background 0.12s ease, color 0.12s ease;
  }
  .yt-cmd-palette-pin-btn:hover {
    background: rgba(255, 255, 255, 0.1);
    color: #f8fafc;
  }
  .yt-cmd-palette-pin-btn.pinned {
    color: #fbbf24;
  }
  .yt-cmd-palette-pin-btn.pinned:hover {
    background: rgba(251, 191, 36, 0.16);
    color: #fcd34d;
  }
  .yt-cmd-palette-item-main {
    min-width: 0;
    flex: 1;
  }
  .yt-cmd-palette-item-top {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .yt-cmd-palette-item-title {
    font-size: 12.5px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .yt-cmd-palette-item-cat {
    font-size: 10px;
    padding: 1px 6px;
    border-radius: 5px;
    background: rgba(255, 255, 255, 0.08);
    color: #94a3b8;
    flex-shrink: 0;
  }
  .yt-cmd-palette-item-desc {
    font-size: 11px;
    color: #94a3b8;
    margin-top: 2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .yt-cmd-palette-empty {
    padding: 28px 16px;
    text-align: center;
    font-size: 12px;
    color: #94a3b8;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
  }
  .yt-cmd-palette-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 9px 14px;
    font-size: 11px;
    color: #94a3b8;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(0, 0, 0, 0.24);
  }
  .yt-cmd-palette-link-btn {
    background: transparent;
    border: none;
    color: var(--md-sys-color-primary, #7dd3fc);
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    padding: 2px 4px;
    border-radius: 4px;
  }
  .yt-cmd-palette-link-btn:hover {
    text-decoration: underline;
  }
  .yt-kbd {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 10px;
    font-weight: 600;
    padding: 2px 6px;
    border-radius: 5px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: rgba(255, 255, 255, 0.08);
    color: #e2e8f0;
    white-space: nowrap;
  }
  .yt-shortcuts-title {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
  }
  .yt-shortcuts-subtitle {
    margin: 2px 0 0;
    font-size: 11px;
    color: #94a3b8;
  }
  .yt-shortcuts-grid {
    flex: 1;
    overflow-y: auto;
    padding: 14px;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  @media (max-width: 560px) {
    .yt-shortcuts-grid {
      grid-template-columns: 1fr;
    }
  }
  .yt-shortcuts-section {
    border: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(255, 255, 255, 0.03);
    border-radius: 12px;
    padding: 10px 12px;
  }
  .yt-shortcuts-scope {
    margin: 0 0 8px;
    font-size: 10.5px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--md-sys-color-primary, #7dd3fc);
  }
  .yt-shortcuts-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }
  .yt-shortcuts-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    font-size: 11.5px;
  }
  .yt-shortcuts-keys {
    display: inline-flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 4px;
    flex-shrink: 0;
  }
  .yt-cmd-palette-item:focus-visible,
  .yt-cmd-palette-pin-btn:focus-visible,
  .yt-cmd-palette-clear-btn:focus-visible,
  .yt-cmd-palette-icon-btn:focus-visible,
  .yt-cmd-palette-link-btn:focus-visible {
    outline: 2px solid var(--md-sys-color-primary, #3ea6ff);
    outline-offset: 2px;
  }
  :host(.yt-ui-light) .yt-cmd-palette-dialog,
  :host(.yt-ui-light) .yt-shortcuts-dialog {
    background: var(--md-sys-color-surface-container-high);
    color: var(--md-sys-color-on-surface);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-cmd-palette-search-row,
  :host(.yt-ui-light) .yt-shortcuts-header,
  :host(.yt-ui-light) .yt-cmd-palette-footer {
    border-color: var(--md-sys-color-outline-variant);
    background: var(--md-sys-color-surface-container);
  }
  :host(.yt-ui-light) .yt-cmd-palette-clear-btn {
    color: var(--md-sys-color-on-surface-variant);
  }
  :host(.yt-ui-light) .yt-cmd-palette-clear-btn:hover,
  :host(.yt-ui-light) .yt-cmd-palette-pin-btn:hover {
    color: var(--md-sys-color-on-surface);
    background: var(--md-sys-color-surface-container-highest);
  }
  :host(.yt-ui-light) .yt-cmd-palette-pin-btn.pinned {
    color: #b45309;
  }
  :host(.yt-ui-light) .yt-cmd-palette-row.active,
  :host(.yt-ui-light) .yt-cmd-palette-row:hover {
    background: var(--md-sys-color-secondary-container);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-shortcuts-section {
    background: var(--md-sys-color-surface-container-low);
    border-color: var(--md-sys-color-outline-variant);
  }
  :host(.yt-ui-light) .yt-kbd {
    background: var(--md-sys-color-surface-container-highest);
    border-color: var(--md-sys-color-outline-variant);
    color: var(--md-sys-color-on-surface);
  }
  @media (prefers-reduced-motion: reduce) {
    .yt-cmd-palette-row,
    .yt-cmd-palette-pin-btn,
    .yt-cmd-palette-item {
      transition: none !important;
    }
  }
  .yt-shortcuts-mark {
    background: var(--md-sys-color-primary-container, rgba(62, 166, 255, 0.28));
    color: var(--md-sys-color-on-primary-container, #e6f2ff);
    border-radius: 3px;
    padding: 0 2px;
    font-weight: 600;
  }
  .yt-shortcuts-copy-btn {
    display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; padding: 0;
    border-radius: 5px; border: 1px solid transparent; background: transparent; color: #94a3b8;
    font-size: 11px; line-height: 1; cursor: pointer; flex-shrink: 0; transition: background 140ms ease, color 140ms ease;
  }
  .yt-shortcuts-copy-btn:hover { background: rgba(255, 255, 255, 0.1); color: #f8fafc; }
  .yt-shortcuts-copy-btn.copied { background: var(--md-sys-color-primary-container, rgba(62, 166, 255, 0.24)); color: var(--md-sys-color-on-primary-container, #7dd3fc); }
  .yt-shortcuts-copy-btn:focus-visible { outline: 2px solid var(--md-sys-color-primary, #3ea6ff); outline-offset: 2px; }
  :host(.yt-ui-light) .yt-shortcuts-copy-btn { color: var(--md-sys-color-on-surface-variant); }
  :host(.yt-ui-light) .yt-shortcuts-copy-btn:hover { color: var(--md-sys-color-on-surface); background: var(--md-sys-color-surface-container-highest); }
  @media (prefers-reduced-motion: reduce) { .yt-shortcuts-copy-btn, .yt-shortcuts-copy-all-btn { transition: none !important; } }
  .yt-shortcuts-copy-all-btn { display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.16); background: rgba(255,255,255,0.06); color: #e2e8f0; font-size: 11px; font-weight: 500; cursor: pointer; flex-shrink: 0; transition: background 140ms ease, color 140ms ease; }
  .yt-shortcuts-copy-all-btn:hover { background: rgba(255,255,255,0.14); color: #fff; }
  .yt-shortcuts-copy-all-btn.copied { background: var(--md-sys-color-primary-container, rgba(62,166,255,0.24)); color: var(--md-sys-color-on-primary-container, #7dd3fc); border-color: transparent; }
  .yt-shortcuts-copy-all-btn:focus-visible { outline: 2px solid var(--md-sys-color-primary, #3ea6ff); outline-offset: 2px; }
  :host(.yt-ui-light) .yt-shortcuts-copy-all-btn { color: var(--md-sys-color-on-surface); background: var(--md-sys-color-surface-container-highest); border-color: var(--md-sys-color-outline-variant); }
  .yt-cmd-palette-search-clear-btn { background: transparent; border: none; color: #94a3b8; cursor: pointer; padding: 2px 6px; border-radius: 6px; font-size: 15px; line-height: 1; flex-shrink: 0; }
  .yt-cmd-palette-search-clear-btn:hover { color: #fff; background: rgba(255,255,255,0.1); }
  .yt-cmd-palette-search-clear-btn:focus-visible { outline: 2px solid var(--md-sys-color-primary, #3ea6ff); outline-offset: 2px; }
  `;

  function ensureHostAndShadow() {
    if (!document.documentElement) return false;
    let host = document.getElementById('yt-ai-summary-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'yt-ai-summary-host';
      document.documentElement.appendChild(host);
    }
    if (!shadowRoot) {
      shadowRoot = host.attachShadow({ mode: 'open' });
      const styleEl = document.createElement('style');
      styleEl.textContent = CSS_TEXT;
      shadowRoot.appendChild(styleEl);

      dockContainer = h('div', { className: 'yt-dock' });
      modalsContainer = h('div', { className: 'yt-modals' });
      liveRegionEl = h('div', {
        className: 'yt-live-region',
        'data-ytais-live-region': 'true',
        'aria-live': 'polite',
        'aria-atomic': 'true'
      });
      shadowRoot.appendChild(dockContainer);
      shadowRoot.appendChild(modalsContainer);
      shadowRoot.appendChild(liveRegionEl);
      updateDockHistoryTab();
    }
    applyShadowAppTheme();
    ensureAppThemeMediaListener();
    if (typeof syncFullscreenDockVisibility === 'function') syncFullscreenDockVisibility();
    return true;
  }
