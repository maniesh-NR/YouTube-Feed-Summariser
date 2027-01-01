import { For, Show, createMemo, type Accessor, type Component, type Setter } from 'solid-js';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Mic,
  Pencil,
  RefreshCw,
  Trash2
} from 'lucide-solid';
import {
  IMAGE_MODEL_DISPLAY_NAMES,
  formatMathSymbolsInText,
  getActiveFollowUpVersion,
  normalizeFollowUpTurn,
  resolveImagePreviewState,
  safeExternalUrl,
  type ResponseRatingRecord
} from '../../utils/userscript-helpers';
import type { ActiveSeekState, ChatTurn } from '../SimulatorTypes';
import { ResponseRatingBar } from '../ResponseRatingBar';
import { TimestampText } from '../TimestampText';
import { FollowUpHighlightedText } from './FollowUpThreadSearchBar';

export interface FollowUpTurnCardProps {
  videoId: string;
  turn: Accessor<ChatTurn>;
  turnIdx: number;
  isEditing: boolean;
  editingQuestionDraft: string;
  isRegenerating: boolean;
  isAnsweringFollowUp: boolean;
  isActiveMatchedTurn: boolean;
  composerModel: string;
  threadSearchQuery: string;
  activeSeek: ActiveSeekState | null;
  failedPreviewUrls: Record<string, boolean>;
  responseRatings: Record<string, ResponseRatingRecord>;
  openRatingNoteKey: string | null;
  setOpenRatingNoteKey: Setter<string | null>;
  renderFormattedText: (raw: string) => string;
  onStartEditing: (turnIdx: number, question: string) => void;
  onChangeEditingDraft: (val: string) => void;
  onCancelEditing: () => void;
  onSaveEdit: (turnIdx: number, cleaned: string) => void;
  onMarkPreviewFailed: (key: string) => void;
  onRateResponse: (videoId: string, targetType: 'summary' | 'transcript' | 'followup', rating: 'up' | 'down', targetId: string, note?: string) => void;
  onShowToast: (msg: string, targetVideoId?: string | null) => void;
  onSeekTimestamp: (tsStr: string, seconds: number) => void;
  onRegenerateTurn?: (turnIdx: number) => void;
  onStepTurnVersion?: (turnIdx: number, delta: number) => void;
  onDeleteTurn?: (turnIdx: number) => void;
  onOpenLightbox: (payload: { src: string; caption: string }) => void;
}

export const FollowUpTurnCard: Component<FollowUpTurnCardProps> = (props) => {
  const normTurn = createMemo(() => normalizeFollowUpTurn(props.turn()));
  const activeVer = createMemo(() => getActiveFollowUpVersion(normTurn()));
  const totalVersions = () => normTurn().versions.length;

  const focusEditButton = (el: HTMLElement) => {
    const turnContainer = el.closest('.yt-turn-block');
    props.onCancelEditing();
    requestAnimationFrame(() => {
      const editBtn = turnContainer?.querySelector('.yt-turn-edit-btn') as HTMLElement | null;
      if (editBtn && editBtn.isConnected) {
        try {
          editBtn.focus();
        } catch {}
      }
    });
  };

  return (
    <div
      data-turn-idx={props.turnIdx}
      class={`space-y-2 yt-turn-block rounded-2xl transition-shadow ${
        props.isActiveMatchedTurn ? 'ring-2 ring-[var(--md-sys-color-warning)]/80 p-1.5 yt-thread-active-turn' : ''
      }`}
    >
      <div class="flex justify-end items-center gap-1.5">
        <Show
          when={props.isEditing}
          fallback={
            <>
              <button
                type="button"
                onClick={() => props.onStartEditing(props.turnIdx, activeVer().question)}
                disabled={props.isRegenerating || props.isAnsweringFollowUp}
                aria-label="Edit submitted question"
                title="Edit submitted question and regenerate answer"
                class="p-1.5 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40 cursor-pointer yt-turn-edit-btn"
              >
                <Pencil class="w-3.5 h-3.5" />
              </button>
              <Show when={props.onDeleteTurn}>
                <button
                  type="button"
                  data-testid={`delete-turn-btn-${props.turnIdx}`}
                  onClick={() => props.onDeleteTurn?.(props.turnIdx)}
                  disabled={props.isRegenerating}
                  aria-label="Delete follow-up message"
                  title="Delete this follow-up message from history"
                  class="p-1.5 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]/50 disabled:opacity-40 cursor-pointer yt-turn-delete-btn"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                </button>
              </Show>
              <div class="bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] rounded-2xl rounded-tr-xs px-4 py-2 text-xs max-w-[85%] shadow-xs flex items-center gap-1.5 yt-user-bubble">
                <Show when={props.turn().isVoice}>
                  <Mic class="w-3 h-3" />
                </Show>
                <Show when={props.turn().mode === 'live'}>
                  <span class="px-1.5 py-0.5 rounded-full bg-black/20 text-[9px] font-bold uppercase tracking-wider">
                    LIVE
                  </span>
                </Show>
                <FollowUpHighlightedText
                  text={formatMathSymbolsInText(activeVer().question)}
                  query={props.threadSearchQuery}
                />
              </div>
            </>
          }
        >
          <div class="flex flex-col gap-2 w-full max-w-[92%] bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-primary)]/50 rounded-2xl p-2.5 yt-turn-edit-box">
            <input
              type="text"
              value={props.editingQuestionDraft}
              aria-label="Edit submitted question"
              onInput={(e) => props.onChangeEditingDraft(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const cleaned = props.editingQuestionDraft.trim();
                  if (cleaned) props.onSaveEdit(props.turnIdx, cleaned);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  focusEditButton(e.currentTarget);
                }
              }}
              class="w-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-3 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)] yt-turn-edit-input"
            />
            <div class="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={(e) => focusEditButton(e.currentTarget)}
                class="px-2.5 py-1 rounded-full border border-[var(--md-sys-color-outline-variant)] text-[11px] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container)] cursor-pointer yt-turn-edit-cancel-btn"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!props.editingQuestionDraft.trim() || props.isRegenerating}
                onClick={() => {
                  const cleaned = props.editingQuestionDraft.trim();
                  if (cleaned) props.onSaveEdit(props.turnIdx, cleaned);
                }}
                class="px-3 py-1 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] text-[11px] font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer yt-turn-edit-save-btn"
              >
                Save &amp; Regenerate
              </button>
            </div>
          </div>
        </Show>
      </div>
      <div class="flex justify-start">
        <div class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl rounded-tl-xs p-3.5 text-xs text-[var(--md-sys-color-on-surface)] max-w-[92%] w-full space-y-2 shadow-xs yt-ans-bubble">
          <div class="flex items-center justify-between gap-2 border-b border-[var(--md-sys-color-outline-variant)] pb-1.5 text-[10px] text-[var(--md-sys-color-on-surface-variant)] flex-wrap">
            <span class="font-mono text-[var(--md-sys-color-primary)] font-semibold yt-turn-model-pill">
              {activeVer().model}
              {activeVer().fallbackFrom ? ` (stepped down from ${activeVer().fallbackFrom})` : ''}
            </span>
            <Show when={props.turn().sources && props.turn().sources!.length > 0}>
              <span class="inline-flex items-center gap-1 text-[var(--md-sys-color-success)]">
                <Globe class="w-2.5 h-2.5" />
                <span>Grounded</span>
              </span>
            </Show>
          </div>
          <Show
            when={!props.isRegenerating}
            fallback={
              <div class="text-xs text-[var(--md-sys-color-primary)] flex items-center gap-2 py-2">
                <RefreshCw class="w-3.5 h-3.5 animate-spin" />
                <span>Regenerating response with {props.composerModel}&hellip;</span>
              </div>
            }
          >
            <div
              class="whitespace-pre-line yt-ans-body"
              style={{
                'font-family': 'var(--yt-gen-font, var(--font-sans))',
                'font-size': 'var(--yt-gen-font-size, 14px)',
                'line-height': 'var(--yt-gen-line-height, 1.6)'
              }}
            >
              <TimestampText
                text={props.renderFormattedText(activeVer().answer)}
                onSeek={props.onSeekTimestamp}
                activeSeekSec={props.activeSeek?.seconds ?? null}
                highlightQuery={props.threadSearchQuery}
                highlightTestId="followup-search-highlight"
                compact
              />
            </div>
          </Show>
          <Show when={props.turn().imageUri}>
            {(imgUri) => {
              const turnImgKey = () => `${props.turnIdx}:${imgUri()}`;
              const imgPreview = createMemo(() =>
                resolveImagePreviewState(imgUri(), {
                  caption: 'Generated Structural Diagram',
                  allowSafeSvgDiagram: true
                })
              );
              const showFallback = () =>
                !imgPreview().valid || !imgPreview().src || props.failedPreviewUrls[turnImgKey()];
              return (
                <div class="mt-2 rounded-xl overflow-hidden border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] yt-ai-image-card">
                  <Show
                    when={!showFallback()}
                    fallback={
                      <div
                        data-ytais-image-fallback={imgPreview().reason}
                        class="px-3 py-4 text-xs text-[var(--md-sys-color-on-surface-variant)] bg-[var(--md-sys-color-surface-container)] yt-ai-image-fallback"
                      >
                        Generated image preview unavailable (invalid or blocked image source).
                      </div>
                    }
                  >
                    <button
                      type="button"
                      onClick={() =>
                        props.onOpenLightbox({
                          src: imgPreview().src!,
                          caption: `${IMAGE_MODEL_DISPLAY_NAMES['gemini-3.1-flash-lite-image']} · Structural Diagram`
                        })
                      }
                      class="w-full block text-left cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]"
                      title="Open larger preview"
                      aria-label="Open larger preview of Generated Structural Diagram"
                    >
                      <img
                        src={imgPreview().src!}
                        referrerpolicy="no-referrer"
                        alt="Generated Structural Diagram"
                        onError={() => props.onMarkPreviewFailed(turnImgKey())}
                        class="w-full h-36 object-cover yt-ai-img"
                      />
                    </button>
                  </Show>
                  <div class="p-1.5 bg-[var(--md-sys-color-surface-container-high)] text-[10px] text-[var(--md-sys-color-on-surface-variant)] flex items-center gap-1 font-mono">
                    <ImageIcon class="w-3 h-3 text-[var(--md-sys-color-tertiary)]" />
                    <span>
                      {IMAGE_MODEL_DISPLAY_NAMES['gemini-3.1-flash-lite-image']} (gemini-3.1-flash-lite-image) &middot; Structural Diagram
                    </span>
                  </div>
                </div>
              );
            }}
          </Show>
          <Show when={props.turn().sources && props.turn().sources!.length > 0}>
            <div class="pt-1 border-t border-[var(--md-sys-color-outline-variant)] flex flex-wrap gap-1.5">
              <For each={props.turn().sources}>
                {(s) => {
                  const safeSourceHref = safeExternalUrl(s.uri);
                  return safeSourceHref ? (
                    <a
                      href={safeSourceHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="text-[10px] text-[var(--md-sys-color-on-primary-container)] hover:underline bg-[var(--md-sys-color-primary-container)] px-2.5 py-0.5 rounded-full border border-[var(--md-sys-color-primary)]/25 truncate max-w-full inline-flex items-center gap-1"
                    >
                      <ExternalLink class="w-2.5 h-2.5 flex-shrink-0" />
                      <span class="truncate">{s.title}</span>
                    </a>
                  ) : (
                    <span class="text-[10px] text-[var(--md-sys-color-on-surface-variant)] bg-[var(--md-sys-color-surface-container-high)] px-2.5 py-0.5 rounded-full border border-[var(--md-sys-color-outline-variant)] truncate max-w-full inline-flex items-center gap-1 opacity-75">
                      <span class="truncate">{s.title || 'External source unavailable'}</span>
                    </span>
                  );
                }}
              </For>
            </div>
          </Show>

          <div class="pt-1.5 border-t border-[var(--md-sys-color-outline-variant)]/70 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 flex-wrap">
              <ResponseRatingBar
                videoId={props.videoId}
                targetType="followup"
                targetId={`turn_${props.turnIdx}`}
                label="Rate answer"
                compact
                responseRatings={props.responseRatings}
                openRatingNoteKey={props.openRatingNoteKey}
                setOpenRatingNoteKey={props.setOpenRatingNoteKey}
                onRateResponse={props.onRateResponse}
                onShowToast={props.onShowToast}
              />
              <button
                type="button"
                onClick={() => props.onRegenerateTurn?.(props.turnIdx)}
                disabled={props.isRegenerating || props.isAnsweringFollowUp}
                aria-label="Regenerate answer"
                title={`Regenerate answer using ${props.composerModel}`}
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[11px] font-medium text-[var(--md-sys-color-on-surface)] disabled:opacity-40 cursor-pointer yt-turn-regen-btn"
              >
                <RefreshCw class={`w-3 h-3 ${props.isRegenerating ? 'animate-spin' : ''}`} />
                <span>Regenerate</span>
              </button>
            </div>

            <Show when={totalVersions() > 1}>
              <div
                class="inline-flex items-center gap-1 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-1.5 py-0.5 text-[11px] yt-turn-ver-pager"
                role="group"
                aria-label="Answer version history"
              >
                <button
                  type="button"
                  onClick={() => props.onStepTurnVersion?.(props.turnIdx, -1)}
                  disabled={normTurn().activeVersionIndex <= 0}
                  aria-label="Previous answer version"
                  title="Previous generated answer"
                  class="p-0.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-30 cursor-pointer yt-turn-ver-prev"
                >
                  <ChevronLeft class="w-3.5 h-3.5" />
                </button>
                <span class="px-1.5 font-mono tabular-nums font-semibold text-[var(--md-sys-color-on-surface)] yt-turn-ver-label">
                  {normTurn().activeVersionIndex + 1} / {totalVersions()}
                </span>
                <button
                  type="button"
                  onClick={() => props.onStepTurnVersion?.(props.turnIdx, 1)}
                  disabled={normTurn().activeVersionIndex >= totalVersions() - 1}
                  aria-label="Next answer version"
                  title="Next generated answer"
                  class="p-0.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-30 cursor-pointer yt-turn-ver-next"
                >
                  <ChevronRight class="w-3.5 h-3.5" />
                </button>
              </div>
            </Show>
          </div>
        </div>
      </div>
    </div>
  );
};
