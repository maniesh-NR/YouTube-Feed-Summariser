import type { Component } from 'solid-js';
import { CheckCircle2, ExternalLink, RefreshCw } from 'lucide-solid';
import { safeExternalUrl } from '../../utils/userscript-helpers';
import type { ActiveSeekState, FactCheckData } from '../SimulatorTypes';
import { TimestampText } from '../TimestampText';

export interface SummaryFactCheckBoxProps {
  showFactCheck: boolean;
  showSources: boolean;
  factModel: string;
  activeFactCheck: FactCheckData | null | undefined;
  simFactCheckUnavailable: boolean;
  isRunningFactCheck: boolean;
  activeSeek: ActiveSeekState | null;
  onSeekTimestamp: (tsStr: string, seconds: number) => void;
  onToggleSimFactCheckUnavailable?: (val: boolean) => void;
  onRerunFactCheck?: () => void;
  onToggleSummaryOpt?: (patch: { fc?: boolean; src?: boolean; img?: boolean }) => void;
}

export const SummaryFactCheckBox: Component<SummaryFactCheckBoxProps> = (props) => {
  return props.showFactCheck || props.showSources ? (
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
  );
};
