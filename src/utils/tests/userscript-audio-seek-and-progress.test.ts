import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {
  shouldPausePodcastForVoiceInput,
  resolveWindowKeyboardShortcut,
  computeTtsSentenceOffsets,
  findSentenceIndexForCharOffset,
  computeTranslatedTranscriptTtsProgress
} from '../userscript-helpers';
import {
  loadUserscriptVmHarness
} from './vm-harness';

test('110. 3C-AUD-03: Genuine post-seek synthesis-unavailable and synthesis-failed errors surface immediately while stale/cancellation errors stay suppressed', async () => {
  const spoken: any[] = [];
  const vmEnv = loadUserscriptVmHarness({
    gmValues: { lastTtsVoice: 'browser:Google US English' },
    speechSynthesis: {
      getVoices: () => [{ name: 'Google US English', lang: 'en-US', localService: false }],
      speak: (utt: any) => spoken.push(utt),
      cancel: () => {},
      pause: () => {},
      resume: () => {}
    }
  });
  const { u } = vmEnv;
  const win = new u.SummaryWindow('vid_aud03', 'Error Honest Seek');
  win.status = 'done';
  win.text = 'First sentence. Second sentence. Third sentence.';
  const toasts: string[] = [];
  win.showTtsFeedback = (m: string) => toasts.push(String(m));

  await win.startTts();
  const utt1 = spoken[0];
  assert.equal(win.ttsState, 'playing');

  // Step forward immediately via skipTts -> supersedes utt1 with utt2
  win.skipTts(5);
  assert.equal(spoken.length, 2);
  const utt2 = spoken[1];

  // Stale error on utt1 must still be ignored cleanly
  utt1.onerror?.({ error: 'synthesis-unavailable' });
  assert.equal(win.ttsState, 'playing');
  assert.equal(toasts.some((t) => /unavailable/i.test(t)), false);

  // Genuine synthesis-unavailable on CURRENT utt2 immediately after seek MUST NOT be hidden for 1.2s
  utt2.onerror?.({ error: 'synthesis-unavailable' });
  assert.equal(win.ttsState, 'idle');
  assert.equal(
    toasts.some((t) => /unavailable/i.test(t)),
    true,
    'Genuine active synthesis-unavailable immediately after seek must surface error feedback'
  );

  // Rewind while playing, then verify canceled error is suppressed while active synthesis-failed surfaces immediately
  await win.startTts();
  win.skipTts(5);
  const uttRewound = spoken[spoken.length - 1];
  const toastCountBeforeCancel = toasts.length;
  uttRewound.onerror?.({ error: 'canceled' });
  assert.equal(toasts.slice(toastCountBeforeCancel).some((t) => /⚠/.test(t)), false, 'Canceled error must remain suppressed');

  await win.startTts();
  win.rewindTts(5);
  const uttFailed = spoken[spoken.length - 1];
  const toastCountBeforeFail = toasts.length;
  uttFailed.onerror?.({ error: 'synthesis-failed' });
  assert.equal(win.ttsState, 'idle');
  assert.equal(
    toasts.slice(toastCountBeforeFail).some((t) => /⚠.*unavailable/i.test(t)),
    true,
    'Genuine active synthesis-failed after rewind must surface error feedback'
  );

  win.close();
});

test('111. 3C-R1-AUD-01: Idle sibling window settled podcastAudioPrefetch cache is preserved across exclusivity while in-flight XHRs abort', async () => {
  const xhrList: Array<{ abortCount: number; resolve: (b64: string) => void }> = [];
  const fakeWav = Buffer.from([1, 2, 3, 4]).toString('base64');

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k_pref', name: 'Test', key: 'AIzaTestPrefetchKey' }],
      lastKeyId: 'k_pref',
      lastTtsVoice: 'browser:Google US English',
      podcast_synthesis_mode: 'gemini_tts'
    },
    speechSynthesis: {
      getVoices: () => [{ name: 'Google US English', lang: 'en-US', localService: false }],
      speak: () => {},
      cancel: () => {},
      pause: () => {},
      resume: () => {}
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/decisions')) {
        const t = setTimeout(
          () => opts.onload?.({ status: 200, responseText: JSON.stringify({ answers: { route: { choice: 'gemini-3.8-flash-tts' } } }) }),
          2
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        const rec = {
          abortCount: 0,
          resolve: (b64: string) =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: b64 } }] } }]
              })
            })
        };
        xhrList.push(rec);
        return {
          abort: () => {
            rec.abortCount += 1;
            opts.onabort?.();
          }
        };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 2);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u } = vmEnv;
  const w1 = new u.SummaryWindow('vid_aud01_a', 'Window A');
  const w2 = new u.SummaryWindow('vid_aud01_b', 'Window B');
  w1.status = 'done';
  w1.text = 'Window A summary text.';
  w2.status = 'done';
  w2.text = 'Window B summary text.';
  w2.podcastHosts = [
    { id: 'h1', name: 'Alex', role: 'Host', voiceName: 'Kore', pitch: 1.0, color: '#8ab4f8' },
    { id: 'h2', name: 'Sam', role: 'Co-Host', voiceName: 'Puck', pitch: 0.95, color: '#81c995' }
  ];

  // Prefetch turn 1 on w2 while w2 stays idle, and let it settle
  const pTurn1 = w2.prefetchPodcastTurnAudio({ speaker: 'Alex', voiceName: 'Kore', text: 'Cached reusable audio line.', pitch: 1.0 });
  for (let i = 0; i < 40 && xhrList.length < 1; i++) await new Promise((r) => setTimeout(r, 10));
  xhrList[0].resolve(fakeWav);
  const dataUrl1 = await pTurn1;
  assert.ok(String(dataUrl1).startsWith('data:audio/'));
  assert.equal(w2.podcastStatus, 'idle');
  assert.equal(w2.podcastAudioPrefetch.size, 1);

  // Starting TTS on w1 must NOT consider idle w2 with settled cache as active podcast, and must NOT wipe w2's cache!
  await w1.startTts();
  assert.equal(w2.podcastAudioPrefetch.size, 1, 'Settled podcast cache on idle sibling window must survive another window starting TTS');

  // Now launch an in-flight prefetch on w2 and call abortPendingPodcastAudioRequests -> in-flight aborts, settled cache stays!
  w2.prefetchPodcastTurnAudio({ speaker: 'Alex', voiceName: 'Kore', text: 'Inflight uncached line.', pitch: 1.0 });
  for (let i = 0; i < 40 && xhrList.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(w2.podcastAudioPrefetch.size, 2);

  w2.abortPendingPodcastAudioRequests();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(xhrList[1].abortCount, 1, 'In-flight prefetch XHR must abort cleanly');
  assert.equal(xhrList[0].abortCount, 0, 'Settled prefetch entry must not abort');
  assert.equal(w2.podcastAudioPrefetch.size, 1, 'Settled cached audio entry stays preserved after aborting pending requests');

  w1.close();
  w2.close();
  assert.equal(w2.podcastAudioPrefetch.size, 0, 'close() clears podcastAudioPrefetch cache');
});

test('112. 3C-R1-AUD-04: Userscript rewindTts & skipTts use translatedText, preserve paused state, and update transcript cue/progress', async () => {
  const spoken: any[] = [];
  let cancelCount = 0;
  const vmEnv = loadUserscriptVmHarness({
    gmValues: { lastTtsVoice: 'browser:Google US English' },
    speechSynthesis: {
      getVoices: () => [{ name: 'Google US English', lang: 'en-US', localService: false }],
      speak: (utt: any) => spoken.push(utt),
      cancel: () => {
        cancelCount += 1;
      },
      pause: () => {},
      resume: () => {}
    }
  });
  const { u, makeStub } = vmEnv;
  const win = new u.SummaryWindow('vid_aud04', 'Translated Seek');
  win.status = 'done';
  win.mode = 'summary';
  win.text = 'Original first. Original second. Original third.';
  win.translatedText = 'Traduit un. Traduit deux. Traduit trois.';
  win.translationActive = true;

  await win.startTts();
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].text, 'Traduit un. Traduit deux. Traduit trois.');

  // Pause and skip forward while paused -> MUST stay paused, MUST NOT auto-speak, MUST step sentenceIndex on translated text
  win.pauseTts();
  assert.equal(win.ttsState, 'paused');
  const cancelBeforeSkip = cancelCount;
  const spokenBeforePausedSkip = spoken.length;
  win.skipTts(5);
  assert.equal(win.ttsState, 'paused', 'skipTts while paused must preserve paused state');
  assert.equal(spoken.length, spokenBeforePausedSkip, 'skipTts while paused must NOT call speechSynthesis.speak immediately');
  assert.ok(cancelCount > cancelBeforeSkip);
  assert.equal(win.ttsSentenceIndex, 1);

  // Resume must restart cleanly from stepped translated sentence 1 ('Traduit deux. Traduit trois.')
  win.resumeTts();
  assert.equal(win.ttsState, 'playing');
  assert.equal(spoken.length, spokenBeforePausedSkip + 1);
  assert.equal(spoken[spoken.length - 1].text, 'Traduit deux. Traduit trois.');

  // Rewind while paused on second sentence -> back to index 0 ('Traduit un...')
  win.pauseTts();
  win.rewindTts(5);
  assert.equal(win.ttsState, 'paused', 'rewindTts while paused must preserve paused state');
  assert.equal(win.ttsSentenceIndex, 0);
  win.resumeTts();
  assert.equal(spoken[spoken.length - 1].text, 'Traduit un. Traduit deux. Traduit trois.');

  // Transcript mode with translated text + cues + progress preservation across paused step
  const txWin = new u.SummaryWindow('vid_aud04_tx', 'Transcript Translated Seek');
  txWin.status = 'done';
  txWin.mode = 'transcript';
  txWin.text = '[00:00] English one.\n[00:15] English two.\n[00:30] English three.';
  txWin.translatedText = '[00:00] Francais un.\n[00:15] Francais deux.\n[00:30] Francais trois.';
  txWin.translationActive = true;
  txWin.bodyEl = makeStub('div');

  await txWin.startTts();
  assert.ok(spoken[spoken.length - 1].text.includes('Francais un'));
  txWin.pauseTts();
  const spokenBeforeTxSkip = spoken.length;
  txWin.skipTts(5);
  assert.equal(txWin.ttsState, 'paused');
  assert.equal(spoken.length, spokenBeforeTxSkip);
  assert.equal(txWin.currentSpeakingCue?.tsStr, '[00:15]', 'Paused skip must update current transcript cue highlight');
  assert.ok((txWin._ttsProgressState?.elapsedBeforePauseMs || 0) > 0, 'Paused skip must advance stored elapsed progress');

  txWin.resumeTts();
  assert.equal(txWin.ttsState, 'playing');
  assert.equal(spoken[spoken.length - 1].text, 'at 15 seconds Francais deux. at 30 seconds Francais trois.');

  win.close();
  txWin.close();
});

test('113. 3C-R1-AUD-02 & 3C-R1-AUD-03: Simulator App.tsx integrates idle podcast mic guard and mode-isolated keyboard shortcuts', () => {
  const simAudioDir = path.resolve(process.cwd(), 'src/hooks/sim-audio');
  const simAudioFiles = fs.existsSync(simAudioDir)
    ? fs.readdirSync(simAudioDir).map((f) => fs.readFileSync(path.join(simAudioDir, f), 'utf8')).join('\n')
    : '';
  const appSrc =
    fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useSimController.ts'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useSimControllerCore.ts'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useSimTtsAndPodcastAudio.ts'), 'utf8') +
    '\n' +
    simAudioFiles +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useSimVoiceAndPodcastGen.ts'), 'utf8');
  for (const symbol of [
    'shouldPausePodcastForVoiceInput',
    'resolveWindowKeyboardShortcut',
    'computeTtsSentenceOffsets',
    'findSentenceIndexForCharOffset',
    "podcastStatusRef.current[videoId] !== 'playing'"
  ]) {
    assert.equal(appSrc.includes(symbol), true, `src/App.tsx must integrate ${symbol}`);
  }
});

test('114. computeTranslatedTranscriptTtsProgress tracks translated transcript segment advancement and matches userscript AUD-08 parity', () => {
  const translatedTx = [
    '[00:00] [Spanish] Bienvenidos al resumen tecnico.',
    '[00:15] [Music]',
    '[00:20] [Spanish] Arquitectura RISC-V de 128 nucleos.',
    '[00:45] [Spanish] Eficiencia energetica medida en servidores.',
    '[01:10] [Spanish] Conclusiones finales de benchmark.'
  ].join('\n');

  // Hidden in summary/podcast mode or when translationActive is false
  assert.equal(
    computeTranslatedTranscriptTtsProgress({
      mode: 'summary',
      translationActive: true,
      translatedText: translatedTx,
      ttsStatus: 'playing'
    }).visible,
    false
  );
  assert.equal(
    computeTranslatedTranscriptTtsProgress({
      mode: 'podcast',
      translationActive: true,
      translatedText: translatedTx,
      ttsStatus: 'playing'
    }).visible,
    false
  );
  assert.equal(
    computeTranslatedTranscriptTtsProgress({
      mode: 'transcript',
      translationActive: false,
      translatedText: translatedTx,
      ttsStatus: 'playing'
    }).visible,
    false
  );

  // Visible at 0/4 when translated transcript is active & idle (with [Music] filtered by skipSilence=true)
  const idleProg = computeTranslatedTranscriptTtsProgress({
    mode: 'transcript',
    translationActive: true,
    translatedText: translatedTx,
    ttsStatus: 'idle',
    targetLanguage: 'Spanish',
    skipSilence: true
  });
  assert.equal(idleProg.visible, true);
  assert.equal(idleProg.totalSegments, 4);
  assert.equal(idleProg.currentSegment, 0);
  assert.equal(idleProg.percent, 0);
  assert.match(idleProg.summaryText, /Spanish · 0\/4/);

  // Playing cue 2 (lineIndex 2) -> segment 2 of 4 -> 50%
  const seg2Prog = computeTranslatedTranscriptTtsProgress({
    mode: 'transcript',
    translationActive: true,
    translatedText: translatedTx,
    ttsStatus: 'playing',
    activeLineIndex: 2,
    activeTimestamp: '[00:20]',
    targetLanguage: 'Spanish',
    skipSilence: true
  });
  assert.equal(seg2Prog.visible, true);
  assert.equal(seg2Prog.isPlaying, true);
  assert.equal(seg2Prog.currentSegment, 2);
  assert.equal(seg2Prog.totalSegments, 4);
  assert.equal(seg2Prog.percent, 50);
  assert.equal(seg2Prog.summaryText, 'Spanish · 2/4 · [00:20]');

  // Paused at final segment via timestamp fallback -> 4/4 -> 100%
  const seg4Paused = computeTranslatedTranscriptTtsProgress({
    mode: 'transcript',
    translationActive: true,
    translatedText: translatedTx,
    ttsStatus: 'paused',
    activeLineIndex: null,
    activeTimestamp: '[01:10]',
    targetLanguage: 'Spanish',
    skipSilence: true
  });
  assert.equal(seg4Paused.isPaused, true);
  assert.equal(seg4Paused.currentSegment, 4);
  assert.equal(seg4Paused.percent, 100);

  // skipSilence=false includes [Music] segment -> 5 totalSegments
  const allSegs = computeTranslatedTranscriptTtsProgress({
    mode: 'transcript',
    translationActive: true,
    translatedText: translatedTx,
    ttsStatus: 'playing',
    activeLineIndex: 2,
    skipSilence: false
  });
  assert.equal(allSegs.totalSegments, 5);
  assert.equal(allSegs.currentSegment, 3);
  assert.equal(allSegs.percent, 60);

  // AUD-08 VM Parity against youtube-feed-summariser.user.js
  const { u } = loadUserscriptVmHarness();
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(
        u.computeTranslatedTranscriptTtsProgress({
          mode: 'transcript',
          translationActive: true,
          translatedText: translatedTx,
          ttsStatus: 'playing',
          activeLineIndex: 2,
          activeTimestamp: '[00:20]',
          targetLanguage: 'Spanish',
          skipSilence: true
        })
      )
    ),
    seg2Prog
  );
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(
        u.computeTranslatedTranscriptTtsProgress({
          mode: 'summary',
          translationActive: true,
          translatedText: translatedTx,
          ttsStatus: 'playing'
        })
      )
    ),
    computeTranslatedTranscriptTtsProgress({
      mode: 'summary',
      translationActive: true,
      translatedText: translatedTx,
      ttsStatus: 'playing'
    })
  );
});

test('115. Userscript SummaryWindow header progress bar & minimize background audio setting lifecycle', async () => {
  const spoken: any[] = [];
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      lastTtsVoice: 'browser:Google US English'
    },
    speechSynthesis: {
      getVoices: () => [{ name: 'Google US English', lang: 'en-US', localService: false }],
      speak: (utt: any) => spoken.push(utt),
      cancel: () => {},
      pause: () => {},
      resume: () => {}
    }
  });
  const { u, makeStub } = vmEnv;
  const win = new u.SummaryWindow('vid_hdr_prog', 'Translated Progress Window');
  win.status = 'done';
  win.mode = 'transcript';
  win.text = '[00:00] English one.\n[00:15] English two.\n[00:30] English three.\n[00:45] English four.';
  win.translatedText = '[00:00] Espanol uno.\n[00:15] Espanol dos.\n[00:30] Espanol tres.\n[00:45] Espanol cuatro.';
  win.translatedLang = 'Spanish';
  win.translationActive = true;
  win.bodyEl = makeStub('div');
  win.headerTtsProgressWrap = makeStub('div');
  win.headerTtsProgressBarEl = makeStub('div');
  win.headerTtsProgressFillEl = makeStub('div');
  win.headerTtsProgressLabelEl = makeStub('span');

  win.renderBody();
  assert.equal(win.headerTtsProgressWrap.style.display, 'flex');
  assert.equal(win.headerTtsProgressBarEl.getAttribute('aria-valuenow'), '0');
  assert.equal(win.headerTtsProgressBarEl.getAttribute('aria-valuemax'), '4');

  await win.startTts();
  assert.equal(win.ttsState, 'playing');
  assert.equal(win.headerTtsProgressBarEl.getAttribute('aria-valuenow'), '1');
  assert.equal(win.headerTtsProgressFillEl.style.width, '25%');

  win.skipTts(5);
  assert.equal(win.headerTtsProgressBarEl.getAttribute('aria-valuenow'), '2');
  assert.equal(win.headerTtsProgressFillEl.style.width, '50%');

  // Minimize with continue_audio_on_minimize default true -> keeps TTS playing & advances cue
  assert.equal(u.getContinueAudioOnMinimize(), true);
  win.minimize();
  assert.equal(win.ttsState, 'playing');
  win.skipTts(5);
  assert.equal(win.currentSpeakingCue?.tsStr, '[00:30]');

  // Toggling setting off while minimized stops background TTS immediately
  u.setContinueAudioOnMinimize(false);
  assert.equal(win.ttsState, 'idle');

  // Clean up
  u.setContinueAudioOnMinimize(true);
  win.close();
});
