import { Plus, Tag } from 'lucide-solid';
import type { ChannelTitleRule } from '../../utils/userscript-helpers';
import type { TitlesTabSectionProps } from './types';

export function TitlesTabSection(props: TitlesTabSectionProps) {
  return (
    <section
      data-settings-cat="titles"
      class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-4 space-y-4 yt-settings-section-card"
    >
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-primary)] flex items-center gap-1.5">
          <Tag class="w-3.5 h-3.5" />
          <span>Video Title Generation</span>
        </h3>
        <div
          class="inline-flex items-center bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-full p-1 gap-1"
          role="group"
          aria-label="AI Video Title Generation Mode"
        >
          {(
            [
              { id: 'on', label: 'On (Auto)' },
              { id: 'manual', label: 'Manual' },
              { id: 'off', label: 'Off' }
            ] as const
          ).map((opt) => {
            const active = props.altTitleMode === opt.id;
            return (
              <button
                type="button"
                data-alt-title-mode={opt.id}
                aria-pressed={active}
                onClick={() => props.onSetAltTitleMode(opt.id)}
                class={`yt-alt-title-mode-btn px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold active'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        Auto replaces clickbait titles automatically at page load (yielding to DeArrow &amp; Music videos). Manual disables auto-fetching on load while keeping each card&apos;s toggle button active. Off turns off AI title generation.
      </p>

      {/* Channel Rules */}
      <div class="space-y-2">
        <div class="text-xs font-medium text-[var(--md-sys-color-on-surface)]">Per-Channel Title Rules</div>
        <div class="space-y-1.5">
          {Object.entries(props.channelTitleRules).length === 0 ? (
            <div class="text-xs text-[var(--md-sys-color-on-surface-variant)] italic">
              No per-channel overrides saved yet.
            </div>
          ) : (
            Object.entries(props.channelTitleRules).map(([ch, rule]) => (
              <div
                class="flex items-center justify-between gap-2 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-3 py-1.5 text-xs"
              >
                <span class="font-medium truncate">{ch}</span>
                <div class="flex items-center gap-2">
                  <select
                    aria-label={`Rule for ${ch}`}
                    value={rule}
                    onChange={(e) => props.onSetChannelTitleRule(ch, e.currentTarget.value as ChannelTitleRule)}
                    class="m3-select bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2 py-1 text-xs"
                  >
                    <option value="exempt">Exempt</option>
                    <option value="force_ai">Always AI</option>
                    <option value="default">Default (Remove)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => props.onSetChannelTitleRule(ch, 'default')}
                    class="text-[var(--md-sys-color-error)] hover:underline cursor-pointer"
                    aria-label={`Remove rule for ${ch}`}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div class="flex flex-wrap items-center gap-2 pt-1">
          <input
            type="text"
            value={props.newRuleChannel}
            onInput={(e) => props.setNewRuleChannel(e.currentTarget.value)}
            placeholder="Channel name (e.g. Veritasium)"
            aria-label="Add channel rule name"
            class="flex-1 min-w-[160px] bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          />
          <select
            value={props.newRuleAction}
            onChange={(e) => props.setNewRuleAction(e.currentTarget.value === 'force_ai' ? 'force_ai' : 'exempt')}
            aria-label="Add channel rule behavior"
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs"
          >
            <option value="exempt">Exempt</option>
            <option value="force_ai">Always AI</option>
          </select>
          <button
            type="button"
            onClick={() => {
              const clean = props.newRuleChannel.trim();
              if (!clean) return;
              props.onSetChannelTitleRule(clean, props.newRuleAction);
              props.setNewRuleChannel('');
            }}
            class="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] text-xs font-semibold cursor-pointer hover:opacity-90"
          >
            <Plus class="w-3.5 h-3.5" />
            <span>Add Rule</span>
          </button>
          <button
            type="button"
            onClick={props.onClearCachedTitles}
            class="px-3 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] text-xs font-medium hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer yt-clear-alt-titles-btn"
          >
            Clear Cached AI Titles
          </button>
        </div>
      </div>
    </section>
  );
}
