import { Show, type Component, type Setter } from 'solid-js';
import { Play, Zap } from 'lucide-solid';
import type { MockVideo } from '../SimulatorTypes';
import type { ResolvedCardState } from './types';

interface FeedVideoCardThumbnailProps {
  videoId: string;
  video: MockVideo;
  cardState: ResolvedCardState;
  hoveredAiThumbId: string | null;
  setHoveredAiThumbId: Setter<string | null>;
}

export const FeedVideoCardThumbnail: Component<FeedVideoCardThumbnailProps> = (props) => {
  return (
    <div
      data-testid="card-thumbnail"
      data-thumb-mode={props.cardState.thumbMode}
      data-frame-source={
        props.cardState.thumbMode === 'video_frame'
          ? props.cardState.frameSelection?.source || ''
          : ''
      }
      data-frame-ts={
        props.cardState.thumbMode === 'video_frame'
          ? props.cardState.frameSelection?.tsStr || ''
          : ''
      }
      class="w-full aspect-video bg-slate-950 relative isolate flex items-center justify-center rounded-t-[24px] overflow-hidden"
    >
      <img
        data-testid="card-thumbnail-img"
        src={props.cardState.thumbSrc}
        alt={
          props.cardState.thumbMode === 'video_frame' && props.cardState.frameSelection
            ? props.cardState.frameSelection.reason
            : `Original thumbnail for ${props.video.title}`
        }
        class="absolute inset-0 w-full h-full object-cover"
      />
      <div class="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/25 group-hover:from-black/35 transition-colors pointer-events-none" />
      <div class="relative z-10 w-12 h-12 rounded-full bg-black/65 flex items-center justify-center text-white group-hover:scale-110 group-hover:bg-[var(--md-sys-color-primary)] group-hover:text-[var(--md-sys-color-on-primary)] transition-all shadow-lg">
        <Play class="w-5 h-5 fill-current ml-0.5" />
      </div>
      <span
        data-testid="card-duration-label"
        class="yt-card-duration-label z-10 absolute bottom-2.5 right-2.5 bg-black/80 text-white text-[11px] font-medium font-mono tabular-nums px-2 py-0.5 rounded-full"
      >
        {props.video.duration}
      </span>
      <Show when={props.cardState.thumbMode === 'video_frame' && props.cardState.frameSelection}>
        {(fs) => (
          <span
            data-testid="card-frame-badge"
            title={fs().reason}
            class={`yt-card-frame-badge absolute bottom-2.5 left-2.5 z-10 max-w-[calc(100%-92px)] truncate px-2 py-0.5 rounded-full text-[11px] font-semibold font-mono tabular-nums border shadow-sm ${
              fs().source === 'most_replayed'
                ? 'bg-amber-950/90 text-amber-200 border-amber-400/55'
                : 'bg-slate-950/88 text-sky-200 border-sky-400/45'
            }`}
          >
            {fs().source === 'most_replayed'
              ? `Most replayed · ${fs().tsStr}`
              : `Frame · ${fs().tsStr}`}
          </span>
        )}
      </Show>
      <span class="absolute top-2.5 left-2.5 z-10 bg-black/75 text-white border border-white/15 text-[10px] font-medium px-2.5 py-0.5 rounded-full">
        {props.video.badge}
      </span>
      <Show when={Boolean(props.video.isAiGenerated)}>
        <div
          data-testid="ai-synthetic-thumb-label"
          data-tooltip="Ai: content was made with Ai"
          title="Ai: content was made with Ai"
          aria-label="Ai: content was made with Ai"
          tabindex={0}
          onMouseEnter={() => props.setHoveredAiThumbId(props.videoId)}
          onMouseLeave={() =>
            props.setHoveredAiThumbId((prev) => (prev === props.videoId ? null : prev))
          }
          onFocus={() => props.setHoveredAiThumbId(props.videoId)}
          onBlur={() =>
            props.setHoveredAiThumbId((prev) => (prev === props.videoId ? null : prev))
          }
          class="yt-ai-synthetic-thumb-label absolute top-2.5 right-2.5 z-20 bg-black/80 text-white text-[11px] font-medium font-mono tabular-nums px-2 py-0.5 rounded-full inline-flex items-center cursor-help select-none"
        >
          <span>ⓘ AI: synthetic media</span>
          <Show when={props.hoveredAiThumbId === props.videoId}>
            <span
              role="tooltip"
              data-testid="ai-synthetic-thumb-tooltip"
              class="absolute top-full right-0 mt-1.5 px-2.5 py-1 rounded-lg bg-black/95 text-white text-[11px] font-sans font-medium whitespace-nowrap border border-white/15 shadow-lg pointer-events-none z-30"
            >
              Ai: content was made with Ai
            </span>
          </Show>
        </div>
      </Show>
      <Show when={props.cardState.hasDearrow && !props.video.isMusic}>
        <div
          class={`cbThumbnailButtonContainer absolute ${
            props.video.isAiGenerated ? 'top-9' : 'top-2.5'
          } right-2.5 z-10 flex items-center gap-1 bg-black/75 backdrop-blur-sm border border-indigo-400/50 rounded-full px-2 py-0.5 text-indigo-200 text-[10px]`}
          title="DeArrow: Thumbnail overlay (no collision with summariser)"
        >
          <Zap class="w-3 h-3 text-indigo-300 fill-indigo-300/20" />
          <span>DeArrow</span>
        </div>
      </Show>
    </div>
  );
};
