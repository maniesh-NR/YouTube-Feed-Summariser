import { For, Show, createSignal } from 'solid-js';
import {
  BUILTIN_PROMPT_TEMPLATES,
  MAX_PROMPT_TEMPLATE_DESC_CHARS,
  MAX_PROMPT_TEMPLATE_INSTRUCTION_CHARS,
  MAX_PROMPT_TEMPLATE_LABEL_CHARS,
  deleteCustomPromptTemplate,
  exportCustomPromptTemplatesBackup,
  parseCustomPromptTemplatesImport,
  resolveActivePromptTemplate,
  upsertCustomPromptTemplate,
  type PromptTemplatesImportMode,
  type SummaryPromptTemplate
} from '../../utils/userscript-helpers';
import { copyTextWithFallback } from '../../utils/clipboard';

export interface PromptTemplatesManagerProps {
  customPromptTemplates: SummaryPromptTemplate[];
  onSetCustomPromptTemplates: (next: SummaryPromptTemplate[]) => void;
  activePromptTemplateId: string;
  onSetActivePromptTemplateId: (id: string) => void;
}

export function PromptTemplatesManager(props: PromptTemplatesManagerProps) {
  const [editingId, setEditingId] = createSignal('');
  const [nameDraft, setNameDraft] = createSignal('');
  const [descDraft, setDescDraft] = createSignal('');
  const [instructionDraft, setInstructionDraft] = createSignal('');
  const [status, setStatus] = createSignal<{ kind: 'ok' | 'error'; message: string } | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = createSignal('');
  const [importMode, setImportMode] = createSignal<PromptTemplatesImportMode>('merge');
  const [showPasteImport, setShowPasteImport] = createSignal(false);
  const [pasteDraft, setPasteDraft] = createSignal('');
  let nameInputRef: HTMLInputElement | undefined;
  let fileInputRef: HTMLInputElement | undefined;
  const deleteBtnRefs = new Map<string, HTMLButtonElement>();

  const resetForm = () => {
    setEditingId('');
    setNameDraft('');
    setDescDraft('');
    setInstructionDraft('');
  };

  const handleApplyTemplate = (id: string) => {
    const resolved = resolveActivePromptTemplate(id, props.customPromptTemplates);
    const nextId = resolved ? resolved.id : '';
    props.onSetActivePromptTemplateId(nextId);
    setStatus({
      kind: 'ok',
      message: resolved ? `Applied "${resolved.label}".` : 'Reset to default summary prompt.'
    });
  };

  const handleSave = () => {
    const result = upsertCustomPromptTemplate(props.customPromptTemplates, {
      id: editingId() || undefined,
      label: nameDraft(),
      description: descDraft(),
      instruction: instructionDraft()
    });
    if (result.error || !result.template) {
      setStatus({ kind: 'error', message: result.error || 'Could not save template.' });
      return;
    }
    const wasEdit = Boolean(editingId());
    props.onSetCustomPromptTemplates(result.templates);
    props.onSetActivePromptTemplateId(result.template.id);
    resetForm();
    setStatus({
      kind: 'ok',
      message: `${wasEdit ? 'Updated' : 'Saved'} and applied "${result.template.label}".`
    });
  };

  const handleEdit = (tpl: SummaryPromptTemplate) => {
    setPendingDeleteId('');
    setEditingId(tpl.id);
    setNameDraft(tpl.label);
    setDescDraft(tpl.description);
    setInstructionDraft(tpl.instruction);
    setStatus({ kind: 'ok', message: `Editing "${tpl.label}".` });
  };

  const handleConfirmDelete = (tpl: SummaryPromptTemplate) => {
    const next = deleteCustomPromptTemplate(props.customPromptTemplates, tpl.id);
    props.onSetCustomPromptTemplates(next);
    if (props.activePromptTemplateId === tpl.id) {
      props.onSetActivePromptTemplateId('');
    }
    if (editingId() === tpl.id) {
      resetForm();
    }
    deleteBtnRefs.delete(tpl.id);
    setPendingDeleteId('');
    setStatus({ kind: 'ok', message: `Deleted "${tpl.label}".` });
    queueMicrotask(() => {
      nameInputRef?.focus();
    });
  };

  const handleCancelDelete = (id: string) => {
    setPendingDeleteId('');
    queueMicrotask(() => {
      deleteBtnRefs.get(id)?.focus();
    });
  };

  const applyImportJson = (rawText: string) => {
    const res = parseCustomPromptTemplatesImport(
      rawText,
      props.customPromptTemplates,
      importMode()
    );
    if (!res.ok) {
      setStatus({ kind: 'error', message: res.error || 'Failed to import prompt templates.' });
      return;
    }
    props.onSetCustomPromptTemplates(res.templates);
    if (
      props.activePromptTemplateId &&
      !resolveActivePromptTemplate(props.activePromptTemplateId, res.templates)
    ) {
      props.onSetActivePromptTemplateId('');
    }
    const parts: string[] = [];
    if (res.mode === 'replace') {
      parts.push(`Replaced list with ${res.importedCount} template(s)`);
    } else {
      if (res.importedCount > 0) parts.push(`imported ${res.importedCount}`);
      if (res.replacedCount > 0) parts.push(`updated ${res.replacedCount}`);
    }
    if (res.skippedCount > 0) parts.push(`skipped ${res.skippedCount}`);
    const summary = parts.length > 0 ? parts.join(', ') : 'Done';
    setStatus({
      kind: 'ok',
      message: `${summary.charAt(0).toUpperCase() + summary.slice(1)}.`
    });
    setPasteDraft('');
    setShowPasteImport(false);
  };

  const handleExportJsonFile = () => {
    if (props.customPromptTemplates.length === 0) {
      setStatus({ kind: 'error', message: 'No custom prompt templates to export yet.' });
      return;
    }
    try {
      const payload = exportCustomPromptTemplatesBackup(props.customPromptTemplates);
      const jsonText = JSON.stringify(payload, null, 2);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const filename = `prompt-templates-${dateStamp}.json`;
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus({ kind: 'ok', message: `Exported ${payload.count} template(s) to ${filename}.` });
    } catch {
      setStatus({ kind: 'error', message: 'Failed to export prompt templates file.' });
    }
  };

  const handleCopyJson = async () => {
    if (props.customPromptTemplates.length === 0) {
      setStatus({ kind: 'error', message: 'No custom prompt templates to copy yet.' });
      return;
    }
    const payload = exportCustomPromptTemplatesBackup(props.customPromptTemplates);
    const result = await copyTextWithFallback(JSON.stringify(payload, null, 2));
    if (result.ok) {
      setStatus({ kind: 'ok', message: `Copied ${payload.count} template(s) as JSON.` });
    } else {
      setStatus({ kind: 'error', message: 'Clipboard copy unavailable. Use Export .json instead.' });
    }
  };

  const handleFileImport = (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 512 * 1024) {
      setStatus({ kind: 'error', message: 'Template JSON file is too large (max 512 KB).' });
      return;
    }
    file
      .text()
      .then((text) => applyImportJson(text))
      .catch(() => setStatus({ kind: 'error', message: 'Could not read selected file.' }));
  };

  return (
    <div
      data-testid="prompt-templates-manager"
      class="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl p-3 space-y-3 yt-template-manager"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <label class="flex flex-col sm:flex-row sm:items-center gap-1.5 text-xs flex-1 min-w-0">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium whitespace-nowrap">
            Active Prompt Template
          </span>
          <select
            aria-label="Active Summary Prompt Template"
            data-setting="active-prompt-template"
            value={props.activePromptTemplateId}
            onChange={(e) => handleApplyTemplate(e.currentTarget.value)}
            class="m3-select yt-settings-template-select bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)] sm:max-w-[260px]"
          >
            <option value="">Template: Default</option>
            <optgroup label="Quick Presets">
              <For each={BUILTIN_PROMPT_TEMPLATES}>
                {(tpl) => <option value={tpl.id}>{tpl.label}</option>}
              </For>
            </optgroup>
            <Show when={props.customPromptTemplates.length > 0}>
              <optgroup label="My Templates">
                <For each={props.customPromptTemplates}>
                  {(tpl) => <option value={tpl.id}>{tpl.label}</option>}
                </For>
              </optgroup>
            </Show>
          </select>
        </label>
      </div>

      {/* Quick Preset Chips */}
      <div
        role="group"
        aria-label="Quick Prompt Presets"
        class="flex flex-wrap gap-1.5 yt-template-preset-chips"
      >
        <button
          type="button"
          data-template-preset-id=""
          aria-pressed={!props.activePromptTemplateId}
          onClick={() => handleApplyTemplate('')}
          class={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-colors yt-template-chip ${
            !props.activePromptTemplateId
              ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border-[var(--md-sys-color-primary)]/50 font-semibold active'
              : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
          }`}
        >
          Default
        </button>
        <For each={BUILTIN_PROMPT_TEMPLATES}>
          {(preset) => (
            <button
              type="button"
              data-template-preset-id={preset.id}
              aria-pressed={props.activePromptTemplateId === preset.id}
              title={preset.description}
              onClick={() => handleApplyTemplate(preset.id)}
              class={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-colors yt-template-chip ${
                props.activePromptTemplateId === preset.id
                  ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border-[var(--md-sys-color-primary)]/50 font-semibold active'
                  : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              {preset.label}
            </button>
          )}
        </For>
      </div>

      {/* Custom Template List */}
      <div class="space-y-1.5 yt-template-custom-list">
        <Show
          when={props.customPromptTemplates.length > 0}
          fallback={
            <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] yt-template-empty">
              No custom prompt templates yet. Create one below or pick a quick preset above.
            </p>
          }
        >
          <For each={props.customPromptTemplates}>
            {(tpl) => (
              <div
                data-custom-template-id={tpl.id}
                class={`flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-xs yt-template-item ${
                  props.activePromptTemplateId === tpl.id
                    ? 'border-[var(--md-sys-color-primary)]/55 bg-[var(--md-sys-color-secondary-container)]/35 active'
                    : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)]'
                }`}
              >
                <div class="min-w-0 flex-1">
                  <div class="font-semibold text-[var(--md-sys-color-on-surface)] truncate">
                    {tpl.label}
                  </div>
                  <Show when={tpl.description}>
                    <div class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] truncate">
                      {tpl.description}
                    </div>
                  </Show>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleApplyTemplate(tpl.id)}
                    class="px-2 py-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[11px] font-medium cursor-pointer"
                  >
                    {props.activePromptTemplateId === tpl.id ? 'Active' : 'Use'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEdit(tpl)}
                    class="px-2 py-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[11px] font-medium cursor-pointer"
                  >
                    Edit
                  </button>
                  <Show
                    when={pendingDeleteId() === tpl.id}
                    fallback={
                      <button
                        ref={(el) => { deleteBtnRefs.set(tpl.id, el); }}
                        type="button"
                        data-testid={`delete-template-${tpl.id}`}
                        onClick={() => setPendingDeleteId(tpl.id)}
                        class="px-2 py-1 rounded-lg border border-[var(--md-sys-color-error)]/40 text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)] text-[11px] font-medium cursor-pointer"
                      >
                        Delete
                      </button>
                    }
                  >
                    <button
                      type="button"
                      data-testid={`confirm-delete-template-${tpl.id}`}
                      onClick={() => handleConfirmDelete(tpl)}
                      class="px-2 py-1 rounded-lg bg-[var(--md-sys-color-error)] text-[var(--md-sys-color-on-error)] text-[11px] font-semibold cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      data-testid={`cancel-delete-template-${tpl.id}`}
                      onClick={() => handleCancelDelete(tpl.id)}
                      class="px-2 py-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] text-[11px] font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                  </Show>
                </div>
              </div>
            )}
          </For>
        </Show>
      </div>

      {/* Add / Edit Custom Template Form */}
      <div class="pt-2 border-t border-[var(--md-sys-color-outline-variant)] space-y-2 yt-template-form">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            ref={(el) => { nameInputRef = el; }}
            type="text"
            aria-label="Prompt template name"
            data-testid="prompt-template-name-input"
            value={nameDraft()}
            maxLength={MAX_PROMPT_TEMPLATE_LABEL_CHARS}
            onInput={(e) => setNameDraft(e.currentTarget.value)}
            placeholder="Template name (e.g. Investor Brief)"
            class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          />
          <input
            type="text"
            aria-label="Prompt template description"
            data-testid="prompt-template-desc-input"
            value={descDraft()}
            maxLength={MAX_PROMPT_TEMPLATE_DESC_CHARS}
            onInput={(e) => setDescDraft(e.currentTarget.value)}
            placeholder="Optional short description"
            class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          />
        </div>
        <textarea
          aria-label="Prompt template instructions"
          data-testid="prompt-template-instruction-input"
          rows={3}
          maxLength={MAX_PROMPT_TEMPLATE_INSTRUCTION_CHARS}
          value={instructionDraft()}
          onInput={(e) => setInstructionDraft(e.currentTarget.value)}
          placeholder="Extra prompt instructions appended when summarizing..."
          class="w-full resize-y bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
        />
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="prompt-template-save-btn"
            onClick={handleSave}
            class="px-3 py-1.5 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] text-xs font-semibold cursor-pointer hover:opacity-90"
          >
            {editingId() ? 'Update Template' : 'Save Template'}
          </button>
          <Show when={editingId()}>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setStatus(null);
              }}
              class="px-3 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
          </Show>
          <Show when={status()}>
            <span
              role="status"
              aria-live="polite"
              data-testid="prompt-template-status"
              class={`text-[11px] ${
                status()!.kind === 'error'
                  ? 'text-[var(--md-sys-color-error)]'
                  : 'text-[var(--md-sys-color-on-surface-variant)]'
              }`}
            >
              {status()!.message}
            </span>
          </Show>
        </div>
      </div>

      {/* Export & Import JSON Controls */}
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
            onClick={handleCopyJson}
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
    </div>
  );
}
