  function renderMultiSpeakerWaveformPresetCanvas(options = {}) {
    const ctx = options.ctx;
    if (!ctx) return;
    const w = options.width || 120;
    const h = options.height || 26;
    const isPlaying = Boolean(options.isPlaying);
    const isSpeaking = Boolean(options.isSpeaking);
    const preset = normalizePodcastWaveformPreset(options.preset);
    const amps = Array.isArray(options.amplitudes) && options.amplitudes.length > 0 ? options.amplitudes : [0.08];
    const numBars = amps.length;
    const baseColor = options.baseColor || '#38bdf8';
    const idleColor = options.idleColor || 'rgba(148, 163, 184, 0.22)';

    ctx.clearRect(0, 0, w, h);

    if (!isPlaying) {
      ctx.fillStyle = idleColor;
      const gap = 2;
      const barW = Math.max(2, (w - gap * (numBars - 1)) / numBars);
      for (let i = 0; i < numBars; i++) {
        const x = i * (barW + gap);
        const barH = 3;
        const y = (h - barH) / 2;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(x, y, barW, barH, 1.5);
        } else {
          ctx.rect(x, y, barW, barH);
        }
        ctx.fill();
      }
      return;
    }

    const grad = ctx.createLinearGradient(0, h, 0, 0);
    if (isSpeaking) {
      grad.addColorStop(0, `${baseColor}99`);
      grad.addColorStop(1, baseColor);
    } else {
      grad.addColorStop(0, `${baseColor}22`);
      grad.addColorStop(1, `${baseColor}66`);
    }
    ctx.fillStyle = grad;
    ctx.strokeStyle = baseColor;

    if (preset === 'bars') {
      const gap = 2;
      const barW = Math.max(2, (w - gap * (numBars - 1)) / numBars);
      for (let i = 0; i < numBars; i++) {
        const a = amps[i];
        const barH = Math.max(2, a * (h - 2));
        const x = i * (barW + gap);
        const y = h - barH;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(x, y, barW, barH, 1.5);
        } else {
          ctx.rect(x, y, barW, barH);
        }
        ctx.fill();
      }
    } else if (preset === 'symmetric') {
      const gap = 2;
      const barW = Math.max(2, (w - gap * (numBars - 1)) / numBars);
      for (let i = 0; i < numBars; i++) {
        const a = amps[i];
        const barH = Math.max(3, a * (h - 4));
        const x = i * (barW + gap);
        const y = (h - barH) / 2;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(x, y, barW, barH, 1.5);
        } else {
          ctx.rect(x, y, barW, barH);
        }
        ctx.fill();
      }
    } else if (preset === 'smooth') {
      ctx.beginPath();
      const step = w / Math.max(1, numBars - 1);
      ctx.moveTo(0, h / 2);
      for (let i = 0; i < numBars; i++) {
        const x = i * step;
        const deviation = (amps[i] - 0.1) * (h / 2 - 2);
        const y = h / 2 - Math.max(1, deviation);
        ctx.lineTo(x, y);
      }
      for (let i = numBars - 1; i >= 0; i--) {
        const x = i * step;
        const deviation = (amps[i] - 0.1) * (h / 2 - 2);
        const y = h / 2 + Math.max(1, deviation);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < numBars; i++) {
        const x = i * step;
        const deviation = (amps[i] - 0.1) * (h / 2 - 2);
        const y = h / 2 - Math.max(1, deviation);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else if (preset === 'minimal') {
      const totalSlot = w / numBars;
      for (let i = 0; i < numBars; i++) {
        const a = amps[i];
        const cx = i * totalSlot + totalSlot / 2;
        const cy = h / 2;
        const r = Math.max(1.8, Math.min(totalSlot / 2 - 1, a * (h / 2.6)));
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function nearestPodcastVoicePitchPreset(rawPitch) {
    const num = Number(rawPitch);
    const target = Number.isFinite(num) ? num : 1.0;
    return PODCAST_VOICE_PITCH_PRESETS.reduce((best, cur) =>
      Math.abs(cur.pitch - target) < Math.abs(best.pitch - target) ? cur : best
    );
  }

  function formatPodcastTurnTsForHelper(sec) {
    const total = Math.max(0, Math.floor(sec));
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const rem = total % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  const PODCAST_TURN_SORT_OPTIONS = [
    { value: 'chronological', label: 'Chronological' },
    { value: 'reverse', label: 'Newest first' },
    { value: 'speaker', label: 'Speaker (A–Z)' },
    { value: 'topic', label: 'Topic (A–Z)' },
    { value: 'timestamp', label: 'Timestamp' }
  ];

  const PODCAST_TURN_CATEGORY_OPTIONS = [
    { value: 'all', label: 'All' },
    { value: 'hosts', label: 'Host Dialogue' },
    { value: 'qa', label: 'Listener Q&A' },
    { value: 'timestamped', label: 'Timestamped' }
  ];

  const PODCAST_TOPIC_STOPWORDS = new Set([
    'about', 'above', 'across', 'after', 'again', 'against', 'along', 'already', 'also',
    'always', 'among', 'another', 'around', 'because', 'become', 'becomes', 'before',
    'behind', 'being', 'below', 'between', 'both', 'bring', 'built', 'cannot', 'could',
    'does', 'doing', 'done', 'down', 'during', 'each', 'early', 'either', 'else', 'even',
    'ever', 'every', 'first', 'from', 'full', 'further', 'getting', 'give', 'given',
    'going', 'good', 'great', 'happens', 'have', 'having', 'here', 'high', 'however',
    'into', 'itself', 'just', 'keep', 'kind', 'know', 'large', 'last', 'later', 'least',
    'less', 'like', 'likely', 'line', 'little', 'long', 'look', 'made', 'make', 'makes',
    'many', 'maybe', 'mean', 'means', 'might', 'more', 'most', 'much', 'must', 'name',
    'near', 'need', 'needs', 'never', 'next', 'none', 'nothing', 'often', 'once', 'only',
    'open', 'other', 'others', 'over', 'part', 'parts', 'people', 'point', 'pretty',
    'quite', 'rather', 'real', 'really', 'right', 'same', 'saying', 'says', 'second',
    'seem', 'seems', 'seen', 'several', 'should', 'show', 'shows', 'side', 'since',
    'small', 'some', 'something', 'sometimes', 'start', 'still', 'such', 'sure', 'take',
    'takes', 'talk', 'talking', 'tell', 'than', 'that', 'their', 'them', 'then', 'there',
    'these', 'they', 'thing', 'things', 'think', 'this', 'those', 'though', 'through',
    'time', 'today', 'together', 'told', 'took', 'toward', 'turn', 'turns', 'under',
    'until', 'upon', 'used', 'using', 'very', 'video', 'want', 'ways', 'well', 'were',
    'what', 'when', 'where', 'which', 'while', 'will', 'with', 'within', 'without',
    'word', 'work', 'works', 'would', 'year', 'years', 'your', 'yours'
  ]);

  function normalizePodcastTurnSortOrder(raw) {
    const v = String(raw || '').trim().toLowerCase();
    return v === 'reverse' || v === 'newest' ? 'reverse' : v === 'speaker' ? 'speaker' : v === 'topic' ? 'topic' : v === 'timestamp' || v === 'time' ? 'timestamp' : 'chronological';
  }
  function normalizePodcastTurnCategory(raw) {
    const v = String(raw || '').trim().toLowerCase();
    return v === 'hosts' || v === 'host' ? 'hosts' : v === 'qa' || v === 'user' || v === 'listener' ? 'qa' : v === 'timestamped' || v === 'timestamps' || v === 'timed' ? 'timestamped' : 'all';
  }
  function computePodcastCategoryCounts(turns) {
    const list = Array.isArray(turns) ? turns : [];
    let hosts = 0, qa = 0, timestamped = 0;
    for (const turn of list) {
      if (!turn) continue;
      if (turn.isUser || turn.isResponse) qa += 1; else hosts += 1;
      if (typeof turn.timestampSec === 'number' && Number.isFinite(turn.timestampSec)) timestamped += 1;
    }
    return [
      { value: 'all', label: 'All', count: list.length },
      { value: 'hosts', label: 'Host Dialogue', count: hosts },
      { value: 'qa', label: 'Listener Q&A', count: qa },
      { value: 'timestamped', label: 'Timestamped', count: timestamped }
    ];
  }
  function splitPodcastTextByQuery(text, query) {
    const source = String(text == null ? '' : text), q = String(query == null ? '' : query).trim();
    if (!source || !q) return [{ text: source, match: false }];
    const srcLower = source.toLowerCase(), qLower = q.toLowerCase(), segments = [];
    let cursor = 0;
    while (cursor < source.length) {
      const idx = srcLower.indexOf(qLower, cursor);
      if (idx === -1) { segments.push({ text: source.slice(cursor), match: false }); break; }
      if (idx > cursor) segments.push({ text: source.slice(cursor, idx), match: false });
      segments.push({ text: source.slice(idx, idx + q.length), match: true });
      cursor = idx + q.length;
    }
    return segments.length > 0 ? segments : [{ text: source, match: false }];
  }
  function formatPodcastTopicLabel(key) {
    const clean = String(key || '').trim();
    return clean ? clean.split(/[\s_-]+/).filter(Boolean).map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ') : '';
  }
  function tokenizePodcastTopicText(text) {
    const matches = String(text || '').toLowerCase().match(/[a-z][a-z0-9'-]{3,}/g) || [];
    const tokens = [];
    for (const raw of matches) {
      const clean = raw.replace(/^['-]+|['-]+$/g, '');
      if (clean.length >= 4 && !PODCAST_TOPIC_STOPWORDS.has(clean)) tokens.push(clean);
    }
    return tokens;
  }
  function extractPodcastTopics(turns, maxTopics = 8) {
    const list = Array.isArray(turns) ? turns : [];
    if (list.length === 0) return [];
    const limit = Math.max(1, Math.min(20, Math.floor(maxTopics || 8)));
    const explicitCounts = new Map();
    for (const turn of list) {
      const rawTopic = turn ? String(turn.topic || '').trim() : '';
      if (!rawTopic) continue;
      const key = rawTopic.toLowerCase(), prev = explicitCounts.get(key);
      if (prev) prev.count += 1; else explicitCounts.set(key, { label: rawTopic, count: 1 });
    }
    if (explicitCounts.size > 0) {
      return Array.from(explicitCounts.entries())
        .map(([topic, meta]) => ({ topic, label: meta.label, count: meta.count }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)).slice(0, limit);
    }
    const docFreq = new Map(), termFreq = new Map();
    for (const turn of list) {
      if (!turn || !turn.text) continue;
      const seen = new Set();
      for (const tok of tokenizePodcastTopicText(turn.text)) {
        termFreq.set(tok, (termFreq.get(tok) || 0) + 1);
        if (!seen.has(tok)) { seen.add(tok); docFreq.set(tok, (docFreq.get(tok) || 0) + 1); }
      }
    }
    const allEntries = Array.from(docFreq.entries()).map(([topic, count]) => ({
      topic, label: formatPodcastTopicLabel(topic), count, totalFreq: termFreq.get(topic) || count
    }));
    const multiTurn = allEntries.filter((item) => item.count >= 2);
    return (multiTurn.length >= 2 ? multiTurn : allEntries)
      .sort((a, b) => b.count - a.count || b.totalFreq - a.totalFreq || b.topic.length - a.topic.length || a.label.localeCompare(b.label))
      .slice(0, limit).map(({ topic, label, count }) => ({ topic, label, count }));
  }
  function resolvePodcastTurnTopic(turn, topicOptions = []) {
    if (!turn) return '';
    const explicit = String(turn.topic || '').trim();
    if (explicit) return explicit;
    const textLower = String(turn.text || '').toLowerCase();
    if (!textLower || !Array.isArray(topicOptions) || topicOptions.length === 0) return '';
    for (const opt of topicOptions) { if (opt && opt.topic && textLower.includes(opt.topic)) return opt.label; }
    return '';
  }
  function filterPodcastEpisodeTurns(turns, options = {}) {
    const list = Array.isArray(turns) ? turns : [];
    const q = String(options.query || '').trim().toLowerCase();
    const speakerLower = String(options.speaker || 'all').trim().toLowerCase();
    const topicLower = String(options.topic || 'all').trim().toLowerCase();
    const category = normalizePodcastTurnCategory(options.category);
    const onlyUserQa = Boolean(options.onlyUserQa), sortBy = normalizePodcastTurnSortOrder(options.sortBy);
    const hasSpeakerFilter = speakerLower !== '' && speakerLower !== 'all';
    const hasTopicFilter = topicLower !== '' && topicLower !== 'all';
    const hasActiveFilter = Boolean(q) || hasSpeakerFilter || hasTopicFilter || category !== 'all' || onlyUserQa;
    const topicOptions = extractPodcastTopics(list), matches = [];
    for (let i = 0; i < list.length; i++) {
      const turn = list[i];
      if (!turn) continue;
      const resolvedTopic = resolvePodcastTurnTopic(turn, topicOptions);
      if (onlyUserQa && !turn.isUser && !turn.isResponse) continue;
      if (category === 'hosts' && (turn.isUser || turn.isResponse)) continue;
      if (category === 'qa' && !turn.isUser && !turn.isResponse) continue;
      if (category === 'timestamped' && (typeof turn.timestampSec !== 'number' || !Number.isFinite(turn.timestampSec))) continue;
      if (hasSpeakerFilter && (speakerLower === '__user__' ? (!turn.isUser && !turn.isResponse) : String(turn.speaker || '').toLowerCase() !== speakerLower)) continue;
      if (hasTopicFilter && String(turn.topic || '').trim().toLowerCase() !== topicLower && resolvedTopic.toLowerCase() !== topicLower && !String(turn.text || '').toLowerCase().includes(topicLower)) continue;
      if (q) {
        const tsLabel = typeof turn.timestampSec === 'number' && Number.isFinite(turn.timestampSec) ? formatPodcastTurnTsForHelper(turn.timestampSec) : '';
        if (!`${turn.speaker || ''} ${turn.role || ''} ${turn.text || ''} ${resolvedTopic} ${tsLabel}`.toLowerCase().includes(q)) continue;
      }
      matches.push({ turn, index: i, topic: resolvedTopic });
    }
    if (sortBy === 'reverse') matches.sort((a, b) => b.index - a.index);
    else if (sortBy === 'speaker') matches.sort((a, b) => String(a.turn.speaker || '').localeCompare(String(b.turn.speaker || '')) || a.index - b.index);
    else if (sortBy === 'topic') matches.sort((a, b) => (a.topic && !b.topic ? -1 : !a.topic && b.topic ? 1 : (a.topic || '').localeCompare(b.topic || '') || a.index - b.index));
    else if (sortBy === 'timestamp') {
      matches.sort((a, b) => {
        const hasA = typeof a.turn.timestampSec === 'number' && Number.isFinite(a.turn.timestampSec);
        const hasB = typeof b.turn.timestampSec === 'number' && Number.isFinite(b.turn.timestampSec);
        return hasA && !hasB ? -1 : !hasA && hasB ? 1 : hasA && hasB && a.turn.timestampSec !== b.turn.timestampSec ? a.turn.timestampSec - b.turn.timestampSec : a.index - b.index;
      });
    }
    return { matches, totalCount: list.length, matchCount: matches.length, hasActiveFilter, hasActiveSort: sortBy !== 'chronological', sortBy, category };
  }

  function buildPodcastExportFilename(title, ext = 'md') {
    const clean = String(title || 'podcast-episode')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    const safeExt = ext === 'json' ? 'json' : 'md';
    return `podcast-${clean || 'episode'}.${safeExt}`;
  }

  function formatPodcastEpisodeMarkdown(episode, meta = {}) {
    const title = String(episode?.title || meta.videoTitle || 'Podcast Episode').trim();
    const safeTitleYaml = title.replace(/"/g, '\\"');
    const videoId = String(meta.videoId || '').trim();
    const hosts = Array.isArray(episode?.hosts) ? episode.hosts : [];
    const turns = Array.isArray(episode?.turns) ? episode.turns : [];
    const exportedAt = meta.exportedAt || new Date().toISOString();

    const lines = [
      '---',
      `title: "${safeTitleYaml}"`,
      'format: podcast-script',
      ...(videoId ? [`video_id: "${videoId.replace(/"/g, '')}"`] : []),
      ...(meta.channel ? [`channel: "${String(meta.channel).replace(/"/g, '\\"')}"`] : []),
      `host_count: ${hosts.length || episode?.hostCount || 2}`,
      `turns: ${turns.length}`,
      `complete: ${episode?.isComplete !== false ? 'true' : 'false'}`,
      `exported_at: "${exportedAt}"`,
      '---',
      '',
      `# ${title}`,
      ''
    ];

    if (videoId) {
      lines.push(`**Source Video:** https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`);
    }
    if (meta.channel) {
      lines.push(`**Channel:** ${meta.channel}`);
    }
    lines.push('');

    if (hosts.length > 0) {
      lines.push('## Hosts', '');
      for (const host of hosts) {
        const pitchVal = typeof host.pitch === 'number' && Number.isFinite(host.pitch) ? host.pitch.toFixed(2) : '1.00';
        lines.push(`- **${host.name}** — ${host.role} (Voice: \`${host.voiceName}\`, Pitch: \`${pitchVal}x\`)`);
      }
      lines.push('');
    }

    lines.push('## Script', '');
    for (let i = 0; i < turns.length; i++) {
      const t = turns[i];
      const tsPart =
        typeof t.timestampSec === 'number' && Number.isFinite(t.timestampSec)
          ? videoId
            ? ` ([${formatPodcastTurnTsForHelper(t.timestampSec)}](https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&t=${Math.floor(t.timestampSec)}s))`
            : ` [${formatPodcastTurnTsForHelper(t.timestampSec)}]`
          : '';
      const roleLabel = t.isVoiceInput ? 'Voice Interruption' : t.role || 'Host';
      const prefix = t.isUser ? '> ' : '';
      lines.push(`${prefix}**${i + 1}. ${t.speaker}** _(${roleLabel})_${tsPart}`);
      lines.push(`${prefix}${String(t.text || '').trim()}`);
      lines.push('');
    }

    return lines.join('\n').trimEnd() + '\n';
  }

  function formatPodcastEpisodeJson(episode, meta = {}) {
    const payload = {
      format: 'yt-feed-summariser-podcast',
      version: '2.13.0',
      exportedAt: meta.exportedAt || new Date().toISOString(),
      videoId: meta.videoId || '',
      videoTitle: meta.videoTitle || episode?.title || '',
      channel: meta.channel || '',
      episode: {
        title: episode?.title || '',
        hostCount: episode?.hostCount || (episode?.hosts?.length ?? 2),
        hosts: Array.isArray(episode?.hosts) ? episode.hosts : [],
        turns: Array.isArray(episode?.turns) ? episode.turns : [],
        isComplete: episode?.isComplete !== false,
        generatedParts: episode?.generatedParts ?? 1,
        totalParts: episode?.totalParts ?? 1
      }
    };
    return JSON.stringify(payload, null, 2);
  }
