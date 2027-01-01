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

  function getSystemPrefersDark() {
    try {
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        return Boolean(window.matchMedia('(prefers-color-scheme: dark)').matches);
      }
    } catch (_) {}
    return true;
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

