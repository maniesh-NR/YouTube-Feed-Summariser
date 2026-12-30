import { Check, Copy } from 'lucide-solid';
import type { AppThemeMode } from '../../utils/userscript-helpers';
import { ThemeBanner } from './ThemeBanner';

export function CodeTabPanel(props: {
  copied: boolean;
  onCopyUserscript: () => void;
  appThemeMode: AppThemeMode;
  onSetAppThemeMode: (mode: AppThemeMode) => void;
}) {
  return (
    <div class="p-6 sm:p-8 max-w-5xl mx-auto space-y-6">
      <ThemeBanner appThemeMode={props.appThemeMode} onSetAppThemeMode={props.onSetAppThemeMode} />

      <div class="flex flex-wrap items-center justify-between gap-4 bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-[24px] p-5">
        <div>
          <h2 class="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
            youtube-feed-summariser.user.js (v2.13.0)
          </h2>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
            Production Tampermonkey script &middot; Compliant with YouTube Trusted Types and Shadow DOM isolation.
          </p>
        </div>

        <button
          type="button"
          onClick={() => props.onCopyUserscript()}
          class="flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full bg-[var(--md-sys-color-primary)] hover:opacity-90 text-[var(--md-sys-color-on-primary)] transition-opacity shadow-xs cursor-pointer"
        >
          {props.copied ? <Check class="w-4 h-4" /> : <Copy class="w-4 h-4" />}
          {props.copied ? 'Copied Full Script!' : 'Copy to Clipboard'}
        </button>
      </div>

      <div class="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[24px] overflow-hidden font-mono text-xs">
        <div class="bg-[var(--md-sys-color-surface-container)] px-4 py-2.5 border-b border-[var(--md-sys-color-outline-variant)] flex items-center justify-between text-[var(--md-sys-color-on-surface-variant)]">
          <span class="text-[var(--md-sys-color-on-surface)] font-sans font-medium">Installation Instructions</span>
          <span class="text-[11px] font-mono">Tampermonkey / Violentmonkey</span>
        </div>
        <div class="p-5 space-y-3 text-[var(--md-sys-color-on-surface)] font-sans text-xs border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]">
          <p>
            1. Open Tampermonkey dashboard &rarr; click <strong>&ldquo;Create a new script&rdquo;</strong> (or open your existing YouTube Feed Summariser script).
          </p>
          <p>
            2. Select all and <strong>paste this file over the old script</strong> (it preserves stored API keys, options, channel title rules, persona preset, and cached summaries because the <code class="text-[var(--md-sys-color-primary)]">@namespace</code> and <code class="text-[var(--md-sys-color-primary)]">@name</code> match exactly).
          </p>
          <p>
            3. Save (<kbd class="px-1.5 py-0.5 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded text-[11px]">Ctrl+S</kbd> / <kbd class="px-1.5 py-0.5 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded text-[11px]">Cmd+S</kbd>) and reload YouTube.
          </p>
        </div>

        <div class="p-4 max-h-[500px] overflow-y-auto text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
          <pre class="text-[11px] text-[var(--md-sys-color-on-surface)]">
{`// ==UserScript==
// @name         YouTube Feed Summariser (Gemini)
// @namespace    local.yt-feed-summariser
// @version      2.13.0
// @description  Adds dockable Gemini video summaries, transcripts, alternative descriptive thumbnail titles, and global TTS keyboard shortcuts to YouTube feeds without opening videos.
// @match        https://www.youtube.com/*
// @noframes
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_listValues
// @grant        GM_addValueChangeListener
// @grant        GM_registerMenuCommand
// @grant        GM_addStyle
// @grant        GM_setClipboard
// @connect      generativelanguage.googleapis.com
// @connect      commons.wikimedia.org
// ==/UserScript==

// [Delivered in full at /youtube-feed-summariser.user.js in workspace]`}
          </pre>
        </div>
      </div>
    </div>
  );
}
