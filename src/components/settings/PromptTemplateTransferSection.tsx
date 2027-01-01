import { Show, createSignal, type Component } from 'solid-js';
import {
  exportCustomPromptTemplatesBackup,
  parseCustomPromptTemplatesImport,
  type PromptTemplatesImportMode,
  type SummaryPromptTemplate
} from '../../utils/userscript-helpers';
import { copyTextWithFallback } from '../../utils/clipboard';

export interface PromptTemplateTransferSectionProps {
  customPromptTemplates: SummaryPromptTemplate[];
  activePromptTemplateId: string;
  onSetCustomPromptTemplates: (templates: SummaryPromptTemplate[]) => void;
  onSetActivePromptTemplateId: (id: string) => void;
  onSetStatus: (status: { kind: 'ok' | 'error'; message: string } | null) => void;
}

export const PromptTemplateTransferSection: Component<PromptTemplateTransferSectionProps> = (props) => {
  const [importMode, setImportMode] = createSignal<PromptTemplatesImportMode>('merge');
  const [showPasteImport, setShowPasteImport] = createSignal(false);
  const [pasteDraft, setPasteDraft] = createSignal('');
  let fileInputRef: HTMLInputElement | undefined;

  const applyImportJson = (rawText: string) => {
    const res = parseCustomPromptTemplatesImport(
      rawText,
      props.customPromptTemplates,
      importMode()
    );
    if (!res.ok) {
      props.onSetStatus({ kind: 'error', message: res.error || 'Failed to import prompt templates.' });
      return;
    }
    props.onSetCustomPromptTemplates(res.templates);
    if (
      props.activePromptTemplateId &&
      !res.templates.some((t) => t.id === props.activePromptTemplateId)
    ) {
      props.onSetActivePromptTemplateId('');
    }
    setPasteDraft('');
    setShowPasteImport(false);
    props.onSetStatus({
      kind: 'ok',
      message: `Imported ${res.importedCount} template${
        res.importedCount === 1 ? '' : 's'
      } (${res.mode === 'replace' ? 'replaced all' : 'merged'}).`
    });
  };

  const handleExportJsonFile = () => {
    const payload = exportCustomPromptTemplatesBackup(props.customPromptTemplates);
    const jsonStr = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const dateStr = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `youtube-summary-templates-${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
    props.onSetStatus({
      kind: 'ok',
      message: `Exported ${props.customPromptTemplates.length} template${
        props.customPromptTemplates.length === 1 ? '' : 's'
      } to JSON.`
    });
  };

  const handleCopyJson = async () => {
    const payload = exportCustomPromptTemplatesBackup(props.customPromptTemplates);
    const jsonStr = JSON.stringify(payload, null, 2);
    const ok = await copyTextWithFallback(jsonStr);
    props.onSetStatus({
      kind: ok ? 'ok' : 'error',
      message: ok ? 'Copied template backup JSON to clipboard.' : 'Failed to copy template JSON.'
    });
  };

  const handleFileImport = (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      applyImportJson(raw);
      input.value = '';
    };
    reader.onerror = () => {
      props.onSetStatus({ kind: 'error', message: 'Failed to read file.' });
      input.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <div class="pt-2 border-t border-[var(--md-sys-color-outline-variant)] space-y-2 yt-template-transfer">
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          data-testid="prompt-templates-export-btn"
          onClick={handleExportJsonFile}
          class="px-2.5 py-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[11px] font-medium cursor-pointer"
        >
          Export .json
        </button>
        <button
          type="button"
          data-testid="prompt-templates-copy-btn"
          onClick={() => void handleCopyJson()}
          class="px-2.5 py-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[11px] font-medium cursor-pointer"
        >
          Copy JSON
        </button>
        <button
          type="button"
          data-testid="prompt-templates-import-file-btn"
          onClick={() => fileInputRef?.click()}
          class="px-2.5 py-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[11px] font-medium cursor-pointer"
        >
          Import .json
        </button>
        <button
          type="button"
          data-testid="prompt-templates-paste-toggle-btn"
          aria-expanded={showPasteImport()}
          onClick={() => setShowPasteImport((v) => !v)}
          class="px-2.5 py-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[11px] font-medium cursor-pointer"
        >
          {showPasteImport() ? 'Hide Paste' : 'Paste JSON'}
        </button>
        <select
          aria-label="Prompt template import mode"
          data-testid="prompt-templates-import-mode"
          value={importMode()}
          onChange={(e) => setImportMode(e.currentTarget.value === 'replace' ? 'replace' : 'merge')}
          class="m3-select ml-auto bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2 py-1 text-[11px] text-[var(--md-sys-color-on-surface)]"
        >
          <option value="merge">Import: Merge</option>
          <option value="replace">Import: Replace</option>
        </select>
        <input
          ref={(el) => { fileInputRef = el; }}
          type="file"
          accept=".json,application/json"
          class="hidden"
          data-testid="prompt-templates-file-input"
          onChange={handleFileImport}
        />
      </div>
      <Show when={showPasteImport()}>
        <div class="space-y-1.5" data-testid="prompt-templates-paste-panel">
          <textarea
            rows={3}
            aria-label="Paste prompt templates JSON"
            data-testid="prompt-templates-paste-input"
            value={pasteDraft()}
            onInput={(e) => setPasteDraft(e.currentTarget.value)}
            placeholder='Paste exported JSON backup or [{"id":"brief","label":"Brief","instruction":"..."}]'
            class="w-full resize-y font-mono bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-[11px] text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          />
          <div class="flex items-center gap-2">
            <button
              type="button"
              data-testid="prompt-templates-paste-apply-btn"
              onClick={() => applyImportJson(pasteDraft())}
              class="px-2.5 py-1 rounded-full bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] text-[11px] font-semibold cursor-pointer"
            >
              Apply JSON
            </button>
            <button
              type="button"
              onClick={() => {
                setPasteDraft('');
                setShowPasteImport(false);
              }}
              class="px-2.5 py-1 rounded-full border border-[var(--md-sys-color-outline-variant)] text-[11px] font-medium cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      </Show>
    </div>
  );
};
