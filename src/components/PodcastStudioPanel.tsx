import { For, Show, createMemo, type Component } from 'solid-js';
import {
  Headphones,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Square,
  Mic,
  MicOff,
  Send,
  Sparkles,
  RefreshCw,
  Clock
} from 'lucide-solid';
import {
  formatMathSymbolsInText,
  formatSecondsToTimestamp,
  resolveVoiceInputCapability,
  type AdaptiveWindowFlags,
  type GeminiPrebuiltVoice,
  type PodcastEpisode,
  type PodcastHost,
  type VoiceInputEngine
} from '../utils/userscript-helpers';
import { PodcastWaveformVisualizer } from './PodcastWaveformVisualizer';

const GEMINI_VOICE_OPTIONS: Array<{ voiceName: GeminiPrebuiltVoice; label: string }> = [
  { voiceName: 'Kore', label: 'Kore (Female)' },
  { voiceName: 'Puck', label: 'Puck (Male)' },
  { voiceName: 'Zephyr', label: 'Zephyr (Female)' },
  { voiceName: 'Fenrir', label: 'Fenrir (Male)' },
  { voiceName: 'Charon', label: 'Charon (Male)' }
];

interface PodcastStudioPanelProps {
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
  qaDraft: string;
  onChangeHostCount: (count: number) => void;
  onUpdateHost: (index: number, field: 'name' | 'voiceName', value: string) => void;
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
  voiceInputEngine?: VoiceInputEngine;
}

export const PodcastStudioPanel: Component<PodcastStudioPanelProps> = (props) => {
  const voiceInputEngine = (): VoiceInputEngine => props.voiceInputEngine ?? 'browser';
  const hasSpeechRecognition = () =>
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  const voiceCapability = createMemo(() =>
    resolveVoiceInputCapability({
      engine: voiceInputEngine(),
      hasSpeechRecognition: hasSpeechRecognition()
    })
  );
  const safeIdx = createMemo(() =>
    props.episode && props.episode.turns.length > 0
      ? Math.max(0, Math.min(props.activeTurnIdx, props.episode.turns.length - 1))
      : 0
  );
  const activeTurn = createMemo(() => props.episode?.turns?.[safeIdx()] || null);
  const statusLabel = createMemo(() => {
    const turn = activeTurn();
    const ep = props.episode;
    if (props.isInteracting) return 'Hosts are responding to your question...';
    if (props.playbackStatus === 'playing' && turn) {
      return `Speaking: ${turn.speaker} (${turn.voiceName || 'Kore'}) · ${safeIdx() + 1}/${ep?.turns.length || 0}`;
    }
    if (props.playbackStatus === 'paused' && turn) {
      return `Paused at ${turn.speaker} · ${safeIdx() + 1}/${ep?.turns.length || 0}`;
    }
    if (ep) {
      return `Ready · Turn ${safeIdx() + 1}/${ep.turns.length} · ${ep.hostCount} hosts`;
    }
    return 'Configure hosts and generate your roundtable audio overview.';
  });

  return (
    <div class="space-y-3 min-w-0 yt-podcast-studio" data-podcast-video-id={props.videoId}>
      {/* Host Configuration & Generate Card */}
      <div class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-3.5 space-y-3 yt-podcast-setup-card">
        <div class="flex flex-wrap items-center justify-between gap-2.5 yt-podcast-setup-top">
          <div class="min-w-0">
            <div class="flex items-center gap-2 text-xs font-semibold text-[var(--md-sys-color-on-surface)] yt-podcast-title">
              <Headphones class="w-4 h-4 text-[var(--md-sys-color-primary)] flex-shrink-0" />
              <span>Audio Overview &middot; Interactive Podcast</span>
            </div>
            <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5 yt-podcast-subtitle">
              Multi-host discussion generated from the video summary — interrupt anytime by text or voice.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-1.5 yt-podcast-host-controls">
            <label
              for={`sim-pod-hosts-${props.videoId}`}
              class="text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)] yt-podcast-host-label"
            >
              Hosts:
            </label>
            <button
              type="button"
              onClick={() => props.onChangeHostCount(props.hostCount - 1)}
              disabled={props.hostCount <= 2 || props.isGenerating}
              aria-label="Decrease host count"
              class="w-7 h-7 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] disabled:opacity-40 border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] text-xs font-semibold cursor-pointer yt-podcast-count-btn yt-podcast-count-minus"
            >
              -
            </button>
            <select
              id={`sim-pod-hosts-${props.videoId}`}
              aria-label="Number of podcast hosts"
              value={props.hostCount}
              onChange={(e) => props.onChangeHostCount(parseInt(e.currentTarget.value, 10))}
              disabled={props.isGenerating}
              class="m3-select bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2.5 py-1 text-xs focus:outline-none cursor-pointer yt-podcast-host-count-select"
            >
              <For each={[2, 3, 4, 5, 6]}>
                {(n) => (
                  <option
                    value={n}
                    class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                  >
                    {n} Hosts
                  </option>
                )}
              </For>
            </select>
            <button
              type="button"
              onClick={() => props.onChangeHostCount(props.hostCount + 1)}
              disabled={props.hostCount >= 6 || props.isGenerating}
              aria-label="Increase host count"
              class="w-7 h-7 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] disabled:opacity-40 border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] text-xs font-semibold cursor-pointer yt-podcast-count-btn yt-podcast-count-plus"
            >
              +
            </button>

            <button
              type="button"
              onClick={() => props.onGenerateEpisode()}
              disabled={props.isGenerating}
              class="px-3.5 py-1.5 rounded-full bg-[var(--md-sys-color-primary)] hover:opacity-90 disabled:opacity-50 text-[var(--md-sys-color-on-primary)] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-opacity yt-podcast-generate-btn"
            >
              <Show
                when={props.isGenerating}
                fallback={<Sparkles class="w-3.5 h-3.5" />}
              >
                <RefreshCw class="w-3.5 h-3.5 animate-spin" />
              </Show>
              <span>
                {props.isGenerating
                  ? 'Composing Show...'
                  : props.episode
                  ? 'Regenerate Podcast'
                  : 'Generate Podcast'}
              </span>
            </button>
          </div>
        </div>

        {/* Editable Host Roster */}
        <div
          class={`grid gap-2 yt-podcast-hosts-grid ${
            props.adaptive.isCompact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
          }`}
        >
          <For each={props.hosts}>
            {(host, idx) => (
              <div
                data-host-index={idx()}
                class="flex items-center gap-2 p-2.5 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] min-w-0 yt-podcast-host-card"
              >
                <div
                  style={{
                    'border-color': host.color,
                    color: host.color
                  }}
                  class="w-7 h-7 rounded-full border bg-[var(--md-sys-color-surface-container-high)] flex items-center justify-center text-xs font-bold flex-shrink-0 yt-podcast-host-avatar"
                >
                  {(host.name || 'H').slice(0, 1).toUpperCase()}
                </div>
                <div class="flex-1 min-w-0 yt-podcast-host-meta">
                  <input
                    type="text"
                    value={host.name}
                    maxlength={28}
                    aria-label={`Host ${idx() + 1} name`}
                    onInput={(e) => props.onUpdateHost(idx(), 'name', e.currentTarget.value)}
                    class="w-full bg-transparent text-xs font-semibold text-[var(--md-sys-color-on-surface)] border-b border-transparent focus:border-[var(--md-sys-color-primary)] focus:outline-none truncate yt-podcast-host-name-input"
                  />
                  <div class="text-[10px] text-[var(--md-sys-color-on-surface-variant)] truncate yt-podcast-host-role">
                    {host.role}
                  </div>
                </div>
                <select
                  aria-label={`Host ${idx() + 1} voice`}
                  value={host.voiceName}
                  onChange={(e) => props.onUpdateHost(idx(), 'voiceName', e.currentTarget.value)}
                  class="m3-select bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2 py-1 text-[11px] focus:outline-none cursor-pointer flex-shrink-0 max-w-[138px] yt-podcast-host-voice-select"
                >
                  <For each={GEMINI_VOICE_OPTIONS}>
                    {(v) => (
                      <option
                        value={v.voiceName}
                        class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                      >
                        {v.label}
                      </option>
                    )}
                  </For>
                </select>
              </div>
            )}
          </For>
        </div>
      </div>

      <Show
        when={!props.isGenerating}
        fallback={
          <div class="bg-[var(--md-sys-color-surface-container-low)] border border-dashed border-[var(--md-sys-color-outline-variant)] rounded-2xl p-6 text-center space-y-2 yt-loading-view">
            <RefreshCw class="w-5 h-5 text-[var(--md-sys-color-primary)] animate-spin mx-auto" />
            <div class="text-xs font-semibold text-[var(--md-sys-color-on-surface)] yt-loading-text">
              Composing {props.hostCount}-host podcast script&hellip;
            </div>
            <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] max-w-md mx-auto">
              Preparing speaker turns and audio voices for &ldquo;{props.videoTitle}&rdquo;.
            </p>
          </div>
        }
      >
        <Show
          when={props.episode}
          fallback={
            <div class="bg-[var(--md-sys-color-surface-container-low)] border border-dashed border-[var(--md-sys-color-outline-variant)] rounded-2xl p-6 text-center space-y-2 yt-podcast-empty">
              <div class="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                Ready to turn &ldquo;{props.videoTitle}&rdquo; into a {props.hostCount}-host interactive podcast
              </div>
              <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] max-w-md mx-auto">
                Customize the number of hosts (2&ndash;6), names, and neural voices above, then click{' '}
                <strong>Generate Podcast</strong>. You can interrupt with typed or spoken questions at any point.
              </p>
            </div>
          }
        >
          {(ep) => (
            <>
              {/* Player Bar */}
              <div class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-3 space-y-2.5 yt-podcast-player-card">
                <div class="flex flex-wrap items-center justify-between gap-2 min-w-0 yt-podcast-player-info">
                  <div class="min-w-0 flex-1">
                    <div class="text-xs font-semibold text-[var(--md-sys-color-on-surface)] truncate yt-podcast-ep-title">
                      {ep().title}
                    </div>
                    <div class="text-[11px] text-[var(--md-sys-color-primary)] mt-0.5 truncate yt-podcast-now-playing">
                      {statusLabel()}
                    </div>
                  </div>
                  <Show when={typeof ep().totalParts === 'number' && (ep().totalParts || 0) >= 1}>
                    <span
                      data-testid="podcast-gen-badge"
                      class={`yt-podcast-gen-badge inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium border flex-shrink-0 ${
                        ep().isComplete
                          ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] border-[var(--md-sys-color-success)]/35 complete'
                          : 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/35 streaming'
                      }`}
                    >
                      {ep().isComplete
                        ? `Full summary (${ep().totalParts} ${ep().totalParts === 1 ? 'part' : 'parts'} · ${ep().turns.length} turns)`
                        : `Streaming Part ${ep().generatedParts || 1} of ${ep().totalParts}…`}
                    </span>
                  </Show>
                </div>

                {/* Multi-Speaker Synchronized Waveform Studio Visualizer */}
                <PodcastWaveformVisualizer
                  hosts={ep().hosts}
                  activeTurn={activeTurn()}
                  playbackStatus={props.playbackStatus}
                  playbackRate={props.playbackRate}
                  isInteracting={props.isInteracting}
                  compact={props.adaptive.isCompact}
                  onPlayFromTurn={props.onPlayFromTurn}
                />

                <div class="flex flex-wrap items-center gap-1.5 yt-podcast-player-controls">
                  <button
                    type="button"
                    onClick={() => props.onStepTurn(-1)}
                    title="Previous speaker turn"
                    aria-label="Previous speaker turn"
                    class="p-1.5 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] cursor-pointer yt-podcast-prev-btn"
                  >
                    <SkipBack class="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onTogglePlayback()}
                    class={`px-3.5 py-1.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors yt-podcast-play-btn ${
                      props.playbackStatus === 'playing'
                        ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] border-[var(--md-sys-color-primary)] active'
                        : 'bg-[var(--md-sys-color-secondary-container)] hover:opacity-90 text-[var(--md-sys-color-on-secondary-container)] border-[var(--md-sys-color-outline-variant)]'
                    }`}
                  >
                    <Show
                      when={props.playbackStatus === 'playing'}
                      fallback={
                        <>
                          <Play class="w-3.5 h-3.5 fill-current" />
                          <span>{props.playbackStatus === 'paused' ? 'Resume' : 'Play Episode'}</span>
                        </>
                      }
                    >
                      <>
                        <Pause class="w-3.5 h-3.5" />
                        <span>Pause</span>
                      </>
                    </Show>
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onStepTurn(1)}
                    title="Next speaker turn"
                    aria-label="Next speaker turn"
                    class="p-1.5 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] cursor-pointer yt-podcast-next-btn"
                  >
                    <SkipForward class="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onStopPlayback()}
                    title="Stop podcast playback"
                    aria-label="Stop podcast playback"
                    class="p-1.5 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] cursor-pointer yt-podcast-stop-btn"
                  >
                    <Square class="w-3.5 h-3.5" />
                  </button>

                  <select
                    aria-label="Podcast playback speed"
                    value={props.playbackRate}
                    onChange={(e) => props.onChangeRate(parseFloat(e.currentTarget.value))}
                    class="m3-select ml-auto bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2.5 py-1 text-[11px] focus:outline-none cursor-pointer yt-podcast-speed-select"
                  >
                    <For each={[0.85, 1.0, 1.15, 1.25, 1.5]}>
                      {(r) => (
                        <option
                          value={r}
                          class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                        >
                          {r}x speed
                        </option>
                      )}
                    </For>
                  </select>
                </div>
              </div>

              {/* Interactive Listener Join-In Bar (Typed + Voice) */}
              <div class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-primary)]/40 rounded-2xl p-2.5 flex items-center gap-2 min-w-0 yt-podcast-qa-bar">
                <input
                  type="text"
                  value={props.qaDraft}
                  onInput={(e) => props.onChangeQaDraft(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (!props.isInteracting && props.qaDraft.trim()) {
                        props.onSubmitInteraction(props.qaDraft, false);
                      }
                    }
                  }}
                  placeholder="Interrupt hosts with a typed or voice question (Enter to ask)..."
                  class="flex-1 min-w-0 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-3.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)] yt-podcast-qa-input"
                />
                <button
                  type="button"
                  onClick={() => props.onToggleVoiceQuestion()}
                  aria-label="Voice question to podcast hosts"
                  aria-disabled={!voiceCapability().available && !props.isListeningVoice}
                  data-voice-available={voiceCapability().available ? 'true' : 'false'}
                  data-voice-reason={voiceCapability().reason}
                  title={
                    props.isListeningVoice
                      ? 'Listening... click to cancel'
                      : voiceCapability().available
                      ? 'Speak a live question (pauses show & sends to hosts)'
                      : voiceCapability().buttonTitle
                  }
                  class={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 transition-all cursor-pointer yt-podcast-mic-btn ${
                    props.isListeningVoice
                      ? 'bg-[var(--md-sys-color-error)] text-[var(--md-sys-color-on-primary)] ring-2 ring-[var(--md-sys-color-error)]/40 yt-mic-recording'
                      : voiceCapability().available
                      ? 'bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)]'
                      : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border border-dashed border-[var(--md-sys-color-outline-variant)] opacity-55 yt-mic-unavailable'
                  }`}
                >
                  <Show when={props.isListeningVoice} fallback={<Mic class="w-3.5 h-3.5" />}>
                    <MicOff class="w-3.5 h-3.5" />
                  </Show>
                </button>
                <button
                  type="button"
                  onClick={() => props.onSubmitInteraction(props.qaDraft, false)}
                  disabled={props.isInteracting || !props.qaDraft.trim()}
                  class="px-3.5 py-1.5 rounded-full bg-[var(--md-sys-color-primary)] hover:opacity-90 disabled:opacity-40 text-[var(--md-sys-color-on-primary)] font-semibold text-xs inline-flex items-center gap-1.5 flex-shrink-0 cursor-pointer yt-podcast-ask-btn"
                >
                  <Send class="w-3 h-3" />
                  <span>{props.isInteracting ? 'Asking...' : 'Ask Hosts'}</span>
                </button>
              </div>

              {/* Multi-Host Dialogue Timeline */}
              <div class="space-y-2 yt-podcast-dialogue-list">
                <For each={ep().turns}>
                  {(turn, idx) => {
                    const matchedHost = () =>
                      ep().hosts.find(
                        (h) => h.name.toLowerCase() === turn.speaker.toLowerCase()
                      );
                    const accent = () =>
                      turn.isUser
                        ? 'var(--md-sys-color-primary)'
                        : matchedHost()?.color || 'var(--md-sys-color-tertiary)';
                    const isCurrent = () => idx() === safeIdx();
                    return (
                      <div
                        data-turn-idx={idx()}
                        onClick={() => props.onPlayFromTurn(idx())}
                        class={`rounded-2xl p-3 border text-xs transition-colors cursor-pointer yt-podcast-turn ${
                          turn.isUser
                            ? 'bg-[var(--md-sys-color-primary-container)]/50 border-[var(--md-sys-color-primary)]/40 yt-podcast-turn-user'
                            : turn.isResponse
                            ? 'bg-[var(--md-sys-color-tertiary-container)]/50 border-[var(--md-sys-color-tertiary)]/40 yt-podcast-turn-reply'
                            : isCurrent()
                            ? 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-primary)] shadow-xs'
                            : 'bg-[var(--md-sys-color-surface-container-low)] border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-outline)]'
                        } ${isCurrent() ? 'active' : ''}`}
                      >
                        <div class="flex flex-wrap items-center justify-between gap-2 mb-1 yt-podcast-turn-head">
                          <div class="flex items-center gap-2 min-w-0">
                            <span
                              style={{ color: accent() }}
                              class="font-semibold text-xs yt-podcast-turn-speaker"
                            >
                              {turn.speaker}
                            </span>
                            <span class="text-[10px] px-2 py-0.5 rounded-full bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] yt-podcast-turn-role">
                              {turn.isVoiceInput ? 'Voice Interruption' : turn.role}
                            </span>
                          </div>
                          <Show
                            when={
                              typeof turn.timestampSec === 'number' &&
                              Number.isFinite(turn.timestampSec)
                            }
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const sec = turn.timestampSec!;
                                const tsStr = `[${formatSecondsToTimestamp(sec)}]`;
                                props.onSeekTimestamp(tsStr, sec);
                              }}
                              class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--md-sys-color-primary-container)] hover:opacity-90 text-[var(--md-sys-color-on-primary-container)] border border-[var(--md-sys-color-primary)]/30 font-mono text-[10px] tabular-nums cursor-pointer yt-podcast-ts-jump"
                              title={`Jump player to ${formatSecondsToTimestamp(turn.timestampSec!)}`}
                            >
                              <Clock class="w-2.5 h-2.5" />
                              <span>{formatSecondsToTimestamp(turn.timestampSec!)}</span>
                            </button>
                          </Show>
                        </div>
                        <div class="text-[var(--md-sys-color-on-surface)] leading-relaxed yt-podcast-turn-text">
                          {formatMathSymbolsInText(turn.text)}
                        </div>
                      </div>
                    );
                  }}
                </For>
              </div>
            </>
          )}
        </Show>
      </Show>
    </div>
  );
};
