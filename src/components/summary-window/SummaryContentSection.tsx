import { type Component, type JSX, type Setter } from 'solid-js';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  ExternalLink,
  Languages,
  Lock,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Terminal,
  Unlock,
  Volume2,
  X
} from 'lucide-solid';
import {
  DECISION_COORDINATOR_MODEL,
  TRANSLATE_TARGET_LANGUAGES,
  buildCommonsSearchUrl,
  ensureFallbackVisualMarkers,
  formatMathSymbolsInText,
  safeExternalUrl,
  tokenizeSummaryTextWithVisuals,
  type AdaptiveWindowFlags,
  type PodcastEpisode,
  type PodcastHost,
  type ResponseRatingRecord,
  type SummaryChapter,
  type VoiceInputEngine
} from '../../utils/userscript-helpers';
import {
  getLocalDiagramDataUri,
  getLocalFramePreviewDataUri,
  type ActiveSeekState,
  type FactCheckData,
  type TranslationCacheEntry
} from '../SimulatorTypes';
import { PodcastStudioPanel } from '../PodcastStudioPanel';
import { ResponseRatingBar } from '../ResponseRatingBar';
import { TimestampText } from '../TimestampText';

export interface SummaryContentSectionProps {
  videoId: string;
  videoTitle: string;
  safeVideoWatchUrl: string | null;
  adaptive: AdaptiveWindowFlags;
  winMode: 'summary' | 'transcript' | 'podcast';
  closedSummariesCount: number;
  translateTargetLang: string;
  isTranslating: boolean;
  translatingTargetLang: string;
  translationEntry: TranslationCacheEntry | null;
  isShowingTranslation: boolean;
  translatedTranscriptEnabled: boolean;
  decisionCoordinatorEnabled: boolean;
  decisionCoordinatorSessionUnavailable: boolean;
  transcriptMode: 'fast' | 'deep';
  personaLabel: string;
  personaDescription: string;
  effectiveSystemInstruction: string;
  altTitlesEnabled: boolean;
  chapters: SummaryChapter[];
  isLongVideoChunked: boolean;
  chunkCount: number;
  activeSeek: ActiveSeekState | null;
  followAlong: boolean;
  showVisuals: boolean;
  showFactCheck: boolean;
  showSources: boolean;
  factModel: string;
  activeFactCheck: FactCheckData | null | undefined;
  simFactCheckUnavailable: boolean;
  isRunningFactCheck: boolean;
  activeSummaryText: string;
  activeTranscriptText: string;
  renderFormattedText: (raw: string) => string;
  isRichFormatting: boolean;
  transcriptSearchQuery: string;
  transcriptFilterOnly: boolean;
  activeMatchIndex: number;
  ttsStatus: 'idle' | 'playing' | 'paused';
  activeTtsLine: number | null;
  responseRatings: Record<string, ResponseRatingRecord>;
  openRatingNoteKey: string | null;
  setOpenRatingNoteKey: Setter<string | null>;
  // Podcast
  podcastHostCount: number;
  podcastHosts: PodcastHost[];
  podcastEpisode: PodcastEpisode | null;
  podcastGenerating: boolean;
  podcastInteracting: boolean;
  podcastListeningVoice: boolean;
  podcastPlaybackStatus: 'idle' | 'playing' | 'paused';
  podcastActiveTurnIdx: number;
  podcastRate: number;
  podcastQaDraft: string;
  voiceInputEngine: VoiceInputEngine;
  onToggleReadabilityMode: () => void;
  onToggleExportMenu: () => void;
  onOpenHistory: () => void;
  onChangeTranslateTargetLang?: (lang: string) => void;
  onTranslateActive?: () => void;
  onToggleTranslationView?: () => void;
  onToggleTranslatedTranscript?: () => void;
  onToggleSimDecisionUnavailable?: (val: boolean) => void;
  onSetTranscriptMode: (mode: 'fast' | 'deep') => void;
  onSetAltTitlesEnabled: (enabled: boolean) => void;
  onSeekTimestamp: (tsStr: string, seconds: number) => void;
  onToggleSimFactCheckUnavailable?: (val: boolean) => void;
  onRerunFactCheck?: () => void;
  onToggleSummaryOpt?: (patch: { fc?: boolean; src?: boolean; img?: boolean }) => void;
  onRateResponse: (
    videoId: string,
    targetType: 'summary' | 'transcript' | 'followup',
    rating: 'up' | 'down',
    targetId: string,
    note?: string
  ) => void;
  onShowToast: (msg: string, targetVideoId?: string | null) => void;
  onChangeTranscriptSearch: (q: string) => void;
  onChangeTranscriptFilterOnly: (checked: boolean) => void;
  onSetActiveMatchIndex: (idx: number) => void;
  onToggleFollowAlong: () => void;
  onChangePodcastHostCount: (count: number) => void;
  onUpdatePodcastHost: (index: number, field: 'name' | 'voiceName', value: string) => void;
  onGeneratePodcast: () => void;
  onTogglePodcastPlayback: () => void;
  onStepPodcastTurn: (delta: number) => void;
  onStopPodcastPlayback: () => void;
  onChangePodcastRate: (rate: number) => void;
  onPlayPodcastFromTurn: (idx: number) => void;
  onChangePodcastQaDraft: (val: string) => void;
  onSubmitPodcastInteraction: (query?: string, isVoice?: boolean) => void;
  onTogglePodcastVoiceQuestion: () => void;
}

export const SummaryContentSection: Component<SummaryContentSectionProps> = (props) => {
  return (
    <>
      {props.winMode !== 'podcast' && (
        <>
          {/* Quick Window Action Bar */}
          <div class="flex items-center gap-2 p-2.5 bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl text-xs flex-wrap yt-summary-page-bar">
            {props.safeVideoWatchUrl && (
              <a
                href={props.safeVideoWatchUrl}
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-primary-container)] hover:opacity-90 text-[var(--md-sys-color-on-primary-container)] border border-[var(--md-sys-color-primary)]/30 transition-opacity font-medium yt-open-video-pill"
                title="Open this YouTube video in a new tab"
              >
                <ExternalLink class="w-3.5 h-3.5" />
                <span>Open video in new tab</span>
              </a>
            )}
            <button
              type="button"
              onClick={props.onToggleReadabilityMode}
              class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-secondary-container)] hover:opacity-90 text-[var(--md-sys-color-on-secondary-container)] border border-[var(--md-sys-color-outline-variant)] transition-opacity font-medium yt-readability-pill cursor-pointer"
              title="Clean typography readability view"
            >
              <BookOpen class="w-3.5 h-3.5" />
              <span>Readability view</span>
            </button>
            <button
              type="button"
              onClick={props.onToggleExportMenu}
              class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] transition-colors font-medium yt-export-pill cursor-pointer"
              title="Export formatted summary or transcript"
            >
              <Download class="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={props.onOpenHistory}
              class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-tertiary-container)] hover:opacity-90 text-[var(--md-sys-color-on-tertiary-container)] border border-[var(--md-sys-color-tertiary)]/30 transition-opacity font-medium yt-history-pill tabular-nums cursor-pointer"
              title="Browse previous summaries that were closed"
            >
              <Clock class="w-3.5 h-3.5" />
              <span>Previous summaries ({props.closedSummariesCount})</span>
            </button>
          </div>

          {/* Translate & Coordinator Action Bar */}
          <div
            data-testid="translate-bar"
            class="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl text-xs yt-translate-bar"
          >
            <div class="flex flex-wrap items-center gap-2">
              <span class="inline-flex items-center gap-1 font-semibold text-[var(--md-sys-color-primary)]">
                <Languages class="w-3.5 h-3.5" />
                <span>Translate:</span>
              </span>
              <select
                aria-label="Translate target language"
                data-testid="translate-lang-select"
                value={props.translateTargetLang}
                onChange={(e) => props.onChangeTranslateTargetLang?.(e.currentTarget.value)}
                class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2.5 py-1 text-xs text-[var(--md-sys-color-on-surface)] cursor-pointer"
              >
                {TRANSLATE_TARGET_LANGUAGES.map((lang) => (
                  <option value={lang}>{lang}</option>
                ))}
              </select>
              <button
                type="button"
                data-testid="translate-action-btn"
                disabled={Boolean(
                  props.isTranslating &&
                    (!props.translatingTargetLang || props.translatingTargetLang === props.translateTargetLang)
                )}
                onClick={props.onTranslateActive}
                class="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer yt-translate-btn"
              >
                {props.isTranslating &&
                (!props.translatingTargetLang || props.translatingTargetLang === props.translateTargetLang) ? (
                  <>
                    <RefreshCw class="w-3 h-3 animate-spin" />
                    <span>Translating&hellip;</span>
                  </>
                ) : props.isTranslating ? (
                  <span>Translate &rarr; {props.translateTargetLang}</span>
                ) : (
                  <span>Translate {props.winMode === 'transcript' ? 'Transcript' : 'Summary'}</span>
                )}
              </button>
              {props.translationEntry?.text && (
                <button
                  type="button"
                  data-testid="translation-toggle-btn"
                  onClick={props.onToggleTranslationView}
                  class={`px-2.5 py-1 rounded-full border font-medium cursor-pointer transition-colors yt-translate-view-toggle ${
                    props.isShowingTranslation
                      ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border-[var(--md-sys-color-primary)]/40'
                      : 'bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)]'
                  }`}
                >
                  {props.isShowingTranslation
                    ? `Showing ${props.translationEntry?.targetLanguage ?? ''} · Switch to Original`
                    : `Show ${props.translationEntry?.targetLanguage ?? ''}`}
                </button>
              )}
              {props.winMode === 'transcript' && props.onToggleTranslatedTranscript && (
                <button
                  type="button"
                  data-testid="translated-transcript-toggle"
                  aria-pressed={props.translatedTranscriptEnabled}
                  onClick={props.onToggleTranslatedTranscript}
                  class={`px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer yt-translated-tx-toggle ${
                    props.translatedTranscriptEnabled
                      ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40'
                      : 'bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)]'
                  }`}
                  title="Auto-translate transcripts via gemini-3.5-live-translate-preview"
                >
                  {props.translatedTranscriptEnabled ? 'Translated Transcript: ON' : 'Translated Transcript'}
                </button>
              )}
            </div>

            <div class="flex items-center gap-2 text-[11px]">
              <span
                data-testid="win-decision-status"
                class={`px-2 py-0.5 rounded-full border font-mono ${
                  !props.decisionCoordinatorEnabled
                    ? 'bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)]'
                    : props.decisionCoordinatorSessionUnavailable
                    ? 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] border-[var(--md-sys-color-warning)]/40'
                    : 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] border-[var(--md-sys-color-success)]/40'
                }`}
              >
                {!props.decisionCoordinatorEnabled
                  ? 'Ladder Routing'
                  : props.decisionCoordinatorSessionUnavailable
                  ? `${DECISION_COORDINATOR_MODEL} unavailable -> Ladder`
                  : `${DECISION_COORDINATOR_MODEL}: Active`}
              </span>
              {props.onToggleSimDecisionUnavailable && props.decisionCoordinatorEnabled && (
                <label class="inline-flex items-center gap-1 cursor-pointer text-[var(--md-sys-color-on-surface-variant)] select-none">
                  <input
                    type="checkbox"
                    data-testid="sim-decision-unavailable"
                    checked={props.decisionCoordinatorSessionUnavailable}
                    onChange={(e) => props.onToggleSimDecisionUnavailable?.(e.currentTarget.checked)}
                    class="rounded accent-[var(--md-sys-color-primary)]"
                  />
                  <span>Sim {DECISION_COORDINATOR_MODEL} offline</span>
                </label>
              )}
            </div>
          </div>

          {/* Settings & Live System Prompt Inspector */}
          <div class="bg-[var(--md-sys-color-surface-container)] rounded-2xl p-4 border border-[var(--md-sys-color-outline-variant)] space-y-3 yt-transcript-processing-panel-settings">
            <div class="flex items-center justify-between flex-wrap gap-2.5">
              <div class="flex items-center gap-2">
                <Sparkles class="w-4 h-4 text-[var(--md-sys-color-primary)]" />
                <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                  Transcript Processing &amp; Persona
                </span>
                <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {props.transcriptMode === 'fast' ? 'Fast (Concise)' : 'Deep (Detailed)'} &middot;{' '}
                  {props.personaLabel}
                </span>
              </div>

              <div class="inline-flex rounded-full bg-[var(--md-sys-color-surface-container-high)] p-1 border border-[var(--md-sys-color-outline-variant)]">
                <button
                  type="button"
                  onClick={() => props.onSetTranscriptMode('fast')}
                  class={`px-3 py-1 rounded-full text-xs font-medium transition-all yt-tp-fast-btn cursor-pointer ${
                    props.transcriptMode === 'fast'
                      ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-bold shadow-xs active'
                      : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                  }`}
                >
                  Fast (Concise)
                </button>
                <button
                  type="button"
                  onClick={() => props.onSetTranscriptMode('deep')}
                  class={`px-3 py-1 rounded-full text-xs font-medium transition-all yt-tp-deep-btn cursor-pointer ${
                    props.transcriptMode === 'deep'
                      ? 'bg-[var(--md-sys-color-tertiary)] text-[var(--md-sys-color-on-primary)] font-bold shadow-xs active'
                      : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                  }`}
                >
                  Deep (Detailed)
                </button>
              </div>
            </div>

            <div class="bg-[var(--md-sys-color-surface-container-low)] rounded-xl p-3 border border-[var(--md-sys-color-outline-variant)] text-[11px] font-mono text-[var(--md-sys-color-on-surface)] space-y-1.5">
              <div class="flex flex-wrap items-center justify-between gap-1.5 text-[10px] uppercase font-bold text-[var(--md-sys-color-on-surface-variant)] tracking-wider">
                <span class="flex items-center gap-1.5 text-[var(--md-sys-color-primary)] whitespace-nowrap">
                  <Terminal class="w-3.5 h-3.5 flex-shrink-0" />
                  <span>System Prompt Passed to Gemini</span>
                </span>
                <span class="text-[var(--md-sys-color-on-surface-variant)] font-normal font-sans lowercase truncate max-w-full">
                  systemInstruction.parts[0]
                </span>
              </div>
              <p class="text-[var(--md-sys-color-on-surface)] leading-relaxed font-sans text-xs italic bg-[var(--md-sys-color-surface-container)] p-2.5 rounded-xl border border-[var(--md-sys-color-outline-variant)] yt-system-prompt-preview whitespace-pre-line">
                &ldquo;{props.effectiveSystemInstruction}&rdquo;
              </p>
              <div class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] font-sans">
                Active persona directive: {props.personaDescription}
              </div>
            </div>

            <label class="flex items-center justify-between gap-3 pt-2 border-t border-[var(--md-sys-color-outline-variant)] cursor-pointer text-xs text-[var(--md-sys-color-on-surface)]">
              <span class="font-medium">
                Auto-replace clickbait feed titles with AI titles (yields to DeArrow)
              </span>
              <input
                type="checkbox"
                checked={props.altTitlesEnabled}
                onChange={(e) => props.onSetAltTitlesEnabled(e.currentTarget.checked)}
                aria-label="Window Alternative AI Titles Setting"
                class="rounded accent-[var(--md-sys-color-primary)] focus:ring-0 focus:ring-offset-0 w-3.5 h-3.5 cursor-pointer yt-window-alt-titles-setting"
              />
            </label>
          </div>

          {props.chapters.length >= 2 && (
            <div class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-3 space-y-2 yt-chapter-bar">
              <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span class="font-semibold text-[var(--md-sys-color-on-surface)]">
                  Chapters ({props.chapters.length})
                </span>
                {props.isLongVideoChunked && (
                  <span class="text-[11px] text-[var(--md-sys-color-primary)] font-medium tabular-nums yt-chapter-meta">
                    Chapter-Aware Chunked (&gt;45m) &middot; {props.chunkCount} segments
                  </span>
                )}
              </div>
              <div class="flex flex-wrap gap-1.5 yt-chapter-list">
                {props.chapters.map((ch) => {
                  const isActive =
                    props.activeSeek != null &&
                    props.activeSeek.seconds >= ch.startSec &&
                    (ch.endSec == null || props.activeSeek.seconds < ch.endSec);
                  return (
                    <button
                      type="button"
                      data-chapter-sec={ch.startSec}
                      data-chapter-ts={ch.tsStr}
                      onClick={() => props.onSeekTimestamp(ch.tsStr, ch.startSec)}
                      class={`yt-chapter-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs transition-colors cursor-pointer whitespace-nowrap max-w-full ${
                        isActive
                          ? 'active bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/60 font-semibold'
                          : 'bg-[var(--md-sys-color-surface-container-low)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border-[var(--md-sys-color-outline-variant)]'
                      }`}
                      title={`Jump to ${ch.tsStr} ${ch.title}`}
                    >
                      <span class="yt-chapter-ts font-mono tabular-nums text-[var(--md-sys-color-primary)] flex-shrink-0">
                        {ch.tsStr}
                      </span>
                      <span class="yt-chapter-title truncate max-w-[200px]">{ch.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {props.winMode === 'podcast' ? (
        <PodcastStudioPanel
          videoId={props.videoId}
          videoTitle={props.videoTitle}
          adaptive={props.adaptive}
          hostCount={props.podcastHostCount}
          hosts={props.podcastHosts}
          episode={props.podcastEpisode}
          isGenerating={props.podcastGenerating}
          isInteracting={props.podcastInteracting}
          isListeningVoice={props.podcastListeningVoice}
          playbackStatus={props.podcastPlaybackStatus}
          activeTurnIdx={props.podcastActiveTurnIdx}
          playbackRate={props.podcastRate}
          qaDraft={props.podcastQaDraft}
          onChangeHostCount={props.onChangePodcastHostCount}
          onUpdateHost={props.onUpdatePodcastHost}
          onGenerateEpisode={props.onGeneratePodcast}
          onTogglePlayback={props.onTogglePodcastPlayback}
          onStepTurn={props.onStepPodcastTurn}
          onStopPlayback={props.onStopPodcastPlayback}
          onChangeRate={props.onChangePodcastRate}
          onPlayFromTurn={props.onPlayPodcastFromTurn}
          onChangeQaDraft={props.onChangePodcastQaDraft}
          onSubmitInteraction={props.onSubmitPodcastInteraction}
          onToggleVoiceQuestion={props.onTogglePodcastVoiceQuestion}
          onSeekTimestamp={props.onSeekTimestamp}
          voiceInputEngine={props.voiceInputEngine}
        />
      ) : props.winMode === 'summary' ? (
        <div class="space-y-4 max-w-none">
          <div class="bg-[var(--md-sys-color-surface-container)] p-4 rounded-2xl border border-[var(--md-sys-color-outline-variant)]">
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-semibold text-[var(--md-sys-color-primary)] tracking-wide uppercase">
                {props.personaLabel} &middot; {props.transcriptMode === 'fast' ? 'Fast Brief' : 'Deep Breakdown'}
              </span>
              <span class="text-[10px] text-[var(--md-sys-color-on-surface-variant)] font-mono tabular-nums">
                {props.transcriptMode === 'fast' ? '~1.5 min read' : '~5.0 min read'}
              </span>
            </div>
            <div
              class={`text-[var(--md-sys-color-on-surface)] space-y-3 yt-summary-text-body ${
                props.isRichFormatting ? '' : 'yt-gen-plain-text'
              }`}
              style={{
                'font-family': 'var(--yt-gen-font, var(--font-sans))',
                'font-size': 'var(--yt-gen-font-size, 14px)',
                'line-height': 'var(--yt-gen-line-height, 1.6)'
              }}
            >
              {(() => {
                const preparedSummary = props.showVisuals
                  ? ensureFallbackVisualMarkers(props.activeSummaryText, 3)
                  : props.activeSummaryText.replace(/\[\[(?:FRAME|IMG|IMAGE|GEN)\s+[^\]]+\]\]/gi, '');
                const segments = tokenizeSummaryTextWithVisuals(props.renderFormattedText(preparedSummary));
                return segments.map((seg) => {
                  if (seg.kind === 'markdown') {
                    return (
                      <div class="whitespace-pre-line">
                        <TimestampText
                          text={seg.text}
                          onSeek={props.onSeekTimestamp}
                          activeSeekSec={props.activeSeek?.seconds ?? null}
                        />
                      </div>
                    );
                  }
                  if (seg.kind === 'frame') {
                    return (
                      <div class="yt-visual-card yt-frame-card rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] overflow-hidden max-w-md shadow-xs">
                        <button
                          type="button"
                          onClick={() => props.onSeekTimestamp(`[${seg.tsStr}]`, seg.seconds)}
                          title={`Play at ${seg.tsStr}`}
                          class="yt-frame-preview relative w-full aspect-video block bg-slate-950 overflow-hidden cursor-pointer group"
                        >
                          <img
                            src={getLocalFramePreviewDataUri(seg.tsStr, seg.caption)}
                            alt={seg.caption}
                            class="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                          />
                          <span class="yt-frame-badge absolute bottom-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/80 text-white text-[11px] font-mono font-semibold">
                            <Play class="w-3 h-3 fill-current" />
                            {seg.tsStr}
                          </span>
                        </button>
                        <div class="yt-visual-caption px-3 py-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                          {seg.caption}
                        </div>
                      </div>
                    );
                  }
                  if (seg.kind === 'img') {
                    const searchUrl = buildCommonsSearchUrl(seg.terms);
                    return (
                      <div class="yt-visual-card yt-commons-card rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] overflow-hidden max-w-md shadow-xs">
                        <img src={getLocalDiagramDataUri(seg.terms)} alt={seg.caption} class="yt-commons-img w-full block" />
                        <div class="yt-visual-caption px-3 py-2 text-xs text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-between gap-2 flex-wrap">
                          <span>{seg.caption}</span>
                          <a
                            href={searchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            class="inline-flex items-center gap-1 text-[var(--md-sys-color-primary)] hover:underline font-medium"
                          >
                            <span>Wikimedia Commons</span>
                            <ExternalLink class="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    );
                  }
                  return null;
                });
              })()}
            </div>
          </div>

          {/* Fact-Check & Verification Panel */}
          {props.showFactCheck || props.showSources ? (
            <div
              data-testid="fact-check-box"
              class={`yt-fact-box rounded-2xl p-4 space-y-3 border ${
                props.activeFactCheck || props.isRunningFactCheck
                  ? 'bg-[var(--md-sys-color-success-container)]/45 border-[var(--md-sys-color-success)]/35'
                  : 'bg-[var(--md-sys-color-surface-container)] border-[var(--md-sys-color-outline-variant)]'
              }`}
            >
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <div class="yt-fact-header flex items-center gap-2 text-[var(--md-sys-color-success)] font-semibold text-xs uppercase tracking-wide">
                  <CheckCircle2 class="w-4 h-4 flex-shrink-0" />
                  <span>Fact-check &amp; Verification</span>
                </div>
                <span class="yt-fact-model-badge text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-[var(--md-sys-color-surface-container-low)]/80 border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)]">
                  {props.activeFactCheck?.model || props.factModel || 'gemini-3.8-flash'} &middot; Google Search
                </span>
              </div>

              {props.activeFactCheck?.fallbackFrom && (
                <div
                  role="status"
                  class="yt-fact-fallback-note px-3 py-1.5 rounded-xl bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] border border-[var(--md-sys-color-warning)]/35 text-[11px] font-medium"
                >
                  Fact-Check model &ldquo;{props.activeFactCheck?.fallbackFrom}&rdquo; unavailable — stepped down to{' '}
                  {props.activeFactCheck?.model}.
                </div>
              )}

              {props.isRunningFactCheck ? (
                <div class="text-xs text-[var(--md-sys-color-on-surface-variant)] flex items-center gap-2 py-2">
                  <RefreshCw class="w-3.5 h-3.5 animate-spin text-[var(--md-sys-color-success)]" />
                  <span>Verifying claims and gathering grounding sources&hellip;</span>
                </div>
              ) : props.activeFactCheck ? (
                <>
                  <p class="text-xs text-[var(--md-sys-color-on-surface)] leading-relaxed">
                    {props.activeFactCheck.summary}
                  </p>

                  {props.showFactCheck && props.activeFactCheck.claims.length > 0 && (
                    <div class="space-y-2">
                      {props.activeFactCheck.claims.map((c) => (
                        <div class="rounded-xl bg-[var(--md-sys-color-surface-container-low)]/85 border border-[var(--md-sys-color-outline-variant)] p-2.5 text-xs space-y-1">
                          <div class="flex items-start gap-2 flex-wrap">
                            <span
                              class={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                c.verdict === 'supported'
                                  ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] border border-[var(--md-sys-color-success)]/35'
                                  : c.verdict === 'partly_true'
                                  ? 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] border border-[var(--md-sys-color-warning)]/35'
                                  : 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] border border-[var(--md-sys-color-error)]/35'
                              }`}
                            >
                              {c.verdict === 'supported'
                                ? '✅ Supported'
                                : c.verdict === 'partly_true'
                                ? '⚠️ Partly true'
                                : '❌ Contradicted'}
                            </span>
                            <TimestampText
                              text={c.timestamp}
                              onSeek={props.onSeekTimestamp}
                              activeSeekSec={props.activeSeek?.seconds ?? null}
                              compact
                            />
                            <span class="font-medium text-[var(--md-sys-color-on-surface)] flex-1 min-w-[200px]">
                              {c.claim}
                            </span>
                          </div>
                          <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] pl-1">{c.evidence}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {props.showSources && props.activeFactCheck.sources.length > 0 && (
                    <div class="yt-sources-consulted pt-2 border-t border-[var(--md-sys-color-outline-variant)] space-y-1">
                      <div class="yt-sources-title text-[11px] font-semibold text-[var(--md-sys-color-on-surface)]">
                        Sources consulted (Google Search):
                      </div>
                      {props.activeFactCheck.sources.map((src) => {
                        const safeSrcUri = safeExternalUrl(src.uri);
                        return (
                          <div class="yt-source-item text-[11px] truncate">
                            {safeSrcUri ? (
                              <a
                                href={safeSrcUri}
                                target="_blank"
                                rel="noopener noreferrer"
                                class="inline-flex items-center gap-1 text-[var(--md-sys-color-primary)] hover:underline"
                              >
                                <span>{src.title}</span>
                                <ExternalLink class="w-3 h-3 flex-shrink-0" />
                              </a>
                            ) : (
                              <span class="inline-flex items-center gap-1 text-[var(--md-sys-color-on-surface-variant)] opacity-75">
                                <span>{src.title || 'External source unavailable'}</span>
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <div class="yt-fact-deferred flex items-center justify-between gap-3 flex-wrap text-xs">
                  <span class="text-[var(--md-sys-color-on-surface-variant)]">
                    Automatic Fact-Check after summary is off in Settings. Click Run Fact-Check to verify claims on demand.
                  </span>
                </div>
              )}

              <div class="yt-fact-recheck-bar flex items-center justify-between gap-2 flex-wrap">
                {props.onToggleSimFactCheckUnavailable ? (
                  <label class="flex items-center gap-1.5 text-[11px] text-[var(--md-sys-color-on-surface-variant)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      data-testid="sim-factcheck-unavailable"
                      checked={props.simFactCheckUnavailable}
                      onChange={(e) => props.onToggleSimFactCheckUnavailable?.(e.currentTarget.checked)}
                      class="rounded accent-[var(--md-sys-color-primary)]"
                    />
                    <span>Simulate fact-check model unavailable</span>
                  </label>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={props.onRerunFactCheck}
                  disabled={props.isRunningFactCheck}
                  class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-xs font-medium text-[var(--md-sys-color-on-surface)] disabled:opacity-50 cursor-pointer yt-fact-retry-btn"
                >
                  <RefreshCw class={`w-3 h-3 ${props.isRunningFactCheck ? 'animate-spin' : ''}`} />
                  <span>{props.activeFactCheck ? 'Re-run Fact Check' : 'Run Fact-Check'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div
              data-testid="fact-check-box"
              class="yt-fact-box yt-fact-off bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-3.5 flex items-center justify-between gap-3 flex-wrap text-xs"
            >
              <span class="text-[var(--md-sys-color-on-surface-variant)]">
                Fact-check &amp; source verification is turned off in Settings.
              </span>
              {props.onToggleSummaryOpt && (
                <button
                  type="button"
                  onClick={() => {
                    props.onToggleSummaryOpt?.({ fc: true, src: true });
                    props.onRerunFactCheck?.();
                  }}
                  class="px-3 py-1 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border border-[var(--md-sys-color-primary)]/40 font-semibold cursor-pointer"
                >
                  Enable &amp; Run Fact-Check
                </button>
              )}
            </div>
          )}

          <ResponseRatingBar
            videoId={props.videoId}
            targetType="summary"
            targetId="main"
            label="Rate this summary"
            compact={props.adaptive.isCompact}
            responseRatings={props.responseRatings}
            openRatingNoteKey={props.openRatingNoteKey}
            setOpenRatingNoteKey={props.setOpenRatingNoteKey}
            onRateResponse={props.onRateResponse}
            onShowToast={props.onShowToast}
          />
        </div>
      ) : (
        /* Transcript View with Search, Follow-Along Lock & Clickable Cues */
        <div class="space-y-3">
          {(() => {
            const query = props.transcriptSearchQuery.trim();
            const lines = formatMathSymbolsInText(props.activeTranscriptText).split('\n');
            const matches: { lineIdx: number; start: number; end: number }[] = [];
            if (query) {
              const qLower = query.toLowerCase();
              lines.forEach((line, lineIdx) => {
                const lineLower = line.toLowerCase();
                let pos = lineLower.indexOf(qLower);
                while (pos !== -1) {
                  matches.push({ lineIdx, start: pos, end: pos + qLower.length });
                  pos = lineLower.indexOf(qLower, pos + 1);
                }
              });
            }

            const totalMatches = matches.length;
            const curActive = totalMatches > 0 ? props.activeMatchIndex % totalMatches : -1;

            const jumpMatch = (delta: number) => {
              if (totalMatches === 0) return;
              props.onSetActiveMatchIndex((curActive + delta + totalMatches) % totalMatches);
            };

            const displayedLines =
              props.transcriptFilterOnly && query
                ? lines
                    .map((l, i) => ({ text: l, idx: i }))
                    .filter((item) => item.text.toLowerCase().includes(query.toLowerCase()))
                : lines.map((l, i) => ({ text: l, idx: i }));

            return (
              <>
                <div class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-2.5 flex flex-wrap items-center gap-2 text-xs">
                  <div class="relative flex-1 min-w-[160px] flex items-center">
                    <Search class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] absolute left-3" />
                    <input
                      type="text"
                      value={props.transcriptSearchQuery}
                      onInput={(e) => {
                        props.onChangeTranscriptSearch(e.currentTarget.value);
                        props.onSetActiveMatchIndex(0);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          jumpMatch(e.shiftKey ? -1 : 1);
                        }
                      }}
                      placeholder="Search transcript (press Enter for next)..."
                      class="w-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-full pl-8 pr-7 py-1 text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)] yt-transcript-search-input"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => {
                          props.onChangeTranscriptSearch('');
                          props.onSetActiveMatchIndex(0);
                        }}
                        class="absolute right-2.5 text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer"
                        title="Clear search"
                        aria-label="Clear transcript search"
                      >
                        <X class="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div class="flex items-center gap-1.5 text-[var(--md-sys-color-on-surface-variant)] font-mono tabular-nums text-[11px] px-1">
                    {query ? (
                      totalMatches > 0 ? (
                        <span class="text-[var(--md-sys-color-on-surface)] font-medium">
                          {curActive + 1} of {totalMatches}
                        </span>
                      ) : (
                        <span>0 matches</span>
                      )
                    ) : (
                      <span>Search keywords</span>
                    )}
                  </div>

                  <div class="flex items-center gap-0.5 border-l border-[var(--md-sys-color-outline-variant)] pl-2">
                    <button
                      type="button"
                      onClick={() => jumpMatch(-1)}
                      disabled={totalMatches === 0}
                      class="p-1 rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] disabled:opacity-30 cursor-pointer"
                      title="Previous match (Shift+Enter)"
                      aria-label="Previous match"
                    >
                      <ChevronUp class="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpMatch(1)}
                      disabled={totalMatches === 0}
                      class="p-1 rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] disabled:opacity-30 cursor-pointer"
                      title="Next match (Enter)"
                      aria-label="Next match"
                    >
                      <ChevronDown class="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <label class="flex items-center gap-1.5 text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer border-l border-[var(--md-sys-color-outline-variant)] pl-2 select-none">
                    <input
                      type="checkbox"
                      checked={props.transcriptFilterOnly}
                      onChange={(e) => props.onChangeTranscriptFilterOnly(e.currentTarget.checked)}
                      class="rounded accent-[var(--md-sys-color-primary)] focus:ring-0"
                    />
                    <span class="text-[11px]">Filter lines</span>
                  </label>

                  {/* FEAT-01 Follow-Along Auto-Scroll Lock */}
                  <button
                    type="button"
                    onClick={props.onToggleFollowAlong}
                    aria-pressed={props.followAlong}
                    title={
                      props.followAlong
                        ? 'Follow-Along Lock ON: Auto-scrolls transcript to active TTS/seek cue'
                        : 'Follow-Along Lock OFF: Manual scroll preserved without auto-jumping'
                    }
                    class={`yt-follow-along-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${
                      props.followAlong
                        ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40 active'
                        : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                    }`}
                  >
                    {props.followAlong ? <Lock class="w-3 h-3" /> : <Unlock class="w-3 h-3" />}
                    <span>{props.followAlong ? 'Follow-Along: ON' : 'Follow-Along: OFF'}</span>
                  </button>
                </div>

                <div class="bg-[var(--md-sys-color-surface-container)] p-4 rounded-2xl border border-[var(--md-sys-color-outline-variant)] font-mono text-xs space-y-2 text-[var(--md-sys-color-on-surface)] max-h-96 overflow-y-auto yt-transcript-lines-container">
                  {displayedLines.length === 0 ? (
                    <div class="text-[var(--md-sys-color-on-surface-variant)] italic py-4 text-center font-sans">
                      No transcript lines match &ldquo;{query}&rdquo;
                    </div>
                  ) : (
                    displayedLines.map(({ text: line, idx: originalIdx }) => {
                      const isTtsSpeaking =
                        (props.ttsStatus === 'playing' || props.ttsStatus === 'paused') &&
                        props.activeTtsLine === originalIdx;
                      const isSeekTarget = props.activeSeek !== null && props.activeSeek.cueIndex === originalIdx;
                      const isHighlighted = isTtsSpeaking || isSeekTarget;

                      const attachScrollRef = (el: HTMLDivElement | null) => {
                        if (el && isHighlighted && props.followAlong) {
                          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                        }
                      };

                      if (!query) {
                        return (
                          <div
                            ref={isHighlighted ? attachScrollRef : undefined}
                            data-line-idx={originalIdx}
                            data-scroll-synced={isHighlighted ? (props.followAlong ? 'true' : 'paused') : 'false'}
                            class={`yt-transcript-line flex items-start gap-2 py-1.5 px-2.5 rounded-xl transition-colors border ${
                              isHighlighted
                                ? 'yt-transcript-line-speaking bg-[var(--md-sys-color-primary-container)]/50 border-[var(--md-sys-color-primary)]/50 text-[var(--md-sys-color-on-surface)] font-semibold'
                                : 'border-transparent hover:bg-[var(--md-sys-color-surface-container-high)]/60'
                            }`}
                          >
                            {isTtsSpeaking && (
                              <span class="yt-speaking-indicator inline-flex items-center gap-1 text-[10px] font-mono text-[var(--md-sys-color-on-primary-container)] bg-[var(--md-sys-color-primary-container)] px-2 py-0.5 rounded-full border border-[var(--md-sys-color-primary)]/40 flex-shrink-0">
                                <Volume2 class="w-3 h-3" />
                                <span>Speaking</span>
                              </span>
                            )}
                            <span class="flex-1">
                              <TimestampText
                                text={line}
                                onSeek={props.onSeekTimestamp}
                                activeSeekSec={props.activeSeek?.seconds ?? null}
                                compact
                              />
                            </span>
                          </div>
                        );
                      }

                      const lineLower = line.toLowerCase();
                      const qLower = query.toLowerCase();
                      const parts: JSX.Element[] = [];
                      let lastIdx = 0;

                      while (lastIdx < line.length) {
                        const foundIdx = lineLower.indexOf(qLower, lastIdx);
                        if (foundIdx === -1) {
                          parts.push(line.slice(lastIdx));
                          break;
                        }
                        if (foundIdx > lastIdx) {
                          parts.push(line.slice(lastIdx, foundIdx));
                        }
                        const globalMatchIdx = matches.findIndex(
                          (m) => m.lineIdx === originalIdx && m.start === foundIdx
                        );
                        const isActive = globalMatchIdx === curActive;

                        parts.push(
                          <mark
                            class={`rounded px-1 py-0.5 transition-all ${
                              isActive
                                ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-bold ring-2 ring-[var(--md-sys-color-primary)]/40 shadow-xs'
                                : 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] font-medium'
                            }`}
                          >
                            {line.slice(foundIdx, foundIdx + qLower.length)}
                          </mark>
                        );
                        lastIdx = foundIdx + qLower.length;
                      }

                      return (
                        <div
                          ref={isHighlighted ? attachScrollRef : undefined}
                          data-line-idx={originalIdx}
                          data-scroll-synced={isHighlighted ? (props.followAlong ? 'true' : 'paused') : 'false'}
                          class={`yt-transcript-line flex items-start gap-2 py-1.5 px-2.5 rounded-xl transition-colors border ${
                            isHighlighted
                              ? 'yt-transcript-line-speaking bg-[var(--md-sys-color-primary-container)]/50 border-[var(--md-sys-color-primary)]/50 text-[var(--md-sys-color-on-surface)] font-semibold'
                              : line.toLowerCase().includes(query.toLowerCase())
                              ? 'border-transparent bg-[var(--md-sys-color-surface-container-high)]/60'
                              : 'border-transparent hover:bg-[var(--md-sys-color-surface-container-high)]/50'
                          }`}
                        >
                          {isTtsSpeaking && (
                            <span class="yt-speaking-indicator inline-flex items-center gap-1 text-[10px] font-mono text-[var(--md-sys-color-on-primary-container)] bg-[var(--md-sys-color-primary-container)] px-2 py-0.5 rounded-full border border-[var(--md-sys-color-primary)]/40 flex-shrink-0">
                              <Volume2 class="w-3 h-3" />
                              <span>Speaking</span>
                            </span>
                          )}
                          <span class="flex-1">{parts}</span>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            );
          })()}

          <ResponseRatingBar
            videoId={props.videoId}
            targetType="transcript"
            targetId="main"
            label="Rate this transcript"
            compact={props.adaptive.isCompact}
            responseRatings={props.responseRatings}
            openRatingNoteKey={props.openRatingNoteKey}
            setOpenRatingNoteKey={props.setOpenRatingNoteKey}
            onRateResponse={props.onRateResponse}
            onShowToast={props.onShowToast}
          />
        </div>
      )}
    </>
  );
};
