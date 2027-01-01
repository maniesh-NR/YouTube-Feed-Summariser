  function getChatIndex() {
    return normalizeIndexMap(safeGmGet('chat_index', {}));
  }

  function deleteCachedVideo(videoId) {
    if (!videoId) return false;
    const index = getCacheIndex();
    const meta = getCacheMeta();
    const allKeys = new Set([...safeGmList(), ...Object.keys(index)]);
    for (const key of allKeys) {
      if (CACHE_PREFIXES.some((p) => key.startsWith(p)) && extractVideoIdFromCacheKey(key) === videoId) {
        safeGmDelete(key);
        delete index[key];
        delete meta.entryBytes[key];
      }
    }
    safeGmDelete('pod:' + videoId);
    const podIdx = getPodcastIndex();
    if (videoId in podIdx) {
      delete podIdx[videoId];
      const podMeta = getPodMeta();
      delete podMeta.entryBytes[videoId];
      safeGmSet('pod_index', podIdx, { retryWithEviction: false });
      safeGmSet('pod_meta', podMeta, { retryWithEviction: false });
    }
    safeGmDelete('chat:' + videoId);
    safeGmDelete('chat_branches:' + videoId);
    const chatIdx = getChatIndex();
    if (videoId in chatIdx) {
      delete chatIdx[videoId];
      safeGmSet('chat_index', chatIdx, { retryWithEviction: false });
    }
    meta.invalidationSeq = (meta.invalidationSeq || 0) + 1;
    const nextVidInv = Object.assign({}, meta.videoInvalidatedAt || {}, { [videoId]: meta.invalidationSeq });
    const invEntries = Object.entries(nextVidInv);
    if (invEntries.length > 200) {
      invEntries.sort((a, b) => (a[1] - b[1]) || a[0].localeCompare(b[0]));
      for (const [oldVid] of invEntries.slice(0, invEntries.length - 200)) {
        delete nextVidInv[oldVid];
      }
    }
    meta.videoInvalidatedAt = nextVidInv;
    safeGmSet('cache_index', index, { retryWithEviction: false });
    safeGmSet('cache_meta', meta, { retryWithEviction: false });
    if (typeof getPinnedHistoryIds === 'function' && typeof setPinnedHistoryIds === 'function') {
      const pinned = getPinnedHistoryIds();
      if (pinned.includes(videoId)) {
        setPinnedHistoryIds(pinned.filter((id) => id !== videoId));
      }
    }
    return true;
  }

  const MAX_CHAT_CACHE = 100;
  function readFollowUpChatHistory(videoId) {
    if (!videoId) return [];
    const raw = safeGmGet('chat:' + videoId, []);
    if (!Array.isArray(raw)) return [];
    return normalizeFollowUpTurnsList(raw);
  }

  function saveFollowUpChatHistory(videoId, turns) {
    if (!videoId) return [];
    const normalized = normalizeFollowUpTurnsList(turns);
    const index = Object.assign({}, getChatIndex());
    if (normalized.length === 0) {
      safeGmDelete('chat:' + videoId);
      if (videoId in index) {
        delete index[videoId];
        safeGmSet('chat_index', index, { retryWithEviction: false });
      }
      return [];
    }
    const wr = safeGmSet('chat:' + videoId, normalized, { excludeVideoId: videoId });
    if (!wr.ok) {
      if (typeof showGlobalToast === 'function') {
        showGlobalToast('Follow-up chat saved in open window (persistent storage full).');
      }
      return normalized;
    }
    index[videoId] = Date.now();
    const ev = planBoundedEviction({
      index,
      maxEntries: MAX_CHAT_CACHE,
      skipKeys: [videoId]
    });
    for (const oldId of ev.evicted) {
      safeGmDelete('chat:' + oldId);
    }
    safeGmSet('chat_index', ev.kept, { retryWithEviction: false });
    return normalized;
  }

  function exportAllFollowUpChatHistoryBackup() {
    const index = getChatIndex();
    const entries = {};
    const ids = Object.keys(index);
    for (let i = 0; i < ids.length; i++) {
      const vid = ids[i];
      const turns = readFollowUpChatHistory(vid);
      if (turns.length > 0) {
        entries[vid] = turns;
      }
    }
    return buildFollowUpHistoryBackupPayload(entries);
  }

  function importFollowUpChatHistoryBackup(rawInput, mode) {
    const parsed = parseFollowUpHistoryBackupJson(rawInput);
    if (!parsed.ok) return parsed;
    const useReplace = mode === 'replace';
    if (useReplace) {
      const existingIdx = getChatIndex();
      for (const oldVid of Object.keys(existingIdx)) {
        safeGmDelete('chat:' + oldVid);
      }
      safeGmSet('chat_index', {}, { retryWithEviction: false });
    }
    let importedVideos = 0;
    let totalTurns = 0;
    const incomingIds = Object.keys(parsed.threads);
    for (let i = 0; i < incomingIds.length; i++) {
      const vid = incomingIds[i];
      const incomingTurns = parsed.threads[vid];
      if (!Array.isArray(incomingTurns) || incomingTurns.length === 0) continue;
      if (useReplace) {
        saveFollowUpChatHistory(vid, incomingTurns);
        importedVideos++;
        totalTurns += incomingTurns.length;
      } else {
        const existingTurns = readFollowUpChatHistory(vid);
        if (existingTurns.length === 0 || incomingTurns.length >= existingTurns.length) {
          saveFollowUpChatHistory(vid, incomingTurns);
          importedVideos++;
          totalTurns += incomingTurns.length;
        }
      }
    }
    return {
      ok: true,
      mode: useReplace ? 'replace' : 'merge',
      importedVideos,
      totalTurns,
      threadCount: parsed.threadCount
    };
  }

  function readFollowUpBranches(videoId) {
    if (!videoId) return [];
    const raw = safeGmGet('chat_branches:' + videoId, []);
    return normalizeFollowUpBranchesList(raw);
  }

  function saveFollowUpBranches(videoId, branches) {
    if (!videoId) return [];
    const normalized = normalizeFollowUpBranchesList(branches);
    if (normalized.length === 0) {
      safeGmDelete('chat_branches:' + videoId);
      return [];
    }
    safeGmSet('chat_branches:' + videoId, normalized, { excludeVideoId: videoId });
    return normalized;
  }

  function getTranscribeModel() {
    const val = String(GM_getValue('transcribe_model', CONFIG.transcribeModel) || '').trim();
    return FREE_TRANSCRIBE_MODELS.includes(val) ? val : CONFIG.transcribeModel;
  }

  function setTranscribeModel(modelId) {
    const clean = FREE_TRANSCRIBE_MODELS.includes(String(modelId || '').trim())
      ? String(modelId).trim()
      : CONFIG.transcribeModel;
    safeGmSet('transcribe_model', clean, { retryWithEviction: false });
    if (shadowRoot) {
      shadowRoot.querySelectorAll('.yt-transcribe-model-select').forEach((sel) => {
        if (sel.value !== clean) sel.value = clean;
      });
    }
    return clean;
  }

  function getTranslatedTranscriptEnabled() {
    return GM_getValue('translated_transcript_enabled', false) === true;
  }

  function getTranscriptHideSponsors() {
    return GM_getValue('transcript_hide_sponsors', false) === true;
  }

  function setTranscriptHideSponsors(val) {
    const enabled = Boolean(val);
    safeGmSet('transcript_hide_sponsors', enabled, { retryWithEviction: false });
    return enabled;
  }

  function getTranscriptCompactDensity() {
    return GM_getValue('transcript_compact_density', false) === true;
  }

  function setTranscriptCompactDensity(val) {
    const enabled = Boolean(val);
    safeGmSet('transcript_compact_density', enabled, { retryWithEviction: false });
    return enabled;
  }

  const TRANSCRIPT_FONT_SIZE_STEPS = [11, 12, 13, 14, 16];

  function normalizeTranscriptFontSize(raw) {
    const num = typeof raw === 'number' ? raw : parseInt(String(raw ?? ''), 10);
    if (!Number.isFinite(num)) return 12;
    let nearest = 12;
    let minDiff = Infinity;
    for (const step of TRANSCRIPT_FONT_SIZE_STEPS) {
      const diff = Math.abs(step - num);
      if (diff < minDiff) {
        minDiff = diff;
        nearest = step;
      }
    }
    return nearest;
  }

  function stepTranscriptFontSize(current, delta) {
    const norm = normalizeTranscriptFontSize(current);
    const idx = TRANSCRIPT_FONT_SIZE_STEPS.indexOf(norm);
    const dir = delta >= 0 ? 1 : -1;
    const nextIdx = Math.max(0, Math.min(TRANSCRIPT_FONT_SIZE_STEPS.length - 1, idx + dir));
    return TRANSCRIPT_FONT_SIZE_STEPS[nextIdx];
  }

  function getTranscriptFontSize() {
    return normalizeTranscriptFontSize(GM_getValue('transcript_font_size', 12));
  }

  function setTranscriptFontSize(val) {
    const safe = normalizeTranscriptFontSize(val);
    safeGmSet('transcript_font_size', safe, { retryWithEviction: false });
    return safe;
  }

  function resolveTranscriptFontShortcutAction(eventLike) {
    if (!eventLike || eventLike.ctrlKey || eventLike.metaKey || eventLike.altKey) return null;
    const target = eventLike.target;
    if (target) {
      const tag = String(target.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return null;
    }
    const key = String(eventLike.key || '');
    if (key === '-' || key === '_') return 'dec';
    if (key === '+' || key === '=') return 'inc';
    if (key === '0') return 'reset';
    return null;
  }

  function computeTranscriptReadingProgress(input) {
    if (!input) return { percent: 0, source: 'none' };
    const scrollTop = Math.max(0, Number(input.scrollTop) || 0);
    const scrollHeight = Math.max(0, Number(input.scrollHeight) || 0);
    const clientHeight = Math.max(0, Number(input.clientHeight) || 0);
    const maxScroll = Math.max(0, scrollHeight - clientHeight);
    if (maxScroll > 4 && scrollTop > 0) {
      return { percent: Math.max(0, Math.min(100, Math.round((scrollTop / maxScroll) * 100))), source: 'scroll' };
    }
    const totalCues = Math.max(0, Math.floor(Number(input.totalCues) || 0));
    const activeCueIndex = Number.isFinite(input.activeCueIndex) ? Number(input.activeCueIndex) : -1;
    if (totalCues > 0 && activeCueIndex >= 0) {
      const ratio = totalCues === 1 ? 1 : (activeCueIndex + 1) / totalCues;
      return { percent: Math.max(0, Math.min(100, Math.round(ratio * 100))), source: 'playback' };
    }
    return maxScroll > 4 ? { percent: 0, source: 'scroll' } : { percent: 0, source: 'none' };
  }

  function resolveTranscriptProgressScrubTarget(input) {
    if (!input) return { ratio: 0, percent: 0, scrollTop: 0, cueIndex: -1, cue: null, tooltipLabel: '0%' };
    const rawRatio = Number(input.ratio);
    const ratio = Number.isFinite(rawRatio) ? Math.max(0, Math.min(1, rawRatio)) : 0;
    const percent = Math.round(ratio * 100);
    const scrollHeight = Math.max(0, Number(input.scrollHeight) || 0);
    const clientHeight = Math.max(0, Number(input.clientHeight) || 0);
    const scrollTop = Math.round(ratio * Math.max(0, scrollHeight - clientHeight));
    const cues = Array.isArray(input.cues) ? input.cues : [];
    if (cues.length === 0) return { ratio, percent, scrollTop, cueIndex: -1, cue: null, tooltipLabel: `${percent}%` };
    const cueIndex = Math.max(0, Math.min(cues.length - 1, ratio >= 1 ? cues.length - 1 : Math.floor(ratio * cues.length)));
    const rawCue = cues[cueIndex];
    const cue = {
      lineIndex: Number.isFinite(rawCue?.lineIndex) ? Number(rawCue.lineIndex) : cueIndex,
      tsStr: String(rawCue?.tsStr || ''),
      startSec: Number.isFinite(rawCue?.startSec) ? Number(rawCue.startSec) : 0,
      text: String(rawCue?.text || '').replace(/\s+/g, ' ').trim()
    };
    const snippet = cue.text.length > 44 ? `${cue.text.slice(0, 41)}...` : cue.text;
    const prefix = cue.tsStr ? `${cue.tsStr} ` : `${percent}% `;
    return { ratio, percent, scrollTop, cueIndex, cue, tooltipLabel: snippet ? `${prefix}${snippet}` : (cue.tsStr || `${percent}%`) };
  }

  function setTranslatedTranscriptEnabled(val) {
    const enabled = Boolean(val);
    safeGmSet('translated_transcript_enabled', enabled, { retryWithEviction: false });
    if (shadowRoot) {
      shadowRoot.querySelectorAll('.yt-translated-transcript-checkbox').forEach((cb) => {
        cb.checked = enabled;
      });
    }
    return enabled;
  }

  function getTranslateTargetLang() {
    return normalizeOutputLanguage(GM_getValue('translate_target_lang', 'Spanish'));
  }

  function setTranslateTargetLang(lang) {
    const clean = normalizeOutputLanguage(lang);
    safeGmSet('translate_target_lang', clean, { retryWithEviction: false });
    if (shadowRoot) {
      shadowRoot.querySelectorAll('.yt-translate-lang-select, .yt-translate-default-lang-select').forEach((sel) => {
        if (sel.value !== clean) sel.value = clean;
      });
    }
    return clean;
  }

  function getTranslateModel() {
    const val = String(GM_getValue('translate_model', CONFIG.translateModel) || '').trim();
    return FREE_TRANSLATE_MODELS.includes(val) ? val : CONFIG.translateModel;
  }

  function setTranslateModel(modelId) {
    const clean = FREE_TRANSLATE_MODELS.includes(String(modelId || '').trim())
      ? String(modelId).trim()
      : CONFIG.translateModel;
    safeGmSet('translate_model', clean, { retryWithEviction: false });
    if (shadowRoot) {
      shadowRoot.querySelectorAll('.yt-translate-model-select').forEach((sel) => {
        if (sel.value !== clean) sel.value = clean;
      });
    }
    return clean;
  }

  function getSelectedTtsModel() {
    const val = String(GM_getValue('tts_model', CONFIG.ttsModel) || '').trim();
    return FREE_TTS_MODELS.includes(val) ? val : CONFIG.ttsModel;
  }

  function setSelectedTtsModel(modelId) {
    const clean = FREE_TTS_MODELS.includes(String(modelId || '').trim())
      ? String(modelId).trim()
      : CONFIG.ttsModel;
    safeGmSet('tts_model', clean, { retryWithEviction: false });
    if (shadowRoot) {
      shadowRoot.querySelectorAll('.yt-tts-model-select').forEach((sel) => {
        if (sel.value !== clean) sel.value = clean;
      });
    }
    return clean;
  }

  function getCustomVoiceProfiles() {
    return normalizeCustomVoiceProfiles(GM_getValue('custom_voice_profiles', []));
  }

  function setCustomVoiceProfiles(list) {
    const clean = normalizeCustomVoiceProfiles(list);
    safeGmSet('custom_voice_profiles', clean, { retryWithEviction: false });
    for (const win of getOpenWindows()) {
      if (win.ttsVoiceSelect) win.populateTtsVoices(win.ttsVoiceSelect);
    }
    return clean;
  }

  function getLiveFollowUpModel() {
    const val = String(GM_getValue('live_followup_model', CONFIG.liveModel) || '').trim();
    return FREE_LIVE_MODELS.includes(val) ? val : CONFIG.liveModel;
  }

  function setLiveFollowUpModel(modelId) {
    const clean = FREE_LIVE_MODELS.includes(String(modelId || '').trim())
      ? String(modelId).trim()
      : CONFIG.liveModel;
    safeGmSet('live_followup_model', clean, { retryWithEviction: false });
    if (shadowRoot) {
      shadowRoot.querySelectorAll('.yt-live-model-select, .yt-live-followup-model-select').forEach((sel) => {
        if (sel.value !== clean) sel.value = clean;
      });
    }
    return clean;
  }

  function getDecisionCoordinatorEnabled() {
    return GM_getValue('decision_coordinator_enabled', true) !== false;
  }

  function setDecisionCoordinatorEnabled(val) {
    const enabled = Boolean(val);
    safeGmSet('decision_coordinator_enabled', enabled, { retryWithEviction: false });
    if (shadowRoot) {
      shadowRoot.querySelectorAll('.yt-opt-decision-coordinator-checkbox').forEach((cb) => {
        cb.checked = enabled;
      });
    }
    return enabled;
  }

