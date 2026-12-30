import { Suspense, lazy } from 'solid-js';
import { Sparkles } from 'lucide-solid';
import {
  DECISION_COORDINATOR_MODEL,
  FREE_FACT_CHECK_MODELS,
  FREE_IMAGE_MODELS,
  FREE_LIVE_MODELS,
  FREE_TRANSLATE_MODELS,
  IMAGE_MODEL_DISPLAY_NAMES,
  SUMMARY_PERSONA_PRESETS,
  TRANSLATE_TARGET_LANGUAGES,
  type SummaryPersona
} from '../../utils/userscript-helpers';
import type { SummariesTabSectionProps, SummaryDefaultOpts } from './types';

const LazyPromptTemplatesManager = lazy(() =>
  import('./PromptTemplatesManager').then((mod) => ({ default: mod.PromptTemplatesManager }))
);

export function SummariesTabSection(props: SummariesTabSectionProps) {
  return (
    <section
      data-settings-cat="summaries"
      class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-4 space-y-4 yt-settings-section-card"
    >
      <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-primary)] flex items-center gap-1.5">
        <Sparkles class="w-3.5 h-3.5" />
        <span>Video Summary Generation Defaults</span>
      </h3>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Default Model</span>
          <select
            aria-label="Default Summary Model"
            data-setting="default-summary-model"
            value={props.defaultSummaryModel}
            onChange={(e) => props.onSetDefaultSummaryModel(e.currentTarget.value)}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          >
            {props.allSummaryModels.map((m) => (
              <option value={m}>
                {m === 'Ask' ? 'YouTube Ask (Gemini in page)' : m}
              </option>
            ))}
          </select>
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Default Input Source</span>
          <select
            aria-label="Default Input Source"
            data-setting="default-summary-source"
            value={props.defaultSummarySource}
            onChange={(e) => props.onSetDefaultSummarySource(e.currentTarget.value === 'text' ? 'text' : 'video')}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          >
            <option value="video">Video Stream (Audio + Visuals)</option>
            <option value="text">Transcript / Captions</option>
          </select>
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Processing Mode</span>
          <select
            aria-label="Default Processing Mode"
            data-setting="default-processing-mode"
            value={props.summaryDefaults.transcriptMode}
            onChange={(e) =>
              props.onChangeSummaryDefaults({ transcriptMode: e.currentTarget.value === 'deep' ? 'deep' : 'fast' })
            }
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          >
            <option value="fast">Fast (Concise Brief)</option>
            <option value="deep">Deep (Exhaustive + Timestamps)</option>
          </select>
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Default Persona</span>
          <select
            aria-label="Default Summary Persona"
            data-setting="default-summary-persona"
            value={props.summaryPersona}
            onChange={(e) => props.onSetSummaryPersona(e.currentTarget.value as SummaryPersona)}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          >
            {(Object.keys(SUMMARY_PERSONA_PRESETS) as SummaryPersona[]).map((key) => (
              <option value={key}>
                {SUMMARY_PERSONA_PRESETS[key].label}
              </option>
            ))}
          </select>
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Output Language</span>
          <input
            type="text"
            aria-label="Summary Output Language"
            data-setting="output-language"
            value={props.outputLanguage}
            onInput={(e) => props.onSetOutputLanguage(e.currentTarget.value)}
            placeholder="English"
            class="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          />
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Auto-Retry Count</span>
          <select
            aria-label="Auto-Retry Count"
            data-setting="default-retries"
            value={props.summaryDefaults.retries}
            onChange={(e) => props.onChangeSummaryDefaults({ retries: Number(e.currentTarget.value) })}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          >
            {[0, 1, 2, 3, 5, 10].map((r) => (
              <option value={r}>
                {r} retries
              </option>
            ))}
          </select>
        </label>
      </div>

      {props.onSetCustomPromptTemplates && props.onSetActivePromptTemplateId && (
        <Suspense
          fallback={
            <div class="p-3 text-xs text-[var(--md-sys-color-on-surface-variant)] rounded-xl border border-[var(--md-sys-color-outline-variant)]">
              Loading prompt templates&hellip;
            </div>
          }
        >
          <LazyPromptTemplatesManager
            customPromptTemplates={props.customPromptTemplates ?? []}
            onSetCustomPromptTemplates={props.onSetCustomPromptTemplates}
            activePromptTemplateId={props.activePromptTemplateId ?? ''}
            onSetActivePromptTemplateId={props.onSetActivePromptTemplateId}
          />
        </Suspense>
      )}

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Thinking Level</span>
          <select
            aria-label="Default Thinking Level"
            data-setting="default-thinking-level"
            value={props.summaryDefaults.think}
            onChange={(e) =>
              props.onChangeSummaryDefaults({ think: e.currentTarget.value as SummaryDefaultOpts['think'] })
            }
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          >
            <option value="">Auto</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Media Resolution</span>
          <select
            aria-label="Default Media Resolution"
            data-setting="default-media-resolution"
            value={props.summaryDefaults.mres}
            onChange={(e) =>
              props.onChangeSummaryDefaults({ mres: e.currentTarget.value as SummaryDefaultOpts['mres'] })
            }
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          >
            <option value="">Default</option>
            <option value="MEDIA_RESOLUTION_LOW">Low</option>
            <option value="MEDIA_RESOLUTION_MEDIUM">Medium</option>
            <option value="MEDIA_RESOLUTION_HIGH">High</option>
          </select>
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Fact-Check Model (Free)</span>
          <select
            aria-label="Fact-Check Model"
            data-setting="default-fact-model"
            value={props.summaryDefaults.factModel}
            onChange={(e) => props.onChangeSummaryDefaults({ factModel: e.currentTarget.value })}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          >
            <option value="">Auto (Free Ladder)</option>
            {FREE_FACT_CHECK_MODELS.map((m) => (
              <option value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">AI Image Model (Free) &amp; Aspect</span>
          <div class="flex gap-1.5">
            <select
              aria-label="AI Image Model"
              data-setting="default-img-model"
              value={props.summaryDefaults.imgModel}
              onChange={(e) => props.onChangeSummaryDefaults({ imgModel: e.currentTarget.value })}
              class="m3-select flex-1 min-w-0 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2 py-1.5 text-xs text-[var(--md-sys-color-on-surface)]"
            >
              <option value="">Auto (Nano Banana 2 Lite)</option>
              {FREE_IMAGE_MODELS.map((m) => (
                <option value={m}>
                  {IMAGE_MODEL_DISPLAY_NAMES[m] || m} ({m})
                </option>
              ))}
            </select>
            <select
              aria-label="AI Image Aspect Ratio"
              data-setting="default-img-aspect"
              value={props.summaryDefaults.imgAspect}
              onChange={(e) => props.onChangeSummaryDefaults({ imgAspect: e.currentTarget.value })}
              class="m3-select w-20 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2 py-1.5 text-xs text-[var(--md-sys-color-on-surface)]"
            >
              <option value="">Auto</option>
              <option value="1:1">1:1</option>
              <option value="16:9">16:9</option>
              <option value="4:3">4:3</option>
              <option value="9:16">9:16</option>
            </select>
          </div>
        </label>
      </div>

      {/* Translation, Live Conversation & gemini-decision-1 Coordinator */}
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Default Translate Model</span>
          <select
            aria-label="Default Translate Model"
            data-setting="default-translate-model"
            value={props.translateModel ?? FREE_TRANSLATE_MODELS[0]}
            onChange={(e) => props.onSetTranslateModel?.(e.currentTarget.value)}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)]"
          >
            {FREE_TRANSLATE_MODELS.map((m) => (
              <option value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Translate Target Language</span>
          <select
            aria-label="Default Translate Target Language"
            data-setting="default-translate-lang"
            value={props.translateTargetLang ?? 'Spanish'}
            onChange={(e) => props.onSetTranslateTargetLang?.(e.currentTarget.value)}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)]"
          >
            {TRANSLATE_TARGET_LANGUAGES.map((lang) => (
              <option value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Default Live Follow-Up Model</span>
          <select
            aria-label="Default Live Follow-Up Model"
            data-setting="default-live-followup-model"
            value={props.liveFollowUpModel ?? FREE_LIVE_MODELS[0]}
            onChange={(e) => props.onSetLiveFollowUpModel?.(e.currentTarget.value)}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)]"
          >
            {FREE_LIVE_MODELS.map((m) => (
              <option value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div
        data-testid="decision-coordinator-card"
        class="flex flex-wrap items-center justify-between gap-2 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-3 py-2 text-xs"
      >
        <label class="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            data-setting="decision-coordinator-enabled"
            checked={props.decisionCoordinatorEnabled ?? true}
            onChange={(e) => props.onSetDecisionCoordinatorEnabled?.(e.currentTarget.checked)}
            class="rounded accent-[var(--md-sys-color-primary)]"
          />
          <span class="font-medium text-[var(--md-sys-color-on-surface)]">
            Coordinate summaries, translation, TTS &amp; follow-up via <code class="font-mono text-[var(--md-sys-color-primary)]">{DECISION_COORDINATOR_MODEL}</code>
          </span>
        </label>
        <div class="flex items-center gap-2">
          <span
            data-testid="decision-coordinator-status"
            class={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
              !(props.decisionCoordinatorEnabled ?? true)
                ? 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)]'
                : (props.decisionCoordinatorSessionUnavailable ?? false)
                ? 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] border-[var(--md-sys-color-warning)]/40'
                : 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] border-[var(--md-sys-color-success)]/40'
            }`}
          >
            {!(props.decisionCoordinatorEnabled ?? true)
              ? 'Disabled (Ladder)'
              : (props.decisionCoordinatorSessionUnavailable ?? false)
              ? 'Reverted to Ladder (Session)'
              : 'Active'}
          </span>
          {(props.decisionCoordinatorSessionUnavailable ?? false) && (props.decisionCoordinatorEnabled ?? true) && props.onRestoreDecisionCoordinatorSession && (
            <button
              type="button"
              data-testid="restore-decision-coordinator-btn"
              onClick={props.onRestoreDecisionCoordinatorSession}
              class="px-2.5 py-0.5 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[11px] font-medium cursor-pointer"
            >
              Restore Coordinator
            </button>
          )}
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
        {(
          [
            {
              key: 'autostart',
              label: 'Auto-start summary on Summarize click',
              checked: props.autoStartSummary,
              onChange: (v: boolean) => props.onSetAutoStartSummary(v),
              attr: 'auto-start-summary'
            },
            {
              key: 'fc',
              label: 'Include Fact-Check verification pass',
              checked: props.summaryDefaults.fc,
              onChange: (v: boolean) => props.onChangeSummaryDefaults({ fc: v }),
              attr: 'default-opt-fc'
            },
            {
              key: 'autoFactCheck',
              label: 'Automatically run Fact-Check after summary is generated',
              checked: props.summaryDefaults.autoFactCheck !== false,
              onChange: (v: boolean) => props.onChangeSummaryDefaults({ autoFactCheck: v }),
              attr: 'default-opt-autofc'
            },
            {
              key: 'src',
              label: 'Include clickable Source citations',
              checked: props.summaryDefaults.src,
              onChange: (v: boolean) => props.onChangeSummaryDefaults({ src: v }),
              attr: 'default-opt-src'
            },
            {
              key: 'img',
              label: 'Include Visual frame & diagram markers',
              checked: props.summaryDefaults.img,
              onChange: (v: boolean) => props.onChangeSummaryDefaults({ img: v }),
              attr: 'default-opt-img'
            },
            {
              key: 'gen',
              label: 'Generate AI illustrations (Nano Banana)',
              checked: props.summaryDefaults.gen,
              onChange: (v: boolean) => props.onChangeSummaryDefaults({ gen: v }),
              attr: 'default-opt-gen'
            },
            {
              key: 'gsearch',
              label: 'Google Search grounding by default',
              checked: props.summaryDefaults.gsearch,
              onChange: (v: boolean) => props.onChangeSummaryDefaults({ gsearch: v }),
              attr: 'default-opt-gsearch'
            },
            {
              key: 'gmaps',
              label: 'Google Maps grounding by default',
              checked: props.summaryDefaults.gmaps,
              onChange: (v: boolean) => props.onChangeSummaryDefaults({ gmaps: v }),
              attr: 'default-opt-gmaps'
            },
            {
              key: 'code',
              label: 'Code Execution tool by default',
              checked: props.summaryDefaults.code,
              onChange: (v: boolean) => props.onChangeSummaryDefaults({ code: v }),
              attr: 'default-opt-code'
            },
            {
              key: 'fallback',
              label: 'Auto-fallback down model ladder if unavailable',
              checked: props.summaryDefaults.fallback,
              onChange: (v: boolean) => props.onChangeSummaryDefaults({ fallback: v }),
              attr: 'default-opt-fallback'
            },
            {
              key: 'txFallback',
              label: 'Fallback to Transcript on quota/duration error',
              checked: props.summaryDefaults.txFallback,
              onChange: (v: boolean) => props.onChangeSummaryDefaults({ txFallback: v }),
              attr: 'default-opt-txfallback'
            }
          ] as const
        ).map((item) => (
          <label class="flex items-center gap-2 cursor-pointer select-none py-0.5">
            <input
              type="checkbox"
              data-setting={item.attr}
              checked={item.checked}
              onChange={(e) => item.onChange(e.currentTarget.checked)}
              class="rounded accent-[var(--md-sys-color-primary)]"
            />
            <span class="text-[var(--md-sys-color-on-surface)]">{item.label}</span>
          </label>
        ))}
      </div>
    </section>
  );
}
