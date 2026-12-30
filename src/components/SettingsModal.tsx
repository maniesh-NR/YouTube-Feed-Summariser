import { Show, createEffect, createMemo, createSignal, on, onCleanup, type Component } from 'solid-js';
import {
  X,
  Search,
  SlidersHorizontal,
  GripVertical
} from 'lucide-solid';
import { useFocusTrap } from '../hooks/useFocusTrap';
import {
  computeTieredOverlayZIndex,
  resolveOverlayAriaAttrs,
  rankBrowserSpeechVoices,
  normalizeAccentColorHex,
  hexToColorWheelPoint,
  colorWheelPointToHex,
  formatSettingsSearchSummary,
  tokenizeSettingsSearch
} from '../utils/userscript-helpers';
import { AppearanceTabSection } from './settings/AppearanceTabSection';
import { SummariesTabSection } from './settings/SummariesTabSection';
import { TitlesTabSection } from './settings/TitlesTabSection';
import { PodcastTabSection } from './settings/PodcastTabSection';
import { TranscriptTtsTabSection } from './settings/TranscriptTtsTabSection';
import { HistoryTabSection } from './settings/HistoryTabSection';
import { applySettingsRowDomFilter } from './settings/settings-row-filter';
import { KeysModelsTabSection } from './settings/KeysModelsTabSection';
import {
  BUILTIN_SUMMARY_MODELS,
  SETTINGS_RESIZE_HANDLES,
  type SettingsModalProps
} from './settings/settings-modal-types';
import {
  copySettingsPayload,
  downloadSettingsPayload,
  formatImportSettingsStatus,
  type TransferStatus
} from './settings/settings-transfer';
import {
  AI_VOICE_OPTIONS,
  SETTINGS_CATEGORIES,
  type SettingsCategory,
  type StoredApiKeyEntry,
  type SummaryDefaultOpts
} from './settings/types';

export type { SummaryDefaultOpts, StoredApiKeyEntry, SettingsCategory, SettingsModalProps };
export { AI_VOICE_OPTIONS, SETTINGS_CATEGORIES };

export const SettingsModal: Component<SettingsModalProps> = (props) => {
  const [activeCategory, setActiveCategory] = createSignal<SettingsCategory>('all');
  const [searchQuery, setSearchQuery] = createSignal('');
  const [matchedSectionCount, setMatchedSectionCount] = createSignal<number>(SETTINGS_CATEGORIES.length - 1);
  const [matchedRowCount, setMatchedRowCount] = createSignal<number>(0);
  const [newRuleChannel, setNewRuleChannel] = createSignal('');
  const [newRuleAction, setNewRuleAction] = createSignal<'exempt' | 'force_ai'>('exempt');
  const [newKeyName, setNewKeyName] = createSignal('');
  const [newKeyValue, setNewKeyValue] = createSignal('');
  const [newCustomModel, setNewCustomModel] = createSignal('');
  const [newVoiceName, setNewVoiceName] = createSignal('');
  const [newVoiceBase, setNewVoiceBase] = createSignal('Kore');
  const [newVoiceStylePrompt, setNewVoiceStylePrompt] = createSignal('');
  const [hexDraft, setHexDraft] = createSignal<string | null>(null);
  const [includeApiKeysInExport, setIncludeApiKeysInExport] = createSignal(false);
  const [showPasteImportBox, setShowPasteImportBox] = createSignal(false);
  const [pasteImportText, setPasteImportText] = createSignal('');
  const [transferStatus, setTransferStatus] = createSignal<TransferStatus | null>(null);
  const wheelRef = ({ current: null } as { current: HTMLDivElement | null });
  const scrollBodyRef = ({ current: null } as { current: HTMLDivElement | null });
  const searchInputRef = ({ current: null } as { current: HTMLInputElement | null });
  const tabsBarRef = ({ current: null } as { current: HTMLDivElement | null });
  const importFileInputRef = ({ current: null } as { current: HTMLInputElement | null });
  const transferCardRef = ({ current: null } as { current: HTMLDivElement | null });
  const modalBoxRef = ({ current: null } as { current: HTMLDivElement | null });

  useFocusTrap({
    isOpen: () => props.open,
    getContainer: () => modalBoxRef.current,
    shouldYield: () =>
      Boolean(document.querySelector('[data-testid="sim-confirm-dialog-scrim"], .yt-image-lightbox-scrim')),
    skipRestoreOnClose: () =>
      Boolean(document.querySelector('[data-testid="sim-confirm-dialog-scrim"], .yt-image-lightbox-scrim')),
    restoreFallback: () =>
      document.querySelector(
        '.yt-window-focused, .yt-floating-window, .yt-history-dialog-box, [data-ytais-launcher="true"]'
      ) as HTMLElement | null
  });

  const rankedBrowserVoices = createMemo(
    () => rankBrowserSpeechVoices(props.browserVoices)
  );

  const triggerDownloadSettings = () => {
    if (!props.onBuildExportPayload) return;
    setTransferStatus(downloadSettingsPayload(props.onBuildExportPayload(includeApiKeysInExport())));
  };

  const triggerCopyExportJson = async () => {
    if (!props.onBuildExportPayload) return;
    setTransferStatus(await copySettingsPayload(props.onBuildExportPayload(includeApiKeysInExport())));
  };

  const handleApplyImportRaw = (rawText: string) => {
    if (!props.onImportSettingsJson) return;
    const result = props.onImportSettingsJson(rawText);
    setTransferStatus(formatImportSettingsStatus(result));
    if (result.ok) {
      setPasteImportText('');
      setShowPasteImportBox(false);
    }
  };

  const normalizedAccent = createMemo(() => (normalizeAccentColorHex(props.uiAccentColor)));
  const wheelPoint = createMemo(() => (hexToColorWheelPoint(normalizedAccent() || '#93C5FD')));
  const pickAccentAtClientPos = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const r = Math.min(rect.width, rect.height) / 2;
    let nx = (clientX - cx) / r;
    let ny = (clientY - cy) / r;
    const dist = Math.hypot(nx, ny);
    if (dist > 1) {
      nx /= dist;
      ny /= dist;
    }
    setHexDraft(null);
    props.onChangeUiAccentColor(colorWheelPointToHex(nx, ny, 76));
  };

  const hasSearchQuery = createMemo(() => tokenizeSettingsSearch(searchQuery()).length > 0);
  const showSection = (cat: SettingsCategory) =>
    activeCategory() === 'all' || hasSearchQuery() || activeCategory() === cat;

  createEffect(on(() => props.open, (isOpen) => {
    if (isOpen) {
      setSearchQuery('');
    }
  }));

  const applySettingsRowFilter = (rawQ: string) => {
    const res = applySettingsRowDomFilter(scrollBodyRef.current, rawQ);
    if (!res) return;
    setMatchedSectionCount(res.matchedSectionCount);
    setMatchedRowCount(res.matchedRowCount);
  };

  createEffect(() => {
    const isOpen = props.open;
    const rawQ = searchQuery();
    const activeCat = activeCategory();
    if (!isOpen) return;
    queueMicrotask(() => {
      void activeCat;
      applySettingsRowFilter(rawQ);
    });
    const container = scrollBodyRef.current;
    if (!container || typeof MutationObserver === 'undefined' || !tokenizeSettingsSearch(rawQ).length) return;
    let pending = false;
    const observer = new MutationObserver(() => {
      if (pending) return;
      pending = true;
      queueMicrotask(() => {
        pending = false;
        if (props.open && searchQuery() === rawQ) {
          applySettingsRowFilter(rawQ);
        }
      });
    });
    observer.observe(container, { childList: true, subtree: true });
    onCleanup(() => observer.disconnect());
  });

  const handleClearSearch = () => {
    setSearchQuery('');
    if (scrollBodyRef.current) scrollBodyRef.current.scrollTop = 0;
    searchInputRef.current?.focus();
  };

  const handleTabKeyDown = (e: KeyboardEvent, idx: number) => {
    const total = SETTINGS_CATEGORIES.length;
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % total;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + total) % total;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = total - 1;
    if (nextIdx === -1) return;
    e.preventDefault();
    const nextCat = SETTINGS_CATEGORIES[nextIdx].id;
    setActiveCategory(nextCat);
    if (scrollBodyRef.current) scrollBodyRef.current.scrollTop = 0;
    const btn = tabsBarRef.current?.querySelector(`[data-settings-tab="${nextCat}"]`) as HTMLButtonElement | null;
    btn?.focus();
  };

  const allSummaryModels = createMemo(() => (Array.from(new Set([...BUILTIN_SUMMARY_MODELS, ...props.customModels, props.defaultSummaryModel]))));
  const isVideoPage = createMemo(() => (props.currentSimPage.startsWith('/watch') || props.currentSimPage.startsWith('/shorts') || props.currentSimPage.startsWith('/live')));

  const tieredSettingsZ = createMemo(() => (computeTieredOverlayZIndex('settings_modal', Math.max(0, props.zIndex - 100), 'simulator')));
  const settingsAria = resolveOverlayAriaAttrs('settings_modal', 'simulator');

  return (
    <Show when={props.open}>
    <div
      class="fixed inset-0 bg-black/45 backdrop-blur-[1px] yt-key-dialog-scrim yt-settings-dialog-scrim"
      style={{ 'z-index': tieredSettingsZ() }}
      onClick={props.onClose}
      role={settingsAria.role}
      aria-modal={settingsAria.ariaModal}
      aria-label="Settings & Control Center"
    >
      <div
        ref={(el) => { modalBoxRef.current = el; }}
        tabindex={-1}
        onMouseDown={props.onFocus}
        onClick={(e) => e.stopPropagation()}
        style={{
          left: `${props.bounds.left}px`,
          top: `${props.bounds.top}px`,
          width: `${props.bounds.width}px`,
          height: `${props.bounds.height}px`,
          'z-index': tieredSettingsZ(),
          'font-family': 'var(--yt-ui-font, var(--font-sans))',
          'font-size': 'var(--yt-ui-font-size, 14px)'
        }}
        class="fixed bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-primary)]/40 rounded-[24px] shadow-2xl flex flex-col overflow-hidden text-[var(--md-sys-color-on-surface)] yt-key-dialog-box yt-floating-window yt-settings-dialog-box"
      >
        {/* 8-Direction Resize Handles */}
        {SETTINGS_RESIZE_HANDLES.map((h) => (
          <div
            role="separator"
            tabindex={0}
            data-resize-dir={h.dir}
            aria-orientation={h.orientation}
            aria-label={h.label}
            onMouseDown={props.onStartResize(h.dir)}
            onKeyDown={props.onResizeKeyDown(h.dir)}
            class={`absolute focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary)]/25 transition-colors yt-resize-handle ${h.cls}`}
          />
        ))}

        {/* Draggable Titlebar */}
        <div
          onMouseDown={props.onStartDrag}
          class="px-5 py-3.5 border-b border-[var(--md-sys-color-outline-variant)] flex items-center justify-between gap-2 bg-[var(--md-sys-color-surface-container)] cursor-move select-none yt-win-header"
          title="Drag header or use arrow keys on grip to move Settings window"
        >
          <div class="flex items-center gap-2 min-w-0">
            <button
              type="button"
              tabindex={0}
              onKeyDown={props.onGripKeyDown}
              onClick={(e) => e.stopPropagation()}
              class="p-1 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-grab active:cursor-grabbing yt-win-drag-grip"
              aria-label="Move Settings window with arrow keys"
            >
              <GripVertical class="w-4 h-4" />
            </button>
            <div class="min-w-0">
              <h2 class="font-display font-semibold text-base text-[var(--md-sys-color-on-surface)] flex items-center gap-2 truncate">
                <SlidersHorizontal class="w-4 h-4 text-[var(--md-sys-color-primary)] flex-shrink-0" />
                <span class="truncate">Settings &amp; Control Center</span>
              </h2>
              <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5 truncate">
                Theme ({props.effectiveTheme}), summaries, AI titles, podcast, TTS &amp; history dock
              </p>
            </div>
          </div>

          <div class="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              data-setting="jump-export-import-btn"
              onClick={() => {
                setActiveCategory('keys');
                requestAnimationFrame(() => {
                  transferCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                });
              }}
              class="px-2.5 py-1 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[11px] font-medium text-[var(--md-sys-color-on-surface)] transition-colors cursor-pointer yt-jump-export-import-btn"
              title="Jump to Export & Import Settings"
            >
              Export / Import
            </button>
            <button
              type="button"
              onClick={props.onResetAllSettings}
              class="px-2.5 py-1 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[11px] font-medium text-[var(--md-sys-color-on-surface)] transition-colors cursor-pointer yt-reset-all-settings-btn"
              title="Reset all settings to defaults"
            >
              Reset All
            </button>
            <button
              type="button"
              onClick={props.onClose}
              class="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] transition-colors yt-win-btn yt-win-close-btn cursor-pointer"
              title="Close settings"
              aria-label="Close settings"
            >
              <X class="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick Search Bar */}
        <div class="px-5 py-2 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] flex items-center gap-2 yt-settings-search-row">
          <Search class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] shrink-0" aria-hidden="true" />
          <input
            ref={(el) => { searchInputRef.current = el; }}
            type="text"
            value={searchQuery()}
            onInput={(e) => {
              setSearchQuery(e.currentTarget.value);
              if (scrollBodyRef.current) scrollBodyRef.current.scrollTop = 0;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && searchQuery()) {
                e.preventDefault();
                e.stopPropagation();
                handleClearSearch();
              }
            }}
            placeholder="Search settings (e.g. theme, template, dearrow, voice, api key)…"
            aria-label="Search settings"
            data-testid="settings-search-input"
            class="flex-1 min-w-0 bg-transparent text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none yt-settings-search-input"
          />
          <Show when={searchQuery()}>
            <button
              type="button"
              onClick={handleClearSearch}
              aria-label="Clear settings search"
              data-testid="settings-search-clear-btn"
              class="p-1 rounded-md text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] yt-settings-search-clear-btn"
            >
              <X class="w-3.5 h-3.5" />
            </button>
          </Show>
          <span
            aria-live="polite"
            data-testid="settings-search-count"
            class="text-[10px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)] shrink-0 yt-settings-search-count"
          >
            {formatSettingsSearchSummary({
              isSearching: hasSearchQuery(),
              sectionCount: hasSearchQuery() ? matchedSectionCount() : SETTINGS_CATEGORIES.length - 1,
              matchedRowCount: matchedRowCount()
            })}
          </span>
        </div>

        {/* Category Filter Tabs */}
        <div
          ref={(el) => { tabsBarRef.current = el; }}
          class="px-5 py-2.5 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] flex items-center gap-1.5 flex-wrap yt-settings-tabs"
          role="tablist"
          aria-label="Settings categories"
        >
          {SETTINGS_CATEGORIES.map((cat, idx) => {
            const isActive = () => activeCategory() === cat.id;
            return (
              <button
                type="button"
                role="tab"
                data-settings-tab={cat.id}
                aria-selected={isActive()}
                tabindex={isActive() ? 0 : -1}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                onClick={() => {
                  setActiveCategory(cat.id);
                  if (scrollBodyRef.current) scrollBodyRef.current.scrollTop = 0;
                }}
                class={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap yt-settings-tab ${
                  isActive()
                    ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold active'
                    : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div ref={(el) => { scrollBodyRef.current = el; }} class="p-5 overflow-y-auto space-y-5 flex-1 yt-settings-scroll-body">
          <Show when={hasSearchQuery() && matchedSectionCount() === 0}>
            <div
              role="status"
              data-testid="settings-search-empty"
              class="py-10 px-4 text-center space-y-3 rounded-2xl border border-dashed border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] yt-settings-search-empty"
            >
              <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                No settings sections match &ldquo;{searchQuery()}&rdquo;.
              </p>
              <button
                type="button"
                onClick={handleClearSearch}
                data-testid="settings-search-empty-clear-btn"
                class="px-3.5 py-1.5 rounded-full text-xs font-medium border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]"
              >
                Clear search
              </button>
            </div>
          </Show>
          {/* 1. Appearance & Formatting */}
          {showSection('appearance') && (
            <AppearanceTabSection
              appThemeMode={props.appThemeMode}
              effectiveTheme={props.effectiveTheme}
              onSetAppThemeMode={props.onSetAppThemeMode}
              uiAccentColor={props.uiAccentColor}
              onChangeUiAccentColor={props.onChangeUiAccentColor}
              uiFormatting={props.uiFormatting}
              onChangeUiFormatting={props.onChangeUiFormatting}
              genFormatting={props.genFormatting}
              onChangeGenFormatting={props.onChangeGenFormatting}
              onResetFormattingDefaults={props.onResetFormattingDefaults}
              defaultReadabilityTheme={props.defaultReadabilityTheme}
              onSetDefaultReadabilityTheme={props.onSetDefaultReadabilityTheme}
              defaultSyncYouTubeTheme={props.defaultSyncYouTubeTheme}
              onSetDefaultSyncYouTubeTheme={props.onSetDefaultSyncYouTubeTheme}
              wheelRef={wheelRef}
              pickAccentAtClientPos={pickAccentAtClientPos}
              hexDraft={hexDraft()}
              setHexDraft={setHexDraft}
              normalizedAccent={normalizedAccent()}
              wheelPoint={wheelPoint()}
            />
          )}

          {/* 2. Video Summaries */}
          {showSection('summaries') && (
            <SummariesTabSection
              defaultSummaryModel={props.defaultSummaryModel}
              onSetDefaultSummaryModel={props.onSetDefaultSummaryModel}
              defaultSummarySource={props.defaultSummarySource}
              onSetDefaultSummarySource={props.onSetDefaultSummarySource}
              summaryPersona={props.summaryPersona}
              onSetSummaryPersona={props.onSetSummaryPersona}
              outputLanguage={props.outputLanguage}
              onSetOutputLanguage={props.onSetOutputLanguage}
              autoStartSummary={props.autoStartSummary}
              onSetAutoStartSummary={props.onSetAutoStartSummary}
              summaryDefaults={props.summaryDefaults}
              onChangeSummaryDefaults={props.onChangeSummaryDefaults}
              allSummaryModels={allSummaryModels()}
              decisionCoordinatorEnabled={props.decisionCoordinatorEnabled}
              onSetDecisionCoordinatorEnabled={props.onSetDecisionCoordinatorEnabled}
              decisionCoordinatorSessionUnavailable={props.decisionCoordinatorSessionUnavailable}
              onRestoreDecisionCoordinatorSession={props.onRestoreDecisionCoordinatorSession}
              translateModel={props.translateModel}
              onSetTranslateModel={props.onSetTranslateModel}
              translateTargetLang={props.translateTargetLang}
              onSetTranslateTargetLang={props.onSetTranslateTargetLang}
              liveFollowUpModel={props.liveFollowUpModel}
              onSetLiveFollowUpModel={props.onSetLiveFollowUpModel}
              customPromptTemplates={props.customPromptTemplates}
              onSetCustomPromptTemplates={props.onSetCustomPromptTemplates}
              activePromptTemplateId={props.activePromptTemplateId}
              onSetActivePromptTemplateId={props.onSetActivePromptTemplateId}
            />
          )}

          {/* 3. Video Title Generation */}
          {showSection('titles') && (
            <TitlesTabSection
              altTitleMode={props.altTitleMode}
              onSetAltTitleMode={props.onSetAltTitleMode}
              channelTitleRules={props.channelTitleRules}
              onSetChannelTitleRule={props.onSetChannelTitleRule}
              onClearCachedTitles={props.onClearCachedTitles}
              newRuleChannel={newRuleChannel()}
              setNewRuleChannel={setNewRuleChannel}
              newRuleAction={newRuleAction()}
              setNewRuleAction={setNewRuleAction}
            />
          )}

          {/* 4. Podcast Generation */}
          {showSection('podcast') && (
            <PodcastTabSection
              defaultPodcastHostCount={props.defaultPodcastHostCount}
              onSetDefaultPodcastHostCount={props.onSetDefaultPodcastHostCount}
              defaultPodcastHosts={props.defaultPodcastHosts}
              onUpdateDefaultPodcastHost={props.onUpdateDefaultPodcastHost}
              podcastSynthesisMode={props.podcastSynthesisMode}
              onSetPodcastSynthesisMode={props.onSetPodcastSynthesisMode}
              defaultPodcastRate={props.defaultPodcastRate}
              onSetDefaultPodcastRate={props.onSetDefaultPodcastRate}
              continueAudioOnMinimize={props.continueAudioOnMinimize}
              onSetContinueAudioOnMinimize={props.onSetContinueAudioOnMinimize}
            />
          )}

          {/* 5. Transcription & TTS */}
          {showSection('transcript_tts') && (
            <TranscriptTtsTabSection
              voiceInputEngine={props.voiceInputEngine}
              onSetVoiceInputEngine={props.onSetVoiceInputEngine}
              transcribeModel={props.transcribeModel}
              onSetTranscribeModel={props.onSetTranscribeModel}
              translatedTranscriptEnabled={props.translatedTranscriptEnabled}
              onSetTranslatedTranscriptEnabled={props.onSetTranslatedTranscriptEnabled}
              translateModel={props.translateModel}
              onSetTranslateModel={props.onSetTranslateModel}
              translateTargetLang={props.translateTargetLang}
              onSetTranslateTargetLang={props.onSetTranslateTargetLang}
              selectedTtsModel={props.selectedTtsModel}
              onSetSelectedTtsModel={props.onSetSelectedTtsModel}
              defaultTtsVoice={props.defaultTtsVoice}
              onSetDefaultTtsVoice={props.onSetDefaultTtsVoice}
              browserVoices={props.browserVoices}
              rankedBrowserVoices={rankedBrowserVoices()}
              defaultTtsRate={props.defaultTtsRate}
              onSetDefaultTtsRate={props.onSetDefaultTtsRate}
              defaultTtsPitch={props.defaultTtsPitch}
              onSetDefaultTtsPitch={props.onSetDefaultTtsPitch}
              defaultTtsVolume={props.defaultTtsVolume}
              onSetDefaultTtsVolume={props.onSetDefaultTtsVolume}
              liveFollowUpModel={props.liveFollowUpModel}
              onSetLiveFollowUpModel={props.onSetLiveFollowUpModel}
              customVoiceProfiles={props.customVoiceProfiles}
              onAddCustomVoiceProfile={props.onAddCustomVoiceProfile}
              onDeleteCustomVoiceProfile={props.onDeleteCustomVoiceProfile}
              followAlong={props.followAlong}
              onToggleFollowAlong={props.onToggleFollowAlong}
              defaultSkipSilence={props.defaultSkipSilence}
              onSetDefaultSkipSilence={props.onSetDefaultSkipSilence}
              continueAudioOnMinimize={props.continueAudioOnMinimize}
              onSetContinueAudioOnMinimize={props.onSetContinueAudioOnMinimize}
              newVoiceName={newVoiceName()}
              setNewVoiceName={setNewVoiceName}
              newVoiceBase={newVoiceBase()}
              setNewVoiceBase={setNewVoiceBase}
              newVoiceStylePrompt={newVoiceStylePrompt()}
              setNewVoiceStylePrompt={setNewVoiceStylePrompt}
            />
          )}

          {/* 6. History & Lower-Right Dock */}
          {showSection('history') && (
            <HistoryTabSection
              showHistoryBottomTab={props.showHistoryBottomTab}
              onSetShowHistoryBottomTab={props.onSetShowHistoryBottomTab}
              historyTabVisibility={props.historyTabVisibility}
              onSetHistoryTabVisibility={props.onSetHistoryTabVisibility}
              historyPageScope={props.historyPageScope}
              onSetHistoryPageScope={props.onSetHistoryPageScope}
              currentSimPage={props.currentSimPage}
              onSetCurrentSimPage={props.onSetCurrentSimPage}
              isVideoPage={isVideoPage()}
              closedSummariesCount={props.closedSummariesCount}
              onClearAllHistory={props.onClearAllHistory}
            />
          )}

          {/* 7. API Keys & Custom Models */}
          {showSection('keys') && (
            <KeysModelsTabSection
              apiKeys={props.apiKeys}
              onAddApiKey={props.onAddApiKey}
              onRenameApiKey={props.onRenameApiKey}
              onDeleteApiKey={props.onDeleteApiKey}
              customModels={props.customModels}
              onAddCustomModel={props.onAddCustomModel}
              onRemoveCustomModel={props.onRemoveCustomModel}
              onRefreshModels={props.onRefreshModels}
              onResetAllSettings={props.onResetAllSettings}
              newKeyName={newKeyName()}
              setNewKeyName={setNewKeyName}
              newKeyValue={newKeyValue()}
              setNewKeyValue={setNewKeyValue}
              newCustomModel={newCustomModel()}
              setNewCustomModel={setNewCustomModel}
              includeApiKeysInExport={includeApiKeysInExport()}
              setIncludeApiKeysInExport={setIncludeApiKeysInExport}
              showPasteImportBox={showPasteImportBox()}
              setShowPasteImportBox={setShowPasteImportBox}
              pasteImportText={pasteImportText()}
              setPasteImportText={setPasteImportText}
              transferStatus={transferStatus()}
              triggerDownloadSettings={triggerDownloadSettings}
              triggerCopyExportJson={triggerCopyExportJson}
              handleApplyImportRaw={handleApplyImportRaw}
              importFileInputRef={importFileInputRef}
              transferCardRef={transferCardRef}
            />
          )}
        </div>

        {/* Footer */}
        <div class="px-5 py-3 border-t border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex flex-wrap items-center justify-between gap-3">
          <span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
            Changes save automatically to browser storage
          </span>
          <button
            type="button"
            onClick={props.onClose}
            class="px-4 py-1.5 rounded-full bg-[var(--md-sys-color-primary)] hover:opacity-90 text-[var(--md-sys-color-on-primary)] text-xs font-semibold transition-opacity cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
    </Show>
  );
};
