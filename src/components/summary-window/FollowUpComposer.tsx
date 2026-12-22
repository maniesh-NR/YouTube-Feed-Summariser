import { type Component } from 'solid-js';
import {
  AlertTriangle,
  Clock,
  Globe,
  MapPin,
  Mic,
  MicOff,
  Radio,
  RotateCcw,
  Send
} from 'lucide-solid';
import { FREE_LIVE_MODELS, FREE_TEXT_MODELS } from '../../utils/userscript-helpers';
import type { FollowUpSimulatedErrorKind } from '../SimulatorTypes';

interface VoiceCapabilityState {
  available: boolean;
  reason: string;
  buttonTitle: string;
}

export interface FollowUpComposerProps {
  isCompact: boolean;
  followUpFallbackNote: string | null;
  followUpErrorState: { kind: string; message: string; model: string } | null;
  followUpMode: 'standard' | 'live';
  liveSessionActive: boolean;
  simFollowUpUnavailable: boolean;
  simFollowUpErrorKind: FollowUpSimulatedErrorKind;
  composerText: string;
  composerModel: string;
  composerGSearch: boolean;
  composerGMaps: boolean;
  isRecordingVoice: boolean;
  isAnsweringFollowUp: boolean;
  voiceCapability: VoiceCapabilityState;
  onRetryFollowUpError?: () => void;
  onTryNextFollowUpModel?: () => void;
  onResetModelCooldowns?: () => void;
  onChangeFollowUpMode?: (mode: 'standard' | 'live') => void;
  onToggleLiveSession?: () => void;
  onToggleSimFollowUpUnavailable: (val: boolean) => void;
  onChangeSimFollowUpErrorKind?: (kind: FollowUpSimulatedErrorKind) => void;
  onToggleComposerGSearch: () => void;
  onToggleComposerGMaps: () => void;
  onChangeComposerText: (txt: string) => void;
  onSelectComposerModel: (m: string) => void;
  onToggleVoiceInput: () => void;
  onSendFollowUp: () => void;
}

export const FollowUpComposer: Component<FollowUpComposerProps> = (props) => {
  return (
    <div class="p-3 border-t border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] space-y-2 yt-composer-wrap">
      {props.followUpFallbackNote && (
        <div
          role="status"
          class="px-3 py-1.5 rounded-xl bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] border border-[var(--md-sys-color-warning)]/35 text-[11px] font-medium yt-followup-fallback-note"
        >
          {props.followUpFallbackNote}
        </div>
      )}

      {props.followUpErrorState && (
        <div
          role="alert"
          data-testid="followup-error-recovery"
          class="px-3 py-2 rounded-xl bg-[var(--md-sys-color-error-container)]/75 text-[var(--md-sys-color-on-error-container)] border border-[var(--md-sys-color-error)]/40 text-[11px] space-y-1.5 yt-followup-error-recovery"
        >
          <div class="flex items-center gap-1.5 font-semibold">
            <AlertTriangle class="w-3.5 h-3.5 shrink-0" />
            <span>
              {props.followUpErrorState.kind}: {props.followUpErrorState.message}
            </span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            {props.onRetryFollowUpError && (
              <button
                type="button"
                data-testid="followup-retry-btn"
                onClick={props.onRetryFollowUpError}
                class="px-2.5 py-0.5 rounded-full bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] font-medium hover:opacity-90 cursor-pointer"
              >
                Retry
              </button>
            )}
            {props.onTryNextFollowUpModel && (
              <button
                type="button"
                data-testid="followup-next-model-btn"
                onClick={props.onTryNextFollowUpModel}
                class="px-2.5 py-0.5 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold hover:opacity-90 cursor-pointer"
              >
                Try Next Free Model
              </button>
            )}
            {props.onResetModelCooldowns && (
              <button
                type="button"
                data-testid="followup-reset-cooldowns-btn"
                onClick={props.onResetModelCooldowns}
                class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)] font-medium hover:opacity-90 cursor-pointer"
              >
                <RotateCcw class="w-2.5 h-2.5" />
                <span>Reset Cooldowns</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Standard Q&A vs Real-Time Live Conversation + Error Simulation Row */}
      <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--md-sys-color-on-surface-variant)] px-1">
        <div class="flex items-center gap-2 flex-wrap">
          <div
            class="inline-flex rounded-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] p-0.5"
            role="group"
            aria-label="Follow-up conversation mode"
          >
            <button
              type="button"
              data-followup-mode="standard"
              aria-pressed={props.followUpMode === 'standard'}
              onClick={() => props.onChangeFollowUpMode?.('standard')}
              class={`px-2.5 py-0.5 rounded-full text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                props.followUpMode === 'standard'
                  ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-semibold'
                  : 'hover:text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              Standard Q&amp;A
            </button>
            <button
              type="button"
              data-followup-mode="live"
              aria-pressed={props.followUpMode === 'live'}
              onClick={() => props.onChangeFollowUpMode?.('live')}
              class={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                props.followUpMode === 'live'
                  ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold'
                  : 'hover:text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              <Radio class="w-3 h-3" />
              <span>Live Conversation</span>
            </button>
          </div>

          {props.followUpMode === 'live' && props.onToggleLiveSession && (
            <button
              type="button"
              data-testid="live-session-toggle-btn"
              onClick={props.onToggleLiveSession}
              class={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold cursor-pointer ${
                props.liveSessionActive
                  ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] border-[var(--md-sys-color-success)]/45'
                  : 'bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] border-[var(--md-sys-color-outline-variant)]'
              }`}
            >
              <span
                class={`w-1.5 h-1.5 rounded-full ${
                  props.liveSessionActive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              <span>{props.liveSessionActive ? 'Live Active · End Session' : 'Start Live Session'}</span>
            </button>
          )}
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <label class="flex items-center gap-1 cursor-pointer select-none">
            <input
              type="checkbox"
              data-testid="sim-followup-unavailable"
              checked={props.simFollowUpUnavailable}
              onChange={(e) => props.onToggleSimFollowUpUnavailable(e.currentTarget.checked)}
              class="rounded accent-[var(--md-sys-color-primary)]"
            />
            <span>Sim unavailable</span>
          </label>
          {props.onChangeSimFollowUpErrorKind && (
            <select
              aria-label="Simulate follow-up API error"
              data-testid="sim-followup-error-kind"
              value={props.simFollowUpErrorKind}
              onChange={(e) =>
                props.onChangeSimFollowUpErrorKind?.(e.currentTarget.value as FollowUpSimulatedErrorKind)
              }
              class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2 py-0.5 text-[10px] text-[var(--md-sys-color-on-surface)] cursor-pointer"
            >
              <option value="none">Fault: None</option>
              <option value="rate_limit">Fault: 429 Rate Limit</option>
              <option value="tool_limit">Fault: Search Tool Limit</option>
              <option value="quota_exhausted">Fault: Quota Exhausted</option>
            </select>
          )}
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[var(--md-sys-color-on-surface-variant)] px-1">
        <span class="text-[10px] opacity-80">
          {props.followUpMode === 'live'
            ? 'Real-time duplex session using gemini-3.8-live / extended-thinking'
            : 'Composer stays unlocked on errors so you can switch models immediately'}
        </span>
        <div class="flex items-center gap-2 flex-wrap">
          {Boolean(props.composerText.trim()) && (
            <span
              class="yt-composer-draft-badge inline-flex items-center gap-1 text-[10px] text-[var(--md-sys-color-on-warning-container)] bg-[var(--md-sys-color-warning-container)] border border-[var(--md-sys-color-warning)]/30 px-2 py-0.5 rounded-full font-medium"
              title="Unfinished question draft auto-saved to local storage"
            >
              <Clock class="w-2.5 h-2.5" />
              <span>Draft auto-saved</span>
            </span>
          )}
          <button
            type="button"
            onClick={props.onToggleComposerGSearch}
            title="Toggle Google Search Grounding tool"
            class={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] transition-colors cursor-pointer ${
              props.composerGSearch
                ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] border border-[var(--md-sys-color-success)]/40 font-medium'
                : 'hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border border-transparent'
            }`}
          >
            <Globe class="w-2.5 h-2.5" />
            <span>{props.isCompact ? 'Search' : 'Google Search'}</span>
          </button>
          <button
            type="button"
            onClick={props.onToggleComposerGMaps}
            title="Toggle Google Maps Grounding tool"
            class={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] transition-colors cursor-pointer ${
              props.composerGMaps
                ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border border-[var(--md-sys-color-primary)]/40 font-medium'
                : 'hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border border-transparent'
            }`}
          >
            <MapPin class="w-2.5 h-2.5" />
            <span>{props.isCompact ? 'Maps' : 'Google Maps'}</span>
          </button>
        </div>
      </div>

      <div class="flex gap-2 items-center flex-wrap sm:flex-nowrap">
        <input
          type="text"
          value={props.composerText}
          onInput={(e) => props.onChangeComposerText(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              props.onSendFollowUp();
            }
          }}
          placeholder={
            props.followUpMode === 'live'
              ? 'Speak or type in Live Conversation mode (Enter to send)...'
              : 'Ask follow-up, request diagram, or use mic (Enter to send)...'
          }
          class="flex-1 min-w-[160px] bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-4 py-2 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)] placeholder:text-[var(--md-sys-color-on-surface-variant)] yt-composer-textarea"
        />
        {/* Must remain immediately nextElementSibling of .yt-composer-textarea */}
        <select
          aria-label="Follow-up question model"
          value={props.composerModel}
          onChange={(e) => props.onSelectComposerModel(e.currentTarget.value)}
          title="Select free model for follow-up questions (steps down ladder automatically if unavailable)"
          class="m3-select yt-composer-model-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-3 py-2 text-[11px] font-medium text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)] max-w-[195px] shrink-0 cursor-pointer"
        >
          {props.followUpMode === 'live' ? (
            <>
              <optgroup label="Real-Time Live Models (Free)">
                {FREE_LIVE_MODELS.map((m) => (
                  <option value={m}>{m}</option>
                ))}
              </optgroup>
              <optgroup label="Standard Free Models">
                {FREE_TEXT_MODELS.map((m) => (
                  <option value={m}>{m}</option>
                ))}
              </optgroup>
            </>
          ) : (
            <>
              <optgroup label="Free Gemini &amp; Gemma Models">
                {FREE_TEXT_MODELS.map((m) => (
                  <option value={m}>{m === 'gemini-3.8-flash' ? `${m} (Default)` : m}</option>
                ))}
              </optgroup>
              <optgroup label="Real-Time Live Conversation">
                {FREE_LIVE_MODELS.map((m) => (
                  <option value={m}>{m}</option>
                ))}
              </optgroup>
              <option value="YouTube Ask (Gemini in the page)">YouTube Ask</option>
            </>
          )}
        </select>
        <button
          type="button"
          onClick={props.onToggleVoiceInput}
          aria-disabled={!props.voiceCapability.available && !props.isRecordingVoice}
          data-voice-available={props.voiceCapability.available ? 'true' : 'false'}
          data-voice-reason={props.voiceCapability.reason}
          title={props.isRecordingVoice ? 'Listening... click to stop' : props.voiceCapability.buttonTitle}
          aria-label="Voice input"
          class={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 transition-all yt-composer-mic-btn cursor-pointer ${
            props.isRecordingVoice
              ? 'bg-[var(--md-sys-color-error)] text-[var(--md-sys-color-on-primary)] ring-2 ring-[var(--md-sys-color-error)]/40 shadow-md yt-mic-recording'
              : props.voiceCapability.available
              ? 'bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)]'
              : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border border-dashed border-[var(--md-sys-color-outline-variant)] opacity-55 yt-mic-unavailable'
          }`}
        >
          {props.isRecordingVoice ? <MicOff class="w-3.5 h-3.5" /> : <Mic class="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={props.onSendFollowUp}
          disabled={props.isAnsweringFollowUp || !props.composerText.trim()}
          class="px-4 py-2 bg-[var(--md-sys-color-primary)] hover:opacity-90 disabled:opacity-40 text-[var(--md-sys-color-on-primary)] font-semibold rounded-full text-xs transition-opacity flex items-center gap-1.5 flex-shrink-0 yt-composer-send-btn cursor-pointer"
        >
          <Send class="w-3 h-3" />
          <span>Send</span>
        </button>
      </div>
    </div>
  );
};
