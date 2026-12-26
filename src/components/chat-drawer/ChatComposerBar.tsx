import { For, Show, type Component } from 'solid-js';
import { Send, Square } from 'lucide-solid';
import {
  CHAT_MODEL_OPTIONS,
  type ChatModelId,
  type ChatPromptTemplate,
  type ChatUsageMetrics
} from '../../utils/chat-drawer';

interface ChatComposerBarProps {
  inputVal: string;
  streaming: boolean;
  selectedModel: ChatModelId;
  usage: ChatUsageMetrics;
  slashMenuOpen: boolean;
  slashQuery: string;
  slashMatches: ChatPromptTemplate[];
  slashActiveIdx: number;
  setInputRef: (el: HTMLTextAreaElement) => void;
  onInputChange: (val: string) => void;
  onSlashActiveIdxChange: (idx: number) => void;
  onSelectSlashTemplate: (tpl: ChatPromptTemplate) => void;
  onSend: () => void;
  onStop: () => void;
  onSelectModel: (modelId: string) => void;
}

export const ChatComposerBar: Component<ChatComposerBarProps> = (props) => {
  const meterBarClass = () => {
    if (props.usage.level === 'critical') return 'bg-[var(--md-sys-color-error)]';
    if (props.usage.level === 'elevated') return 'bg-[var(--md-sys-color-warning)]';
    return 'bg-[var(--md-sys-color-success)]';
  };

  const statusTextClass = () => {
    if (props.usage.level === 'critical') return 'text-[var(--md-sys-color-error)] font-semibold';
    if (props.usage.level === 'elevated') return 'text-[var(--md-sys-color-warning)] font-semibold';
    return 'text-[var(--md-sys-color-on-surface-variant)]';
  };

  const formatNum = (n: number) => n.toLocaleString('en-US');
  const formatCompactBudget = (n: number) =>
    n >= 1000 ? `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k` : String(n);

  const canSend = () =>
    Boolean(props.inputVal.trim()) && !props.usage.draftOverLimit && !props.streaming;

  return (
    <div class="relative p-3 border-t border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] space-y-2">
      <Show when={props.slashMenuOpen}>
        <div
          data-testid="chat-slash-menu"
          role="listbox"
          aria-label="Slash command prompt templates"
          class="absolute left-3 right-3 bottom-full mb-1.5 max-h-56 overflow-y-auto rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] shadow-xl p-1 z-20"
        >
          <Show
            when={props.slashMatches.length > 0}
            fallback={
              <div class="px-2.5 py-2 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                No matching template for <span class="font-mono">/{props.slashQuery}</span>
              </div>
            }
          >
            <For each={props.slashMatches}>
              {(tpl, idx) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={idx() === props.slashActiveIdx}
                  data-testid={`chat-slash-option-${tpl.command}`}
                  onMouseEnter={() => props.onSlashActiveIdxChange(idx())}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    props.onSelectSlashTemplate(tpl);
                  }}
                  class={`w-full text-left px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                    idx() === props.slashActiveIdx
                      ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                      : 'hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)]'
                  }`}
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[11px] font-mono font-semibold text-[var(--md-sys-color-primary)]">
                      /{tpl.command}
                    </span>
                    <span class="text-[11px] font-medium truncate">{tpl.title}</span>
                  </div>
                  <p class="text-[10px] text-[var(--md-sys-color-on-surface-variant)] truncate">
                    {tpl.prompt}
                  </p>
                </button>
              )}
            </For>
          </Show>
        </div>
      </Show>

      <div class="space-y-1">
        <div
          data-testid="chat-usage-bar"
          class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px]"
        >
          <select
            data-testid="chat-model-select"
            aria-label="Gemini Chat Model"
            disabled={props.streaming}
            value={props.selectedModel}
            title={props.usage.model.description}
            onChange={(e) => props.onSelectModel(e.currentTarget.value)}
            class="min-w-0 max-w-[144px] truncate bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)] disabled:opacity-60 cursor-pointer"
          >
            <For each={CHAT_MODEL_OPTIONS}>
              {(opt) => (
                <option value={opt.id}>
                  {opt.shortLabel} · {opt.tierLabel}
                </option>
              )}
            </For>
          </select>

          <div
            data-testid="chat-usage-readout"
            title={`Draft: ${formatNum(props.usage.draftChars)} chars (~${formatNum(props.usage.draftTokens)} tok) · Context: ~${formatNum(props.usage.contextTokens)} tok · History (${props.usage.historyTurnsIncluded} turns): ~${formatNum(props.usage.historyTokens)} tok · System: ~${formatNum(props.usage.systemTokens)} tok`}
            class="flex flex-wrap items-center justify-end gap-x-1 gap-y-0.5 text-[10px] font-mono tabular-nums min-w-0 text-[var(--md-sys-color-on-surface-variant)]"
          >
            <span
              data-testid="chat-char-count"
              class={`whitespace-nowrap ${props.usage.draftOverLimit ? 'text-[var(--md-sys-color-error)] font-semibold' : ''}`}
            >
              {formatNum(props.usage.draftChars)}/{formatNum(props.usage.maxDraftChars)} ch
            </span>
            <span aria-hidden="true">·</span>
            <span data-testid="chat-token-count" class="whitespace-nowrap">
              ~{formatNum(props.usage.totalPromptTokens)}/{formatCompactBudget(props.usage.budgetTokens)} tok
            </span>
            <span aria-hidden="true">·</span>
            <span data-testid="chat-usage-status" class={`whitespace-nowrap ${statusTextClass()}`}>
              {props.usage.statusLabel}
            </span>
          </div>
        </div>

        <div
          data-testid="chat-usage-meter"
          role="meter"
          aria-label="Prompt token usage"
          aria-valuemin={0}
          aria-valuemax={props.usage.budgetTokens}
          aria-valuenow={props.usage.totalPromptTokens}
          aria-valuetext={`${props.usage.totalPromptTokens} of ${props.usage.budgetTokens} estimated tokens (${props.usage.statusLabel})`}
          class="h-1 w-full rounded-full bg-[var(--md-sys-color-surface-container-highest)] overflow-hidden"
        >
          <div
            class={`h-full transition-all duration-150 ${meterBarClass()}`}
            style={{ width: `${Math.max(props.usage.totalPromptTokens > 0 ? 2 : 0, props.usage.budgetPct)}%` }}
          />
        </div>
      </div>

      <Show when={props.usage.draftOverLimit}>
        <p
          data-testid="chat-draft-limit-error"
          class="text-[11px] text-[var(--md-sys-color-error)]"
        >
          Message exceeds the {formatNum(props.usage.maxDraftChars)}-character single-turn limit by{' '}
          {formatNum(props.usage.draftChars - props.usage.maxDraftChars)} characters.
        </p>
      </Show>

      <div class="flex items-end gap-2">
        <textarea
          ref={props.setInputRef}
          data-testid="chat-message-input"
          value={props.inputVal}
          onInput={(e) => props.onInputChange(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (props.slashMenuOpen && props.slashMatches.length > 0) {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                props.onSlashActiveIdxChange((props.slashActiveIdx + 1) % props.slashMatches.length);
                return;
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                props.onSlashActiveIdxChange(
                  (props.slashActiveIdx - 1 + props.slashMatches.length) % props.slashMatches.length
                );
                return;
              }
              if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
                e.preventDefault();
                const selected = props.slashMatches[props.slashActiveIdx] || props.slashMatches[0];
                if (selected) props.onSelectSlashTemplate(selected);
                return;
              }
            }
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (canSend()) props.onSend();
            }
          }}
          rows={1}
          placeholder={`Ask ${props.usage.model.label}... (type / for templates)`}
          aria-label="Chat message input"
          aria-expanded={props.slashMenuOpen}
          aria-haspopup="listbox"
          class="flex-1 max-h-28 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-3 py-2 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)] resize-none"
        />
        <Show
          when={!props.streaming}
          fallback={
            <button
              type="button"
              data-testid="chat-stop-btn"
              onClick={() => props.onStop()}
              class="p-2 rounded-xl bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] hover:opacity-90 cursor-pointer transition-opacity shrink-0"
              title="Stop streaming"
              aria-label="Stop streaming response"
            >
              <Square class="w-4 h-4 fill-current" />
            </button>
          }
        >
          <button
            type="button"
            data-testid="chat-send-btn"
            onClick={() => props.onSend()}
            disabled={!canSend()}
            class="p-2 rounded-xl bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] hover:opacity-90 disabled:opacity-40 cursor-pointer transition-opacity shrink-0"
            title="Send message"
            aria-label="Send message"
          >
            <Send class="w-4 h-4" />
          </button>
        </Show>
      </div>
    </div>
  );
};
