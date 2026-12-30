import type {
  AdaptiveWindowFlags,
  GeminiPrebuiltVoice,
  PodcastEpisode,
  PodcastHost,
  PodcastWaveformPreset,
  VoiceInputEngine
} from '../../utils/userscript-helpers';

export const GEMINI_VOICE_OPTIONS: Array<{ voiceName: GeminiPrebuiltVoice; label: string }> = [
  { voiceName: 'Kore', label: 'Kore (Female)' },
  { voiceName: 'Puck', label: 'Puck (Male)' },
  { voiceName: 'Zephyr', label: 'Zephyr (Female)' },
  { voiceName: 'Fenrir', label: 'Fenrir (Male)' },
  { voiceName: 'Charon', label: 'Charon (Male)' }
];

export interface PodcastStudioPanelProps {
  videoId: string;
  videoTitle: string;
  adaptive: AdaptiveWindowFlags;
  hostCount: number;
  hosts: PodcastHost[];
  episode: PodcastEpisode | null;
  isGenerating: boolean;
  isInteracting: boolean;
  isListeningVoice: boolean;
  playbackStatus: 'idle' | 'playing' | 'paused';
  activeTurnIdx: number;
  playbackRate: number;
  waveformPreset?: PodcastWaveformPreset;
  onChangeWaveformPreset?: (preset: PodcastWaveformPreset) => void;
  qaDraft: string;
  onChangeHostCount: (count: number) => void;
  onUpdateHost: (index: number, field: 'name' | 'voiceName' | 'pitch' | 'role', value: string | number) => void;
  onGenerateEpisode: () => void;
  onTogglePlayback: () => void;
  onStepTurn: (delta: number) => void;
  onStopPlayback: () => void;
  onChangeRate: (rate: number) => void;
  onPlayFromTurn: (idx: number) => void;
  onChangeQaDraft: (val: string) => void;
  onSubmitInteraction: (query?: string, isVoice?: boolean) => void;
  onToggleVoiceQuestion: () => void;
  onSeekTimestamp: (tsStr: string, seconds: number) => void;
  onShowToast?: (message: string) => void;
  voiceInputEngine?: VoiceInputEngine;
}
