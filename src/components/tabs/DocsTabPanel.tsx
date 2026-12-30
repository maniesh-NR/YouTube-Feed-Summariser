import { ShieldAlert } from 'lucide-solid';
import type { AppThemeMode } from '../../utils/userscript-helpers';
import { ThemeBanner } from './ThemeBanner';

export function DocsTabPanel(props: {
  appThemeMode: AppThemeMode;
  onSetAppThemeMode: (mode: AppThemeMode) => void;
}) {
  return (
    <div class="p-6 sm:p-8 max-w-4xl mx-auto space-y-6">
      <ThemeBanner appThemeMode={props.appThemeMode} onSetAppThemeMode={props.onSetAppThemeMode} />

      <div class="bg-[var(--md-sys-color-warning-container)]/50 border border-[var(--md-sys-color-warning)]/40 rounded-[24px] p-5 space-y-3">
        <div class="flex items-center gap-2 text-[var(--md-sys-color-warning)] font-semibold text-sm">
          <ShieldAlert class="w-5 h-5" />
          Architecture Notes &amp; Platform Safeguards
        </div>
        <ul class="text-xs text-[var(--md-sys-color-on-surface)] space-y-2 list-disc pl-5 leading-relaxed">
          <li>
            <strong>Interactive Timestamp Jump-Sync &amp; Follow-Along Lock:</strong> Clicking any <code class="text-[var(--md-sys-color-primary)]">[MM:SS]</code> marker jumps the watch video / player seek badge and highlights the nearest transcript cue via <code class="text-[var(--md-sys-color-primary)]">findTranscriptCueIndexForSeconds</code>, while <code class="text-[var(--md-sys-color-primary)]">yt-follow-along-btn</code> lets users pause or resume automatic scrolling.
          </li>
          <li>
            <strong>Per-Channel Auto-Title Rules:</strong> Channel-level <code class="text-[var(--md-sys-color-primary)]">Default</code>, <code class="text-[var(--md-sys-color-primary)]">Exempt</code>, and <code class="text-[var(--md-sys-color-primary)]">Always AI</code> preferences persist across cards and tabs while respecting the global auto-title toggle and DeArrow priority rules.
          </li>
          <li>
            <strong>Summary Persona &amp; Output Presets:</strong> Supports <code class="text-[var(--md-sys-color-primary)]">Executive Brief</code>, <code class="text-[var(--md-sys-color-primary)]">Deep Technical / Code</code>, <code class="text-[var(--md-sys-color-primary)]">Study Quiz &amp; Flashcards</code>, and <code class="text-[var(--md-sys-color-primary)]">Chronological Timeline</code>, dynamically shaping Gemini instructions, non-executive cache keys, and JSON exports.
          </li>
          <li>
            <strong>Chapter-Aware Long-Video Chunking (&gt;45m):</strong> Transcripts exceeding 45 minutes are partitioned by chapters (or 20-minute windows) via a map-reduce synthesis pass and expose a clickable chapter bar (<code class="text-[var(--md-sys-color-primary)]">.yt-chapter-bar</code>) synced to player seeking.
          </li>
          <li>
            <strong>Offline Markdown / Obsidian Bundle (.md) &amp; Backup CLI:</strong> Exports self-contained Markdown notes with YAML frontmatter, timestamp deep links, Unicode math, Q&amp;A threads, and ratings/notes alongside <code class="text-[var(--md-sys-color-primary)]">node scripts/sandbox-backup.mjs --diff latest</code> and <code class="text-[var(--md-sys-color-primary)]">--restore latest --file &lt;path&gt;</code> verification.
          </li>
          <li>
            <strong>Zero-Drift Shared Core &amp; Material You System:</strong> SolidJS simulator and Userscript Shadow DOM share normalized System/Light/Dark appearance tokens, validated for parity with zero Trusted Types DOM sinks or blocking dialogs.
          </li>
        </ul>
      </div>

      <div class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-[24px] p-6 space-y-4">
        <h3 class="font-semibold text-sm text-[var(--md-sys-color-on-surface)]">Files Built &amp; Verified in Repository</h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
          <div class="p-3.5 bg-[var(--md-sys-color-surface-container-low)] rounded-2xl border border-[var(--md-sys-color-outline-variant)]">
            <span class="text-[var(--md-sys-color-primary)] font-semibold">youtube-feed-summariser.user.js</span>
            <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] font-sans mt-1">
              v2.13.0 complete Trusted-Types-clean userscript
            </p>
          </div>
          <div class="p-3.5 bg-[var(--md-sys-color-surface-container-low)] rounded-2xl border border-[var(--md-sys-color-outline-variant)]">
            <span class="text-[var(--md-sys-color-tertiary)] font-semibold">src/components/*</span>
            <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] font-sans mt-1">
              Modular SolidJS Simulator components &amp; hooks
            </p>
          </div>
          <div class="p-3.5 bg-[var(--md-sys-color-surface-container-low)] rounded-2xl border border-[var(--md-sys-color-outline-variant)]">
            <span class="text-[var(--md-sys-color-success)] font-semibold">src/utils/userscript-helpers.ts</span>
            <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] font-sans mt-1">
              Shared pure helpers tested against userscript exports
            </p>
          </div>
          <div class="p-3.5 bg-[var(--md-sys-color-surface-container-low)] rounded-2xl border border-[var(--md-sys-color-outline-variant)]">
            <span class="text-[var(--md-sys-color-warning)] font-semibold">run_all_tests.js &amp; test_simulator_ui.js</span>
            <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] font-sans mt-1">
              5-suite Playwright E2E + SolidJS Simulator verification
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
