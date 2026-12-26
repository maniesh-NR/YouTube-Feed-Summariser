import { createEffect, createSignal, onMount, type Accessor } from 'solid-js';
import type { CustomVoiceProfile } from '../utils/userscript-helpers';
import type { MockVideo } from '../components/SimulatorTypes';

export interface UseSimTtsSignalsParams {
  defaultTtsVoice: Accessor<string>;
  customVoiceProfiles: Accessor<CustomVoiceProfile[]>;
  selectedTtsModel: Accessor<string>;
  effectiveVideos: Accessor<MockVideo[]>;
}

export function useSimTtsSignals(params: UseSimTtsSignalsParams) {
  const [browserVoices, setBrowserVoices] = createSignal<SpeechSynthesisVoice[]>([]);
  const [selectedVoice, setSelectedVoice] = createSignal<{ [id: string]: string }>({});

  onMount(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const v = window.speechSynthesis.getVoices();
      if (v && v.length) {
        setBrowserVoices(v);
      }
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  });

  const [ttsState, setTtsState] = createSignal<{ [id: string]: { status: 'idle' | 'playing' | 'paused'; rate: number } }>({});
  const [ttsVolume, setTtsVolume] = createSignal<{ [id: string]: number }>({});
  const [ttsPitch, setTtsPitch] = createSignal<{ [id: string]: number }>({});
  const [skipSilence, setSkipSilence] = createSignal<{ [id: string]: boolean }>({});
  const [activeTtsLine, setActiveTtsLine] = createSignal<{ [id: string]: number | null }>({});
  const [activeTtsTs, setActiveTtsTs] = createSignal<{ [id: string]: string | null }>({});

  const ttsStateRef: { current: ReturnType<typeof ttsState> } = { current: ttsState() };
  createEffect(() => { ttsStateRef.current = ttsState(); });
  const selectedVoiceRef: { current: ReturnType<typeof selectedVoice> } = { current: selectedVoice() };
  createEffect(() => { selectedVoiceRef.current = selectedVoice(); });
  const skipSilenceRef: { current: ReturnType<typeof skipSilence> } = { current: skipSilence() };
  createEffect(() => { skipSilenceRef.current = skipSilence(); });
  const ttsVolumeRef: { current: ReturnType<typeof ttsVolume> } = { current: ttsVolume() };
  createEffect(() => { ttsVolumeRef.current = ttsVolume(); });
  const ttsPitchRef: { current: ReturnType<typeof ttsPitch> } = { current: ttsPitch() };
  createEffect(() => { ttsPitchRef.current = ttsPitch(); });
  const defaultTtsVoiceRef: { current: string } = { current: params.defaultTtsVoice() };
  createEffect(() => { defaultTtsVoiceRef.current = params.defaultTtsVoice(); });
  const browserVoicesRef: { current: SpeechSynthesisVoice[] } = { current: browserVoices() };
  createEffect(() => { browserVoicesRef.current = browserVoices(); });
  const customVoiceProfilesRef: { current: CustomVoiceProfile[] } = { current: params.customVoiceProfiles() };
  createEffect(() => { customVoiceProfilesRef.current = params.customVoiceProfiles(); });
  const selectedTtsModelRef: { current: string } = { current: params.selectedTtsModel() };
  createEffect(() => { selectedTtsModelRef.current = params.selectedTtsModel(); });
  const effectiveVideosRef: { current: MockVideo[] } = { current: params.effectiveVideos() };
  createEffect(() => { effectiveVideosRef.current = params.effectiveVideos(); });

  const voiceRunSeqRef = { current: {} } as { current: Record<string, number> };
  const voiceRecRef = { current: {} } as { current: Record<string, any> };
  const podcastVoiceRunSeqRef = { current: {} } as { current: Record<string, number> };
  const podcastVoiceRecRef = { current: {} } as { current: Record<string, any> };

  return {
    browserVoices,
    selectedVoice,
    setSelectedVoice,
    ttsState,
    setTtsState,
    ttsVolume,
    setTtsVolume,
    ttsPitch,
    setTtsPitch,
    skipSilence,
    setSkipSilence,
    activeTtsLine,
    setActiveTtsLine,
    activeTtsTs,
    setActiveTtsTs,
    ttsStateRef,
    selectedVoiceRef,
    skipSilenceRef,
    ttsVolumeRef,
    ttsPitchRef,
    defaultTtsVoiceRef,
    browserVoicesRef,
    customVoiceProfilesRef,
    selectedTtsModelRef,
    effectiveVideosRef,
    voiceRunSeqRef,
    voiceRecRef,
    podcastVoiceRunSeqRef,
    podcastVoiceRecRef
  };
}
