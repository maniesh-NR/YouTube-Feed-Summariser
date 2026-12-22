import { For, Match, Show, Switch, createMemo, type Component } from 'solid-js';
import {
  Play,
  Pause,
  Square,
  Volume2,
  RotateCcw,
  RotateCw,
  Music,
  FastForward
} from 'lucide-solid';
import { TtsWaveformVisualizer } from './TtsWaveformVisualizer';
import {
  getGranularTtsRates,
  rankBrowserSpeechVoices,
  type AdaptiveWindowFlags,
  type CustomVoiceProfile,
  type EffectiveTheme
} from '../utils/userscript-helpers';

interface TtsControlBarProps {
  videoId: string;
  mode: 'summary' | 'transcript' | 'podcast';
  contentText: string;
  tts: { status: 'idle' | 'playing' | 'paused'; rate: number };
  currentVol: number;
  currentPitch: number;
  skipSilence: boolean;
  selectedVoice: string;
  browserVoices: SpeechSynthesisVoice[];
  customVoiceProfiles?: CustomVoiceProfile[];
  preferredLanguage?: string;
  ttsModel?: string;
  activeTtsTs: string | null;
  adaptive: AdaptiveWindowFlags;
  effectiveTheme?: EffectiveTheme;
  onSelectVoice: (voice: string) => void;
  onToggleTts: () => void;
  onRewindTts: () => void;
  onSkipTts: () => void;
  onStopTts: () => void;
  onSetRate: (rate: number) => void;
  onCycleRate: () => void;
  onSetVolume: (vol: number) => void;
  onSetPitch: (pitch: number) => void;
  onToggleSkipSilence: () => void;
}

export const TtsControlBar: Component<TtsControlBarProps> = (props) => {
  const customVoiceProfiles = () => props.customVoiceProfiles ?? [];
  const preferredLanguage = () => props.preferredLanguage ?? 'en';
  const ttsModel = () => props.ttsModel ?? 'gemini-3.8-flash-tts';
  const effectiveTheme = (): EffectiveTheme => props.effectiveTheme ?? 'light';
  const isPlaying = () => props.tts.status === 'playing';
  const isPaused = () => props.tts.status === 'paused';
  const granularRates = getGranularTtsRates();
  const rankedBrowserVoices = createMemo(() =>
    rankBrowserSpeechVoices(props.browserVoices, preferredLanguage())
  );

  return (
    <div
      data-compact-tts={props.adaptive.compactTtsBar ? 'true' : 'false'}
      class={`flex flex-wrap items-center bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] max-w-full min-w-0 box-border yt-tts-control-bar ${
        props.adaptive.isCompact
          ? 'gap-x-1 gap-y-1 p-1 px-1.5 rounded-2xl'
          : props.adaptive.compactTtsBar
          ? 'gap-x-1.5 gap-y-1 p-1.5 px-2 rounded-2xl'
          : 'gap-x-1.5 gap-y-1 p-1.5 px-2.5 rounded-full'
      }`}
    >
      {/* Voice Selector */}
      <select
        aria-label="Speech Voice"
        value={props.selectedVoice}
        onChange={(e) => props.onSelectVoice(e.currentTarget.value)}
        class={`m3-select bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2.5 py-0.5 text-[11px] focus:outline-none cursor-pointer truncate min-w-0 max-w-full yt-tts-voice-select ${
          props.adaptive.isCompact ? 'flex-1 basis-[110px]' : 'max-w-[165px] flex-shrink'
        }`}
        title={`Select TTS Voice (Natural AI model: ${ttsModel()}, Voice Design Studio, or Ranked Browser Voice)`}
      >
        <optgroup label={`Gemini Natural Voices (${ttsModel()})`}>
          <option value="ai:Kore">Kore (Warm)</option>
          <option value="ai:Puck">Puck (Narrator)</option>
          <option value="ai:Zephyr">Zephyr (Bright)</option>
          <option value="ai:Fenrir">Fenrir (Deep)</option>
          <option value="ai:Charon">Charon (Calm)</option>
        </optgroup>
        <Show when={customVoiceProfiles().length > 0}>
          <optgroup label="Voice Design Studio">
            <For each={customVoiceProfiles()}>
              {(vp) => (
                <option value={vp.id}>
                  {vp.name} ({vp.baseVoiceName})
                </option>
              )}
            </For>
          </optgroup>
        </Show>
        <optgroup label="Browser Voices (Ranked)">
          <Show
            when={rankedBrowserVoices().length > 0}
            fallback={<option value="browser:default">System Voice</option>}
          >
            <For each={rankedBrowserVoices()}>
              {(v) => <option value={v.voiceURI}>{v.name.slice(0, 22)}</option>}
            </For>
          </Show>
        </optgroup>
      </select>

      <button
        type="button"
        onClick={() => props.onToggleTts()}
        class={`flex items-center gap-1 rounded-full text-xs font-medium transition-all flex-shrink-0 whitespace-nowrap cursor-pointer ${
          props.adaptive.isCompact ? 'px-2 py-0.5' : 'px-3 py-1 gap-1.5'
        } ${
          isPlaying()
            ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold shadow-xs'
            : isPaused()
            ? 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] border border-[var(--md-sys-color-warning)]/40'
            : 'text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)]'
        }`}
        title={
          isPlaying()
            ? 'Pause speech'
            : isPaused()
            ? 'Resume speech'
            : `Listen using ${ttsModel()} / ranked browser voice`
        }
      >
        <Switch fallback={<Volume2 class="w-3.5 h-3.5" />}>
          <Match when={isPlaying()}>
            <Pause class="w-3.5 h-3.5 fill-current" />
          </Match>
          <Match when={isPaused()}>
            <Play class="w-3.5 h-3.5 fill-current" />
          </Match>
        </Switch>
        <span>{isPlaying() ? 'Pause' : isPaused() ? 'Resume' : 'Listen'}</span>
      </button>

      <button
        type="button"
        onClick={() => props.onRewindTts()}
        disabled={props.tts.status === 'idle'}
        aria-label="Rewind 5 seconds"
        class={`flex items-center gap-0.5 rounded-full text-xs text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] disabled:opacity-30 disabled:hover:bg-transparent transition-all flex-shrink-0 whitespace-nowrap yt-tts-rewind-btn cursor-pointer ${
          props.adaptive.isCompact ? 'px-1.5 py-0.5' : 'px-2 py-1'
        }`}
        title="Rewind 5s (Left Arrow or J)"
      >
        <RotateCcw class="w-3 h-3" />
        <span class={props.adaptive.isCompact ? 'hidden' : 'text-[10px] font-mono tabular-nums'}>
          5s
        </span>
      </button>

      <button
        type="button"
        onClick={() => props.onSkipTts()}
        disabled={props.tts.status === 'idle'}
        aria-label="Skip forward 5 seconds"
        class={`flex items-center gap-0.5 rounded-full text-xs text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] disabled:opacity-30 disabled:hover:bg-transparent transition-all flex-shrink-0 whitespace-nowrap yt-tts-skip-btn cursor-pointer ${
          props.adaptive.isCompact ? 'px-1.5 py-0.5' : 'px-2 py-1'
        }`}
        title="Skip 5s (Right Arrow or L)"
      >
        <RotateCw class="w-3 h-3" />
        <span class={props.adaptive.isCompact ? 'hidden' : 'text-[10px] font-mono tabular-nums'}>
          5s
        </span>
      </button>

      <button
        type="button"
        onClick={() => props.onStopTts()}
        disabled={props.tts.status === 'idle'}
        class="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] disabled:opacity-30 disabled:hover:bg-transparent flex-shrink-0 cursor-pointer"
        title="Stop speech"
        aria-label="Stop speech"
      >
        <Square class="w-3.5 h-3.5 fill-current" />
      </button>

      <TtsWaveformVisualizer
        isPlaying={isPlaying()}
        volume={props.currentVol}
        pitch={props.currentPitch}
        rate={props.tts.rate}
        compact={props.adaptive.isCompact}
        effectiveTheme={effectiveTheme()}
      />

      {/* Playback Speed Controls */}
      <div
        class={`flex flex-wrap items-center gap-1.5 px-1.5 max-w-full min-w-0 ${
          props.adaptive.compactTtsBar
            ? ''
            : 'border-l border-[var(--md-sys-color-outline-variant)] ml-0.5'
        } yt-tts-speed-wrap`}
      >
        <button
          type="button"
          onClick={() => props.onCycleRate()}
          class="px-2 py-0.5 text-[10px] font-mono tabular-nums font-semibold rounded-full transition-all flex items-center gap-1.5 bg-[var(--md-sys-color-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] flex-shrink-0 whitespace-nowrap yt-tts-speed-btn cursor-pointer"
          title={`Playback speed: ${props.tts.rate}x (click to cycle 0.25x steps)`}
        >
          <span
            class={`w-1.5 h-1.5 rounded-full yt-tts-speed-indicator ${
              Math.abs(props.tts.rate - 1.0) < 0.01
                ? 'bg-[var(--md-sys-color-primary)]'
                : props.tts.rate > 1.0
                ? 'bg-amber-500'
                : 'bg-[var(--md-sys-color-tertiary)]'
            }`}
          />
          <span class="font-bold text-[var(--md-sys-color-primary)] yt-tts-speed-text">
            {props.tts.rate}x
          </span>
        </button>
        <div
          class={`items-center gap-0.5 yt-tts-speed-btns ${
            props.adaptive.isCompact ? 'hidden' : 'inline-flex flex-wrap max-w-full min-w-0'
          }`}
        >
          <For each={granularRates}>
            {(r) => (
              <button
                type="button"
                onClick={() => props.onSetRate(r)}
                class={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums font-semibold rounded-full transition-all whitespace-nowrap flex-shrink-0 yt-tts-rate-pill yt-tts-rate-btn cursor-pointer ${
                  Math.abs(props.tts.rate - r) < 0.01
                    ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-bold active'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)]'
                }`}
                title={`Set speed to ${r}x`}
                data-rate={String(r)}
              >
                {r}x
              </button>
            )}
          </For>
        </div>
        <div class="flex items-center gap-1 pl-1 border-l border-[var(--md-sys-color-outline-variant)] min-w-0 max-w-full yt-tts-slider-row">
          <input
            type="range"
            min="0.5"
            max="2"
            step="0.05"
            aria-label="Speech playback speed"
            value={props.tts.rate}
            onInput={(e) => props.onSetRate(parseFloat(e.currentTarget.value))}
            class={`${
              props.adaptive.isCompact ? 'w-10' : 'w-12'
            } h-1 bg-[var(--md-sys-color-outline-variant)] rounded-lg appearance-none cursor-pointer accent-[var(--md-sys-color-primary)] yt-tts-speed-slider`}
            title={`Playback speed: ${props.tts.rate}x`}
          />
          <span class="text-[10px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)] min-w-[24px] text-right yt-tts-speed-label">
            {props.tts.rate}x
          </span>
        </div>
      </div>

      {/* Volume Control Slider */}
      <div
        class={`flex items-center gap-1.5 px-1.5 min-w-0 max-w-full yt-tts-volume-wrap ${
          props.adaptive.compactTtsBar
            ? ''
            : 'border-l border-[var(--md-sys-color-outline-variant)] ml-0.5'
        }`}
        title={`Speech volume: ${Math.round(props.currentVol * 100)}%`}
      >
        <Volume2 class="w-3 h-3 text-[var(--md-sys-color-on-surface-variant)] flex-shrink-0" />
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          aria-label="Speech volume"
          value={props.currentVol}
          onInput={(e) => props.onSetVolume(parseFloat(e.currentTarget.value))}
          class={`${
            props.adaptive.isCompact ? 'w-10' : props.adaptive.compactTtsBar ? 'w-12' : 'w-14'
          } h-1 bg-[var(--md-sys-color-outline-variant)] rounded-lg appearance-none cursor-pointer accent-[var(--md-sys-color-primary)] yt-tts-volume-slider`}
          title={`Speech volume: ${Math.round(props.currentVol * 100)}%`}
        />
        <span class="text-[10px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)] min-w-[28px] text-right yt-tts-volume-label">
          {Math.round(props.currentVol * 100)}%
        </span>
      </div>

      {/* Pitch Control Slider */}
      <div
        class={`flex items-center gap-1.5 px-1.5 min-w-0 max-w-full yt-tts-pitch-wrap ${
          props.adaptive.compactTtsBar
            ? ''
            : 'border-l border-[var(--md-sys-color-outline-variant)] ml-0.5'
        }`}
        title={`Voice pitch: ${props.currentPitch}x`}
      >
        <Music class="w-3 h-3 text-[var(--md-sys-color-tertiary)] flex-shrink-0 yt-tts-pitch-icon" />
        <input
          type="range"
          min="0.5"
          max="2"
          step="0.05"
          aria-label="Speech voice pitch"
          value={props.currentPitch}
          onInput={(e) => props.onSetPitch(parseFloat(e.currentTarget.value))}
          class={`${
            props.adaptive.isCompact ? 'w-10' : props.adaptive.compactTtsBar ? 'w-12' : 'w-14'
          } h-1 bg-[var(--md-sys-color-outline-variant)] rounded-lg appearance-none cursor-pointer accent-[var(--md-sys-color-tertiary)] yt-tts-pitch-slider`}
          title={`Voice pitch: ${props.currentPitch}x`}
        />
        <span class="text-[10px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)] min-w-[24px] text-right yt-tts-pitch-label">
          {props.currentPitch}x
        </span>
      </div>

      {/* Skip Silence Toggle */}
      <button
        type="button"
        onClick={() => props.onToggleSkipSilence()}
        aria-label={`Skip Silence: ${props.skipSilence ? 'ON' : 'OFF'}`}
        class={`flex items-center gap-1 py-0.5 rounded-full text-xs font-medium transition-all border flex-shrink-0 whitespace-nowrap yt-tts-btn yt-tts-skip-silence-btn cursor-pointer ${
          props.adaptive.isCompact ? 'px-2' : 'px-2.5'
        } ${
          props.skipSilence
            ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border-[var(--md-sys-color-primary)]/40 active'
            : 'text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
        }`}
        title={
          props.skipSilence
            ? 'Skip Silence: ON (Automatically detecting and skipping long pauses or gap segments in transcript)'
            : 'Skip Silence: OFF (Click to automatically detect and skip segments with long pauses)'
        }
      >
        <FastForward class="w-3 h-3 text-[var(--md-sys-color-primary)]" />
        <span
          class={`${
            props.adaptive.isCompact ? 'hidden' : 'text-[10px] font-medium'
          } yt-tts-skip-silence-label`}
        >
          Skip Silence
        </span>
      </button>

      <Show when={!props.adaptive.compactTtsBar}>
        <span
          class="text-[10px] text-[var(--md-sys-color-on-surface-variant)] px-2 py-0.5 cursor-help hover:text-[var(--md-sys-color-primary)] transition-colors ml-0.5 flex-shrink-0 whitespace-nowrap yt-tts-shortcuts-hint hidden sm:inline-flex items-center"
          title="Global TTS Shortcuts:
• Space or K: Play / Pause
• ← or J: Rewind 5s
• → or L: Skip 5s
• ↑ / ↓: Volume Up / Down"
        >
          Space · &larr; · &rarr;
        </span>
      </Show>

      <Show when={props.mode === 'transcript' && props.activeTtsTs && (isPlaying() || isPaused())}>
        <span
          class="text-[10px] text-[var(--md-sys-color-on-primary-container)] bg-[var(--md-sys-color-primary-container)] px-2 py-0.5 rounded-full flex items-center gap-1 font-mono tabular-nums yt-tts-speaking-pill"
          title={`Currently speaking line at timestamp ${props.activeTtsTs}`}
        >
          <Volume2 class="w-2.5 h-2.5" />
          <span>Speaking {props.activeTtsTs}</span>
        </span>
      </Show>
    </div>
  );
};
