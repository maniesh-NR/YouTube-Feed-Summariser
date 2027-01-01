import { For, Show, type Component } from 'solid-js';
import { CheckCircle2, ExternalLink } from 'lucide-solid';
import type { ActiveSeekState, FactCheckData } from '../SimulatorTypes';
import { TimestampText } from '../TimestampText';
import { safeExternalUrl } from '../../utils/userscript-helpers';

interface ReadabilityFactCheckCardProps {
  factCheck: FactCheckData;
  showFactCheck: boolean;
  showSources: boolean;
  activeSeek?: ActiveSeekState | null;
  themeBorderColor: string;
  themeControlCls: string;
  themeHeadingColor: string;
  themeContentColor: string;
  themeMutedText: string;
  themeAccentText: string;
  onSeekTimestamp: (tsStr: string, seconds: number) => void;
}

export const ReadabilityFactCheckCard: Component<ReadabilityFactCheckCardProps> = (props) => {
  return (
    <div
      class={`mt-8 rounded-2xl border p-5 space-y-3 font-sans yt-readability-fact-box ${props.themeBorderColor} ${props.themeControlCls}`}
    >
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <h2 class={`text-base font-bold flex items-center gap-2 ${props.themeHeadingColor}`}>
          <CheckCircle2 class="w-4 h-4 text-emerald-500" />
          <span>Fact-Check &amp; Verification</span>
        </h2>
        <span class={`text-xs font-mono ${props.themeMutedText}`}>
          {props.factCheck.model} &middot; Google Search
        </span>
      </div>
      <p class={`text-sm ${props.themeContentColor}`}>{props.factCheck.summary}</p>
      <Show when={props.showFactCheck && props.factCheck.claims.length > 0}>
        <div class="space-y-2">
          <For each={props.factCheck.claims}>
            {(c) => (
              <div class={`p-3 rounded-xl border text-xs space-y-1 ${props.themeBorderColor}`}>
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="font-semibold">
                    {c.verdict === 'supported'
                      ? '✅ Supported'
                      : c.verdict === 'partly_true'
                      ? '⚠️ Partly true'
                      : c.verdict === 'contradicted'
                      ? '❌ Contradicted'
                      : '❓ Unverifiable'}
                  </span>
                  <TimestampText
                    text={c.timestamp}
                    onSeek={props.onSeekTimestamp}
                    activeSeekSec={props.activeSeek?.seconds ?? null}
                    compact
                  />
                  <span class="font-medium">{c.claim}</span>
                </div>
                <p class={props.themeMutedText}>{c.evidence}</p>
              </div>
            )}
          </For>
        </div>
      </Show>
      <Show when={props.showSources && props.factCheck.sources.length > 0}>
        <div class={`pt-2 border-t text-xs space-y-1 ${props.themeBorderColor}`}>
          <div class={`font-semibold ${props.themeHeadingColor}`}>Sources consulted:</div>
          <For each={props.factCheck.sources}>
            {(s) => {
              const safeUri = safeExternalUrl(s.uri);
              return (
                <div>
                  <Show
                    when={safeUri}
                    fallback={
                      <span
                        class={`inline-flex items-center gap-1 opacity-75 ${props.themeMutedText}`}
                      >
                        <span>{s.title || 'External source unavailable'}</span>
                      </span>
                    }
                  >
                    {(href) => (
                      <a
                        href={href()}
                        target="_blank"
                        rel="noopener noreferrer"
                        class={`inline-flex items-center gap-1 hover:underline ${props.themeAccentText}`}
                      >
                        <span>{s.title}</span>
                        <ExternalLink class="w-3 h-3" />
                      </a>
                    )}
                  </Show>
                </div>
              );
            }}
          </For>
        </div>
      </Show>
    </div>
  );
};
