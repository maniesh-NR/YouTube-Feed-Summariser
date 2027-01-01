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
  .yt-podcast-host-role-select {
    font-size: 10px;
    padding: 1px 4px;
    max-width: 105px;
    color: #94a3b8;
    background: rgba(0, 0, 0, 0.35);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 4px;
  }
  .yt-podcast-host-voice-controls {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }
  .yt-podcast-host-voice-select {
    font-size: 10.5px;
    padding: 2px 4px;
    max-width: 78px;
  }
  .yt-podcast-host-pitch-select {
    font-size: 10px;
    padding: 2px 4px;
    max-width: 86px;
    color: #cbd5e1;
    background: rgba(0, 0, 0, 0.35);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 4px;
  }
  .yt-podcast-host-preview-btn {
    padding: 3px 6px;
    font-size: 11px;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 4px;
    color: #cbd5e1;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.12);
    cursor: pointer;
    transition: background 0.15s ease;
  }
  .yt-podcast-host-preview-btn:hover {
    background: rgba(255, 255, 255, 0.16);
    color: #ffffff;
  }
  /* Multi-Speaker Waveform Studio & Presets */
  .yt-podcast-waveform-studio {
    background: rgba(0, 0, 0, 0.28);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 8px;
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 4px;
  }
  .yt-podcast-waveform-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 6px;
  }
  .yt-podcast-waveform-title {
    font-size: 10.5px;
    font-weight: 700;
    color: #94a3b8;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .yt-podcast-waveform-presets {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    background: rgba(0, 0, 0, 0.32);
    padding: 2px 3px;
    border-radius: 6px;
    border: 1px solid rgba(255, 255, 255, 0.08);
  }
  .yt-podcast-preset-btn {
    border: none;
    background: transparent;
    color: #94a3b8;
    font-size: 10px;
    font-weight: 600;
    padding: 2px 6px;
    border-radius: 4px;
    cursor: pointer;
    transition: background 0.15s ease, color 0.15s ease;
  }
  .yt-podcast-preset-btn:hover {
    color: #f1f5f9;
    background: rgba(255, 255, 255, 0.08);
  }
  .yt-podcast-preset-btn.active,
  .yt-podcast-preset-btn[aria-pressed="true"] {
    background: var(--md-sys-color-primary, #38bdf8);
    color: #0f172a;
    font-weight: 700;
  }
  .yt-podcast-preset-btn {
    white-space: nowrap;
    text-align: center;
  }
  .yt-win-compact .yt-podcast-waveform-presets {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: 100%;
    box-sizing: border-box;
  }
  @media (max-width: 520px) {
    .yt-podcast-waveform-presets {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      width: 100%;
      box-sizing: border-box;
    }
    .yt-podcast-preset-btn {
      padding: 4px 8px;
      font-size: 11px;
    }
  }
  .yt-podcast-waveform-channels {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .yt-podcast-speaker-channel {
    display: grid;
    grid-template-columns: 80px 1fr;
    align-items: center;
    gap: 8px;
    background: rgba(0, 0, 0, 0.22);
    border-radius: 6px;
    padding: 4px 8px;
    transition: background 0.15s ease;
  }
  .yt-podcast-speaker-channel.yt-channel-speaking {
    background: rgba(56, 189, 248, 0.12);
  }
  .yt-podcast-channel-name {
    font-size: 11px;
    font-weight: 700;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .yt-podcast-channel-role {
    display: none;
  }
  .yt-speaker-waveform-canvas {
    width: 100%;
    max-width: 320px;
    height: 24px;
    border-radius: 4px;
    background: rgba(0, 0, 0, 0.35);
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
  .yt-podcast-export-bar {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-left: auto;
  }
  .yt-podcast-export-btn {
    padding: 4px 8px;
    font-size: 11px;
    font-weight: 600;
    border-radius: 7px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.06);
    color: #e2e8f0;
    cursor: pointer;
    transition: background 0.15s ease, border-color 0.15s ease;
  }
  .yt-podcast-export-btn:hover {
    background: rgba(255, 255, 255, 0.14);
    border-color: var(--yt-accent-border, rgba(56, 189, 248, 0.5));
  }
