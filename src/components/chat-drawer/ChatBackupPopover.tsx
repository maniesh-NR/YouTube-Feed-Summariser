import { Show, createSignal, onCleanup, type Component } from 'solid-js';
import { Check, Copy, Download, Upload, X } from 'lucide-solid';
import { copyTextWithFallback } from '../../utils/clipboard';
import { triggerTextFileDownload } from '../../utils/simulator-exports';
import {
  buildChatBackupPayload,
  formatBackupRestoreSummary,
  parseAndValidateChatBackupJson,
  sanitizeBackupJsonFilename,
  serializeChatBackupJson,
  type ChatBackupPayload,
  type ChatBackupRestoreMode,
  type ChatBackupRestoreResult,
  type ChatPromptTemplate,
  type ChatSystemRole,
  type ChatThread
} from '../../utils/chat-drawer';

interface ChatBackupPopoverProps {
  threads: ChatThread[];
  customRoles: ChatSystemRole[];
  customPromptTemplates: ChatPromptTemplate[];
  activeThreadId: string;
  selectedModel: string;
  streaming: boolean;
  onImportBackup: (backup: ChatBackupPayload, mode: ChatBackupRestoreMode) => ChatBackupRestoreResult;
  onClose: () => void;
}

export const ChatBackupPopover: Component<ChatBackupPopoverProps> = (props) => {
  const [restoreMode, setRestoreMode] = createSignal<ChatBackupRestoreMode>('merge');
  const [pasteText, setPasteText] = createSignal('');
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);
  const [statusMsg, setStatusMsg] = createSignal<string | null>(null);
  const [copyKind, setCopyKind] = createSignal<'idle' | 'copied' | 'downloaded'>('idle');
  let fileInputRef: HTMLInputElement | undefined;
  let badgeTimer: ReturnType<typeof setTimeout> | null = null;

  onCleanup(() => {
    if (badgeTimer) clearTimeout(badgeTimer);
  });

  const totalMessages = () =>
    props.threads.reduce((sum, t) => sum + (t.messages?.length || 0), 0);

  const flashBadge = (kind: 'copied' | 'downloaded') => {
    setCopyKind(kind);
    if (badgeTimer) clearTimeout(badgeTimer);
    badgeTimer = setTimeout(() => setCopyKind('idle'), 2000);
  };

  const buildCurrentBackupJson = () => {
    const payload = buildChatBackupPayload({
      threads: props.threads,
      customRoles: props.customRoles,
      customPromptTemplates: props.customPromptTemplates,
      activeThreadId: props.activeThreadId,
      selectedModel: props.selectedModel
    });
    return serializeChatBackupJson(payload);
  };

  const handleExportDownload = () => {
    setErrorMsg(null);
    const json = buildCurrentBackupJson();
    triggerTextFileDownload(
      json,
      sanitizeBackupJsonFilename('ai-chat-backup'),
      'application/json;charset=utf-8'
    );
    flashBadge('downloaded');
    setStatusMsg(`Exported ${props.threads.length} ${props.threads.length === 1 ? 'thread' : 'threads'}.`);
  };

  const handleCopyJson = async () => {
    setErrorMsg(null);
    const json = buildCurrentBackupJson();
    await copyTextWithFallback(json);
    flashBadge('copied');
    setStatusMsg('Copied backup JSON to clipboard.');
  };

  const applyRawJsonRestore = (rawJson: string) => {
    setErrorMsg(null);
    setStatusMsg(null);
    const parsed = parseAndValidateChatBackupJson(rawJson);
    if (!parsed.ok || !parsed.backup) {
      setErrorMsg(parsed.error || 'Could not validate backup JSON.');
      return;
    }
    const result = props.onImportBackup(parsed.backup, restoreMode());
    setStatusMsg(formatBackupRestoreSummary(result));
    setPasteText('');
  };

  const handleFileSelected = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 5_000_000) {
      setErrorMsg('Backup file exceeds the 5 MB safety limit.');
      setStatusMsg(null);
      return;
    }
    try {
      const text = await file.text();
      applyRawJsonRestore(text);
    } catch {
      setErrorMsg('Could not read the selected JSON file.');
      setStatusMsg(null);
    }
  };

  return (
    <div
      data-testid="chat-backup-popover"
      role="dialog"
      aria-label="Backup and restore AI chat conversations"
      class="absolute right-3 top-full mt-1 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] shadow-xl p-3 z-30 space-y-2.5 text-xs"
    >
      <div class="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--md-sys-color-outline-variant)]/60">
        <span class="font-semibold text-[var(--md-sys-color-on-surface)] whitespace-nowrap">
          Backup &amp; Restore
        </span>
        <button
          type="button"
          data-testid="chat-backup-close-btn"
          onClick={() => props.onClose()}
          aria-label="Close backup and restore panel"
          class="p-0.5 rounded hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] cursor-pointer"
        >
          <X class="w-3.5 h-3.5" />
        </button>
      </div>

      <div
        data-testid="chat-backup-counts"
        class="grid grid-cols-3 gap-1.5 text-[10px] text-[var(--md-sys-color-on-surface-variant)]"
      >
        <div class="rounded-lg bg-[var(--md-sys-color-surface-container)] px-2 py-1.5">
          <div class="font-mono tabular-nums text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
            {props.threads.length}
          </div>
          <div>Threads</div>
        </div>
        <div class="rounded-lg bg-[var(--md-sys-color-surface-container)] px-2 py-1.5">
          <div class="font-mono tabular-nums text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
            {totalMessages()}
          </div>
          <div>Messages</div>
        </div>
        <div class="rounded-lg bg-[var(--md-sys-color-surface-container)] px-2 py-1.5">
          <div class="font-mono tabular-nums text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
            {props.customRoles.length + props.customPromptTemplates.length}
          </div>
          <div>Custom items</div>
        </div>
      </div>

      <div class="flex items-center gap-1.5">
        <button
          type="button"
          data-testid="chat-backup-export-btn"
          onClick={handleExportDownload}
          disabled={props.threads.length === 0}
          aria-label="Export all conversations as JSON backup file"
          class="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-medium text-[11px] whitespace-nowrap hover:opacity-90 disabled:opacity-40 cursor-pointer"
        >
          {copyKind() === 'downloaded' ? (
            <Check class="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Download class="w-3.5 h-3.5 shrink-0" />
          )}
          Export JSON
        </button>
        <button
          type="button"
          data-testid="chat-backup-copy-btn"
          onClick={() => void handleCopyJson()}
          disabled={props.threads.length === 0}
          aria-label="Copy JSON backup to clipboard"
          class="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)] font-medium text-[11px] whitespace-nowrap hover:bg-[var(--md-sys-color-surface-container-highest)] disabled:opacity-40 cursor-pointer"
        >
          {copyKind() === 'copied' ? (
            <Check class="w-3.5 h-3.5 text-[var(--md-sys-color-success)] shrink-0" />
          ) : (
            <Copy class="w-3.5 h-3.5 shrink-0" />
          )}
          Copy JSON
        </button>
      </div>

      <div class="pt-2 border-t border-[var(--md-sys-color-outline-variant)]/60 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap">
            Restore Mode
          </span>
          <div
            role="radiogroup"
            aria-label="Backup restore mode"
            class="inline-flex rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-0.5"
          >
            <button
              type="button"
              role="radio"
              aria-checked={restoreMode() === 'merge'}
              data-testid="chat-backup-mode-merge"
              onClick={() => setRestoreMode('merge')}
              class={`px-2 py-0.5 rounded-md text-[10px] font-medium whitespace-nowrap cursor-pointer ${
                restoreMode() === 'merge'
                  ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                  : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              Merge
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={restoreMode() === 'replace'}
              data-testid="chat-backup-mode-replace"
              onClick={() => setRestoreMode('replace')}
              class={`px-2 py-0.5 rounded-md text-[10px] font-medium whitespace-nowrap cursor-pointer ${
                restoreMode() === 'replace'
                  ? 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
                  : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              Replace
            </button>
          </div>
        </div>

        <input
          ref={(el) => {
            fileInputRef = el;
          }}
          type="file"
          accept=".json,application/json"
          data-testid="chat-backup-file-input"
          onChange={(e) => void handleFileSelected(e)}
          class="sr-only"
          aria-label="Select JSON backup file to restore"
        />
        <button
          type="button"
          data-testid="chat-backup-upload-btn"
          disabled={props.streaming}
          onClick={() => fileInputRef?.click()}
          class="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-dashed border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)] text-[11px] font-medium whitespace-nowrap hover:bg-[var(--md-sys-color-surface-container-highest)] disabled:opacity-40 cursor-pointer"
        >
          <Upload class="w-3.5 h-3.5 shrink-0" />
          Choose .json Backup File
        </button>

        <textarea
          data-testid="chat-backup-paste-input"
          rows={3}
          value={pasteText()}
          onInput={(e) => setPasteText(e.currentTarget.value)}
          disabled={props.streaming}
          aria-label="Paste backup JSON to restore"
          placeholder="Or paste backup JSON here..."
          class="w-full rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-2 py-1.5 font-mono text-[10px] text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)] resize-y"
        />

        <div class="flex items-center justify-between gap-2">
          <span class="text-[10px] text-[var(--md-sys-color-on-surface-variant)] truncate">
            {restoreMode() === 'merge' ? 'Keeps newer edits on conflict' : 'Overwrites current threads'}
          </span>
          <button
            type="button"
            data-testid="chat-backup-restore-btn"
            disabled={props.streaming || !pasteText().trim()}
            onClick={() => applyRawJsonRestore(pasteText())}
            class="px-2.5 py-1 rounded-lg bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-medium text-[11px] whitespace-nowrap hover:opacity-90 disabled:opacity-40 cursor-pointer shrink-0"
          >
            Restore JSON
          </button>
        </div>
      </div>

      <Show when={errorMsg()}>
        <p
          data-testid="chat-backup-error"
          role="alert"
          class="rounded-lg bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] px-2 py-1.5 text-[10.5px] leading-snug"
        >
          {errorMsg()}
        </p>
      </Show>

      <Show when={statusMsg()}>
        <p
          data-testid="chat-backup-status"
          role="status"
          class="rounded-lg bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] px-2 py-1.5 text-[10.5px] leading-snug font-medium"
        >
          {statusMsg()}
        </p>
      </Show>
    </div>
  );
};
