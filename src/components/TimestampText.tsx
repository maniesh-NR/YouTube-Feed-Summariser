import { For, Show } from 'solid-js';
import { parseTimestampStringToSeconds } from './SimulatorTypes';
import { splitTextByHighlightTokens } from '../utils/userscript-helpers';

interface TimestampTextProps {
  text: string;
  onSeek: (tsStr: string, seconds: number) => void;
  activeSeekSec?: number | null;
  compact?: boolean;
  highlightQuery?: string;
  highlightTestId?: string;
}

const TS_SPLIT_REGEX = /(\[(?:\d{1,2}:)?\d{1,2}:\d{2}\])/g;
const TS_EXACT_REGEX = /^\[(?:\d{1,2}:)?\d{1,2}:\d{2}\]$/;

export function TimestampText(props: TimestampTextProps) {
  const parts = () => (props.text ? props.text.split(TS_SPLIT_REGEX) : []);

  return (
    <Show when={props.text}>
      <For each={parts()}>
        {(part) => {
          if (!part) return null;
          if (TS_EXACT_REGEX.test(part)) {
            const sec = parseTimestampStringToSeconds(part);
            if (sec !== null) {
              const isCurrent = () =>
                props.activeSeekSec !== null &&
                props.activeSeekSec !== undefined &&
                Math.abs(props.activeSeekSec - sec) <= 1;
              return (
                <button
                  type="button"
                  data-seek-sec={sec}
                  data-seek-ts={part}
                  onClick={(e) => {
                    e.stopPropagation();
                    props.onSeek(part, sec);
                  }}
                  title={`Seek player & transcript cue to ${part}`}
                  class={`yt-ts-jump-btn inline-flex items-center font-mono tabular-nums rounded-md border transition-colors cursor-pointer mx-0.5 align-baseline ${
                    props.compact ? 'px-1 py-0 text-[10px]' : 'px-1.5 py-0.5 text-[11px]'
                  } ${
                    isCurrent()
                      ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] border-[var(--md-sys-color-primary)] font-bold shadow-xs'
                      : 'bg-[var(--md-sys-color-primary-container)] hover:opacity-85 text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-outline-variant)]'
                  }`}
                >
                  {part}
                </button>
              );
            }
          }
          if (props.highlightQuery && props.highlightQuery.trim()) {
            return (
              <For each={splitTextByHighlightTokens(part, props.highlightQuery)}>
                {(seg) =>
                  seg.match ? (
                    <mark
                      data-testid={props.highlightTestId || 'text-search-highlight'}
                      class="yt-thread-highlight bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] rounded-xs px-0.5 font-semibold"
                    >
                      {seg.text}
                    </mark>
                  ) : (
                    <>{seg.text}</>
                  )
                }
              </For>
            );
          }
          return part;
        }}
      </For>
    </Show>
  );
}
