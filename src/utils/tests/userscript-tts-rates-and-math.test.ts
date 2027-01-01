import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanTextForSpeech,
  getGranularTtsRates,
  getSpeedIndicatorType,
  clampPitch,
  formatSummaryExportJson,
  computeWaveformAmplitudes,
  normalizeHistoryTabVisibility,
  shouldShowHistoryTab,
  normalizeResponseRating,
  buildResponseRatingKey,
  applyResponseRating,
  formatMathSymbolsInText
} from '../userscript-helpers';

test('getGranularTtsRates provides strictly 0.25x steps', () => {
  const rates = getGranularTtsRates();
  assert.deepEqual(rates, [0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0]);
  for (let i = 1; i < rates.length; i++) {
    const diff = Math.round((rates[i] - rates[i - 1]) * 100) / 100;
    assert.equal(diff, 0.25, `Step between ${rates[i - 1]} and ${rates[i]} is exactly 0.25x`);
  }
});

test('getSpeedIndicatorType classifies speed presets accurately', () => {
  assert.equal(getSpeedIndicatorType(1.0), 'speed-normal');
  assert.equal(getSpeedIndicatorType(1.25), 'speed-boost');
  assert.equal(getSpeedIndicatorType(2.0), 'speed-boost');
  assert.equal(getSpeedIndicatorType(0.75), 'speed-slow');
  assert.equal(getSpeedIndicatorType(0.5), 'speed-slow');
});

test('clampPitch validates and bounds voice pitch within 0.5x to 2.0x', () => {
  assert.equal(clampPitch(1.0), 1.0, 'Baseline pitch is 1.0');
  assert.equal(clampPitch(0.5), 0.5, 'Minimum pitch boundary is 0.5');
  assert.equal(clampPitch(2.0), 2.0, 'Maximum pitch boundary is 2.0');
  assert.equal(clampPitch(0.2), 0.5, 'Sub-minimum pitch clamps to 0.5');
  assert.equal(clampPitch(3.5), 2.0, 'Super-maximum pitch clamps to 2.0');
  assert.equal(clampPitch(NaN), 1.0, 'NaN defaults safely to 1.0');
  assert.equal(clampPitch(Infinity), 1.0, 'Infinity defaults safely to 1.0');
  assert.equal(clampPitch(-Infinity), 1.0, '-Infinity defaults safely to 1.0');
  assert.equal(clampPitch(null), 1.0, 'Null defaults safely to 1.0');
  assert.equal(clampPitch(undefined), 1.0, 'Undefined defaults safely to 1.0');
  assert.equal(clampPitch('1.75'), 1.75, 'String representations parse and clamp accurately');
});

test('formatSummaryExportJson generates valid JSON with video title, channel, and processing mode', () => {
  const jsonStr = formatSummaryExportJson({
    videoId: 'abc123xyz',
    videoTitle: 'Quantum Computing Deep Dive',
    channel: 'Tech Architecture Network',
    mode: 'transcript',
    processingMode: 'deep',
    model: 'gemini-3.8-flash',
    text: '## Detailed Summary\nChronological overview of quantum gate latency.',
    factCheck: 'All quantum telemetry claims verified against peer reviews.',
    citations: [{ uri: 'https://arxiv.org/abs/2301.00000', title: 'Quantum Telemetry Preprint' }],
    followUpQuestions: [
      {
        question: 'What is the coherence time?',
        answer: 'Measured coherence time exceeds 120 microseconds [04:12].',
        sources: [{ uri: 'https://arxiv.org/abs/2301.00000', title: 'Paper Citation' }]
      }
    ],
    ttsRate: 1.25,
    ttsVolume: 0.85,
    ttsPitch: 1.15,
    ttsVoice: 'ai:Zephyr'
  });

  const parsed = JSON.parse(jsonStr);
  assert.equal(parsed.generator, 'YouTube Feed Summariser (Gemini)');
  assert.equal(parsed.metadata.videoId, 'abc123xyz');
  assert.equal(parsed.metadata.videoTitle, 'Quantum Computing Deep Dive');
  assert.equal(parsed.metadata.channel, 'Tech Architecture Network');
  assert.equal(parsed.metadata.processingMode, 'deep');
  assert.equal(parsed.metadata.mode, 'transcript');
  assert.equal(parsed.metadata.model, 'gemini-3.8-flash');
  assert.equal(parsed.metadata.ttsSettings.pitch, 1.15);
  assert.equal(parsed.metadata.ttsSettings.rate, 1.25);
  assert.equal(parsed.metadata.ttsSettings.volume, 0.85);
  assert.equal(parsed.metadata.ttsSettings.voice, 'ai:Zephyr');
  assert.equal(parsed.content.factCheck, 'All quantum telemetry claims verified against peer reviews.');
  assert.equal(parsed.content.citations.length, 1);
  assert.equal(parsed.content.followUpQuestions.length, 1);
  assert.equal(parsed.content.followUpQuestions[0].question, 'What is the coherence time?');
});

test('computeWaveformAmplitudes generates dynamic voice frequency bands and responds to playback state', () => {
  const idleAmps = computeWaveformAmplitudes({ isPlaying: false, barCount: 8 });
  assert.equal(idleAmps.length, 8, 'Returns requested bar count');
  assert.ok(idleAmps.every((a) => a === 0.08), 'All bars return resting baseline (0.08) when idle');

  const mutedAmps = computeWaveformAmplitudes({ isPlaying: true, volume: 0, barCount: 8 });
  assert.ok(mutedAmps.every((a) => a === 0.08), 'All bars return flatline when volume is zero');

  const activeAmps = computeWaveformAmplitudes({
    isPlaying: true,
    volume: 1.0,
    pitch: 1.0,
    rate: 1.0,
    timestamp: 1000,
    barCount: 12
  });
  assert.equal(activeAmps.length, 12);
  assert.ok(activeAmps.some((a) => a > 0.15), 'Active speech produces elevated amplitudes above baseline');
  assert.ok(activeAmps.every((a) => a >= 0.08 && a <= 1.0), 'All amplitudes remain strictly clamped in [0.08, 1.0]');

  const lowPitchAmps = computeWaveformAmplitudes({
    isPlaying: true,
    volume: 1.0,
    pitch: 0.5,
    rate: 1.0,
    timestamp: 2500,
    barCount: 10
  });
  const highPitchAmps = computeWaveformAmplitudes({
    isPlaying: true,
    volume: 1.0,
    pitch: 2.0,
    rate: 1.0,
    timestamp: 2500,
    barCount: 10
  });
  const lowTrebleEnergy = lowPitchAmps.slice(-3).reduce((acc, v) => acc + v, 0);
  const highTrebleEnergy = highPitchAmps.slice(-3).reduce((acc, v) => acc + v, 0);
  assert.ok(highTrebleEnergy > lowTrebleEnergy, 'High pitch shifts formant resonance towards upper frequency bands');

  const normalAmp = computeWaveformAmplitudes({ isPlaying: true, timestamp: 3000, boundaryPulse: 0, barCount: 6 });
  const pulsedAmp = computeWaveformAmplitudes({ isPlaying: true, timestamp: 3000, boundaryPulse: 0.8, barCount: 6 });
  const normalSum = normalAmp.reduce((a, b) => a + b, 0);
  const pulsedSum = pulsedAmp.reduce((a, b) => a + b, 0);
  assert.ok(pulsedSum > normalSum, 'Syllable boundary pulse increases speech amplitude attack');
});

test('normalizeHistoryTabVisibility and shouldShowHistoryTab enforce visibility modes', () => {
  assert.equal(normalizeHistoryTabVisibility('always'), 'always');
  assert.equal(normalizeHistoryTabVisibility('with_tabs'), 'with_tabs');
  assert.equal(normalizeHistoryTabVisibility('never'), 'never');
  assert.equal(normalizeHistoryTabVisibility('invalid'), 'always');

  assert.equal(shouldShowHistoryTab({ visibility: 'always', cachedCount: 3, activeTabCount: 0 }), true);
  assert.equal(shouldShowHistoryTab({ visibility: 'always', cachedCount: 0, activeTabCount: 2 }), false);

  assert.equal(shouldShowHistoryTab({ visibility: 'with_tabs', cachedCount: 3, activeTabCount: 0 }), false);
  assert.equal(shouldShowHistoryTab({ visibility: 'with_tabs', cachedCount: 3, activeTabCount: 1 }), true);

  assert.equal(shouldShowHistoryTab({ visibility: 'never', cachedCount: 5, activeTabCount: 3 }), false);
});

test('response rating helpers toggle, switch, and preserve notes cleanly', () => {
  assert.equal(normalizeResponseRating('up'), 'up');
  assert.equal(normalizeResponseRating('down'), 'down');
  assert.equal(normalizeResponseRating('other'), null);
  assert.equal(buildResponseRatingKey('vid_1', 'summary'), 'vid_1:summary:main');
  assert.equal(buildResponseRatingKey('vid_1', 'followup', 'turn_2'), 'vid_1:followup:turn_2');

  let map: Record<string, any> = {};
  const upRes = applyResponseRating(map, { videoId: 'vid_1', targetType: 'summary', rating: 'up', timestamp: 100 });
  assert.equal(upRes.record?.rating, 'up');
  map = upRes.nextMap;
  assert.equal(Object.keys(map).length, 1);

  const downRes = applyResponseRating(map, { videoId: 'vid_1', targetType: 'summary', rating: 'down', note: 'Inaccurate', timestamp: 200 });
  assert.equal(downRes.record?.rating, 'down');
  assert.equal(downRes.record?.note, 'Inaccurate');
  map = downRes.nextMap;

  const toggleOff = applyResponseRating(map, { videoId: 'vid_1', targetType: 'summary', rating: 'down' });
  assert.equal(toggleOff.record, null);
  assert.equal(Object.keys(toggleOff.nextMap).length, 0);
});

test('formatMathSymbolsInText converts LaTeX scientific symbols without breaking currency', () => {
  const boilingSample =
    'At 4,300 meters, atmospheric pressure drops significantly, causing the boiling point of water to fall from the sea-level standard of $100^\\circ\\text{C}$ to approximately $87^\\circ\\text{C}$.';
  const formatted = formatMathSymbolsInText(boilingSample);
  assert.equal(
    formatted,
    'At 4,300 meters, atmospheric pressure drops significantly, causing the boiling point of water to fall from the sea-level standard of 100°C to approximately 87°C.'
  );

  assert.equal(formatMathSymbolsInText('$E = mc^2$ and $\\text{H}_2\\text{O}$ at $\\approx 25^\\circ\\text{C}$'), 'E = mc² and H₂O at ≈ 25°C');
  assert.equal(formatMathSymbolsInText('$\\alpha \\le \\beta \\pm 0.5$ and $\\frac{a}{b}$'), 'α ≤ β ± 0.5 and a/b');

  assert.equal(
    formatMathSymbolsInText('Sodium cells cost $0.30/kg vs $18/kg, saving between $100 and $200 per pack.'),
    'Sodium cells cost $0.30/kg vs $18/kg, saving between $100 and $200 per pack.'
  );

  assert.equal(formatMathSymbolsInText('Cooling curve \\( f(T) = (100^\\circ\\text{C}) - 13^\\circ\\text{C} \\)'), 'Cooling curve f(T) = (100°C) - 13°C');

  const spoken = cleanTextForSpeech('Standard boiling point is $100^\\circ\\text{C}$ to $87^\\circ\\text{C}$.');
  assert.ok(spoken.includes('100°C') && spoken.includes('87°C') && !spoken.includes('\\circ'));
});
