import { For, Index, Show, createMemo, createSignal, type Component, type Setter } from 'solid-js';
import {
  Bot,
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

export interface FollowUpThreadSectionProps {
  videoId: string;
  winMode: 'summary' | 'transcript' | 'podcast';
  turns: ChatTurn[];
  isAnsweringFollowUp: boolean;
  regeneratingTurnIdx: number | null;
  composerModel: string;
  activeSeek: ActiveSeekState | null;
  responseRatings: Record<string, ResponseRatingRecord>;
  openRatingNoteKey: string | null;
  setOpenRatingNoteKey: Setter<string | null>;
  renderFormattedText: (raw: string) => string;
  onRateResponse: (
    videoId: string,
    targetType: 'summary' | 'transcript' | 'followup',
    rating: 'up' | 'down',
    targetId: string,
    note?: string
  ) => void;
  onShowToast: (msg: string, targetVideoId?: string | null) => void;
  onSeekTimestamp: (tsStr: string, seconds: number) => void;
  onEditAndRegenerateTurn?: (turnIdx: number, editedQuestion: string) => void;
  onRegenerateTurn?: (turnIdx: number) => void;
  onStepTurnVersion?: (turnIdx: number, delta: number) => void;
  onDeleteTurn?: (turnIdx: number) => void;
  onClearChatHistory?: () => void;
  onOpenLightbox: (payload: { src: string; caption: string }) => void;
}

export const FollowUpThreadSection: Component<FollowUpThreadSectionProps> = (props) => {
  const [editingTurnIdx, setEditingTurnIdx] = createSignal<number | null>(null);
  const [editingQuestionDraft, setEditingQuestionDraft] = createSignal('');
  const [failedPreviewUrls, setFailedPreviewUrls] = createSignal<Record<string, boolean>>({});

  return (
    <>
      {props.winMode !== 'podcast' && props.turns.length > 0 && (
        <div class="mt-6 pt-5 border-t border-[var(--md-sys-color-outline-variant)] space-y-4 yt-thread-wrap">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-2 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] uppercase tracking-wider">
              <Bot class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
              <span>Follow-up Discussion ({props.turns.length})</span>
            </div>
            {props.onClearChatHistory && (
              <button
                type="button"
                data-testid="clear-chat-history-btn"
                onClick={props.onClearChatHistory}
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-error-container)] hover:text-[var(--md-sys-color-on-error-container)] text-[11px] font-medium text-[var(--md-sys-color-error)] cursor-pointer transition-colors yt-clear-chat-history-btn"
                title="Delete entire follow-up chat history for this video"
              >
                <Trash2 class="w-3 h-3" />
                <span>Clear Chat History</span>
              </button>
            )}
          </div>
          <Index each={props.turns}>
            {(turn, tIdx) => {
              const normTurn = createMemo(() => normalizeFollowUpTurn(turn()));
              const activeVer = createMemo(() => getActiveFollowUpVersion(normTurn()));
              const isEditingThis = () => editingTurnIdx() === tIdx;
              const isRegenThis = () => props.regeneratingTurnIdx === tIdx;
              const totalVersions = () => normTurn().versions.length;

              return (
                <div data-turn-idx={tIdx} class="space-y-2 yt-turn-block">
                  <div class="flex justify-end items-center gap-1.5">
                    <Show
                      when={isEditingThis()}
                      fallback={
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTurnIdx(tIdx);
                              setEditingQuestionDraft(activeVer().question);
                            }}
                            disabled={isRegenThis() || props.isAnsweringFollowUp}
                            aria-label="Edit submitted question"
                            title="Edit submitted question and regenerate answer"
                            class="p-1.5 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40 cursor-pointer yt-turn-edit-btn"
                          >
                            <Pencil class="w-3.5 h-3.5" />
                          </button>
                          <Show when={props.onDeleteTurn}>
                            <button
                              type="button"
                              data-testid={`delete-turn-btn-${tIdx}`}
                              onClick={() => props.onDeleteTurn?.(tIdx)}
                              disabled={isRegenThis()}
                              aria-label="Delete follow-up message"
                              title="Delete this follow-up message from history"
                              class="p-1.5 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]/50 disabled:opacity-40 cursor-pointer yt-turn-delete-btn"
                            >
                              <Trash2 class="w-3.5 h-3.5" />
                            </button>
                          </Show>
                          <div class="bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] rounded-2xl rounded-tr-xs px-4 py-2 text-xs max-w-[85%] shadow-xs flex items-center gap-1.5 yt-user-bubble">
                            <Show when={turn().isVoice}>
                              <Mic class="w-3 h-3" />
                            </Show>
                            <Show when={turn().mode === 'live'}>
                              <span class="px-1.5 py-0.5 rounded-full bg-black/20 text-[9px] font-bold uppercase tracking-wider">
                                LIVE
                              </span>
                            </Show>
                            <span>{formatMathSymbolsInText(activeVer().question)}</span>
                          </div>
                        </>
                      }
                    >
                      <div class="flex flex-col gap-2 w-full max-w-[92%] bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-primary)]/50 rounded-2xl p-2.5 yt-turn-edit-box">
                        <input
                          type="text"
                          value={editingQuestionDraft()}
                          aria-label="Edit submitted question"
                          onInput={(e) => setEditingQuestionDraft(e.currentTarget.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              const cleaned = editingQuestionDraft().trim();
                              if (cleaned) {
                                setEditingTurnIdx(null);
                                props.onEditAndRegenerateTurn?.(tIdx, cleaned);
                              }
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              e.stopPropagation();
                              const turnContainer = (e.currentTarget as HTMLElement).closest('.yt-turn-block');
                              setEditingTurnIdx(null);
                              requestAnimationFrame(() => {
                                const editBtn = turnContainer?.querySelector('.yt-turn-edit-btn') as HTMLElement | null;
                                if (editBtn && editBtn.isConnected) {
                                  try {
                                    editBtn.focus();
                                  } catch {}
                                }
                              });
                            }
                          }}
                          class="w-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-3 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)] yt-turn-edit-input"
                        />
                        <div class="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              const turnContainer = (e.currentTarget as HTMLElement).closest('.yt-turn-block');
                              setEditingTurnIdx(null);
                              requestAnimationFrame(() => {
                                const editBtn = turnContainer?.querySelector('.yt-turn-edit-btn') as HTMLElement | null;
                                if (editBtn && editBtn.isConnected) {
                                  try {
                                    editBtn.focus();
                                  } catch {}
                                }
                              });
                            }}
                            class="px-2.5 py-1 rounded-full border border-[var(--md-sys-color-outline-variant)] text-[11px] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container)] cursor-pointer yt-turn-edit-cancel-btn"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={!editingQuestionDraft().trim() || isRegenThis()}
                            onClick={() => {
                              const cleaned = editingQuestionDraft().trim();
                              if (!cleaned) return;
                              setEditingTurnIdx(null);
                              props.onEditAndRegenerateTurn?.(tIdx, cleaned);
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
                        <Show when={turn().sources && turn().sources!.length > 0}>
                          <span class="inline-flex items-center gap-1 text-[var(--md-sys-color-success)]">
                            <Globe class="w-2.5 h-2.5" />
                            <span>Grounded</span>
                          </span>
                        </Show>
                      </div>
                      <Show
                        when={!isRegenThis()}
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
                            compact
                          />
                        </div>
                      </Show>
                      <Show when={turn().imageUri}>
                        {(imgUri) => {
                          const turnImgKey = () => `${tIdx}:${imgUri()}`;
                          const imgPreview = createMemo(() =>
                            resolveImagePreviewState(imgUri(), {
                              caption: 'Generated Structural Diagram',
                              allowSafeSvgDiagram: true
                            })
                          );
                          const showFallback = () =>
                            !imgPreview().valid || !imgPreview().src || failedPreviewUrls()[turnImgKey()];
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
                                    onError={() =>
                                      setFailedPreviewUrls((prev) => ({ ...prev, [turnImgKey()]: true }))
                                    }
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
                      <Show when={turn().sources && turn().sources!.length > 0}>
                        <div class="pt-1 border-t border-[var(--md-sys-color-outline-variant)] flex flex-wrap gap-1.5">
                          <For each={turn().sources}>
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

                      {/* Bottom Actions: Response Rating + Regenerate + Gemini-style < 1 / N > Version Pager */}
                      <div class="pt-1.5 border-t border-[var(--md-sys-color-outline-variant)]/70 flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2 flex-wrap">
                          <ResponseRatingBar
                            videoId={props.videoId}
                            targetType="followup"
                            targetId={`turn_${tIdx}`}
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
                            onClick={() => props.onRegenerateTurn?.(tIdx)}
                            disabled={isRegenThis() || props.isAnsweringFollowUp}
                            aria-label="Regenerate answer"
                            title={`Regenerate answer using ${props.composerModel}`}
                            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[11px] font-medium text-[var(--md-sys-color-on-surface)] disabled:opacity-40 cursor-pointer yt-turn-regen-btn"
                          >
                            <RefreshCw class={`w-3 h-3 ${isRegenThis() ? 'animate-spin' : ''}`} />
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
                              onClick={() => props.onStepTurnVersion?.(tIdx, -1)}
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
                              onClick={() => props.onStepTurnVersion?.(tIdx, 1)}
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
            }}
          </Index>
        </div>
      )}

      {props.isAnsweringFollowUp && (
        <div class="mt-3 p-3 bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl text-xs text-[var(--md-sys-color-primary)] flex items-center gap-2">
          <RefreshCw class="w-3.5 h-3.5 animate-spin" />
          <span>Gemini is generating verified response with Google Search grounding&hellip;</span>
        </div>
      )}
    </>
  );
};
