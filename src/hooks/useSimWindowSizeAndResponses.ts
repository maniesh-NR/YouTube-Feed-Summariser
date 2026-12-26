import { createEffect, createMemo, createSignal, on, onCleanup, type Accessor, type Setter } from 'solid-js';
import {
  applyResponseRating,
  buildResponseRatingKey,
  safeWatchUrl,
  type ResponseRatingRecord
} from '../utils/userscript-helpers';
import { copyTextWithFallback } from '../utils/clipboard';

export interface UseSimWindowSizeAndResponsesParams {
  openWindows: Accessor<Record<string, { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }>>;
  windowContainerRefs: { current: Record<string, HTMLDivElement | null> };
  setWindowSizeMap: Setter<Record<string, { width: number; height: number }>>;
  responseRatings: Accessor<Record<string, ResponseRatingRecord>>;
  setResponseRatings: Setter<Record<string, ResponseRatingRecord>>;
  scheduleTrackedMiscTimer: (cb: () => void, ms: number) => void;
  announceLive: (msg: string) => void;
}

export function useSimWindowSizeAndResponses(params: UseSimWindowSizeAndResponsesParams) {
  const openWindowIdsKey = createMemo(() =>
    Object.entries(params.openWindows())
      .filter(([, w]) => !w.minimized)
      .map(([id]) => id)
      .sort()
      .join(',')
  );

  createEffect(
    on(
      () => [openWindowIdsKey()],
      () => {
        if (typeof ResizeObserver === 'undefined') return;
        const observers: ResizeObserver[] = [];
        const ids = openWindowIdsKey() ? openWindowIdsKey().split(',') : [];
        ids.forEach((id) => {
          const el = params.windowContainerRefs.current[id];
          if (!el) return;
          const ro = new ResizeObserver((entries) => {
            for (const entry of entries) {
              const w = Math.round(entry.contentRect.width);
              const h = Math.round(entry.contentRect.height);
              if (w > 0 && h > 0) {
                params.setWindowSizeMap((prev) => {
                  const cur = prev[id];
                  if (cur && cur.width === w && cur.height === h) return prev;
                  return { ...prev, [id]: { width: w, height: h } };
                });
              }
            }
          });
          ro.observe(el);
          observers.push(ro);
        });
        onCleanup(() => {
          observers.forEach((o) => o.disconnect());
        });
      }
    )
  );

  const handleRateResponse = (
    videoId: string,
    targetType: 'summary' | 'transcript' | 'followup',
    rating: 'up' | 'down',
    targetId = 'main',
    note?: string
  ) => {
    const key = buildResponseRatingKey(videoId, targetType, targetId);
    const existing = params.responseRatings()[key];
    const toggledOff = existing && existing.rating === rating && note === undefined;
    params.setResponseRatings((prev) => {
      const { nextMap } = applyResponseRating(prev, {
        videoId,
        targetType,
        targetId,
        rating,
        note
      });
      return nextMap;
    });
    if (note !== undefined) {
      params.announceLive('Rating feedback saved');
    } else if (toggledOff) {
      params.announceLive('Rating cleared');
    } else {
      params.announceLive(rating === 'up' ? 'Thumbs up rating saved' : 'Thumbs down rating saved');
    }
  };

  const [copiedVideoId, setCopiedVideoId] = createSignal<string | null>(null);
  const copyVideoUrl = async (videoId: string) => {
    const url = safeWatchUrl(videoId);
    if (!url) {
      params.announceLive('Invalid video URL');
      return;
    }
    const res = await copyTextWithFallback(url);
    if (res.ok) {
      setCopiedVideoId(videoId);
      params.announceLive('Copied video URL to clipboard');
      params.scheduleTrackedMiscTimer(() => setCopiedVideoId((curr) => (curr === videoId ? null : curr)), 2000);
    } else {
      params.announceLive('Clipboard write permission denied by browser');
    }
  };

  return {
    handleRateResponse,
    copiedVideoId,
    copyVideoUrl
  };
}
