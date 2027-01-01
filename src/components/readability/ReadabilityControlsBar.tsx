import { For, Show, type Component } from 'solid-js';
import { Copy, Download, FileCode, Printer, RefreshCw, X } from 'lucide-solid';
import {
  READABILITY_THEMES,
  type ReadabilityThemeClasses,
  type ReadabilityThemeId
} from './readability-theme';

export interface ReadabilityControlsBarProps {
  theme: ReadabilityThemeId;
  themeClasses: ReadabilityThemeClasses;
  font: 'serif' | 'sans';
  fontSize: number;
  syncYouTubeTheme: boolean;
  simulatedYouTubeTheme: 'dark' | 'light';
  words: number;
  mins: number;
  progressPct?: number;
  hasCopyMarkdown: boolean;
  onExit: () => void;
  onToggleSyncYouTubeTheme: () => void;
  onSelectTheme: (theme: ReadabilityThemeId) => void;
  onToggleFont: () => void;
  onChangeFontSize: (delta: number) => void;
  onExportTxt: () => void;
  onExportPdf: () => void;
  onExportJson: () => void;
  onExportMarkdown: () => void;
  onCopyMarkdown?: () => void;
}

export const ReadabilityControlsBar: Component<ReadabilityControlsBarProps> = (props) => {
  const c = () => props.themeClasses;

  return (
    <div
      class={`sticky top-0 z-20 flex items-center gap-2 px-6 py-2.5 backdrop-blur-md border-b flex-wrap text-xs yt-readability-bar ${c().barBg}`}
    >
      <button
        type="button"
        onClick={() => props.onExit()}
        class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-error-container)] hover:opacity-90 text-[var(--md-sys-color-on-error-container)] border border-[var(--md-sys-color-error)]/30 font-medium transition-opacity yt-readability-exit-btn cursor-pointer"
      >
        <X class="w-3.5 h-3.5" />
        <span>Exit Reader</span>
      </button>
      <div class={`w-px h-4 mx-1 border-l ${c().borderColor} yt-readability-divider`} />

      <button
        type="button"
        onClick={() => props.onToggleSyncYouTubeTheme()}
        class={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all border yt-readability-btn yt-readability-sync-theme-btn cursor-pointer ${
          props.syncYouTubeTheme ? `${c().activeTabCls} border-transparent active` : c().controlCls
        }`}
        title={
          props.syncYouTubeTheme
            ? `YouTube Theme Sync: ON (Detected: ${props.simulatedYouTubeTheme.toUpperCase()} mode — auto-matching YouTube)`
            : "YouTube Theme Sync: OFF (Click to automatically synchronize Reader view with YouTube's Dark/Light mode)"
        }
      >
        <RefreshCw class={`w-3.5 h-3.5 ${props.syncYouTubeTheme ? 'rotate-180' : ''}`} />
        <span class="yt-sync-label">
          {props.syncYouTubeTheme
            ? `Sync YouTube (${props.simulatedYouTubeTheme})`
            : 'Sync YouTube'}
        </span>
      </button>

      <div
        class={`inline-flex items-center border rounded-full overflow-hidden yt-readability-theme-group ${c().controlCls}`}
        title="Select reading theme: System, Light, Sepia, Dark"
      >
        <For each={READABILITY_THEMES}>
          {(t) => (
            <button
              type="button"
              onClick={() => props.onSelectTheme(t.id)}
              class={`px-2.5 py-1 text-xs font-semibold transition-all yt-readability-theme-btn cursor-pointer ${
                props.theme === t.id ? `${c().activeTabCls} active` : c().idleTabCls
              }`}
              data-theme={t.id}
            >
              {t.label}
            </button>
          )}
        </For>
      </div>

      <select
        aria-label="Readability theme"
        value={props.theme}
        onChange={(e) => props.onSelectTheme(e.currentTarget.value as ReadabilityThemeId)}
        class={`m3-select border rounded-full px-2 py-0.5 text-xs hidden yt-readability-theme-select ${c().controlCls}`}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="sepia">Sepia</option>
        <option value="dark">Dark</option>
      </select>

      <div class={`w-px h-4 mx-1 border-l ${c().borderColor} yt-readability-divider`} />

      <button
        type="button"
        onClick={() => props.onToggleFont()}
        class={`px-3 py-1 rounded-full border text-xs font-medium transition-colors yt-readability-font-btn cursor-pointer ${c().controlCls}`}
      >
        {props.font === 'serif' ? 'Serif font' : 'Sans font'}
      </button>

      <div
        class={`inline-flex items-center border rounded-full overflow-hidden yt-readability-size-group ${c().controlCls}`}
      >
        <button
          type="button"
          onClick={() => props.onChangeFontSize(-1)}
          class={`px-2.5 py-1 text-xs font-bold yt-readability-size-dec cursor-pointer ${c().idleTabCls}`}
          title="Decrease font size"
        >
          A-
        </button>
        <span
          class={`px-2 text-[11px] font-mono tabular-nums border-x yt-readability-size-label ${c().mutedText} ${c().borderColor}`}
        >
          {props.fontSize}px
        </span>
        <button
          type="button"
          onClick={() => props.onChangeFontSize(1)}
          class={`px-2.5 py-1 text-xs font-bold yt-readability-size-inc cursor-pointer ${c().idleTabCls}`}
          title="Increase font size"
        >
          A+
        </button>
      </div>

      <div class="ml-auto flex items-center gap-2.5 flex-wrap">
        <span class={`text-xs yt-readability-stats tabular-nums ${c().mutedText}`}>
          {props.words.toLocaleString()} words · ~{props.mins} min read
        </span>
        <Show when={typeof props.progressPct === 'number'}>
          <span
            data-testid="readability-progress-pct"
            class={`px-2 py-0.5 rounded-full border text-[11px] font-mono tabular-nums yt-readability-progress-pct ${c().controlCls}`}
            title="Reading scroll progress"
          >
            {props.progressPct}% read
          </span>
        </Show>
        <button
          type="button"
          onClick={() => props.onExportTxt()}
          class={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-medium transition-colors yt-readability-export-btn cursor-pointer ${c().controlCls}`}
        >
          <Download class="w-3.5 h-3.5" />
          <span>Export .txt</span>
        </button>
        <button
          type="button"
          onClick={() => props.onExportPdf()}
          class={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-medium transition-colors cursor-pointer ${c().controlCls}`}
        >
          <Printer class="w-3.5 h-3.5" />
          <span>Export PDF</span>
        </button>
        <button
          type="button"
          onClick={() => props.onExportJson()}
          class={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-medium transition-colors yt-readability-export-json-btn cursor-pointer ${c().controlCls}`}
          title="Export transcript summary as JSON (.json) with metadata"
        >
          <FileCode class="w-3.5 h-3.5" />
          <span>Export JSON</span>
        </button>
        <button
          type="button"
          onClick={() => props.onExportMarkdown()}
          class={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-medium transition-colors yt-readability-export-md-btn cursor-pointer ${c().controlCls}`}
          title="Export offline Markdown / Obsidian bundle (.md)"
        >
          <Download class="w-3.5 h-3.5" />
          <span>Export .md</span>
        </button>
        <Show when={props.hasCopyMarkdown}>
          <button
            type="button"
            onClick={() => props.onCopyMarkdown?.()}
            class={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-medium transition-colors yt-readability-copy-md-btn cursor-pointer ${c().controlCls}`}
            title="Copy full Markdown / Obsidian bundle directly to clipboard"
          >
            <Copy class="w-3.5 h-3.5" />
            <span>Copy .md</span>
          </button>
        </Show>
      </div>
    </div>
  );
};
