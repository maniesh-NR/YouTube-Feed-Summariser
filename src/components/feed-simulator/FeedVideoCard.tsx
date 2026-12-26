import { For, Match, Show, Switch, createMemo, type Component, type Setter } from 'solid-js';
import {
  Clock,
  FileText,
  Layers,
  Music,
  Play,
  RefreshCw,
  Scale,
  Shield,
  Sparkles,
  Zap
} from 'lucide-solid';
import type { ChannelTitleRule } from '../../utils/userscript-helpers';
import type { MockVideo } from '../SimulatorTypes';
import { CHANNEL_RULE_MENU_OPTIONS, type ResolvedCardState } from './types';

interface FeedVideoCardProps {
  videoId: string;
  video: MockVideo;
  resolveCardState: (video: MockVideo) => ResolvedCardState;
  hoveredAiThumbId: string | null;
  setHoveredAiThumbId: Setter<string | null>;
  dearrowToggledOriginal: Record<string, boolean>;
  onClickDearrowButton: (video: MockVideo) => void;
  cardTitleModes: Record<string, 'original' | 'dearrow' | 'ai'>;
  onToggleCardTitle: (videoId: string, video: MockVideo, allowMusicManual?: boolean) => void;
  onRegenerateCardTitle: (videoId: string, video: MockVideo) => void;
  ruleMenuOpenId: string | null;
  setRuleMenuOpenId: Setter<string | null>;
  onSetChannelTitleRule: (channelName: string, rule: ChannelTitleRule) => void;
  activeMenuId: string | null;
  setActiveMenuId: Setter<string | null>;
  onOpenCompareModal: (videoId: string) => void;
  onOpenVideoWindow: (video: MockVideo) => void;
}

export const FeedVideoCard: Component<FeedVideoCardProps> = (props) => {
  const cardState = createMemo(() => props.resolveCardState(props.video));
  const ruleMenuOpen = () => props.ruleMenuOpenId === props.videoId;

  return (
    <div
      data-card-video-id={props.videoId}
      data-channel-name={props.video.channel}
      class="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[24px] hover:border-[var(--md-sys-color-outline)] transition-colors flex flex-col group relative shadow-xs"
    >
      {/* Thumbnail */}
      <div
        data-testid="card-thumbnail"
        data-thumb-mode={cardState().thumbMode}
        data-frame-source={
          cardState().thumbMode === 'video_frame'
            ? cardState().frameSelection?.source || ''
            : ''
        }
        data-frame-ts={
          cardState().thumbMode === 'video_frame'
            ? cardState().frameSelection?.tsStr || ''
            : ''
        }
        class="w-full aspect-video bg-slate-950 relative isolate flex items-center justify-center rounded-t-[24px] overflow-hidden"
      >
        <img
          data-testid="card-thumbnail-img"
          src={cardState().thumbSrc}
          alt={
            cardState().thumbMode === 'video_frame' && cardState().frameSelection
              ? cardState().frameSelection!.reason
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
        <Show when={cardState().thumbMode === 'video_frame' && cardState().frameSelection}>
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
        <Show when={cardState().hasDearrow && !props.video.isMusic}>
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

      {/* Metadata & 3-Dot Menu */}
      <div class="p-4 flex gap-3 flex-1">
        <div class="w-9 h-9 rounded-full bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] flex-shrink-0 flex items-center justify-center text-xs font-semibold">
          {props.video.channel[0]}
        </div>
        <div class="flex-1 min-w-0">
          <div class="flex items-start gap-1.5 flex-wrap relative">
            <h3
              class={`font-medium text-sm text-[var(--md-sys-color-on-surface)] line-clamp-2 leading-snug group-hover:text-[var(--md-sys-color-primary)] transition-colors inline yt-card-display-title ${
                cardState().hasDearrow && !props.video.isMusic ? 'cbCustomTitle' : ''
              }`}
            >
              {cardState().displayTitle}
            </h3>
            <Show when={cardState().hasDearrow && !props.video.isMusic}>
              <span
                class="yt-dearrow-original-sibling hidden"
                style={{ display: 'none' }}
                aria-hidden="true"
              >
                {props.video.originalTitle || props.video.title}
              </span>
            </Show>

            {/* DeArrow Native Title Button Container */}
            <Show when={cardState().hasDearrow && !props.video.isMusic}>
              <div
                class="cbTitleButtonContainer inline-flex items-center gap-1 flex-shrink-0"
                title="DeArrow: Show DeArrow / Original title"
              >
                <button
                  type="button"
                  draggable={false}
                  onClick={(e) => {
                    e.stopPropagation();
                    props.onClickDearrowButton(props.video);
                  }}
                  class={`cbShowOriginal cbButton cbTitleButton inline-flex items-center justify-center p-1 rounded-full transition-colors border bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] border-[var(--md-sys-color-outline-variant)] hover:opacity-85 cursor-pointer ${
                    cardState().decision.mode === 'original' ||
                    props.dearrowToggledOriginal[props.videoId]
                      ? 'cbOriginalShown'
                      : ''
                  }`}
                  title={
                    cardState().decision.mode === 'ai'
                      ? 'DeArrow: Show DeArrow title'
                      : cardState().decision.mode === 'original' ||
                        props.dearrowToggledOriginal[props.videoId]
                      ? 'DeArrow: Show DeArrow title'
                      : 'Show Original Details'
                  }
                  aria-label="DeArrow Show Original Details"
                >
                  <RefreshCw class="w-3.5 h-3.5" />
                </button>
              </div>
            </Show>

            {/* Alternative Title Toggle + Regenerate + Per-Channel Rule Selector */}
            <Show
              when={!props.video.isMusic}
              fallback={
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    props.onToggleCardTitle(props.videoId, props.video, true);
                  }}
                  aria-label={`Manually generate or toggle AI title for ${props.video.channel}`}
                  aria-pressed={props.cardTitleModes[props.videoId] === 'ai'}
                  class={`inline-flex items-center justify-center p-1 rounded-full border cursor-pointer yt-music-exempt-icon flex-shrink-0 transition-colors ${
                    props.cardTitleModes[props.videoId] === 'ai'
                      ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40'
                      : 'text-[var(--md-sys-color-tertiary)] bg-[var(--md-sys-color-tertiary-container)] border-[var(--md-sys-color-outline-variant)] hover:opacity-85'
                  }`}
                  title={
                    props.cardTitleModes[props.videoId] === 'ai'
                      ? 'Music video: Showing manually generated AI title (Click to revert to original)'
                      : 'Music video (exempt from title replacement) — Click to manually generate AI summary title'
                  }
                >
                  <Music class="w-3.5 h-3.5" />
                </button>
              }
            >
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    props.onToggleCardTitle(props.videoId, props.video);
                  }}
                  class={`inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-alt-title-btn flex-shrink-0 cursor-pointer ${
                    cardState().decision.mode === 'ai'
                      ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40 hover:opacity-90'
                      : cardState().decision.mode === 'dearrow'
                      ? 'bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] border-[var(--md-sys-color-tertiary)]/40 hover:opacity-90'
                      : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                  }`}
                  title={
                    cardState().decision.mode === 'ai'
                      ? cardState().hasDearrow
                        ? 'Showing AI summary title & video frame (Click to switch to DeArrow title & thumbnail)'
                        : 'Showing AI summary title & video frame (Click to switch to original title & thumbnail)'
                      : cardState().decision.mode === 'dearrow'
                      ? 'Showing DeArrow title & thumbnail (Click to switch to AI summary title & video frame)'
                      : 'Showing original title & thumbnail (Click to switch to AI summary title & video frame)'
                  }
                  aria-label={`Switch title mode for ${props.video.channel}`}
                >
                  <Switch fallback={<FileText class="w-3.5 h-3.5" />}>
                    <Match when={cardState().decision.mode === 'ai'}>
                      <Sparkles class="w-3.5 h-3.5" />
                    </Match>
                    <Match when={cardState().decision.mode === 'dearrow'}>
                      <Zap class="w-3.5 h-3.5" />
                    </Match>
                  </Switch>
                </button>

                <button
                  type="button"
                  data-testid="regen-title-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    props.onRegenerateCardTitle(props.videoId, props.video);
                  }}
                  class="inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-regen-title-btn flex-shrink-0 cursor-pointer bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-primary)] hover:border-[var(--md-sys-color-primary)]/40"
                  title="Regenerate AI video title"
                  aria-label={`Regenerate AI video title for ${props.video.channel}`}
                >
                  <RefreshCw class="w-3.5 h-3.5" />
                </button>

                {/* FEAT-02 Per-Channel Auto-Title Rule Button & Inline Menu */}
                <div class="relative inline-flex">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      props.setActiveMenuId(null);
                      props.setRuleMenuOpenId((prev) =>
                        prev === props.videoId ? null : props.videoId
                      );
                    }}
                    data-channel-rule={cardState().decision.rule}
                    aria-expanded={ruleMenuOpen()}
                    aria-label={`Channel title rule for ${props.video.channel}`}
                    title={
                      cardState().decision.rule === 'exempt'
                        ? `Channel rule: Exempt (${props.video.channel} keeps original / DeArrow)`
                        : cardState().decision.rule === 'force_ai'
                        ? `Channel rule: Always AI (${props.video.channel} prefers AI title)`
                        : `Channel title rule for ${props.video.channel}: Default (click to configure)`
                    }
                    class={`inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-channel-rule-btn flex-shrink-0 cursor-pointer ${
                      cardState().decision.rule === 'exempt'
                        ? 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] border-[var(--md-sys-color-warning)]/40 hover:opacity-90'
                        : cardState().decision.rule === 'force_ai'
                        ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] border-[var(--md-sys-color-success)]/40 hover:opacity-90'
                        : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                    }`}
                  >
                    <Shield class="w-3.5 h-3.5" />
                  </button>

                  <Show when={ruleMenuOpen()}>
                    <div
                      onClick={(e) => e.stopPropagation()}
                      role="menu"
                      aria-label={`Auto-title rule options for ${props.video.channel}`}
                      class="yt-channel-rule-menu absolute right-0 top-8 w-60 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl shadow-xl p-1.5 z-20 text-xs text-[var(--md-sys-color-on-surface)] space-y-0.5"
                    >
                      <div class="px-2.5 py-1 text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)] border-b border-[var(--md-sys-color-outline-variant)] mb-1 truncate">
                        Channel rule: {props.video.channel}
                      </div>
                      <For each={CHANNEL_RULE_MENU_OPTIONS}>
                        {(opt) => (
                          <button
                            type="button"
                            role="menuitemradio"
                            aria-checked={cardState().decision.rule === opt.id}
                            data-rule-option={opt.id}
                            onClick={() =>
                              props.onSetChannelTitleRule(props.video.channel, opt.id)
                            }
                            class={`w-full text-left px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              cardState().decision.rule === opt.id
                                ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] font-semibold'
                                : 'hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)]'
                            }`}
                          >
                            <span>{opt.label}</span>
                            <Show when={cardState().decision.rule === opt.id}>
                              <span aria-hidden="true">✓</span>
                            </Show>
                          </button>
                        )}
                      </For>
                    </div>
                  </Show>
                </div>
              </>
            </Show>

            <button
              type="button"
              data-testid="card-compare-titles-btn"
              onClick={(e) => {
                e.stopPropagation();
                props.onOpenCompareModal(props.videoId);
              }}
              title={`Compare Original, DeArrow & AI titles for ${props.video.channel}`}
              aria-label={`Compare titles for ${props.video.channel}`}
              class="inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-compare-titles-btn flex-shrink-0 cursor-pointer bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-primary)] hover:border-[var(--md-sys-color-primary)]/40"
            >
              <Scale class="w-3.5 h-3.5" />
            </button>
          </div>

          <div class="flex items-center gap-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)] mt-1">
            <span>{props.video.channel}</span>
            <Show when={cardState().decision.rule !== 'default' && !props.video.isMusic}>
              <>
                <span aria-hidden="true">·</span>
                <span
                  class={
                    cardState().decision.rule === 'exempt'
                      ? 'text-[var(--md-sys-color-warning)] font-medium'
                      : 'text-[var(--md-sys-color-success)] font-medium'
                  }
                >
                  {cardState().decision.rule === 'exempt'
                    ? 'Rule: Exempt'
                    : 'Rule: Always AI'}
                </span>
              </>
            </Show>
          </div>
          <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
            {props.video.views}
          </p>
          <Show when={props.video.renderAiBadge ?? props.video.isAiGenerated}>
            <div class="mt-1.5 ytBadgeSupportedRendererHost">
              <span class="ytMetadataBadgeRendererHost inline-flex items-center">
                <span
                  class="ytBadgeShapeHost ytBadgeShapeDefault ytBadgeShapeModern ytBadgeShapeTypography inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] border border-[var(--md-sys-color-outline-variant)] text-[11px] font-medium"
                  role="img"
                  aria-label="AI: Content was made with AI"
                >
                  <span
                    class="ytBadgeShapeIcon inline-flex items-center"
                    aria-hidden="true"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      height="12"
                      viewBox="0 0 12 12"
                      width="12"
                      aria-hidden="true"
                      class="fill-current"
                    >
                      <path d="M6 .5a5.5 5.5 0 110 11 5.5 5.5 0 010-11Zm0 1a4.5 4.5 0 100 9 4.5 4.5 0 000-9Zm.5 6H7a.5.5 0 010 1H5a.5.5 0 010-1h.5V6h-.25a.5.5 0 010-1H6.5v2.5ZM6 3.375a.625.625 0 110 1.25.625.625 0 010-1.25Z" />
                    </svg>
                  </span>
                  <span class="ytBadgeShapeText" aria-hidden="true">
                    AI
                  </span>
                </span>
              </span>
            </div>
          </Show>
        </div>

        {/* 3-Dot Action Button */}
        <div class="relative">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              props.setRuleMenuOpenId(null);
              props.setActiveMenuId(props.activeMenuId === props.videoId ? null : props.videoId);
            }}
            class="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] transition-colors cursor-pointer"
            title="Action menu"
          >
            <span class="text-lg leading-none font-bold">⋮</span>
          </button>

          <Show when={props.activeMenuId === props.videoId}>
            <div
              onClick={(e) => e.stopPropagation()}
              class="absolute right-0 top-8 w-56 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl shadow-xl py-1.5 z-20 text-xs text-[var(--md-sys-color-on-surface)]"
            >
              <div class="px-3.5 py-2 hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer flex items-center gap-2.5">
                <Layers class="w-4 h-4 text-[var(--md-sys-color-on-surface-variant)]" />
                <span>Save to playlist</span>
              </div>

              <div
                onClick={() => props.onOpenVideoWindow(props.video)}
                class="px-3.5 py-2.5 bg-[var(--md-sys-color-primary-container)] hover:opacity-95 text-[var(--md-sys-color-on-primary-container)] font-medium cursor-pointer flex items-center gap-2.5 border-y border-[var(--md-sys-color-outline-variant)] transition-opacity"
              >
                <Sparkles class="w-5 h-5" />
                <span class="text-[15px] font-medium tracking-tight">Summarize</span>
                <span class="ml-auto text-[10px] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] px-2 py-0.5 rounded-full font-mono">
                  Gemini
                </span>
              </div>

              <div class="px-3.5 py-2 hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer flex items-center gap-2.5">
                <span class="text-sm">↓</span>
                <span>Download</span>
              </div>
              <div class="px-3.5 py-2 hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer flex items-center gap-2.5">
                <Clock class="w-4 h-4 text-[var(--md-sys-color-on-surface-variant)]" />
                <span>Watch later</span>
              </div>
            </div>
          </Show>
        </div>
      </div>
    </div>
  );
};
