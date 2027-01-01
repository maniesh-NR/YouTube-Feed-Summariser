import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTranslatedTranscriptTtsProgress
} from '../userscript-helpers';
import {
  loadUserscriptVmHarness
} from './vm-harness';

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
