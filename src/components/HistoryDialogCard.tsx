import { For, Show, onCleanup, type Component } from 'solid-js';
import { ExternalLink, Pin, X } from 'lucide-solid';
import {
  HISTORY_FILTER_TAGS,
  SUMMARY_PERSONA_PRESETS,
  splitTextByHighlightTokens,
  type HistoryTagId
} from '../utils/userscript-helpers';
import { getLocalThumbnailDataUri, type HistoryItem } from './SimulatorTypes';

const HISTORY_TAG_SHORT_LABEL_MAP = new Map<string, string>(
  HISTORY_FILTER_TAGS.map((t) => [t.id, t.shortLabel])
);

export interface HistoryDialogCardEntry {
  item: HistoryItem;
  pinned: boolean;
  tags: HistoryTagId[];
  qaSnippet?: string;
}

export interface HistoryDialogCardProps {
  entry: HistoryDialogCardEntry;
  isSelected: boolean;
  isKeyboardActive: boolean;
  searchQuery?: string;
  safeWatchUrl: (id: string) => string | null;
  onRegisterCardRef: (id: string, el: HTMLDivElement | undefined) => void;
  onToggleSelect: (id: string) => void;
  onReopenSummary: (item: HistoryItem) => void;
  onTogglePin?: (id: string) => void;
  onDelete: (id: string) => void;
}

export const HistoryDialogCard: Component<HistoryDialogCardProps> = (props) => {
  const item = () => props.entry.item as HistoryItem;
  const watchHref = () => props.safeWatchUrl(item().id);
  const personaLabel = () => {
    const p = item().persona;
    return p ? SUMMARY_PERSONA_PRESETS[p]?.shortLabel || p : '';
  };
  const renderHighlighted = (text: string) => {
    const q = props.searchQuery || '';
    const segments = splitTextByHighlightTokens(text, q);
    if (!q.trim() || (segments.length <= 1 && !segments[0]?.match)) return text;
    return (
      <For each={segments}>
        {(seg) =>
          seg.match ? (
            <mark
              data-testid="history-search-highlight"
              class="rounded-sm bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] px-0.5 font-semibold"
            >
              {seg.text}
            </mark>
          ) : (
            <>{seg.text}</>
          )
        }
      </For>
    );
  };

  onCleanup(() => {
    props.onRegisterCardRef(item().id, undefined);
  });

  return (
    <div
      ref={(el) => {
        props.onRegisterCardRef(item().id, el);
      }}
      id={`yt-history-card-${item().id}`}
      data-history-card-id={item().id}
      data-history-pinned={props.entry.pinned ? 'true' : 'false'}
      data-history-keyboard-active={props.isKeyboardActive ? 'true' : 'false'}
      class={`border rounded-2xl p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-3.5 transition-colors yt-history-card ${
        props.isKeyboardActive
          ? 'is-keyboard-active ring-2 ring-[var(--md-sys-color-primary)]/75 border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-secondary-container)]/35'
          : props.entry.pinned
          ? 'bg-[var(--md-sys-color-primary-container)]/15 border-[var(--md-sys-color-primary)]/45 is-pinned'
          : 'bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)]'
      }${props.isKeyboardActive && props.entry.pinned ? ' is-pinned' : ''}`}
    >
      <div class="flex items-center gap-2.5 flex-shrink-0">
        <input
          type="checkbox"
          checked={props.isSelected}
          onChange={() => props.onToggleSelect(item().id)}
          data-testid={`history-select-${item().id}`}
          data-history-select={item().id}
          aria-label={`Select ${item().title}`}
          class="w-4 h-4 accent-[var(--md-sys-color-primary)] rounded cursor-pointer flex-shrink-0 yt-history-select-checkbox"
        />
        <div
          onClick={() => props.onReopenSummary(item())}
          class="w-24 h-14 bg-[var(--md-sys-color-surface-container-highest)] rounded-xl overflow-hidden flex-shrink-0 cursor-pointer relative group yt-history-thumb-wrap"
          title="Click to re-open summary"
        >
          <img
            src={getLocalThumbnailDataUri(item().channel)}
            referrerpolicy="no-referrer"
            alt={item().title}
            class="w-full h-full object-cover group-hover:scale-105 transition-transform yt-history-thumb"
          />
          <span class="absolute bottom-1 right-1 bg-black/80 text-[10px] px-1.5 rounded-full text-white font-mono tabular-nums">
            {item().duration}
          </span>
        </div>
      </div>

      <div class="flex-1 min-w-0 yt-history-info">
        <Show
          when={watchHref()}
          fallback={
            <span
              class="font-medium text-xs text-[var(--md-sys-color-on-surface)] truncate block yt-history-item-title"
              title={item().title}
            >
              {renderHighlighted(item().title)}
            </span>
          }
        >
          {(href) => (
            <a
              href={href()}
              target="_blank"
              rel="noopener noreferrer"
              class="font-medium text-xs text-[var(--md-sys-color-on-surface)] hover:text-[var(--md-sys-color-primary)] truncate block transition-colors yt-history-item-title"
              title={`${item().title} (Open video in new tab)`}
            >
              {renderHighlighted(item().title)}
            </a>
          )}
        </Show>
        <div class="flex items-center gap-2 mt-1 text-[11px] text-[var(--md-sys-color-on-surface-variant)] yt-history-item-meta flex-wrap">
          <Show when={props.entry.pinned}>
            <span
              data-history-pinned-badge={item().id}
              class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] text-[10px] font-semibold yt-history-pinned-badge"
            >
              <Pin class="w-2.5 h-2.5" />
              <span>Pinned</span>
            </span>
          </Show>
          <span class="text-[var(--md-sys-color-primary)] font-semibold uppercase text-[10px] yt-history-badge mode">
            {item().mode}
          </span>
          <span aria-hidden="true">·</span>
          <span class="text-[var(--md-sys-color-tertiary)] font-medium text-[10px] yt-history-badge model">
            {item().model}
          </span>
          <Show when={personaLabel()}>
            <span aria-hidden="true">·</span>
            <span class="text-[10px] font-medium text-[var(--md-sys-color-on-surface-variant)] yt-history-badge persona">
              {personaLabel()}
            </span>
          </Show>
          <span aria-hidden="true">·</span>
          <span>{item().channel}</span>
          <span aria-hidden="true">·</span>
          <span class="text-[var(--md-sys-color-on-surface-variant)] yt-history-date tabular-nums">
            {new Date(item().timestamp).toLocaleDateString()}
          </span>
          <For each={props.entry.tags}>
            {(tagId) => (
              <span
                data-history-card-tag={tagId}
                class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[10px] font-medium text-[var(--md-sys-color-on-surface)] yt-history-trait-badge"
              >
                {HISTORY_TAG_SHORT_LABEL_MAP.get(tagId) || tagId}
              </span>
            )}
          </For>
        </div>
        <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] line-clamp-1 mt-1 yt-history-snippet">
          {renderHighlighted(item().summary.replace(/[#*`]/g, '').slice(0, 140))}...
        </p>
        <Show when={props.entry.qaSnippet}>
          <p class="text-[11px] text-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/40 border border-[var(--md-sys-color-primary)]/25 rounded-md px-2 py-0.5 mt-1 line-clamp-1 yt-history-qa-match">
            Matched in Q&amp;A: {renderHighlighted(props.entry.qaSnippet || '')}
          </p>
        </Show>
      </div>

      <div class="flex items-center justify-end sm:justify-start gap-2 flex-shrink-0 flex-wrap yt-history-actions">
        <button
          type="button"
          data-testid={`history-pin-btn-${item().id}`}
          data-history-pin-btn={item().id}
          aria-pressed={props.entry.pinned}
          onClick={() => props.onTogglePin?.(item().id)}
          class={`p-1.5 rounded-full border transition-colors cursor-pointer yt-history-pin-btn ${
            props.entry.pinned
              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/60'
              : 'border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)]'
          }`}
          title={props.entry.pinned ? 'Unpin from top' : 'Pin to top'}
          aria-label={props.entry.pinned ? `Unpin ${item().title}` : `Pin ${item().title} to top`}
        >
          <Pin class="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => props.onReopenSummary(item())}
          class="px-3.5 py-1.5 rounded-full bg-[var(--md-sys-color-primary)] hover:opacity-90 text-[var(--md-sys-color-on-primary)] font-semibold text-xs transition-opacity yt-history-reopen-btn cursor-pointer"
          title="Re-open summary window"
        >
          Open Summary
        </button>
        <Show when={watchHref()}>
          {(href) => (
            <a
              href={href()}
              target="_blank"
              rel="noopener noreferrer"
              class="px-2.5 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] transition-colors flex items-center gap-1 text-xs yt-history-video-btn"
              title="Open original video in new tab"
            >
              <ExternalLink class="w-3.5 h-3.5" />
              <span class="hidden sm:inline">Watch</span>
            </a>
          )}
        </Show>
        <button
          type="button"
          onClick={() => props.onDelete(item().id)}
          class="p-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-error-container)] transition-colors yt-history-del-btn cursor-pointer"
          title="Remove from history"
          aria-label={`Remove ${item().title} from history`}
        >
          <X class="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
