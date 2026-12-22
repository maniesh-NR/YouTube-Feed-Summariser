import { For, Show } from 'solid-js';
import {
  KeyRound,
  RefreshCw,
  Trash2,
  X,
  ShieldAlert,
  Download,
  Copy,
  Upload
} from 'lucide-solid';
import type { KeysModelsTabSectionProps } from './types';

export function KeysModelsTabSection(props: KeysModelsTabSectionProps) {
  return (
    <section
      data-settings-cat="keys"
      class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-4 space-y-4 yt-settings-section-card"
    >
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-primary)] flex items-center gap-1.5">
          <KeyRound class="w-3.5 h-3.5" />
          <span>API Keys &amp; Custom Gemini Models</span>
        </h3>
        <button
          type="button"
          onClick={props.onRefreshModels}
          class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-xs font-medium cursor-pointer yt-refresh-models-btn"
        >
          <RefreshCw class="w-3 h-3" />
          <span>Refresh Models</span>
        </button>
      </div>

      {/* Stored API Keys */}
      <div class="space-y-2">
        <div class="text-xs font-medium text-[var(--md-sys-color-on-surface)]">Local API Key Profiles</div>
        {props.apiKeys.length === 0 ? (
          <div class="text-xs text-[var(--md-sys-color-on-surface-variant)] italic">
            No API key profiles configured in this browser.
          </div>
        ) : (
          <div class="space-y-1.5">
            <For each={props.apiKeys}>
              {(k) => (
                <div
                  class="flex items-center gap-2 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-3 py-1.5 text-xs"
                >
                  <input
                    type="text"
                    value={k.name}
                    onInput={(e) => props.onRenameApiKey(k.id, e.currentTarget.value)}
                    aria-label={`API key nickname ${k.name}`}
                    class="flex-1 min-w-0 bg-transparent border-b border-transparent focus:border-[var(--md-sys-color-primary)] focus:outline-none text-xs"
                  />
                  <span class="font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                    ••••{k.key.slice(-4)}
                  </span>
                  <button
                    type="button"
                    onClick={() => props.onDeleteApiKey(k.id)}
                    aria-label={`Delete API key ${k.name}`}
                    class="p-1 text-[var(--md-sys-color-error)] hover:opacity-80 cursor-pointer"
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </For>
          </div>
        )}

        <div class="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={props.newKeyName}
            onInput={(e) => props.setNewKeyName(e.currentTarget.value)}
            placeholder="Key nickname (e.g. Personal)"
            aria-label="New API key nickname"
            class="flex-1 min-w-[130px] bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          />
          <input
            type="password"
            value={props.newKeyValue}
            onInput={(e) => props.setNewKeyValue(e.currentTarget.value)}
            placeholder="AIzaSy..."
            aria-label="New API key secret"
            class="flex-1 min-w-[160px] bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          />
          <button
            type="button"
            onClick={() => {
              const raw = props.newKeyValue.trim();
              if (!raw) return;
              props.onAddApiKey(props.newKeyName.trim() || `Key ${props.apiKeys.length + 1}`, raw);
              props.setNewKeyName('');
              props.setNewKeyValue('');
            }}
            class="px-3 py-1.5 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] text-xs font-semibold cursor-pointer hover:opacity-90"
          >
            Add Key
          </button>
        </div>
      </div>

      {/* Custom Gemini Models */}
      <div class="space-y-2 pt-2 border-t border-[var(--md-sys-color-outline-variant)]">
        <div class="text-xs font-medium text-[var(--md-sys-color-on-surface)]">Custom Gemini Models</div>
        {props.customModels.length === 0 ? (
          <div class="text-xs text-[var(--md-sys-color-on-surface-variant)] italic">
            No custom model IDs added.
          </div>
        ) : (
          <div class="flex flex-wrap gap-1.5">
            {props.customModels.map((mid) => (
              <div
                class="inline-flex items-center gap-1.5 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-3 py-1 text-xs"
              >
                <span class="font-mono">{mid}</span>
                <button
                  type="button"
                  onClick={() => props.onRemoveCustomModel(mid)}
                  aria-label={`Remove custom model ${mid}`}
                  class="text-[var(--md-sys-color-error)] hover:opacity-80 cursor-pointer"
                >
                  <X class="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div class="flex items-center gap-2">
          <input
            type="text"
            value={props.newCustomModel}
            onInput={(e) => props.setNewCustomModel(e.currentTarget.value)}
            placeholder="Custom model ID (e.g. gemini-3.8-flash)"
            aria-label="Custom Gemini model ID"
            data-setting="custom-model-input"
            class="flex-1 min-w-0 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          />
          <button
            type="button"
            data-setting="add-custom-model-btn"
            onClick={() => {
              const clean = props.newCustomModel.trim();
              if (!clean) return;
              props.onAddCustomModel(clean);
              props.setNewCustomModel('');
            }}
            class="px-3 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-xs font-medium cursor-pointer"
          >
            Add Model
          </button>
        </div>
      </div>

      {/* Export & Import Settings */}
      <div
        ref={(el) => { props.transferCardRef.current = el; }}
        data-setting="settings-transfer-card"
        class="space-y-3 pt-3 border-t border-[var(--md-sys-color-outline-variant)] yt-settings-transfer-card"
      >
        <div>
          <div class="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
            Export &amp; Import Settings
          </div>
          <div class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
            Back up your appearance, summary, title, podcast, and TTS preferences to JSON or restore them on another browser.
          </div>
        </div>

        <label class="flex items-center justify-between gap-3 rounded-xl bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] px-3 py-2 text-xs cursor-pointer select-none">
          <div>
            <div class="font-medium text-[var(--md-sys-color-on-surface)]">
              Include API keys in export
            </div>
            <div class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
              Off by default for safety. Turn on only if migrating keys to a trusted device.
            </div>
          </div>
          <input
            type="checkbox"
            aria-label="Include API keys in export"
            data-setting="export-include-keys"
            checked={props.includeApiKeysInExport}
            onChange={(e) => props.setIncludeApiKeysInExport(e.currentTarget.checked)}
            class="rounded accent-[var(--md-sys-color-primary)] yt-export-include-keys-checkbox"
          />
        </label>

        {props.includeApiKeysInExport && (
          <div class="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
            <ShieldAlert class="w-4 h-4 shrink-0" />
            <span>Exported file will contain plaintext Gemini API keys ({props.apiKeys.length} profile{props.apiKeys.length === 1 ? '' : 's'}). Keep it private.</span>
          </div>
        )}

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-setting="export-settings-btn"
            onClick={props.triggerDownloadSettings}
            class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] text-xs font-semibold hover:opacity-90 cursor-pointer yt-export-settings-btn"
          >
            <Download class="w-3.5 h-3.5" />
            <span>Export Settings (.json)</span>
          </button>
          <button
            type="button"
            data-setting="copy-settings-btn"
            onClick={props.triggerCopyExportJson}
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-xs font-medium cursor-pointer yt-copy-settings-btn"
          >
            <Copy class="w-3.5 h-3.5" />
            <span>Copy JSON</span>
          </button>
          <input
            ref={(el) => { props.importFileInputRef.current = el; }}
            type="file"
            accept="application/json,.json"
            aria-label="Import settings JSON file"
            data-setting="import-settings-file"
            class="hidden yt-import-settings-file"
            onChange={async (e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = '';
              if (!file) return;
              try {
                const text = await file.text();
                props.handleApplyImportRaw(text);
              } catch (_) {
                // handle error in callback or caller
              }
            }}
          />
          <button
            type="button"
            data-setting="import-settings-btn"
            onClick={() => props.importFileInputRef.current?.click()}
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-xs font-medium cursor-pointer yt-import-settings-btn"
          >
            <Upload class="w-3.5 h-3.5" />
            <span>Import Settings (.json)</span>
          </button>
          <button
            type="button"
            data-setting="import-settings-paste-toggle"
            onClick={() => props.setShowPasteImportBox(!props.showPasteImportBox)}
            class="px-3 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-xs font-medium cursor-pointer"
          >
            {props.showPasteImportBox ? 'Hide JSON Box' : 'Paste JSON'}
          </button>
        </div>

        {props.showPasteImportBox && (
          <div class="space-y-2 rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-3">
            <textarea
              value={props.pasteImportText}
              onInput={(e) => props.setPasteImportText(e.currentTarget.value)}
              rows={4}
              placeholder='Paste exported settings JSON ({ "format": "yt-feed-summariser-settings", ... })'
              aria-label="Paste exported settings JSON"
              data-setting="import-settings-json-input"
              class="w-full bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2.5 py-2 text-[11px] font-mono text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
            />
            <div class="flex justify-end gap-2">
              <button
                type="button"
                data-setting="apply-import-json-btn"
                onClick={() => props.handleApplyImportRaw(props.pasteImportText)}
                class="px-3.5 py-1 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] text-xs font-semibold hover:opacity-90 cursor-pointer"
              >
                Apply Imported JSON
              </button>
            </div>
          </div>
        )}

        {props.transferStatus && (
          <div
            role="status"
            data-testid="settings-transfer-status"
            class={`rounded-xl px-3 py-2 text-xs border ${
              props.transferStatus.kind === 'error'
                ? 'border-[var(--md-sys-color-error)]/40 bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
                : 'border-[var(--md-sys-color-primary)]/40 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
            } yt-settings-transfer-status`}
          >
            {props.transferStatus.message}
          </div>
        )}
      </div>
    </section>
  );
}
