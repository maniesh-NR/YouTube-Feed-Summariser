import {
  Sparkles,
  Copy,
  Check,
  Terminal,
  Play,
  FileCode,
  Info,
  Clock,
  SlidersHorizontal,
  MessageSquare
} from 'lucide-solid';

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
  chatDrawerOpen?: boolean;
  onToggleChatDrawer?: () => void;
}

export function AppHeader(props: AppHeaderProps) {
  const navTabClass = (tab: MainAppTab) =>
    `px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
      props.activeTab === tab
        ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-semibold'
        : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)]'
    }`;

  return (
    <header class="border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] sticky top-0 z-[25] px-3 sm:px-8 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 lg:gap-8">
      <div class="flex items-center gap-2 whitespace-nowrap shrink-0">
        <span class="font-display font-bold text-base sm:text-lg tracking-tight text-[var(--md-sys-color-on-surface)] whitespace-nowrap shrink-0 flex items-center gap-2.5">
          <span
            tabindex={0}
            aria-label="YouTube Feed Summariser v2.13.0 version and capabilities"
            aria-describedby="ytais-header-capabilities-tooltip"
            class="relative group w-8 h-8 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center flex-shrink-0 cursor-help focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-sys-color-primary)]"
          >
            <Sparkles class="w-4 h-4" />
            <div
              id="ytais-header-capabilities-tooltip"
              role="tooltip"
              class="pointer-events-none invisible opacity-0 translate-y-1 group-hover:visible group-hover:opacity-100 group-hover:translate-y-0 group-focus-visible:visible group-focus-visible:opacity-100 group-focus-visible:translate-y-0 transition-all duration-150 absolute left-0 top-full mt-2.5 w-[min(21rem,calc(100vw-2rem))] rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] shadow-xl p-3.5 whitespace-normal text-left z-30"
            >
              <div class="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--md-sys-color-outline-variant)]/70">
                <span class="font-sans text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                  YouTube Feed Summariser
                </span>
                <span class="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
                  v2.13.0
                </span>
              </div>
              <p class="font-sans text-[11px] font-normal leading-snug text-[var(--md-sys-color-on-surface-variant)] mb-2">
                Gemini-powered Tampermonkey &amp; Violentmonkey userscript + interactive simulator:
              </p>
              <ul class="font-sans text-[11px] font-normal leading-snug space-y-1.5 text-[var(--md-sys-color-on-surface)]">
                <li>
                  <strong class="font-semibold">Summaries &amp; Personas:</strong> Executive, Technical, Study &amp; Timeline briefs, &gt;45m chapter chunking, citations &amp; AI diagrams.
                </li>
                <li>
                  <strong class="font-semibold">DeArrow-Aware Titles:</strong> Non-clickbait AI titles (&le; 150 chars), per-channel rules, heatmap frames &amp; AI labels.
                </li>
                <li>
                  <strong class="font-semibold">TTS &amp; Podcast Studio:</strong> Natural Neural TTS (0.85x&ndash;1.5x) &amp; 2&ndash;6 host interactive podcasts with voice/text Q&amp;A.
                </li>
                <li>
                  <strong class="font-semibold">Transcripts &amp; Offline Export:</strong> Translation, search-grounded fact-check, Readability &amp; Markdown/Obsidian/JSON/PDF.
                </li>
              </ul>
            </div>
          </span>
          <span>YouTube Feed Summariser</span>
        </span>
        <button
          type="button"
          data-ytais-launcher="true"
          onClick={() => props.onToggleQuickMenu()}
          aria-expanded={props.quickMenuOpen}
          aria-label="Open Summariser Quick Menu (Previous Summaries & Settings)"
          title="Summariser Menu (Previous Summaries & Settings)"
          class={`p-1.5 rounded-full border transition-colors cursor-pointer yt-topbar-launcher-btn whitespace-nowrap shrink-0 ${
            props.quickMenuOpen
              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/50'
              : 'bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border-[var(--md-sys-color-outline-variant)]'
          }`}
        >
          <SlidersHorizontal class="w-3.5 h-3.5" />
        </button>
      </div>

      <nav class="order-3 lg:order-2 flex flex-nowrap sm:flex-wrap items-center gap-1 sm:gap-2 w-full lg:w-auto max-w-full overflow-x-auto sm:overflow-visible pb-0.5 sm:pb-0" aria-label="Primary sections">
        <button type="button" onClick={() => props.onSelectTab('simulator')} class={navTabClass('simulator')}>
          <Play class="w-3.5 h-3.5" />
          <span>Simulator</span>
        </button>
        <button type="button" onClick={() => props.onSelectTab('code')} class={navTabClass('code')}>
          <FileCode class="w-3.5 h-3.5" />
          <span>Userscript</span>
        </button>
        <button type="button" onClick={() => props.onSelectTab('tests')} class={navTabClass('tests')}>
          <Terminal class="w-3.5 h-3.5" />
          <span>Tests</span>
        </button>
        <button type="button" onClick={() => props.onSelectTab('docs')} class={navTabClass('docs')}>
          <Info class="w-3.5 h-3.5" />
          <span>Architecture</span>
        </button>
        <button
          type="button"
          onClick={() => props.onOpenHistory()}
          class="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full text-xs font-medium transition-colors flex items-center gap-1.5 text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] whitespace-nowrap shrink-0 cursor-pointer"
          title="Browse previous summaries (History)"
        >
          <Clock class="w-3.5 h-3.5" />
          <span>History ({props.closedSummariesCount})</span>
        </button>
      </nav>

      <div class="order-2 lg:order-3 flex items-center gap-2 shrink-0">
        {props.onToggleChatDrawer && (
          <button
            type="button"
            data-testid="toggle-ai-chat-btn"
            aria-label="Toggle Gemini AI Chat Drawer"
            aria-expanded={Boolean(props.chatDrawerOpen)}
            onClick={() => props.onToggleChatDrawer?.()}
            class={`flex items-center gap-1.5 px-3 py-1.5 sm:py-2 text-xs font-medium rounded-full border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              props.chatDrawerOpen
                ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40 font-semibold'
                : 'bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border-[var(--md-sys-color-outline-variant)]'
            }`}
            title="Toggle Gemini Helium AI Chat Drawer (Alt+Shift+C)"
          >
            <MessageSquare class="w-3.5 h-3.5" />
            <span class="hidden sm:inline">AI Chat</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => props.onCopyUserscript()}
          class="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold rounded-full bg-[var(--md-sys-color-primary)] hover:opacity-90 text-[var(--md-sys-color-on-primary)] transition-opacity shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
        >
          {props.copied ? <Check class="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Copy class="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
          <span class="hidden sm:inline">{props.copied ? 'Copied!' : 'Copy Userscript'}</span>
          <span class="sm:hidden">{props.copied ? 'Copied!' : 'Copy'}</span>
        </button>
      </div>
    </header>
  );
}
