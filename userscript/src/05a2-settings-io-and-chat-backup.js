  function buildSettingsExportPayload(settingsInput, options) {
    const includeKeys = Boolean(options && options.includeApiKeys);
    const safeInput = stripUnsafeObjectKeys(settingsInput || {}) || {};
    const { settings } = sanitizeSettingsObject(safeInput, { partial: false });

    const payload = {
      format: SETTINGS_EXPORT_FORMAT,
      version: SETTINGS_EXPORT_VERSION,
      exportedAt: (options && options.exportedAt) || new Date().toISOString(),
      appVersion: (options && options.appVersion) || '2.13.0',
      includesApiKeys: includeKeys,
      settings
    };

    if (includeKeys) {
      payload.apiKeys = normalizeExportedApiKeys(safeInput.apiKeys);
      const lkid = typeof safeInput.lastKeyId === 'string' ? safeInput.lastKeyId.trim() : '';
      if (lkid) {
        payload.lastKeyId = lkid;
      }
    }

    return payload;
  }

  function parseSettingsImportPayload(rawInput) {
    let parsed = rawInput;
    if (typeof rawInput === 'string') {
      const trimmed = rawInput.trim();
      if (!trimmed) {
        return { ok: false, error: 'Settings import JSON is empty.' };
      }
      if (trimmed.length > 524288) {
        return { ok: false, error: 'Settings file exceeds the 512 KB size limit.' };
      }
      try {
        parsed = JSON.parse(trimmed);
      } catch (_) {
        return { ok: false, error: 'Invalid JSON syntax in imported settings file.' };
      }
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Imported data must be a JSON object.' };
    }

    const cleanRoot = stripUnsafeObjectKeys(parsed);
    if (typeof cleanRoot.format === 'string' && cleanRoot.format !== SETTINGS_EXPORT_FORMAT) {
      return {
        ok: false,
        error: `Unrecognized settings format "${cleanRoot.format}". Expected "${SETTINGS_EXPORT_FORMAT}".`
      };
    }

    const rawVersion = typeof cleanRoot.version === 'number' ? cleanRoot.version : 1;
    if (rawVersion > SETTINGS_EXPORT_VERSION) {
      return {
        ok: false,
        error: `Unsupported settings export version (${rawVersion}). Please update first.`
      };
    }

    const settingsCandidate =
      cleanRoot.settings && typeof cleanRoot.settings === 'object' && !Array.isArray(cleanRoot.settings)
        ? cleanRoot.settings
        : cleanRoot;

    const { settings, appliedKeys } = sanitizeSettingsObject(settingsCandidate, { partial: true });
    const apiKeys = Array.isArray(cleanRoot.apiKeys) ? normalizeExportedApiKeys(cleanRoot.apiKeys) : [];
    const lastKeyId = typeof cleanRoot.lastKeyId === 'string' ? cleanRoot.lastKeyId.trim() : '';

    if (appliedKeys.length === 0 && apiKeys.length === 0) {
      return {
        ok: false,
        error: 'No valid YouTube Feed Summariser settings found in imported JSON.'
      };
    }

    return {
      ok: true,
      formatVersion: rawVersion,
      includesApiKeys: Boolean(cleanRoot.includesApiKeys) || apiKeys.length > 0,
      hasApiKeys: apiKeys.length > 0,
      settings,
      appliedKeys,
      apiKeys,
      lastKeyId
    };
  }

  function mergeImportedApiKeys(existingKeys, importedKeys) {
    const existing = normalizeExportedApiKeys(existingKeys);
    const incoming = normalizeExportedApiKeys(importedKeys);
    if (incoming.length === 0) return existing;

    const bySecret = new Map();
    const usedIds = new Set();
    const result = [];

    for (const item of existing) {
      usedIds.add(item.id);
      const clone = { ...item };
      bySecret.set(clone.key, clone);
      result.push(clone);
    }

    for (const imp of incoming) {
      const matched = bySecret.get(imp.key);
      if (matched) {
        if (imp.name && !/^Key \d+$/.test(imp.name)) {
          matched.name = imp.name;
        }
        continue;
      }
      let nextId = imp.id || `k_imp_${result.length + 1}`;
      while (usedIds.has(nextId)) {
        nextId = `${nextId}_${result.length + 1}`;
      }
      usedIds.add(nextId);
      const created = {
        id: nextId,
        name: imp.name || `Key ${result.length + 1}`,
        key: imp.key
      };
      bySecret.set(created.key, created);
      result.push(created);
    }

    return result;
  }

  // --- FOLLOW-UP CHAT BACKUP & RESTORE HELPERS ---
  const FOLLOWUP_BACKUP_FORMAT = 'yt-feed-summariser-chats';
  const FOLLOWUP_BACKUP_VERSION = 1;

  function buildFollowUpHistoryBackupPayload(entriesByVideoId, options) {
    const cleanInput = stripUnsafeObjectKeys(entriesByVideoId || {}) || {};
    const threads = {};
    let threadCount = 0;
    let turnCount = 0;
    const keys = Object.keys(cleanInput);
    for (let i = 0; i < keys.length && threadCount < 100; i++) {
      const videoId = String(keys[i] || '').trim();
      if (!videoId || videoId.length > 64 || FORBIDDEN_OBJECT_KEYS.has(videoId)) continue;
      const rawTurns = cleanInput[videoId];
      if (!Array.isArray(rawTurns) || rawTurns.length === 0) continue;
      const normalized = typeof normalizeFollowUpTurnsList === 'function'
        ? normalizeFollowUpTurnsList(rawTurns)
        : rawTurns.filter((t) => t && typeof t === 'object' && !Array.isArray(t));
      if (normalized.length === 0) continue;
      threads[videoId] = normalized;
      threadCount++;
      turnCount += normalized.length;
    }
    return {
      format: FOLLOWUP_BACKUP_FORMAT,
      version: FOLLOWUP_BACKUP_VERSION,
      appVersion: (options && options.appVersion) || '2.13.0',
      exportedAt: (options && options.exportedAt) || new Date().toISOString(),
      threadCount,
      turnCount,
      threads
    };
  }

  function parseFollowUpHistoryBackupJson(rawInput) {
    let parsed = rawInput;
    if (typeof rawInput === 'string') {
      const trimmed = rawInput.trim();
      if (!trimmed) {
        return { ok: false, error: 'Chat backup JSON is empty.' };
      }
      if (trimmed.length > 5242880) {
        return { ok: false, error: 'Chat backup file exceeds the 5 MB size limit.' };
      }
      try {
        parsed = JSON.parse(trimmed);
      } catch (_) {
        return { ok: false, error: 'Invalid JSON syntax in chat backup file.' };
      }
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Chat backup must be a JSON object.' };
    }
    const cleanRoot = stripUnsafeObjectKeys(parsed);
    if (typeof cleanRoot.format === 'string' && cleanRoot.format !== FOLLOWUP_BACKUP_FORMAT) {
      return {
        ok: false,
        error: `Unrecognized chat backup format "${cleanRoot.format}". Expected "${FOLLOWUP_BACKUP_FORMAT}".`
      };
    }
    const rawVersion = typeof cleanRoot.version === 'number' ? cleanRoot.version : 1;
    if (!Number.isInteger(rawVersion) || rawVersion < 1 || rawVersion > FOLLOWUP_BACKUP_VERSION) {
      return {
        ok: false,
        error: `Unsupported chat backup version (${rawVersion}).`
      };
    }
    const candidateThreads =
      cleanRoot.threads && typeof cleanRoot.threads === 'object' && !Array.isArray(cleanRoot.threads)
        ? cleanRoot.threads
        : null;
    if (!candidateThreads) {
      return { ok: false, error: 'Chat backup JSON is missing a valid "threads" map.' };
    }
    const normalizedPayload = buildFollowUpHistoryBackupPayload(candidateThreads, {
      exportedAt: typeof cleanRoot.exportedAt === 'string' ? cleanRoot.exportedAt : undefined
    });
    if (normalizedPayload.threadCount === 0) {
      return { ok: false, error: 'No valid follow-up conversations found in backup JSON.' };
    }
    return {
      ok: true,
      formatVersion: rawVersion,
      threadCount: normalizedPayload.threadCount,
      turnCount: normalizedPayload.turnCount,
      threads: normalizedPayload.threads
    };
  }

