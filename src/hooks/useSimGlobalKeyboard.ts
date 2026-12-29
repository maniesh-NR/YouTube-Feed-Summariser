import { createEffect, on, onCleanup, type Accessor, type Setter } from 'solid-js';
import {
  computeTieredOverlayZIndex,
  resolveEscapeDismissTarget as defaultResolveEscapeDismissTarget,
  resolveWindowKeyboardShortcut as defaultResolveWindowKeyboardShortcut,
  resolveCommandPaletteShortcut,
  type PodcastEpisode
} from '../utils/userscript-helpers';
import { resolveChatDrawerShortcutAction } from '../utils/chat-drawer';
import type { ConfirmDialogState } from '../components/ConfirmDialogModal';
import type { MockVideo } from '../components/SimulatorTypes';

export interface UseSimGlobalKeyboardParams {
  resolveEscapeDismissTarget?: typeof defaultResolveEscapeDismissTarget;
  resolveWindowKeyboardShortcut?: typeof defaultResolveWindowKeyboardShortcut;
  openWindows: Accessor<Record<string, { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }>>;
  focusedVideoId: Accessor<string | null>;
  windowZIndices: Accessor<Record<string, number>>;
  confirmDialog: Accessor<ConfirmDialogState | null>;
  closeConfirmDialog: (accepted: boolean) => void;
  settingsOpen: Accessor<boolean>;
  setSettingsOpen: Setter<boolean>;
  settingsZIndex: Accessor<number>;
  historyOpen: Accessor<boolean>;
  setHistoryOpen: Setter<boolean>;
  historyZIndex: Accessor<number>;
  quickMenuOpen: Accessor<boolean>;
  setQuickMenuOpen: Setter<boolean>;
  quickMenuZIndex: Accessor<number>;
  exportMenuOpen: Accessor<Record<string, boolean>>;
  setExportMenuOpen: Setter<Record<string, boolean>>;
  headerOverflowOpen: Accessor<Record<string, boolean>>;
  setHeaderOverflowOpen: Setter<Record<string, boolean>>;
  transcriptSearch: Accessor<Record<string, string>>;
  setTranscriptSearch: Setter<Record<string, string>>;
  setActiveMatchIndex: Setter<Record<string, number>>;
  openRatingNoteKey: Accessor<string | null>;
  setOpenRatingNoteKey: Setter<string | null>;
  readabilityMode: Accessor<Record<string, boolean>>;
  setReadabilityMode: Setter<Record<string, boolean>>;
  ttsState: Accessor<Record<string, { status: 'idle' | 'playing' | 'paused'; rate: number }>>;
  ttsVolume: Accessor<Record<string, number>>;
  ttsPitch: Accessor<Record<string, number>>;
  selectedVoice: Accessor<Record<string, string>>;
  isAnsweringFollowUp: Accessor<Record<string, boolean>>;
  podcastEpisodes: Accessor<Record<string, PodcastEpisode | null>>;
  podcastPlaybackStatus: Accessor<Record<string, 'idle' | 'playing' | 'paused'>>;
  podcastActiveTurnIdx: Accessor<Record<string, number>>;
  setPodcastActiveTurnIdx: Setter<Record<string, number>>;
  podcastEpisodesRef: { current: Record<string, PodcastEpisode | null> };
  podcastStatusRef: { current: Record<string, 'idle' | 'playing' | 'paused'> };
  ttsVolumeRef: { current: Record<string, number> };
  ttsPitchRef: { current: Record<string, number> };
  effectiveVideos: Accessor<MockVideo[]>;
  minimizeWindow: (videoId: string) => void;
  chatDrawerOpen: Accessor<boolean>;
  toggleChatDrawer: () => void;
  pausePodcastPlayback: (videoId: string) => void;
  playPodcastTurns: (videoId: string, ep: PodcastEpisode, startIdx?: number) => void;
  resolveSimulatorTtsText: (videoId: string, explicit?: string) => string;
  toggleTts: (videoId: string, text: string) => void;
  rewindTts: (videoId: string, text: string) => void;
  skipTts: (videoId: string, text: string) => void;
  applyTtsVolume: (videoId: string, val: number) => void;
  cycleTtsRate: (videoId: string, text: string) => void;
  applyTtsPitch: (videoId: string, val: number) => void;
  showTtsToast: (msg: string, targetVideoId?: string | null) => void;
  commandPaletteOpen?: Accessor<boolean>;
  setCommandPaletteOpen?: Setter<boolean>;
  shortcutsOpen?: Accessor<boolean>;
  setShortcutsOpen?: Setter<boolean>;
}

export function useSimGlobalKeyboard(params: UseSimGlobalKeyboardParams) {
  const resolveEscape = params.resolveEscapeDismissTarget || defaultResolveEscapeDismissTarget;
  const resolveWindowShortcut = params.resolveWindowKeyboardShortcut || defaultResolveWindowKeyboardShortcut;

  createEffect(on(() => [
    params.openWindows(),
    params.focusedVideoId(),
    params.windowZIndices(),
    params.confirmDialog(),
    params.settingsOpen(),
    params.settingsZIndex(),
    params.historyOpen(),
    params.historyZIndex(),
    params.quickMenuOpen(),
    params.quickMenuZIndex(),
    params.exportMenuOpen(),
    params.headerOverflowOpen(),
    params.transcriptSearch(),
    params.openRatingNoteKey(),
    params.readabilityMode(),
    params.ttsState(),
    params.ttsVolume(),
    params.ttsPitch(),
    params.selectedVoice(),
    params.isAnsweringFollowUp(),
    params.podcastEpisodes(),
    params.podcastPlaybackStatus(),
    params.podcastActiveTurnIdx(),
    params.commandPaletteOpen?.(),
    params.shortcutsOpen?.()
  ], () => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const openEntries = Object.entries(params.openWindows()).filter(([, win]) => !win.minimized);
      let activeEntry = openEntries.find(([id]) => id === params.focusedVideoId());
      if (!activeEntry && openEntries.length > 0) {
        activeEntry = [...openEntries].sort(
          ([aId], [bId]) => (params.windowZIndices()[bId] || 0) - (params.windowZIndices()[aId] || 0)
        )[0];
      }
      const activeVideoId = activeEntry?.[0] || null;
      const activeWinState = activeEntry?.[1] || null;
      const lightboxEl = document.querySelector('.yt-image-lightbox-scrim') as HTMLElement | null;

      const targetEl = e.target as HTMLElement | null;
      const isEditableTarget = Boolean(
        targetEl &&
          (targetEl.tagName === 'INPUT' ||
            targetEl.tagName === 'TEXTAREA' ||
            targetEl.tagName === 'SELECT' ||
            targetEl.isContentEditable ||
            targetEl.getAttribute('contenteditable') === 'true')
      );
      const hasBlockingOverlay = Boolean(
        params.confirmDialog() || params.settingsOpen() || params.historyOpen() || params.quickMenuOpen() || lightboxEl
      );
      const paletteCmd = resolveCommandPaletteShortcut({
        key: e.key,
        code: e.code,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        shiftKey: e.shiftKey,
        isComposing: Boolean((e as any).isComposing) || e.keyCode === 229,
        isEditable: isEditableTarget,
        hasBlockingOverlay: hasBlockingOverlay || Boolean(params.commandPaletteOpen?.()) || Boolean(params.shortcutsOpen?.())
      });
      if (paletteCmd === 'toggle_palette' && params.setCommandPaletteOpen) {
        e.preventDefault();
        e.stopPropagation();
        params.setShortcutsOpen?.(false);
        params.setCommandPaletteOpen((prev) => !prev);
        return;
      }
      if (paletteCmd === 'open_shortcuts' && params.setShortcutsOpen) {
        e.preventDefault();
        e.stopPropagation();
        params.setCommandPaletteOpen?.(false);
        params.setShortcutsOpen(true);
        return;
      }

      if (e.key === 'Escape') {
        if (params.shortcutsOpen?.() && params.setShortcutsOpen) {
          e.preventDefault();
          e.stopPropagation();
          params.setShortcutsOpen(false);
          return;
        }
        if (params.commandPaletteOpen?.() && params.setCommandPaletteOpen) {
          e.preventDefault();
          e.stopPropagation();
          params.setCommandPaletteOpen(false);
          return;
        }
        const activeEl = document.activeElement as HTMLElement | null;
        const openOverlays = [];
        if (params.confirmDialog()) {
          openOverlays.push({
            id: 'confirm_dialog',
            tier: 'confirm_dialog' as const,
            zIndex: computeTieredOverlayZIndex('confirm_dialog', 0, 'simulator'),
            connected: true
          });
        }
        if (lightboxEl) {
          openOverlays.push({
            id: 'lightbox',
            tier: 'lightbox' as const,
            zIndex: computeTieredOverlayZIndex('lightbox', 0, 'simulator'),
            connected: true
          });
        }
        if (params.settingsOpen()) {
          openOverlays.push({
            id: 'settings',
            tier: 'settings_modal' as const,
            zIndex: params.settingsZIndex(),
            connected: true
          });
        }
        if (params.historyOpen()) {
          openOverlays.push({
            id: 'history',
            tier: 'history' as const,
            zIndex: params.historyZIndex(),
            connected: true
          });
        }
        if (params.quickMenuOpen()) {
          openOverlays.push({
            id: 'quick_menu',
            tier: 'quick_menu' as const,
            zIndex: params.quickMenuZIndex(),
            connected: true
          });
        }

        const activeReadability = Boolean(activeVideoId && params.readabilityMode()[activeVideoId]);
        const modalBlockingUnderlay = Boolean(params.confirmDialog() || lightboxEl || params.settingsOpen());
        const openPopoverKind =
          !modalBlockingUnderlay && activeVideoId && params.exportMenuOpen()[activeVideoId]
            ? ('export' as const)
            : !modalBlockingUnderlay && activeVideoId && params.headerOverflowOpen()[activeVideoId]
            ? ('overflow' as const)
            : null;
        const activeTurnEditBox = !modalBlockingUnderlay
          ? (activeEl?.closest?.('.yt-turn-edit-box') as HTMLElement | null)
          : null;
        const activeTranscriptSearchEl = !modalBlockingUnderlay
          ? (activeEl?.closest?.('.yt-transcript-search-input') as HTMLInputElement | null)
          : null;
        const transcriptQuery = activeVideoId ? params.transcriptSearch()[activeVideoId] || '' : '';
        const inRatingNote = Boolean(
          !modalBlockingUnderlay &&
            params.openRatingNoteKey() &&
            (activeEl?.closest?.('.yt-rating-note-input') || activeEl?.closest?.('.yt-rating-bar'))
        );

        const escAction = resolveEscape({
          isComposing: Boolean((e as any).isComposing) || e.keyCode === 229,
          activeTagName: activeEl?.tagName || '',
          openOverlays,
          openPopoverKind,
          inInlineTurnEdit: Boolean(activeTurnEditBox),
          inTranscriptSearch: Boolean(activeTranscriptSearchEl),
          hasTranscriptSearchQuery: transcriptQuery.length > 0,
          inRatingNote,
          hasOpenRatingNote: false,
          inReadabilityMode: activeReadability,
          hasActiveWindow: Boolean(activeVideoId)
        });

        if (escAction.action === 'ignore') return;
        e.preventDefault();
        if (escAction.action === 'close_overlay') {
          if (escAction.overlayId === 'confirm_dialog') {
            params.closeConfirmDialog(false);
          } else if (escAction.overlayId === 'lightbox') {
            const closeBtn = lightboxEl?.querySelector('button[aria-label="Close image preview"]') as HTMLButtonElement | null;
            closeBtn?.click();
          } else if (escAction.overlayId === 'settings') {
            params.setSettingsOpen(false);
          } else if (escAction.overlayId === 'history') {
            params.setHistoryOpen(false);
          } else if (escAction.overlayId === 'quick_menu') {
            params.setQuickMenuOpen(false);
          }
          return;
        }
        if (escAction.action === 'close_popover' && activeVideoId) {
          params.setExportMenuOpen((prev) => ({ ...prev, [activeVideoId]: false }));
          params.setHeaderOverflowOpen((prev) => ({ ...prev, [activeVideoId]: false }));
          return;
        }
        if (escAction.action === 'cancel_turn_edit') {
          const cancelBtn = activeTurnEditBox?.querySelector('.yt-turn-edit-cancel-btn') as HTMLButtonElement | null;
          cancelBtn?.click();
          return;
        }
        if (escAction.action === 'clear_transcript_search' && activeVideoId) {
          params.setTranscriptSearch((prev) => ({ ...prev, [activeVideoId]: '' }));
          params.setActiveMatchIndex((prev) => ({ ...prev, [activeVideoId]: 0 }));
          return;
        }
        if (escAction.action === 'close_rating_note') {
          params.setOpenRatingNoteKey(null);
          return;
        }
        if (escAction.action === 'exit_readability' && activeVideoId) {
          params.setReadabilityMode((prev) => ({ ...prev, [activeVideoId]: false }));
          return;
        }
        if (escAction.action === 'minimize_window' && activeVideoId) {
          params.minimizeWindow(activeVideoId);
          return;
        }
        return;
      }

      if (
        params.confirmDialog() ||
        params.settingsOpen() ||
        params.historyOpen() ||
        params.quickMenuOpen() ||
        params.commandPaletteOpen?.() ||
        params.shortcutsOpen?.() ||
        lightboxEl
      ) return;

      if (
        resolveChatDrawerShortcutAction({
          key: e.key,
          code: e.code,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          altKey: e.altKey,
          shiftKey: e.shiftKey,
          isOpen: params.chatDrawerOpen()
        }) === 'toggle_drawer'
      ) {
        e.preventDefault();
        e.stopPropagation();
        params.toggleChatDrawer();
        return;
      }

      if (!activeVideoId || !activeWinState) return;

      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.getAttribute('contenteditable') === 'true');
      const isWindowHandleFocused = Boolean(target?.closest?.('.yt-resize-handle, .yt-win-drag-grip'));

      if (isEditable || isWindowHandleFocused) return;

      const cmd = resolveWindowShortcut({
        mode: activeWinState.mode,
        key: e.key,
        code: e.code,
        isEditable: Boolean(isEditable),
        isWindowHandleFocused,
        hasOpenDialog: false,
        ctrlKey: Boolean(e.ctrlKey),
        metaKey: Boolean(e.metaKey),
        altKey: Boolean(e.altKey),
        hasPodcastEpisode: Boolean((params.podcastEpisodesRef.current[activeVideoId] || params.podcastEpisodes()[activeVideoId])?.turns?.length)
      });

      if (cmd.target === 'podcast') {
        e.preventDefault();
        e.stopPropagation();
        const ep = params.podcastEpisodesRef.current[activeVideoId] || params.podcastEpisodes()[activeVideoId];
        if (!ep || !ep.turns.length) return;
        const curIdx = params.podcastActiveTurnIdx()[activeVideoId] ?? 0;
        if (cmd.action === 'toggle') {
          if (params.podcastStatusRef.current[activeVideoId] === 'playing') {
            params.pausePodcastPlayback(activeVideoId);
          } else {
            params.playPodcastTurns(activeVideoId, ep, curIdx);
          }
        } else if (cmd.action === 'step_turn') {
          const nextIdx = Math.max(0, Math.min(ep.turns.length - 1, curIdx + (cmd.delta || 0)));
          if (params.podcastStatusRef.current[activeVideoId] === 'playing') {
            params.playPodcastTurns(activeVideoId, ep, nextIdx);
          } else {
            params.setPodcastActiveTurnIdx((prev) => ({ ...prev, [activeVideoId]: nextIdx }));
          }
        }
        return;
      }

      if (cmd.target === 'tts') {
        const video = params.effectiveVideos().find((v) => v.id === activeVideoId);
        if (!video) return;
        const contentText = params.resolveSimulatorTtsText(activeVideoId);
        e.preventDefault();
        e.stopPropagation();
        if (cmd.action === 'toggle') {
          params.toggleTts(activeVideoId, contentText);
        } else if (cmd.action === 'rewind') {
          params.rewindTts(activeVideoId, contentText);
        } else if (cmd.action === 'skip') {
          params.skipTts(activeVideoId, contentText);
        } else if (cmd.action === 'volume_up' || cmd.action === 'volume_down') {
          const curVol = params.ttsVolumeRef.current[activeVideoId] ?? 1.0;
          const newVol = Math.max(0.0, Math.min(1.0, Math.round((curVol + (cmd.delta || 0)) * 10) / 10));
          params.applyTtsVolume(activeVideoId, newVol);
          params.showTtsToast(`Volume: ${Math.round(newVol * 100)}%`, activeVideoId);
        } else if (cmd.action === 'rate_step') {
          params.cycleTtsRate(activeVideoId, contentText);
        } else if (cmd.action === 'pitch_step') {
          const curPitch = params.ttsPitchRef.current[activeVideoId] ?? 1.0;
          const nextPitch = Math.max(0.5, Math.min(2.0, Math.round((curPitch + (cmd.delta || 0)) * 100) / 100));
          params.applyTtsPitch(activeVideoId, nextPitch);
          params.showTtsToast(`Pitch: ${nextPitch.toFixed(2)}x`, activeVideoId);
        } else if (cmd.action === 'mute') {
          const curVol = params.ttsVolumeRef.current[activeVideoId] ?? 1.0;
          const newVol = curVol > 0 ? 0 : 1.0;
          params.applyTtsVolume(activeVideoId, newVol);
          params.showTtsToast(newVol === 0 ? 'Muted' : 'Unmuted', activeVideoId);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    onCleanup(() => window.removeEventListener('keydown', handleKeyDown));
  }));
}
