import type {
  PodcastEpisode,
  PodcastHost,
  SummaryPersona,
  WindowBounds
} from '../utils/userscript-helpers';
import type { ChatTurn, HistoryItem, MockVideo } from '../components/SimulatorTypes';
import type { SummaryDefaultOpts } from '../components/SettingsModal';

export interface SimConfirmDialogSpec {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

export interface UseSimWindowLifecycleParams {
  openWindows: () => Record<
    string,
    { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }
  >;
  setOpenWindows: (
    updater:
      | Record<string, { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }>
      | ((
          prev: Record<
            string,
            { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }
          >
        ) => Record<
          string,
          { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }
        >)
  ) => void;
  openWindowsRef: {
    current: Record<
      string,
      { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }
    >;
  };
  focusedVideoId: () => string | null;
  setFocusedVideoId: (val: string | null) => void;
  setFocusAnimatingVideoId: (
    updater: string | null | ((cur: string | null) => string | null)
  ) => void;
  focusAnimTimerRef: { current: number | null };
  windowZIndices: () => Record<string, number>;
  setWindowZIndices: (
    updater:
      | Record<string, number>
      | ((prev: Record<string, number>) => Record<string, number>)
  ) => void;
  windowZOffsetRef: { current: number };
  setWindowBounds: (
    updater:
      | Record<string, WindowBounds>
      | ((prev: Record<string, WindowBounds>) => Record<string, WindowBounds>)
  ) => void;
  setWindowSizeMap: (
    updater:
      | Record<string, { width: number; height: number }>
      | ((prev: Record<string, { width: number; height: number }>) => Record<string, { width: number; height: number }>)
  ) => void;
  viewportSize: () => { width: number; height: number };
  effectiveVideos: () => MockVideo[];
  defaultSummaryModel: () => string;
  defaultSummarySource: () => 'video' | 'text';
  summaryDefaults: () => SummaryDefaultOpts;
  defaultTtsVoice: () => string;
  defaultTtsRate: () => number;
  defaultTtsVolume: () => number;
  defaultTtsPitch: () => number;
  defaultSkipSilence: () => boolean;
  defaultSyncYouTubeTheme: () => boolean;
  defaultReadabilityTheme: () => 'system' | 'light' | 'sepia' | 'dark';
  simulatedYouTubeTheme: () => 'dark' | 'light';
  defaultPodcastHostCount: () => number;
  defaultPodcastHosts: () => PodcastHost[];
  defaultPodcastRate: () => number;
  continueAudioOnMinimize: () => boolean;
  windowModels: () => { [id: string]: string };
  windowPersonas: () => Record<string, SummaryPersona>;
  summaryPersona: () => SummaryPersona;
  composerText: () => { [id: string]: string };
  conversationTurns?: () => Record<string, ChatTurn[]>;
  factCheckResults?: () => Record<string, unknown>;
  podcastEpisodesRef: { current: Record<string, PodcastEpisode | null> };
  ttsToastTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  setWindowModels: (updater: (prev: { [id: string]: string }) => { [id: string]: string }) => void;
  setComposerModel: (updater: (prev: { [id: string]: string }) => { [id: string]: string }) => void;
  setTranscriptModes: (updater: (prev: { [id: string]: 'fast' | 'deep' }) => { [id: string]: 'fast' | 'deep' }) => void;
  setSelectedVoice: (updater: (prev: { [id: string]: string }) => { [id: string]: string }) => void;
  setTtsState: (
    updater: (prev: { [id: string]: { status: 'idle' | 'playing' | 'paused'; rate: number } }) => {
      [id: string]: { status: 'idle' | 'playing' | 'paused'; rate: number };
    }
  ) => void;
  setTtsVolume: (updater: (prev: { [id: string]: number }) => { [id: string]: number }) => void;
  setTtsPitch: (updater: (prev: { [id: string]: number }) => { [id: string]: number }) => void;
  setSkipSilence: (updater: (prev: { [id: string]: boolean }) => { [id: string]: boolean }) => void;
  setSyncYouTubeTheme: (updater: (prev: { [id: string]: boolean }) => { [id: string]: boolean }) => void;
  setReadabilityTheme: (
    updater: (prev: { [id: string]: 'system' | 'light' | 'sepia' | 'dark' }) => {
      [id: string]: 'system' | 'light' | 'sepia' | 'dark';
    }
  ) => void;
  setPodcastHostCount: (updater: (prev: Record<string, number>) => Record<string, number>) => void;
  setPodcastHostsMap: (updater: (prev: Record<string, PodcastHost[]>) => Record<string, PodcastHost[]>) => void;
  setPodcastRate: (updater: (prev: Record<string, number>) => Record<string, number>) => void;
  setActiveMenuId: (val: string | null) => void;
  setComposerText: (
    updater:
      | { [id: string]: string }
      | ((prev: { [id: string]: string }) => { [id: string]: string })
  ) => void;
  setConversationTurns: (
    updater:
      | { [id: string]: ChatTurn[] }
      | ((prev: { [id: string]: ChatTurn[] }) => { [id: string]: ChatTurn[] })
  ) => void;
  setPodcastEpisodes: (
    updater:
      | Record<string, PodcastEpisode | null>
      | ((prev: Record<string, PodcastEpisode | null>) => Record<string, PodcastEpisode | null>)
  ) => void;
  setTtsToasts: (
    updater:
      | Record<string, { message: string; visible: boolean }>
      | ((prev: Record<string, { message: string; visible: boolean }>) => Record<string, { message: string; visible: boolean }>)
  ) => void;
  closedSummaries: () => HistoryItem[];
  setClosedSummaries: (
    updater: HistoryItem[] | ((prev: HistoryItem[]) => HistoryItem[])
  ) => void;
  setPinnedHistoryIds?: (updater: string[] | ((prev: string[]) => string[])) => void;
  setHistoryOpen: (val: boolean) => void;
  confirmDialog: () => SimConfirmDialogSpec | null;
  setConfirmDialog: (val: SimConfirmDialogSpec | null) => void;
  confirmTriggerElRef: { current: HTMLElement | null };
  stopTts: (id: string) => void;
  stopSimPlayback?: (id: string) => void;
  stopPodcastPlayback: (id: string) => void;
  stopVoiceRecognition: (id: string) => void;
  stopPodcastVoiceRecognition: (id: string) => void;
  cancelAllWindowAsyncWorkflows: (videoId: string, clearTranslationResults?: boolean) => void;
  showTtsToast: (msg: string, targetVideoId?: string | null) => void;
  announceLive: (msg: string) => void;
}
