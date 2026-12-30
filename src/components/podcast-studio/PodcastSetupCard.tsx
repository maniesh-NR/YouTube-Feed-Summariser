import { For, Show, type Component } from 'solid-js';
import { Headphones, RefreshCw, Sparkles, Volume2 } from 'lucide-solid';
import {
  PODCAST_HOST_ROLE_PRESETS,
  PODCAST_VOICE_PITCH_PRESETS,
  nearestPodcastVoicePitchPreset,
  type AdaptiveWindowFlags,
  type PodcastEpisode,
  type PodcastHost
} from '../../utils/userscript-helpers';
import { GEMINI_VOICE_OPTIONS } from './types';

interface PodcastSetupCardProps {
  videoId: string;
  videoTitle: string;
  adaptive: AdaptiveWindowFlags;
  hostCount: number;
  hosts: PodcastHost[];
  episode: PodcastEpisode | null;
  isGenerating: boolean;
  onChangeHostCount: (count: number) => void;
  onUpdateHost: (index: number, field: 'name' | 'voiceName' | 'pitch' | 'role', value: string | number) => void;
  onGenerateEpisode: () => void;
}

export const PodcastSetupCard: Component<PodcastSetupCardProps> = (props) => {
  const previewHostVoice = (host: PodcastHost) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      const text = `Hi, I'm ${host.name}. Ready to discuss ${props.videoTitle ? props.videoTitle.slice(0, 36) : 'this video'}.`;
      const utter = new SpeechSynthesisUtterance(text);
      utter.pitch = host.pitch || 1.0;
      utter.rate = 1.0;
      const voices = window.speechSynthesis.getVoices() || [];
      const isFemale = host.voiceName === 'Kore' || host.voiceName === 'Zephyr';
      const candidate =
        voices.find((v) =>
          isFemale
            ? /female|zira|samantha|karen|victoria/i.test(v.name)
            : /male|david|daniel|alex|george/i.test(v.name)
        ) || voices[0];
      if (candidate) utter.voice = candidate;
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  };

  return (
    <div class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-3.5 space-y-3 yt-podcast-setup-card">
      <div class="flex flex-wrap items-center justify-between gap-2.5 yt-podcast-setup-top">
        <div class="min-w-0">
          <div class="flex items-center gap-2 text-xs font-semibold text-[var(--md-sys-color-on-surface)] yt-podcast-title">
            <Headphones class="w-4 h-4 text-[var(--md-sys-color-primary)] flex-shrink-0" />
            <span>Audio Overview &middot; Interactive Podcast</span>
          </div>
          <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] mt-0.5 yt-podcast-subtitle">
            Multi-host discussion generated from the video summary — interrupt anytime by text or voice.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-1.5 yt-podcast-host-controls">
          <label
            for={`sim-pod-hosts-${props.videoId}`}
            class="text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)] yt-podcast-host-label"
          >
            Hosts:
          </label>
          <button
            type="button"
            onClick={() => props.onChangeHostCount(props.hostCount - 1)}
            disabled={props.hostCount <= 2 || props.isGenerating}
            aria-label="Decrease host count"
            class="w-7 h-7 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] disabled:opacity-40 border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] text-xs font-semibold cursor-pointer yt-podcast-count-btn yt-podcast-count-minus"
          >
            -
          </button>
          <select
            id={`sim-pod-hosts-${props.videoId}`}
            aria-label="Number of podcast hosts"
            value={props.hostCount}
            onChange={(e) => props.onChangeHostCount(parseInt(e.currentTarget.value, 10))}
            disabled={props.isGenerating}
            class="m3-select bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2.5 py-1 text-xs focus:outline-none cursor-pointer yt-podcast-host-count-select"
          >
            <For each={[2, 3, 4, 5, 6]}>
              {(n) => (
                <option
                  value={n}
                  class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                >
                  {n} Hosts
                </option>
              )}
            </For>
          </select>
          <button
            type="button"
            onClick={() => props.onChangeHostCount(props.hostCount + 1)}
            disabled={props.hostCount >= 6 || props.isGenerating}
            aria-label="Increase host count"
            class="w-7 h-7 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] disabled:opacity-40 border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] text-xs font-semibold cursor-pointer yt-podcast-count-btn yt-podcast-count-plus"
          >
            +
          </button>

          <button
            type="button"
            onClick={() => props.onGenerateEpisode()}
            disabled={props.isGenerating}
            class="px-3.5 py-1.5 rounded-full bg-[var(--md-sys-color-primary)] hover:opacity-90 disabled:opacity-50 text-[var(--md-sys-color-on-primary)] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-opacity yt-podcast-generate-btn"
          >
            <Show
              when={props.isGenerating}
              fallback={<Sparkles class="w-3.5 h-3.5" />}
            >
              <RefreshCw class="w-3.5 h-3.5 animate-spin" />
            </Show>
            <span>
              {props.isGenerating
                ? 'Composing Show...'
                : props.episode
                ? 'Regenerate Podcast'
                : 'Generate Podcast'}
            </span>
          </button>
        </div>
      </div>

      {/* Editable Host Roster with Role, Voice, Pitch & Preview */}
      <div
        class={`grid gap-2 yt-podcast-hosts-grid ${
          props.adaptive.isCompact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
        }`}
      >
        <For each={props.hosts}>
          {(host, idx) => (
            <div
              data-host-index={idx()}
              class="flex flex-col gap-2 p-2.5 rounded-2xl bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] min-w-0 yt-podcast-host-card"
            >
              <div class="flex items-center gap-2 min-w-0">
                <div
                  style={{
                    'border-color': host.color,
                    color: host.color
                  }}
                  class="w-7 h-7 rounded-full border bg-[var(--md-sys-color-surface-container-high)] flex items-center justify-center text-xs font-bold flex-shrink-0 yt-podcast-host-avatar"
                >
                  {(host.name || 'H').slice(0, 1).toUpperCase()}
                </div>
                <div class="flex-1 min-w-0 yt-podcast-host-meta">
                  <input
                    type="text"
                    value={host.name}
                    maxlength={28}
                    aria-label={`Host ${idx() + 1} name`}
                    onInput={(e) => props.onUpdateHost(idx(), 'name', e.currentTarget.value)}
                    class="w-full bg-transparent text-xs font-semibold text-[var(--md-sys-color-on-surface)] border-b border-transparent focus:border-[var(--md-sys-color-primary)] focus:outline-none truncate yt-podcast-host-name-input"
                  />
                  <select
                    aria-label={`Host ${idx() + 1} role`}
                    value={host.role}
                    onChange={(e) => props.onUpdateHost(idx(), 'role', e.currentTarget.value)}
                    class="w-full bg-transparent text-[10.5px] text-[var(--md-sys-color-on-surface-variant)] focus:text-[var(--md-sys-color-on-surface)] cursor-pointer truncate yt-podcast-host-role-select border-none outline-none p-0"
                  >
                    <For each={PODCAST_HOST_ROLE_PRESETS}>
                      {(r) => (
                        <option value={r} class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">
                          {r}
                        </option>
                      )}
                    </For>
                  </select>
                </div>
              </div>

              <div class="flex items-center gap-1.5 flex-wrap pt-1 border-t border-[var(--md-sys-color-outline-variant)]/40 text-[11px]">
                <select
                  aria-label={`Host ${idx() + 1} voice`}
                  value={host.voiceName}
                  onChange={(e) => props.onUpdateHost(idx(), 'voiceName', e.currentTarget.value)}
                  class="m3-select bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2 py-0.5 text-[10.5px] focus:outline-none cursor-pointer flex-1 min-w-[100px] yt-podcast-host-voice-select"
                >
                  <For each={GEMINI_VOICE_OPTIONS}>
                    {(v) => (
                      <option
                        value={v.voiceName}
                        class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                      >
                        {v.label}
                      </option>
                    )}
                  </For>
                </select>

                <select
                  aria-label={`Host ${idx() + 1} voice pitch`}
                  value={String(nearestPodcastVoicePitchPreset(host.pitch).pitch)}
                  onChange={(e) => props.onUpdateHost(idx(), 'pitch', parseFloat(e.currentTarget.value) || 1.0)}
                  class="m3-select bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2 py-0.5 text-[10.5px] focus:outline-none cursor-pointer yt-podcast-host-pitch-select"
                >
                  <For each={PODCAST_VOICE_PITCH_PRESETS}>
                    {(p) => (
                      <option
                        value={String(p.pitch)}
                        class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                      >
                        {p.label}
                      </option>
                    )}
                  </For>
                </select>

                <button
                  type="button"
                  onClick={() => previewHostVoice(host)}
                  title={`Preview voice: ${host.name} (${host.voiceName})`}
                  aria-label={`Preview voice for ${host.name}`}
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[10px] text-[var(--md-sys-color-primary)] font-medium cursor-pointer transition-colors yt-podcast-host-preview-btn"
                >
                  <Volume2 class="w-3 h-3" />
                  <span>Test</span>
                </button>
              </div>
            </div>
          )}
        </For>
      </div>
    </div>
  );
};
