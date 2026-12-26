import { createSignal, onCleanup, onMount } from 'solid-js';
import { isPageInFullscreen } from '../utils/userscript-helpers';

export function useSimViewportAndToasts(getFocusedVideoId: () => string | null) {
  const [liveAnnouncement, setLiveAnnouncement] = createSignal('');
  const [liveAnnouncementSeq, setLiveAnnouncementSeq] = createSignal(0);
  const [viewportSize, setViewportSize] = createSignal<{ width: number; height: number }>(
    (() => ({
      width: typeof window !== 'undefined' ? window.innerWidth : 1280,
      height: typeof window !== 'undefined' ? window.innerHeight : 800
    }))()
  );

  onMount(() => {
    const onResize = () => {
      setViewportSize({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    onCleanup(() => window.removeEventListener('resize', onResize));
  });

  const [isFullscreen, setIsFullscreen] = createSignal<boolean>(
    (() => (typeof document !== 'undefined' ? isPageInFullscreen(document) : false))()
  );
  onMount(() => {
    if (typeof document === 'undefined') return;
    const syncFs = () => setIsFullscreen(isPageInFullscreen(document));
    syncFs();
    const evs = ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'];
    for (const ev of evs) {
      document.addEventListener(ev, syncFs, true);
      window.addEventListener(ev, syncFs, true);
    }
    const obs = typeof MutationObserver === 'function' ? new MutationObserver(syncFs) : null;
    if (obs && document.documentElement) {
      obs.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['fullscreen', 'data-sim-fullscreen', 'class']
      });
    }
    onCleanup(() => {
      for (const ev of evs) {
        document.removeEventListener(ev, syncFs, true);
        window.removeEventListener(ev, syncFs, true);
      }
      obs?.disconnect();
    });
  });

  const announceLive = (msg: string) => {
    if (!msg) return;
    setLiveAnnouncement(msg);
    setLiveAnnouncementSeq((s) => s + 1);
  };

  const [ttsToasts, setTtsToasts] = createSignal<Record<string, { message: string; visible: boolean }>>({});
  const ttsToastTimersRef: { current: Record<string, ReturnType<typeof setTimeout>> } = { current: {} };

  onMount(() => {
    onCleanup(() => {
      Object.values(ttsToastTimersRef.current).forEach((t) => clearTimeout(t));
      ttsToastTimersRef.current = {};
    });
  });

  const showTtsToast = (msg: string, targetVideoId?: string | null) => {
    const targetId = targetVideoId || getFocusedVideoId();
    if (!targetId) return;
    const prevTimer = ttsToastTimersRef.current[targetId];
    if (prevTimer) clearTimeout(prevTimer);
    setTtsToasts((prev) => ({
      ...prev,
      [targetId]: { message: msg, visible: true }
    }));
    ttsToastTimersRef.current[targetId] = setTimeout(() => {
      setTtsToasts((prev) => ({
        ...prev,
        [targetId]: prev[targetId] ? { ...prev[targetId], visible: false } : { message: '', visible: false }
      }));
      delete ttsToastTimersRef.current[targetId];
    }, 1200);
  };

  return {
    liveAnnouncement,
    liveAnnouncementSeq,
    announceLive,
    viewportSize,
    isFullscreen,
    ttsToasts,
    setTtsToasts,
    ttsToastTimersRef,
    showTtsToast
  };
}
