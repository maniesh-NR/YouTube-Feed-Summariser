import { For, Match, Show, Switch, createMemo, type Component } from 'solid-js';
import { FileText, RefreshCw, Sparkles, Zap } from 'lucide-solid';
import type { MockVideo } from '../SimulatorTypes';
import type { ResolvedCardState } from './types';

interface FeedWatchPreviewProps {
  videos: MockVideo[];
  watchVideo: MockVideo;
  resolveCardState: (video: MockVideo) => ResolvedCardState;
  dearrowToggledOriginal: Record<string, boolean>;
  onSetCurrentSimPage: (path: string) => void;
  onClickDearrowButton: (video: MockVideo) => void;
  onToggleCardTitle: (videoId: string, video: MockVideo, allowMusicManual?: boolean) => void;
  onRegenerateCardTitle: (videoId: string, video: MockVideo) => void;
}

export const FeedWatchPreview: Component<FeedWatchPreviewProps> = (props) => {
  const wState = createMemo(() => props.resolveCardState(props.watchVideo));
  const wOrig = () => props.watchVideo.originalTitle || props.watchVideo.title;

  return (
    <div
      data-testid="sim-watch-page-header"
      class="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[24px] p-4 sm:p-5 space-y-3"
    >
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <span class="text-[11px] font-semibold uppercase tracking-wider text-[var(--md-sys-color-primary)]">
          Simulated YouTube Watch Page Header
        </span>
        <div class="flex items-center gap-1.5 flex-wrap">
          <For
            each={props.videos.filter(
              (v, idx) => idx < 4 || v.id === 'D_dearrow_format_copy'
            )}
          >
            {(v) => (
              <button
                type="button"
                data-sim-watch-video={v.id}
                onClick={() => props.onSetCurrentSimPage(`/watch?v=${v.id}`)}
                class={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border cursor-pointer transition-colors ${
                  props.watchVideo.id === v.id
                    ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] border-transparent'
                    : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                }`}
              >
                {v.id === 'D_dearrow_format_copy'
                  ? `${v.channel} (DeArrow Copy)`
                  : v.dearrowTitle
                  ? `${v.channel} (DeArrow)`
                  : v.channel}
              </button>
            )}
          </For>
        </div>
      </div>

      <div
        class="ytd-watch-metadata flex flex-col md:flex-row gap-4 items-start"
        data-watch-video-id={props.watchVideo.id}
      >
        {/* Paired Watch Page Poster / Frame Preview */}
        <div
          data-testid="sim-watch-thumbnail"
          data-thumb-mode={wState().thumbMode}
          data-frame-source={
            wState().thumbMode === 'video_frame' ? wState().frameSelection?.source || '' : ''
          }
          data-frame-ts={
            wState().thumbMode === 'video_frame' ? wState().frameSelection?.tsStr || '' : ''
          }
          class="w-full md:w-56 aspect-video rounded-2xl overflow-hidden border border-[var(--md-sys-color-outline-variant)] relative flex-shrink-0 bg-slate-900"
        >
          <img
            src={wState().thumbSrc}
            alt={
              wState().thumbMode === 'video_frame' && wState().frameSelection
                ? `${wState().frameSelection!.reason}`
                : `Original thumbnail for ${props.watchVideo.channel}`
            }
            class="w-full h-full object-cover block"
          />
          <Show when={wState().thumbMode === 'video_frame' && wState().frameSelection}>
            {(fs) => (
              <span
                data-testid="sim-watch-frame-badge"
                class={`absolute bottom-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-semibold font-mono tabular-nums border shadow-sm ${
                  fs().source === 'most_replayed'
                    ? 'bg-amber-950/90 text-amber-200 border-amber-400/50'
                    : 'bg-slate-950/90 text-sky-200 border-sky-400/45'
                }`}
                title={fs().reason}
              >
                {fs().source === 'most_replayed'
                  ? `Most replayed · ${fs().tsStr}`
                  : `Frame · ${fs().tsStr}`}
              </span>
            )}
          </Show>
          <span class="absolute bottom-2 right-2 bg-black/80 text-white text-[10px] font-medium font-mono tabular-nums px-1.5 py-0.5 rounded-full">
            {props.watchVideo.duration}
          </span>
        </div>

        <div class="flex-1 min-w-0">
          <div id="title" class="flex items-center gap-2 flex-wrap">
            <h1 class="text-base sm:text-lg font-display font-semibold text-[var(--md-sys-color-on-surface)] inline">
              <span
                class={
                  wState().hasDearrow && !props.watchVideo.isMusic
                    ? 'cbCustomTitle sim-watch-display-title'
                    : 'sim-watch-display-title'
                }
              >
                {wState().displayTitle}
              </span>
            </h1>
            <Show when={wState().hasDearrow && !props.watchVideo.isMusic}>
              <span
                class="yt-dearrow-original-sibling hidden"
                style={{ display: 'none' }}
                aria-hidden="true"
              >
                {wOrig()}
              </span>
            </Show>

            <Show when={wState().hasDearrow && !props.watchVideo.isMusic}>
              <div class="cbTitleButtonContainer inline-flex items-center gap-1 flex-shrink-0">
                <button
                  type="button"
                  draggable={false}
                  data-testid="sim-watch-dearrow-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    props.onClickDearrowButton(props.watchVideo);
                  }}
                  class={`cbShowOriginal cbButton cbTitleButton inline-flex items-center justify-center p-1 rounded-full transition-colors border bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] border-[var(--md-sys-color-outline-variant)] hover:opacity-85 cursor-pointer ${
                    wState().decision.mode === 'original' ||
                    props.dearrowToggledOriginal[props.watchVideo.id]
                      ? 'cbOriginalShown'
                      : ''
                  }`}
                  title={
                    wState().decision.mode === 'ai'
                      ? 'DeArrow: Show DeArrow title & thumbnail'
                      : wState().decision.mode === 'original' ||
                        props.dearrowToggledOriginal[props.watchVideo.id]
                      ? 'DeArrow: Show DeArrow title & thumbnail'
                      : 'Show Original Details'
                  }
                  aria-label="DeArrow Show Original Details (Watch Page)"
                >
                  <RefreshCw class="w-3.5 h-3.5" />
                </button>
              </div>
            </Show>

            <Show when={!props.watchVideo.isMusic}>
              <>
                <button
                  type="button"
                  data-testid="sim-watch-alt-title-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    props.onToggleCardTitle(props.watchVideo.id, props.watchVideo);
                  }}
                  class={`inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-alt-title-btn flex-shrink-0 cursor-pointer ${
                    wState().decision.mode === 'ai'
                      ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40 hover:opacity-90'
                      : wState().decision.mode === 'dearrow'
                      ? 'bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] border-[var(--md-sys-color-tertiary)]/40 hover:opacity-90'
                      : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                  }`}
                  title={
                    wState().decision.mode === 'ai'
                      ? wState().hasDearrow
                        ? 'Showing AI summary title & video frame (Click to switch to DeArrow title & thumbnail)'
                        : 'Showing AI summary title & video frame (Click to switch to original title & thumbnail)'
                      : wState().decision.mode === 'dearrow'
                      ? 'Showing DeArrow title & thumbnail (Click to switch to AI summary title & video frame)'
                      : 'Showing original title & thumbnail (Click to switch to AI summary title & video frame)'
                  }
                  aria-label={`Switch watch title mode for ${props.watchVideo.channel}`}
                >
                  <Switch fallback={<FileText class="w-3.5 h-3.5" />}>
                    <Match when={wState().decision.mode === 'ai'}>
                      <Sparkles class="w-3.5 h-3.5" />
                    </Match>
                    <Match when={wState().decision.mode === 'dearrow'}>
                      <Zap class="w-3.5 h-3.5" />
                    </Match>
                  </Switch>
                </button>

                <button
                  type="button"
                  data-testid="sim-watch-regen-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    props.onRegenerateCardTitle(props.watchVideo.id, props.watchVideo);
                  }}
                  class="inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-regen-title-btn flex-shrink-0 cursor-pointer bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-primary)] hover:border-[var(--md-sys-color-primary)]/40"
                  title="Regenerate AI video title & frame"
                  aria-label="Regenerate AI video title on Watch Page"
                >
                  <RefreshCw class="w-3.5 h-3.5" />
                </button>
              </>
            </Show>
          </div>
          <div class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              {props.watchVideo.channel} · Mode:{' '}
              <strong
                class="text-[var(--md-sys-color-on-surface)]"
                data-testid="sim-watch-title-mode"
              >
                {wState().decision.mode}
              </strong>
            </span>
            <Show when={wState().thumbMode === 'video_frame' && wState().frameSelection}>
              {(fs) => (
                <span class="text-[11px] font-mono tabular-nums text-[var(--md-sys-color-primary)]">
                  · {fs().reason}
                </span>
              )}
            </Show>
          </div>
        </div>
      </div>
    </div>
  );
};
