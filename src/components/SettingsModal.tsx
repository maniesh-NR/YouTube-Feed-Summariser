import { Show, createEffect, createMemo, createSignal, on, onCleanup, type Component } from 'solid-js';
import {
  X,
  SlidersHorizontal,
  GripVertical
} from 'lucide-solid';
import { copyTextWithFallback } from '../utils/clipboard';
import {
  computeTieredOverlayZIndex,
  resolveFocusTrapStep,
  resolveOverlayAriaAttrs,
  rankBrowserSpeechVoices,
  normalizeAccentColorHex,
  hexToColorWheelPoint,
  colorWheelPointToHex,
  FREE_TEXT_MODELS,
  type AltTitleGenerationMode,
  type AppThemeMode,
  type ChannelTitleRule,
  type CustomVoiceProfile,
  type EffectiveTheme,
  type GeneratedTextFormattingPrefs,
  type HistoryPageScope,
  type HistoryTabVisibility,
  type PodcastHost,
  type PodcastSynthesisMode,
  type ResizeDirection,
  type SummaryPersona,
  type UiFormattingPrefs,
  type VoiceInputEngine,
  type WindowBounds,
  type SettingsExportPayload
} from '../utils/userscript-helpers';
import { AppearanceTabSection } from './settings/AppearanceTabSection';
import { SummariesTabSection } from './settings/SummariesTabSection';
import { TitlesTabSection } from './settings/TitlesTabSection';
import { PodcastTabSection } from './settings/PodcastTabSection';
import { TranscriptTtsTabSection } from './settings/TranscriptTtsTabSection';
import { HistoryTabSection } from './settings/HistoryTabSection';
import { KeysModelsTabSection } from './settings/KeysModelsTabSection';
import {
  AI_VOICE_OPTIONS,
  SETTINGS_CATEGORIES,
  type SettingsCategory,
  type StoredApiKeyEntry,
  type SummaryDefaultOpts
} from './settings/types';

export type { SummaryDefaultOpts, StoredApiKeyEntry, SettingsCategory };
export { AI_VOICE_OPTIONS, SETTINGS_CATEGORIES };

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  bounds: WindowBounds;
  zIndex: number;
  onFocus: () => void;
  onStartDrag: (e: MouseEvent) => void;
  onStartResize: (dir: ResizeDirection) => (e: MouseEvent) => void;
  onResizeKeyDown: (dir: ResizeDirection) => (e: KeyboardEvent) => void;
  onGripKeyDown: (e: KeyboardEvent) => void;
  // Appearance
  appThemeMode: AppThemeMode;
  effectiveTheme: EffectiveTheme;
  onSetAppThemeMode: (mode: AppThemeMode) => void;
  uiAccentColor: string;
  onChangeUiAccentColor: (hex: string) => void;
  uiFormatting: UiFormattingPrefs;
  onChangeUiFormatting: (patch: Partial<UiFormattingPrefs>) => void;
  genFormatting: GeneratedTextFormattingPrefs;
  onChangeGenFormatting: (patch: Partial<GeneratedTextFormattingPrefs>) => void;
  onResetFormattingDefaults: () => void;
  defaultReadabilityTheme: 'system' | 'light' | 'sepia' | 'dark';
  onSetDefaultReadabilityTheme: (theme: 'system' | 'light' | 'sepia' | 'dark') => void;
  defaultSyncYouTubeTheme: boolean;
  onSetDefaultSyncYouTubeTheme: (sync: boolean) => void;
  // Video Summaries
  defaultSummaryModel: string;
  onSetDefaultSummaryModel: (model: string) => void;
  defaultSummarySource: 'video' | 'text';
  onSetDefaultSummarySource: (source: 'video' | 'text') => void;
  summaryPersona: SummaryPersona;
  onSetSummaryPersona: (persona: SummaryPersona) => void;
  outputLanguage: string;
  onSetOutputLanguage: (lang: string) => void;
  autoStartSummary: boolean;
  onSetAutoStartSummary: (enabled: boolean) => void;
  summaryDefaults: SummaryDefaultOpts;
  onChangeSummaryDefaults: (patch: Partial<SummaryDefaultOpts>) => void;
  // Video Titles
  altTitleMode: AltTitleGenerationMode;
  onSetAltTitleMode: (mode: AltTitleGenerationMode) => void;
  channelTitleRules: Record<string, 'exempt' | 'force_ai'>;
  onSetChannelTitleRule: (channelName: string, rule: ChannelTitleRule) => void;
  onClearCachedTitles: () => void;
  // Podcast
  defaultPodcastHostCount: number;
  onSetDefaultPodcastHostCount: (count: number) => void;
  defaultPodcastHosts: PodcastHost[];
  onUpdateDefaultPodcastHost: (idx: number, field: 'name' | 'voiceName', value: string) => void;
  podcastSynthesisMode: PodcastSynthesisMode;
  onSetPodcastSynthesisMode: (mode: PodcastSynthesisMode) => void;
  defaultPodcastRate: number;
  onSetDefaultPodcastRate: (rate: number) => void;
  // Transcript & TTS
  continueAudioOnMinimize: boolean;
  onSetContinueAudioOnMinimize: (enabled: boolean) => void;
  followAlong: boolean;
  onToggleFollowAlong: () => void;
  defaultSkipSilence: boolean;
  onSetDefaultSkipSilence: (skip: boolean) => void;
  voiceInputEngine: VoiceInputEngine;
  onSetVoiceInputEngine: (engine: VoiceInputEngine) => void;
  defaultTtsVoice: string;
  onSetDefaultTtsVoice: (voiceId: string) => void;
  browserVoices: SpeechSynthesisVoice[];
  defaultTtsRate: number;
  onSetDefaultTtsRate: (rate: number) => void;
  defaultTtsPitch: number;
  onSetDefaultTtsPitch: (pitch: number) => void;
  defaultTtsVolume: number;
  onSetDefaultTtsVolume: (volume: number) => void;
  // History & Dock
  showHistoryBottomTab: boolean;
  onSetShowHistoryBottomTab: (show: boolean) => void;
  historyPageScope: HistoryPageScope;
  onSetHistoryPageScope: (scope: HistoryPageScope) => void;
  historyTabVisibility: HistoryTabVisibility;
  onSetHistoryTabVisibility: (vis: HistoryTabVisibility) => void;
  currentSimPage: string;
  onSetCurrentSimPage: (path: string) => void;
  closedSummariesCount: number;
  onClearAllHistory: (triggerEl?: HTMLElement | null) => void;
  // Keys & Models
  apiKeys: StoredApiKeyEntry[];
  onAddApiKey: (name: string, key: string) => void;
  onRenameApiKey: (id: string, name: string) => void;
  onDeleteApiKey: (id: string) => void;
  customModels: string[];
  onAddCustomModel: (modelId: string) => void;
  onRemoveCustomModel: (modelId: string) => void;
  onRefreshModels: () => void;
  onResetAllSettings: () => void;
  // Free Models, Coordinator, Translate, Transcribe, Natural TTS & Voice Design, Live
  decisionCoordinatorEnabled?: boolean;
  onSetDecisionCoordinatorEnabled?: (enabled: boolean) => void;
  decisionCoordinatorSessionUnavailable?: boolean;
  onRestoreDecisionCoordinatorSession?: () => void;
  transcribeModel?: string;
  onSetTranscribeModel?: (model: string) => void;
  translatedTranscriptEnabled?: boolean;
  onSetTranslatedTranscriptEnabled?: (enabled: boolean) => void;
  translateModel?: string;
  onSetTranslateModel?: (model: string) => void;
  translateTargetLang?: string;
  onSetTranslateTargetLang?: (lang: string) => void;
  selectedTtsModel?: string;
  onSetSelectedTtsModel?: (model: string) => void;
  liveFollowUpModel?: string;
  onSetLiveFollowUpModel?: (model: string) => void;
  customVoiceProfiles?: CustomVoiceProfile[];
  onAddCustomVoiceProfile?: (profile: Omit<CustomVoiceProfile, 'id'>) => void;
  onDeleteCustomVoiceProfile?: (id: string) => void;
  onBuildExportPayload?: (includeApiKeys: boolean) => SettingsExportPayload;
  onImportSettingsJson?: (rawInput: string) => {
    ok: boolean;
    error?: string;
    importedCount?: number;
    importedKeysCount?: number;
  };
}

const SETTINGS_RESIZE_HANDLES: Array<{
  dir: ResizeDirection;
  orientation: 'horizontal' | 'vertical';
  label: string;
  cls: string;
}> = [
  { dir: 'n', orientation: 'horizontal', label: 'Resize settings top', cls: 'left-3 right-3 top-0 h-1.5 cursor-ns-resize z-30 yt-resize-n' },
  { dir: 's', orientation: 'horizontal', label: 'Resize settings bottom', cls: 'left-3 right-3 bottom-0 h-1.5 cursor-ns-resize z-30 yt-resize-s' },
  { dir: 'e', orientation: 'vertical', label: 'Resize settings right', cls: 'top-3 bottom-3 right-0 w-1.5 cursor-ew-resize z-30 yt-resize-e' },
  { dir: 'w', orientation: 'vertical', label: 'Resize settings left', cls: 'top-3 bottom-3 left-0 w-1.5 cursor-ew-resize z-30 yt-resize-w' },
  { dir: 'nw', orientation: 'horizontal', label: 'Resize settings top-left corner', cls: 'left-0 top-0 w-3.5 h-3.5 cursor-nwse-resize z-40 yt-resize-nw' },
  { dir: 'ne', orientation: 'horizontal', label: 'Resize settings top-right corner', cls: 'right-0 top-0 w-3.5 h-3.5 cursor-nesw-resize z-40 yt-resize-ne' },
  { dir: 'sw', orientation: 'horizontal', label: 'Resize settings bottom-left corner', cls: 'left-0 bottom-0 w-3.5 h-3.5 cursor-nesw-resize z-40 yt-resize-sw' },
  { dir: 'se', orientation: 'horizontal', label: 'Resize settings bottom-right corner', cls: 'right-0 bottom-0 w-3.5 h-3.5 cursor-nwse-resize z-40 yt-resize-se' }
];

const BUILTIN_SUMMARY_MODELS = [...FREE_TEXT_MODELS, 'Ask'];

export const SettingsModal: Component<SettingsModalProps> = (props) => {
  const [activeCategory, setActiveCategory] = createSignal<SettingsCategory>('all');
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
  const [transferStatus, setTransferStatus] = createSignal<{ kind: 'success' | 'error'; message: string } | null>(null);
  const wheelRef = ({ current: null } as { current: HTMLDivElement | null });
  const scrollBodyRef = ({ current: null } as { current: HTMLDivElement | null });
  const importFileInputRef = ({ current: null } as { current: HTMLInputElement | null });
  const transferCardRef = ({ current: null } as { current: HTMLDivElement | null });
  const modalBoxRef = ({ current: null } as { current: HTMLDivElement | null });
  const openerElRef = ({ current: null } as { current: HTMLElement | null });
  const wasOpenRef = ({ current: false });

  createEffect(on(() => [props.open], () => {
    if (props.open && !wasOpenRef.current) {
      wasOpenRef.current = true;
      openerElRef.current =
        typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      const raf = requestAnimationFrame(() => {
        const box = modalBoxRef.current;
        if (!box) return;
        const firstFocusable = box.querySelector(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) as HTMLElement | null;
        try {
          (firstFocusable || box).focus();
        } catch {}
      });
      onCleanup(() => cancelAnimationFrame(raf));
    }
    if (!props.open && wasOpenRef.current) {
      wasOpenRef.current = false;
      const opener = openerElRef.current;
      openerElRef.current = null;
      requestAnimationFrame(() => {
        if (document.querySelector('[data-testid="sim-confirm-dialog-scrim"], .yt-image-lightbox-scrim')) {
          return;
        }
        if (opener && opener.isConnected && typeof opener.focus === 'function') {
          try {
            opener.focus();
            return;
          } catch {}
        }
        const fallback = document.querySelector(
          '.yt-window-focused, .yt-floating-window, .yt-history-dialog-box, [data-ytais-launcher="true"]'
        ) as HTMLElement | null;
        if (fallback && fallback.isConnected && typeof fallback.focus === 'function') {
          try {
            fallback.focus();
          } catch {}
        }
      });
    }
  }));

  createEffect(on(() => [props.open], () => {
    if (!props.open) return;
    const onSettingsKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      if (document.querySelector('[data-testid="sim-confirm-dialog-scrim"], .yt-image-lightbox-scrim')) {
        return;
      }
      const box = modalBoxRef.current;
      if (!box) return;
      const focusables = Array.from(
        box.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.isConnected && (el.offsetParent !== null || el.getClientRects().length > 0));
      if (focusables.length === 0) {
        e.preventDefault();
        box.focus();
        return;
      }
      const activeIdx = focusables.indexOf(document.activeElement as HTMLElement);
      const step = resolveFocusTrapStep({
        totalFocusable: focusables.length,
        activeIndex: activeIdx,
        shiftKey: e.shiftKey
      });
      if (step.shouldTrap) {
        e.preventDefault();
        e.stopPropagation();
        if (step.targetIndex >= 0) {
          focusables[step.targetIndex]?.focus();
        } else {
          box.focus();
        }
      }
    };
    document.addEventListener('keydown', onSettingsKeyDown, true);
    { onCleanup(() => document.removeEventListener('keydown', onSettingsKeyDown, true)); return; }
  }));

  const rankedBrowserVoices = createMemo(
    () => rankBrowserSpeechVoices(props.browserVoices)
  );

  const triggerDownloadSettings = () => {
    if (!props.onBuildExportPayload) return;
    const payload = props.onBuildExportPayload(includeApiKeysInExport());
    const jsonText = JSON.stringify(payload, null, 2);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `youtube-feed-summariser-settings-${dateStamp}.json`;
    try {
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      const keyMsg = payload.includesApiKeys
        ? `${payload.apiKeys?.length || 0} API key(s) included`
        : 'API keys excluded';
      setTransferStatus({
        kind: 'success',
        message: `Exported settings to ${filename} (${keyMsg}).`
      });
    } catch (_) {
      setTransferStatus({ kind: 'error', message: 'Could not trigger browser download.' });
    }
  };

  const triggerCopyExportJson = async () => {
    if (!props.onBuildExportPayload) return;
    const payload = props.onBuildExportPayload(includeApiKeysInExport());
    const jsonText = JSON.stringify(payload, null, 2);
    const res = await copyTextWithFallback(jsonText);
    if (res.ok) {
      const keyMsg = payload.includesApiKeys
        ? `${payload.apiKeys?.length || 0} API key(s) included`
        : 'API keys excluded';
      setTransferStatus({
        kind: 'success',
        message: `Copied settings JSON to clipboard (${keyMsg}).`
      });
    } else {
      setTransferStatus({
        kind: 'error',
        message: 'Clipboard unavailable; use Export (.json) download instead.'
      });
    }
  };

  const handleApplyImportRaw = (rawText: string) => {
    if (!props.onImportSettingsJson) return;
    const result = props.onImportSettingsJson(rawText);
    if (result.ok) {
      const parts: string[] = [];
      if (result.importedCount) parts.push(`${result.importedCount} setting(s)`);
      if (result.importedKeysCount) parts.push(`${result.importedKeysCount} API key(s)`);
      setTransferStatus({
        kind: 'success',
        message: `Imported ${parts.join(' and ') || 'settings'} successfully.`
      });
      setPasteImportText('');
      setShowPasteImportBox(false);
    } else {
      setTransferStatus({
        kind: 'error',
        message: result.error || 'Could not import settings JSON.'
      });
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

  const showSection = (cat: SettingsCategory) => activeCategory() === 'all' || activeCategory() === cat;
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

        {/* Category Filter Tabs */}
        <div
          class="px-5 py-2.5 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] flex items-center gap-1.5 flex-wrap yt-settings-tabs"
          role="tablist"
          aria-label="Settings categories"
        >
          {SETTINGS_CATEGORIES.map((cat) => {
            const active = activeCategory() === cat.id;
            return (
              <button
                type="button"
                role="tab"
                data-settings-tab={cat.id}
                aria-selected={active}
                onClick={() => {
                  setActiveCategory(cat.id);
                  if (scrollBodyRef.current) scrollBodyRef.current.scrollTop = 0;
                }}
                class={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap yt-settings-tab ${
                  active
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
