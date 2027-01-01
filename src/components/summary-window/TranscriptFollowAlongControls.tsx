import type { Component } from 'solid-js';
import { Lock, LocateFixed, Pause, Play, Unlock } from 'lucide-solid';

interface TranscriptFollowAlongControlsProps {
  hasPlaybackToggle: boolean;
  simPlaybackPlaying?: boolean;
  followAlong: boolean;
  showSyncCue: boolean;
  pausedByScroll: boolean;
  activeCueTs: string;
  onToggleSimPlayback?: () => void;
  onToggleFollowAlong: () => void;
  onSyncToActiveCue: () => void;
}

export const TranscriptFollowAlongControls: Component<TranscriptFollowAlongControlsProps> = (props) => {
  return (
    <>
      {props.hasPlaybackToggle && (
        <button
          type="button"
          data-testid="transcript-playback-toggle"
          onClick={() => props.onToggleSimPlayback?.()}
          aria-pressed={Boolean(props.simPlaybackPlaying)}
          title={
            props.simPlaybackPlaying
              ? 'Pause video playback sync'
              : 'Play simulated video playback and highlight active transcript cue'
          }
          class={`yt-transcript-playback-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${
            props.simPlaybackPlaying
              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40 active'
              : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
          }`}
        >
          {props.simPlaybackPlaying ? <Pause class="w-3 h-3" /> : <Play class="w-3 h-3 fill-current" />}
          <span>{props.simPlaybackPlaying ? 'Playing' : 'Play sync'}</span>
        </button>
      )}

      <button
        type="button"
        onClick={props.onToggleFollowAlong}
        aria-pressed={props.followAlong}
        title={
          props.followAlong
            ? 'Follow-Along Lock ON: Auto-scrolls transcript to active TTS/seek cue'
            : props.pausedByScroll
            ? 'Follow-Along Paused by manual scroll (click Sync to cue or here to resume)'
            : 'Follow-Along Lock OFF: Manual scroll preserved without auto-jumping'
        }
        class={`yt-follow-along-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          props.followAlong
            ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40 active'
            : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
        }`}
      >
        {props.followAlong ? <Lock class="w-3 h-3" /> : <Unlock class="w-3 h-3" />}
        <span>{props.followAlong ? 'Follow-Along: ON' : props.pausedByScroll ? 'Follow-Along: Paused' : 'Follow-Along: OFF'}</span>
      </button>

      {props.showSyncCue && (
        <button
          type="button"
          data-testid="transcript-sync-cue-btn"
          data-paused-by-scroll={props.pausedByScroll ? 'true' : 'false'}
          onClick={props.onSyncToActiveCue}
          aria-label="Sync transcript to active cue"
          title={
            props.pausedByScroll
              ? `Manual scroll paused auto-scroll — click to sync to active cue${props.activeCueTs ? ` (${props.activeCueTs})` : ''}`
              : `Sync transcript to active cue${props.activeCueTs ? ` (${props.activeCueTs})` : ''} and resume follow-along`
          }
          class="yt-transcript-sync-cue-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--md-sys-color-primary)]/50 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] text-[11px] font-semibold hover:opacity-90 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <LocateFixed class="w-3 h-3" />
          <span>Sync to cue</span>
        </button>
      )}
    </>
  );
};
