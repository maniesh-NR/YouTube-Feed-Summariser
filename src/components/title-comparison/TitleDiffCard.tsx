import { For, Match, Show, Switch, type Component } from 'solid-js';
import type { TitleWordDiffResult } from '../../utils/title-comparison';

export interface TitleDiffCardProps {
  testId: string;
  label: string;
  similarity: number | null;
  diff: TitleWordDiffResult | null;
  emptyMessage: string;
}

export const TitleDiffCard: Component<TitleDiffCardProps> = (props) => (
  <div
    data-testid={props.testId}
    class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]/70 p-4 space-y-2.5"
  >
    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
      <span class="font-semibold text-[var(--md-sys-color-on-surface)]">{props.label}</span>
      <Show
        when={props.diff}
        fallback={<span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">N/A</span>}
      >
        {(d) => (
          <div class="flex items-center gap-2 font-mono text-[11px] tabular-nums">
            <span class="text-[var(--md-sys-color-success)]">+{d().stats.added}</span>
            <span class="text-[var(--md-sys-color-error)]">&minus;{d().stats.removed}</span>
            <span class="text-[var(--md-sys-color-on-surface-variant)]">{d().stats.same} kept</span>
            <Show when={props.similarity !== null}>
              <span class="text-[var(--md-sys-color-on-surface)] font-semibold">
                · {Math.round(props.similarity! * 100)}%
              </span>
            </Show>
          </div>
        )}
      </Show>
    </div>
    <Show
      when={props.diff}
      fallback={
        <p class="text-xs italic text-[var(--md-sys-color-on-surface-variant)]">
          {props.emptyMessage}
        </p>
      }
    >
      {(d) => (
        <p class="text-sm leading-relaxed flex flex-wrap gap-1">
          <For each={d().tokens}>
            {(tok) => (
              <Switch
                fallback={
                  <span
                    data-diff-kind="same"
                    class="px-0.5 py-0.5 text-[var(--md-sys-color-on-surface)]"
                  >
                    {tok.text}
                  </span>
                }
              >
                <Match when={tok.kind === 'removed'}>
                  <span
                    data-diff-kind="removed"
                    class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] line-through decoration-1"
                  >
                    {tok.text}
                  </span>
                </Match>
                <Match when={tok.kind === 'added'}>
                  <span
                    data-diff-kind="added"
                    class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] font-medium"
                  >
                    {tok.text}
                  </span>
                </Match>
              </Switch>
            )}
          </For>
        </p>
      )}
    </Show>
  </div>
);
