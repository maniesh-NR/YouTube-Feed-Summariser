  .yt-podcast-search-bar {
    display: flex;
    flex-direction: column;
    gap: 7px;
    padding: 8px 10px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.1);
  }
  .yt-podcast-filter-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .yt-podcast-search-input {
    flex: 1 1 160px;
    min-width: 0;
    background: rgba(0, 0, 0, 0.35);
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 7px;
    padding: 5px 10px;
    color: #f1f5f9;
    font-size: 12px;
    outline: none;
  }
  .yt-podcast-search-input:focus-visible {
    outline: 2px solid var(--md-sys-color-primary, #3ea6ff);
    outline-offset: 1px;
    border-color: var(--md-sys-color-primary, #3ea6ff);
  }
  .yt-podcast-search-clear {
    display: none;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border-radius: 6px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.06);
    color: #cbd5e1;
    font-size: 14px;
    line-height: 1;
    cursor: pointer;
  }
  .yt-podcast-search-clear:hover {
    background: rgba(255, 255, 255, 0.16);
    color: #fff;
  }
  .yt-podcast-speaker-filter,
  .yt-podcast-topic-filter,
  .yt-podcast-sort-select {
    font-size: 11px;
    padding: 4px 7px;
    max-width: 148px;
  }
  .yt-podcast-filter-reset-btn {
    display: none;
    align-items: center;
    justify-content: center;
    padding: 3px 8px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(255, 255, 255, 0.08);
    color: #e2e8f0;
    font-size: 10.5px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s ease, border-color 0.15s ease;
  }
  .yt-podcast-filter-reset-btn:hover {
    background: rgba(255, 255, 255, 0.16);
  }
  .yt-podcast-topic-chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px;
  }
  .yt-podcast-topic-chips-label {
    font-size: 10px;
    font-weight: 600;
    color: #94a3b8;
    padding-right: 2px;
  }
  .yt-podcast-topic-chip {
    padding: 2px 8px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(0, 0, 0, 0.28);
    color: #cbd5e1;
    font-size: 10.5px;
    font-weight: 500;
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
  }
  .yt-podcast-topic-chip:hover {
    background: rgba(255, 255, 255, 0.1);
    color: #fff;
  }
  .yt-podcast-topic-chip.active {
    background: var(--md-sys-color-primary, #38bdf8);
    color: #0f172a;
    border-color: var(--md-sys-color-primary, #38bdf8);
    font-weight: 700;
  }
  .yt-podcast-turn-topic {
    font-size: 10px;
    font-weight: 600;
    padding: 1px 7px;
    border-radius: 999px;
    background: rgba(56, 189, 248, 0.14);
    color: #bae6fd;
    border: 1px solid rgba(56, 189, 248, 0.28);
  }
  .yt-podcast-search-count {
    font-size: 11px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums;
    color: #cbd5e1;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 999px;
    padding: 2px 8px;
    white-space: nowrap;
    margin-left: auto;
  }
  .yt-podcast-search-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 18px 12px;
    text-align: center;
    font-size: 12.5px;
    color: #94a3b8;
    border: 1px dashed rgba(255, 255, 255, 0.16);
    border-radius: 10px;
  }
  .yt-podcast-turn:focus-visible,
  .yt-podcast-export-btn:focus-visible,
  .yt-podcast-preset-btn:focus-visible,
  .yt-podcast-search-clear:focus-visible,
  .yt-podcast-filter-reset-btn:focus-visible,
  .yt-podcast-topic-chip:focus-visible,
  .yt-podcast-host-preview-btn:focus-visible {
    outline: 2px solid var(--md-sys-color-primary, #3ea6ff);
    outline-offset: 2px;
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
  .yt-podcast-category-pills { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
  .yt-podcast-category-pill {
    display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px; border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.16); background: rgba(255, 255, 255, 0.05);
    color: #cbd5e1; font-size: 11px; font-weight: 600; cursor: pointer;
    transition: background 150ms ease, border-color 150ms ease, color 150ms ease;
  }
  .yt-podcast-category-pill:hover { background: rgba(255, 255, 255, 0.12); color: #f8fafc; }
  .yt-podcast-category-pill.active {
    background: var(--md-sys-color-primary, #3ea6ff);
    border-color: var(--md-sys-color-primary, #3ea6ff); color: #0b1120;
  }
  .yt-podcast-match-nav {
    display: inline-flex; align-items: center; gap: 2px; padding: 1px 3px; border-radius: 999px;
    border: 1px solid rgba(250, 204, 21, 0.45); background: rgba(250, 204, 21, 0.12);
    color: #fde047; font-size: 10.5px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums;
  }
  .yt-podcast-match-nav.empty {
    border-color: rgba(148, 163, 184, 0.3); background: rgba(148, 163, 184, 0.1); color: #94a3b8;
  }
  .yt-podcast-match-nav-label { padding: 0 4px; font-weight: 700; }
  .yt-podcast-match-nav-btn {
    border: none; background: transparent; color: inherit; font-size: 13px; line-height: 1;
    padding: 1px 5px; border-radius: 999px; cursor: pointer;
  }
  .yt-podcast-match-nav-btn:hover:not(:disabled) { background: rgba(250, 204, 21, 0.22); }
  .yt-podcast-match-nav-btn:disabled { opacity: 0.4; cursor: not-allowed; }
  .yt-podcast-search-mark {
    background: rgba(250, 204, 21, 0.34); color: #fef9c3; border-radius: 3px; padding: 0 2px;
    box-shadow: inset 0 -1px 0 rgba(250, 204, 21, 0.75);
    transition: background 150ms ease, color 150ms ease;
  }
  .yt-podcast-search-active-match {
    border-color: rgba(250, 204, 21, 0.85) !important; box-shadow: 0 0 0 2px rgba(250, 204, 21, 0.28);
    transition: border-color 180ms ease, box-shadow 180ms ease;
  }
  .yt-podcast-search-active-match .yt-podcast-search-mark { background: rgba(250, 204, 21, 0.88); color: #0b1120; }
  .yt-podcast-speaker-quick-btn {
    background: transparent; border: none; padding: 0; cursor: pointer; border-radius: 4px; text-align: left;
  }
  .yt-podcast-speaker-quick-btn:hover { text-decoration: underline; }
  .yt-podcast-speaker-quick-btn.active { text-decoration: underline; text-underline-offset: 2px; }
  .yt-podcast-category-pill:focus-visible,
  .yt-podcast-match-nav-btn:focus-visible,
  .yt-podcast-speaker-quick-btn:focus-visible {
    outline: 2px solid var(--md-sys-color-primary, #3ea6ff); outline-offset: 2px;
  }