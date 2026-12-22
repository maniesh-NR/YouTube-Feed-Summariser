import { For } from 'solid-js';
import { Mic } from 'lucide-solid';
import {
  normalizePodcastHostCount,
  type PodcastSynthesisMode
} from '../../utils/userscript-helpers';
import type { PodcastTabSectionProps } from './types';

export function PodcastTabSection(props: PodcastTabSectionProps) {
  return (
    <section
      data-settings-cat="podcast"
      class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-4 space-y-4 yt-settings-section-card"
    >
      <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-primary)] flex items-center gap-1.5">
        <Mic class="w-3.5 h-3.5" />
        <span>Podcast Generation</span>
      </h3>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Default Host Count</span>
          <select
            aria-label="Default Podcast Host Count"
            data-setting="default-podcast-host-count"
            value={normalizePodcastHostCount(props.defaultPodcastHostCount)}
            onChange={(e) => props.onSetDefaultPodcastHostCount(Number(e.currentTarget.value))}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)]"
          >
            {[2, 3, 4, 5, 6].map((n) => (
              <option value={n}>
                {n} Hosts
              </option>
            ))}
          </select>
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Audio Synthesis Engine</span>
          <select
            aria-label="Podcast Audio Synthesis Engine"
            data-setting="podcast-synthesis-mode"
            value={props.podcastSynthesisMode}
            onChange={(e) => props.onSetPodcastSynthesisMode(e.currentTarget.value as PodcastSynthesisMode)}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)]"
          >
            <option value="gemini_tts">Gemini Multi-Speaker TTS Audio</option>
            <option value="webspeech">Browser Web Speech API (Instant)</option>
          </select>
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium flex items-center justify-between">
            <span>Default Playback Speed</span>
            <span class="font-mono tabular-nums text-[var(--md-sys-color-primary)] font-semibold">
              {props.defaultPodcastRate.toFixed(2)}x
            </span>
          </span>
          <input
            type="range"
            aria-label="Default Podcast Playback Speed"
            data-setting="default-podcast-rate"
            min={0.75}
            max={2.0}
            step={0.05}
            value={props.defaultPodcastRate}
            onInput={(e) => props.onSetDefaultPodcastRate(Number(e.currentTarget.value))}
            class="accent-[var(--md-sys-color-primary)] cursor-pointer mt-2"
          />
        </label>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <For each={props.defaultPodcastHosts}>
          {(hostItem, idx) => (
            <div
              class="flex items-center gap-2 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs"
            >
              <span class="text-[11px] font-semibold text-[var(--md-sys-color-primary)] w-12">
                Host {idx() + 1}
              </span>
              <input
                type="text"
                value={hostItem.name}
                onInput={(e) => props.onUpdateDefaultPodcastHost(idx(), 'name', e.currentTarget.value)}
                aria-label={`Default Podcast Host ${idx() + 1} Name`}
                class="flex-1 min-w-0 bg-transparent border-b border-transparent focus:border-[var(--md-sys-color-primary)] focus:outline-none text-xs"
              />
              <select
                value={hostItem.voiceName}
                onChange={(e) => props.onUpdateDefaultPodcastHost(idx(), 'voiceName', e.currentTarget.value)}
                aria-label={`Default Podcast Host ${idx() + 1} Voice`}
                class="m3-select bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2 py-1 text-xs"
              >
                <For each={['Kore', 'Puck', 'Zephyr', 'Fenrir', 'Charon']}>
                  {(v) => <option value={v}>{v}</option>}
                </For>
              </select>
            </div>
          )}
        </For>
      </div>
      <label class="flex items-center gap-2 text-xs cursor-pointer select-none pt-1">
        <input
          type="checkbox"
          data-setting="continue-audio-on-minimize"
          aria-label="Continue podcast and TTS playback when window is minimized"
          checked={props.continueAudioOnMinimize}
          onChange={(e) => props.onSetContinueAudioOnMinimize(e.currentTarget.checked)}
          class="rounded accent-[var(--md-sys-color-primary)] yt-continue-audio-minimize-checkbox"
        />
        <span class="font-medium text-[var(--md-sys-color-on-surface)]">
          Continue Podcast / TTS playback in background when window is minimized
        </span>
      </label>
    </section>
  );
}
