  function resolveSummaryWindowDisplayTitle(options = {}) {
    const aiTitle = String(options?.aiTitle || '').trim();
    const originalTitle = String(options?.originalTitle || '').trim();
    const fallbackTitle = String(options?.fallbackTitle || '').trim() || 'Video summary';
    const requested = options?.mode === 'original' ? 'original' : 'ai';
    if (requested === 'original') {
      return {
        mode: 'original',
        displayTitle: originalTitle || aiTitle || fallbackTitle,
        hasAiTitle: Boolean(aiTitle),
        hasOriginalTitle: Boolean(originalTitle)
      };
    }
    const resolvedMode = aiTitle ? 'ai' : 'original';
    return {
      mode: resolvedMode,
      displayTitle: aiTitle || originalTitle || fallbackTitle,
      hasAiTitle: Boolean(aiTitle),
      hasOriginalTitle: Boolean(originalTitle)
    };
  }

  function normalizeAutoFactCheckSetting(val) {
    return val !== false;
  }

  function normalizeFollowUpTurn(raw) {
    const rawVersions = Array.isArray(raw?.versions) ? raw.versions : [];
    const baseQuestion = String(raw?.q ?? raw?.question ?? '').trim();
    const baseAnswer = String(raw?.a ?? raw?.answer ?? '');
    const baseModel = String(raw?.model || '').trim() || 'Gemini';

    const versions =
      rawVersions.length > 0
        ? rawVersions.map((v) => ({
            question: String(v?.question ?? v?.q ?? baseQuestion).trim() || baseQuestion,
            answer: String(v?.answer ?? v?.a ?? ''),
            model: String(v?.model || baseModel).trim() || baseModel,
            ...(v?.fallbackFrom ? { fallbackFrom: String(v.fallbackFrom) } : {}),
            ...(typeof v?.createdAt === 'number' ? { createdAt: v.createdAt } : {})
          }))
        : [
            {
              question: baseQuestion,
              answer: baseAnswer,
              model: baseModel,
              ...(raw?.fallbackFrom ? { fallbackFrom: String(raw.fallbackFrom) } : {})
            }
          ];

    const rawIdx = typeof raw?.activeVersionIndex === 'number' ? Math.floor(raw.activeVersionIndex) : versions.length - 1;
    const activeVersionIndex = Math.max(0, Math.min(versions.length - 1, rawIdx));
    const active = versions[activeVersionIndex];

    return {
      q: active.question,
      a: active.answer,
      model: active.model,
      versions,
      activeVersionIndex,
      ...(raw?.starred === true ? { starred: true } : {})
    };
  }

  function normalizeFollowUpTurnsList(turns) {
    return (Array.isArray(turns) ? turns : []).map((t) => normalizeFollowUpTurn(t));
  }

  function getActiveFollowUpVersion(turn) {
    const norm = normalizeFollowUpTurn(turn);
    return norm.versions[norm.activeVersionIndex];
  }

  function appendFollowUpTurnVersion(turn, version) {
    const norm = normalizeFollowUpTurn(turn);
    const cleanVer = {
      question: String(version?.question ?? norm.q).trim() || norm.q,
      answer: String(version?.answer ?? ''),
      model: String(version?.model || norm.model).trim() || norm.model,
      ...(version?.fallbackFrom ? { fallbackFrom: String(version.fallbackFrom) } : {}),
      createdAt: typeof version?.createdAt === 'number' ? version.createdAt : Date.now()
    };
    const nextVersions = [...norm.versions, cleanVer];
    const nextIdx = nextVersions.length - 1;
    return {
      q: cleanVer.question,
      a: cleanVer.answer,
      model: cleanVer.model,
      versions: nextVersions,
      activeVersionIndex: nextIdx,
      ...(norm.starred ? { starred: true } : {})
    };
  }

  function stepFollowUpTurnVersion(turn, delta) {
    const norm = normalizeFollowUpTurn(turn);
    const step = Number.isFinite(delta) ? Math.trunc(delta) : 0;
    const nextIdx = Math.max(0, Math.min(norm.versions.length - 1, norm.activeVersionIndex + step));
    const active = norm.versions[nextIdx];
    return {
      q: active.question,
      a: active.answer,
      model: active.model,
      versions: norm.versions,
      activeVersionIndex: nextIdx,
      ...(norm.starred ? { starred: true } : {})
    };
  }

  function buildDeterministicPodcastInteractionResponse(options = {}) {
    const hosts =
      Array.isArray(options.hosts) && options.hosts.length >= 2
        ? options.hosts
        : buildDefaultPodcastHosts(2);
    const query = String(options.listenerQuery || '').trim();
    const insights = extractSummaryKeyInsights(options.summaryText);
    const queryWords = query
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4);

    let bestInsight = insights[0] || { text: `the core takeaways from "${options.videoTitle || 'this video'}"`, timestampSec: 0 };
    let bestScore = -1;
    for (const ins of insights) {
      const low = ins.text.toLowerCase();
      let score = 0;
      for (const w of queryWords) {
        if (low.includes(w)) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        bestInsight = ins;
      }
    }

    const uid = Date.now().toString(36);
    const userTurn = {
      id: `pod_user_${uid}`,
      speaker: 'You (Listener)',
      role: options.isVoice ? 'Voice Question' : 'Text Question',
      voiceName: 'Kore',
      pitch: 1.0,
      text: query,
      isUser: true,
      isVoiceInput: Boolean(options.isVoice),
      timestampSec: null
    };

    const lead = hosts[0];
    const partner = hosts[1] || hosts[0];
    const third = hosts.length >= 3 ? hosts[2] : null;

    const responseTurns = [
      {
        id: `pod_resp_1_${uid}`,
        speaker: lead.name,
        role: lead.role,
        voiceName: lead.voiceName,
        pitch: lead.pitch,
        text: `Great question! Pausing right here to address what you asked about "${query.slice(0, 80)}${query.length > 80 ? '…' : ''}". Based on the video summary: ${bestInsight.text}`,
        isResponse: true,
        timestampSec: bestInsight.timestampSec
      },
      {
        id: `pod_resp_2_${uid}`,
        speaker: partner.name,
        role: partner.role,
        voiceName: partner.voiceName,
        pitch: partner.pitch,
        text: `To add to ${lead.name}'s point on that: it connects directly back to the video's main argument around ${insights[Math.min(1, insights.length - 1)]?.text || 'practical real-world trade-offs'}.`,
        isResponse: true,
        timestampSec: insights[Math.min(1, insights.length - 1)]?.timestampSec ?? null
      }
    ];

    if (third) {
      responseTurns.push({
        id: `pod_resp_3_${uid}`,
        speaker: third.name,
        role: third.role,
        voiceName: third.voiceName,
        pitch: third.pitch,
        text: 'And one caveat to watch for: keep testing those assumptions against your own workload before jumping back into the rest of the episode!',
        isResponse: true,
        timestampSec: null
      });
    }

    return { userTurn, responseTurns };
  }

  function splicePodcastInteractionTurns(turns, insertAfterIndex, userTurn, responseTurns) {
    const safeTurns = Array.isArray(turns) ? turns.slice() : [];
    const validIdx =
      Number.isFinite(insertAfterIndex) && insertAfterIndex >= 0 && insertAfterIndex < safeTurns.length
        ? Math.floor(insertAfterIndex)
        : safeTurns.length - 1;
    const insertAt = validIdx + 1;
    const inserted = [userTurn, ...(Array.isArray(responseTurns) ? responseTurns : [])];
    safeTurns.splice(insertAt, 0, ...inserted);
    return {
      nextTurns: safeTurns,
      firstResponseIndex: responseTurns.length > 0 ? insertAt + 1 : insertAt
    };
  }

  function buildGeminiMultiSpeakerTtsBody(turns, hosts) {
    const safeHosts =
      Array.isArray(hosts) && hosts.length >= 2 ? hosts : buildDefaultPodcastHosts(2);
    const primaryTwo = safeHosts.slice(0, 2);
    const parts = (turns || []).slice(0, 6).map((t, i) => {
      const matched = matchPodcastHost(t.speaker, safeHosts, i);
      const assigned = primaryTwo.find((h) => h.name === matched.name) || primaryTwo[i % 2];
      return {
        text: `${assigned.name}: ${String(t.text || '').trim()}`,
        speechMetadata: {
          speaker: assigned.name,
          style: matched.style || assigned.style
        }
      };
    });
    return {
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          multiSpeakerVoiceConfig: {
            speakerVoiceConfigs: primaryTwo.map((h) => ({
              speaker: h.name,
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: h.voiceName }
              }
            }))
          }
        }
      }
    };
  }

  function computeMultiSpeakerWaveformAmplitudes(options = {}) {
    const speakers = Array.isArray(options.speakers) ? options.speakers : [];
    const isPlaying = Boolean(options.isPlaying);
    const rate = options.playbackRate !== undefined ? Math.max(0.5, Math.min(2.5, options.playbackRate)) : 1.0;
    const barCount = Math.max(4, Math.min(32, options.barCount || 14));
    const t = (options.timestamp !== undefined ? options.timestamp : Date.now()) / 1000;
    const pulse = Math.max(0, Math.min(1, options.boundaryPulse || 0));

    return speakers.map((spk, spkIdx) => {
      const isSpeaking = spk.isSpeaking && isPlaying;
      const pitch = spk.pitch !== undefined ? clampPitch(spk.pitch) : 1.0;
      const amplitudes = [];

      if (!isPlaying) {
        return {
          speakerId: spk.speakerId,
          name: spk.name,
          voiceName: spk.voiceName,
          color: spk.color,
          isSpeaking: false,
          activeRatio: 0,
          amplitudes: new Array(barCount).fill(0.08)
        };
      }

      if (isSpeaking) {
        const baseFreq = 3.4 * rate * pitch;
        const formantCenter = 0.38 * Math.sqrt(pitch);
        const formantWidth = 0.26;

        for (let i = 0; i < barCount; i++) {
          const norm = i / (barCount - 1);
          const dist = Math.abs(norm - formantCenter);
          const formantWeight = Math.exp(-Math.pow(dist / formantWidth, 2));

          const h1 = Math.sin(t * baseFreq * 2.2 + i * 0.75 + spkIdx * 1.3) * 0.45 + 0.55;
          const h2 = Math.cos(t * baseFreq * 4.1 - i * 1.1) * 0.3 + 0.35;
          const h3 = Math.sin(t * baseFreq * 1.3 + i * 0.45) * 0.2 + 0.25;
          const attack = pulse * (0.25 + 0.75 * Math.sin(i * 0.6));

          let amp = (formantWeight * 0.55 + 0.25) * (h1 * 0.45 + h2 * 0.35 + h3 * 0.2) + attack;
          amp = Math.max(0.12, Math.min(1.0, Math.round(amp * 100) / 100));
          amplitudes.push(amp);
        }

        return {
          speakerId: spk.speakerId,
          name: spk.name,
          voiceName: spk.voiceName,
          color: spk.color,
          isSpeaking: true,
          activeRatio: 1.0,
          amplitudes
        };
      }

      // Co-host listening track
      const ambientFreq = 1.4 * rate;
      for (let i = 0; i < barCount; i++) {
        const ripple = Math.sin(t * ambientFreq + i * 0.4 + spkIdx * 0.9) * 0.06 + 0.12;
        const amp = Math.max(0.08, Math.min(0.24, Math.round(ripple * 100) / 100));
        amplitudes.push(amp);
      }

      return {
        speakerId: spk.speakerId,
        name: spk.name,
        voiceName: spk.voiceName,
        color: spk.color,
        isSpeaking: false,
        activeRatio: 0.18,
        amplitudes
      };
    });
  }

  const PODCAST_WAVEFORM_PRESETS = {
    bars: { id: 'bars', label: 'Studio Bars', description: 'Classic vertical frequency spectrum', barCount: 16 },
    symmetric: { id: 'symmetric', label: 'Mirrored Pulse', description: 'Dual-sided soundwave expanding from center', barCount: 18 },
    smooth: { id: 'smooth', label: 'Continuous Curve', description: 'Smoothed audio waveform curve with gradient fill', barCount: 22 },
    minimal: { id: 'minimal', label: 'Clean Dots', description: 'Low-profile circular energy nodes', barCount: 12 }
  };
  const PODCAST_WAVEFORM_PRESET_LIST = Object.values(PODCAST_WAVEFORM_PRESETS);

  const PODCAST_HOST_ROLE_PRESETS = [
    'Lead Moderator',
    'Deep-Dive Analyst',
    'Critical Skeptic',
    'Applied Strategist',
    'Systems Synthesizer',
    'Counterpoint Producer',
    'Investigative Host',
    'Technical Specialist'
  ];

  const PODCAST_VOICE_PITCH_PRESETS = [
    { label: 'Deep (0.88x)', pitch: 0.88 },
    { label: 'Balanced (1.00x)', pitch: 1.00 },
    { label: 'Crisp (1.08x)', pitch: 1.08 },
    { label: 'High (1.18x)', pitch: 1.18 }
  ];

  function normalizePodcastWaveformPreset(preset) {
    const norm = String(preset || '').trim().toLowerCase();
    if (norm === 'symmetric' || norm === 'mirrored') return 'symmetric';
    if (norm === 'smooth' || norm === 'curve') return 'smooth';
    if (norm === 'minimal' || norm === 'dots') return 'minimal';
    return 'bars';
  }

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


