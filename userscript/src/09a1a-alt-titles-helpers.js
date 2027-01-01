  // --- ALTERNATIVE TITLES FOR FEED THUMBNAILS (§16) ---
  function isMusicVideo(cardEl, title = '', channel = '') {
    const t = (title || '').toLowerCase();
    const ch = (channel || '').toLowerCase();

    // Check common music cues and patterns in titles
    const musicPatterns = [
      /official\s*(music\s*)?video/i,
      /official\s*audio/i,
      /official\s*lyric\s*video/i,
      /\(lyric\s*video\)/i,
      /\[official\s*video\]/i,
      /\[mv\]|\(mv\)/i,
      /\[music\s*video\]/i,
      /\b(ft\.|feat\.)\b/i,
      /\bvevo\b/i,
      /\b(remix|acoustic\s*version|live\s*performance)\b/i,
      /\b(full\s*album|soundtrack|ost)\b/i
    ];
    if (musicPatterns.some((p) => p.test(t))) return true;

    // Check channel naming and artist branding
    if (ch.endsWith('- topic') || ch.includes('vevo') || ch.endsWith('records') || ch.endsWith('music')) {
      return true;
    }

    // Check badges or metadata within the YouTube card
    if (cardEl) {
      if (cardEl.closest && cardEl.closest('ytd-rich-shelf-renderer[is-music], ytd-music-carousel-shelf-renderer')) {
        return true;
      }
      const badge = cardEl.querySelector && cardEl.querySelector(
        'ytd-badge-supported-renderer, .badge-style-type-simple, [aria-label*="Official Artist" i], [aria-label*="Music" i]'
      );
      if (badge) {
        const badgeText = (badge.getAttribute('aria-label') || badge.textContent || '').toLowerCase();
        if (badgeText.includes('official artist') || badgeText.includes('music')) return true;
      }
    }
    return false;
  }

  const altTitleInFlight = new Map();
  const altTitleGenSeq = new Map();
  const modelCooldowns = new Map();

  function computeDecorrelatedJitterDelay(prevDelayMs, baseMs = 2000, maxMs = 60000, retryAfterMs = 0) {
    const safeBase = Math.max(250, baseMs);
    const safePrev = Math.max(safeBase, prevDelayMs || safeBase);
    const safeMax = Math.max(safeBase, maxMs);
    const upper = Math.min(safeMax, safePrev * 3);
    const jittered = Math.round(safeBase + Math.random() * Math.max(0, upper - safeBase));
    if (retryAfterMs > 0) {
      return Math.min(safeMax, Math.max(jittered, Math.round(retryAfterMs)));
    }
    return jittered;
  }

  function isModelInCooldown(model) {
    const entry = modelCooldowns.get(model);
    if (!entry) return false;
    if (Date.now() >= entry.until) {
      modelCooldowns.delete(model);
      return false;
    }
    return true;
  }

  function recordModelCooldown(model, err) {
    const prev = modelCooldowns.get(model);
    const delayMs = computeDecorrelatedJitterDelay(prev?.delayMs || 2000, 2000, 60000, err?.retryMs || 0);
    modelCooldowns.set(model, { until: Date.now() + delayMs, delayMs, lastError: err?.message || String(err?.status || '') });
    return delayMs;
  }

  const altTitleLimiter = new AskSemaphore(2);

  function getOrderedKeysForAltTitles() {
    const stored = getStoredKeys();
    const lastId = getLastKeyId();
    if (!lastId) return stored;
    const primary = stored.filter((k) => k && k.id === lastId);
    const rest = stored.filter((k) => k && k.id !== lastId);
    return [...primary, ...rest];
  }

  function getCachedSummaryTextForAltTitle(videoId) {
    if (!videoId) return '';
    const personas = [];
    const activePersona = getDefaultSummaryPersona();
    if (activePersona) personas.push(activePersona);
    if (!personas.includes('executive')) personas.push('executive');
    for (const p of personas) {
      for (const src of ['video', 'text']) {
        const cached = readCache(videoId, 'summary', src, true, p);
        if (cached && typeof cached.text === 'string' && cached.text.trim().length >= 25) {
          return cached.text.trim();
        }
      }
    }
    return '';
  }

