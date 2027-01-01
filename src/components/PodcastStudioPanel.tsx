import { For, Show, createMemo, createSignal, type Component } from 'solid-js';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Square,
  Mic,
  MicOff,
  Send,
  RefreshCw,
  Copy,
  FileText,
  Download
} from 'lucide-solid';
import {
  buildPodcastExportFilename,
  computePodcastCategoryCounts,
  extractPodcastTopics,
  filterPodcastEpisodeTurns,
  formatPodcastEpisodeJson,
  formatPodcastEpisodeMarkdown,
  resolveVoiceInputCapability,
  type PodcastTurnCategory,
  type PodcastTurnSortOrder,
  type VoiceInputEngine
} from '../utils/userscript-helpers';
import { PodcastWaveformVisualizer } from './PodcastWaveformVisualizer';
import { copyTextWithFallback } from '../utils/clipboard';
import { PodcastSetupCard } from './podcast-studio/PodcastSetupCard';
import { PodcastDialogueList } from './podcast-studio/PodcastDialogueList';
import type { PodcastStudioPanelProps } from './podcast-studio/types';

export const PodcastStudioPanel: Component<PodcastStudioPanelProps> = (props) => {
  const [turnSearchQuery, setTurnSearchQuery] = createSignal('');
  const [activeSearchMatchIdx, setActiveSearchMatchIdx] = createSignal(0);
  const [categoryFilter, setCategoryFilter] = createSignal<PodcastTurnCategory>('all');
  const [speakerFilter, setSpeakerFilter] = createSignal('all');
  const [topicFilter, setTopicFilter] = createSignal('all');
  const [sortBy, setSortBy] = createSignal<PodcastTurnSortOrder>('chronological');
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

  const availableTopics = createMemo(() => extractPodcastTopics(props.episode?.turns));
  const categoryCounts = createMemo(() => computePodcastCategoryCounts(props.episode?.turns));

  const filteredTurns = createMemo(() =>
    filterPodcastEpisodeTurns(props.episode?.turns, {
      query: turnSearchQuery(),
      category: categoryFilter(),
      speaker: speakerFilter(),
      topic: topicFilter(),
      sortBy: sortBy()
    })
  );

  const handleStepSearchMatch = (delta: number) => {
    const total = filteredTurns().matchCount;
    if (total <= 0) return;
    const nextIdx = (activeSearchMatchIdx() + delta + total) % total;
    setActiveSearchMatchIdx(nextIdx);
    const targetTurnIdx = filteredTurns().matches[nextIdx]?.index;
    if (typeof targetTurnIdx === 'number' && typeof document !== 'undefined') {
      queueMicrotask(() => {
        const card = document.querySelector(`.yt-podcast-turn[data-turn-idx="${targetTurnIdx}"]`);
        if (card && typeof (card as HTMLElement).scrollIntoView === 'function') {
          const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
          try { (card as HTMLElement).scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' }); } catch {}
        }
      });
    }
  };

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

  return (
    <div class="space-y-3 min-w-0 yt-podcast-studio" data-podcast-video-id={props.videoId}>
      {/* Host Configuration & Generate Card */}
      <PodcastSetupCard
        videoId={props.videoId}
        videoTitle={props.videoTitle}
        adaptive={props.adaptive}
        hostCount={props.hostCount}
        hosts={props.hosts}
        episode={props.episode}
        isGenerating={props.isGenerating}
        onChangeHostCount={props.onChangeHostCount}
        onUpdateHost={props.onUpdateHost}
        onGenerateEpisode={props.onGenerateEpisode}
      />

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

              <PodcastDialogueList
                episode={ep()}
                safeIdx={safeIdx()}
                turnSearchQuery={turnSearchQuery()}
                onChangeSearchQuery={(q) => {
                  setTurnSearchQuery(q);
                  setActiveSearchMatchIdx(0);
                }}
                activeSearchMatchIdx={activeSearchMatchIdx()}
                onStepSearchMatch={handleStepSearchMatch}
                categoryFilter={categoryFilter()}
                onChangeCategoryFilter={(c) => {
                  setCategoryFilter(c);
                  setActiveSearchMatchIdx(0);
                }}
                categoryCounts={categoryCounts()}
                speakerFilter={speakerFilter()}
                onChangeSpeakerFilter={setSpeakerFilter}
                topicFilter={topicFilter()}
                onChangeTopicFilter={setTopicFilter}
                sortBy={sortBy()}
                onChangeSortBy={setSortBy}
                uniqueSpeakers={uniqueSpeakers()}
                availableTopics={availableTopics()}
                hasUserQuestions={hasUserQuestions()}
                filteredTurns={filteredTurns()}
                onPlayFromTurn={props.onPlayFromTurn}
                onSeekTimestamp={props.onSeekTimestamp}
              />
            </>
          )}
        </Show>
      </Show>
    </div>
  );
};
