  // --- REPRESENTATIVE VIDEO FRAME & YOUTUBE HEATMAP ("MOST REPLAYED") HELPERS ---

  const NO_BEST_FRAME_CHOICE = 'NO_BEST_FRAME';

  function extractBalancedJsonObjectFromIndex(src, startBrace, maxLen = 180000) {
    if (!src || startBrace < 0 || src[startBrace] !== '{') return null;
    let depth = 0;
    let inString = false;
    let escaped = false;
    const limit = Math.min(src.length, startBrace + maxLen);
    for (let i = startBrace; i < limit; i++) {
      const ch = src[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          return src.slice(startBrace, i + 1);
        }
      }
    }
    return null;
  }

  function collectHeatmapMarkersFromValue(node, out, depth = 0) {
    if (!node || typeof node !== 'object' || depth > 14) return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        collectHeatmapMarkersFromValue(node[i], out, depth + 1);
      }
      return;
    }
    const obj = node;
    const hm = obj.heatMarkerRenderer && typeof obj.heatMarkerRenderer === 'object' ? obj.heatMarkerRenderer : obj;
    const rawStart =
      hm.timeRangeStartMillis !== undefined
        ? hm.timeRangeStartMillis
        : hm.startMillis !== undefined
          ? hm.startMillis
          : hm.startMs;
    const rawScore =
      hm.heatMarkerIntensityScoreNormalized !== undefined
        ? hm.heatMarkerIntensityScoreNormalized
        : hm.intensityScoreNormalized !== undefined
          ? hm.intensityScoreNormalized
          : hm.intensityScore;
    const rawDur =
      hm.markerDurationMillis !== undefined
        ? hm.markerDurationMillis
        : hm.durationMillis !== undefined
          ? hm.durationMillis
          : hm.durationMs;

    if (rawStart !== undefined && rawScore !== undefined) {
      const startMs = Number(rawStart);
      const score = Number(rawScore);
      const durationMs = Number(rawDur || 0);
      if (Number.isFinite(startMs) && startMs >= 0 && Number.isFinite(score) && score >= 0) {
        out.push({
          startMs,
          durationMs: Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0,
          intensityScore: Math.max(0, Math.min(1, score))
        });
      }
    }

    const markerType = String(obj.markerType || '');
    if (markerType && markerType !== 'MARKER_TYPE_HEATMAP' && Array.isArray(obj.markers)) {
      return;
    }
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      const val = obj[keys[i]];
      if (val && typeof val === 'object') {
        collectHeatmapMarkersFromValue(val, out, depth + 1);
      }
    }
  }

  function parseYouTubeHeatmapFromHtmlOrData(htmlOrData) {
    const rawList = [];
    if (!htmlOrData) return rawList;

    if (typeof htmlOrData === 'object') {
      collectHeatmapMarkersFromValue(htmlOrData, rawList, 0);
    } else {
      const src = String(htmlOrData || '');
      if (
        src &&
        (src.includes('MARKER_TYPE_HEATMAP') ||
          src.includes('heatMarkerRenderer') ||
          src.includes('intensityScoreNormalized') ||
          src.includes('heatMarkerIntensityScoreNormalized'))
      ) {
        const markerRegex = /"(?:macroMarkersListEntity|markersList|heatMarkersRenderer|frameworkUpdates)"\s*:\s*/g;
        let match;
        while ((match = markerRegex.exec(src)) !== null) {
          let pos = match.index + match[0].length;
          while (pos < src.length && /\s/.test(src[pos])) pos++;
          if (src[pos] === '{') {
            const jsonStr = extractBalancedJsonObjectFromIndex(src, pos, 220000);
            if (jsonStr) {
              try {
                const parsed = JSON.parse(jsonStr);
                collectHeatmapMarkersFromValue(parsed, rawList, 0);
                if (rawList.length > 0) break;
              } catch (_) {}
            }
          }
        }

        if (rawList.length === 0) {
          const itemRegex = /\{"(?:heatMarkerRenderer|startMillis|timeRangeStartMillis)"[^}]*(?:intensityScoreNormalized|heatMarkerIntensityScoreNormalized)[^}]*\}/g;
          let m;
          while ((m = itemRegex.exec(src)) !== null) {
            try {
              const parsedItem = JSON.parse(m[0]);
              collectHeatmapMarkersFromValue(parsedItem, rawList, 0);
            } catch (_) {}
          }
        }
      }
    }

    if (rawList.length === 0) return [];
    const byStart = new Map();
    for (const item of rawList) {
      const key = Math.round(item.startMs);
      const prev = byStart.get(key);
      if (!prev || item.intensityScore > prev.intensityScore) {
        byStart.set(key, item);
      }
    }
    return Array.from(byStart.values()).sort((a, b) => a.startMs - b.startMs);
  }

  function findMostReplayedHeatmapTimestamp(markersInput, durationSeconds = 0) {
    const markers = Array.isArray(markersInput)
      ? markersInput
          .map((m) => {
            const startMs = Number(m?.startMs ?? m?.startMillis ?? m?.timeRangeStartMillis);
            const durationMs = Number(m?.durationMs ?? m?.durationMillis ?? m?.markerDurationMillis ?? 0);
            const intensityScore = Number(
              m?.intensityScore ?? m?.intensityScoreNormalized ?? m?.heatMarkerIntensityScoreNormalized
            );
            if (!Number.isFinite(startMs) || startMs < 0 || !Number.isFinite(intensityScore) || intensityScore < 0) {
              return null;
            }
            return {
              startMs,
              durationMs: Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0,
              intensityScore: Math.max(0, Math.min(1, intensityScore))
            };
          })
          .filter(Boolean)
          .sort((a, b) => a.startMs - b.startMs)
      : parseYouTubeHeatmapFromHtmlOrData(markersInput);

    if (!markers.length) return null;

    let best = null;
    for (let i = 0; i < markers.length; i++) {
      const cur = markers[i];
      if (!best) {
        best = cur;
        continue;
      }
      if (cur.intensityScore > best.intensityScore) {
        best = cur;
      } else if (cur.intensityScore === best.intensityScore && best.startMs === 0 && cur.startMs > 0) {
        best = cur;
      }
    }
    if (!best) return null;

    let seconds = Math.max(0, Math.round(best.startMs / 1000));
    if (durationSeconds > 5 && seconds >= durationSeconds) {
      seconds = Math.max(0, Math.floor(durationSeconds - 2));
    }
    return {
      seconds,
      tsStr: formatSecondsToTimestamp(seconds),
      score: Math.round(best.intensityScore * 1000) / 1000,
      durationMs: best.durationMs,
      source: 'most_replayed'
    };
  }

  function extractCandidateVideoFrames(options = {}) {
    const opts = options || {};
    const maxCandidates = Math.max(1, Math.min(10, Math.floor(Number(opts.maxCandidates) || 6)));
    const durationSeconds = Math.max(0, Number(opts.durationSeconds) || 0);
    const minGapSec = durationSeconds > 0 && durationSeconds < 90 ? 6 : 14;

    const rawCandidates = [];
    const pushCandidate = (seconds, label, kind) => {
      const sec = Math.max(0, Math.round(seconds));
      if (durationSeconds > 6 && sec >= durationSeconds) return;
      if (rawCandidates.some((c) => Math.abs(c.seconds - sec) < minGapSec)) return;
      const cleanLabel = String(label || '')
        .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
        .replace(/\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120);
      rawCandidates.push({
        seconds: sec,
        label: cleanLabel || `Video moment at ${formatSecondsToTimestamp(sec)}`,
        kind
      });
    };

    const summaryLines = String(opts.summary || '').split('\n');
    for (let i = 0; i < summaryLines.length; i++) {
      const vm = parseVisualMarkerFromLine(summaryLines[i]);
      if (vm && vm.kind === 'frame') {
        pushCandidate(vm.seconds, vm.caption, 'summary_frame');
      }
    }

    const chaptersList =
      Array.isArray(opts.chapters) && opts.chapters.length > 0
        ? opts.chapters
        : opts.summary
          ? extractSummaryChapters(opts.summary, [], durationSeconds)
          : [];
    for (let i = 0; i < chaptersList.length; i++) {
      const ch = chaptersList[i];
      if (ch && Number.isFinite(ch.startSec) && (ch.startSec > 0 || chaptersList.length === 1)) {
        if (!isSponsorOrPromoLine(ch.title || '')) {
          pushCandidate(ch.startSec, ch.title || '', 'chapter');
        }
      }
    }

    const cleanTx = stripSponsorAndPromoFromText(String(opts.transcript || '')) || String(opts.transcript || '');
    const parsedTx = parseTranscriptCues(cleanTx, { skipSilence: true });
    const cues = (parsedTx?.cues || []).filter(
      (c) => c && c.text && c.text.length >= 16 && !isSponsorOrPromoLine(c.text)
    );
    if (cues.length > 0) {
      const step = Math.max(1, Math.floor(cues.length / Math.max(1, maxCandidates)));
      for (let i = 0; i < cues.length && rawCandidates.length < maxCandidates; i += step) {
        if (cues[i].startSec === 0 && cues.length > 1) continue;
        pushCandidate(cues[i].startSec, cues[i].text, 'transcript_cue');
      }
      for (let i = 0; i < cues.length && rawCandidates.length < maxCandidates; i++) {
        pushCandidate(cues[i].startSec, cues[i].text, 'transcript_cue');
      }
    }

    if (rawCandidates.length === 0 && durationSeconds > 10) {
      for (const frac of [0.22, 0.5, 0.78]) {
        pushCandidate(Math.round(durationSeconds * frac), `Scene at ${Math.round(frac * 100)}%`, 'storyboard_sample');
      }
    }

    const sliced = rawCandidates.slice(0, maxCandidates).sort((a, b) => a.seconds - b.seconds);
    return sliced.map((c, idx) => ({
      id: `frame_${idx}`,
      seconds: c.seconds,
      tsStr: formatSecondsToTimestamp(c.seconds),
      label: c.label,
      kind: c.kind
    }));
  }

  function buildBestFrameDecisionBody(options = {}) {
    const opts = options || {};
    const candidates = Array.isArray(opts.candidates) ? opts.candidates : [];
    const rawOrigTitle = String(opts.videoTitle || '').replace(/\s+/g, ' ').trim();
    const rawAiTitle = String(opts.aiTitle || '').replace(/\s+/g, ' ').trim();
    const candidateIds = candidates.map((c) => c.id).filter(Boolean);
    const choices = Array.from(new Set([...candidateIds, NO_BEST_FRAME_CHOICE]));
    const candidateSummary = candidates
      .map((c) => `${c.id}@${c.tsStr}: ${c.label.slice(0, 72)}`)
      .join(' | ')
      .slice(0, 480);

    const mergedCriteria = Object.assign({}, opts.extraCriteria || {}, {
      ai_title: rawAiTitle.slice(0, 200),
      candidate_count: candidates.length,
      candidate_frames: candidateSummary || 'none',
      duration_seconds: Math.max(0, Math.round(Number(opts.durationSeconds) || 0)),
      has_heatmap_peak: Boolean(opts.heatmapPeak),
      has_storyboard: Boolean(opts.hasStoryboard),
      heatmap_peak_ts: opts.heatmapPeak?.tsStr || '',
      original_title: rawOrigTitle.slice(0, 200)
    });

    const sortedKeys = Object.keys(mergedCriteria)
      .map((k) => k.replace(/[^a-zA-Z0-9_.-]/g, '_'))
      .filter(Boolean)
      .sort();
    const normalizedCriteria = {};
    for (const k of sortedKeys) {
      normalizedCriteria[k] = String(mergedCriteria[k]);
    }

    return {
      model: DECISION_COORDINATOR_MODEL,
      questions: {
        thumbnail_frame: {
          type: 'CHOICE',
          prompt: `Select the single candidate frame ID that best visually represents the video and its factual title ("${rawAiTitle || rawOrigTitle}"). Choose ${NO_BEST_FRAME_CHOICE} if there is no particular standout visual frame that uniquely represents the video (for example uniform commentary/talking-head segments), so YouTube's most replayed / most viewed heatmap segment is used instead.`,
          choices,
          criteria: normalizedCriteria
        }
      }
    };
  }

  function parseBestFrameDecisionChoice(res, candidates = []) {
    const list = Array.isArray(candidates) ? candidates : [];
    const rawChoice =
      res?.answers?.thumbnail_frame?.choice ??
      res?.answers?.thumbnail_frame?.value ??
      res?.answers?.route?.choice ??
      res?.answers?.route?.value ??
      res?.decisions?.[0]?.answer ??
      res?.choice ??
      res?.selected ??
      '';
    const cleaned = String(rawChoice || '').trim();
    if (!cleaned || cleaned.toUpperCase() === NO_BEST_FRAME_CHOICE) {
      return {
        choice: NO_BEST_FRAME_CHOICE,
        isNoBestFrame: true,
        candidate: null
      };
    }
    const byId = list.find((c) => c.id.toLowerCase() === cleaned.toLowerCase());
    if (byId) {
      return {
        choice: byId.id,
        isNoBestFrame: false,
        candidate: byId
      };
    }
    const byTs = list.find((c) => c.tsStr === cleaned || c.tsStr === cleaned.replace(/[\[\]]/g, ''));
    if (byTs) {
      return {
        choice: byTs.id,
        isNoBestFrame: false,
        candidate: byTs
      };
    }
    return {
      choice: NO_BEST_FRAME_CHOICE,
      isNoBestFrame: true,
      candidate: null
    };
  }

  function resolveRepresentativeVideoFrame(options) {
    const opts = options || {};
    const videoId = String(opts.videoId || '').trim();
    const durationSeconds = Math.max(0, Number(opts.durationSeconds) || 0);
    const candidates = Array.isArray(opts.candidates) ? opts.candidates : [];
    const heatmapPeak = opts.heatmapMarkers
      ? findMostReplayedHeatmapTimestamp(opts.heatmapMarkers, durationSeconds)
      : null;

    let seconds = 0;
    let source = 'storyboard_fallback';
    let reason = '';
    let label = '';
    let heatmapScore = undefined;

    const parsedDecision =
      opts.decisionResult !== undefined && opts.decisionResult !== null
        ? parseBestFrameDecisionChoice(opts.decisionResult, candidates)
        : null;

    if (parsedDecision && !parsedDecision.isNoBestFrame && parsedDecision.candidate) {
      seconds = parsedDecision.candidate.seconds;
      source = 'decision_model';
      label = parsedDecision.candidate.label;
      reason = `gemini-decision-1 selected ${parsedDecision.candidate.tsStr}: ${parsedDecision.candidate.label}`;
    } else if (heatmapPeak) {
      seconds = heatmapPeak.seconds;
      source = 'most_replayed';
      heatmapScore = heatmapPeak.score;
      const matchedCue = candidates.find((c) => Math.abs(c.seconds - heatmapPeak.seconds) <= 20);
      label = matchedCue?.label || 'Most replayed segment';
      reason =
        parsedDecision?.isNoBestFrame
          ? `No single standout frame — fell back to most replayed (${heatmapPeak.tsStr})`
          : `Most replayed segment from YouTube heatmap (${heatmapPeak.tsStr})`;
    } else if (candidates.length > 0 && !(parsedDecision?.isNoBestFrame)) {
      const preferred =
        candidates.find((c) => c.kind === 'summary_frame') ||
        candidates[Math.min(candidates.length - 1, Math.floor(candidates.length / 2))] ||
        candidates[0];
      seconds = preferred.seconds;
      source = 'candidate_fallback';
      label = preferred.label;
      reason = `Representative candidate frame (${preferred.tsStr})`;
    } else if (candidates.length > 0) {
      const mid = candidates[Math.min(candidates.length - 1, Math.floor(candidates.length / 2))];
      seconds = mid.seconds;
      source = 'candidate_fallback';
      label = mid.label;
      reason = `Mid-video candidate frame (${mid.tsStr})`;
    } else {
      seconds = durationSeconds > 0 ? Math.max(2, Math.round(durationSeconds * 0.45)) : 45;
      source = 'storyboard_fallback';
      label = 'Mid-video frame';
      reason = `Mid-video storyboard frame (${formatSecondsToTimestamp(seconds)})`;
    }

    const tsStr = formatSecondsToTimestamp(seconds);
    const storyboardFrame = opts.storyboardConfig
      ? computeStoryboardFrameInfo(opts.storyboardConfig, seconds)
      : null;
    const fallbackUrl = getVideoThumbnailFallbackUrl(videoId, seconds, durationSeconds);

    return Object.assign(
      {
        seconds,
        tsStr,
        source,
        reason,
        label,
        storyboardFrame,
        fallbackUrl
      },
      typeof heatmapScore === 'number' ? { heatmapScore } : {}
    );
  }

  function getAppThemeMode() {
    const raw = GM_getValue('app_theme_mode', 'dark');
    return normalizeAppThemeMode(raw);
  }

  function getEffectiveAppTheme() {
    return resolveEffectiveAppTheme(getAppThemeMode(), getSystemPrefersDark());
  }

  function getUiAccentColor() {
    return normalizeAccentColorHex(GM_getValue('ui_accent_color', ''));
  }

  function syncSettingsAccentDom(accentHex) {
    if (!shadowRoot || typeof shadowRoot.querySelectorAll !== 'function') return;
    const clean = normalizeAccentColorHex(accentHex);
    const previewHex = clean || '#93C5FD';
    shadowRoot.querySelectorAll('.yt-accent-swatch').forEach((btn) => {
      const hex = btn.getAttribute('data-accent-hex');
      const isAct = Boolean(clean && hex === clean);
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
    });
    shadowRoot.querySelectorAll('.yt-accent-hex-input').forEach((inp) => {
      inp.value = clean || 'Default (#a3c9ff)';
    });
    shadowRoot.querySelectorAll('.yt-accent-color-input').forEach((inp) => {
      inp.value = previewHex;
    });
    shadowRoot.querySelectorAll('.yt-accent-wheel-thumb').forEach((thumb) => {
      const pt = hexToColorWheelPoint(clean || '#93C5FD');
      thumb.style.left = `${((0.5 + pt.nx * 0.5) * 100).toFixed(2)}%`;
      thumb.style.top = `${((0.5 + pt.ny * 0.5) * 100).toFixed(2)}%`;
      thumb.style.background = previewHex;
    });
  }

  function applyShadowAppTheme() {
    const mode = getAppThemeMode();
    const eff = resolveEffectiveAppTheme(mode, getSystemPrefersDark());
    const uiPrefs = getUiFormattingPrefs();
    const genPrefs = getGeneratedTextPrefs();
    const fmtVars = resolveFormattingCssVars(uiPrefs, genPrefs).vars;
    const accentHex = getUiAccentColor();
    const accentVars = resolveAccentCssVars(accentHex, eff);
    const host = (shadowRoot && shadowRoot.host) || (typeof document !== 'undefined' ? document.getElementById('yt-ai-summary-host') : null);
    if (host && host.classList) {
      host.classList.remove('yt-ui-light', 'yt-ui-dark');
      host.classList.add(eff === 'light' ? 'yt-ui-light' : 'yt-ui-dark');
      if (typeof host.setAttribute === 'function') {
        host.setAttribute('data-app-theme-mode', mode);
        host.setAttribute('data-app-theme', eff);
        host.setAttribute('data-ui-density', uiPrefs.density);
        host.setAttribute('data-gen-rich', genPrefs.richFormatting ? 'true' : 'false');
        host.setAttribute('data-ui-accent', accentHex || 'default');
      }
      if (host.style && typeof host.style.setProperty === 'function') {
        for (const [k, v] of Object.entries(fmtVars)) {
          host.style.setProperty(k, v);
        }
        for (const k of ACCENT_CSS_VAR_KEYS) {
          if (k in accentVars) host.style.setProperty(k, accentVars[k]);
          else if (typeof host.style.removeProperty === 'function') host.style.removeProperty(k);
        }
      }
    }
    if (typeof document !== 'undefined') {
      const launchers = document.querySelectorAll('.yt-topbar-launcher-btn');
      for (const lbtn of launchers) {
        lbtn.classList.remove('yt-ui-light', 'yt-ui-dark');
        lbtn.classList.add(eff === 'light' ? 'yt-ui-light' : 'yt-ui-dark');
        if (lbtn.style && typeof lbtn.style.setProperty === 'function') {
          if (accentHex && accentVars['--md-sys-color-primary']) {
            lbtn.style.setProperty('--md-sys-color-primary', accentVars['--md-sys-color-primary']);
            lbtn.style.setProperty('--yt-accent-border', accentVars['--yt-accent-border']);
            lbtn.style.setProperty('--yt-accent-tint-strong', accentVars['--yt-accent-tint-strong']);
          } else if (typeof lbtn.style.removeProperty === 'function') {
            lbtn.style.removeProperty('--md-sys-color-primary');
            lbtn.style.removeProperty('--yt-accent-border');
            lbtn.style.removeProperty('--yt-accent-tint-strong');
          }
        }
      }
    }
    if (shadowRoot && typeof shadowRoot.querySelectorAll === 'function') {
      const btns = shadowRoot.querySelectorAll('.yt-app-theme-btn');
      for (const btn of btns) {
        const opt = btn.getAttribute('data-app-theme');
        const active = opt === mode;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
      syncSettingsAccentDom(accentHex);
    }
    return eff;
  }

  function setAppThemeMode(mode) {
    const normalized = normalizeAppThemeMode(mode);
    safeGmSet('app_theme_mode', normalized, { retryWithEviction: false });
    return applyShadowAppTheme();
  }

  function setUiAccentColor(hex) {
    const normalized = normalizeAccentColorHex(hex);
    safeGmSet('ui_accent_color', normalized, { retryWithEviction: false });
    applyShadowAppTheme();
    return normalized;
  }

  let appThemeMediaListenerAttached = false;
  function ensureAppThemeMediaListener() {
    if (appThemeMediaListenerAttached) return;
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq && typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', () => {
        if (getAppThemeMode() === 'system') {
          applyShadowAppTheme();
        }
      });
      appThemeMediaListenerAttached = true;
    }
  }

  function normalizeAltTitleMode(val) {
    if (val === false) return 'off';
    if (val === true) return 'on';
    const s = String(val ?? '').trim().toLowerCase();
    if (s === 'off' || s === 'false' || s === 'disabled') return 'off';
    if (s === 'manual' || s === 'click' || s === 'on_demand') return 'manual';
    return 'on';
  }

  function getAltTitlesEnabled() {
    return Boolean(GM_getValue('alt_titles_enabled', true));
  }

  function getAltTitleMode() {
    const stored = GM_getValue('alt_title_mode', null);
    if (stored === null || stored === undefined || stored === '') {
      return getAltTitlesEnabled() ? 'on' : 'off';
    }
    return normalizeAltTitleMode(stored);
  }

  function setAltTitleMode(mode) {
    const normalized = normalizeAltTitleMode(mode);
    safeGmSet('alt_title_mode', normalized, { retryWithEviction: false });
    safeGmSet('alt_titles_enabled', normalized !== 'off', { retryWithEviction: false });
    if (shadowRoot) {
      const altCheckboxes = shadowRoot.querySelectorAll('.yt-alt-titles-setting-checkbox');
      for (const cb of altCheckboxes) {
        cb.checked = normalized === 'on';
      }
      const modeBtns = shadowRoot.querySelectorAll('.yt-alt-title-mode-btn');
      for (const btn of modeBtns) {
        const isAct = btn.getAttribute('data-alt-title-mode') === normalized;
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      }
    }
    if (typeof refreshAllFeedCardTitles === 'function') {
      refreshAllFeedCardTitles();
    }
    return normalized;
  }

  function setAltTitlesEnabled(val) {
    const enabled = Boolean(val);
    safeGmSet('alt_titles_enabled', enabled, { retryWithEviction: false });
    safeGmSet('alt_title_mode', enabled ? 'on' : 'off', { retryWithEviction: false });
    if (shadowRoot) {
      const altCheckboxes = shadowRoot.querySelectorAll('.yt-alt-titles-setting-checkbox');
      for (const cb of altCheckboxes) {
        cb.checked = enabled;
      }
      const modeBtns = shadowRoot.querySelectorAll('.yt-alt-title-mode-btn');
      for (const btn of modeBtns) {
        const isAct = btn.getAttribute('data-alt-title-mode') === (enabled ? 'on' : 'off');
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      }
    }
    if (typeof refreshAllFeedCardTitles === 'function') {
      refreshAllFeedCardTitles();
    }
  }

  // --- FEAT-01: Interactive Timestamp Helpers ---
  function parseTimestampToSeconds(tsStr) {
    const parts = String(tsStr || '').replace(/[\[\]]/g, '').trim().split(':').map(Number);
    if (parts.some((n) => !Number.isFinite(n))) return 0;
    if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    }
    return 0;
  }

  function formatSecondsToTimestamp(seconds) {
    const clamped = Math.max(0, Math.floor(Number(seconds) || 0));
    const h = Math.floor(clamped / 3600);
    const m = Math.floor((clamped % 3600) / 60);
    const s = clamped % 60;
    const sStr = s < 10 ? `0${s}` : `${s}`;
    if (h > 0) {
      const mStr = m < 10 ? `0${m}` : `${m}`;
      return `${h}:${mStr}:${sStr}`;
    }
    const mStr = m < 10 ? `0${m}` : `${m}`;
    return `${mStr}:${sStr}`;
  }

  function findTranscriptCueIndexForSeconds(cues, targetSec) {
    if (!Array.isArray(cues) || cues.length === 0 || !Number.isFinite(targetSec)) return -1;
    const clamped = Math.max(0, Math.floor(targetSec));
    let bestIdx = 0;
    for (let i = 0; i < cues.length; i++) {
      if (cues[i].startSec <= clamped) {
        bestIdx = i;
      } else {
        break;
      }
    }
    return bestIdx;
  }

  // --- FEAT-02: Per-Channel Auto-Title Allow/Exempt Rules ---
  function normalizeChannelRuleKey(channelName) {
    const cleaned = String(channelName || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
    if (!cleaned || cleaned === '__proto__' || cleaned === 'constructor' || cleaned === 'prototype') {
      return '';
    }
    return cleaned;
  }

  function normalizeChannelTitleRules(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      const key = normalizeChannelRuleKey(k);
      if (!key) continue;
      if (v === 'exempt' || v === 'force_ai') {
        out[key] = v;
      }
    }
    return out;
  }

  function getChannelTitleRules() {
    return normalizeChannelTitleRules(GM_getValue('channel_title_rules', {}));
  }

  function setChannelTitleRule(channelName, rule) {
    const next = getChannelTitleRules();
    const key = normalizeChannelRuleKey(channelName);
    if (!key) return next;
    if (rule === 'exempt' || rule === 'force_ai') {
      next[key] = rule;
    } else {
      delete next[key];
    }
    safeGmSet('channel_title_rules', next, { retryWithEviction: false });
    if (typeof refreshAllFeedCardTitles === 'function') {
      refreshAllFeedCardTitles();
    }
    return next;
  }

  function resolveAutoTitleDecision(options) {
    const opts = options || {};
    const key = normalizeChannelRuleKey(opts.channelName || '');
    const rule = (key && opts.channelRules && opts.channelRules[key]) || 'default';
    const globalMode =
      opts.altTitleMode !== undefined
        ? normalizeAltTitleMode(opts.altTitleMode)
        : opts.altTitlesEnabled === false
        ? 'off'
        : 'on';
    const effectiveHasDeArrow = Boolean(opts.hasDeArrowTitle && !opts.dearrowSameAsOriginal);

    if (opts.manualOverride === 'ai') {
      return { mode: 'ai', rule, shouldAutoFetchAi: true };
    }
    if (opts.manualOverride === 'dearrow') {
      return { mode: opts.hasDeArrowTitle ? 'dearrow' : 'original', rule, shouldAutoFetchAi: false };
    }
    if (opts.manualOverride === 'original') {
      return { mode: 'original', rule, shouldAutoFetchAi: false };
    }

    if (rule === 'exempt') {
      if (opts.isMusic) return { mode: 'music', rule, shouldAutoFetchAi: false };
      return { mode: opts.hasDeArrowTitle ? 'dearrow' : 'original', rule, shouldAutoFetchAi: false };
    }

    if (rule === 'force_ai' && globalMode === 'on') {
      return { mode: 'ai', rule, shouldAutoFetchAi: true };
    }

    if (opts.isMusic) {
      return { mode: 'music', rule, shouldAutoFetchAi: false };
    }
    if (effectiveHasDeArrow) {
      return { mode: 'dearrow', rule, shouldAutoFetchAi: false };
    }
    if (globalMode !== 'on') {
      return { mode: opts.hasDeArrowTitle ? 'dearrow' : 'original', rule, shouldAutoFetchAi: false };
    }
    return { mode: 'ai', rule, shouldAutoFetchAi: true };
  }

  // --- FEAT-03: Summary Persona & Output Format Presets ---
  const SUMMARY_PERSONA_PRESETS = {
    executive: {
      id: 'executive',
      label: 'Executive Brief',
      shortLabel: 'Executive',
      description: 'High-signal thesis, core takeaways, and concise bottom-line verdict.',
      systemDirective:
        'Adopt an Executive Brief persona: lead with the bottom-line thesis, eliminate filler, and isolate the top 3-5 high-leverage insights.',
      promptAppendix: ''
    },
    technical: {
      id: 'technical',
      label: 'Deep Technical / Code',
      shortLabel: 'Technical',
      description: 'Architecture mechanics, APIs/commands, equations, benchmarks, and edge cases.',
      systemDirective:
        'Adopt a Principal Systems Engineer persona: preserve exact formulas, metrics, code/CLI patterns, architecture trade-offs, and quantitative bounds without oversimplification.',
      promptAppendix:
        '\nFormat emphasis (Deep Technical / Code): Include "## Technical architecture & mechanics" with concrete formulas, parameters, code or protocol specifics, and trade-offs.'
    },
    quiz: {
      id: 'quiz',
      label: 'Study Quiz & Flashcards',
      shortLabel: 'Study Quiz',
      description: 'Concept recap plus active-recall self-test questions with concise answers.',
      systemDirective:
        'Adopt an Interactive Tutor persona: explain core mental models clearly and finish with active-recall flashcards and conceptual check questions.',
      promptAppendix:
        '\nFormat emphasis (Study Quiz & Flashcards): Include a "## Study Flashcards & Self-Test" section with 4 focused Q&A pairs covering the hardest concepts in the video.'
    },
    chronological: {
      id: 'chronological',
      label: 'Chronological Timeline',
      shortLabel: 'Timeline',
      description: 'Strict time-indexed walkthrough with [MM:SS] markers for rapid chapter navigation.',
      systemDirective:
        'Adopt a Chronological Indexer persona: trace the video sequentially from opening premise to conclusion with explicit [MM:SS] markers on every topic shift.',
      promptAppendix:
        '\nFormat emphasis (Chronological Timeline): Structure the walkthrough strictly in chronological [MM:SS] order so every transition has an accurate clickable timestamp.'
    }
  };

  function normalizeSummaryPersona(raw) {
    if (raw === 'technical' || raw === 'quiz' || raw === 'chronological' || raw === 'executive') {
      return raw;
    }
    return 'executive';
  }

  function getDefaultSummaryPersona() {
    return normalizeSummaryPersona(GM_getValue('summary_persona', 'executive'));
  }

  function setDefaultSummaryPersona(persona) {
    const normalized = normalizeSummaryPersona(persona);
    safeGmSet('summary_persona', normalized, { retryWithEviction: false });
    if (shadowRoot) {
      shadowRoot.querySelectorAll('.yt-persona-select, .yt-settings-persona-select').forEach((sel) => {
        if (sel.value !== normalized) sel.value = normalized;
      });
    }
    return normalized;
  }

  function resolveSummaryPersonaInstruction(persona, transcriptMode = 'fast') {
    const safePersona = normalizeSummaryPersona(persona);
    const preset = SUMMARY_PERSONA_PRESETS[safePersona];
    const base =
      transcriptMode === 'deep'
        ? `You are an expert analytical researcher. Produce an exhaustive, deep, and highly detailed summary in English.\nProvide a thorough chronological walkthrough with precise timestamps [MM:SS] for every distinct topic change.\nDelve deeply into specific claims, quantitative figures, underlying mechanics, formulas, and arguments.\nInclude rich context, nuance, technical distinctions, and direct quotes where significant.\nEnsure comprehensive coverage so no important insight is omitted.`
        : `You are an expert executive summarizer. Produce an ultra-fast, high-signal, concise summary in English.\nPrioritize brevity, punchy takeaways, and rapid consumption (< 2 minutes reading time).\nFocus strictly on the core thesis and top 3-5 crucial insights.\nEliminate all filler, pleasantries, and tangential elaboration.\nDeliver maximum information density in the shortest reading time.`;
    if (safePersona === 'executive' && transcriptMode === 'fast') {
      return base;
    }
    return `${base}\n${preset.systemDirective}`;
  }

  function resolveSummaryPersonaPromptSuffix(persona) {
    const safePersona = normalizeSummaryPersona(persona);
    return SUMMARY_PERSONA_PRESETS[safePersona].promptAppendix;
  }

  function isVideoTaggedAiGenerated(videoId, cardEl = null) {
    if (cardEl && hasAiMadeBadgeInRoot(cardEl)) {
      if (videoId) setVideoAiMadeTag(videoId, true, { skipRetroSync: true });
      return true;
    }
    if (!videoId) return false;
    if (aiMadeMemoryCache.has(videoId)) return Boolean(aiMadeMemoryCache.get(videoId));
    const watchMeta = watchMetadataCache.get(videoId);
    if (watchMeta && watchMeta.isAiGenerated) {
      aiMadeMemoryCache.set(videoId, true);
      return true;
    }
    const stored = GM_getValue('ai_made:' + videoId, false);
    if (stored === true) {
      aiMadeMemoryCache.set(videoId, true);
      return true;
    }
    if (typeof document !== 'undefined') {
      const watchId = getCurrentWatchVideoId();
      if (watchId && watchId === videoId) {
        const watchMetaEl = document.querySelector('ytd-watch-metadata');
        if (watchMetaEl && hasAiMadeBadgeInRoot(watchMetaEl)) {
          setVideoAiMadeTag(videoId, true, { skipRetroSync: true });
          return true;
        }
      }
    }
    return false;
  }

  function extractVideoIdFromHref(href) {
    if (!href || typeof href !== 'string') return null;
    const watchMatch = /[?&]v=([a-zA-Z0-9_-]{8,32})/.exec(href);
    if (watchMatch) return watchMatch[1];
    const shortsMatch = /\/shorts\/([a-zA-Z0-9_-]{8,32})(?:[?&#/]|$)/.exec(href);
    if (shortsMatch) return shortsMatch[1];
    const liveMatch = /\/live\/([a-zA-Z0-9_-]{8,32})(?:[?&#/]|$)/.exec(href);
    if (liveMatch) return liveMatch[1];
    return null;
  }

  function getCurrentWatchVideoId() {
    if (typeof window === 'undefined' || !window.location) return '';
    const rawHref = `${window.location.pathname || ''}${window.location.search || ''}`;
    return extractVideoIdFromHref(rawHref) || '';
  }

  function getAiMadeIndex() {
    return normalizeIndexMap(safeGmGet('ai_made_index', {}));
  }

  function setVideoAiMadeTag(videoId, isAi = true, opts = {}) {
    if (!videoId || !isAi) return false;
    const prevVal = aiMadeMemoryCache.get(videoId) === true || safeGmGet('ai_made:' + videoId, false) === true;
    aiMadeMemoryCache.set(videoId, true);
    const writeRes = safeGmSet('ai_made:' + videoId, true, { excludeVideoId: videoId });
    if (writeRes.ok) {
      const nextIdx = Object.assign({}, getAiMadeIndex());
      nextIdx[videoId] = Date.now();
      const evicted = planBoundedEviction({
        index: nextIdx,
        maxEntries: MAX_AI_MADE_CACHE,
        skipKeys: [videoId]
      });
      for (const oldId of evicted.evicted) {
        aiMadeMemoryCache.delete(oldId);
        safeGmDelete('ai_made:' + oldId);
      }
      safeGmSet('ai_made_index', evicted.kept, { retryWithEviction: false });
    }
    if (watchMetadataCache.has(videoId)) {
      const curMeta = watchMetadataCache.get(videoId);
      if (curMeta && !curMeta.isAiGenerated) {
        watchMetadataCache.set(videoId, Object.assign({}, curMeta, { isAiGenerated: true }));
      }
    }
    if (opts && opts.skipRetroSync) return true;
    if (!prevVal) {
      const rawCached = altTitlesMemoryCache.get(videoId) || safeGmGet('alt_title:' + videoId, null);
      if (rawCached && typeof rawCached === 'string') {
        const cleaned = applyAiMadePrefix(rawCached, false);
        if (cleaned && cleaned !== rawCached) {
          setCachedAltTitle(videoId, cleaned);
        }
      }
    }
    if (typeof document !== 'undefined') {
      const cards = document.querySelectorAll(`[data-ytais-processed="true"][data-ytais-video-id="${videoId}"]`);
      for (const card of cards) {
        if (typeof syncCardAiSyntheticThumbLabel === 'function') {
          syncCardAiSyntheticThumbLabel(card, true);
        } else {
          card.dataset.ytaisAiMade = 'true';
        }
        if (card._aiTitle) {
          const nextTitle = applyAiMadePrefix(card._aiTitle, false);
          if (nextTitle && nextTitle !== card._aiTitle) {
            card._aiTitle = nextTitle;
            if (card._currentTitleMode === 'ai') {
              const titleEl = getCardTitleElement(card);
              if (titleEl) {
                setCardTitleText(card, titleEl, nextTitle);
                const isDeArrow = card.dataset.ytaisDearrow === 'true';
                const baseTitle = isDeArrow ? (card._dearrowTitle || card._originalTitle || '') : (card._originalTitle || '');
                titleEl.title = `[AI Summary Title] ${nextTitle} (${isDeArrow ? 'DeArrow' : 'Original'}: ${baseTitle})`;
              }
            }
          }
        }
      }
    }
    const win = activeWindows.get(videoId);
    if (win) {
      const candidateAi = win.aiTitle || getCachedAltTitle(videoId) || '';
      if (candidateAi) {
        const cleaned = applyAiMadePrefix(candidateAi, false);
        if (cleaned && cleaned !== win.aiTitle) {
          win.aiTitle = cleaned;
          win.syncHeaderTitleDom();
          win.commit(true);
        }
      }
    }
    return true;
  }

  function syncWatchPageAiMadeBadge() {
    if (typeof document === 'undefined') return false;
    const watchId = getCurrentWatchVideoId();
    if (!watchId) return false;
    const watchMetaEl = document.querySelector('ytd-watch-metadata');
    if (watchMetaEl && hasAiMadeBadgeInRoot(watchMetaEl)) {
      return setVideoAiMadeTag(watchId, true);
    }
    return false;
  }

  function getWatchPageTitleScope() {
    if (typeof document === 'undefined') return null;
    const watchMetaEl = document.querySelector('ytd-watch-metadata');
    if (!watchMetaEl) return null;
    const headingOrTitle =
      watchMetaEl.querySelector('#title h1') ||
      watchMetaEl.querySelector('h1.ytd-watch-metadata') ||
      watchMetaEl.querySelector('#title');
    if (!headingOrTitle) return null;
    return watchMetaEl.querySelector('#title') || headingOrTitle;
  }

  function getWatchPageWritableTitleEl(titleScope) {
    if (!titleScope) return null;
    const domInfo = getDeArrowDomElements(titleScope, true);
    if (domInfo.hasCbCustomTitle && !isElementHiddenForTitle(domInfo.cbCustomTitleEl) && domInfo.cbCustomTitleText) {
      return domInfo.cbCustomTitleEl;
    }
    return (
      domInfo.originalTitleEl ||
      titleScope.querySelector('h1 yt-formatted-string, h1 .yt-core-attributed-string, yt-formatted-string, h1') ||
      titleScope
    );
  }

  function setWatchPageTitleText(titleScope, targetEl, newText) {
    if (!titleScope || !targetEl) return;
    titleScope._ytaisMutatingTitle = true;
    titleScope._ytaisSelfMutatedTs = Date.now();
    try {
      setCardTitleText(null, targetEl, newText);
    } finally {
      titleScope._ytaisMutatingTitle = false;
      titleScope._ytaisSelfMutatedTs = Date.now();
    }
  }

  function revertWatchPageToNonAiTitle(titleScope) {
    if (!titleScope) return;
    titleScope._ytaisTitleOpSeq = (titleScope._ytaisTitleOpSeq || 0) + 1;
    titleScope._ytaisThumbOpSeq = (titleScope._ytaisThumbOpSeq || 0) + 1;
    const switchBtn = titleScope.querySelector('.yt-alt-title-btn');
    const regenBtn = titleScope.querySelector('.yt-regen-title-btn');
    if (switchBtn) switchBtn.classList.remove('loading');
    if (regenBtn) regenBtn.classList.remove('loading');

    const domInfo = getDeArrowDomElements(titleScope, true);
    const classification = inspectScopeDeArrowDom(titleScope, domInfo.originalTitleEl || titleScope, true);
    const isDeArrow = Boolean(titleScope.dataset?.ytaisDearrow === 'true' || classification.hasDeArrowTitle);

    if (isDeArrow) {
      titleScope.dataset.ytaisDearrow = 'true';
      const restoreDeArrowText = dedupeAdjacentTitleDuplicate(
        classification.detectedDeArrowTitle || titleScope._dearrowTitle || titleScope._originalTitle || ''
      );
      if (domInfo.cbCustomTitleEl) {
        titleScope._ytaisMutatingTitle = true;
        titleScope._ytaisSelfMutatedTs = Date.now();
        try {
          if (domInfo.cbCustomTitleEl.style?.display === 'none') {
            domInfo.cbCustomTitleEl.style.display = '';
          }
          if (domInfo.originalTitleEl && domInfo.originalTitleEl !== domInfo.cbCustomTitleEl) {
            domInfo.originalTitleEl.style.display = 'none';
          }
          if (domInfo.showOriginalImg) {
            domInfo.showOriginalImg.classList.remove('cbOriginalShown');
          }
          if (domInfo.showOriginalBtn && domInfo.showOriginalBtn.title?.includes('Show Formatted')) {
            domInfo.showOriginalBtn.title = 'Show Original Details';
          }
        } finally {
          titleScope._ytaisMutatingTitle = false;
          titleScope._ytaisSelfMutatedTs = Date.now();
        }
        if (restoreDeArrowText) {
          setWatchPageTitleText(titleScope, domInfo.cbCustomTitleEl, restoreDeArrowText);
        }
      } else {
        const target = getWatchPageWritableTitleEl(titleScope);
        if (target && restoreDeArrowText) {
          setWatchPageTitleText(titleScope, target, restoreDeArrowText);
        }
      }
      titleScope._userChoseAi = false;
      titleScope._currentTitleMode = 'dearrow';
      restoreOriginalThumbnailOnWatchPage(titleScope);
      if (switchBtn) updateSwitchButtonUI(switchBtn, 'dearrow', true);
      return;
    }

    const restoreOrig = dedupeAdjacentTitleDuplicate(titleScope._originalTitle || '');
    const target = domInfo.originalTitleEl || getWatchPageWritableTitleEl(titleScope);
    if (target && restoreOrig) {
      setWatchPageTitleText(titleScope, target, restoreOrig);
    }
    titleScope._userChoseAi = false;
    titleScope._currentTitleMode = 'original';
    restoreOriginalThumbnailOnWatchPage(titleScope);
    if (switchBtn) updateSwitchButtonUI(switchBtn, 'original', false);
  }

  function applyAiThumbnailToWatchPage(titleScope, frameResult) {
    if (!titleScope || !frameResult || typeof document === 'undefined') return null;
    titleScope._aiFrameSelection = frameResult;
    titleScope.dataset.ytaisThumbMode = 'video_frame';
    titleScope.dataset.ytaisThumbSource = frameResult.source || 'decision_model';
    titleScope.dataset.ytaisThumbTs = frameResult.tsStr || '';

    const videoId = titleScope.dataset?.ytaisWatchVideoId || getCurrentWatchVideoId();
    const cuedOverlay = document.querySelector('#movie_player .ytp-cued-thumbnail-overlay');
    if (cuedOverlay) {
      renderFrameOverlayInContainer(cuedOverlay, videoId, frameResult);
    }
    return frameResult;
  }

  function restoreOriginalThumbnailOnWatchPage(titleScope) {
    if (titleScope && titleScope.dataset) {
      delete titleScope.dataset.ytaisThumbMode;
      delete titleScope.dataset.ytaisThumbSource;
      delete titleScope.dataset.ytaisThumbTs;
    }
    if (typeof document !== 'undefined') {
      const cuedOverlay = document.querySelector('#movie_player .ytp-cued-thumbnail-overlay');
      if (cuedOverlay) {
        cuedOverlay
          .querySelectorAll('.yt-ai-frame-thumb-overlay, .yt-ai-frame-thumb-badge')
          .forEach((n) => n.remove());
        delete cuedOverlay.dataset.ytaisThumbMode;
        delete cuedOverlay.dataset.ytaisThumbSource;
        delete cuedOverlay.dataset.ytaisThumbTs;
      }
    }
  }

  async function applyPairedAiThumbnailForWatchPage(titleScope, videoId, origTitle, aiTitle, regenOptions = null) {
    if (!titleScope || !videoId) return null;
    const bypassCache = Boolean(regenOptions && regenOptions.bypassCache);
    const variantIndex = Math.max(0, Math.floor(Number(regenOptions && regenOptions.variantIndex) || 0));
    const thumbSeq = (titleScope._ytaisThumbOpSeq = (titleScope._ytaisThumbOpSeq || 0) + 1);
    if (!bypassCache && titleScope._aiFrameSelection && titleScope.dataset?.ytaisWatchVideoId === videoId) {
      if (titleScope._currentTitleMode === 'ai' && titleScope.isConnected) {
        applyAiThumbnailToWatchPage(titleScope, titleScope._aiFrameSelection);
      }
      return titleScope._aiFrameSelection;
    }
    const frameResult = await selectBestThumbnailFrame(videoId, origTitle, aiTitle, {
      bypassCache,
      variantIndex,
      signal: regenOptions?.signal || null
    });
    if (
      !titleScope.isConnected ||
      titleScope.dataset?.ytaisWatchVideoId !== videoId ||
      titleScope._currentTitleMode !== 'ai' ||
      titleScope._ytaisThumbOpSeq !== thumbSeq
    ) {
      return frameResult;
    }
    if (frameResult) {
      applyAiThumbnailToWatchPage(titleScope, frameResult);
    }
    return frameResult;
  }

  async function applyAiTitleToWatchPage(titleScope, forceManual = false, regenOptions = null) {
    if (!titleScope) return null;
    const videoId = titleScope.dataset?.ytaisWatchVideoId || getCurrentWatchVideoId();
    if (!videoId) return null;
    const targetVideoId = videoId;
    const opSeq = (titleScope._ytaisTitleOpSeq = (titleScope._ytaisTitleOpSeq || 0) + 1);
    const isWatchOpCurrent = () =>
      Boolean(
        titleScope &&
          titleScope.isConnected &&
          titleScope.dataset?.ytaisWatchVideoId === targetVideoId &&
          titleScope._ytaisTitleOpSeq === opSeq
      );

    const domInfo = getDeArrowDomElements(titleScope, true);
    const classification = inspectScopeDeArrowDom(titleScope, domInfo.originalTitleEl || titleScope, true);
    const isDeArrowCheck = Boolean(titleScope.dataset?.ytaisDearrow === 'true' || classification.hasDeArrowTitle);
    const watchRawAttr = domInfo.originalTitleEl?.getAttribute?.('title') || '';
    const canCompareWatch = hasComparableDeArrowOriginal(titleScope, classification, watchRawAttr);
    const watchSameAsOrig = Boolean(
      isDeArrowCheck &&
        canCompareWatch &&
        (typeof titleScope._dearrowSameAsOriginal === 'boolean'
          ? titleScope._dearrowSameAsOriginal
          : isDeArrowTitleSameAsOriginal(
              titleScope._originalTitle || classification.detectedOriginalTitle || '',
              titleScope._dearrowTitle || classification.detectedDeArrowTitle || ''
            ))
    );

    const decision = resolveAutoTitleDecision({
      altTitlesEnabled: getAltTitlesEnabled(),
      altTitleMode: getAltTitleMode(),
      isMusic: false,
      hasDeArrowTitle: isDeArrowCheck,
      dearrowSameAsOriginal: watchSameAsOrig,
      channelName: '',
      channelRules: getChannelTitleRules(),
      manualOverride: forceManual ? 'ai' : null
    });

    if (!forceManual) {
      if (!decision.shouldAutoFetchAi || titleScope._userManualOriginal) return null;
    }

    const bypassCache = Boolean(regenOptions && regenOptions.bypassCache);
    const variantIndex = Math.max(0, Math.floor(Number(regenOptions && regenOptions.variantIndex) || 0));
    let aiTitle = bypassCache ? null : (titleScope._aiTitle || getCachedAltTitle(videoId));
    const isAiTagged = isVideoTaggedAiGenerated(videoId);
    if (aiTitle && isAiTagged) {
      aiTitle = applyAiMadePrefix(aiTitle, true);
    }

    const switchBtn = titleScope.querySelector('.yt-alt-title-btn');
    const regenBtn = titleScope.querySelector('.yt-regen-title-btn');

    if (!aiTitle) {
      if (
        !forceManual &&
        altTitleFailureReasons.get(videoId) === 'no_key' &&
        getStoredKeys().filter((k) => k && k.key).length === 0 &&
        !transcriptCache.has(videoId) &&
        !(typeof window !== 'undefined' && window.__yt_mock_transcripts?.[videoId]) &&
        !getCachedSummaryTextForAltTitle(videoId)
      ) {
        return null;
      }
      if (switchBtn) switchBtn.classList.add('loading');
      if (regenBtn) regenBtn.classList.add('loading');
      try {
        aiTitle = await generateAlternativeTitle(videoId, titleScope._originalTitle || '', {
          isAiGenerated: isAiTagged,
          bypassCache,
          variantIndex,
          signal: regenOptions?.signal || null
        });
      } finally {
        if (titleScope._ytaisTitleOpSeq === opSeq) {
          if (switchBtn) switchBtn.classList.remove('loading');
          if (regenBtn) regenBtn.classList.remove('loading');
        }
      }
    }

    if (!isWatchOpCurrent()) return null;

    if (!forceManual) {
      const postDom = getDeArrowDomElements(titleScope, true);
      const postClass = inspectScopeDeArrowDom(titleScope, postDom.originalTitleEl || titleScope, true);
      const postDeArrow = Boolean(titleScope.dataset?.ytaisDearrow === 'true' || postClass.hasDeArrowTitle);
      const postWatchRawAttr = postDom.originalTitleEl?.getAttribute?.('title') || '';
      const canComparePostWatch = hasComparableDeArrowOriginal(titleScope, postClass, postWatchRawAttr);
      const postWatchSame = Boolean(
        postDeArrow &&
          canComparePostWatch &&
          (typeof titleScope._dearrowSameAsOriginal === 'boolean'
            ? titleScope._dearrowSameAsOriginal
            : isDeArrowTitleSameAsOriginal(
                titleScope._originalTitle || postClass.detectedOriginalTitle || '',
                titleScope._dearrowTitle || postClass.detectedDeArrowTitle || ''
              ))
      );
      const postDecision = resolveAutoTitleDecision({
        altTitlesEnabled: getAltTitlesEnabled(),
        altTitleMode: getAltTitleMode(),
        isMusic: false,
        hasDeArrowTitle: postDeArrow,
        dearrowSameAsOriginal: postWatchSame,
        channelName: '',
        channelRules: getChannelTitleRules(),
        manualOverride: null
      });
      if (!postDecision.shouldAutoFetchAi || titleScope._userManualOriginal) {
        return null;
      }
    }

    if (!isWatchOpCurrent()) return null;

    if (!aiTitle) {
      const curDom = getDeArrowDomElements(titleScope, true);
      const curClass = inspectScopeDeArrowDom(titleScope, curDom.originalTitleEl || titleScope, true);
      const isDeArrow = Boolean(titleScope.dataset?.ytaisDearrow === 'true' || curClass.hasDeArrowTitle);
      const fallbackMode = isDeArrow ? 'dearrow' : 'original';
      titleScope._currentTitleMode = fallbackMode;
      restoreOriginalThumbnailOnWatchPage(titleScope);
      if (switchBtn) updateSwitchButtonUI(switchBtn, fallbackMode, isDeArrow);
      return null;
    }

    if (isVideoTaggedAiGenerated(videoId)) {
      aiTitle = applyAiMadePrefix(aiTitle, true);
    }

    const liveDom = getDeArrowDomElements(titleScope, true);
    const liveClass = inspectScopeDeArrowDom(titleScope, liveDom.originalTitleEl || titleScope, true);
    const isDeArrow = Boolean(titleScope.dataset?.ytaisDearrow === 'true' || liveClass.hasDeArrowTitle);

    titleScope._aiTitle = aiTitle;
    titleScope._currentTitleMode = 'ai';
    if (forceManual) titleScope._userChoseAi = true;

    let writeTarget = getWatchPageWritableTitleEl(titleScope);
    if (isDeArrow && liveDom.cbCustomTitleEl) {
      titleScope._ytaisMutatingTitle = true;
      titleScope._ytaisSelfMutatedTs = Date.now();
      try {
        if (liveDom.cbCustomTitleEl.style?.display === 'none') {
          liveDom.cbCustomTitleEl.style.display = '';
        }
        if (liveDom.originalTitleEl && liveDom.originalTitleEl !== liveDom.cbCustomTitleEl) {
          liveDom.originalTitleEl.style.display = 'none';
        }
      } finally {
        titleScope._ytaisMutatingTitle = false;
        titleScope._ytaisSelfMutatedTs = Date.now();
      }
      writeTarget = liveDom.cbCustomTitleEl;
    }

    if (writeTarget) {
      setWatchPageTitleText(titleScope, writeTarget, aiTitle);
    }
    if (switchBtn) updateSwitchButtonUI(switchBtn, 'ai', isDeArrow);
    Promise.resolve(
      applyPairedAiThumbnailForWatchPage(
        titleScope,
        videoId,
        titleScope._originalTitle || '',
        aiTitle,
        regenOptions
      )
    ).catch((err) => logAsyncUiError('applyPairedAiThumbnailForWatchPage', err));
    return aiTitle;
  }

  async function toggleWatchPageTitle(titleScope) {
    if (!titleScope) return;
    if (titleScope._currentTitleMode === 'ai') {
      titleScope._userManualOriginal = true;
      revertWatchPageToNonAiTitle(titleScope);
    } else {
      titleScope._userManualOriginal = false;
      await applyAiTitleToWatchPage(titleScope, true);
    }
  }

  async function regenerateWatchPageTitle(titleScope) {
    if (!titleScope) return null;
    const videoId = titleScope.dataset?.ytaisWatchVideoId || getCurrentWatchVideoId();
    if (!videoId) return null;
    deleteCachedAltTitle(videoId);
    delete titleScope._aiTitle;
    delete titleScope._aiFrameSelection;
    invalidateFrameSelectionCacheForVideo(videoId);
    titleScope._regenTitleSeq = (titleScope._regenTitleSeq || 0) + 1;
    titleScope._userManualOriginal = false;
    const res = await applyAiTitleToWatchPage(titleScope, true, {
      bypassCache: true,
      variantIndex: titleScope._regenTitleSeq
    });
    if (res && titleScope.isConnected && titleScope.dataset?.ytaisWatchVideoId === videoId && titleScope._aiTitle === res) {
      const openWin = activeWindows.get(videoId);
      if (openWin && !openWin.closed && openWin.videoId === videoId) {
        openWin.aiTitle = res;
        openWin.titleDisplayMode = 'ai';
        openWin.syncHeaderTitleDom();
        openWin.commit(true);
      }
      announceLive('Regenerated AI video title');
    }
    return res;
  }

  function syncWatchPageTitle() {
    if (typeof document === 'undefined') return false;
    const watchId = getCurrentWatchVideoId();
    if (!watchId) return false;
    const titleScope = getWatchPageTitleScope();
    if (!titleScope || titleScope._ytaisMutatingTitle) return false;

    ensureFeedStylesInjected();
    if (titleScope.dataset.ytaisWatchVideoId && titleScope.dataset.ytaisWatchVideoId !== watchId) {
      titleScope._ytaisTitleOpSeq = (titleScope._ytaisTitleOpSeq || 0) + 1;
      titleScope._ytaisThumbOpSeq = (titleScope._ytaisThumbOpSeq || 0) + 1;
      delete titleScope._originalTitle;
      delete titleScope._aiTitle;
      delete titleScope._aiFrameSelection;
      delete titleScope._dearrowTitle;
      delete titleScope._dearrowSameAsOriginal;
      delete titleScope._hasComparableDearrowPair;
      delete titleScope._ytaisDearrowCheckKey;
      delete titleScope._currentTitleMode;
      delete titleScope._userManualOriginal;
      delete titleScope._userChoseAi;
      delete titleScope._regenTitleSeq;
      delete titleScope._ytaisWatchAutoFetchStarted;
      delete titleScope.dataset.ytaisDearrow;
      delete titleScope.dataset.ytaisDearrowSameAsOrig;
      titleScope.querySelectorAll('.yt-alt-title-btn, .yt-regen-title-btn').forEach((n) => n.remove());
    }
    titleScope.dataset.ytaisWatchVideoId = watchId;

    const domInfo = getDeArrowDomElements(titleScope, true);
    const classification = inspectScopeDeArrowDom(titleScope, domInfo.originalTitleEl || titleScope, true);

    if (!titleScope._originalTitle) {
      const candidateOrig = dedupeAdjacentTitleDuplicate(
        classification.detectedOriginalTitle ||
          getVisibleElementText(domInfo.originalTitleEl) ||
          getVisibleElementText(titleScope)
      );
      if (!candidateOrig) return false;
      titleScope._originalTitle = candidateOrig;
    }

    const hasDeArrow = classification.hasDeArrowTitle;
    let watchSameAsOrig = false;
    let canCompareWatch = false;
    if (hasDeArrow) {
      titleScope.dataset.ytaisDearrow = 'true';
      if (classification.detectedDeArrowTitle) {
        titleScope._dearrowTitle = formatDeArrowTitle(classification.detectedDeArrowTitle, { formatMode: 'original' }) || classification.detectedDeArrowTitle;
      }
      if (classification.detectedOriginalTitle && classification.detectedOriginalTitle !== titleScope._aiTitle) {
        titleScope._originalTitle = classification.detectedOriginalTitle;
      }
      if (
        domInfo.cbCustomTitleEl &&
        domInfo.originalTitleEl &&
        domInfo.originalTitleEl !== domInfo.cbCustomTitleEl &&
        isElementHiddenForTitle(domInfo.originalTitleEl) &&
        titleScope._originalTitle &&
        titleScope._aiTitle &&
        getElementRawCleanText(domInfo.originalTitleEl) === titleScope._aiTitle
      ) {
        setWatchPageTitleText(titleScope, domInfo.originalTitleEl, titleScope._originalTitle);
      }
      const watchRawAttr = domInfo.originalTitleEl?.getAttribute?.('title') || '';
      canCompareWatch = hasComparableDeArrowOriginal(titleScope, classification, watchRawAttr);
      titleScope._hasComparableDearrowPair = canCompareWatch;
      if (canCompareWatch) {
        const cachedWatchComp = getCachedDeArrowComparison(titleScope._originalTitle, titleScope._dearrowTitle);
        watchSameAsOrig = cachedWatchComp
          ? cachedWatchComp.sameAsOriginal
          : typeof titleScope._dearrowSameAsOriginal === 'boolean'
            ? titleScope._dearrowSameAsOriginal
            : isDeArrowTitleSameAsOriginal(titleScope._originalTitle, titleScope._dearrowTitle);
      } else {
        watchSameAsOrig = false;
      }
      titleScope._dearrowSameAsOriginal = watchSameAsOrig;
      titleScope.dataset.ytaisDearrowSameAsOrig = watchSameAsOrig ? 'true' : 'false';
      if (!titleScope._userChoseAi && !(titleScope._currentTitleMode === 'ai' && watchSameAsOrig && !titleScope._userManualOriginal)) {
        titleScope._currentTitleMode = classification.isShowingOriginalOverlay ? 'original' : 'dearrow';
      }
    } else if (!titleScope._currentTitleMode) {
      titleScope._currentTitleMode = 'original';
    }

    let switchBtn = titleScope.querySelector('.yt-alt-title-btn');
    if (!switchBtn) {
      switchBtn = h('button', {
        type: 'button',
        className: 'yt-alt-title-btn yt-watch-alt-title-btn',
        'data-video-id': watchId,
        'aria-label': 'Toggle alternative title',
        onmousedown: (e) => e.stopPropagation(),
        onpointerdown: (e) => e.stopPropagation(),
        onclick: async (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
          try {
            await toggleWatchPageTitle(titleScope);
          } catch (err) {
            logAsyncUiError('toggleWatchPageTitle', err);
          }
        }
      });
      const mountTarget =
        domInfo.titleButtonContainer ||
        titleScope.querySelector('h1') ||
        domInfo.originalTitleEl;
      if (mountTarget && mountTarget.parentElement === titleScope) {
        mountTarget.insertAdjacentElement('afterend', switchBtn);
      } else if (domInfo.titleButtonContainer && domInfo.titleButtonContainer.parentElement) {
        domInfo.titleButtonContainer.insertAdjacentElement('afterend', switchBtn);
      } else {
        titleScope.appendChild(switchBtn);
      }
    }
    updateSwitchButtonUI(switchBtn, titleScope._currentTitleMode || (hasDeArrow ? 'dearrow' : 'original'), hasDeArrow);

    let regenBtn = titleScope.querySelector('.yt-regen-title-btn');
    if (!regenBtn) {
      regenBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-regen-title-btn yt-watch-regen-title-btn',
          'data-video-id': watchId,
          'aria-label': 'Regenerate AI video title',
          title: 'Regenerate AI video title',
          onmousedown: (e) => e.stopPropagation(),
          onpointerdown: (e) => e.stopPropagation(),
          onclick: async (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
            try {
              await regenerateWatchPageTitle(titleScope);
            } catch (err) {
              logAsyncUiError('regenerateWatchPageTitle', err);
            }
          }
        },
        iconRefresh(12)
      );
      switchBtn.insertAdjacentElement('afterend', regenBtn);
    }

    const decision = resolveAutoTitleDecision({
      altTitlesEnabled: getAltTitlesEnabled(),
      altTitleMode: getAltTitleMode(),
      isMusic: false,
      hasDeArrowTitle: hasDeArrow,
      dearrowSameAsOriginal: watchSameAsOrig,
      channelName: '',
      channelRules: getChannelTitleRules(),
      manualOverride: null
    });

    if (hasDeArrow && canCompareWatch && titleScope._dearrowTitle && titleScope._originalTitle) {
      scheduleDeArrowDecisionCheckForWatch(titleScope);
    }

    if (decision.shouldAutoFetchAi && !titleScope._ytaisWatchAutoFetchStarted && !titleScope._userManualOriginal && titleScope._currentTitleMode !== 'ai') {
      titleScope._ytaisWatchAutoFetchStarted = true;
      Promise.resolve(applyAiTitleToWatchPage(titleScope, false)).catch((err) =>
        logAsyncUiError('applyAiTitleToWatchPage(syncWatch)', err)
      );
    }
    return true;
  }

  function getCachedAltTitle(videoId) {
    if (!videoId) return null;
    let val = altTitlesMemoryCache.has(videoId) ? altTitlesMemoryCache.get(videoId) : null;
    if (!val) {
      val = GM_getValue('alt_title:' + videoId, null);
      if (val && typeof val === 'string') {
        altTitlesMemoryCache.set(videoId, val);
      }
    }
    if (val && typeof val === 'string') {
      const cleaned = applyAiMadePrefix(val, false);
      if (cleaned && cleaned !== val) {
        setCachedAltTitle(videoId, cleaned);
        return cleaned;
      }
      return cleaned || val;
    }
    return null;
  }

  const MAX_ALT_TITLES_CACHE = 500;
  function getAltTitleIndex() {
    return normalizeIndexMap(safeGmGet('alt_title_index', {}));
  }

  function setCachedAltTitle(videoId, title) {
    if (!videoId || !title) return;
    const finalTitle = applyAiMadePrefix(String(title), false) || String(title);
    if (!finalTitle) return;
    if (altTitlesMemoryCache.size >= MAX_ALT_TITLES_CACHE && !altTitlesMemoryCache.has(videoId)) {
      const oldestKey = altTitlesMemoryCache.keys().next().value;
      if (oldestKey) altTitlesMemoryCache.delete(oldestKey);
    }
    altTitlesMemoryCache.set(videoId, finalTitle);
    const saveRes = safeGmSet('alt_title:' + videoId, finalTitle);
    if (!saveRes.ok) return;

    const index = Object.assign({}, getAltTitleIndex());
    index[videoId] = Date.now();
    const ev = planBoundedEviction({
      index,
      maxEntries: MAX_ALT_TITLES_CACHE,
      skipKeys: [videoId]
    });
    for (const oldId of ev.evicted) {
      altTitlesMemoryCache.delete(oldId);
      safeGmDelete('alt_title:' + oldId);
    }
    safeGmSet('alt_title_index', ev.kept, { retryWithEviction: false });
  }

  function deleteCachedAltTitle(videoId) {
    if (!videoId) return;
    altTitlesMemoryCache.delete(videoId);
    safeGmDelete('alt_title:' + videoId);
    const index = Object.assign({}, getAltTitleIndex());
    if (Object.prototype.hasOwnProperty.call(index, videoId)) {
      delete index[videoId];
      safeGmSet('alt_title_index', index, { retryWithEviction: false });
    }
  }

  const MAX_DRAFTS_CACHE = 200;
  function getDraftFollowUp(videoId) {
    if (!videoId) return '';
    const draft = safeGmGet('draft:' + videoId, '');
    return typeof draft === 'string' ? draft : '';
  }

  function setDraftFollowUp(videoId, text) {
    if (!videoId) return;
    const index = Object.assign({}, normalizeIndexMap(safeGmGet('draft_index', {})));
    if (!text || !text.trim()) {
      safeGmDelete('draft:' + videoId);
      if (videoId in index) {
        delete index[videoId];
        safeGmSet('draft_index', index, { retryWithEviction: false });
      }
    } else {
      const wr = safeGmSet('draft:' + videoId, text, { excludeVideoId: videoId });
      if (!wr.ok) {
        if (typeof showGlobalToast === 'function') {
          showGlobalToast('Draft could not be saved permanently (storage quota full).');
        }
        return;
      }
      index[videoId] = Date.now();
      const ev = planBoundedEviction({
        index,
        maxEntries: MAX_DRAFTS_CACHE,
        skipKeys: [videoId]
      });
      for (const oldId of ev.evicted) {
        safeGmDelete('draft:' + oldId);
      }
      safeGmSet('draft_index', ev.kept, { retryWithEviction: false });
    }
  }

  function clearDraftFollowUp(videoId) {
    if (!videoId) return;
    safeGmDelete('draft:' + videoId);
    const rawIndex = normalizeIndexMap(safeGmGet('draft_index', {}));
    if (videoId in rawIndex) {
      delete rawIndex[videoId];
      safeGmSet('draft_index', rawIndex, { retryWithEviction: false });
    }
  }

  function normalizeHistoryTabVisibility(val) {
    if (val === 'always' || val === 'with_tabs' || val === 'never') {
      return val;
    }
    return 'always';
  }

  function normalizeHistoryPageScope(val) {
    const s = String(val || '').trim().toLowerCase();
    if (s === 'home_only' || s === 'home' || s === 'feed_only') {
      return 'home_only';
    }
    return 'all_pages';
  }

  function extractYouTubePathAndSearch(pathnameOrUrl) {
    const raw = String(pathnameOrUrl || '').trim();
    if (!raw) return '/';
    if (/^https?:\/\//i.test(raw)) {
      try {
        const parsed = new URL(raw);
        return `${parsed.pathname || '/'}${parsed.search || ''}`;
      } catch (_) {
        return raw;
      }
    }
    return raw.startsWith('/') ? raw : `/${raw}`;
  }

  function isYouTubeVideoPage(pathnameOrUrl) {
    const path = extractYouTubePathAndSearch(pathnameOrUrl).toLowerCase();
    return (
      path.startsWith('/watch') ||
      path.startsWith('/shorts') ||
      path.startsWith('/live') ||
      /[?&]v=[a-z0-9_-]{6,}/i.test(path)
    );
  }

  function isYouTubeHomeFeedPage(pathnameOrUrl) {
    const path = extractYouTubePathAndSearch(pathnameOrUrl).toLowerCase();
    if (isYouTubeVideoPage(path)) return false;
    const pathOnly = path.split('?')[0].split('#')[0] || '/';
    return pathOnly === '/' || pathOnly === '' || pathOnly.startsWith('/feed');
  }

  function getHistoryTabVisibility() {
    return normalizeHistoryTabVisibility(GM_getValue('history_tab_visibility', 'always'));
  }

  function getShowHistoryBottomTab() {
    return GM_getValue('show_history_bottom_tab', true) !== false;
  }

  function setShowHistoryBottomTab(val) {
    const enabled = Boolean(val);
    safeGmSet('show_history_bottom_tab', enabled, { retryWithEviction: false });
    if (enabled && getHistoryTabVisibility() === 'never') {
      safeGmSet('history_tab_visibility', 'always', { retryWithEviction: false });
    }
    if (typeof updateDockHistoryTab === 'function') {
      updateDockHistoryTab();
    }
    if (shadowRoot) {
      shadowRoot.querySelectorAll('.yt-show-history-tab-checkbox').forEach((cb) => {
        cb.checked = enabled;
      });
      shadowRoot.querySelectorAll('.yt-history-visibility-select').forEach((s) => {
        s.value = getHistoryTabVisibility();
      });
    }
    return enabled;
  }

  function getHistoryPageScope() {
    return normalizeHistoryPageScope(GM_getValue('history_page_scope', 'all_pages'));
  }

  function setHistoryPageScope(scope) {
    const norm = normalizeHistoryPageScope(scope);
    safeGmSet('history_page_scope', norm, { retryWithEviction: false });
    if (typeof updateDockHistoryTab === 'function') {
      updateDockHistoryTab();
    }
    if (shadowRoot) {
      shadowRoot.querySelectorAll('.yt-history-scope-select').forEach((s) => {
        if (s.value !== norm) s.value = norm;
      });
      shadowRoot.querySelectorAll('.yt-history-scope-btn').forEach((b) => {
        const isAct = b.getAttribute('data-history-scope') === norm;
        b.classList.toggle('active', isAct);
        b.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      });
    }
    return norm;
  }

  function setHistoryTabVisibility(val) {
    const normalized = normalizeHistoryTabVisibility(val);
    safeGmSet('history_tab_visibility', normalized, { retryWithEviction: false });
    if (normalized === 'never') {
      safeGmSet('show_history_bottom_tab', false, { retryWithEviction: false });
    } else if (!getShowHistoryBottomTab()) {
      safeGmSet('show_history_bottom_tab', true, { retryWithEviction: false });
    }
    if (typeof updateDockHistoryTab === 'function') {
      updateDockHistoryTab();
    }
    if (shadowRoot) {
      const selects = shadowRoot.querySelectorAll('.yt-history-visibility-select');
      for (const s of selects) {
        if (s.value !== normalized) s.value = normalized;
      }
      shadowRoot.querySelectorAll('.yt-show-history-tab-checkbox').forEach((cb) => {
        cb.checked = normalized !== 'never' && getShowHistoryBottomTab();
      });
    }
    return normalized;
  }

  function isPageInFullscreen(docOverride = null) {
    const doc = docOverride || (typeof document !== 'undefined' ? document : null);
    if (!doc) return false;
    if (
      doc.fullscreenElement ||
      doc.webkitFullscreenElement ||
      doc.mozFullScreenElement ||
      doc.msFullscreenElement ||
      doc.fullscreen === true ||
      doc.webkitIsFullScreen === true
    ) {
      return true;
    }
    try {
      if (
        typeof doc.querySelector === 'function' &&
        doc.querySelector(
          'ytd-app[fullscreen], ytd-watch-flexy:not([hidden])[fullscreen], .html5-video-player.ytp-fullscreen, [data-sim-fullscreen="true"]'
        )
      ) {
        return true;
      }
    } catch (_) {}
    return false;
  }

  function shouldShowHistoryTab({
    visibility,
    cachedCount,
    activeTabCount,
    showHistoryBottomTab,
    pageScope,
    currentPage,
    isHomeFeedPage,
    isFullscreen
  }) {
    if (isFullscreen) return false;
    if (showHistoryBottomTab === false) return false;
    const scope = normalizeHistoryPageScope(pageScope);
    if (scope === 'home_only') {
      if (typeof isHomeFeedPage === 'boolean') {
        if (!isHomeFeedPage) return false;
      } else if (typeof currentPage === 'string' && currentPage.trim().length > 0) {
        if (!isYouTubeHomeFeedPage(currentPage)) return false;
      }
    }
    const mode = normalizeHistoryTabVisibility(visibility);
    if (!cachedCount || cachedCount <= 0) return false;
    if (mode === 'never') return false;
    if (mode === 'with_tabs') return (activeTabCount || 0) > 0;
    return true;
  }

  function buildResponseRatingKey(videoId, targetType, targetId = 'main') {
    return `${videoId}:${targetType}:${targetId || 'main'}`;
  }

  function getResponseRatings() {
    const map = safeGmGet('response_ratings', {});
    return map && typeof map === 'object' && !Array.isArray(map) ? map : {};
  }

  function getResponseRating(videoId, targetType, targetId = 'main') {
    if (!videoId) return null;
    const map = getResponseRatings();
    return map[buildResponseRatingKey(videoId, targetType, targetId)] || null;
  }

  const MAX_RATINGS_CACHE = 500;
  function setResponseRating(videoId, targetType, targetId = 'main', rating, note) {
    if (!videoId) return null;
    const map = Object.assign({}, getResponseRatings());
    const key = buildResponseRatingKey(videoId, targetType, targetId);
    const existing = map[key];

    if (existing && existing.rating === rating && note === undefined) {
      delete map[key];
      safeGmSet('response_ratings', map);
      return null;
    }

    const record = {
      videoId,
      targetType,
      targetId: targetId || 'main',
      rating,
      note: note !== undefined ? note : existing?.note,
      updatedAt: Date.now()
    };
    map[key] = record;
    const keys = Object.keys(map);
    if (keys.length > MAX_RATINGS_CACHE) {
      keys.sort((a, b) => (normalizeTimestampValue(map[a]?.updatedAt, 0) - normalizeTimestampValue(map[b]?.updatedAt, 0)) || a.localeCompare(b));
      let remaining = keys.length;
      for (const oldKey of keys) {
        if (remaining <= MAX_RATINGS_CACHE) break;
        if (oldKey === key) continue;
        delete map[oldKey];
        remaining--;
      }
    }
    safeGmSet('response_ratings', map);
    return record;
  }

  function clampWindowBounds(bounds, viewport, minWidth = 340, minHeight = 300) {
    const vw = Math.max(280, viewport?.width || (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280);
    const vh = Math.max(320, viewport?.height || (typeof window !== 'undefined' ? window.innerHeight : 800) || 800);
    const marginX = vw < 400 ? 8 : 12;
    const effMinW = Math.min(minWidth, Math.max(240, vw - marginX * 2));
    const effMinH = Math.min(minHeight, Math.max(220, vh - 64));
    const maxW = Math.max(effMinW, vw - marginX * 2);
    const maxH = Math.max(effMinH, vh - 64);

    const width = Math.round(Math.max(effMinW, Math.min(maxW, bounds.width)));
    const height = Math.round(Math.max(effMinH, Math.min(maxH, bounds.height)));
    const maxLeft = Math.max(marginX, vw - width - marginX);
    const maxTop = Math.max(12, vh - height - 52);
    const left = Math.round(Math.max(marginX, Math.min(maxLeft, bounds.left)));
    const top = Math.round(Math.max(12, Math.min(maxTop, bounds.top)));
    return { left, top, width, height };
  }

  function computeDefaultWindowBounds(viewport, cascadeIndex = 0, preferred = null) {
    const vw = Math.max(280, viewport?.width || (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280);
    const vh = Math.max(320, viewport?.height || (typeof window !== 'undefined' ? window.innerHeight : 800) || 800);
    const marginX = vw < 400 ? 8 : 16;
    const maxDefaultW = Math.max(240, vw - marginX * 2);
    const minDefaultW = Math.min(360, maxDefaultW);
    const defaultWidth = preferred?.width ?? Math.min(920, Math.max(minDefaultW, vw - (vw < 400 ? 16 : 64)));
    const defaultHeight = preferred?.height ?? Math.min(760, Math.max(Math.min(380, vh - 72), vh - 110));
    const step = vw < 400 ? (Math.max(0, cascadeIndex) % 4) * 12 : (Math.max(0, cascadeIndex) % 5) * 28;
    const baseLeft = preferred?.left ?? Math.max(marginX, Math.round((vw - defaultWidth) / 2) + (vw < 400 ? 0 : step - 28));
    const baseTop = preferred?.top ?? Math.max(12, Math.round((vh - defaultHeight - 44) / 2) + step - (vw < 400 ? 0 : 28));
    return clampWindowBounds({ left: baseLeft, top: baseTop, width: defaultWidth, height: defaultHeight }, { width: vw, height: vh });
  }

  function applyKeyboardWindowAdjustment(bounds, mode, dir, key, shiftKey, viewport, minWidth = 340, minHeight = 300) {
    const step = shiftKey ? 48 : 16;
    let dx = 0;
    let dy = 0;
    if (key === 'ArrowLeft') dx = -step;
    else if (key === 'ArrowRight') dx = step;
    else if (key === 'ArrowUp') dy = -step;
    else if (key === 'ArrowDown') dy = step;
    else return { handled: false, bounds };

    const vw = Math.max(280, viewport?.width || (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280);
    const vh = Math.max(320, viewport?.height || (typeof window !== 'undefined' ? window.innerHeight : 800) || 800);
    const marginX = vw < 400 ? 8 : 12;
    const effMinW = Math.min(minWidth, Math.max(240, vw - marginX * 2));
    const effMinH = Math.min(minHeight, Math.max(220, vh - 64));

    if (mode === 'move') {
      return {
        handled: true,
        bounds: clampWindowBounds(
          { left: bounds.left + dx, top: bounds.top + dy, width: bounds.width, height: bounds.height },
          viewport,
          minWidth,
          minHeight
        )
      };
    }

    const edge = dir || 'se';
    const next = { ...bounds };
    if (edge.includes('e')) {
      next.width = bounds.width + dx;
    }
    if (edge.includes('s')) {
      next.height = bounds.height + dy;
    }
    if (edge.includes('w')) {
      const maxWFromLeft = bounds.width + Math.max(0, bounds.left - marginX);
      const proposedW = Math.max(effMinW, Math.min(maxWFromLeft, bounds.width - dx));
      next.left = bounds.left + (bounds.width - proposedW);
      next.width = proposedW;
    }
    if (edge.includes('n')) {
      const maxHFromTop = bounds.height + Math.max(0, bounds.top - 12);
      const proposedH = Math.max(effMinH, Math.min(maxHFromTop, bounds.height - dy));
      next.top = bounds.top + (bounds.height - proposedH);
      next.height = proposedH;
    }

    return {
      handled: true,
      bounds: clampWindowBounds(next, viewport, minWidth, minHeight)
    };
  }

  function classifyWindowSizeTier(width) {
    if (width < 540) return 'compact';
    if (width < 780) return 'medium';
    return 'wide';
  }

  function getAdaptiveWindowFlags(width, height) {
    const tier = classifyWindowSizeTier(width);
    return {
      tier,
      isCompact: tier === 'compact',
      isMedium: tier === 'medium',
      isWide: tier === 'wide',
      isShort: height < 460,
      useOverflowHeaderMenu: width < 540,
      collapseOptionsRow: width < 540,
      compactTtsBar: width < 780,
      singleColumnAdvPanel: width < 580
    };
  }

  function getLastWindowBounds() {
    const raw = GM_getValue('lastWindowBounds', null);
    if (raw && typeof raw === 'object' && typeof raw.width === 'number' && typeof raw.height === 'number') {
      return raw;
    }
    return null;
  }

  function setLastWindowBounds(bounds) {
    if (!bounds || typeof bounds.width !== 'number' || typeof bounds.height !== 'number') return;
    safeGmSet('lastWindowBounds', bounds, { retryWithEviction: false });
  }

  function getLastHistoryBounds() {
    const raw = GM_getValue('lastHistoryBounds', null);
    if (raw && typeof raw === 'object' && typeof raw.width === 'number' && typeof raw.height === 'number') {
      return raw;
    }
    return null;
  }

  function setLastHistoryBounds(bounds) {
    if (!bounds || typeof bounds.width !== 'number' || typeof bounds.height !== 'number') return;
    safeGmSet('lastHistoryBounds', bounds, { retryWithEviction: false });
  }

  function getLastQuickMenuBounds() {
    const raw = GM_getValue('lastQuickMenuBounds', null);
    if (raw && typeof raw === 'object' && typeof raw.width === 'number' && typeof raw.height === 'number') {
      return raw;
    }
    return null;
  }

  function setLastQuickMenuBounds(bounds) {
    if (!bounds || typeof bounds.width !== 'number' || typeof bounds.height !== 'number') return;
    safeGmSet('lastQuickMenuBounds', bounds, { retryWithEviction: false });
  }

  function getLastSettingsBounds() {
    const raw = GM_getValue('lastSettingsBounds', null);
    if (raw && typeof raw === 'object' && typeof raw.width === 'number' && typeof raw.height === 'number') {
      return raw;
    }
    return null;
  }

  function setLastSettingsBounds(bounds) {
    if (!bounds || typeof bounds.width !== 'number' || typeof bounds.height !== 'number') return;
    safeGmSet('lastSettingsBounds', bounds, { retryWithEviction: false });
  }

  function attachFloatingWindowInteractions({
    box,
    headerEl,
    initialBounds,
    minWidth = 300,
    minHeight = 220,
    ignoreSelector = 'button, a, input, select, .yt-win-header-btns, .yt-win-overflow-menu',
    onSaveBounds = null,
    onApplyBounds = null,
    onFocus = null,
    getBounds = null
  }) {
    const cleanups = [];
    let currentBounds = { ...initialBounds };
    const readCurrentBounds = () => {
      if (typeof getBounds === 'function') {
        try {
          const ext = getBounds();
          if (ext && typeof ext === 'object') {
            currentBounds = { ...ext };
          }
        } catch (_) {}
      }
      return { ...currentBounds };
    };

    const applyBounds = (nextBounds, commit = false) => {
      const vp = { width: window.innerWidth || 1280, height: window.innerHeight || 800 };
      const clamped = clampWindowBounds(nextBounds, vp, minWidth, minHeight);
      currentBounds = clamped;
      if (typeof onApplyBounds === 'function') {
        onApplyBounds(clamped, commit);
      } else {
        box.style.left = clamped.left + 'px';
        box.style.top = clamped.top + 'px';
        box.style.width = clamped.width + 'px';
        box.style.height = clamped.height + 'px';
      }
      if (commit && typeof onSaveBounds === 'function') {
        onSaveBounds(clamped);
      }
      return clamped;
    };

    const onDownFocus = () => {
      if (typeof onFocus === 'function') onFocus();
    };
    box.addEventListener('mousedown', onDownFocus);
    cleanups.push(() => box.removeEventListener('mousedown', onDownFocus));

    const onHeaderDown = (e) => {
      if (e.button !== 0) return;
      if (e.target.closest(ignoreSelector)) return;
      e.preventDefault();
      if (typeof onFocus === 'function') onFocus();
      const startX = e.clientX;
      const startY = e.clientY;
      const startBounds = readCurrentBounds();
      const onMove = (ev) => {
        applyBounds({
          ...startBounds,
          left: startBounds.left + (ev.clientX - startX),
          top: startBounds.top + (ev.clientY - startY)
        }, false);
      };
      const cleanupDrag = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
      };
      const onUp = () => {
        cleanupDrag();
        if (typeof onSaveBounds === 'function') onSaveBounds(currentBounds);
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
      cleanups.push(cleanupDrag);
    };
    headerEl.addEventListener('mousedown', onHeaderDown);
    cleanups.push(() => headerEl.removeEventListener('mousedown', onHeaderDown));

    const dragGripEl = headerEl.querySelector('.yt-win-drag-grip');
    if (dragGripEl) {
      const onGripKeyDown = (e) => {
        const vp = { width: window.innerWidth || 1280, height: window.innerHeight || 800 };
        const adj = applyKeyboardWindowAdjustment(readCurrentBounds(), 'move', null, e.key, e.shiftKey, vp, minWidth, minHeight);
        if (!adj.handled) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (typeof onFocus === 'function') onFocus();
        applyBounds(adj.bounds, true);
      };
      dragGripEl.addEventListener('keydown', onGripKeyDown);
      cleanups.push(() => dragGripEl.removeEventListener('keydown', onGripKeyDown));
    }

    const edges = [
      { dir: 'n', label: 'Resize height from top', orientation: 'horizontal' },
      { dir: 's', label: 'Resize height', orientation: 'horizontal' },
      { dir: 'e', label: 'Resize width', orientation: 'vertical' },
      { dir: 'w', label: 'Resize width from left', orientation: 'vertical' },
      { dir: 'nw', label: 'Resize corner top-left', orientation: 'horizontal' },
      { dir: 'ne', label: 'Resize corner top-right', orientation: 'horizontal' },
      { dir: 'sw', label: 'Resize corner bottom-left', orientation: 'horizontal' },
      { dir: 'se', label: 'Resize summary window', orientation: 'horizontal' }
    ];
    for (const edge of edges) {
      const handle = h('div', {
        className: `yt-resize-handle yt-resize-handle-${edge.dir}`,
        'data-resize-dir': edge.dir,
        role: 'separator',
        tabindex: '0',
        'aria-orientation': edge.orientation,
        'aria-label': edge.label,
        title: 'Drag or focus and press Arrow keys (Shift for larger steps) to resize window'
      });
      const onResizeDown = (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        if (typeof onFocus === 'function') onFocus();
        const startX = e.clientX;
        const startY = e.clientY;
        const startBounds = readCurrentBounds();
        const vw = window.innerWidth || 1280;
        const vh = window.innerHeight || 800;
        const marginX = vw < 400 ? 8 : 12;
        const effMinW = Math.min(minWidth, Math.max(220, vw - marginX * 2));
        const effMinH = Math.min(minHeight, Math.max(180, vh - 64));

        const onMove = (ev) => {
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          const next = { ...startBounds };
          if (edge.dir.includes('e')) next.width = startBounds.width + dx;
          if (edge.dir.includes('s')) next.height = startBounds.height + dy;
          if (edge.dir.includes('w')) {
            const maxWFromLeft = startBounds.width + Math.max(0, startBounds.left - marginX);
            const proposedW = Math.max(effMinW, Math.min(maxWFromLeft, startBounds.width - dx));
            next.width = proposedW;
            next.left = startBounds.left + (startBounds.width - proposedW);
          }
          if (edge.dir.includes('n')) {
            const maxHFromTop = startBounds.height + Math.max(0, startBounds.top - 12);
            const proposedH = Math.max(effMinH, Math.min(maxHFromTop, startBounds.height - dy));
            next.height = proposedH;
            next.top = startBounds.top + (startBounds.height - proposedH);
          }
          applyBounds(next, false);
        };
        const cleanupResize = () => {
          document.removeEventListener('mousemove', onMove);
          document.removeEventListener('mouseup', onUp);
        };
        const onUp = () => {
          cleanupResize();
          if (typeof onSaveBounds === 'function') onSaveBounds(currentBounds);
        };
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        cleanups.push(cleanupResize);
      };
      const onResizeKeyDown = (e) => {
        const vp = { width: window.innerWidth || 1280, height: window.innerHeight || 800 };
        const adj = applyKeyboardWindowAdjustment(readCurrentBounds(), 'resize', edge.dir, e.key, e.shiftKey, vp, minWidth, minHeight);
        if (!adj.handled) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (typeof onFocus === 'function') onFocus();
        applyBounds(adj.bounds, true);
      };
      handle.addEventListener('mousedown', onResizeDown);
      handle.addEventListener('keydown', onResizeKeyDown);
      cleanups.push(() => {
        handle.removeEventListener('mousedown', onResizeDown);
        handle.removeEventListener('keydown', onResizeKeyDown);
      });
      box.appendChild(handle);
    }

    const onViewportResize = () => applyBounds(readCurrentBounds(), false);
    window.addEventListener('resize', onViewportResize);
    cleanups.push(() => window.removeEventListener('resize', onViewportResize));

    return () => {
      for (const fn of cleanups) {
        try { fn(); } catch (_) {}
      }
    };
  }

  // Cache slot calculation
  const CACHE_PREFIXES = ['sum:', 'sut:', 'trn:', 'trt:'];
  const SCOPED_PERSONA_SEGMENTS = ['technical:', 'quiz:', 'chronological:', 'executive:'];

  function extractVideoIdFromCacheKey(key) {
    return extractVideoIdFromManagedCacheKey(key);
  }

  function extractPersonaFromCacheKey(key) {
    if (!key || typeof key !== 'string' || !CACHE_PREFIXES.some((p) => key.startsWith(p))) return 'executive';
    const rest = key.slice(4);
    for (const seg of SCOPED_PERSONA_SEGMENTS) {
      if (rest.startsWith(seg)) {
        return normalizeSummaryPersona(seg.slice(0, -1));
      }
    }
    return 'executive';
  }

  function mk(mode, source, persona = 'executive') {
    if (mode === 'transcript') {
      return source === 'text' ? 'trt:' : 'trn:';
    }
    const safePersona = normalizeSummaryPersona(persona);
    const base = source === 'text' ? 'sut:' : 'sum:';
    return safePersona === 'executive' ? base : `${base}${safePersona}:`;
  }

  function getCacheMeta() {
    const raw = safeGmGet('cache_meta', null);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { entryBytes: {}, invalidationSeq: 0, videoInvalidatedAt: {}, repairedAt: 0 };
    }
    return {
      entryBytes: raw.entryBytes && typeof raw.entryBytes === 'object' && !Array.isArray(raw.entryBytes) ? Object.assign({}, raw.entryBytes) : {},
      invalidationSeq: typeof raw.invalidationSeq === 'number' && Number.isFinite(raw.invalidationSeq) ? Math.max(0, Math.floor(raw.invalidationSeq)) : 0,
      videoInvalidatedAt: raw.videoInvalidatedAt && typeof raw.videoInvalidatedAt === 'object' && !Array.isArray(raw.videoInvalidatedAt) ? Object.assign({}, raw.videoInvalidatedAt) : {},
      repairedAt: typeof raw.repairedAt === 'number' && Number.isFinite(raw.repairedAt) ? raw.repairedAt : 0
    };
  }

  function getCacheIndex() {
    return normalizeIndexMap(safeGmGet('cache_index', {}));
  }

  function getCacheInvalidationEpoch() {
    return getCacheMeta().invalidationSeq || 0;
  }

  function getVideoInvalidatedEpoch(videoId) {
    if (!videoId) return 0;
    const val = getCacheMeta().videoInvalidatedAt?.[videoId];
    return typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;
  }

  function captureCacheAsyncToken(videoId) {
    const meta = getCacheMeta();
    const invSeq = meta.invalidationSeq || 0;
    const vidSeq = videoId && typeof meta.videoInvalidatedAt?.[videoId] === 'number' ? meta.videoInvalidatedAt[videoId] : 0;
    return {
      cacheEpoch: invSeq,
      videoEpoch: vidSeq
    };
  }

  function isCacheWriteSuppressed(videoId, expectedCacheEpoch, expectedVideoEpoch) {
    if (expectedCacheEpoch === undefined && expectedVideoEpoch === undefined) return false;
    const meta = getCacheMeta();
    const curVidEpoch = videoId && typeof meta.videoInvalidatedAt?.[videoId] === 'number' ? meta.videoInvalidatedAt[videoId] : 0;
    if (expectedVideoEpoch !== undefined && curVidEpoch > expectedVideoEpoch) {
      return true;
    }
    if (expectedCacheEpoch !== undefined && (meta.invalidationSeq || 0) > expectedCacheEpoch) {
      const liveWin = videoId ? activeWindows.get(videoId) : null;
      if (!liveWin || liveWin.closed) {
        return true;
      }
    }
    return false;
  }

  function pruneStaleIndexKey(key) {
    if (!key) return;
    const index = getCacheIndex();
    const meta = getCacheMeta();
    let changed = false;
    if (key in index) {
      delete index[key];
      changed = true;
    }
    if (key in meta.entryBytes) {
      delete meta.entryBytes[key];
      changed = true;
    }
    if (changed) {
      safeGmSet('cache_index', index, { retryWithEviction: false });
      safeGmSet('cache_meta', meta, { retryWithEviction: false });
    }
  }

  function reconcileCacheIndex(options = {}) {
    const rawIdx = safeGmGet('cache_index', null);
    const meta = getCacheMeta();
    const openIds = getActiveProtectedWindowIds();
    const allKeys = Array.isArray(options.allStorageKeys) ? options.allStorageKeys : safeGmList();
    const snap = reconcileCacheIndexSnapshot({
      rawIndex: rawIdx,
      rawEntryBytes: meta.entryBytes,
      allStorageKeys: allKeys,
      readValue: (k) => safeGmGet(k, null),
      openWindowIds: openIds,
      nowMs: Date.now()
    });
    const protectedCacheKeys = new Set();
    for (const k of Object.keys(snap.index)) {
      const vid = extractVideoIdFromCacheKey(k);
      if (vid && openIds.has(vid)) protectedCacheKeys.add(k);
    }
    const ev = planBoundedEviction({
      index: snap.index,
      entryBytes: snap.entryBytes,
      maxEntries: CONFIG.cacheMax,
      maxBytes: CACHE_MAX_BYTES,
      protectedKeys: protectedCacheKeys,
      defaultEntryBytes: 2048
    });
    for (const oldKey of ev.evicted) {
      safeGmDelete(oldKey);
    }
    if (snap.mutated || ev.evicted.length > 0 || !safeGmGet('cache_meta', null)) {
      safeGmSet('cache_index', ev.kept, { retryWithEviction: false });
      safeGmSet('cache_meta', Object.assign({}, meta, {
        entryBytes: ev.keptBytesMap,
        repairedAt: Date.now()
      }), { retryWithEviction: false });
    }
    return {
      index: ev.kept,
      entryBytes: ev.keptBytesMap,
      totalBytes: ev.keptBytes,
      adopted: snap.adopted,
      pruned: snap.pruned,
      evicted: ev.evicted,
      openProtectedCount: snap.openProtectedCount,
      status: ev.status
    };
  }

  function touchCacheIndex(key, entryByteCount = null) {
    if (!key) return { status: 'ok' };
    const index = getCacheIndex();
    const meta = getCacheMeta();
    const now = Date.now();
    index[key] = now;
    if (typeof entryByteCount === 'number' && Number.isFinite(entryByteCount) && entryByteCount > 0) {
      meta.entryBytes[key] = Math.floor(entryByteCount);
    } else if (!meta.entryBytes[key]) {
      const existingVal = safeGmGet(key, null);
      meta.entryBytes[key] = existingVal ? estimateSerializedBytes(key, existingVal) : 2048;
    }

    let totalBytes = 0;
    const keys = Object.keys(index);
    for (let i = 0; i < keys.length; i++) {
      totalBytes += meta.entryBytes[keys[i]] || 2048;
    }

    if (keys.length <= CONFIG.cacheMax && totalBytes <= CACHE_MAX_BYTES) {
      safeGmSet('cache_index', index, { retryWithEviction: false });
      safeGmSet('cache_meta', meta, { retryWithEviction: false });
      return { status: 'ok', evicted: [], keptCount: keys.length, keptBytes: totalBytes };
    }

    const openIds = getActiveProtectedWindowIds();
    const protectedCacheKeys = new Set();
    for (const k of keys) {
      const vid = extractVideoIdFromCacheKey(k);
      if (vid && openIds.has(vid)) {
        protectedCacheKeys.add(k);
      }
    }

    const eviction = planBoundedEviction({
      index,
      entryBytes: meta.entryBytes,
      maxEntries: CONFIG.cacheMax,
      maxBytes: CACHE_MAX_BYTES,
      protectedKeys: protectedCacheKeys,
      skipKeys: [key],
      defaultEntryBytes: 2048
    });
    for (const oldKey of eviction.evicted) {
      safeGmDelete(oldKey);
    }
    meta.entryBytes = eviction.keptBytesMap;
    safeGmSet('cache_index', eviction.kept, { retryWithEviction: false });
    safeGmSet('cache_meta', meta, { retryWithEviction: false });
    if (eviction.status === 'all_protected') {
      debugWarn('[YTAIS] Summary cache exceeds budget because all remaining entries belong to open windows.');
    }
    return eviction;
  }

  function readCache(videoId, mode, source, skipTouch = false, persona = 'executive') {
    if (!videoId) return null;
    const prefix = mk(mode, source, persona);
    const key = prefix + videoId;
    const entry = safeGmGet(key, null);
    if (isValidManagedCachePayload(entry)) {
      if (!skipTouch) touchCacheIndex(key, estimateSerializedBytes(key, entry));
      return entry;
    }
    if (entry !== null) {
      pruneStaleIndexKey(key);
    }
    const altPrefix = mk(mode, source === 'text' ? 'video' : 'text', persona);
    const altKey = altPrefix + videoId;
    const altEntry = safeGmGet(altKey, null);
    if (isValidManagedCachePayload(altEntry)) {
      if (!skipTouch) touchCacheIndex(altKey, estimateSerializedBytes(altKey, altEntry));
      return altEntry;
    }
    if (altEntry !== null) {
      pruneStaleIndexKey(altKey);
    }
    return null;
  }

  function writeCache(videoId, mode, source, data, persona = 'executive', writeOpts = {}) {
    if (!videoId || !data) return { ok: false, reason: 'invalid_input' };
    if (isCacheWriteSuppressed(videoId, writeOpts.expectedCacheEpoch, writeOpts.expectedVideoEpoch)) {
      return { ok: false, skipped: true, reason: 'invalidated_during_flight' };
    }
    const prefix = mk(mode, source, persona);
    const key = prefix + videoId;
    const now = Date.now();
    const payload = Object.assign({}, data, {
      videoId,
      ts: now,
      ts2: now + Math.random()
    });
    if (mode !== 'transcript') {
      payload.persona = normalizeSummaryPersona(persona);
    }

    const compacted = compactOversizedCacheEntry(payload, MAX_CACHE_ENTRY_BYTES, key);
    if (!compacted.fits) {
      debugWarn('[YTAIS] Cache entry exceeds per-entry size limit; skipped persistent write for', redactSensitiveLogText(key));
      if (typeof showGlobalToast === 'function' && !writeOpts.silentQuotaToast) {
        showGlobalToast('Summary kept in open window (too large for persistent cache).');
      }
      return { ok: false, reason: 'oversized_entry', bytes: compacted.bytes };
    }

    const writeRes = safeGmSet(key, compacted.entry, { excludeVideoId: videoId });
    if (!writeRes.ok) {
      if (typeof showGlobalToast === 'function' && !writeOpts.silentQuotaToast) {
        showGlobalToast('Summary kept in open window (persistent storage full).');
      }
      return { ok: false, reason: writeRes.reason || 'storage_error', error: writeRes.error };
    }

    const touchRes = touchCacheIndex(key, compacted.bytes);
    return {
      ok: true,
      compacted: compacted.compacted,
      bytes: compacted.bytes,
      status: touchRes.status || 'ok',
      evictedCount: Array.isArray(touchRes.evicted) ? touchRes.evicted.length : 0
    };
  }

  function clearAllCache() {
    const openIds = getActiveProtectedWindowIds();
    const all = safeGmList();
    const rawIdx = safeGmGet('cache_index', {});
    const cacheMeta = getCacheMeta();
    const plan = planCacheClear({
      allStorageKeys: all,
      rawIndex: rawIdx,
      rawEntryBytes: cacheMeta.entryBytes,
      readValue: (k) => safeGmGet(k, null),
      openWindowIds: openIds,
      prevInvalidationSeq: cacheMeta.invalidationSeq,
      nowMs: Date.now()
    });

    for (const k of plan.deleteCacheKeys) {
      safeGmDelete(k);
    }
    for (const pk of plan.deletePodKeys) {
      safeGmDelete(pk);
    }

    const preservedOpenSet = new Set();
    for (const k of plan.preservedCacheKeys) {
      const vid = extractVideoIdFromCacheKey(k);
      if (vid) preservedOpenSet.add(vid);
    }

    safeGmSet('cache_index', plan.nextCacheIndex, { retryWithEviction: false });
    safeGmSet('cache_meta', {
      entryBytes: plan.nextCacheEntryBytes,
      invalidationSeq: plan.nextInvalidationSeq,
      videoInvalidatedAt: cacheMeta.videoInvalidatedAt || {},
      repairedAt: Date.now()
    }, { retryWithEviction: false });

    const nextPodIndex = {};
    const nextPodBytes = {};
    let preservedProtectedPodCount = 0;
    for (const pk of plan.preservedPodKeys) {
      const vid = pk.slice(4);
      const rawEp = safeGmGet(pk, null);
      const norm = normalizeLegacyPodcastEpisode(rawEp, vid);
      if (norm.episode) {
        nextPodIndex[vid] = normalizeTimestampValue(norm.episode.updatedAt, Date.now());
        nextPodBytes[vid] = estimateSerializedBytes(pk, norm.episode);
        if (hasPodcastUserInteractions(norm.episode)) {
          preservedProtectedPodCount++;
        }
      }
    }
    const prevPodMeta = getPodMeta();
    safeGmSet('pod_index', nextPodIndex, { retryWithEviction: false });
    safeGmSet('pod_meta', {
      entryBytes: nextPodBytes,
      invalidationSeq: plan.nextInvalidationSeq,
      repairedAt: Date.now(),
      migratedAt: prevPodMeta.migratedAt || 0
    }, { retryWithEviction: false });

    if (typeof updateDockHistoryTab === 'function') {
      updateDockHistoryTab();
    }

    return {
      clearedCacheCount: plan.deleteCacheKeys.length,
      clearedPodCount: plan.deletePodKeys.length,
      preservedCacheCount: plan.preservedCacheKeys.length,
      preservedOpenCount: preservedOpenSet.size,
      preservedProtectedPodCount,
      invalidationSeq: plan.nextInvalidationSeq
    };
  }

  function getAllCachedSummaries() {
    const rec = reconcileCacheIndex();
    const items = [];
    const seenIds = new Set();
    const index = rec.index;
    const sortedKeys = Object.keys(index).sort((a, b) => ((index[b] || 0) - (index[a] || 0)) || a.localeCompare(b));

    for (const k of sortedKeys) {
      if (!CACHE_PREFIXES.some((p) => k.startsWith(p))) continue;
      const videoId = extractVideoIdFromCacheKey(k);
      if (!videoId || seenIds.has(videoId)) continue;

      const entry = safeGmGet(k, null);
      if (isValidManagedCachePayload(entry)) {
        seenIds.add(videoId);
        const isTranscript = k.startsWith('trn:') || k.startsWith('trt:');
        const isTextSource = k.startsWith('sut:') || k.startsWith('trt:');
        items.push({
          key: k,
          videoId: entry.videoId || videoId,
          title: entry.title || `Video ${videoId}`,
          text: entry.text,
          mode: isTranscript ? 'transcript' : 'summary',
          source: isTextSource ? 'text' : 'video',
          persona: isTranscript ? 'executive' : normalizeSummaryPersona(entry.persona || extractPersonaFromCacheKey(k)),
          model: entry.model || '',
          ts: normalizeTimestampValue(entry.ts, normalizeTimestampValue(index[k], Date.now())),
          turns: Array.isArray(entry.turns) ? entry.turns : [],
          notes: Array.isArray(entry.notes) ? entry.notes : [],
          images: entry.images || null,
          fact: entry.fact || null
        });
      }
    }
    return items;
  }

  function countUniqueCachedVideoIds(allKeys, cacheIndexKeys = []) {
    const seenIds = new Set();
    const combined = [...(Array.isArray(cacheIndexKeys) ? cacheIndexKeys : []), ...(Array.isArray(allKeys) ? allKeys : [])];
    for (let i = 0; i < combined.length; i++) {
      const id = extractVideoIdFromCacheKey(combined[i]);
      if (id) seenIds.add(id);
    }
    return seenIds.size;
  }

  function getCachedSummariesCount() {
    const rawIndex = safeGmGet('cache_index', null);
    if (!rawIndex || typeof rawIndex !== 'object' || Array.isArray(rawIndex)) {
      const rec = reconcileCacheIndex();
      return countUniqueCachedVideoIds([], Object.keys(rec.index));
    }
    const cleanIndex = normalizeIndexMap(rawIndex);
    return countUniqueCachedVideoIds([], Object.keys(cleanIndex));
  }

  function shouldDeferBackgroundAltTitleFetch(options) {
    const opts = options || {};
    if (opts.hasCachedAltTitle || opts.hasTranscriptInMemoryOrMock || opts.isExplicitCall) {
      return { action: 'fetch_now', reason: opts.isExplicitCall ? 'explicit' : 'zero_network_cache' };
    }
    if (!opts.pageLoadSettled) {
      return { action: 'defer_until_load', reason: 'page_loading' };
    }
    if (opts.isIntersectingViewport === false) {
      return { action: 'observe_visibility', reason: 'offscreen' };
    }
    return { action: 'fetch_now', reason: 'visible_after_load' };
  }

  function isRelevantMutationSignal(sig) {
    if (!sig) return false;
    if (sig.type === 'attributes') {
      if (sig.attributeName === 'data-dearrow' || sig.attributeName === 'data-dearrow-title') {
        return true;
      }
      if (sig.attributeName === 'style' || sig.attributeName === 'class') {
        return Boolean(!sig.inNoiseSubtree && sig.inTitleOrDeArrowSubtree);
      }
      return false;
    }
    if (sig.inNoiseSubtree && !sig.inTitleOrDeArrowSubtree) {
      return false;
    }
    if (sig.type === 'characterData') {
      return Boolean(sig.inTitleOrDeArrowSubtree);
    }
    if (sig.type === 'childList') {
      return Boolean(sig.hasFeedOrDeArrowNodes || (sig.inTitleOrDeArrowSubtree && !sig.inNoiseSubtree));
    }
    return false;
  }

  const DEARROW_TITLE_LOWER_WORDS = new Set([
    'a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'yet', 'so',
    'as', 'at', 'by', 'in', 'of', 'on', 'per', 'to', 'via', 'vs', 'v'
  ]);
  const DEARROW_ACRONYM_ALLOW_SINGLE = new Set(['A', 'I']);

  function cleanDeArrowEmojis(title) {
    const raw = String(title || '');
    if (!raw.trim()) return '';
    try {
      const cleaned = raw
        .replace(/\s+(?=\p{Extended_Pictographic}|☆)(?=[^🅰🆎🅱🆑🅾])\S(?:\uFE0F?\uFE0E?\p{Emoji_Modifier}?\u200D?)+(?=\s|$)/gu, ' ')
        .replace(/(?=\p{Extended_Pictographic}|☆)(?=[^🅰🆎🅱🆑🅾])\S(?:\uFE0F?\uFE0E?\p{Emoji_Modifier}?\u200D?)*/gu, '')
        .replace(/[\uFE0E\uFE0F\u200D]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      return cleaned.length > 0 ? cleaned : raw.trim();
    } catch (_) {
      return raw.replace(/\s+/g, ' ').trim();
    }
  }

  function cleanDeArrowUnformattedTitle(title) {
    return String(title || '')
      .replace(/(^|\s)>(\S)/g, '$1$2')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isDeArrowStrictAcronym(word) {
    return /^[^\p{L}]*(\S\.)+(\S)?$/u.test(word);
  }

  function isDeArrowCompoundAcronym(word) {
    const core = word.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '');
    if (!core) return false;
    if (isDeArrowStrictAcronym(core)) return true;
    if (/^[A-Z]{2,5}(?:[-/][A-Z0-9]{1,5})+$/.test(core)) return true;
    if (/^[A-Z0-9]{2,5}[-/]\d+[A-Za-z]?$/.test(core)) return true;
    if (/^(?:JWST|NASA|RISC|ARM|CPU|GPU|API|SDK|LLM|RAG|TTS|FPS|DNA|RNA|CLI|HTML|CSS|JSON|SQL|USB|LED|OLED|HDMI|NVME|PCIe|GPT|HTTP|HTTPS|WiFi)$/i.test(core)) {
      return core === core.toUpperCase() || /^(?:PCIe|WiFi)$/.test(core);
    }
    return core.length >= 2 && core.length <= 4 && /^[A-Z0-9]+$/.test(core) && /[A-Z]/.test(core);
  }

  function cleanDeArrowPunctuation(title) {
    let trimmed = String(title || '').replace(/\s+/g, ' ').trim();
    if (!trimmed) return '';
    const words = trimmed.split(' ');
    const lastWord = words[words.length - 1] || '';
    const keepLast = isDeArrowStrictAcronym(lastWord) && lastWord.endsWith('.');
    if (!keepLast) {
      let qCount = 0;
      let cutIdx = trimmed.length - 1;
      while (cutIdx >= 0) {
        const ch = trimmed[cutIdx];
        if (ch === '?') {
          qCount++;
          cutIdx--;
        } else if (ch === '!' || ch === '.' || ch === ' ') {
          cutIdx--;
        } else {
          break;
        }
      }
      trimmed = trimmed.slice(0, cutIdx + 1).trim();
      if (qCount > 0 && trimmed) {
        trimmed += '?';
      }
    }
    const outWords = trimmed
      .split(' ')
      .map((w, idx, arr) => {
        if (idx === arr.length - 1) return w;
        if (/!{2,}$/.test(w) || (idx < arr.length - 1 && /!$/.test(w) && !/^[-:;~—–|]$/.test(arr[idx + 1]))) {
          return w.replace(/!+$/, '.');
        }
        return w;
      })
      .filter(Boolean);
    return outWords.join(' ').replace(/\s+/g, ' ').trim();
  }

  function formatDeArrowTitle(title, options = {}) {
    let out = String(title || '');
    if (!out.trim()) return '';
    if (options.cleanEmojis !== false) {
      out = cleanDeArrowEmojis(out);
    }
    out = cleanDeArrowUnformattedTitle(out);
    out = cleanDeArrowPunctuation(out);
    if (!out) return '';

    const mode = options.formatMode || 'clean';
    const words = out.split(' ');
    const multiAlphaWords = words.filter((w) => w.replace(/[^A-Za-z]/g, '').length >= 3);
    const allCapsWords = multiAlphaWords.filter((w) => {
      const core = w.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
      return core === core.toUpperCase() && !isDeArrowCompoundAcronym(w);
    });
    const isMostlyShouting =
      multiAlphaWords.length >= 2 && allCapsWords.length / multiAlphaWords.length >= 0.5;

    if (mode === 'original' || (mode === 'clean' && !isMostlyShouting)) {
      return out;
    }

    const effectiveMode = mode === 'clean' ? 'sentence' : mode;
    const formatted = words.map((word, idx) => {
      if (DEARROW_ACRONYM_ALLOW_SINGLE.has(word)) return word;
      if (isDeArrowCompoundAcronym(word)) return word;
      const isStart = idx === 0 || /^[-:;~—–|]$/.test(words[idx - 1]) || /[:?.!]$/.test(words[idx - 1]);
      const isEnd = idx === words.length - 1;
      const lowerCore = word.toLowerCase();
      if (effectiveMode === 'title') {
        if (!isStart && !isEnd && DEARROW_TITLE_LOWER_WORDS.has(lowerCore)) {
          return lowerCore;
        }
        return word.replace(/[A-Za-z][A-Za-z']*/, (m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase());
      }
      if (isStart) {
        return word.replace(/[A-Za-z][A-Za-z']*/, (m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase());
      }
      if (!isMostlyShouting && /^[A-Z][a-z]/.test(word)) {
        return word;
      }
      return lowerCore;
    });

    return formatted.join(' ').replace(/\s+/g, ' ').trim();
  }

  function classifyDeArrowDomState(snapshot) {
    const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    const customTxt = norm(snapshot?.cbCustomTitleText);
    const origTxt = norm(snapshot?.originalTitleText);
    const explicitAttr = norm(snapshot?.explicitDeArrowTitleAttr);
    const showOrigTitleLower = norm(snapshot?.showOriginalTitleAttr).toLowerCase();
    const isShowFormattedAttr = showOrigTitleLower.includes('show formatted');

    if (explicitAttr && explicitAttr.toLowerCase() !== 'true') {
      return {
        hasDeArrowTitle: true,
        reason: 'explicit_attr',
        isShowingOriginalOverlay: Boolean(snapshot?.hasOriginalShownClass),
        detectedDeArrowTitle: explicitAttr,
        detectedOriginalTitle: origTxt
      };
    }

    if (snapshot?.hasCbCustomTitle) {
      if (!snapshot.cbCustomTitleHidden && customTxt.length > 0) {
        return {
          hasDeArrowTitle: true,
          reason: 'custom_title_active',
          isShowingOriginalOverlay: false,
          detectedDeArrowTitle: customTxt,
          detectedOriginalTitle: origTxt
        };
      }

      if (
        customTxt.length > 0 &&
        (!origTxt || customTxt.toLowerCase() !== origTxt.toLowerCase()) &&
        !isShowFormattedAttr
      ) {
        return {
          hasDeArrowTitle: true,
          reason: 'custom_title_toggled_original',
          isShowingOriginalOverlay: Boolean(snapshot.hasOriginalShownClass || !snapshot.originalTitleHidden),
          detectedDeArrowTitle: customTxt,
          detectedOriginalTitle: origTxt
        };
      }

      return {
        hasDeArrowTitle: false,
        reason: 'thumbnail_only_empty_custom',
        isShowingOriginalOverlay: false,
        detectedDeArrowTitle: '',
        detectedOriginalTitle: origTxt
      };
    }

    if (snapshot?.hasTitleButtonContainer || snapshot?.hasShowOriginalButton) {
      if (snapshot.hasOriginalShownClass && isShowFormattedAttr && !snapshot.hasExplicitDeArrowAttr && !snapshot.ytaisDearrowDataset) {
        return {
          hasDeArrowTitle: false,
          reason: 'thumbnail_only_formatted_marker',
          isShowingOriginalOverlay: false,
          detectedDeArrowTitle: '',
          detectedOriginalTitle: origTxt
        };
      }

      return {
        hasDeArrowTitle: true,
        reason: 'legacy_button_marker',
        isShowingOriginalOverlay: Boolean(snapshot.hasOriginalShownClass),
        detectedDeArrowTitle: origTxt,
        detectedOriginalTitle: origTxt
      };
    }

    if (snapshot?.hasExplicitDeArrowAttr || snapshot?.ytaisDearrowDataset) {
      return {
        hasDeArrowTitle: true,
        reason: 'explicit_attr',
        isShowingOriginalOverlay: Boolean(snapshot?.hasOriginalShownClass),
        detectedDeArrowTitle: explicitAttr || origTxt,
        detectedOriginalTitle: origTxt
      };
    }

    return {
      hasDeArrowTitle: false,
      reason: 'none',
      isShowingOriginalOverlay: false,
      detectedDeArrowTitle: '',
      detectedOriginalTitle: origTxt
    };
  }
