import { createEffect, For, Show, type Component } from 'solid-js';
import { Clock } from 'lucide-solid';
import {
  formatMathSymbolsInText,
  formatSecondsToTimestamp,
  splitPodcastTextByQuery,
  type PodcastCategoryCountOption,
  type PodcastEpisode,
  type PodcastTopicOption,
  type PodcastTurnCategory,
  type PodcastTurnFilterResult,
  type PodcastTurnSortOrder
} from '../../utils/userscript-helpers';
import { PodcastFilterBar } from './PodcastFilterBar';
import { PodcastEmptySearchState, scrollActivePodcastMatchIntoView } from './PodcastEmptySearchState';

const HighlightedText: Component<{ text: string; query: string }> = (props) => (
  <For each={splitPodcastTextByQuery(props.text, props.query)}>
    {(seg) =>
      seg.match ? (
        <mark
          data-testid="podcast-search-highlight"
          class="yt-podcast-search-mark bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] rounded-xs px-0.5 font-semibold"
        >
          {seg.text}
        </mark>
      ) : (
        <>{seg.text}</>
      )
    }
  </For>
);

interface PodcastDialogueListProps {
  episode: PodcastEpisode;
  safeIdx: number;
  turnSearchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  activeSearchMatchIdx: number;
  onStepSearchMatch: (delta: number) => void;
  categoryFilter: PodcastTurnCategory;
  onChangeCategoryFilter: (category: PodcastTurnCategory) => void;
  categoryCounts: PodcastCategoryCountOption[];
  speakerFilter: string;
  onChangeSpeakerFilter: (speaker: string) => void;
  topicFilter: string;
  onChangeTopicFilter: (topic: string) => void;
  sortBy: PodcastTurnSortOrder;
  onChangeSortBy: (sort: PodcastTurnSortOrder) => void;
  uniqueSpeakers: string[];
  availableTopics: PodcastTopicOption[];
  hasUserQuestions: boolean;
  filteredTurns: PodcastTurnFilterResult;
  onPlayFromTurn: (idx: number) => void;
  onSeekTimestamp: (tsStr: string, seconds: number) => void;
}

export const PodcastDialogueList: Component<PodcastDialogueListProps> = (props) => {
  const handleResetAll = () => {
    props.onChangeSearchQuery('');
    props.onChangeCategoryFilter('all');
    props.onChangeSpeakerFilter('all');
    props.onChangeTopicFilter('all');
    props.onChangeSortBy('chronological');
  };
  const hasQuery = () => Boolean(props.turnSearchQuery.trim());
  let listRef: HTMLDivElement | undefined;

  createEffect(() => {
    const query = props.turnSearchQuery.trim();
    const activeIdx = props.activeSearchMatchIdx;
    const matchCount = props.filteredTurns.matchCount;
    if (!query || matchCount <= 0 || !listRef) return;
    void activeIdx;
    scrollActivePodcastMatchIntoView(listRef);
  });

  return (
    <>
      <PodcastFilterBar
        turnSearchQuery={props.turnSearchQuery}
        onChangeSearchQuery={props.onChangeSearchQuery}
        activeSearchMatchIdx={props.activeSearchMatchIdx}
        onStepSearchMatch={props.onStepSearchMatch}
        categoryFilter={props.categoryFilter}
        onChangeCategoryFilter={props.onChangeCategoryFilter}
        categoryCounts={props.categoryCounts}
        speakerFilter={props.speakerFilter}
        onChangeSpeakerFilter={props.onChangeSpeakerFilter}
        topicFilter={props.topicFilter}
        onChangeTopicFilter={props.onChangeTopicFilter}
        sortBy={props.sortBy}
        onChangeSortBy={props.onChangeSortBy}
        uniqueSpeakers={props.uniqueSpeakers}
        availableTopics={props.availableTopics}
        hasUserQuestions={props.hasUserQuestions}
        filteredTurns={props.filteredTurns}
        onResetAll={handleResetAll}
      />

      {/* Multi-Host Dialogue Timeline */}
      <div ref={(el) => { listRef = el; }} class="space-y-2 yt-podcast-dialogue-list">
        <Show
          when={props.filteredTurns.matches.length > 0}
          fallback={<PodcastEmptySearchState onReset={handleResetAll} />}
        >
          <For each={props.filteredTurns.matches}>
            {(entry, matchPos) => {
              const turn = () => entry.turn;
              const origIdx = () => entry.index;
              const matchedHost = () =>
                props.episode.hosts.find((h) => h.name.toLowerCase() === turn().speaker.toLowerCase());
              const accent = () =>
                turn().isUser ? 'var(--md-sys-color-primary)' : matchedHost()?.color || 'var(--md-sys-color-tertiary)';
              const isCurrent = () => origIdx() === props.safeIdx;
              const isActiveMatch = () =>
                hasQuery() && matchPos() === props.activeSearchMatchIdx % props.filteredTurns.matchCount;
              const isSpeakerFiltered = () =>
                turn().isUser
                  ? props.speakerFilter === '__user__'
                  : props.speakerFilter.toLowerCase() === turn().speaker.toLowerCase();
              return (
                <div
                  role="button"
                  tabindex={0}
                  aria-current={isCurrent() ? 'true' : undefined}
                  aria-label={`Turn ${origIdx() + 1} by ${turn().speaker} (${turn().isVoiceInput ? 'Voice Interruption' : turn().role}). Press Enter to play from here.`}
                  data-turn-idx={origIdx()}
                  data-topic={entry.topic ? entry.topic.toLowerCase() : undefined}
                  data-active-match={isActiveMatch() ? 'true' : undefined}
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
                  } ${isCurrent() ? 'active' : ''} ${isActiveMatch() ? 'yt-podcast-search-active-match ring-2 ring-[var(--md-sys-color-warning)]' : ''}`}
                >
                  <div class="flex flex-wrap items-center justify-between gap-2 mb-1 yt-podcast-turn-head">
                    <div class="flex flex-wrap items-center gap-2 min-w-0">
                      <button
                        type="button"
                        aria-pressed={isSpeakerFiltered()}
                        title={isSpeakerFiltered() ? 'Clear speaker filter' : `Filter dialogue to ${turn().speaker}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          const target = turn().isUser ? '__user__' : turn().speaker;
                          props.onChangeSpeakerFilter(isSpeakerFiltered() ? 'all' : target);
                        }}
                        style={{ color: accent() }}
                        class={`font-semibold text-xs rounded-md px-1 -mx-1 hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] yt-podcast-turn-speaker yt-podcast-speaker-quick-btn ${isSpeakerFiltered() ? 'underline decoration-2' : ''}`}
                      >
                        <HighlightedText text={turn().speaker} query={props.turnSearchQuery} />
                      </button>
                      <span class="text-[10px] px-2 py-0.5 rounded-full bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] yt-podcast-turn-role">
                        <HighlightedText text={turn().isVoiceInput ? 'Voice Interruption' : turn().role} query={props.turnSearchQuery} />
                      </span>
                      <Show when={entry.topic}>
                        <span class="text-[10px] px-2 py-0.5 rounded-full bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-medium yt-podcast-turn-topic">
                          <HighlightedText text={entry.topic} query={props.turnSearchQuery} />
                        </span>
                      </Show>
                    </div>
                    <Show when={typeof turn().timestampSec === 'number' && Number.isFinite(turn().timestampSec)}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const sec = turn().timestampSec!;
                          props.onSeekTimestamp(`[${formatSecondsToTimestamp(sec)}]`, sec);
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
                    <HighlightedText text={formatMathSymbolsInText(turn().text)} query={props.turnSearchQuery} />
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
