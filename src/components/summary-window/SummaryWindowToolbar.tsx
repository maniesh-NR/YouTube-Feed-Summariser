import { type Component } from 'solid-js';
import {
  FREE_TEXT_MODELS,
  SUMMARY_PERSONA_PRESETS,
  normalizeSummaryPersona,
  type AdaptiveWindowFlags,
  type CustomVoiceProfile,
  type EffectiveTheme,
  type SummaryPersona
} from '../../utils/userscript-helpers';
import { TtsControlBar } from '../TtsControlBar';

export interface SummaryWindowToolbarProps {
  videoId: string;
  adaptive: AdaptiveWindowFlags;
  winMode: 'summary' | 'transcript' | 'podcast';
  winSource: 'video' | 'text';
  selectedModel: string;
  persona: SummaryPersona;
  personaDescription: string;
  showOptionsRow: boolean;
  simAskFailure: boolean;
  transcriptMode: 'fast' | 'deep';
  hasPodcastEpisode: boolean;
  contentText: string;
  tts: { status: 'idle' | 'playing' | 'paused'; rate: number };
  currentVol: number;
  currentPitch: number;
  skipSilence: boolean;
  selectedVoice: string;
  browserVoices: SpeechSynthesisVoice[];
  customVoiceProfiles: CustomVoiceProfile[];
  preferredLanguage: string;
  ttsModel: string;
  activeTtsTs: string | null;
  effectiveTheme: EffectiveTheme;
  onChangeWinMode: (mode: 'summary' | 'transcript' | 'podcast') => void;
  onChangeWinSource: (source: 'video' | 'text') => void;
  onSelectModel: (model: string) => void;
  onSelectPersona: (persona: SummaryPersona) => void;
  onToggleCompactOptions: () => void;
  onToggleSimAskFailure: (val: boolean) => void;
  onSetTranscriptMode: (mode: 'fast' | 'deep') => void;
  onGeneratePodcast: () => void;
  onRegenerate: () => void;
  onSelectVoice: (voice: string) => void;
  onToggleTts: (contentText: string) => void;
  onRewindTts: (contentText: string) => void;
  onSkipTts: (contentText: string) => void;
  onStopTts: () => void;
  onSetTtsRate: (rate: number) => void;
  onCycleTtsRate: (contentText: string) => void;
  onSetTtsVolume: (vol: number) => void;
  onSetTtsPitch: (pitch: number) => void;
  onToggleSkipSilence: (contentText: string) => void;
}

export const SummaryWindowToolbar: Component<SummaryWindowToolbarProps> = (props) => {
  return (
    <div
      class={`${
        props.adaptive.isCompact
          ? 'px-3 py-2 gap-1.5'
          : props.adaptive.isShort
          ? 'px-4 py-2 gap-2'
          : 'px-6 py-3 gap-2.5'
      } ${
        props.adaptive.isShort ? 'max-h-[45%] overflow-y-auto overflow-x-hidden' : ''
      } border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex items-center flex-wrap text-xs min-w-0 max-w-full flex-shrink-0 yt-win-toolbar`}
    >
      <div class="flex rounded-full bg-[var(--md-sys-color-surface-container-high)] p-0.5 border border-[var(--md-sys-color-outline-variant)]">
        <button
          type="button"
          data-mode="summary"
          onClick={() => props.onChangeWinMode('summary')}
          class={`px-3 py-1 rounded-full font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
            props.winMode === 'summary'
              ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-semibold shadow-xs'
              : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
          }`}
        >
          Summarize
        </button>
        <button
          type="button"
          data-mode="transcript"
          onClick={() => props.onChangeWinMode('transcript')}
          class={`px-3 py-1 rounded-full font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
            props.winMode === 'transcript'
              ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-semibold shadow-xs'
              : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
          }`}
        >
          Transcribe
        </button>
        <button
          type="button"
          data-mode="podcast"
          onClick={() => props.onChangeWinMode('podcast')}
          class={`px-3 py-1 rounded-full font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 yt-podcast-mode-btn ${
            props.winMode === 'podcast'
              ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-semibold shadow-xs active'
              : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
          }`}
        >
          Podcast
        </button>
      </div>

      <div class="flex rounded-full bg-[var(--md-sys-color-surface-container-high)] p-0.5 border border-[var(--md-sys-color-outline-variant)]">
        <button
          type="button"
          onClick={() => props.onChangeWinSource('video')}
          class={`px-3 py-1 rounded-full font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
            props.winSource === 'video'
              ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-semibold shadow-xs'
              : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
          }`}
        >
          Video
        </button>
        <button
          type="button"
          onClick={() => props.onChangeWinSource('text')}
          class={`px-2.5 py-1 rounded-full font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
            props.winSource === 'text'
              ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-semibold shadow-xs'
              : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
          }`}
        >
          Transcript
        </button>
      </div>

      <select
        aria-label="Gemini Model Selector"
        class="m3-select bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-3 py-1 text-xs focus:outline-none cursor-pointer max-w-full min-w-0"
        value={props.selectedModel}
        onChange={(e) => props.onSelectModel(e.currentTarget.value)}
      >
        <option
          value="Ask"
          class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
        >
          YouTube Ask (Gemini in the page) — Free, no API limit
        </option>
        <optgroup
          label="Free Gemini &amp; Gemma models"
          class="bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-primary)] font-semibold"
        >
          {FREE_TEXT_MODELS.map((m) => (
            <option
              value={m}
              class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
            >
              {m === 'gemini-3.8-flash' ? `${m} (Recommended)` : m}
            </option>
          ))}
        </optgroup>
      </select>

      {/* FEAT-03 Persona Preset Selector */}
      <select
        aria-label="Summary Persona"
        class="m3-select bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-3 py-1 text-xs focus:outline-none cursor-pointer max-w-full min-w-0 yt-persona-select"
        value={props.persona}
        onChange={(e) => props.onSelectPersona(normalizeSummaryPersona(e.currentTarget.value))}
        title={`Summary Persona: ${props.personaDescription}`}
      >
        {(Object.keys(SUMMARY_PERSONA_PRESETS) as SummaryPersona[]).map((key) => (
          <option
            value={key}
            class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
          >
            {SUMMARY_PERSONA_PRESETS[key].label}
          </option>
        ))}
      </select>

      {props.adaptive.collapseOptionsRow && (
        <button
          type="button"
          onClick={props.onToggleCompactOptions}
          class="px-3 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] text-xs font-medium yt-compact-options-btn cursor-pointer whitespace-nowrap shrink-0"
        >
          {props.showOptionsRow ? 'Options ▴' : 'Options ▾'}
        </button>
      )}

      {props.selectedModel === 'Ask' && props.showOptionsRow && (
        <label
          class="flex items-center gap-1.5 text-[11px] text-[var(--md-sys-color-on-warning-container)] bg-[var(--md-sys-color-warning-container)] border border-[var(--md-sys-color-warning)]/40 px-2.5 py-1 rounded-full cursor-pointer"
          title="Simulate YouTube Ask failing so Regenerate automatically falls back to the next model on the ladder"
        >
          <input
            type="checkbox"
            checked={props.simAskFailure}
            onChange={(e) => props.onToggleSimAskFailure(e.currentTarget.checked)}
            class="accent-[var(--md-sys-color-warning)] cursor-pointer"
          />
          <span>Simulate Ask failure</span>
        </label>
      )}

      {props.showOptionsRow && (
        <>
          <select
            aria-label="API Key Selector"
            class="m3-select bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2.5 py-1 text-xs focus:outline-none cursor-pointer max-w-[160px]"
            value="key1"
          >
            <option
              value="key1"
              class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
            >
              Primary Key (&hellip;9a2f)
            </option>
            <option
              value="key2"
              class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
            >
              Backup Pro (&hellip;4b1c)
            </option>
            <option
              value="manage"
              class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
            >
              Add / manage keys&hellip;
            </option>
          </select>

          <div
            class="flex items-center gap-1.5 bg-[var(--md-sys-color-surface-container-low)] px-2 py-0.5 rounded-full border border-[var(--md-sys-color-outline-variant)] yt-transcript-processing-panel"
            title="Transcript Processing: Choose between Fast (Concise executive brief) and Deep (Detailed exhaustive breakdown)"
          >
            {!props.adaptive.isCompact && (
              <span class="text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] pl-1 yt-tp-label">
                Processing:
              </span>
            )}
            <div class="inline-flex rounded-full bg-[var(--md-sys-color-surface-container-high)] p-0.5 border border-[var(--md-sys-color-outline-variant)]">
              <button
                type="button"
                onClick={() => props.onSetTranscriptMode('fast')}
                class={`px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-all yt-tp-btn yt-tp-fast-btn cursor-pointer ${
                  props.transcriptMode === 'fast'
                    ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-bold shadow-xs active'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                }`}
                title="Fast (Concise): Rapid executive takeaways (< 2 min read)"
              >
                Fast
              </button>
              <button
                type="button"
                onClick={() => props.onSetTranscriptMode('deep')}
                class={`px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-all yt-tp-btn yt-tp-deep-btn cursor-pointer ${
                  props.transcriptMode === 'deep'
                    ? 'bg-[var(--md-sys-color-tertiary)] text-[var(--md-sys-color-on-primary)] font-bold shadow-xs active'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                }`}
                title="Deep (Detailed): Exhaustive chronological analysis"
              >
                Deep
              </button>
            </div>
          </div>
        </>
      )}

      <div class="ml-auto flex items-center gap-2">
        <button
          type="button"
          onClick={props.winMode === 'podcast' ? props.onGeneratePodcast : props.onRegenerate}
          class="px-3.5 py-1.5 rounded-full bg-[var(--md-sys-color-primary)] hover:opacity-90 text-[var(--md-sys-color-on-primary)] font-semibold text-xs cursor-pointer transition-opacity whitespace-nowrap shrink-0"
        >
          {props.winMode === 'podcast'
            ? props.hasPodcastEpisode
              ? 'Regenerate Podcast'
              : 'Generate Podcast'
            : 'Regenerate'}
        </button>
      </div>

      {props.winMode !== 'podcast' && (
        <div class="w-full min-w-0 max-w-full">
          <TtsControlBar
            videoId={props.videoId}
            mode={props.winMode}
            contentText={props.contentText}
            tts={props.tts}
            currentVol={props.currentVol}
            currentPitch={props.currentPitch}
            skipSilence={props.skipSilence}
            selectedVoice={props.selectedVoice}
            browserVoices={props.browserVoices}
            customVoiceProfiles={props.customVoiceProfiles}
            preferredLanguage={props.preferredLanguage}
            ttsModel={props.ttsModel}
            activeTtsTs={props.activeTtsTs}
            adaptive={props.adaptive}
            effectiveTheme={props.effectiveTheme}
            onSelectVoice={props.onSelectVoice}
            onToggleTts={() => props.onToggleTts(props.contentText)}
            onRewindTts={() => props.onRewindTts(props.contentText)}
            onSkipTts={() => props.onSkipTts(props.contentText)}
            onStopTts={props.onStopTts}
            onSetRate={props.onSetTtsRate}
            onCycleRate={() => props.onCycleTtsRate(props.contentText)}
            onSetVolume={props.onSetTtsVolume}
            onSetPitch={props.onSetTtsPitch}
            onToggleSkipSilence={() => props.onToggleSkipSilence(props.contentText)}
          />
        </div>
      )}
    </div>
  );
};
