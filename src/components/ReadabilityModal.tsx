import { For, Match, Show, Switch, createMemo, createSignal, onCleanup, onMount, type Component } from 'solid-js';
import { Check, Copy, List, Play } from 'lucide-solid';
import {
  getLocalDiagramDataUri,
  getLocalFramePreviewDataUri,
  parseEditorialBlocksWithVisuals,
  parseTimestampStringToSeconds,
  type ActiveSeekState,
  type MockVideo
} from './SimulatorTypes';
import { TimestampText } from './TimestampText';
import {
  SUMMARY_PERSONA_PRESETS,
  ensureFallbackVisualMarkers,
  type EffectiveTheme,
  type SummaryPersona
} from '../utils/userscript-helpers';
import {
  buildReadabilitySectionCopyText,
  computeReadabilityScrollProgress,
  extractReadabilitySections,
  getReadabilityThemeClasses,
  type ReadabilityThemeId
} from './readability/readability-theme';
import { ReadabilityControlsBar } from './readability/ReadabilityControlsBar';
import { ReadabilityFactCheckCard } from './readability/ReadabilityFactCheckCard';

interface ReadabilityModalProps {
  video: MockVideo;
  mode: 'summary' | 'transcript' | 'podcast';
  persona: SummaryPersona;
  theme: 'system' | 'light' | 'sepia' | 'dark';
  effectiveTheme?: EffectiveTheme;
  font: 'serif' | 'sans';
  fontSize: number;
  syncYouTubeTheme: boolean;
  simulatedYouTubeTheme: 'dark' | 'light';
  activeSeek?: ActiveSeekState | null;
  showVisuals?: boolean;
  showFactCheck?: boolean;
  showSources?: boolean;
  onExit: () => void;
  onToggleSyncYouTubeTheme: () => void;
  onSelectTheme: (theme: ReadabilityThemeId) => void;
  onToggleFont: () => void;
  onChangeFontSize: (delta: number) => void;
  onExportTxt: () => void;
  onExportPdf: () => void;
  onExportJson: () => void;
  onExportMarkdown: () => void;
  onCopyMarkdown?: () => void;
  onSeekTimestamp: (tsStr: string, seconds: number) => void;
}

export const ReadabilityModal: Component<ReadabilityModalProps> = (props) => {
  const effectiveTheme = (): EffectiveTheme => props.effectiveTheme ?? 'dark';
  const showVisuals = () => props.showVisuals ?? true;
  const showFactCheck = () => props.showFactCheck ?? true;
  const showSources = () => props.showSources ?? true;

  const visualTheme = createMemo<'light' | 'sepia' | 'dark'>(() =>
    props.theme === 'system' ? (effectiveTheme() === 'light' ? 'light' : 'dark') : props.theme
  );
  const themeClasses = createMemo(() => getReadabilityThemeClasses(visualTheme()));

  const themeContainerBg = () => themeClasses().containerBg;
  const themeControlCls = () => themeClasses().controlCls;
  const themeAccentText = () => themeClasses().accentText;
  const themeMutedText = () => themeClasses().mutedText;
  const themeContentColor = () => themeClasses().contentColor;
  const themeHeadingColor = () => themeClasses().headingColor;
  const themeBorderColor = () => themeClasses().borderColor;

  const rawText = createMemo(() =>
    props.mode === 'transcript' ? props.video.transcript : props.video.summary
  );
  const textForReader = createMemo(() =>
    props.mode === 'summary' && showVisuals()
      ? ensureFallbackVisualMarkers(rawText(), 3)
      : rawText()
  );
  const words = createMemo(() => rawText().trim().split(/\s+/).filter(Boolean).length);
  const mins = createMemo(() => Math.max(1, Math.ceil(words() / 220)));
  const personaLabel = () => SUMMARY_PERSONA_PRESETS[props.persona].label;
  const blocks = createMemo(() =>
    parseEditorialBlocksWithVisuals(textForReader(), showVisuals() && props.mode === 'summary')
  );
  const sections = createMemo(() => extractReadabilitySections(blocks()));
  const [copiedSectionIdx, setCopiedSectionIdx] = createSignal<number | null>(null);
  const [scrollPct, setScrollPct] = createSignal(0);
  const [activeSecIdx, setActiveSecIdx] = createSignal<number | null>(null);
  let scrollContainerEl: HTMLDivElement | undefined;
  let copyResetTimer: ReturnType<typeof setTimeout> | null = null;
  onCleanup(() => {
    if (copyResetTimer) clearTimeout(copyResetTimer);
  });
  const syncScrollProgress = () => {
    if (!scrollContainerEl) return;
    setScrollPct(
      computeReadabilityScrollProgress({
        scrollTop: scrollContainerEl.scrollTop,
        scrollHeight: scrollContainerEl.scrollHeight,
        clientHeight: scrollContainerEl.clientHeight
      })
    );
  };
  onMount(() => {
    requestAnimationFrame(syncScrollProgress);
  });
  const handleJumpToSection = (secIdx: number) => {
    setActiveSecIdx(secIdx);
    const target = scrollContainerEl?.querySelector<HTMLElement>(`[data-readability-sec="${secIdx}"]`);
    if (target && typeof target.scrollIntoView === 'function') {
      const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      try {
        target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      } catch {}
    }
  };
  const handleCopySection = (headingIdx: number) => {
    const payload = buildReadabilitySectionCopyText(blocks(), headingIdx);
    if (!payload) return;
    navigator.clipboard?.writeText?.(payload).catch(() => {});
    setCopiedSectionIdx(headingIdx);
    if (copyResetTimer) clearTimeout(copyResetTimer);
    copyResetTimer = setTimeout(() => setCopiedSectionIdx(null), 1600);
  };

  return (
    <div
      ref={(el) => {
        scrollContainerEl = el;
      }}
      onScroll={syncScrollProgress}
      class={`flex-1 overflow-y-auto flex flex-col yt-readability-container theme-${props.theme} yt-readability-theme-${props.theme} ${themeContainerBg()}`}
    >
      <ReadabilityControlsBar
        theme={props.theme}
        themeClasses={themeClasses()}
        font={props.font}
        fontSize={props.fontSize}
        syncYouTubeTheme={props.syncYouTubeTheme}
        simulatedYouTubeTheme={props.simulatedYouTubeTheme}
        words={words()}
        mins={mins()}
        progressPct={scrollPct()}
        hasCopyMarkdown={Boolean(props.onCopyMarkdown)}
        onExit={props.onExit}
        onToggleSyncYouTubeTheme={props.onToggleSyncYouTubeTheme}
        onSelectTheme={props.onSelectTheme}
        onToggleFont={props.onToggleFont}
        onChangeFontSize={props.onChangeFontSize}
        onExportTxt={props.onExportTxt}
        onExportPdf={props.onExportPdf}
        onExportJson={props.onExportJson}
        onExportMarkdown={props.onExportMarkdown}
        onCopyMarkdown={props.onCopyMarkdown}
      />
      <div class="sticky top-[52px] z-10 w-full h-1 bg-black/15 dark:bg-white/10 shrink-0 yt-readability-progress-track">
        <div
          data-testid="readability-progress-bar"
          class="h-full bg-[var(--md-sys-color-primary)] transition-[width] duration-150 yt-readability-progress-fill"
          style={{ width: `${scrollPct()}%` }}
        />
      </div>

      {/* Centered Editorial Canvas */}
      <div
        class={`max-w-[720px] w-full mx-auto px-6 py-10 leading-relaxed yt-readability-content ${themeContentColor()} ${
          props.font === 'serif' ? 'font-serif' : 'font-sans'
        }`}
        style={{ 'font-size': `${props.fontSize}px` }}
      >
        <div class={`border-b pb-5 mb-8 yt-readability-header ${themeBorderColor()}`}>
          <div
            class={`flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider mb-2 font-sans yt-readability-type-badge ${themeAccentText()}`}
          >
            <span>{props.mode === 'transcript' ? 'YouTube Transcript' : 'Video Summary'}</span>
            <span aria-hidden="true">·</span>
            <span>{personaLabel()}</span>
          </div>
          <h1
            class={`text-2xl font-bold tracking-tight leading-snug font-sans yt-readability-title ${themeHeadingColor()}`}
          >
            {props.video.title}
          </h1>
          <div class={`text-xs mt-2 font-sans yt-readability-meta ${themeMutedText()}`}>
            Channel: {props.video.channel} · Views: {props.video.views} · Persona: {personaLabel()} · Video ID: {props.video.id}
          </div>
          <Show when={props.activeSeek}>
            {(seek) => (
              <div
                data-seek-banner={seek().tsStr}
                class={`mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-mono tabular-nums font-sans ${themeControlCls()}`}
              >
                Player positioned at {seek().tsStr} (cue #{seek().cueIndex + 1})
              </div>
            )}
          </Show>
        </div>

        <Show when={sections().length > 0}>
          <nav
            data-testid="readability-toc-bar"
            aria-label="Jump to summary section"
            class={`mb-6 p-2.5 rounded-2xl border flex items-center gap-1.5 overflow-x-auto font-sans yt-readability-toc-bar ${themeBorderColor()} ${themeControlCls()}`}
          >
            <span class={`inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider px-1.5 shrink-0 ${themeMutedText()}`}>
              <List class="w-3.5 h-3.5" />
              <span>Sections</span>
            </span>
            <For each={sections()}>
              {(sec) => (
                <button
                  type="button"
                  data-testid="readability-toc-item"
                  data-sec-idx={sec.index}
                  aria-current={activeSecIdx() === sec.index ? 'true' : undefined}
                  onClick={() => handleJumpToSection(sec.index)}
                  class={`px-2.5 py-1 rounded-full border text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors yt-readability-toc-item ${
                    activeSecIdx() === sec.index ? `${themeClasses().activeTabCls} border-transparent active` : themeControlCls()
                  }`}
                >
                  {sec.text}
                </button>
              )}
            </For>
          </nav>
        </Show>

        <div class="space-y-5">
          <For each={blocks()}>
            {(block, idx) => (
              <Switch
                fallback={
                  <p class={`yt-readability-p ${themeContentColor()}`}>
                    <TimestampText
                      text={block.text}
                      onSeek={props.onSeekTimestamp}
                      activeSeekSec={props.activeSeek?.seconds ?? null}
                    />
                  </p>
                }
              >
                <Match when={block.type === 'frame'}>
                  <figure
                    class={`yt-visual-card yt-frame-card yt-readability-visual-card rounded-2xl border overflow-hidden max-w-md ${themeBorderColor()} ${themeControlCls()}`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        props.onSeekTimestamp(`[${block.ts || '00:00'}]`, block.seconds ?? 0)
                      }
                      class="relative w-full aspect-video block cursor-pointer group overflow-hidden bg-slate-950"
                      title={`Jump to ${block.ts || '00:00'}`}
                    >
                      <img
                        src={getLocalFramePreviewDataUri(block.ts || '00:15', block.text)}
                        alt={block.text}
                        class="w-full h-full object-cover"
                      />
                      <span class="absolute bottom-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/80 text-white text-xs font-mono">
                        <Play class="w-3 h-3 fill-current" />
                        {block.ts || '00:15'}
                      </span>
                    </button>
                    <figcaption class={`px-3 py-2 text-xs font-sans ${themeMutedText()}`}>
                      {block.text}
                    </figcaption>
                  </figure>
                </Match>
                <Match when={block.type === 'img'}>
                  <figure
                    class={`yt-visual-card yt-commons-card yt-readability-visual-card rounded-2xl border overflow-hidden max-w-md ${themeBorderColor()} ${themeControlCls()}`}
                  >
                    <img
                      src={getLocalDiagramDataUri(block.terms || block.text)}
                      alt={block.text}
                      class="w-full block"
                    />
                    <figcaption class={`px-3 py-2 text-xs font-sans ${themeMutedText()}`}>
                      {block.text}
                    </figcaption>
                  </figure>
                </Match>
                <Match when={block.type === 'heading'}>
                  <div
                    data-readability-sec={idx()}
                    class={`flex items-center justify-between gap-2 pt-4 pb-1 border-b scroll-mt-20 yt-readability-h2-row ${themeBorderColor()}`}
                  >
                    <h2 class={`text-xl font-bold font-sans yt-readability-h2 ${themeHeadingColor()}`}>
                      <TimestampText text={block.text} onSeek={props.onSeekTimestamp} activeSeekSec={props.activeSeek?.seconds ?? null} />
                    </h2>
                    <button
                      type="button"
                      data-testid="readability-copy-section-btn"
                      onClick={() => handleCopySection(idx())}
                      class={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-sans font-medium cursor-pointer shrink-0 transition-colors yt-readability-copy-section-btn ${themeControlCls()}`}
                      title={`Copy section "${block.text}"`}
                      aria-label={`Copy ${block.text} section`}
                    >
                      <Show when={copiedSectionIdx() === idx()} fallback={<><Copy class="w-3 h-3" /><span>Copy</span></>}>
                        <Check class="w-3 h-3" />
                        <span>Copied</span>
                      </Show>
                    </button>
                  </div>
                </Match>
                <Match when={block.type === 'subheading'}>
                  <h3
                    class={`text-lg font-semibold pt-2 font-sans yt-readability-h3 ${themeHeadingColor()}`}
                  >
                    <TimestampText
                      text={block.text}
                      onSeek={props.onSeekTimestamp}
                      activeSeekSec={props.activeSeek?.seconds ?? null}
                    />
                  </h3>
                </Match>
                <Match when={block.type === 'bullet'}>
                  <div class={`flex items-start gap-2 pl-4 yt-readability-li ${themeContentColor()}`}>
                    <span class={`font-bold ${themeAccentText()}`}>&bull;</span>
                    <span>
                      <TimestampText
                        text={block.text}
                        onSeek={props.onSeekTimestamp}
                        activeSeekSec={props.activeSeek?.seconds ?? null}
                      />
                    </span>
                  </div>
                </Match>
                <Match when={block.type === 'tx'}>
                  {(() => {
                    const sec = parseTimestampStringToSeconds(block.ts || '');
                    return (
                      <div
                        class={`flex items-start gap-2 yt-readability-tx-line ${themeContentColor()}`}
                      >
                        <button
                          type="button"
                          data-seek-sec={sec ?? 0}
                          data-seek-ts={block.ts}
                          onClick={() => {
                            if (block.ts && sec !== null) props.onSeekTimestamp(block.ts, sec);
                          }}
                          class={`font-mono tabular-nums text-sm px-2 py-0.5 rounded-full border flex-shrink-0 yt-readability-ts yt-ts-jump-btn cursor-pointer transition-colors ${themeControlCls()} ${themeAccentText()}`}
                          title={`Seek to ${block.ts}`}
                        >
                          {block.ts}
                        </button>
                        <span>{block.text}</span>
                      </div>
                    );
                  })()}
                </Match>
              </Switch>
            )}
          </For>
        </div>

        <Show
          when={
            props.mode === 'summary' &&
            (showFactCheck() || showSources()) &&
            props.video.factCheck
          }
        >
          {(fc) => (
            <ReadabilityFactCheckCard
              factCheck={fc()}
              showFactCheck={showFactCheck()}
              showSources={showSources()}
              activeSeek={props.activeSeek}
              themeBorderColor={themeBorderColor()}
              themeControlCls={themeControlCls()}
              themeHeadingColor={themeHeadingColor()}
              themeContentColor={themeContentColor()}
              themeMutedText={themeMutedText()}
              themeAccentText={themeAccentText()}
              onSeekTimestamp={props.onSeekTimestamp}
            />
          )}
        </Show>
      </div>
    </div>
  );
};
