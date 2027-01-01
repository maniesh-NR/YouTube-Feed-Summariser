  function apiError(status, text) {
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch (_) {}

    const err = new Error(parsed?.error?.message || text || `API Error ${status}`);
    err.status = status;
    err.raw = text;

    if (parsed?.error?.details && Array.isArray(parsed.error.details)) {
      for (const d of parsed.error.details) {
        if (d['@type']?.includes('RetryInfo') && d.retryDelay) {
          const match = /(\d+)s/.exec(d.retryDelay);
          if (match) err.retryMs = parseInt(match[1], 10) * 1000;
        }
        if (d['@type']?.includes('QuotaFailure') && Array.isArray(d.violations)) {
          err.violations = d.violations.map((v) => `${v.quotaId || ''} · ${v.subject || ''}`);
        }
      }
    }

    const cls = classifyGeminiApiError(
      { status, message: err.message, raw: text, retryMs: err.retryMs, violations: err.violations },
      text
    );
    err.kind = cls.kind;
    err.shouldDropFileData = cls.shouldDropFileData;
    err.shouldDropTools = cls.shouldDropTools;
    err.shouldCooldownModel = cls.shouldCooldownModel;
    err.friendlyMessage = cls.userFriendlyMessage;
    err.code =
      cls.kind === 'TOOL_LIMIT'
        ? 'TOOL_LIMIT'
        : cls.kind === 'RATE_LIMIT'
          ? 'RATE_LIMIT'
          : status === 429
            ? 'QUOTA'
            : String(status);
    return err;
  }

  function callGeminiRaw(model, key, body, timeoutMs = CONFIG.requestTimeoutMs, options = {}) {
    const signal = options?.signal || null;
    if (signal?.aborted) {
      return Promise.reject(createAbortError('Gemini request aborted'));
    }
    return new Promise((resolve, reject) => {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      let settled = false;
      let req = null;
      const cleanup = () => {
        if (signal && onAbort) {
          signal.removeEventListener('abort', onAbort);
        }
      };
      const finishResolve = (val) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(val);
      };
      const finishReject = (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };
      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        try {
          req?.abort?.();
        } catch (_) {}
        reject(createAbortError('Gemini request aborted'));
      };
      req = GM_xmlhttpRequest({
        method: 'POST',
        url: url,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key
        },
        data: JSON.stringify(body),
        timeout: timeoutMs,
        onload: (res) => {
          if (res.status >= 200 && res.status < 300) {
            try {
              finishResolve(JSON.parse(res.responseText));
            } catch (e) {
              finishReject(new Error('Invalid JSON from Gemini'));
            }
          } else {
            finishReject(apiError(res.status, res.responseText));
          }
        },
        ontimeout: () => finishReject(new Error('Gemini request timed out')),
        onerror: (err) => finishReject(new Error('Gemini network error: ' + (err.error || 'failed'))),
        onabort: () => finishReject(createAbortError('Gemini request aborted'))
      });
      if (signal && !settled) {
        if (signal.aborted) {
          onAbort();
        } else {
          signal.addEventListener('abort', onAbort, { once: true });
        }
      }
    });
  }

  async function callGeminiWithDrops(
    model,
    key,
    makeBody,
    { requireTools = false, requireFileData = false, onDrop = null, signal = null } = {}
  ) {
    let dropMediaRes = false;
    let dropThink = false;
    let dropTools = false;
    let dropFileData = false;

    for (let attempt = 0; attempt < 5; attempt++) {
      if (signal?.aborted) {
        throw createAbortError('Gemini request aborted');
      }
      const body = makeBody({ dropMediaRes, dropThink, dropTools, dropFileData });
      try {
        const res = await callGeminiRaw(model, key, body, CONFIG.requestTimeoutMs, { signal });
        return { res, dropMediaRes, dropThink, dropTools, dropFileData };
      } catch (err) {
        if (signal?.aborted || isAbortError(err)) {
          throw isAbortError(err) ? err : createAbortError('Gemini request aborted');
        }
        const msg = String(err.message || '').toLowerCase();
        const raw = String(err.raw || '').toLowerCase();
        const combined = msg + ' ' + raw;
        const cls = classifyGeminiApiError(err, combined);

        if (!requireFileData && (err.status === 400 || cls.kind === 'VIDEO_LIMIT') && (cls.shouldDropFileData || combined.includes('file_data') || combined.includes('multimodal')) && !dropFileData) {
          dropFileData = true;
          if (onDrop) onDrop('video_file_data', cls.kind === 'VIDEO_LIMIT' ? 'video_limit' : 'unsupported');
          continue;
        }
        if (err.status === 400 && combined.includes('resolution') && !dropMediaRes) {
          dropMediaRes = true;
          if (onDrop) onDrop('mediaResolution');
          continue;
        }
        if (err.status === 400 && combined.includes('think') && !dropThink) {
          dropThink = true;
          if (onDrop) onDrop('thinking');
          continue;
        }
        if (
          !dropTools &&
          !requireTools &&
          (cls.kind === 'TOOL_LIMIT' ||
            cls.shouldDropTools ||
            (err.status === 400 && (combined.includes('tool') || combined.includes('search') || combined.includes('map') || combined.includes('code') || combined.includes('function'))) ||
            (err.status === 429 && (combined.includes('tool') || combined.includes('search') || combined.includes('ground'))) ||
            err.status === 403)
        ) {
          dropTools = true;
          if (onDrop) onDrop('tools', err.status === 429 ? 'tool_quota' : 'unsupported');
          continue;
        }
        throw err;
      }
    }
  }

  // Interactions API for images
  function callInteractionsRaw(model, key, body, timeoutMs = CONFIG.requestTimeoutMs, options = {}) {
    const signal = options?.signal || null;
    if (signal?.aborted) {
      return Promise.reject(createAbortError('Interactions request aborted'));
    }
    return new Promise((resolve, reject) => {
      const url = `https://generativelanguage.googleapis.com/v1beta/interactions`;
      const fullBody = Object.assign({ model }, body);
      let settled = false;
      let req = null;
      const cleanup = () => {
        if (signal && onAbort) {
          signal.removeEventListener('abort', onAbort);
        }
      };
      const finishResolve = (val) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(val);
      };
      const finishReject = (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };
      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        try {
          req?.abort?.();
        } catch (_) {}
        reject(createAbortError('Interactions request aborted'));
      };
      req = GM_xmlhttpRequest({
        method: 'POST',
        url: url,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key
        },
        data: JSON.stringify(fullBody),
        timeout: timeoutMs,
        onload: (res) => {
          if (res.status >= 200 && res.status < 300) {
            try {
              finishResolve(JSON.parse(res.responseText));
            } catch (e) {
              finishReject(new Error('Invalid JSON from Interactions API'));
            }
          } else {
            finishReject(apiError(res.status, res.responseText));
          }
        },
        ontimeout: () => finishReject(new Error('Interactions request timed out')),
        onerror: (err) => finishReject(new Error('Interactions network error: ' + (err.error || 'failed'))),
        onabort: () => finishReject(createAbortError('Interactions request aborted'))
      });
      if (signal && !settled) {
        if (signal.aborted) {
          onAbort();
        } else {
          signal.addEventListener('abort', onAbort, { once: true });
        }
      }
    });
  }

