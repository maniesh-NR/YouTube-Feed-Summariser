import { Volume2, Trash2 } from 'lucide-solid';
import {
  FREE_TRANSCRIBE_MODELS,
  FREE_TTS_MODELS,
  resolveVoiceInputCapability,
  type VoiceInputEngine
} from '../../utils/userscript-helpers';
import { AI_VOICE_OPTIONS, type TranscriptTtsTabSectionProps } from './types';

export function TranscriptTtsTabSection(props: TranscriptTtsTabSectionProps) {
  return (
    <section
      data-settings-cat="transcript_tts"
      class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-4 space-y-4 yt-settings-section-card"
    >
      <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-primary)] flex items-center gap-1.5">
        <Volume2 class="w-3.5 h-3.5" />
        <span>Transcription, Voice Input &amp; TTS</span>
      </h3>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <label class="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            data-setting="follow-along"
            checked={props.followAlong}
            onChange={props.onToggleFollowAlong}
            class="rounded accent-[var(--md-sys-color-primary)]"
          />
          <span>Follow-Along auto-scroll lock during playback</span>
        </label>

        <label class="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            data-setting="default-skip-silence"
            checked={props.defaultSkipSilence}
            onChange={(e) => props.onSetDefaultSkipSilence(e.currentTarget.checked)}
            class="rounded accent-[var(--md-sys-color-primary)]"
          />
          <span>Skip Silence &amp; non-speech cue brackets ([Music])</span>
        </label>

        <label class="flex items-center gap-2 cursor-pointer select-none sm:col-span-2">
          <input
            type="checkbox"
            data-setting="continue-audio-on-minimize-tts"
            aria-label="Continue TTS and podcast playback when window is minimized"
            checked={props.continueAudioOnMinimize}
            onChange={(e) => props.onSetContinueAudioOnMinimize?.(e.currentTarget.checked)}
            class="rounded accent-[var(--md-sys-color-primary)] yt-continue-audio-minimize-checkbox"
          />
          <span class="font-medium text-[var(--md-sys-color-on-surface)]">
            Continue Podcast / TTS playback when window is minimized
          </span>
        </label>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Voice Question Input Engine</span>
          <select
            aria-label="Voice Question Input Engine"
            data-setting="voice-input-engine"
            value={props.voiceInputEngine}
            onChange={(e) => props.onSetVoiceInputEngine(e.currentTarget.value as VoiceInputEngine)}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)]"
          >
            <option value="browser">Browser Web Speech Recognition</option>
            <option value="gemini">Gemini Audio Transcribe (Not yet implemented)</option>
          </select>
          {(() => {
            const hasSpeechRec =
              typeof window !== 'undefined' &&
              Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
            const cap = resolveVoiceInputCapability({
              engine: props.voiceInputEngine,
              hasSpeechRecognition: hasSpeechRec
            });
            return (
              <span
                data-testid="voice-input-capability-note"
                data-voice-reason={cap.reason}
                class={`text-[11px] leading-snug ${
                  cap.available
                    ? 'text-[var(--md-sys-color-on-surface-variant)]'
                    : 'text-[var(--md-sys-color-error)]'
                }`}
              >
                {cap.available
                  ? 'Browser Web Speech Recognition ready.'
                  : cap.message}
              </span>
            );
          })()}
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Default Transcribe Model (Free)</span>
          <select
            aria-label="Default Transcribe Model"
            data-setting="default-transcribe-model"
            value={(props.transcribeModel ?? FREE_TRANSCRIBE_MODELS[0])}
            onChange={(e) => props.onSetTranscribeModel?.(e.currentTarget.value)}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)]"
          >
            {FREE_TRANSCRIBE_MODELS.map((m) => (
              <option value={m}>
                {m === 'gemini-3.5-live-translate-preview' ? `${m} (Translated)` : m}
              </option>
            ))}
          </select>
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Natural AI TTS Model (Free)</span>
          <select
            aria-label="Natural AI TTS Model"
            data-setting="default-tts-model"
            value={(props.selectedTtsModel ?? FREE_TTS_MODELS[0])}
            onChange={(e) => props.onSetSelectedTtsModel?.(e.currentTarget.value)}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)]"
          >
            {FREE_TTS_MODELS.map((m) => (
              <option value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
        <label class="flex items-center gap-2 text-xs cursor-pointer select-none">
          <input
            type="checkbox"
            data-setting="default-translated-transcript"
            checked={(props.translatedTranscriptEnabled ?? false)}
            onChange={(e) => props.onSetTranslatedTranscriptEnabled?.(e.currentTarget.checked)}
            class="rounded accent-[var(--md-sys-color-primary)]"
          />
          <span class="text-[var(--md-sys-color-on-surface)] font-medium">
            Enable Translated Transcript via gemini-3.5-live-translate-preview
          </span>
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Default TTS Voice</span>
          <select
            aria-label="Default TTS Voice"
            data-setting="default-tts-voice"
            value={props.defaultTtsVoice}
            onChange={(e) => props.onSetDefaultTtsVoice(e.currentTarget.value)}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)]"
          >
            <optgroup label="Gemini Natural Voices">
              {AI_VOICE_OPTIONS.map((v) => (
                <option value={v.id}>
                  {v.name}
                </option>
              ))}
            </optgroup>
            {(props.customVoiceProfiles ?? []).length > 0 && (
              <optgroup label="Voice Design Studio">
                {(props.customVoiceProfiles ?? []).map((vp) => (
                  <option value={vp.id}>
                    {vp.name} ({vp.baseVoiceName})
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Browser Voices (Ranked)">
              {props.rankedBrowserVoices.slice(0, 12).map((bv) => (
                <option value={bv.voiceURI}>
                  {bv.name} ({bv.lang})
                </option>
              ))}
            </optgroup>
          </select>
        </label>
      </div>

      {/* Voice Design Studio */}
      <div
        data-testid="voice-design-studio"
        class="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl p-3 space-y-2.5 text-xs"
      >
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span class="font-semibold text-[var(--md-sys-color-on-surface)]">
            Voice Design Studio (Custom Gemini Voice Profiles)
          </span>
          <span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
            Guides natural narration delivery via SpeechMetadata
          </span>
        </div>
        {(props.customVoiceProfiles ?? []).length > 0 && (
          <div class="space-y-1.5">
            {(props.customVoiceProfiles ?? []).map((vp) => (
              <div
                class="flex items-center justify-between gap-2 bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2.5 py-1.5"
              >
                <div class="min-w-0">
                  <span class="font-semibold text-[var(--md-sys-color-on-surface)]">{vp.name}</span>{' '}
                  <span class="text-[11px] font-mono text-[var(--md-sys-color-primary)]">
                    ({vp.baseVoiceName})
                  </span>
                  <div class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] truncate">
                    {vp.stylePrompt}
                  </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => props.onSetDefaultTtsVoice(vp.id)}
                    class={`px-2 py-0.5 rounded-full border text-[11px] cursor-pointer ${
                      props.defaultTtsVoice === vp.id
                        ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] border-[var(--md-sys-color-primary)] font-semibold'
                        : 'border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)]'
                    }`}
                  >
                    {props.defaultTtsVoice === vp.id ? 'Active' : 'Use'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete voice profile ${vp.name}`}
                    onClick={() => props.onDeleteCustomVoiceProfile?.(vp.id)}
                    class="p-1 text-[var(--md-sys-color-error)] hover:opacity-80 cursor-pointer"
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            value={props.newVoiceName}
            onInput={(e) => props.setNewVoiceName(e.currentTarget.value)}
            placeholder="Profile name (e.g. Warm Documentary)"
            aria-label="Custom voice profile name"
            data-setting="voice-design-name"
            class="sm:col-span-3 bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          />
          <select
            value={props.newVoiceBase}
            onChange={(e) => props.setNewVoiceBase(e.currentTarget.value)}
            aria-label="Custom voice base timbre"
            data-setting="voice-design-base"
            class="sm:col-span-2 m3-select bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2 py-1.5 text-xs"
          >
            {['Kore', 'Puck', 'Zephyr', 'Fenrir', 'Charon'].map((b) => (
              <option value={b}>
                {b}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={props.newVoiceStylePrompt}
            onInput={(e) => props.setNewVoiceStylePrompt(e.currentTarget.value)}
            placeholder="Style prompt (e.g. Warm calm documentary narrator, clear pacing)"
            aria-label="Custom voice style prompt"
            data-setting="voice-design-prompt"
            class="sm:col-span-5 bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          />
          <button
            type="button"
            data-setting="voice-design-add-btn"
            onClick={() => {
              const n = props.newVoiceName.trim();
              const p = props.newVoiceStylePrompt.trim();
              if (!n || !p) return;
              props.onAddCustomVoiceProfile?.({ name: n, baseVoiceName: props.newVoiceBase, stylePrompt: p });
              props.setNewVoiceName('');
              props.setNewVoiceStylePrompt('');
            }}
            class="sm:col-span-2 px-3 py-1.5 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold hover:opacity-90 cursor-pointer"
          >
            Save Voice
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium flex items-center justify-between">
            <span>Default TTS Speed</span>
            <span class="font-mono tabular-nums text-[var(--md-sys-color-primary)] font-semibold">
              {props.defaultTtsRate.toFixed(2)}x
            </span>
          </span>
          <input
            type="range"
            aria-label="Default TTS Speed"
            data-setting="default-tts-rate"
            min={0.5}
            max={2.0}
            step={0.1}
            value={props.defaultTtsRate}
            onInput={(e) => props.onSetDefaultTtsRate(Number(e.currentTarget.value))}
            class="accent-[var(--md-sys-color-primary)] cursor-pointer mt-1"
          />
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium flex items-center justify-between">
            <span>Default TTS Pitch</span>
            <span class="font-mono tabular-nums text-[var(--md-sys-color-primary)] font-semibold">
              {props.defaultTtsPitch.toFixed(2)}x
            </span>
          </span>
          <input
            type="range"
            aria-label="Default TTS Pitch"
            data-setting="default-tts-pitch"
            min={0.5}
            max={2.0}
            step={0.05}
            value={props.defaultTtsPitch}
            onInput={(e) => props.onSetDefaultTtsPitch(Number(e.currentTarget.value))}
            class="accent-[var(--md-sys-color-primary)] cursor-pointer mt-1"
          />
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium flex items-center justify-between">
            <span>Default TTS Volume</span>
            <span class="font-mono tabular-nums text-[var(--md-sys-color-primary)] font-semibold">
              {Math.round(props.defaultTtsVolume * 100)}%
            </span>
          </span>
          <input
            type="range"
            aria-label="Default TTS Volume"
            data-setting="default-tts-volume"
            min={0}
            max={1}
            step={0.05}
            value={props.defaultTtsVolume}
            onInput={(e) => props.onSetDefaultTtsVolume(Number(e.currentTarget.value))}
            class="accent-[var(--md-sys-color-primary)] cursor-pointer mt-1"
          />
        </label>
      </div>
    </section>
  );
}
