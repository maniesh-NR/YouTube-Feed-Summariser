import { Moon, Monitor, Sun } from 'lucide-solid';
import type { Setter } from 'solid-js';
import type {
  AltTitleGenerationMode,
  AppThemeMode,
  ChannelTitleRule,
  EffectiveTheme,
  HistoryTabVisibility,
  ResolvedVideoFrameSelection,
  SummaryPersona
} from '../../utils/userscript-helpers';
import type { MockVideo } from '../SimulatorTypes';

export interface FeedSimulatorGridProps {
  videos: MockVideo[];
  appThemeMode: AppThemeMode;
  effectiveTheme: EffectiveTheme;
  onSetAppThemeMode: (mode: AppThemeMode) => void;
  altTitlesEnabled: boolean;
  onSetAltTitlesEnabled: (enabled: boolean) => void;
  altTitleMode: AltTitleGenerationMode;
  onSetAltTitleMode: (mode: AltTitleGenerationMode) => void;
  currentSimPage: string;
  onSetCurrentSimPage: (path: string) => void;
  dearrowSimulated: boolean;
  onSetDearrowSimulated: (enabled: boolean) => void;
  simulatedYouTubeTheme: 'dark' | 'light';
  onSetSimulatedYouTubeTheme: (theme: 'dark' | 'light') => void;
  historyTabVisibility: HistoryTabVisibility;
  onSetHistoryTabVisibility: (vis: HistoryTabVisibility) => void;
  summaryPersona: SummaryPersona;
  onSetSummaryPersona: (persona: SummaryPersona) => void;
  channelTitleRules: Record<string, 'exempt' | 'force_ai'>;
  onSetChannelTitleRule: (channelName: string, rule: ChannelTitleRule) => void;
  ruleMenuOpenId: string | null;
  setRuleMenuOpenId: Setter<string | null>;
  dearrowToggledOriginal: Record<string, boolean>;
  onClickDearrowButton: (video: MockVideo) => void;
  cardTitleModes: Record<string, 'original' | 'dearrow' | 'ai'>;
  cardFrameSelections?: Record<string, ResolvedVideoFrameSelection>;
  onToggleCardTitle: (videoId: string, video: MockVideo, allowMusicManual?: boolean) => void;
  onApplyCardTitleMode?: (video: MockVideo, mode: 'original' | 'dearrow' | 'ai') => void;
  onRegenerateCardTitle: (videoId: string, video: MockVideo) => void;
  activeMenuId: string | null;
  setActiveMenuId: Setter<string | null>;
  onOpenVideoWindow: (video: MockVideo) => void;
}

export interface ResolvedCardState {
  decision: {
    mode: 'original' | 'dearrow' | 'ai' | 'music';
    rule: ChannelTitleRule;
    reason?: string;
  };
  displayTitle: string;
  hasDearrow: boolean;
  formattedDearrowTitle: string;
  isMusicAiActive: boolean;
  isShowingAi: boolean;
  frameSelection: ResolvedVideoFrameSelection | null;
  thumbMode: 'video_frame' | 'dearrow' | 'original';
  thumbSrc: string;
}

export const APP_THEME_OPTIONS = [
  { id: 'system', label: 'System', Icon: Monitor },
  { id: 'light', label: 'Light', Icon: Sun },
  { id: 'dark', label: 'Dark', Icon: Moon }
] as const;

export const ALT_TITLE_MODE_OPTIONS = [
  { id: 'on', label: 'Auto' },
  { id: 'manual', label: 'Manual' },
  { id: 'off', label: 'Off' }
] as const;

export const CHANNEL_RULE_MENU_OPTIONS = [
  { id: 'default', label: 'Default (yields to DeArrow)' },
  { id: 'exempt', label: 'Exempt (keep original / DeArrow)' },
  { id: 'force_ai', label: 'Always AI title' }
] as const;
