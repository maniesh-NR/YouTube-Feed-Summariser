import { createSignal } from 'solid-js';
import { formatTranscriptAsSrt, formatTranscriptAsVtt } from '../../utils/userscript-helpers';

export const TRANSCRIPT_HIDE_SPONSORS_KEY = 'ytais_transcript_hide_sponsors';
export const TRANSCRIPT_COMPACT_DENSITY_KEY = 'ytais_transcript_compact_density';

function loadBoolPref(key: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

const [sharedHideSponsors, setSharedHideSponsors] = createSignal<boolean>(
  loadBoolPref(TRANSCRIPT_HIDE_SPONSORS_KEY)
);

const [sharedCompactDensity, setSharedCompactDensity] = createSignal<boolean>(
  loadBoolPref(TRANSCRIPT_COMPACT_DENSITY_KEY)
);

export const useHideSponsorsPref = () => sharedHideSponsors;

export function persistHideSponsorsPref(next: boolean): void {
  setSharedHideSponsors(next);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(TRANSCRIPT_HIDE_SPONSORS_KEY, next ? 'true' : 'false');
    }
  } catch {}
}

export const useCompactDensityPref = () => sharedCompactDensity;

export function persistCompactDensityPref(next: boolean): void {
  setSharedCompactDensity(next);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(TRANSCRIPT_COMPACT_DENSITY_KEY, next ? 'true' : 'false');
    }
  } catch {}
}

export function triggerSubtitleDownload(
  ext: 'srt' | 'vtt',
  sourceText: string,
  videoTitle: string,
  videoId: string,
  onShowToast: (msg: string, targetVideoId?: string | null) => void
): void {
  const content = ext === 'vtt' ? formatTranscriptAsVtt(sourceText) : formatTranscriptAsSrt(sourceText);
  if (!content) {
    onShowToast('No timestamped cues available to export');
    return;
  }
  const safeTitle =
    (videoTitle || videoId || 'transcript')
      .replace(/[/\\?%*:|"<>]/g, '-')
      .slice(0, 60)
      .trim() || 'transcript';
  const mime = ext === 'vtt' ? 'text/vtt;charset=utf-8' : 'application/x-subrip;charset=utf-8';
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  let a: HTMLAnchorElement | null = null;
  try {
    a = document.createElement('a');
    a.href = url;
    a.download = `${safeTitle}.${ext}`;
    document.body.appendChild(a);
    a.click();
  } finally {
    setTimeout(() => {
      try {
        if (a && a.parentNode) a.parentNode.removeChild(a);
      } catch {}
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }, 500);
  }
  onShowToast(`Exported transcript as .${ext}`);
}
