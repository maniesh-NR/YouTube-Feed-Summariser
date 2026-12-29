import { For, Show, createEffect, createMemo, onCleanup, type Component } from 'solid-js';
import { Radio, Mic } from 'lucide-solid';
import {
  computeMultiSpeakerWaveformAmplitudes,
  normalizePodcastWaveformPreset,
  renderMultiSpeakerWaveformPresetCanvas,
  PODCAST_WAVEFORM_PRESETS,
  type EffectiveTheme,
  type PodcastHost,
  type PodcastTurn,
  type PodcastWaveformPreset
} from '../utils/userscript-helpers';

interface PodcastWaveformVisualizerProps {
  hosts: PodcastHost[];
  activeTurn: PodcastTurn | null;
  playbackStatus: 'idle' | 'playing' | 'paused';
  playbackRate: number;
  waveformPreset?: PodcastWaveformPreset;
  onChangeWaveformPreset?: (preset: PodcastWaveformPreset) => void;
  isInteracting?: boolean;
  effectiveTheme?: EffectiveTheme;
  compact?: boolean;
  onPlayFromTurn?: (idx: number) => void;
}

export const PodcastWaveformVisualizer: Component<PodcastWaveformVisualizerProps> = (props) => {
  const isPlaying = () => props.playbackStatus === 'playing';
  const effectiveTheme = () => props.effectiveTheme ?? 'light';
  const currentPreset = () => normalizePodcastWaveformPreset(props.waveformPreset);

  // Gather unique speakers involved in the podcast (primary hosts, plus user if in active conversation)
  const speakerTracks = createMemo(() => {
    const list: Array<{
      speakerId: string;
      name: string;
      role: string;
      voiceName: string;
      color: string;
      pitch: number;
      isSpeaking: boolean;
    }> = (props.hosts || []).slice(0, 4).map((h) => {
      const isSpeaking = Boolean(
        props.activeTurn &&
          props.activeTurn.speaker.toLowerCase() === h.name.toLowerCase()
      );
      return {
        speakerId: h.id,
        name: h.name,
        role: h.role,
        voiceName: h.voiceName,
        color: h.color || 'var(--md-sys-color-primary)',
        pitch: h.pitch || 1.0,
        isSpeaking
      };
    });

    // If current turn is a listener user interruption, include user track dynamically
    if (props.activeTurn?.isUser) {
      list.push({
        speakerId: 'user_speaker',
        name: 'You (Listener)',
        role: 'Voice Interruption',
        voiceName: 'Live Mic',
        color: 'var(--md-sys-color-primary)',
        pitch: 1.0,
        isSpeaking: true
      });
    }

    return list;
  });

  // Track canvas elements for each speaker
  const canvasMap = new Map<string, HTMLCanvasElement>();

  createEffect(() => {
    const playing = isPlaying();
    const rate = props.playbackRate;
    const tracks = speakerTracks();
    const preset = currentPreset();
    const presetMeta = PODCAST_WAVEFORM_PRESETS[preset];
    const barCount = props.compact ? Math.max(8, presetMeta.barCount - 4) : presetMeta.barCount;
    const isReducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

    let animId = 0;

    const render = () => {
      const now = Date.now();
      const results = computeMultiSpeakerWaveformAmplitudes({
        speakers: tracks,
        isPlaying: playing,
        playbackRate: rate,
        timestamp: now,
        barCount
      });

      results.forEach((res) => {
        const cvs = canvasMap.get(res.speakerId);
        if (!cvs) return;
        const ctx = cvs.getContext('2d');
        if (!ctx) return;

        const w = cvs.width || 120;
        const h = cvs.height || 26;
        const baseColor = res.color || (effectiveTheme() === 'dark' ? '#93c5fd' : '#1e40af');
        const idleColor =
          effectiveTheme() === 'dark' ? 'rgba(226, 226, 233, 0.18)' : 'rgba(25, 28, 32, 0.16)';

        renderMultiSpeakerWaveformPresetCanvas({
          ctx,
          width: w,
          height: h,
          preset,
          amplitudes: res.amplitudes,
          isSpeaking: res.isSpeaking,
          isPlaying: playing,
          baseColor,
          idleColor
        });
      });

      if (playing && !isReducedMotion) {
        animId = requestAnimationFrame(render);
      }
    };

    render();

    onCleanup(() => {
      if (animId) cancelAnimationFrame(animId);
    });
  });

  return (
    <div
      class="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-2.5 space-y-2 yt-podcast-waveform-studio"
      data-testid="podcast-multi-waveform"
      role="region"
      aria-label="Synchronized multi-speaker audio visualizer"
    >
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[var(--md-sys-color-on-surface-variant)] font-medium">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0">
          <Radio class={`w-3.5 h-3.5 flex-shrink-0 ${isPlaying() ? 'text-[var(--md-sys-color-primary)] animate-pulse' : 'opacity-60'}`} />
          <span class="font-semibold text-[var(--md-sys-color-on-surface)]">Live Studio Audio Bus</span>
          <span class="text-[10px] opacity-75">
            ({speakerTracks().length} Channel{speakerTracks().length > 1 ? 's' : ''})
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {/* Waveform Preset Switcher */}
          <div
            class="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 sm:p-0.5 w-full sm:w-auto rounded-2xl sm:rounded-full bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] yt-podcast-waveform-presets"
            data-testid="podcast-waveform-presets"
            role="group"
            aria-label="Waveform visualizer presets"
          >
            {(['bars', 'symmetric', 'smooth', 'minimal'] as PodcastWaveformPreset[]).map((pKey) => {
              const meta = PODCAST_WAVEFORM_PRESETS[pKey];
              const isSelected = () => currentPreset() === pKey;
              return (
                <button
                  type="button"
                  data-preset-id={pKey}
                  aria-pressed={isSelected()}
                  title={`${meta.label}: ${meta.description}`}
                  onClick={() => props.onChangeWaveformPreset?.(pKey)}
                  class={`px-2.5 sm:px-2 py-1 sm:py-0.5 rounded-full text-[11px] sm:text-[10px] font-medium whitespace-nowrap text-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] focus-visible:outline-offset-1 yt-podcast-preset-btn ${
                    isSelected()
                      ? 'active bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold shadow-xs'
                      : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)]'
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>

          <Show when={props.isInteracting}>
            <span class="inline-flex items-center gap-1 text-[10px] text-[var(--md-sys-color-tertiary)] animate-pulse">
              <Mic class="w-2.5 h-2.5" />
              Listener Q&A
            </span>
          </Show>
          <span class="text-[10px] font-mono tabular-nums">
            {props.playbackStatus === 'playing' ? 'Active' : props.playbackStatus === 'paused' ? 'Paused' : 'Standby'}
          </span>
        </div>
      </div>

      {/* Speaker tracks */}
      <div
        class={`grid gap-2 yt-podcast-speaker-tracks ${
          props.compact || speakerTracks().length > 2
            ? 'grid-cols-1 sm:grid-cols-2'
            : 'grid-cols-1 sm:grid-cols-2'
        }`}
      >
        <For each={speakerTracks()}>
          {(spk) => {
            const isCurrent = () => spk.isSpeaking;
            return (
              <div
                class={`flex items-center gap-2.5 p-2 rounded-xl border transition-all ${
                  isCurrent() && isPlaying()
                    ? 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-primary)] ring-1 ring-[var(--md-sys-color-primary)]/30 shadow-xs'
                    : 'bg-[var(--md-sys-color-surface-container)] border-[var(--md-sys-color-outline-variant)] opacity-85'
                } yt-podcast-speaker-channel`}
                data-speaker-id={spk.speakerId}
                aria-label={`${spk.name}: ${isCurrent() && isPlaying() ? 'Speaking' : 'Listening'}`}
              >
                {/* Avatar with indicator ring */}
                <div class="relative flex-shrink-0">
                  <div
                    style={{
                      'border-color': spk.color,
                      color: spk.color
                    }}
                    class="w-8 h-8 rounded-full border-2 bg-[var(--md-sys-color-surface-container-highest)] flex items-center justify-center text-xs font-bold"
                  >
                    {spk.name.slice(0, 1).toUpperCase()}
                  </div>
                  <Show when={isCurrent() && isPlaying()}>
                    <span
                      style={{ 'background-color': spk.color }}
                      class="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-[var(--md-sys-color-surface)] animate-ping"
                    />
                    <span
                      style={{ 'background-color': spk.color }}
                      class="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-1 ring-[var(--md-sys-color-surface)]"
                    />
                  </Show>
                </div>

                {/* Speaker info */}
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-1.5">
                    <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface)] truncate">
                      {spk.name}
                    </span>
                    <span
                      class={`text-[9px] px-1.5 py-0.2 rounded-full font-semibold uppercase tracking-wider ${
                        isCurrent() && isPlaying()
                          ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                          : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
                      }`}
                    >
                      {isCurrent() && isPlaying() ? 'Speaking' : 'Listening'}
                    </span>
                  </div>
                  <div class="text-[10px] text-[var(--md-sys-color-on-surface-variant)] truncate mt-0.5">
                    {spk.role} · <span class="opacity-80">{spk.voiceName}</span>
                  </div>
                </div>

                {/* Live waveform canvas */}
                <div class="flex-shrink-0">
                  <canvas
                    ref={(el) => {
                      if (el) canvasMap.set(spk.speakerId, el);
                    }}
                    width={props.compact ? 80 : 110}
                    height={22}
                    class="h-[22px] block rounded-sm yt-speaker-waveform-canvas"
                    style={{ width: props.compact ? '80px' : '110px' }}
                  />
                </div>
              </div>
            );
          }}
        </For>
      </div>
    </div>
  );
};
