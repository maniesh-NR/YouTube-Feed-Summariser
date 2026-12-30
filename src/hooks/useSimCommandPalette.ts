import { createMemo, createSignal, type Accessor, type Setter } from 'solid-js';
import {
  DEFAULT_COMMAND_PALETTE_ITEMS,
  buildCommandPaletteItemsWithTemplates,
  normalizeCommandPalettePrefs,
  parsePromptTemplateCommandId,
  recordRecentCommandAction,
  resolveActivePromptTemplate,
  togglePinnedCommandAction,
  type AppThemeMode,
  type CommandPalettePrefs,
  type EffectiveTheme,
  type PodcastEpisode,
  type SummaryPromptTemplate
} from '../utils/userscript-helpers';
import { getBrowserLocalStorage, safeSimSetString } from '../utils/simulator-storage';
import type { MockVideo } from '../components/SimulatorTypes';

export const SIM_COMMAND_PALETTE_PREFS_KEY = 'yt_command_palette_prefs';

function loadInitialPrefs(customTemplates: SummaryPromptTemplate[] = []): CommandPalettePrefs {
  try {
    const raw = getBrowserLocalStorage()?.getItem(SIM_COMMAND_PALETTE_PREFS_KEY);
    if (!raw) return { pinnedIds: [], recentIds: [] };
    const validIds = buildCommandPaletteItemsWithTemplates(
      DEFAULT_COMMAND_PALETTE_ITEMS,
      customTemplates,
      ''
    ).map((i) => i.id);
    return normalizeCommandPalettePrefs(JSON.parse(raw), validIds);
  } catch {
    return { pinnedIds: [], recentIds: [] };
  }
}

export interface UseSimCommandPaletteOptions {
  openWindows: Accessor<Record<string, { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }>>;
  setOpenWindows: Setter<Record<string, { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }>>;
  focusedVideoId: Accessor<string | null>;
  windowZIndices: Accessor<Record<string, number>>;
  effectiveVideos: Accessor<MockVideo[]>;
  effectiveTheme: Accessor<EffectiveTheme>;
  setAppThemeMode: (mode: AppThemeMode) => void;
  bumpHistoryZIndex: () => void;
  setHistoryOpen: Setter<boolean>;
  bumpSettingsZIndex: () => void;
  setSettingsOpen: Setter<boolean>;
  bumpQuickMenuZIndex: () => void;
  setQuickMenuOpen: Setter<boolean>;
  toggleChatDrawer: () => void;
  copyUserscriptCode: () => void;
  setActiveTab: Setter<'simulator' | 'code' | 'tests' | 'docs'>;
  setReadabilityMode: Setter<Record<string, boolean>>;
  podcastEpisodes: Accessor<Record<string, PodcastEpisode | null>>;
  podcastEpisodesRef: { current: Record<string, PodcastEpisode | null> };
  podcastStatusRef: { current: Record<string, 'idle' | 'playing' | 'paused'> };
  podcastActiveTurnIdx: Accessor<Record<string, number>>;
  pausePodcastPlayback: (videoId: string) => void;
  playPodcastTurns: (videoId: string, ep: PodcastEpisode, startIdx: number) => void;
  resolveSimulatorTtsText: (videoId: string) => string;
  toggleTts: (videoId: string, text: string) => void;
  handleExportMarkdown: (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => void;
  handleExportJson: (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => void;
  customPromptTemplates: Accessor<SummaryPromptTemplate[]>;
  activePromptTemplateId: Accessor<string>;
  setActivePromptTemplateId: Setter<string>;
  announceLive?: (msg: string) => void;
  showTtsToast: (msg: string, videoId?: string) => void;
}

export function useSimCommandPalette(opts: UseSimCommandPaletteOptions) {
  const [commandPaletteOpen, setCommandPaletteOpen] = createSignal(false);
  const [shortcutsOpen, setShortcutsOpen] = createSignal(false);
  const [commandPalettePrefs, setCommandPalettePrefs] = createSignal<CommandPalettePrefs>(
    loadInitialPrefs(opts.customPromptTemplates())
  );
  const paletteItems = createMemo(() =>
    buildCommandPaletteItemsWithTemplates(
      DEFAULT_COMMAND_PALETTE_ITEMS,
      opts.customPromptTemplates(),
      opts.activePromptTemplateId()
    )
  );

  const persistPrefs = (next: CommandPalettePrefs) => {
    setCommandPalettePrefs(next);
    safeSimSetString(getBrowserLocalStorage(), SIM_COMMAND_PALETTE_PREFS_KEY, JSON.stringify(next));
  };

  const togglePinCommand = (commandId: string) => {
    persistPrefs(togglePinnedCommandAction(commandPalettePrefs(), commandId));
  };

  const clearRecentCommands = () => {
    const cur = commandPalettePrefs();
    persistPrefs({ pinnedIds: cur.pinnedIds, recentIds: [] });
  };

  const recordRecentCommand = (commandId: string) => {
    persistPrefs(recordRecentCommandAction(commandPalettePrefs(), commandId));
  };

  const executeCommandPaletteAction = (commandId: string) => {
    recordRecentCommand(commandId);

    const openEntries = Object.entries(opts.openWindows()).filter(([, win]) => !win.minimized);
    let activeEntry = openEntries.find(([id]) => id === opts.focusedVideoId());
    if (!activeEntry && openEntries.length > 0) {
      activeEntry = [...openEntries].sort(
        ([aId], [bId]) => (opts.windowZIndices()[bId] || 0) - (opts.windowZIndices()[aId] || 0)
      )[0];
    }
    const activeVideoId = activeEntry?.[0] || null;
    const activeWinState = activeEntry?.[1] || null;
    const activeVideo = activeVideoId ? opts.effectiveVideos().find((v) => v.id === activeVideoId) || null : null;

    switch (commandId) {
      case 'open-history':
        opts.bumpHistoryZIndex();
        opts.setHistoryOpen(true);
        return;
      case 'open-settings':
        opts.bumpSettingsZIndex();
        opts.setSettingsOpen(true);
        return;
      case 'open-quick-menu':
        opts.bumpQuickMenuZIndex();
        opts.setQuickMenuOpen((prev) => !prev);
        return;
      case 'open-shortcuts':
        setShortcutsOpen(true);
        return;
      case 'toggle-theme': {
        const nextTheme = opts.effectiveTheme() === 'dark' ? 'light' : 'dark';
        opts.setAppThemeMode(nextTheme);
        opts.showTtsToast(`Theme switched to ${nextTheme}`);
        return;
      }
      case 'toggle-chat':
        opts.toggleChatDrawer();
        return;
      case 'copy-userscript':
        opts.copyUserscriptCode();
        return;
      case 'tab-simulator':
        opts.setActiveTab('simulator');
        return;
      case 'tab-code':
        opts.setActiveTab('code');
        return;
      case 'tab-tests':
        opts.setActiveTab('tests');
        return;
      case 'tab-docs':
        opts.setActiveTab('docs');
        return;
      case 'toggle-readability':
        if (!activeVideoId) {
          opts.showTtsToast('Open a summary window first');
          return;
        }
        opts.setReadabilityMode((prev) => ({ ...prev, [activeVideoId]: !prev[activeVideoId] }));
        return;
      case 'toggle-playback': {
        if (!activeVideoId || !activeWinState) {
          opts.showTtsToast('Open a summary or podcast window first');
          return;
        }
        if (activeWinState.mode === 'podcast') {
          const ep = opts.podcastEpisodesRef.current[activeVideoId] || opts.podcastEpisodes()[activeVideoId];
          if (!ep || !ep.turns.length) {
            opts.showTtsToast('Generate a podcast episode first');
            return;
          }
          if (opts.podcastStatusRef.current[activeVideoId] === 'playing') {
            opts.pausePodcastPlayback(activeVideoId);
          } else {
            opts.playPodcastTurns(activeVideoId, ep, opts.podcastActiveTurnIdx()[activeVideoId] ?? 0);
          }
          return;
        }
        const text = opts.resolveSimulatorTtsText(activeVideoId);
        opts.toggleTts(activeVideoId, text);
        return;
      }
      case 'switch-summary':
      case 'switch-transcript':
      case 'switch-podcast': {
        if (!activeVideoId) {
          opts.showTtsToast('Open a summary window first');
          return;
        }
        const nextMode =
          commandId === 'switch-transcript' ? 'transcript' : commandId === 'switch-podcast' ? 'podcast' : 'summary';
        opts.setOpenWindows((prev) =>
          prev[activeVideoId] ? { ...prev, [activeVideoId]: { ...prev[activeVideoId], mode: nextMode } } : prev
        );
        return;
      }
      case 'export-markdown':
        if (!activeVideo || !activeWinState) {
          opts.showTtsToast('Open a summary window first');
          return;
        }
        opts.handleExportMarkdown(activeVideo, activeWinState.mode);
        return;
      case 'export-json':
        if (!activeVideo || !activeWinState) {
          opts.showTtsToast('Open a summary window first');
          return;
        }
        opts.handleExportJson(activeVideo, activeWinState.mode);
        return;
      default: {
        const parsedTpl = parsePromptTemplateCommandId(commandId);
        if (parsedTpl.matched) {
          const activeTpl = resolveActivePromptTemplate(
            parsedTpl.templateId,
            opts.customPromptTemplates()
          );
          const nextId = activeTpl ? activeTpl.id : '';
          opts.setActivePromptTemplateId(nextId);
          const msg = activeTpl
            ? `Prompt template switched to ${activeTpl.label}`
            : 'Prompt template reset to Default';
          opts.showTtsToast(msg, activeVideoId ?? undefined);
          opts.announceLive?.(msg);
        }
        return;
      }
    }
  };

  return {
    commandPaletteOpen,
    setCommandPaletteOpen,
    shortcutsOpen,
    setShortcutsOpen,
    commandPalettePrefs,
    paletteItems,
    togglePinCommand,
    clearRecentCommands,
    executeCommandPaletteAction
  };
}
