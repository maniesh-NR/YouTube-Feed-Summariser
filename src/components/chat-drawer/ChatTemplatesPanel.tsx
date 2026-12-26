import { For, Show, createSignal, type Component } from 'solid-js';
import { CornerDownLeft, Plus, Trash2, X } from 'lucide-solid';
import {
  MAX_TEMPLATE_BODY_CHARS,
  MAX_TEMPLATE_COMMAND_CHARS,
  MAX_TEMPLATE_TITLE_CHARS,
  normalizeSlashCommand,
  type ChatPromptTemplate
} from '../../utils/chat-drawer';

interface ChatTemplatesPanelProps {
  templates: ChatPromptTemplate[];
  onInsertTemplate: (tpl: ChatPromptTemplate) => void;
  onCreateTemplate: (input: { command: string; title: string; prompt: string }) => {
    added: ChatPromptTemplate | null;
    error?: string;
  };
  onDeleteTemplate: (idOrCommand: string) => void;
  onClose: () => void;
}

export const ChatTemplatesPanel: Component<ChatTemplatesPanelProps> = (props) => {
  const [command, setCommand] = createSignal('');
  const [title, setTitle] = createSignal('');
  const [prompt, setPrompt] = createSignal('');
  const [error, setError] = createSignal<string | null>(null);
  const [showForm, setShowForm] = createSignal(false);

  const handleCreate = () => {
    const res = props.onCreateTemplate({
      command: command(),
      title: title(),
      prompt: prompt()
    });
    if (!res.added) {
      setError(res.error || 'Could not save template.');
      return;
    }
    setCommand('');
    setTitle('');
    setPrompt('');
    setError(null);
    setShowForm(false);
  };

  return (
    <div
      data-testid="chat-templates-panel"
      role="region"
      aria-label="Prompt templates and slash commands"
      class="border-t border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] max-h-72 overflow-y-auto px-3.5 py-2.5 space-y-2.5 text-xs"
    >
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <h3 class="text-[11px] font-semibold text-[var(--md-sys-color-on-surface)]">
            Prompt Templates &amp; Slash Commands
          </h3>
          <p class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
            Type <span class="font-mono text-[var(--md-sys-color-primary)]">/</span> in the box below to insert quickly.
          </p>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="chat-template-new-toggle"
            onClick={() => {
              setShowForm((v) => !v);
              setError(null);
            }}
            class="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary-container)]/40 cursor-pointer"
          >
            <Plus class="w-3 h-3" />
            <span>{showForm() ? 'Cancel' : 'New'}</span>
          </button>
          <button
            type="button"
            data-testid="chat-templates-close-btn"
            onClick={() => props.onClose()}
            aria-label="Close templates panel"
            class="p-1 rounded-md hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] cursor-pointer"
          >
            <X class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <Show when={showForm()}>
        <div
          data-testid="chat-template-form"
          class="p-2.5 rounded-xl bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] space-y-2"
        >
          <div class="grid grid-cols-2 gap-2">
            <div class="space-y-0.5">
              <label class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]" for="tpl-cmd-input">
                Command
              </label>
              <div class="flex items-center bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2 focus-within:border-[var(--md-sys-color-primary)]">
                <span class="text-[11px] font-mono text-[var(--md-sys-color-primary)] select-none">/</span>
                <input
                  id="tpl-cmd-input"
                  type="text"
                  data-testid="chat-template-command-input"
                  value={command()}
                  onInput={(e) => {
                    setCommand(e.currentTarget.value);
                    if (error()) setError(null);
                  }}
                  placeholder="eli5"
                  maxLength={MAX_TEMPLATE_COMMAND_CHARS + 1}
                  class="w-full py-1.5 pl-0.5 bg-transparent text-xs font-mono text-[var(--md-sys-color-on-surface)] focus:outline-none"
                />
              </div>
            </div>
            <div class="space-y-0.5">
              <label class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]" for="tpl-title-input">
                Label
              </label>
              <input
                id="tpl-title-input"
                type="text"
                data-testid="chat-template-title-input"
                value={title()}
                onInput={(e) => {
                  setTitle(e.currentTarget.value);
                  if (error()) setError(null);
                }}
                placeholder="Explain Simply"
                maxLength={MAX_TEMPLATE_TITLE_CHARS}
                class="w-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
              />
            </div>
          </div>

          <div class="space-y-0.5">
            <label class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]" for="tpl-body-input">
              Prompt text
            </label>
            <textarea
              id="tpl-body-input"
              data-testid="chat-template-body-input"
              value={prompt()}
              onInput={(e) => {
                setPrompt(e.currentTarget.value);
                if (error()) setError(null);
              }}
              placeholder="Explain this concept simply using an everyday analogy..."
              rows={2}
              maxLength={MAX_TEMPLATE_BODY_CHARS}
              class="w-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)] resize-none"
            />
          </div>

          <Show when={error()}>
            <p data-testid="chat-template-error" class="text-[11px] text-[var(--md-sys-color-error)]">
              {error()}
            </p>
          </Show>

          <div class="flex items-center justify-between gap-2">
            <span class="text-[10px] font-mono text-[var(--md-sys-color-on-surface-variant)] truncate">
              {normalizeSlashCommand(command()) ? `/${normalizeSlashCommand(command())}` : '/command'}
            </span>
            <button
              type="button"
              data-testid="chat-template-save-btn"
              onClick={handleCreate}
              class="px-3 py-1.5 rounded-lg bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] text-[11px] font-semibold hover:opacity-90 cursor-pointer"
            >
              Save Template
            </button>
          </div>
        </div>
      </Show>

      <div class="space-y-1">
        <For each={props.templates}>
          {(tpl) => (
            <div
              data-testid={`chat-template-row-${tpl.command}`}
              class="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/70 hover:border-[var(--md-sys-color-primary)]/50 transition-colors"
            >
              <button
                type="button"
                onClick={() => props.onInsertTemplate(tpl)}
                class="flex-1 min-w-0 text-left cursor-pointer"
                title={`Insert /${tpl.command}: ${tpl.prompt}`}
              >
                <div class="flex items-center gap-2 min-w-0">
                  <span class="text-[11px] font-mono font-semibold text-[var(--md-sys-color-primary)] shrink-0">
                    /{tpl.command}
                  </span>
                  <span class="text-[11px] font-medium text-[var(--md-sys-color-on-surface)] truncate">
                    {tpl.title}
                  </span>
                </div>
                <p class="text-[10px] text-[var(--md-sys-color-on-surface-variant)] truncate">
                  {tpl.prompt}
                </p>
              </button>
              <button
                type="button"
                onClick={() => props.onInsertTemplate(tpl)}
                title={`Insert /${tpl.command}`}
                aria-label={`Insert /${tpl.command} template`}
                class="p-1 rounded-md hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] cursor-pointer shrink-0"
              >
                <CornerDownLeft class="w-3 h-3" />
              </button>
              <Show when={!tpl.isPreset}>
                <button
                  type="button"
                  data-testid={`chat-template-delete-${tpl.command}`}
                  onClick={() => props.onDeleteTemplate(tpl.id)}
                  title={`Delete /${tpl.command}`}
                  aria-label={`Delete custom template /${tpl.command}`}
                  class="p-1 rounded-md hover:bg-[var(--md-sys-color-error-container)]/50 text-[var(--md-sys-color-error)] cursor-pointer shrink-0"
                >
                  <Trash2 class="w-3 h-3" />
                </button>
              </Show>
            </div>
          )}
        </For>
      </div>
    </div>
  );
};
