import { Suspense, lazy, type Component, type Setter } from 'solid-js';
import { ExternalLink, Play } from 'lucide-solid';
import {
  buildCommonsSearchUrl,
  ensureFallbackVisualMarkers,
  tokenizeSummaryTextWithVisuals,
  type AdaptiveWindowFlags,
  type PodcastEpisode,
  type PodcastHost,
  type PodcastWaveformPreset,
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
import { ResponseRatingBar } from '../ResponseRatingBar';
import { TimestampText } from '../TimestampText';
import { ChapterScrubberBar } from './ChapterScrubberBar';
import { TranscriptTabSection } from './TranscriptTabSection';
import { SummaryActionAndTranslateBars } from './SummaryActionAndTranslateBars';
import { SummaryFactCheckBox } from './SummaryFactCheckBox';

const LazyPodcastStudioPanel = lazy(() =>
  import('../PodcastStudioPanel').then((mod) => ({ default: mod.PodcastStudioPanel }))
);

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
  totalDurationSec?: number;
  activeTtsSec?: number | null;
  isLongVideoChunked: boolean;
  chunkCount: number;
  activeSeek: ActiveSeekState | null;
  simPlaybackPlaying?: boolean;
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
  onToggleSimPlayback?: () => void;
  onJumpToChapter?: (ch: SummaryChapter) => void;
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
  onUpdatePodcastHost: (index: number, field: 'name' | 'voiceName' | 'pitch' | 'role', value: string | number) => void;
  podcastWaveformPreset?: PodcastWaveformPreset;
  onChangePodcastWaveformPreset?: (preset: PodcastWaveformPreset) => void;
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
          <SummaryActionAndTranslateBars
            safeVideoWatchUrl={props.safeVideoWatchUrl}
            winMode={props.winMode}
            closedSummariesCount={props.closedSummariesCount}
            translateTargetLang={props.translateTargetLang}
            isTranslating={props.isTranslating}
            translatingTargetLang={props.translatingTargetLang}
            translationEntry={props.translationEntry}
            isShowingTranslation={props.isShowingTranslation}
            translatedTranscriptEnabled={props.translatedTranscriptEnabled}
            decisionCoordinatorEnabled={props.decisionCoordinatorEnabled}
            decisionCoordinatorSessionUnavailable={props.decisionCoordinatorSessionUnavailable}
            transcriptMode={props.transcriptMode}
            personaLabel={props.personaLabel}
            personaDescription={props.personaDescription}
            effectiveSystemInstruction={props.effectiveSystemInstruction}
            altTitlesEnabled={props.altTitlesEnabled}
            onToggleReadabilityMode={props.onToggleReadabilityMode}
            onToggleExportMenu={props.onToggleExportMenu}
            onOpenHistory={props.onOpenHistory}
            onChangeTranslateTargetLang={props.onChangeTranslateTargetLang}
            onTranslateActive={props.onTranslateActive}
            onToggleTranslationView={props.onToggleTranslationView}
            onToggleTranslatedTranscript={props.onToggleTranslatedTranscript}
            onToggleSimDecisionUnavailable={props.onToggleSimDecisionUnavailable}
            onSetTranscriptMode={props.onSetTranscriptMode}
            onSetAltTitlesEnabled={props.onSetAltTitlesEnabled}
          />

          {props.chapters.length >= 2 && (
            <ChapterScrubberBar
              chapters={props.chapters}
              totalDurationSec={props.totalDurationSec ?? 0}
              activeSeek={props.activeSeek}
              activeTtsSec={props.activeTtsSec ?? null}
              isLongVideoChunked={props.isLongVideoChunked}
              chunkCount={props.chunkCount}
              isCompact={props.adaptive.isCompact}
              onJumpToChapter={(ch) => {
                if (props.onJumpToChapter) {
                  props.onJumpToChapter(ch);
                } else {
                  props.onSeekTimestamp(ch.tsStr, ch.startSec);
                }
              }}
            />
          )}
        </>
      )}

      {props.winMode === 'podcast' ? (
        <Suspense
          fallback={
            <div class="p-6 text-center text-xs text-[var(--md-sys-color-on-surface-variant)]">
              Loading Podcast Studio&hellip;
            </div>
          }
        >
          <LazyPodcastStudioPanel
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
            waveformPreset={props.podcastWaveformPreset}
            onChangeWaveformPreset={props.onChangePodcastWaveformPreset}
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
            onShowToast={props.onShowToast}
            voiceInputEngine={props.voiceInputEngine}
          />
        </Suspense>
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

          <SummaryFactCheckBox
            showFactCheck={props.showFactCheck}
            showSources={props.showSources}
            factModel={props.factModel}
            activeFactCheck={props.activeFactCheck}
            simFactCheckUnavailable={props.simFactCheckUnavailable}
            isRunningFactCheck={props.isRunningFactCheck}
            activeSeek={props.activeSeek}
            onSeekTimestamp={props.onSeekTimestamp}
            onToggleSimFactCheckUnavailable={props.onToggleSimFactCheckUnavailable}
            onRerunFactCheck={props.onRerunFactCheck}
            onToggleSummaryOpt={props.onToggleSummaryOpt}
          />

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
        <TranscriptTabSection
          videoId={props.videoId}
          videoTitle={props.videoTitle}
          isCompact={props.adaptive.isCompact}
          activeTranscriptText={props.activeTranscriptText}
          transcriptSearchQuery={props.transcriptSearchQuery}
          transcriptFilterOnly={props.transcriptFilterOnly}
          activeMatchIndex={props.activeMatchIndex}
          followAlong={props.followAlong}
          activeSeek={props.activeSeek}
          simPlaybackPlaying={props.simPlaybackPlaying}
          ttsStatus={props.ttsStatus}
          activeTtsLine={props.activeTtsLine}
          responseRatings={props.responseRatings}
          openRatingNoteKey={props.openRatingNoteKey}
          setOpenRatingNoteKey={props.setOpenRatingNoteKey}
          onChangeTranscriptSearch={props.onChangeTranscriptSearch}
          onChangeTranscriptFilterOnly={props.onChangeTranscriptFilterOnly}
          onSetActiveMatchIndex={props.onSetActiveMatchIndex}
          onToggleFollowAlong={props.onToggleFollowAlong}
          onSeekTimestamp={props.onSeekTimestamp}
          onToggleSimPlayback={props.onToggleSimPlayback}
          onRateResponse={props.onRateResponse}
          onShowToast={props.onShowToast}
        />
      )}
    </>
  );
};
