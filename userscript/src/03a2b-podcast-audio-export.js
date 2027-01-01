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

  function filterPodcastEpisodeTurns(turns, options = {}) {
    const list = Array.isArray(turns) ? turns : [];
    const q = String(options.query || '').trim().toLowerCase();
    const speakerRaw = String(options.speaker || 'all').trim();
    const speakerLower = speakerRaw.toLowerCase();
    const onlyUserQa = Boolean(options.onlyUserQa);
    const hasSpeakerFilter = speakerLower !== '' && speakerLower !== 'all';
    const hasActiveFilter = Boolean(q) || hasSpeakerFilter || onlyUserQa;

    if (!hasActiveFilter) {
      return {
        matches: list.map((turn, index) => ({ turn, index })),
        totalCount: list.length,
        matchCount: list.length,
        hasActiveFilter: false
      };
    }

    const matches = [];
    for (let i = 0; i < list.length; i++) {
      const turn = list[i];
      if (!turn) continue;
      if (onlyUserQa && !turn.isUser && !turn.isResponse) continue;
      if (hasSpeakerFilter) {
        if (speakerLower === '__user__') {
          if (!turn.isUser && !turn.isResponse) continue;
        } else if (String(turn.speaker || '').toLowerCase() !== speakerLower) {
          continue;
        }
      }
      if (q) {
        const tsLabel =
          typeof turn.timestampSec === 'number' && Number.isFinite(turn.timestampSec)
            ? formatPodcastTurnTsForHelper(turn.timestampSec)
            : '';
        const haystack = `${turn.speaker || ''} ${turn.role || ''} ${turn.text || ''} ${tsLabel}`.toLowerCase();
        if (!haystack.includes(q)) continue;
      }
      matches.push({ turn, index: i });
    }

    return {
      matches,
      totalCount: list.length,
      matchCount: matches.length,
      hasActiveFilter: true
    };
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
