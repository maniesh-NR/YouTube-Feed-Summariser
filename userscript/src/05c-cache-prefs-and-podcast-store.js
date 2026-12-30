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

  function getPodMeta() {
    const raw = safeGmGet('pod_meta', null);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { entryBytes: {}, invalidationSeq: 0, repairedAt: 0, migratedAt: 0 };
    }
    return {
      entryBytes: raw.entryBytes && typeof raw.entryBytes === 'object' && !Array.isArray(raw.entryBytes) ? Object.assign({}, raw.entryBytes) : {},
      invalidationSeq: typeof raw.invalidationSeq === 'number' && Number.isFinite(raw.invalidationSeq) ? raw.invalidationSeq : 0,
      repairedAt: typeof raw.repairedAt === 'number' && Number.isFinite(raw.repairedAt) ? raw.repairedAt : 0,
      migratedAt: typeof raw.migratedAt === 'number' && Number.isFinite(raw.migratedAt) ? raw.migratedAt : 0
    };
  }

  function getPodcastIndex() {
    return normalizeIndexMap(safeGmGet('pod_index', {}));
  }

  function reconcilePodcastIndex(options = {}) {
    const rawIdx = safeGmGet('pod_index', null);
    const meta = getPodMeta();
    const allKeys = Array.isArray(options.allStorageKeys) ? options.allStorageKeys : safeGmList();
    const openIds = getActiveProtectedWindowIds();
    const index = {};
    const entryBytes = {};
    const prevIdx = normalizeIndexMap(rawIdx);
    const protectedKeys = new Set();

    for (const k of new Set([...Object.keys(prevIdx).map((vid) => 'pod:' + vid), ...allKeys.filter((k) => k.startsWith('pod:'))])) {
      if (!k.startsWith('pod:')) continue;
      const vid = k.slice(4);
      if (!vid) continue;
      const rawEp = safeGmGet(k, null);
      const norm = normalizeLegacyPodcastEpisode(rawEp, vid);
      if (!norm.episode) continue;
      const ts = prevIdx[vid] > 0 ? prevIdx[vid] : normalizeTimestampValue(norm.episode.updatedAt, 0);
      index[vid] = ts;
      entryBytes[vid] = estimateSerializedBytes(k, rawEp);
      if (classifyPodcastRetention(norm.episode, openIds.has(vid)) !== 'regenerable') {
        protectedKeys.add(vid);
      }
    }

    const ev = planBoundedEviction({
      index,
      entryBytes,
      maxEntries: MAX_PODCAST_CACHE,
      maxBytes: PODCAST_MAX_BYTES,
      protectedKeys,
      defaultEntryBytes: 8192
    });
    for (const oldVid of ev.evicted) {
      safeGmDelete('pod:' + oldVid);
    }
    safeGmSet('pod_index', ev.kept, { retryWithEviction: false });
    safeGmSet('pod_meta', Object.assign({}, meta, {
      entryBytes: ev.keptBytesMap,
      repairedAt: Date.now()
    }), { retryWithEviction: false });
    return {
      index: ev.kept,
      entryBytes: ev.keptBytesMap,
      keptBytes: ev.keptBytes,
      evicted: ev.evicted,
      status: ev.status
    };
  }

  function readPodcastEpisode(videoId) {
    if (!videoId) return null;
    const raw = safeGmGet('pod:' + videoId, null);
    const norm = normalizeLegacyPodcastEpisode(raw, videoId);
    return norm.episode;
  }

  function writePodcastEpisode(videoId, episode, writeOpts = {}) {
    if (!videoId || !episode) return { ok: false, reason: 'invalid_input' };
    if (isCacheWriteSuppressed(videoId, writeOpts.expectedCacheEpoch, writeOpts.expectedVideoEpoch)) {
      return { ok: false, skipped: true, reason: 'invalidated_during_flight' };
    }
    const norm = normalizeLegacyPodcastEpisode(episode, videoId);
    if (!norm.episode) return { ok: false, reason: 'invalid_episode' };
    const now = Date.now();
    const nextRecord = Object.assign({}, norm.episode, {
      episodeId: norm.episode.episodeId,
      updatedAt: now
    });
    const key = 'pod:' + videoId;
    const approxBytes = estimateSerializedBytes(key, nextRecord);
    const hasUserContent = hasPodcastUserInteractions(nextRecord);
    if (approxBytes > MAX_PODCAST_ENTRY_BYTES && !hasUserContent) {
      debugWarn('[YTAIS] Podcast episode exceeds per-entry cache limit; kept in window memory only for', redactSensitiveLogText(videoId));
      if (typeof showGlobalToast === 'function' && !writeOpts.silentQuotaToast) {
        showGlobalToast('Podcast kept in open window (too large for persistent cache).');
      }
      return { ok: false, reason: 'oversized_entry', bytes: approxBytes };
    }

    const writeRes = safeGmSet(key, nextRecord, { excludeVideoId: videoId });
    if (!writeRes.ok) {
      if (typeof showGlobalToast === 'function' && !writeOpts.silentQuotaToast) {
        showGlobalToast('Podcast kept in open window (persistent storage full).');
      }
      return { ok: false, reason: writeRes.reason || 'storage_error', error: writeRes.error };
    }

    const rawPodIdx = safeGmGet('pod_index', null);
    let podIdx = normalizeIndexMap(rawPodIdx);
    const podMeta = getPodMeta();
    let entryBytesMap = Object.assign({}, podMeta.entryBytes || {});
    if (rawPodIdx === null || typeof rawPodIdx !== 'object' || Array.isArray(rawPodIdx)) {
      for (const k of safeGmList()) {
        if (!k.startsWith('pod:')) continue;
        const vid = k.slice(4);
        if (!vid || vid === videoId || vid in podIdx) continue;
        const prevEp = safeGmGet(k, null);
        const prevNorm = normalizeLegacyPodcastEpisode(prevEp, vid);
        if (prevNorm.episode) {
          podIdx[vid] = normalizeTimestampValue(prevNorm.episode.updatedAt, 0);
          entryBytesMap[vid] = estimateSerializedBytes(k, prevEp);
        }
      }
    }
    podIdx[videoId] = now;
    entryBytesMap[videoId] = approxBytes;

    const totalPodCount = Object.keys(podIdx).length;
    let totalPodBytes = 0;
    for (const k of Object.keys(podIdx)) {
      totalPodBytes += entryBytesMap[k] || 8192;
    }

    let evStatus = 'ok';
    let evictedList = [];
    if (totalPodCount > MAX_PODCAST_CACHE || totalPodBytes > PODCAST_MAX_BYTES) {
      const openIds = getActiveProtectedWindowIds();
      const protectedSet = new Set();
      for (const vid of Object.keys(podIdx)) {
        if (vid === videoId) continue;
        if (openIds.has(vid)) {
          protectedSet.add(vid);
          continue;
        }
        const existingEp = safeGmGet('pod:' + vid, null);
        if (classifyPodcastRetention(existingEp, false) !== 'regenerable') {
          protectedSet.add(vid);
        }
      }
      const ev = planBoundedEviction({
        index: podIdx,
        entryBytes: entryBytesMap,
        maxEntries: MAX_PODCAST_CACHE,
        maxBytes: PODCAST_MAX_BYTES,
        protectedKeys: protectedSet,
        skipKeys: [videoId],
        defaultEntryBytes: 8192
      });
      for (const oldVid of ev.evicted) {
        safeGmDelete('pod:' + oldVid);
      }
      podIdx = ev.kept;
      entryBytesMap = ev.keptBytesMap;
      evStatus = ev.status;
      evictedList = ev.evicted;
      if (evStatus === 'all_protected') {
        debugWarn('[YTAIS] Podcast storage exceeds target cap because all remaining episodes contain user Q&A or belong to open windows.');
      }
    }

    safeGmSet('pod_index', podIdx, { retryWithEviction: false });
    safeGmSet('pod_meta', Object.assign({}, podMeta, { entryBytes: entryBytesMap }), { retryWithEviction: false });
    return {
      ok: true,
      bytes: approxBytes,
      status: evStatus,
      evictedCount: evictedList.length
    };
  }

  function getDefaultPodcastHostCount() {
    return normalizePodcastHostCount(GM_getValue('podcast_host_count', CONFIG.podcastDefaultHostCount));
  }

  function setDefaultPodcastHostCount(count) {
    const safe = normalizePodcastHostCount(count);
    safeGmSet('podcast_host_count', safe, { retryWithEviction: false });
    return safe;
  }

  function getPodcastDefaultRate() {
    const val = GM_getValue('podcast_default_rate', 1.0);
    return typeof val === 'number' && Number.isFinite(val) ? Math.max(0.75, Math.min(2.0, val)) : 1.0;
  }

  function setPodcastDefaultRate(r) {
    const val = typeof r === 'number' && Number.isFinite(r) ? Math.max(0.75, Math.min(2.0, Math.round(r * 100) / 100)) : 1.0;
    safeGmSet('podcast_default_rate', val, { retryWithEviction: false });
    return val;
  }

  function normalizePodcastSynthesisMode(val) {
    const s = String(val || '').trim().toLowerCase();
    if (s === 'webspeech' || s === 'browser') return 'webspeech';
    return 'gemini_tts';
  }

  function getPodcastSynthesisMode() {
    return normalizePodcastSynthesisMode(GM_getValue('podcast_synthesis_mode', 'gemini_tts'));
  }

  function setPodcastSynthesisMode(mode) {
    const norm = normalizePodcastSynthesisMode(mode);
    safeGmSet('podcast_synthesis_mode', norm, { retryWithEviction: false });
    return norm;
  }

  function getDefaultPodcastHostsConfig() {
    const raw = GM_getValue('podcast_default_hosts', null);
    return buildDefaultPodcastHosts(getDefaultPodcastHostCount(), Array.isArray(raw) ? raw : undefined);
  }

  function setDefaultPodcastHostsConfig(hosts) {
    const normalized = buildDefaultPodcastHosts(
      Array.isArray(hosts) && hosts.length >= 2 ? hosts.length : getDefaultPodcastHostCount(),
      hosts
    );
    safeGmSet('podcast_default_hosts', normalized, { retryWithEviction: false });
    return normalized;
  }

  function getPodcastWaveformPreset() {
    return normalizePodcastWaveformPreset(GM_getValue('podcast_waveform_preset', 'bars'));
  }

  function setPodcastWaveformPreset(preset) {
    const safe = normalizePodcastWaveformPreset(preset);
    safeGmSet('podcast_waveform_preset', safe, { retryWithEviction: false });
    return safe;
  }
