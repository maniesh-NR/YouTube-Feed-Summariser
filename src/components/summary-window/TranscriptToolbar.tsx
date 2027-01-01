import { Show, type Accessor, type Component } from 'solid-js';
import {
  AlignJustify,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Search,
  X
} from 'lucide-solid';
import { TranscriptFollowAlongControls } from './TranscriptFollowAlongControls';

export interface TranscriptToolbarProps {
  query: string;
  transcriptSearchQuery: string;
  totalMatches: number;
  curActive: number;
  statsLabel: string;
  jumpInput: Accessor<string>;
  onChangeJumpInput: (val: string) => void;
  onJumpToTimecode: (e: Event) => void;
  transcriptFilterOnly: boolean;
  hidePromos: boolean;
  sponsorCount: number;
  compactDensity: boolean;
  fontSize?: number;
  fontSizeChanging?: boolean;
  fontSizeDir?: 'dec' | 'inc' | null;
  onStepFontSize?: (delta: number) => void;
  followAlong: boolean;
  showSyncCue: boolean;
  pausedByScroll: boolean;
  activeCueTs: string;
  simPlaybackPlaying?: boolean;
  hasPlaybackToggle: boolean;
  playbackSpeed?: number;
  onSelectPlaybackSpeed?: (speed: number) => void;
  onChangeTranscriptSearch: (q: string) => void;
  onSetActiveMatchIndex: (idx: number) => void;
  onJumpMatch: (delta: number) => void;
  onChangeTranscriptFilterOnly: (checked: boolean) => void;
  onToggleHideSponsors: () => void;
  onToggleCompactDensity: () => void;
  onToggleSimPlayback?: () => void;
  onToggleFollowAlong: () => void;
  onSyncToActiveCue: () => void;
  hasFilteredCopy?: boolean;
  filteredLineCount?: number;
  onCopyTranscript: () => void;
  onCopyFilteredTranscript?: () => void;
  onExportSrt: () => void;
  onExportVtt: () => void;
}

export const TranscriptToolbar: Component<TranscriptToolbarProps> = (props) => {
  return (
    <div class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-2.5 flex flex-wrap items-center gap-2 text-xs">
      <div class="relative flex-1 min-w-[160px] flex items-center">
        <Search class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] absolute left-3" />
        <input
          type="text"
          value={props.transcriptSearchQuery}
          onInput={(e) => {
            props.onChangeTranscriptSearch(e.currentTarget.value);
            props.onSetActiveMatchIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              props.onJumpMatch(e.shiftKey ? -1 : 1);
            } else if (e.key === 'Escape' && props.transcriptSearchQuery) {
              e.preventDefault();
              e.stopPropagation();
              props.onChangeTranscriptSearch('');
              props.onSetActiveMatchIndex(0);
            }
          }}
          placeholder="Search transcript (press Enter for next)..."
          class="w-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-full pl-8 pr-7 py-1 text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)] yt-transcript-search-input"
        />
        {props.query && (
          <button
            type="button"
            data-testid="transcript-search-clear-btn"
            aria-keyshortcuts="Escape"
            onClick={() => {
              props.onChangeTranscriptSearch('');
              props.onSetActiveMatchIndex(0);
            }}
            class="absolute right-2.5 text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer"
            title="Clear search (Esc)"
            aria-label="Clear transcript search"
          >
            <X class="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div class="flex items-center gap-1.5 text-[var(--md-sys-color-on-surface-variant)] font-mono tabular-nums text-[11px] px-1">
        {props.query ? (
          props.totalMatches > 0 ? (
            <span class="text-[var(--md-sys-color-on-surface)] font-medium">
              {props.curActive + 1} of {props.totalMatches}
            </span>
          ) : (
            <span>0 matches</span>
          )
        ) : (
          <span>Search keywords</span>
        )}
      </div>

      <span
        data-testid="transcript-stats-badge"
        title="Estimated word count and reading time for the currently visible transcript lines (200 wpm)"
        class="yt-transcript-stats-badge inline-flex items-center px-2 py-0.5 rounded-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] text-[11px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)] whitespace-nowrap"
      >
        {props.statsLabel}
      </span>

      <form
        onSubmit={props.onJumpToTimecode}
        data-testid="transcript-jump-form"
        class="yt-transcript-jump-form inline-flex items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] pl-2 pr-1 py-0.5 focus-within:border-[var(--md-sys-color-primary)]"
      >
        <input
          type="text"
          value={props.jumpInput()}
          onInput={(e) => props.onChangeJumpInput(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              props.onChangeJumpInput('');
              e.currentTarget.blur();
            }
          }}
          data-testid="transcript-jump-input"
          placeholder="1:20"
          aria-label="Jump to timecode"
          title="Jump to timecode (e.g. 1:20, 1:05:30, or 90)"
          class="yt-transcript-jump-input w-12 bg-transparent text-[11px] font-mono tabular-nums text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/70 focus:outline-none"
        />
        <button
          type="submit"
          data-testid="transcript-jump-btn"
          title="Jump to entered timecode"
          class="yt-transcript-jump-btn px-2 py-0.5 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] text-[10px] font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap"
        >
          Go
        </button>
      </form>

      <div
        class="yt-transcript-speed-group inline-flex items-center rounded-md bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] overflow-hidden"
        role="group"
        aria-label="Transcript playback speed presets"
      >
        {[1, 1.25, 1.5, 2].map((spd) => {
          const isActive = () => Math.abs((props.playbackSpeed ?? 1) - spd) < 0.01;
          return (
            <button
              type="button"
              data-testid={`transcript-speed-${spd}x`}
              data-speed={String(spd)}
              aria-pressed={isActive()}
              aria-label={`${spd}x speed`}
              title={`Set playback speed to ${spd}x`}
              onClick={() => props.onSelectPlaybackSpeed?.(spd)}
              class={`yt-transcript-speed-btn px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer select-none border-r last:border-r-0 border-[var(--md-sys-color-outline-variant)]/60 ${
                isActive()
                  ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] font-semibold active'
                  : 'text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              {spd}x
            </button>
          );
        })}
      </div>

      <div class="flex items-center gap-0.5 border-l border-[var(--md-sys-color-outline-variant)] pl-2">
        <button
          type="button"
          onClick={() => props.onJumpMatch(-1)}
          disabled={props.totalMatches === 0}
          class="p-1 rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] disabled:opacity-30 cursor-pointer"
          title="Previous match (Shift+Enter)"
          aria-label="Previous match"
        >
          <ChevronUp class="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => props.onJumpMatch(1)}
          disabled={props.totalMatches === 0}
          class="p-1 rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] disabled:opacity-30 cursor-pointer"
          title="Next match (Enter)"
          aria-label="Next match"
        >
          <ChevronDown class="w-3.5 h-3.5" />
        </button>
      </div>

      <label class="flex items-center gap-1.5 text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer border-l border-[var(--md-sys-color-outline-variant)] pl-2 select-none">
        <input
          type="checkbox"
          checked={props.transcriptFilterOnly}
          onChange={(e) => props.onChangeTranscriptFilterOnly(e.currentTarget.checked)}
          class="rounded accent-[var(--md-sys-color-primary)] focus:ring-0"
        />
        <span class="text-[11px]">Filter lines</span>
      </label>

      <button
        type="button"
        role="switch"
        aria-checked={props.hidePromos}
        aria-label="Automatically hide sponsor segments and promo lines"
        onClick={props.onToggleHideSponsors}
        data-testid="transcript-hide-sponsors-btn"
        title={
          props.hidePromos
            ? 'Auto-hiding sponsor segments and promo lines (saved across videos; applies to Copy, SRT, and VTT)'
            : 'Automatically hide detected sponsor segments and promo lines (saved across videos)'
        }
        class={`yt-transcript-hide-sponsors-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium transition-colors cursor-pointer select-none ${
          props.hidePromos
            ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40 active'
            : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
        }`}
      >
        <span
          aria-hidden="true"
          class={`yt-transcript-switch-track relative inline-flex h-3.5 w-6 shrink-0 items-center rounded-full transition-colors ${
            props.hidePromos
              ? 'bg-[var(--md-sys-color-primary)]'
              : 'bg-[var(--md-sys-color-outline)]/60'
          }`}
        >
          <span
            class={`yt-transcript-switch-thumb inline-block h-2.5 w-2.5 rounded-full bg-[var(--md-sys-color-surface)] shadow-xs transition-transform ${
              props.hidePromos ? 'translate-x-3' : 'translate-x-0.5'
            }`}
          />
        </span>
        <span class="yt-transcript-hide-sponsors-label">
          {props.hidePromos
            ? props.sponsorCount > 0
              ? `Promos hidden (${props.sponsorCount})`
              : 'Promos hidden'
            : props.sponsorCount > 0
            ? `Hide promos (${props.sponsorCount})`
            : 'Hide promos'}
        </span>
      </button>

      <button
        type="button"
        data-testid="transcript-density-toggle"
        data-density={props.compactDensity ? 'compact' : 'comfortable'}
        aria-pressed={props.compactDensity}
        aria-label="Toggle transcript compact or comfortable line spacing"
        title={
          props.compactDensity
            ? 'Line spacing: Compact (click for Comfortable)'
            : 'Line spacing: Comfortable (click for Compact)'
        }
        onClick={props.onToggleCompactDensity}
        class={`yt-transcript-density-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
          props.compactDensity
            ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40 active'
            : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
        }`}
      >
        <AlignJustify class="w-3 h-3" />
        <span>{props.compactDensity ? 'Spacing: Compact' : 'Spacing: Comfort'}</span>
      </button>

      <div
        class="yt-transcript-font-group inline-flex items-center rounded-lg overflow-hidden"
        role="group"
        aria-label="Transcript font size"
        data-contrast="high"
        data-changing={props.fontSizeChanging ? 'true' : 'false'}
        data-last-dir={props.fontSizeDir || undefined}
      >
        <button
          type="button"
          data-testid="transcript-font-dec"
          aria-label="Decrease transcript font size"
          title={(props.fontSize ?? 12) <= 11 ? 'Minimum font size reached (11px)' : 'Decrease transcript font size (A- or - key; 0 resets)'}
          disabled={(props.fontSize ?? 12) <= 11}
          onClick={() => props.onStepFontSize?.(-1)}
          class="yt-transcript-font-btn yt-transcript-font-dec-btn px-2 py-1 text-[11px] font-bold disabled:cursor-not-allowed cursor-pointer border-r border-[var(--md-sys-color-outline)]/60"
        >A-</button>
        <div
          class="yt-transcript-font-readout inline-flex flex-col items-center justify-center gap-0.5 px-2 py-0.5 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] select-none"
          data-changing={props.fontSizeChanging ? 'true' : 'false'}
        >
          <span
            data-testid="transcript-font-size-label"
            aria-live="polite"
            class="yt-transcript-font-size-label text-[10px] font-mono font-bold tabular-nums leading-none"
          >{props.fontSize ?? 12}px</span>
          <span class="yt-transcript-font-scale inline-flex items-end gap-[2px] h-[7px]" data-testid="transcript-font-scale" data-step={String(Math.max(1, [11, 12, 13, 14, 16].indexOf(props.fontSize ?? 12) + 1))} role="meter" aria-label="Transcript text size scale" aria-valuemin={11} aria-valuemax={16} aria-valuenow={props.fontSize ?? 12}>
            {[11, 12, 13, 14, 16].map((step, i) => <span class={`yt-transcript-font-scale-dot ${step <= (props.fontSize ?? 12) ? 'filled' : ''} ${step === (props.fontSize ?? 12) ? 'current' : ''}`} style={{ height: `${3 + i}px` }} />)}
          </span>
        </div>
        <button
          type="button"
          data-testid="transcript-font-inc"
          aria-label="Increase transcript font size"
          title={(props.fontSize ?? 12) >= 16 ? 'Maximum font size reached (16px)' : 'Increase transcript font size (A+ or + key; 0 resets)'}
          disabled={(props.fontSize ?? 12) >= 16}
          onClick={() => props.onStepFontSize?.(1)}
          class="yt-transcript-font-btn yt-transcript-font-inc-btn px-2 py-1 text-[11px] font-bold disabled:cursor-not-allowed cursor-pointer border-l border-[var(--md-sys-color-outline)]/60"
        >A+</button>
      </div>

      <TranscriptFollowAlongControls
        hasPlaybackToggle={props.hasPlaybackToggle}
        simPlaybackPlaying={props.simPlaybackPlaying}
        followAlong={props.followAlong}
        showSyncCue={props.showSyncCue}
        pausedByScroll={props.pausedByScroll}
        activeCueTs={props.activeCueTs}
        onToggleSimPlayback={props.onToggleSimPlayback}
        onToggleFollowAlong={props.onToggleFollowAlong}
        onSyncToActiveCue={props.onSyncToActiveCue}
      />

      <button
        type="button"
        onClick={props.onCopyTranscript}
        class="yt-transcript-copy-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] text-[11px] font-medium transition-colors cursor-pointer"
        title="Copy full transcript to clipboard"
        aria-label="Copy transcript to clipboard"
      >
        <Copy class="w-3 h-3" />
        <span>Copy</span>
      </button>

      <Show when={props.hasFilteredCopy && props.onCopyFilteredTranscript}>
        <button
          type="button"
          data-testid="transcript-copy-filtered-btn"
          disabled={(props.filteredLineCount ?? 0) === 0}
          onClick={() => props.onCopyFilteredTranscript?.()}
          class="yt-transcript-copy-filtered-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--md-sys-color-primary)]/40 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
          title={`Copy ${props.filteredLineCount ?? 0} filtered transcript line${(props.filteredLineCount ?? 0) === 1 ? '' : 's'} to clipboard`}
          aria-label={`Copy ${props.filteredLineCount ?? 0} filtered transcript lines to clipboard`}
        >
          <Copy class="w-3 h-3" />
          <span>{`Copy filtered (${props.filteredLineCount ?? 0})`}</span>
        </button>
      </Show>

      <button
        type="button"
        onClick={props.onExportSrt}
        class="yt-transcript-export-srt-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] text-[11px] font-medium transition-colors cursor-pointer"
        title="Export transcript as SRT subtitles"
        aria-label="Export transcript as SRT subtitles"
      >
        <Download class="w-3 h-3" />
        <span>SRT</span>
      </button>

      <button
        type="button"
        onClick={props.onExportVtt}
        class="yt-transcript-export-vtt-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] text-[11px] font-medium transition-colors cursor-pointer"
        title="Export transcript as WebVTT subtitles"
        aria-label="Export transcript as WebVTT subtitles"
      >
        <Download class="w-3 h-3" />
        <span>VTT</span>
      </button>
    </div>
  );
};
