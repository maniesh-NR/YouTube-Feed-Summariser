import { For, Show, createMemo, createSignal, type Component } from 'solid-js';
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
  Clock,
  Volume2,
  Copy,
  FileText,
  Download,
  Search,
  X
} from 'lucide-solid';
import {
  buildPodcastExportFilename,
  filterPodcastEpisodeTurns,
  formatMathSymbolsInText,
  formatPodcastEpisodeJson,
  formatPodcastEpisodeMarkdown,
  formatSecondsToTimestamp,
  nearestPodcastVoicePitchPreset,
  resolveVoiceInputCapability,
  PODCAST_HOST_ROLE_PRESETS,
  PODCAST_VOICE_PITCH_PRESETS,
  type AdaptiveWindowFlags,
  type GeminiPrebuiltVoice,
  type PodcastEpisode,
  type PodcastHost,
  type PodcastWaveformPreset,
  type VoiceInputEngine
} from '../utils/userscript-helpers';
import { PodcastWaveformVisualizer } from './PodcastWaveformVisualizer';
import { copyTextWithFallback } from '../utils/clipboard';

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

export const PodcastStudioPanel: Component<PodcastStudioPanelProps> = (props) => {
  const [turnSearchQuery, setTurnSearchQuery] = createSignal('');
  const [speakerFilter, setSpeakerFilter] = createSignal('all');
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

  const filteredTurns = createMemo(() =>
    filterPodcastEpisodeTurns(props.episode?.turns, {
      query: turnSearchQuery(),
      speaker: speakerFilter()
    })
  );

  const uniqueSpeakers = createMemo(() => {
    const names = new Set<string>();
    for (const h of props.episode?.hosts || []) {
      if (h?.name) names.add(h.name);
    }
    for (const t of props.episode?.turns || []) {
      if (t?.speaker && !t.isUser) names.add(t.speaker);
    }
    return Array.from(names);
  });

  const hasUserQuestions = createMemo(() =>
    Boolean(props.episode?.turns?.some((t) => t.isUser || t.isResponse))
  );

  const triggerTextDownload = (content: string, filename: string, mime: string) => {
    if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportPodcast = async (format: 'copy' | 'md' | 'json') => {
    const ep = props.episode;
    if (!ep) return;
    const meta = { videoId: props.videoId, videoTitle: props.videoTitle };
    if (format === 'copy') {
      const md = formatPodcastEpisodeMarkdown(ep, meta);
      const res = await copyTextWithFallback(md);
      props.onShowToast?.(res.ok ? 'Podcast script copied as Markdown' : 'Could not copy podcast script');
      return;
    }
    if (format === 'md') {
      const md = formatPodcastEpisodeMarkdown(ep, meta);
      triggerTextDownload(md, buildPodcastExportFilename(ep.title || props.videoTitle, 'md'), 'text/markdown;charset=utf-8');
      props.onShowToast?.('Exported podcast script (.md)');
      return;
    }
    const json = formatPodcastEpisodeJson(ep, meta);
    triggerTextDownload(json, buildPodcastExportFilename(ep.title || props.videoTitle, 'json'), 'application/json;charset=utf-8');
    props.onShowToast?.('Exported podcast episode (.json)');
  };

  const previewHostVoice = (host: PodcastHost) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const text = `Hi, I'm ${host.name}. Ready to discuss ${props.videoTitle ? props.videoTitle.slice(0, 36) : 'this video'}.`;
      const utter = new SpeechSynthesisUtterance(text);
      utter.pitch = host.pitch || 1.0;
      utter.rate = 1.0;
      const voices = window.speechSynthesis.getVoices() || [];
      const isFemale = host.voiceName === 'Kore' || host.voiceName === 'Zephyr';
      const candidate =
        voices.find((v) =>
          isFemale
            ? /female|zira|samantha|karen|victoria/i.test(v.name)
            : /male|david|daniel|alex|george/i.test(v.name)
        ) || voices[0];
      if (candidate) utter.voice = candidate;
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  };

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

        {/* Editable Host Roster with Role, Voice, Pitch & Preview */}
        <div
          class={`grid gap-2 yt-podcast-hosts-grid ${
            props.adaptive.isCompact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
          }`}
        >
          <For each={props.hosts}>
            {(host, idx) => (
              <div
                data-host-index={idx()}
                class="flex flex-col gap-2 p-2.5 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] min-w-0 yt-podcast-host-card"
              >
                <div class="flex items-center gap-2 min-w-0">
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
                    <select
                      aria-label={`Host ${idx() + 1} role`}
                      value={host.role}
                      onChange={(e) => props.onUpdateHost(idx(), 'role', e.currentTarget.value)}
                      class="w-full bg-transparent text-[10.5px] text-[var(--md-sys-color-on-surface-variant)] focus:text-[var(--md-sys-color-on-surface)] cursor-pointer truncate yt-podcast-host-role-select border-none outline-none p-0"
                    >
                      <For each={PODCAST_HOST_ROLE_PRESETS}>
                        {(r) => (
                          <option value={r} class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">
                            {r}
                          </option>
                        )}
                      </For>
                    </select>
                  </div>
                </div>

                <div class="flex items-center gap-1.5 flex-wrap pt-1 border-t border-[var(--md-sys-color-outline-variant)]/40 text-[11px]">
                  <select
                    aria-label={`Host ${idx() + 1} voice`}
                    value={host.voiceName}
                    onChange={(e) => props.onUpdateHost(idx(), 'voiceName', e.currentTarget.value)}
                    class="m3-select bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2 py-0.5 text-[10.5px] focus:outline-none cursor-pointer flex-1 min-w-[100px] yt-podcast-host-voice-select"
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

                  <select
                    aria-label={`Host ${idx() + 1} voice pitch`}
                    value={String(nearestPodcastVoicePitchPreset(host.pitch).pitch)}
                    onChange={(e) => props.onUpdateHost(idx(), 'pitch', parseFloat(e.currentTarget.value) || 1.0)}
                    class="m3-select bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2 py-0.5 text-[10.5px] focus:outline-none cursor-pointer yt-podcast-host-pitch-select"
                  >
                    <For each={PODCAST_VOICE_PITCH_PRESETS}>
                      {(p) => (
                        <option
                          value={String(p.pitch)}
                          class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                        >
                          {p.label}
                        </option>
                      )}
                    </For>
                  </select>

                  <button
                    type="button"
                    onClick={() => previewHostVoice(host)}
                    title={`Preview voice: ${host.name} (${host.voiceName})`}
                    aria-label={`Preview voice for ${host.name}`}
                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[10px] text-[var(--md-sys-color-primary)] font-medium cursor-pointer transition-colors yt-podcast-host-preview-btn"
                  >
                    <Volume2 class="w-3 h-3" />
                    <span>Test</span>
                  </button>
                </div>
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
                Customize the number of hosts (2&ndash;6), names, roles, pitch, and neural voices above, then click{' '}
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
                    <div
                      aria-live="polite"
                      class="text-[11px] text-[var(--md-sys-color-primary)] mt-0.5 truncate yt-podcast-now-playing"
                    >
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

                {/* Multi-Speaker Synchronized Waveform Studio Visualizer with Presets */}
                <PodcastWaveformVisualizer
                  hosts={props.hosts.length === ep().hosts.length ? props.hosts : ep().hosts}
                  activeTurn={activeTurn()}
                  playbackStatus={props.playbackStatus}
                  playbackRate={props.playbackRate}
                  waveformPreset={props.waveformPreset}
                  onChangeWaveformPreset={props.onChangeWaveformPreset}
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

                  <div
                    class="flex flex-wrap items-center gap-1.5 ml-auto yt-podcast-export-bar"
                    role="group"
                    aria-label="Export podcast script"
                  >
                    <button
                      type="button"
                      onClick={() => void handleExportPodcast('copy')}
                      title="Copy podcast script as Markdown"
                      aria-label="Copy podcast script as Markdown"
                      class="px-2.5 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] yt-podcast-export-btn yt-podcast-export-copy-btn"
                    >
                      <Copy class="w-3 h-3" />
                      <span>Copy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportPodcast('md')}
                      title="Download podcast script (.md)"
                      aria-label="Download podcast script as Markdown"
                      class="px-2.5 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] yt-podcast-export-btn yt-podcast-export-md-btn"
                    >
                      <FileText class="w-3 h-3" />
                      <span>.md</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportPodcast('json')}
                      title="Download podcast episode (.json)"
                      aria-label="Download podcast episode as JSON"
                      class="px-2.5 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] yt-podcast-export-btn yt-podcast-export-json-btn"
                    >
                      <Download class="w-3 h-3" />
                      <span>.json</span>
                    </button>
                    <select
                      aria-label="Podcast playback speed"
                      value={props.playbackRate}
                      onChange={(e) => props.onChangeRate(parseFloat(e.currentTarget.value))}
                      class="m3-select bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2.5 py-1 text-[11px] focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] cursor-pointer yt-podcast-speed-select"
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
              </div>

              {/* Interactive Listener Join-In Bar (Typed + Voice) */}
              <div class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-primary)]/40 rounded-2xl p-2.5 flex items-center gap-2 min-w-0 yt-podcast-qa-bar">
                <input
                  type="text"
                  aria-label="Ask or interrupt the podcast hosts"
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

              {/* Dialogue Turn Search & Speaker Filter Bar */}
              <div
                class="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl px-2.5 py-2 flex flex-wrap items-center gap-2 min-w-0 yt-podcast-search-bar"
                role="search"
                aria-label="Search podcast script"
              >
                <div class="relative flex-1 min-w-[150px] flex items-center">
                  <Search class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] absolute left-2.5 pointer-events-none" />
                  <input
                    type="search"
                    value={turnSearchQuery()}
                    onInput={(e) => setTurnSearchQuery(e.currentTarget.value)}
                    placeholder="Search dialogue turns, topics, or timestamps..."
                    aria-label="Search podcast dialogue turns"
                    class="w-full bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-full pl-8 pr-7 py-1 text-[11.5px] text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)] yt-podcast-search-input"
                  />
                  <Show when={turnSearchQuery()}>
                    <button
                      type="button"
                      onClick={() => setTurnSearchQuery('')}
                      aria-label="Clear dialogue search"
                      class="absolute right-2 p-0.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] cursor-pointer yt-podcast-search-clear"
                    >
                      <X class="w-3 h-3" />
                    </button>
                  </Show>
                </div>

                <select
                  aria-label="Filter dialogue by speaker"
                  value={speakerFilter()}
                  onChange={(e) => setSpeakerFilter(e.currentTarget.value)}
                  class="m3-select bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2.5 py-1 text-[11px] focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] cursor-pointer yt-podcast-speaker-filter"
                >
                  <option value="all" class="bg-[var(--md-sys-color-surface-container-high)]">All speakers</option>
                  <For each={uniqueSpeakers()}>
                    {(name) => (
                      <option value={name} class="bg-[var(--md-sys-color-surface-container-high)]">
                        {name}
                      </option>
                    )}
                  </For>
                  <Show when={hasUserQuestions()}>
                    <option value="__user__" class="bg-[var(--md-sys-color-surface-container-high)]">
                      Listener Q&amp;A only
                    </option>
                  </Show>
                </select>

                <span
                  aria-live="polite"
                  class="text-[10.5px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)] px-1 yt-podcast-search-count"
                >
                  {filteredTurns().hasActiveFilter
                    ? `${filteredTurns().matchCount} of ${filteredTurns().totalCount} turns`
                    : `${filteredTurns().totalCount} turns`}
                </span>
              </div>

              {/* Multi-Host Dialogue Timeline */}
              <div class="space-y-2 yt-podcast-dialogue-list">
                <Show
                  when={filteredTurns().matches.length > 0}
                  fallback={
                    <div class="bg-[var(--md-sys-color-surface-container-low)] border border-dashed border-[var(--md-sys-color-outline-variant)] rounded-2xl p-4 text-center space-y-2 yt-podcast-search-empty">
                      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                        No podcast turns match your current search or speaker filter.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setTurnSearchQuery('');
                          setSpeakerFilter('all');
                        }}
                        class="px-3 py-1 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] text-[11px] font-medium cursor-pointer"
                      >
                        Reset filters
                      </button>
                    </div>
                  }
                >
                  <For each={filteredTurns().matches}>
                    {(entry) => {
                      const turn = () => entry.turn;
                      const origIdx = () => entry.index;
                      const matchedHost = () =>
                        ep().hosts.find(
                          (h) => h.name.toLowerCase() === turn().speaker.toLowerCase()
                        );
                      const accent = () =>
                        turn().isUser
                          ? 'var(--md-sys-color-primary)'
                          : matchedHost()?.color || 'var(--md-sys-color-tertiary)';
                      const isCurrent = () => origIdx() === safeIdx();
                      return (
                        <div
                          role="button"
                          tabindex={0}
                          aria-current={isCurrent() ? 'true' : undefined}
                          aria-label={`Turn ${origIdx() + 1} by ${turn().speaker} (${turn().isVoiceInput ? 'Voice Interruption' : turn().role}). Press Enter to play from here.`}
                          data-turn-idx={origIdx()}
                          onClick={() => props.onPlayFromTurn(origIdx())}
                          onKeyDown={(e) => {
                            if (e.target !== e.currentTarget) return;
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              props.onPlayFromTurn(origIdx());
                            }
                          }}
                          class={`rounded-2xl p-3 border text-xs transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] yt-podcast-turn ${
                            turn().isUser
                              ? 'bg-[var(--md-sys-color-primary-container)]/50 border-[var(--md-sys-color-primary)]/40 yt-podcast-turn-user'
                              : turn().isResponse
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
                                {turn().speaker}
                              </span>
                              <span class="text-[10px] px-2 py-0.5 rounded-full bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] yt-podcast-turn-role">
                                {turn().isVoiceInput ? 'Voice Interruption' : turn().role}
                              </span>
                            </div>
                            <Show
                              when={
                                typeof turn().timestampSec === 'number' &&
                                Number.isFinite(turn().timestampSec)
                              }
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const sec = turn().timestampSec!;
                                  const tsStr = `[${formatSecondsToTimestamp(sec)}]`;
                                  props.onSeekTimestamp(tsStr, sec);
                                }}
                                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--md-sys-color-primary-container)] hover:opacity-90 text-[var(--md-sys-color-on-primary-container)] border border-[var(--md-sys-color-primary)]/30 font-mono text-[10px] tabular-nums cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] yt-podcast-ts-jump"
                                title={`Jump player to ${formatSecondsToTimestamp(turn().timestampSec!)}`}
                              >
                                <Clock class="w-2.5 h-2.5" />
                                <span>{formatSecondsToTimestamp(turn().timestampSec!)}</span>
                              </button>
                            </Show>
                          </div>
                          <div class="text-[var(--md-sys-color-on-surface)] leading-relaxed yt-podcast-turn-text">
                            {formatMathSymbolsInText(turn().text)}
                          </div>
                        </div>
                      );
                    }}
                  </For>
                </Show>
              </div>
            </>
          )}
        </Show>
      </Show>
    </div>
  );
};
