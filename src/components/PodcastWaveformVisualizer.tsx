import { For, Show, createEffect, createMemo, onCleanup, type Component } from 'solid-js';
import { Radio, Mic, Volume2 } from 'lucide-solid';
import {
  computeMultiSpeakerWaveformAmplitudes,
  type EffectiveTheme,
  type PodcastHost,
  type PodcastTurn
} from '../utils/userscript-helpers';

interface PodcastWaveformVisualizerProps {
  hosts: PodcastHost[];
  activeTurn: PodcastTurn | null;
  playbackStatus: 'idle' | 'playing' | 'paused';
  playbackRate: number;
  isInteracting?: boolean;
  effectiveTheme?: EffectiveTheme;
  compact?: boolean;
  onPlayFromTurn?: (idx: number) => void;
}

export const PodcastWaveformVisualizer: Component<PodcastWaveformVisualizerProps> = (props) => {
  const isPlaying = () => props.playbackStatus === 'playing';
  const effectiveTheme = () => props.effectiveTheme ?? 'light';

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
    let animId = 0;

    const render = () => {
      const now = Date.now();
      const results = computeMultiSpeakerWaveformAmplitudes({
        speakers: tracks,
        isPlaying: playing,
        playbackRate: rate,
        timestamp: now,
        barCount: props.compact ? 10 : 16
      });

      results.forEach((res) => {
        const cvs = canvasMap.get(res.speakerId);
        if (!cvs) return;
        const ctx = cvs.getContext('2d');
        if (!ctx) return;

        const w = cvs.width || 120;
        const h = cvs.height || 26;
        ctx.clearRect(0, 0, w, h);

        const amps = res.amplitudes;
        const numBars = amps.length;
        const gap = 2;
        const barW = Math.max(2, (w - gap * (numBars - 1)) / numBars);

        const baseColor = res.color || (effectiveTheme() === 'dark' ? '#93c5fd' : '#1e40af');
        const grad = ctx.createLinearGradient(0, h, 0, 0);
        if (res.isSpeaking) {
          grad.addColorStop(0, `${baseColor}99`);
          grad.addColorStop(1, baseColor);
        } else {
          grad.addColorStop(0, `${baseColor}22`);
          grad.addColorStop(1, `${baseColor}55`);
        }

        const idleColor =
          effectiveTheme() === 'dark' ? 'rgba(226, 226, 233, 0.18)' : 'rgba(25, 28, 32, 0.16)';

        for (let i = 0; i < numBars; i++) {
          const a = amps[i];
          const barH = Math.max(2, a * (h - 2));
          const x = i * (barW + gap);
          const y = (h - barH) / 2;

          ctx.fillStyle = playing ? grad : idleColor;
          ctx.beginPath();
          if (ctx.roundRect) {
            ctx.roundRect(x, y, barW, barH, 1.5);
          } else {
            ctx.rect(x, y, barW, barH);
          }
          ctx.fill();
        }
      });

      if (playing) {
        animId = requestAnimationFrame(render);
      }
    };

    if (playing) {
      animId = requestAnimationFrame(render);
    } else {
      render();
    }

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
      <div class="flex items-center justify-between gap-2 px-1 text-[11px] text-[var(--md-sys-color-on-surface-variant)] font-medium">
        <div class="flex items-center gap-1.5">
          <Radio class={`w-3.5 h-3.5 ${isPlaying() ? 'text-[var(--md-sys-color-primary)] animate-pulse' : 'opacity-60'}`} />
          <span>Live Studio Audio Bus</span>
          <span class="text-[10px] opacity-75">
            ({speakerTracks().length} Channel{speakerTracks().length > 1 ? 's' : ''})
          </span>
        </div>
        <div class="flex items-center gap-2">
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
