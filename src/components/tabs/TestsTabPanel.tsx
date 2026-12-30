import { Show } from 'solid-js';
import { Play, RefreshCw } from 'lucide-solid';
import type { AppThemeMode } from '../../utils/userscript-helpers';
import { ThemeBanner } from './ThemeBanner';

export function TestsTabPanel(props: {
  testRunning: boolean;
  testOutput: string | null;
  onRunTestsFrontend: () => void;
  appThemeMode: AppThemeMode;
  onSetAppThemeMode: (mode: AppThemeMode) => void;
}) {
  return (
    <div class="p-6 sm:p-8 max-w-5xl mx-auto space-y-6">
      <ThemeBanner appThemeMode={props.appThemeMode} onSetAppThemeMode={props.onSetAppThemeMode} />

      <div class="flex flex-wrap items-center justify-between gap-4 bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-[24px] p-5">
        <div>
          <h2 class="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
            Acceptance Test Suite Overview
          </h2>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5">
            5-suite Playwright Chromium + Node unit/parity harness testing Userscript DOM, Gemini pipeline, Ask provider, and SolidJS Simulator.
          </p>
        </div>

        <button
          type="button"
          onClick={() => props.onRunTestsFrontend()}
          disabled={props.testRunning}
          class="flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full bg-[var(--md-sys-color-primary)] hover:opacity-90 text-[var(--md-sys-color-on-primary)] transition-opacity shadow-xs disabled:opacity-50 cursor-pointer"
        >
          {props.testRunning ? <RefreshCw class="w-4 h-4 animate-spin" /> : <Play class="w-4 h-4 fill-current" />}
          {props.testRunning ? 'Running Simulation...' : 'Simulate Suite Run'}
        </button>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="p-4 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-[var(--md-sys-color-on-surface)]">
              Suite 1: Menu, UI, TTS, Timestamp &amp; Persona Controls
            </span>
            <span class="text-[var(--md-sys-color-success)] font-mono text-[11px]">Playwright E2E</span>
          </div>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            Covers menu injection, 8-handle resize &amp; keyboard movement, TTS voice/pitch/speed sliders, interactive [MM:SS] player seek &amp; Follow-Along lock, per-channel title rules, and Summary Persona prompt/cache scoping.
          </p>
        </div>

        <div class="p-4 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-[var(--md-sys-color-on-surface)]">
              Suite 2: Cache &amp; Cross-Tab Sync
            </span>
            <span class="text-[var(--md-sys-color-success)] font-mono text-[11px]">Playwright E2E</span>
          </div>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            Covers zero-API-request cache reopen, conversation turns persistence, cross-tab GM value listeners, persona cache key isolation, and unread notification pulse.
          </p>
        </div>

        <div class="p-4 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-[var(--md-sys-color-on-surface)]">
              Suite 3 &amp; 4: Gemini Pipeline, Ask &amp; Visuals
            </span>
            <span class="text-[var(--md-sys-color-success)] font-mono text-[11px]">Playwright E2E</span>
          </div>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            Covers model fallback ladder, YouTube Ask zero-quota bypass &amp; iframe variants, FRAME storyboard sprites, Wikimedia search, and Nano Banana diagrams.
          </p>
        </div>

        <div class="p-4 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-[var(--md-sys-color-on-surface)]">
              Suite 5 &amp; Node: Simulator Parity &amp; Zero-Drift Helper Check
            </span>
            <span class="text-[var(--md-sys-color-success)] font-mono text-[11px]">Automated Parity</span>
          </div>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            Verifies SolidJS Simulator parity, 375px mobile zero-overflow layout, ARIA live announcements, and exact output parity between userscript helpers and <code class="text-[var(--md-sys-color-primary)]">userscript-helpers.ts</code>.
          </p>
        </div>
      </div>

      <Show when={props.testOutput}>
        <div class="bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-5 font-mono text-xs text-[var(--md-sys-color-success)] whitespace-pre-wrap leading-relaxed shadow-inner">
          {props.testOutput}
        </div>
      </Show>
    </div>
  );
}
