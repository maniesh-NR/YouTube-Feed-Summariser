import { onCleanup, onMount, type Setter } from 'solid-js';
import { copyTextWithFallback } from '../utils/clipboard';

export interface UseSimUserscriptCopyParams {
  isMountedRef: { current: boolean };
  setCopied: Setter<boolean>;
  setTestRunning: Setter<boolean>;
  setTestOutput: Setter<string | null>;
  scheduleTrackedMiscTimer: (cb: () => void, ms: number) => void;
  announceLive: (msg: string) => void;
}

export function useSimUserscriptCopy(params: UseSimUserscriptCopyParams) {
  const userscriptSourceRef: { current: string | null } = { current: null };

  onMount(() => {
    let active = true;
    fetch('/youtube-feed-summariser.user.js')
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((txt) => {
        if (active && txt) userscriptSourceRef.current = txt;
      })
      .catch(() => {});
    onCleanup(() => {
      active = false;
    });
  });

  const copyUserscriptCode = async () => {
    try {
      let txt = userscriptSourceRef.current;
      if (!txt) {
        const res = await fetch('/youtube-feed-summariser.user.js');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        txt = await res.text();
        userscriptSourceRef.current = txt;
      }
      const result = await copyTextWithFallback(txt);
      if (result.ok) {
        params.setCopied(true);
        params.announceLive('Copied userscript to clipboard');
        params.scheduleTrackedMiscTimer(() => params.setCopied(false), 2500);
      } else {
        params.announceLive('Clipboard write permission denied by browser');
      }
    } catch {
      params.announceLive('Unable to copy userscript automatically');
    }
  };

  const runAllTestsFrontend = async () => {
    params.setTestRunning(true);
    params.setTestOutput('Simulating 5-suite verification overview...\n');
    try {
      await new Promise((r) => setTimeout(r, 400));
      if (!params.isMountedRef.current) return;
      params.setTestOutput((prev) => (prev || '') + 'Suite 1: Menu Integration, UI Mechanics, TTS Voices, Timestamp Jump & Personas\n');
      await new Promise((r) => setTimeout(r, 400));
      if (!params.isMountedRef.current) return;
      params.setTestOutput((prev) => (prev || '') + 'Suite 2: Caching & Cross-Tab Synchronization\n');
      await new Promise((r) => setTimeout(r, 400));
      if (!params.isMountedRef.current) return;
      params.setTestOutput((prev) => (prev || '') + 'Suite 3: Gemini API Pipeline, Options, & Transcripts\n');
      await new Promise((r) => setTimeout(r, 400));
      if (!params.isMountedRef.current) return;
      params.setTestOutput((prev) => (prev || '') + 'Suite 4: YouTube Ask Provider & Image Pipeline\n');
      await new Promise((r) => setTimeout(r, 400));
      if (!params.isMountedRef.current) return;
      params.setTestOutput((prev) => (prev || '') + 'Suite 5 + Node Unit Tests: React Simulator Parity, Zero-Drift Userscript Check & Mobile 375px\n\n');
      params.setTestOutput((prev) => (prev || '') + 'Run `npm run test:all` in terminal for live syntax, unit, and Playwright Chromium assertions.');
    } finally {
      if (params.isMountedRef.current) {
        params.setTestRunning(false);
      }
    }
  };

  return {
    copyUserscriptCode,
    runAllTestsFrontend
  };
}
