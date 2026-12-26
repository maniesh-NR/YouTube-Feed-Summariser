import { createEffect, on, onCleanup, onMount, type Accessor, type Setter } from 'solid-js';
import {
  SIM_CACHE_DATA_KEY,
  SIM_CACHE_INDEX_KEY,
  SIM_POD_INDEX_KEY,
  SIM_POD_PREFIX,
  SIM_STORAGE_SCHEMA_KEY,
  getBrowserLocalStorage,
  loadAllSimPodcasts,
  loadSimClosedSummaries
} from '../utils/simulator-storage';
import type { HistoryItem } from '../components/SimulatorTypes';
import type { PodcastEpisode } from '../utils/userscript-helpers';

export interface UseSimStorageSyncParams {
  storageBootResultRef: { current: { deferred?: boolean; schemaVersion?: number; corruptedDetected?: boolean } | null };
  openWindowsRef: { current: Record<string, { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }> };
  openWindows: Accessor<Record<string, { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }>>;
  simulatedYouTubeTheme: Accessor<'light' | 'dark'>;
  syncYouTubeTheme: Accessor<Record<string, boolean>>;
  setClosedSummaries: Setter<HistoryItem[]>;
  setPodcastEpisodes: Setter<Record<string, PodcastEpisode | null>>;
  setReadabilityTheme: Setter<{ [id: string]: 'light' | 'dark' | 'sepia' | 'system' }>;
  announceLive: (msg: string) => void;
}

export function useSimStorageSync(params: UseSimStorageSyncParams) {
  onMount(() => {
    const boot = params.storageBootResultRef.current;
    if (boot?.deferred) {
      params.announceLive(
        `Storage created by a newer schema (v${boot.schemaVersion}); persistent writes safely deferred.`
      );
    } else if (boot?.corruptedDetected) {
      params.announceLive('Recovered simulator storage from corrupted cache entries.');
    }
    if (typeof window === 'undefined') return;
    const onStorageSync = (evt: StorageEvent) => {
      if (evt.storageArea !== window.localStorage) return;
      const k = evt.key;
      if (
        k === null ||
        k === SIM_CACHE_DATA_KEY ||
        k === SIM_CACHE_INDEX_KEY ||
        k === SIM_STORAGE_SCHEMA_KEY
      ) {
        const refreshed = loadSimClosedSummaries(
          getBrowserLocalStorage(),
          Object.keys(params.openWindowsRef.current),
          { reconcile: false }
        );
        params.setClosedSummaries(refreshed.items);
      }
      if (k === null || k === SIM_POD_INDEX_KEY || k.startsWith(SIM_POD_PREFIX)) {
        const remotePods = loadAllSimPodcasts(getBrowserLocalStorage()).episodes;
        params.setPodcastEpisodes((prev) => {
          const next: Record<string, PodcastEpisode | null> = {};
          for (const [vid, ep] of Object.entries(prev)) {
            if (params.openWindowsRef.current[vid]) {
              next[vid] = ep;
            }
          }
          for (const [vid, ep] of Object.entries(remotePods)) {
            if (!params.openWindowsRef.current[vid] || !next[vid]) {
              next[vid] = ep;
            }
          }
          return next;
        });
      }
    };
    window.addEventListener('storage', onStorageSync);
    onCleanup(() => window.removeEventListener('storage', onStorageSync));
  });

  createEffect(
    on(
      () => [params.simulatedYouTubeTheme(), params.syncYouTubeTheme(), params.openWindows()],
      () => {
        params.setReadabilityTheme((prev) => {
          const next = { ...prev };
          Object.keys(params.openWindows()).forEach((id) => {
            if (params.syncYouTubeTheme()[id] !== false) {
              next[id] = params.simulatedYouTubeTheme();
            }
          });
          return next;
        });
        if (typeof document !== 'undefined') {
          if (params.simulatedYouTubeTheme() === 'dark') {
            document.documentElement.setAttribute('dark', '');
          } else {
            document.documentElement.removeAttribute('dark');
          }
        }
      }
    )
  );
}
