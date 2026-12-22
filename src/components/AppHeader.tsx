import React from 'react';
import {
  Sparkles,
  Copy,
  Check,
  Terminal,
  Play,
  FileCode,
  Info,
  Clock,
  SlidersHorizontal
} from 'lucide-react';

export type MainAppTab = 'simulator' | 'code' | 'tests' | 'docs';

interface AppHeaderProps {
  activeTab: MainAppTab;
  onSelectTab: (tab: MainAppTab) => void;
  quickMenuOpen: boolean;
  onToggleQuickMenu: () => void;
  closedSummariesCount: number;
  onOpenHistory: () => void;
  copied: boolean;
  onCopyUserscript: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  activeTab,
  onSelectTab,
  quickMenuOpen,
  onToggleQuickMenu,
  closedSummariesCount,
  onOpenHistory,
  copied,
  onCopyUserscript
}) => {
  const navTabClass = (tab: MainAppTab) =>
    `px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
      activeTab === tab
        ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-semibold'
        : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)]'
    }`;

  return (
    <header className="border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] sticky top-0 z-[25] px-3 sm:px-8 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 lg:gap-8">
      <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
        <span className="font-display font-bold text-base sm:text-lg tracking-tight text-[var(--md-sys-color-on-surface)] whitespace-nowrap shrink-0 flex items-center gap-2.5">
          <span
            tabIndex={0}
            aria-label="YouTube Feed Summariser v2.12.0 version and capabilities"
            aria-describedby="ytais-header-capabilities-tooltip"
            className="relative group w-8 h-8 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center flex-shrink-0 cursor-help focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-sys-color-primary)]"
          >
            <Sparkles className="w-4 h-4" />
            <div
              id="ytais-header-capabilities-tooltip"
              role="tooltip"
              className="pointer-events-none invisible opacity-0 translate-y-1 group-hover:visible group-hover:opacity-100 group-hover:translate-y-0 group-focus-visible:visible group-focus-visible:opacity-100 group-focus-visible:translate-y-0 transition-all duration-150 absolute left-0 top-full mt-2.5 w-[min(21rem,calc(100vw-2rem))] rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] shadow-xl p-3.5 whitespace-normal text-left z-30"
            >
              <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--md-sys-color-outline-variant)]/70">
                <span className="font-sans text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                  YouTube Feed Summariser
                </span>
                <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
                  v2.12.0
                </span>
              </div>
              <p className="font-sans text-[11px] font-normal leading-snug text-[var(--md-sys-color-on-surface-variant)] mb-2">
                Gemini-powered Tampermonkey &amp; Violentmonkey userscript + interactive simulator:
              </p>
              <ul className="font-sans text-[11px] font-normal leading-snug space-y-1.5 text-[var(--md-sys-color-on-surface)]">
                <li>
                  <strong className="font-semibold">Summaries &amp; Personas:</strong> Executive, Technical, Study &amp; Timeline briefs, &gt;45m chapter chunking, citations &amp; AI diagrams.
                </li>
                <li>
                  <strong className="font-semibold">DeArrow-Aware Titles:</strong> Non-clickbait AI titles (&le; 150 chars), per-channel rules, heatmap frames &amp; AI labels.
                </li>
                <li>
                  <strong className="font-semibold">TTS &amp; Podcast Studio:</strong> Natural Neural TTS (0.85x&ndash;1.5x) &amp; 2&ndash;6 host interactive podcasts with voice/text Q&amp;A.
                </li>
                <li>
                  <strong className="font-semibold">Transcripts &amp; Offline Export:</strong> Translation, search-grounded fact-check, Readability &amp; Markdown/Obsidian/JSON/PDF.
                </li>
              </ul>
            </div>
          </span>
          <span>YouTube Feed Summariser</span>
        </span>
        <button
          type="button"
          data-ytais-launcher="true"
          onClick={onToggleQuickMenu}
          aria-expanded={quickMenuOpen}
          aria-label="Open Summariser Quick Menu (Previous Summaries & Settings)"
          title="Summariser Menu (Previous Summaries & Settings)"
          className={`p-1.5 rounded-full border transition-colors cursor-pointer yt-topbar-launcher-btn whitespace-nowrap shrink-0 ${
            quickMenuOpen
              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/50'
              : 'bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border-[var(--md-sys-color-outline-variant)]'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
        </button>
      </div>

      <nav className="order-3 lg:order-2 flex flex-nowrap sm:flex-wrap items-center gap-1 sm:gap-2 w-full lg:w-auto max-w-full overflow-x-auto sm:overflow-visible pb-0.5 sm:pb-0" aria-label="Primary sections">
        <button type="button" onClick={() => onSelectTab('simulator')} className={navTabClass('simulator')}>
          <Play className="w-3.5 h-3.5" />
          <span>Simulator</span>
        </button>
        <button type="button" onClick={() => onSelectTab('code')} className={navTabClass('code')}>
          <FileCode className="w-3.5 h-3.5" />
          <span>Userscript</span>
        </button>
        <button type="button" onClick={() => onSelectTab('tests')} className={navTabClass('tests')}>
          <Terminal className="w-3.5 h-3.5" />
          <span>Tests</span>
        </button>
        <button type="button" onClick={() => onSelectTab('docs')} className={navTabClass('docs')}>
          <Info className="w-3.5 h-3.5" />
          <span>Architecture</span>
        </button>
        <button
          type="button"
          onClick={onOpenHistory}
          className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full text-xs font-medium transition-colors flex items-center gap-1.5 text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] whitespace-nowrap shrink-0 cursor-pointer"
          title="Browse previous summaries (History)"
        >
          <Clock className="w-3.5 h-3.5" />
          <span>History ({closedSummariesCount})</span>
        </button>
      </nav>

      <button
        type="button"
        onClick={onCopyUserscript}
        className="order-2 lg:order-3 flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold rounded-full bg-[var(--md-sys-color-primary)] hover:opacity-90 text-[var(--md-sys-color-on-primary)] transition-opacity shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
      >
        {copied ? <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Copy className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
        <span className="hidden sm:inline">{copied ? 'Copied!' : 'Copy Userscript'}</span>
        <span className="sm:hidden">{copied ? 'Copied!' : 'Copy'}</span>
      </button>
    </header>
  );
};
