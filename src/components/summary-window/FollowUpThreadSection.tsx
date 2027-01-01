import { Index, createMemo, createSignal, type Component, type Setter } from 'solid-js';
import { Bot, RefreshCw, Trash2 } from 'lucide-solid';
import {
  findFollowUpThreadMatches,
  resolveFollowUpSearchSummary,
  stepFollowUpMatchIndex,
  type ResponseRatingRecord
} from '../../utils/userscript-helpers';
import type { ActiveSeekState, ChatTurn } from '../SimulatorTypes';
import { FollowUpThreadSearchBar } from './FollowUpThreadSearchBar';
import { FollowUpTurnCard } from './FollowUpTurnCard';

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
  onRateResponse: (videoId: string, targetType: 'summary' | 'transcript' | 'followup', rating: 'up' | 'down', targetId: string, note?: string) => void;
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
  const [threadSearchQuery, setThreadSearchQuery] = createSignal('');
  const [activeMatchIdx, setActiveMatchIdx] = createSignal(0);

  const searchMatches = createMemo(() => findFollowUpThreadMatches(props.turns, threadSearchQuery()));
  const searchSummary = createMemo(() =>
    resolveFollowUpSearchSummary(activeMatchIdx(), searchMatches().totalMatches, threadSearchQuery())
  );
  const activeMatchedTurnIdx = createMemo(() => {
    const list = searchMatches().matches;
    if (list.length === 0) return -1;
    const clamped = Math.max(0, Math.min(list.length - 1, activeMatchIdx()));
    return list[clamped]?.turnIndex ?? -1;
  });

  const stepSearchMatch = (delta: number) => {
    const total = searchMatches().totalMatches;
    if (total <= 0) return;
    setActiveMatchIdx(stepFollowUpMatchIndex(activeMatchIdx(), total, delta));
  };

  return (
    <>
      {props.winMode !== 'podcast' && props.turns.length > 0 && (
        <div class="mt-6 pt-5 border-t border-[var(--md-sys-color-outline-variant)] space-y-4 yt-thread-wrap">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-2 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] uppercase tracking-wider">
              <Bot class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
              <span>Follow-up Discussion ({props.turns.length})</span>
            </div>
            <div class="flex items-center gap-2 flex-wrap">
              <FollowUpThreadSearchBar
                query={threadSearchQuery()}
                totalMatches={searchMatches().totalMatches}
                summaryText={searchSummary()}
                onChangeQuery={(val) => {
                  setThreadSearchQuery(val);
                  setActiveMatchIdx(0);
                }}
                onStepMatch={stepSearchMatch}
              />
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
          </div>
          <Index each={props.turns}>
            {(turn, tIdx) => (
              <FollowUpTurnCard
                videoId={props.videoId}
                turn={turn}
                turnIdx={tIdx}
                isEditing={editingTurnIdx() === tIdx}
                editingQuestionDraft={editingQuestionDraft()}
                isRegenerating={props.regeneratingTurnIdx === tIdx}
                isAnsweringFollowUp={props.isAnsweringFollowUp}
                isActiveMatchedTurn={activeMatchedTurnIdx() === tIdx}
                composerModel={props.composerModel}
                threadSearchQuery={threadSearchQuery()}
                activeSeek={props.activeSeek}
                failedPreviewUrls={failedPreviewUrls()}
                responseRatings={props.responseRatings}
                openRatingNoteKey={props.openRatingNoteKey}
                setOpenRatingNoteKey={props.setOpenRatingNoteKey}
                renderFormattedText={props.renderFormattedText}
                onStartEditing={(idx, question) => {
                  setEditingTurnIdx(idx);
                  setEditingQuestionDraft(question);
                }}
                onChangeEditingDraft={setEditingQuestionDraft}
                onCancelEditing={() => setEditingTurnIdx(null)}
                onSaveEdit={(idx, cleaned) => {
                  setEditingTurnIdx(null);
                  props.onEditAndRegenerateTurn?.(idx, cleaned);
                }}
                onMarkPreviewFailed={(key) => setFailedPreviewUrls((prev) => ({ ...prev, [key]: true }))}
                onRateResponse={props.onRateResponse}
                onShowToast={props.onShowToast}
                onSeekTimestamp={props.onSeekTimestamp}
                onRegenerateTurn={props.onRegenerateTurn}
                onStepTurnVersion={props.onStepTurnVersion}
                onDeleteTurn={props.onDeleteTurn}
                onOpenLightbox={props.onOpenLightbox}
              />
            )}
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

