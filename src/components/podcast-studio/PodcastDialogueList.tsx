import { For, Show, type Component } from 'solid-js';
import { Clock, Search, X } from 'lucide-solid';
import {
  formatMathSymbolsInText,
  formatSecondsToTimestamp,
  type PodcastEpisode,
  type PodcastTurnFilterResult
} from '../../utils/userscript-helpers';

interface PodcastDialogueListProps {
  episode: PodcastEpisode;
  safeIdx: number;
  turnSearchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  speakerFilter: string;
  onChangeSpeakerFilter: (speaker: string) => void;
  uniqueSpeakers: string[];
  hasUserQuestions: boolean;
  filteredTurns: PodcastTurnFilterResult;
  onPlayFromTurn: (idx: number) => void;
  onSeekTimestamp: (tsStr: string, seconds: number) => void;
}

export const PodcastDialogueList: Component<PodcastDialogueListProps> = (props) => {
  return (
    <>
      {/* Dialogue Turn Search & Speaker Filter Bar */}
      <div
        class="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl px-2.5 py-2 flex flex-wrap items-center gap-2 min-w-0 yt-podcast-search-bar"
        role="search"
        aria-label="Search podcast script"
      >
        <div class="relative flex-1 min-w-[150px] flex items-center">
          <Search class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] absolute left-2.5 pointer-events-none" />
          <input
            type="search"
            value={props.turnSearchQuery}
            onInput={(e) => props.onChangeSearchQuery(e.currentTarget.value)}
            placeholder="Search dialogue turns, topics, or timestamps..."
            aria-label="Search podcast dialogue turns"
            class="w-full bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-full pl-8 pr-7 py-1 text-[11.5px] text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)] yt-podcast-search-input"
          />
          <Show when={props.turnSearchQuery}>
            <button
              type="button"
              onClick={() => props.onChangeSearchQuery('')}
              aria-label="Clear dialogue search"
              class="absolute right-2 p-0.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] cursor-pointer yt-podcast-search-clear"
            >
              <X class="w-3 h-3" />
            </button>
          </Show>
        </div>

        <select
          aria-label="Filter dialogue by speaker"
          value={props.speakerFilter}
          onChange={(e) => props.onChangeSpeakerFilter(e.currentTarget.value)}
          class="m3-select bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2.5 py-1 text-[11px] focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] cursor-pointer yt-podcast-speaker-filter"
        >
          <option value="all" class="bg-[var(--md-sys-color-surface-container-high)]">All speakers</option>
          <For each={props.uniqueSpeakers}>
            {(name) => (
              <option value={name} class="bg-[var(--md-sys-color-surface-container-high)]">
                {name}
              </option>
            )}
          </For>
          <Show when={props.hasUserQuestions}>
            <option value="__user__" class="bg-[var(--md-sys-color-surface-container-high)]">
              Listener Q&amp;A only
            </option>
          </Show>
        </select>

        <span
          aria-live="polite"
          class="text-[10.5px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)] px-1 yt-podcast-search-count"
        >
          {props.filteredTurns.hasActiveFilter
            ? `${props.filteredTurns.matchCount} of ${props.filteredTurns.totalCount} turns`
            : `${props.filteredTurns.totalCount} turns`}
        </span>
      </div>

      {/* Multi-Host Dialogue Timeline */}
      <div class="space-y-2 yt-podcast-dialogue-list">
        <Show
          when={props.filteredTurns.matches.length > 0}
          fallback={
            <div class="bg-[var(--md-sys-color-surface-container-low)] border border-dashed border-[var(--md-sys-color-outline-variant)] rounded-2xl p-4 text-center space-y-2 yt-podcast-search-empty">
              <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                No podcast turns match your current search or speaker filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  props.onChangeSearchQuery('');
                  props.onChangeSpeakerFilter('all');
                }}
                class="px-3 py-1 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] text-[11px] font-medium cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          }
        >
          <For each={props.filteredTurns.matches}>
            {(entry) => {
              const turn = () => entry.turn;
              const origIdx = () => entry.index;
              const matchedHost = () =>
                props.episode.hosts.find(
                  (h) => h.name.toLowerCase() === turn().speaker.toLowerCase()
                );
              const accent = () =>
                turn().isUser
                  ? 'var(--md-sys-color-primary)'
                  : matchedHost()?.color || 'var(--md-sys-color-tertiary)';
              const isCurrent = () => origIdx() === props.safeIdx;
              return (
                <div
                  role="button"
                  tabindex={0}
                  aria-current={isCurrent() ? 'true' : undefined}
                  aria-label={`Turn ${origIdx() + 1} by ${turn().speaker} (${turn().isVoiceInput ? 'Voice Interruption' : turn().role}). Press Enter to play from here.`}
                  data-turn-idx={origIdx()}
                  onClick={() => props.onPlayFromTurn(origIdx())}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      props.onPlayFromTurn(origIdx());
                    }
                  }}
                  class={`rounded-2xl p-3 border text-xs transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] yt-podcast-turn ${
                    turn().isUser
                      ? 'bg-[var(--md-sys-color-primary-container)]/50 border-[var(--md-sys-color-primary)]/40 yt-podcast-turn-user'
                      : turn().isResponse
                      ? 'bg-[var(--md-sys-color-tertiary-container)]/50 border-[var(--md-sys-color-tertiary)]/40 yt-podcast-turn-reply'
                      : isCurrent()
                      ? 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-primary)] shadow-xs'
                      : 'bg-[var(--md-sys-color-surface-container-low)] border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-outline)]'
                  } ${isCurrent() ? 'active' : ''}`}
                >
                  <div class="flex flex-wrap items-center justify-between gap-2 mb-1 yt-podcast-turn-head">
                    <div class="flex items-center gap-2 min-w-0">
                      <span
                        style={{ color: accent() }}
                        class="font-semibold text-xs yt-podcast-turn-speaker"
                      >
                        {turn().speaker}
                      </span>
                      <span class="text-[10px] px-2 py-0.5 rounded-full bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] yt-podcast-turn-role">
                        {turn().isVoiceInput ? 'Voice Interruption' : turn().role}
                      </span>
                    </div>
                    <Show
                      when={
                        typeof turn().timestampSec === 'number' &&
                        Number.isFinite(turn().timestampSec)
                      }
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const sec = turn().timestampSec!;
                          const tsStr = `[${formatSecondsToTimestamp(sec)}]`;
                          props.onSeekTimestamp(tsStr, sec);
                        }}
                        class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--md-sys-color-primary-container)] hover:opacity-90 text-[var(--md-sys-color-on-primary-container)] border border-[var(--md-sys-color-primary)]/30 font-mono text-[10px] tabular-nums cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] yt-podcast-ts-jump"
                        title={`Jump player to ${formatSecondsToTimestamp(turn().timestampSec!)}`}
                      >
                        <Clock class="w-2.5 h-2.5" />
                        <span>{formatSecondsToTimestamp(turn().timestampSec!)}</span>
                      </button>
                    </Show>
                  </div>
                  <div class="text-[var(--md-sys-color-on-surface)] leading-relaxed yt-podcast-turn-text">
                    {formatMathSymbolsInText(turn().text)}
                  </div>
                </div>
              );
            }}
          </For>
        </Show>
      </div>
    </>
  );
};
