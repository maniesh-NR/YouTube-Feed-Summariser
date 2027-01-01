  // --- STORAGE & PERSISTENCE HELPERS ---
  function getStoredKeys() {
    let keys = GM_getValue('keys', null);
    if (!Array.isArray(keys)) {
      const legacy = GM_getValue('gemini_api_key', null);
      if (legacy && typeof legacy === 'string' && legacy.trim()) {
        keys = [{ id: 'k_' + Math.random().toString(36).slice(2, 8), name: 'Default', key: legacy.trim() }];
        safeGmSet('keys', keys);
        safeGmDelete('gemini_api_key');
      } else {
        keys = [];
      }
    }
    return keys;
  }

  function saveStoredKeys(keys) {
    safeGmSet('keys', keys);
  }

  function getGlobalOpts() {
    const merged = Object.assign({}, DEFAULT_OPTS, GM_getValue('opts', {}));
    merged.autoFactCheck = normalizeAutoFactCheckSetting(merged.autoFactCheck);
    return merged;
  }

  function saveGlobalOpts(opts) {
    safeGmSet('opts', Object.assign({}, DEFAULT_OPTS, opts || {}, {
      autoFactCheck: normalizeAutoFactCheckSetting(opts?.autoFactCheck)
    }), { retryWithEviction: false });
  }

  function getAutoStart() {
    return Boolean(GM_getValue('autoStart', false));
  }

  function setAutoStart(val) {
    safeGmSet('autoStart', Boolean(val), { retryWithEviction: false });
  }

  function getLastModel() {
    return GM_getValue('lastModel', CONFIG.defaultModel);
  }

  function setLastModel(m) {
    safeGmSet('lastModel', m, { retryWithEviction: false });
  }

  function getLastKeyId() {
    return GM_getValue('lastKeyId', '');
  }

  function setLastKeyId(id) {
    safeGmSet('lastKeyId', id, { retryWithEviction: false });
  }

  function getLastSource() {
    return GM_getValue('lastSource', 'video');
  }

  function setLastSource(s) {
    safeGmSet('lastSource', s, { retryWithEviction: false });
  }

  function getCustomModels() {
    return GM_getValue('customModels', []);
  }

  function addCustomModel(id) {
    const clean = String(id || '').trim();
    if (!clean) return;
    const list = getCustomModels();
    if (!list.includes(clean)) {
      list.push(clean);
      safeGmSet('customModels', list, { retryWithEviction: false });
    }
  }

  function removeCustomModel(id) {
    const list = getCustomModels().filter((m) => m !== id);
    safeGmSet('customModels', list, { retryWithEviction: false });
    return list;
  }

  function normalizeOutputLanguage(val) {
    const clean = String(val || '').replace(/[\r\n<>]/g, '').trim();
    return clean ? clean.slice(0, 48) : 'English';
  }

  function getOutputLanguage() {
    return normalizeOutputLanguage(GM_getValue('output_language', CONFIG.outputLanguage || 'English'));
  }

  function setOutputLanguage(lang) {
    const norm = normalizeOutputLanguage(lang);
    safeGmSet('output_language', norm, { retryWithEviction: false });
    CONFIG.outputLanguage = norm;
    return norm;
  }

  function getLastTtsVoice() {
    return GM_getValue('lastTtsVoice', CONFIG.defaultTtsVoice);
  }

  function setLastTtsVoice(v) {
    safeGmSet('lastTtsVoice', v, { retryWithEviction: false });
  }

  function getLastTtsVolume() {
    const val = GM_getValue('lastTtsVolume', 1.0);
    return typeof val === 'number' && !isNaN(val) ? Math.max(0, Math.min(1, val)) : 1.0;
  }

  function setLastTtsVolume(v) {
    const vol = typeof v === 'number' && !isNaN(v) ? Math.max(0, Math.min(1, v)) : 1.0;
    safeGmSet('lastTtsVolume', vol, { retryWithEviction: false });
  }

  function getLastTtsRate() {
    const val = GM_getValue('lastTtsRate', 1.0);
    return typeof val === 'number' && !isNaN(val) ? Math.max(0.5, Math.min(2.0, val)) : 1.0;
  }

  function setLastTtsRate(r) {
    const rate = typeof r === 'number' && !isNaN(r) ? Math.max(0.5, Math.min(2.0, r)) : 1.0;
    safeGmSet('lastTtsRate', rate, { retryWithEviction: false });
  }

  const TRANSCRIPT_SPEED_PRESETS = [1, 1.25, 1.5, 2];

  function getTranscriptSpeedRate(defaultRate = 1.0) {
    const val = GM_getValue('transcriptSpeedRate', defaultRate);
    const num = typeof val === 'number' && !isNaN(val) ? val : parseFloat(val);
    return isFinite(num) && num > 0 ? num : 1.0;
  }

  function setTranscriptSpeedRate(r) {
    const num = typeof r === 'number' && !isNaN(r) ? r : parseFloat(r);
    const rate = isFinite(num) && num > 0 ? Math.max(0.25, Math.min(4.0, num)) : 1.0;
    safeGmSet('transcriptSpeedRate', rate, { retryWithEviction: false });
    return rate;
  }

  function getLastReadabilityTheme() {
    const val = GM_getValue('lastReadabilityTheme', CONFIG.defaultReadabilityTheme || 'system');
    const s = String(val || '').trim().toLowerCase();
    return ['system', 'clean', 'sepia', 'dark', 'midnight', 'cyberpunk', 'nordic'].includes(s) ? s : 'system';
  }

  function setLastReadabilityTheme(theme) {
    const s = String(theme || '').trim().toLowerCase();
    const clean = ['system', 'clean', 'sepia', 'dark', 'midnight', 'cyberpunk', 'nordic'].includes(s) ? s : 'system';
    safeGmSet('lastReadabilityTheme', clean, { retryWithEviction: false });
    return clean;
  }

  function getLastSyncYouTubeTheme() {
    const val = GM_getValue('syncYouTubeTheme', true);
    return val !== false && val !== 'false' && val !== 0;
  }

  function setLastSyncYouTubeTheme(enable) {
    const flag = Boolean(enable);
    safeGmSet('syncYouTubeTheme', flag, { retryWithEviction: false });
    return flag;
  }

  function clampPitch(val) {
    const num = typeof val === 'number' ? val : parseFloat(val);
    if (!isFinite(num)) return 1.0;
    return Math.max(0.5, Math.min(2.0, Math.round(num * 100) / 100));
  }

  function getLastTtsPitch() {
    const val = GM_getValue('lastTtsPitch', CONFIG.defaultTtsPitch || 1.0);
    return clampPitch(val);
  }

  function setLastTtsPitch(p) {
    const pitch = clampPitch(p);
    safeGmSet('lastTtsPitch', pitch, { retryWithEviction: false });
  }

  function computeWaveformAmplitudes(options) {
    const barCount = Math.max(4, options?.barCount || 12);
    const volume = options?.volume !== undefined ? Math.max(0, Math.min(1, options.volume)) : 1.0;
    const pitch = options?.pitch !== undefined ? clampPitch(options.pitch) : 1.0;
    const rate = options?.rate !== undefined ? Math.max(0.25, Math.min(3, options.rate)) : 1.0;
    const t = (options?.timestamp !== undefined ? options.timestamp : Date.now()) / 1000;
    const pulse = Math.max(0, Math.min(1, options?.boundaryPulse || 0));

    if (!options?.isPlaying || volume === 0) {
      return new Array(barCount).fill(0.08);
    }

    const bars = [];
    const baseFreq = 3.2 * rate;

    for (let i = 0; i < barCount; i++) {
      const barRatio = i / Math.max(1, barCount - 1);
      const centerDist = Math.abs(barRatio - 0.5) * 2;
      const centerEnvelope = Math.max(0.3, 1 - centerDist * 0.35);

      const wave1 = Math.sin(t * baseFreq + i * 0.45);
      const wave2 = Math.cos(t * (baseFreq * 1.8) - i * 0.3);
      const pitchShift = Math.sin(t * (pitch * 4.5) + i * 0.6) * 0.15;

      const combined = 0.5 + 0.3 * wave1 + 0.15 * wave2 + pitchShift;
      const pulsed = combined * (1 - pulse * 0.35);

      const amp = Math.max(0.08, Math.min(1.0, pulsed * volume * centerEnvelope));
      bars.push(Math.round(amp * 100) / 100);
    }

    return bars;
  }

  const DEFAULT_UI_FORMATTING_PREFS = {
    fontFamily: 'system',
    fontSizePx: 14,
    density: 'comfortable'
  };

  const DEFAULT_GENERATED_TEXT_PREFS = {
    fontFamily: 'sans',
    fontSizePx: 15,
    lineHeight: 1.6,
    paragraphSpacing: 'normal',
    richFormatting: true
  };

  function normalizeUiFormattingPrefs(raw) {
    const safeFamily = ['system', 'dm-sans', 'serif', 'mono'].includes(raw?.fontFamily) ? raw.fontFamily : 'system';
    const size = typeof raw?.fontSizePx === 'number' ? raw.fontSizePx : parseInt(String(raw?.fontSizePx || ''), 10);
    const safeSize = Number.isFinite(size) ? Math.max(11, Math.min(22, size)) : 14;
    const safeDensity = ['compact', 'comfortable', 'relaxed'].includes(raw?.density) ? raw.density : 'comfortable';
    return {
      fontFamily: safeFamily,
      fontSizePx: safeSize,
      density: safeDensity
    };
  }

  function normalizeGeneratedTextPrefs(raw) {
    const safeFamily = ['sans', 'serif', 'mono'].includes(raw?.fontFamily) ? raw.fontFamily : 'sans';
    const size = typeof raw?.fontSizePx === 'number' ? raw.fontSizePx : parseInt(String(raw?.fontSizePx || ''), 10);
    const safeSize = Number.isFinite(size) ? Math.max(12, Math.min(26, size)) : 15;
    const lh = typeof raw?.lineHeight === 'number' ? raw.lineHeight : parseFloat(String(raw?.lineHeight || ''));
    const safeLh = Number.isFinite(lh) ? Math.max(1.2, Math.min(2.4, Math.round(lh * 10) / 10)) : 1.6;
    const safeGap = ['compact', 'normal', 'relaxed'].includes(raw?.paragraphSpacing) ? raw.paragraphSpacing : 'normal';
    const rich = raw?.richFormatting !== false;
    return {
      fontFamily: safeFamily,
      fontSizePx: safeSize,
      lineHeight: safeLh,
      paragraphSpacing: safeGap,
      richFormatting: rich
    };
  }

  function resolveFormattingCssVars(uiPrefs, genPrefs) {
    const ui = normalizeUiFormattingPrefs(uiPrefs);
    const gen = normalizeGeneratedTextPrefs(genPrefs);
    const uiFontMap = {
      system: '"DM Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      'dm-sans': '"DM Sans", "Plus Jakarta Sans", system-ui, sans-serif',
      serif: '"Georgia", "Source Serif 4", Cambria, "Times New Roman", serif',
      mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
    };
    const genFontMap = {
      sans: '"DM Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      serif: '"Georgia", "Source Serif 4", Cambria, "Times New Roman", serif',
      mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
    };
    const densityPadMap = { compact: '8px', comfortable: '12px', relaxed: '16px' };
    const paraGapMap = { compact: '6px', normal: '11px', relaxed: '18px' };
    return {
      ui,
      gen,
      vars: {
        '--yt-ui-font': uiFontMap[ui.fontFamily],
        '--yt-ui-font-size': `${ui.fontSizePx}px`,
        '--yt-ui-density-pad': densityPadMap[ui.density],
        '--yt-gen-font': genFontMap[gen.fontFamily],
        '--yt-gen-font-size': `${gen.fontSizePx}px`,
        '--yt-gen-line-height': String(gen.lineHeight),
        '--yt-gen-para-gap': paraGapMap[gen.paragraphSpacing]
      }
    };
  }

  function getUiFormattingPrefs() {
    return normalizeUiFormattingPrefs(GM_getValue('ui_formatting_prefs', DEFAULT_UI_FORMATTING_PREFS));
  }

  function setUiFormattingPrefs(partialOrFull) {
    const merged = normalizeUiFormattingPrefs({ ...getUiFormattingPrefs(), ...(partialOrFull || {}) });
    safeGmSet('ui_formatting_prefs', merged, { retryWithEviction: false });
    applyShadowAppTheme();
    return merged;
  }

  function getGeneratedTextPrefs() {
    return normalizeGeneratedTextPrefs(GM_getValue('gen_formatting_prefs', DEFAULT_GENERATED_TEXT_PREFS));
  }

  function setGeneratedTextPrefs(partialOrFull) {
    const prev = getGeneratedTextPrefs();
    const merged = normalizeGeneratedTextPrefs({ ...prev, ...(partialOrFull || {}) });
    safeGmSet('gen_formatting_prefs', merged, { retryWithEviction: false });
    applyShadowAppTheme();
    if (prev.richFormatting !== merged.richFormatting) {
      for (const win of getOpenWindows()) {
        win.renderBody();
      }
    }
    return merged;
  }

  function resetFormattingPrefs() {
    safeGmSet('ui_formatting_prefs', { ...DEFAULT_UI_FORMATTING_PREFS }, { retryWithEviction: false });
    safeGmSet('gen_formatting_prefs', { ...DEFAULT_GENERATED_TEXT_PREFS }, { retryWithEviction: false });
    applyShadowAppTheme();
    for (const win of getOpenWindows()) {
      win.renderBody();
    }
  }
