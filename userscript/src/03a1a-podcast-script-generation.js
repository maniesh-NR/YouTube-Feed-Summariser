  // --- FEAT-07: Interactive Multi-Host Podcast Studio (NotebookLM-Style) ---
  const DEFAULT_PODCAST_HOST_POOL = [
    {
      name: 'Alex',
      role: 'Lead Moderator',
      voiceName: 'Kore',
      pitch: 1.04,
      style: 'Warm, articulate, curious podcast host keeping pacing crisp',
      color: '#38bdf8'
    },
    {
      name: 'Sam',
      role: 'Deep-Dive Analyst',
      voiceName: 'Puck',
      pitch: 0.94,
      style: 'Analytical co-host translating complex mechanics into clear analogies',
      color: '#a855f7'
    },
    {
      name: 'Maya',
      role: 'Critical Skeptic',
      voiceName: 'Zephyr',
      pitch: 1.12,
      style: 'Sharp investigative voice probing assumptions, benchmarks, and edge cases',
      color: '#34d399'
    },
    {
      name: 'Jordan',
      role: 'Applied Strategist',
      voiceName: 'Fenrir',
      pitch: 0.86,
      style: 'Grounded practitioner connecting insights to real-world workflows',
      color: '#fbbf24'
    },
    {
      name: 'Priya',
      role: 'Systems Synthesizer',
      voiceName: 'Charon',
      pitch: 1.0,
      style: 'Calm synthesizer highlighting broader context and long-term implications',
      color: '#f472b6'
    },
    {
      name: 'Leo',
      role: 'Counterpoint Producer',
      voiceName: 'Puck',
      pitch: 0.9,
      style: 'Energetic producer surfacing listener questions and practical takeaways',
      color: '#fb7185'
    }
  ];

  function normalizePodcastHostCount(raw, min = 2, max = 6) {
    const safeMin = Math.max(2, Math.floor(min));
    const safeMax = Math.max(safeMin, Math.floor(max));
    const n = typeof raw === 'number' ? raw : parseInt(String(raw ?? ''), 10);
    if (!Number.isFinite(n)) return safeMin;
    return Math.max(safeMin, Math.min(safeMax, Math.floor(n)));
  }

  function buildDefaultPodcastHosts(hostCount, customHosts) {
    const count = normalizePodcastHostCount(hostCount);
    const hosts = [];
    for (let i = 0; i < count; i++) {
      const preset = DEFAULT_PODCAST_HOST_POOL[i % DEFAULT_PODCAST_HOST_POOL.length];
      const suffix = i >= DEFAULT_PODCAST_HOST_POOL.length ? ` ${Math.floor(i / DEFAULT_PODCAST_HOST_POOL.length) + 1}` : '';
      const custom = Array.isArray(customHosts) ? customHosts[i] : undefined;
      const validVoice =
        custom?.voiceName && ['Kore', 'Puck', 'Zephyr', 'Fenrir', 'Charon'].includes(custom.voiceName)
          ? custom.voiceName
          : preset.voiceName;
      const cleanName =
        typeof custom?.name === 'string' && custom.name.trim()
          ? custom.name.trim().slice(0, 32)
          : `${preset.name}${suffix}`;
      const cleanRole =
        typeof custom?.role === 'string' && custom.role.trim()
          ? custom.role.trim().slice(0, 48)
          : preset.role;
      hosts.push({
        id: `host_${i + 1}`,
        name: cleanName,
        role: cleanRole,
        voiceName: validVoice,
        pitch: clampPitch(typeof custom?.pitch === 'number' ? custom.pitch : preset.pitch),
        style: preset.style,
        color: custom?.color || preset.color
      });
    }
    return hosts;
  }

  function buildPodcastScriptPrompt(options = {}) {
    const hosts =
      Array.isArray(options.hosts) && options.hosts.length >= 2
        ? options.hosts
        : buildDefaultPodcastHosts(2);
    const rosterDesc = hosts.map((h, idx) => `${idx + 1}. ${h.name} (${h.role}) — ${h.style}`).join('\n');
    const turnTarget = Math.max(8, Math.min(20, hosts.length * 4));
    return [
      `Create an engaging, deeply informed NotebookLM-style podcast episode discussing the video "${options.videoTitle || 'Untitled Video'}".`,
      `Use ALL ${hosts.length} hosts below so every single host contributes distinct, balanced turns:`,
      rosterDesc,
      '',
      `Guidelines:`,
      `- Write ${turnTarget} natural spoken dialogue turns grounded strictly in the provided video summary.`,
      `- Keep each turn crisp (2–4 sentences), conversational, and reactive (hosts agree, build analogies, probe caveats, and reference timestamps like [MM:SS] naturally without reading brackets robotically).`,
      `- CRITICAL VOICE RULE: Hosts must NEVER announce or say their own name when starting a turn (NO "Alex:", "Alex here,", "This is Maya,", or "As Sam,"). Put speaker attribution ONLY in the JSON "speaker" field and write strictly the spoken script inside "text" (natural improvised reactions directly about the script content are encouraged).`,
      `- Include every host by exact first name in the "speaker" field: ${hosts.map((h) => h.name).join(', ')}.`,
      `- Return valid JSON only (no extra prose) matching this exact schema:`,
      `{"title":"Episode title","turns":[{"speaker":"${hosts[0].name}","text":"Spoken dialogue...","timestampSec":0}]}`,
      '',
      `VIDEO SUMMARY:`,
      `"""`,
      String(options.summaryText || '').slice(0, 12000),
      `"""`
    ].join('\n');
  }

  function buildPodcastInteractionPrompt(options = {}) {
    const hosts =
      Array.isArray(options.hosts) && options.hosts.length >= 2
        ? options.hosts
        : buildDefaultPodcastHosts(2);
    const recentCtx = (options.recentTurns || [])
      .slice(-5)
      .map((t) => `${t.speaker}: ${t.text}`)
      .join('\n');
    return [
      `You are hosting a live interactive NotebookLM-style podcast about "${options.videoTitle || 'Untitled Video'}".`,
      `Active Host Panel (${hosts.length} hosts):`,
      ...hosts.map((h) => `- ${h.name} (${h.role})`),
      '',
      `RECENT SHOW CONTEXT:`,
      recentCtx || '(Beginning of episode)',
      '',
      `LISTENER ${options.isVoice ? 'VOICE ' : ''}INTERRUPTION / QUESTION:`,
      `"${String(options.listenerQuery || '').trim()}"`,
      '',
      `Instructions:`,
      `- Respond immediately as 2 to ${Math.min(hosts.length, 3)} of the active hosts acknowledging the listener directly ("Great question from our listener…") and answering accurately using the video summary.`,
      `- CRITICAL VOICE RULE: Hosts must NEVER announce or say their own name when starting a turn (NO "Alex:", "This is Sam,", or "Maya here,"). Follow the script naturally with only brief improvised remarks directly related to the answer.`,
      `- Keep it natural, conversational, and concise (2–4 dialogue turns total).`,
      `- Return valid JSON only matching:`,
      `{"turns":[{"speaker":"${hosts[0].name}","text":"Spoken answer..."}]}`,
      '',
      `VIDEO SUMMARY:`,
      `"""`,
      String(options.summaryText || '').slice(0, 10000),
      `"""`
    ].join('\n');
  }

  function matchPodcastHost(speakerRaw, hosts, fallbackIdx) {
    const cleaned = String(speakerRaw || '').replace(/[\[\]:*]/g, '').trim().toLowerCase();
    if (cleaned) {
      const exact = hosts.find((h) => h.name.toLowerCase() === cleaned);
      if (exact) return exact;
      const partial = hosts.find(
        (h) => cleaned.includes(h.name.toLowerCase()) || h.name.toLowerCase().includes(cleaned)
      );
      if (partial) return partial;
    }
    const idx = typeof fallbackIdx === 'number' ? Math.abs(fallbackIdx) % hosts.length : 0;
    return hosts[idx] || hosts[0];
  }

  function extractTimestampSecFromText(text) {
    const m = /\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/.exec(String(text || ''));
    if (!m) return null;
    const parts = m.slice(1).filter((v) => v !== undefined).map(Number);
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return null;
  }

  function stripInlineMarkdown(text) {
    return String(text || '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
      .replace(/\[(?:(?:\d{1,2}):)?(?:\d{1,2}):(?:\d{2})\]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function extractSummaryKeyInsights(summaryText) {
    const formatted = formatMathSymbolsInText(String(summaryText || ''));
    const lines = formatted.split('\n');
    const insights = [];
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('## TL;DR') || line.startsWith('## Worth your time')) {
        continue;
      }
      const clean = stripInlineMarkdown(line.replace(/^[-*•]\s+/, '').replace(/^#{1,6}\s+/, '')).trim();
      if (clean.length < 18) continue;
      insights.push({
        text: clean,
        timestampSec: extractTimestampSecFromText(line)
      });
    }
    if (insights.length === 0 && formatted.trim()) {
      insights.push({ text: formatted.trim().slice(0, 260), timestampSec: 0 });
    }
    return insights;
  }
