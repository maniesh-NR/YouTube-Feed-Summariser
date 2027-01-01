import type { Component } from 'solid-js';
import {
  BookOpen,
  Clock,
  Download,
  ExternalLink,
  Languages,
  RefreshCw,
  Sparkles,
  Terminal
} from 'lucide-solid';
import {
  DECISION_COORDINATOR_MODEL,
  TRANSLATE_TARGET_LANGUAGES
} from '../../utils/userscript-helpers';
import type { TranslationCacheEntry } from '../SimulatorTypes';

export interface SummaryActionAndTranslateBarsProps {
  safeVideoWatchUrl: string | null;
  winMode: 'summary' | 'transcript' | 'podcast';
  closedSummariesCount: number;
  translateTargetLang: string;
  isTranslating: boolean;
  translatingTargetLang: string;
  translationEntry: TranslationCacheEntry | null;
  isShowingTranslation: boolean;
  translatedTranscriptEnabled: boolean;
  decisionCoordinatorEnabled: boolean;
  decisionCoordinatorSessionUnavailable: boolean;
  transcriptMode: 'fast' | 'deep';
  personaLabel: string;
  personaDescription: string;
  effectiveSystemInstruction: string;
  altTitlesEnabled: boolean;
  onToggleReadabilityMode: () => void;
  onToggleExportMenu: () => void;
  onOpenHistory: () => void;
  onChangeTranslateTargetLang?: (lang: string) => void;
  onTranslateActive?: () => void;
  onToggleTranslationView?: () => void;
  onToggleTranslatedTranscript?: () => void;
  onToggleSimDecisionUnavailable?: (val: boolean) => void;
  onSetTranscriptMode: (mode: 'fast' | 'deep') => void;
  onSetAltTitlesEnabled: (enabled: boolean) => void;
}

export const SummaryActionAndTranslateBars: Component<SummaryActionAndTranslateBarsProps> = (props) => {
  return (
    <>
      {/* Quick Window Action Bar */}
      <div class="flex items-center gap-2 p-2.5 bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl text-xs flex-wrap yt-summary-page-bar">
        {props.safeVideoWatchUrl && (
          <a
            href={props.safeVideoWatchUrl}
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-primary-container)] hover:opacity-90 text-[var(--md-sys-color-on-primary-container)] border border-[var(--md-sys-color-primary)]/30 transition-opacity font-medium yt-open-video-pill"
            title="Open this YouTube video in a new tab"
          >
            <ExternalLink class="w-3.5 h-3.5" />
            <span>Open video in new tab</span>
          </a>
        )}
        <button
          type="button"
          onClick={props.onToggleReadabilityMode}
          class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-secondary-container)] hover:opacity-90 text-[var(--md-sys-color-on-secondary-container)] border border-[var(--md-sys-color-outline-variant)] transition-opacity font-medium yt-readability-pill cursor-pointer"
          title="Clean typography readability view"
        >
          <BookOpen class="w-3.5 h-3.5" />
          <span>Readability view</span>
        </button>
        <button
          type="button"
          onClick={props.onToggleExportMenu}
          class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] transition-colors font-medium yt-export-pill cursor-pointer"
          title="Export formatted summary or transcript"
        >
          <Download class="w-3.5 h-3.5" />
          <span>Export</span>
        </button>
        <button
          type="button"
          onClick={props.onOpenHistory}
          class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-tertiary-container)] hover:opacity-90 text-[var(--md-sys-color-on-tertiary-container)] border border-[var(--md-sys-color-tertiary)]/30 transition-opacity font-medium yt-history-pill tabular-nums cursor-pointer"
          title="Browse previous summaries that were closed"
        >
          <Clock class="w-3.5 h-3.5" />
          <span>Previous summaries ({props.closedSummariesCount})</span>
        </button>
      </div>

      {/* Translate & Coordinator Action Bar */}
      <div
        data-testid="translate-bar"
        class="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl text-xs yt-translate-bar"
      >
        <div class="flex flex-wrap items-center gap-2">
          <span class="inline-flex items-center gap-1 font-semibold text-[var(--md-sys-color-primary)]">
            <Languages class="w-3.5 h-3.5" />
            <span>Translate:</span>
          </span>
          <select
            aria-label="Translate target language"
            data-testid="translate-lang-select"
            value={props.translateTargetLang}
            onChange={(e) => props.onChangeTranslateTargetLang?.(e.currentTarget.value)}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2.5 py-1 text-xs text-[var(--md-sys-color-on-surface)] cursor-pointer"
          >
            {TRANSLATE_TARGET_LANGUAGES.map((lang) => (
              <option value={lang}>{lang}</option>
            ))}
          </select>
          <button
            type="button"
            data-testid="translate-action-btn"
            disabled={Boolean(
              props.isTranslating &&
                (!props.translatingTargetLang || props.translatingTargetLang === props.translateTargetLang)
            )}
            onClick={props.onTranslateActive}
            class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer yt-translate-btn"
          >
            {props.isTranslating &&
            (!props.translatingTargetLang || props.translatingTargetLang === props.translateTargetLang) ? (
              <>
                <RefreshCw class="w-3 h-3 animate-spin" />
                <span>Translating&hellip;</span>
              </>
            ) : props.isTranslating ? (
              <span>Translate &rarr; {props.translateTargetLang}</span>
            ) : (
              <span>Translate {props.winMode === 'transcript' ? 'Transcript' : 'Summary'}</span>
            )}
          </button>
          {props.translationEntry?.text && (
            <button
              type="button"
              data-testid="translation-toggle-btn"
              onClick={props.onToggleTranslationView}
              class={`px-2.5 py-1 rounded-full border font-medium cursor-pointer transition-colors yt-translate-view-toggle ${
                props.isShowingTranslation
                  ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border-[var(--md-sys-color-primary)]/40'
                  : 'bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)]'
              }`}
            >
              {props.isShowingTranslation
                ? `Showing ${props.translationEntry?.targetLanguage ?? ''} · Switch to Original`
                : `Show ${props.translationEntry?.targetLanguage ?? ''}`}
            </button>
          )}
          {props.winMode === 'transcript' && props.onToggleTranslatedTranscript && (
            <button
              type="button"
              data-testid="translated-transcript-toggle"
              aria-pressed={props.translatedTranscriptEnabled}
              onClick={props.onToggleTranslatedTranscript}
              class={`px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer yt-translated-tx-toggle ${
                props.translatedTranscriptEnabled
                  ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40'
                  : 'bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)]'
              }`}
              title="Auto-translate transcripts via gemini-3.5-live-translate-preview"
            >
              {props.translatedTranscriptEnabled ? 'Translated Transcript: ON' : 'Translated Transcript'}
            </button>
          )}
        </div>

        <div class="flex items-center gap-2 text-[11px]">
          <span
            data-testid="win-decision-status"
            class={`px-2 py-0.5 rounded-full border font-mono ${
              !props.decisionCoordinatorEnabled
                ? 'bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)]'
                : props.decisionCoordinatorSessionUnavailable
                ? 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] border-[var(--md-sys-color-warning)]/40'
                : 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] border-[var(--md-sys-color-success)]/40'
            }`}
          >
            {!props.decisionCoordinatorEnabled
              ? 'Ladder Routing'
              : props.decisionCoordinatorSessionUnavailable
              ? `${DECISION_COORDINATOR_MODEL} unavailable -> Ladder`
              : `${DECISION_COORDINATOR_MODEL}: Active`}
          </span>
          {props.onToggleSimDecisionUnavailable && props.decisionCoordinatorEnabled && (
            <label class="inline-flex items-center gap-1 cursor-pointer text-[var(--md-sys-color-on-surface-variant)] select-none">
              <input
                type="checkbox"
                data-testid="sim-decision-unavailable"
                checked={props.decisionCoordinatorSessionUnavailable}
                onChange={(e) => props.onToggleSimDecisionUnavailable?.(e.currentTarget.checked)}
                class="rounded accent-[var(--md-sys-color-primary)]"
              />
              <span>Sim {DECISION_COORDINATOR_MODEL} offline</span>
            </label>
          )}
        </div>
      </div>

      {/* Settings & Live System Prompt Inspector */}
      <div class="bg-[var(--md-sys-color-surface-container)] rounded-2xl p-4 border border-[var(--md-sys-color-outline-variant)] space-y-3 yt-transcript-processing-panel-settings">
        <div class="flex items-center justify-between flex-wrap gap-2.5">
          <div class="flex items-center gap-2">
            <Sparkles class="w-4 h-4 text-[var(--md-sys-color-primary)]" />
            <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
              Transcript Processing &amp; Persona
            </span>
            <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {props.transcriptMode === 'fast' ? 'Fast (Concise)' : 'Deep (Detailed)'} &middot;{' '}
              {props.personaLabel}
            </span>
          </div>

          <div class="inline-flex rounded-full bg-[var(--md-sys-color-surface-container-high)] p-1 border border-[var(--md-sys-color-outline-variant)]">
            <button
              type="button"
              onClick={() => props.onSetTranscriptMode('fast')}
              class={`px-3 py-1 rounded-full text-xs font-medium transition-all yt-tp-fast-btn cursor-pointer ${
                props.transcriptMode === 'fast'
                  ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-bold shadow-xs active'
                  : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              Fast (Concise)
            </button>
            <button
              type="button"
              onClick={() => props.onSetTranscriptMode('deep')}
              class={`px-3 py-1 rounded-full text-xs font-medium transition-all yt-tp-deep-btn cursor-pointer ${
                props.transcriptMode === 'deep'
                  ? 'bg-[var(--md-sys-color-tertiary)] text-[var(--md-sys-color-on-primary)] font-bold shadow-xs active'
                  : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              Deep (Detailed)
            </button>
          </div>
        </div>

        <div class="bg-[var(--md-sys-color-surface-container-low)] rounded-xl p-3 border border-[var(--md-sys-color-outline-variant)] text-[11px] font-mono text-[var(--md-sys-color-on-surface)] space-y-1.5">
          <div class="flex flex-wrap items-center justify-between gap-1.5 text-[10px] uppercase font-bold text-[var(--md-sys-color-on-surface-variant)] tracking-wider">
            <span class="flex items-center gap-1.5 text-[var(--md-sys-color-primary)] whitespace-nowrap">
              <Terminal class="w-3.5 h-3.5 flex-shrink-0" />
              <span>System Prompt Passed to Gemini</span>
            </span>
            <span class="text-[var(--md-sys-color-on-surface-variant)] font-normal font-sans lowercase truncate max-w-full">
              systemInstruction.parts[0]
            </span>
          </div>
          <p class="text-[var(--md-sys-color-on-surface)] leading-relaxed font-sans text-xs italic bg-[var(--md-sys-color-surface-container)] p-2.5 rounded-xl border border-[var(--md-sys-color-outline-variant)] yt-system-prompt-preview whitespace-pre-line">
            &ldquo;{props.effectiveSystemInstruction}&rdquo;
          </p>
          <div class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] font-sans">
            Active persona directive: {props.personaDescription}
          </div>
        </div>

        <label class="flex items-center justify-between gap-3 pt-2 border-t border-[var(--md-sys-color-outline-variant)] cursor-pointer text-xs text-[var(--md-sys-color-on-surface)]">
          <span class="font-medium">
            Auto-replace clickbait feed titles with AI titles (yields to DeArrow)
          </span>
          <input
            type="checkbox"
            checked={props.altTitlesEnabled}
            onChange={(e) => props.onSetAltTitlesEnabled(e.currentTarget.checked)}
            aria-label="Window Alternative AI Titles Setting"
            class="rounded accent-[var(--md-sys-color-primary)] focus:ring-0 focus:ring-offset-0 w-3.5 h-3.5 cursor-pointer yt-window-alt-titles-setting"
          />
        </label>
      </div>
    </>
  );
};
