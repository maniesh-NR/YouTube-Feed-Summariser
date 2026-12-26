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
      const hostNumMatch = /^host\s*#?\s*(\d+)$/i.exec(cleaned);
      if (hostNumMatch) {
        const idx = parseInt(hostNumMatch[1], 10) - 1;
        if (idx >= 0 && idx < hosts.length) return hosts[idx];
      }
    }
    return hosts[fallbackIdx % hosts.length];
  }

  function extractTimestampSecFromText(text) {
    const m = /\[((?:\d{1,2}:)?\d{1,2}:\d{2})\]/.exec(String(text || ''));
    if (!m) return null;
    const sec = parseTimestampToSeconds(m[1]);
    return Number.isFinite(sec) ? sec : null;
  }

  function escapeRegexLiteral(str) {
    return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function sanitizeSpokenTurnText(raw, hostNames) {
    let cleaned = formatMathSymbolsInText(String(raw || ''))
      .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
      .replace(/^\s*\[?\s*(?:\*{1,2})?[A-Za-z][A-Za-z0-9 _.-]{0,28}(?:\*{1,2})?\s*\]?\s*:\s*/, '')
      .replace(/\s+/g, ' ')
      .trim();

    const names = Array.isArray(hostNames)
      ? hostNames.map((n) => String(n || '').trim()).filter(Boolean)
      : [];
    const escapedNames = names.map(escapeRegexLiteral).filter(Boolean);
    if (escapedNames.length > 0) {
      const alt = escapedNames.join('|');
      const selfIntroRe = new RegExp(
        `^(?:(?:hey|hi|hello|okay|ok|well|so|yeah|yes|right),?\\s+)?(?:(?:this\\s+is|i['’]?m|it['’]?s|i\\s+am|speaking\\s+as)\\s+(?:${alt})|(?:${alt})\\s+(?:here|speaking))[,:;!—–\\-.\\s]+`,
        'i'
      );
      for (let pass = 0; pass < 2; pass++) {
        const next = cleaned.replace(selfIntroRe, '').trim();
        if (!next || next === cleaned) break;
        cleaned = next;
      }
      const repeatedLabelRe = new RegExp(`^\\s*\\[?(?:${alt})\\]?\\s*[:\\-—]+\\s*`, 'i');
      cleaned = cleaned.replace(repeatedLabelRe, '').trim();
    }

    return cleaned.replace(/\s+/g, ' ').trim();
  }

  function parsePodcastScriptResponse(rawText, hosts, options = {}) {
    const safeHosts =
      Array.isArray(hosts) && hosts.length >= 2 ? hosts : buildDefaultPodcastHosts(2);
    const hostNames = safeHosts.map((h) => h.name);
    const raw = String(rawText || '').trim();
    const defaultTitle = options.episodeTitle || 'Audio Deep Dive';

    if (!raw) {
      return { title: defaultTitle, turns: [] };
    }

    let jsonCandidate = raw;
    const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
    if (fenced) {
      jsonCandidate = fenced[1].trim();
    } else {
      const firstBrace = raw.indexOf('{');
      const lastBrace = raw.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        jsonCandidate = raw.slice(firstBrace, lastBrace + 1);
      }
    }

    try {
      const parsed = JSON.parse(jsonCandidate);
      const rawTurns = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.turns) ? parsed.turns : null;
      if (rawTurns && rawTurns.length > 0) {
        const turns = [];
        rawTurns.forEach((item, idx) => {
          const text = sanitizeSpokenTurnText(item?.text || item?.line || item?.content || '', hostNames);
          if (!text) return;
          const host = matchPodcastHost(item?.speaker || item?.host || '', safeHosts, idx);
          const tsSec =
            typeof item?.timestampSec === 'number' && Number.isFinite(item.timestampSec)
              ? Math.max(0, Math.floor(item.timestampSec))
              : extractTimestampSecFromText(item?.text || '');
          turns.push({
            id: `pod_turn_${idx + 1}_${Date.now().toString(36)}`,
            speaker: host.name,
            role: host.role,
            voiceName: host.voiceName,
            pitch: host.pitch,
            text,
            isResponse: Boolean(options.markAsResponse),
            timestampSec: tsSec
          });
        });
        if (turns.length > 0) {
          return {
            title: typeof parsed?.title === 'string' && parsed.title.trim() ? parsed.title.trim() : defaultTitle,
            turns
          };
        }
      }
    } catch (_) {}

    const turns = [];
    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      if (line.startsWith('{') || line.startsWith('}') || line.startsWith('```')) continue;
      const m = /^\[?([A-Za-z][A-Za-z0-9 _.-]{0,28})\]?\s*:\s*(.+)$/.exec(line.replace(/\*\*/g, ''));
      const rawSpeaker = m ? m[1] : '';
      const rawSpeech = m ? m[2] : line;
      const cleanSpeech = sanitizeSpokenTurnText(rawSpeech, hostNames);
      if (!cleanSpeech || cleanSpeech.length < 4) continue;
      const host = matchPodcastHost(rawSpeaker, safeHosts, turns.length);
      turns.push({
        id: `pod_turn_${turns.length + 1}`,
        speaker: host.name,
        role: host.role,
        voiceName: host.voiceName,
        pitch: host.pitch,
        text: cleanSpeech,
        isResponse: Boolean(options.markAsResponse),
        timestampSec: extractTimestampSecFromText(cleanSpeech)
      });
    }

    return { title: defaultTitle, turns };
  }

  function extractSummaryKeyInsights(summaryText) {
    const formatted = formatMathSymbolsInText(String(summaryText || ''))
      .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '');
    const lines = formatted.split('\n').map((l) => l.trim()).filter(Boolean);
    const insights = [];
    for (const line of lines) {
      if (/^#{1,6}\s*(?:TL;?DR|Key takeaways|Detailed summary|Concise summary|Notable details|Worth your time\??)$/i.test(line)) {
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

  function buildDeterministicPodcastEpisode(options = {}) {
    const hosts =
      Array.isArray(options.hosts) && options.hosts.length >= 2
        ? options.hosts
        : buildDefaultPodcastHosts(2);
    const title = (options.videoTitle || 'Video Deep Dive').trim();
    const insights = extractSummaryKeyInsights(options.summaryText);
    const turns = [];

    const introHost = hosts[0];
    turns.push({
      id: 'pod_turn_1',
      speaker: introHost.name,
      role: introHost.role,
      voiceName: introHost.voiceName,
      pitch: introHost.pitch,
      text: `Welcome back to Deep Dive Studio! Today our panel is breaking down "${title}". ${insights[0] ? insights[0].text : 'Let us unpack the core thesis right away.'}`,
      timestampSec: insights[0]?.timestampSec ?? 0
    });

    const maxDiscussionTurns = Math.max(hosts.length + 1, insights.length);
    for (let i = 1; i < maxDiscussionTurns; i++) {
      const host = hosts[i % hosts.length];
      const insight = insights[i % Math.max(1, insights.length)];
      let spoken = '';
      if (i === 1) {
        spoken = `From the ${host.role.toLowerCase()} lens, the standout point here is: ${insight?.text || title}.`;
      } else if (i % hosts.length === 2) {
        spoken = `Hold on — let us stress-test that claim. Specifically, the video notes: ${insight?.text || 'every benchmark still depends on real-world constraints.'}`;
      } else if (i % hosts.length === 3) {
        spoken = `Practically speaking, look closely at how this lands in day-to-day workflows: ${insight?.text || 'execution efficiency is the real differentiator.'}`;
      } else {
        spoken = `Building on that point, another critical detail from the summary is: ${insight?.text || 'this shifts long-term expectations.'}`;
      }
      turns.push({
        id: `pod_turn_${turns.length + 1}`,
        speaker: host.name,
        role: host.role,
        voiceName: host.voiceName,
        pitch: host.pitch,
        text: spoken,
        timestampSec: insight?.timestampSec ?? null
      });
    }

    const wrapHost = hosts[hosts.length - 1];
    turns.push({
      id: `pod_turn_${turns.length + 1}`,
      speaker: wrapHost.name,
      role: wrapHost.role,
      voiceName: wrapHost.voiceName,
      pitch: wrapHost.pitch,
      text: 'That wraps our full breakdown — jump in anytime with a text or voice question if you want us to zoom into any point!',
      timestampSec: null
    });

    return {
      title: `Podcast: ${title}`,
      hostCount: hosts.length,
      hosts,
      turns,
      createdAt: Date.now(),
      isComplete: true,
      generatedParts: 1,
      totalParts: 1
    };
  }

  function splitSummaryIntoPodcastSections(summaryText, maxBatchChars = 1400) {
    const clean = String(summaryText || '')
      .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
      .trim();
    if (!clean) return [''];
    const cap = Math.max(500, Math.floor(maxBatchChars || 1400));
    if (clean.length <= cap) return [clean];

    const blocks = clean
      .split(/(?=\n#{1,4}\s+)/)
      .map((b) => b.trim())
      .filter(Boolean);

    const chunks = [];
    let buf = '';

    const pushOversizedBlock = (block) => {
      const lines = block.split('\n');
      for (const line of lines) {
        const addition = buf ? `${buf}\n${line}` : line;
        if (addition.length > cap && buf) {
          chunks.push(buf.trim());
          buf = line;
        } else {
          buf = addition;
        }
      }
    };

    for (const block of blocks) {
      if (block.length > cap) {
        if (buf) {
          chunks.push(buf.trim());
          buf = '';
        }
        pushOversizedBlock(block);
      } else if (!buf) {
        buf = block;
      } else if (buf.length + 2 + block.length <= cap) {
        buf = `${buf}\n\n${block}`;
      } else {
        chunks.push(buf.trim());
        buf = block;
      }
    }
    if (buf.trim()) chunks.push(buf.trim());

    if (chunks.length > 1 && chunks[chunks.length - 1].length < Math.floor(cap * 0.28)) {
      const last = chunks.pop();
      chunks[chunks.length - 1] = `${chunks[chunks.length - 1]}\n\n${last}`.trim();
    }
    return chunks.length > 0 ? chunks : [clean];
  }

  function buildPodcastScriptPartPrompt(options = {}) {
    const hosts =
      Array.isArray(options.hosts) && options.hosts.length >= 2
        ? options.hosts
        : buildDefaultPodcastHosts(2);
    const partIdx = Math.max(0, Math.floor(options.partIndex || 0));
    const totalParts = Math.max(1, Math.floor(options.totalParts || 1));
    if (totalParts === 1) {
      return buildPodcastScriptPrompt({
        videoTitle: options.videoTitle,
        summaryText: options.sectionText,
        hosts
      });
    }
    if (partIdx === 0) {
      const rosterDesc = hosts.map((h, idx) => `${idx + 1}. ${h.name} (${h.role}) — ${h.style}`).join('\n');
      const turnTarget = Math.max(6, Math.min(12, hosts.length * 3));
      return [
        `Create PART 1 of ${totalParts} of an engaging NotebookLM-style podcast episode discussing "${options.videoTitle || 'Untitled Video'}".`,
        `This Part 1 must thoroughly cover EVERY detail in SECTION 1 below (later parts will cover later sections seamlessly, so do NOT wrap up the episode yet).`,
        `Host Panel:`,
        rosterDesc,
        '',
        `Guidelines:`,
        `- Write ${turnTarget} natural spoken dialogue turns covering every fact, caveat, example, and [MM:SS] timestamp in Section 1.`,
        `- End naturally transitioning toward the next part of the video rather than signing off.`,
        `- CRITICAL VOICE RULE: Hosts must NEVER say or announce their own names at the start of a turn (NO "Alex:", "Alex here,", "This is Maya,", etc.). Only follow the spoken script (brief natural improvised reactions tied directly to the content are great).`,
        `- Put exact host first names ONLY in JSON "speaker": ${hosts.map((h) => h.name).join(', ')}.`,
        `- Return valid JSON only:`,
        `{"title":"Episode title","turns":[{"speaker":"${hosts[0].name}","text":"Spoken dialogue...","timestampSec":0}]}`,
        '',
        `SECTION 1 OF ${totalParts}:`,
        `"""`,
        String(options.sectionText || ''),
        `"""`
      ].join('\n');
    }
    return buildPodcastContinuationPrompt(options);
  }

  function buildPodcastContinuationPrompt(options = {}) {
    const hosts =
      Array.isArray(options.hosts) && options.hosts.length >= 2
        ? options.hosts
        : buildDefaultPodcastHosts(2);
    const partIdx = Math.max(1, Math.floor(options.partIndex || 1));
    const totalParts = Math.max(partIdx + 1, Math.floor(options.totalParts || 2));
    const isFinal = partIdx >= totalParts - 1;
    const recentCtx = (options.previousTurns || [])
      .slice(-4)
      .map((t) => `${t.speaker}: ${t.text}`)
      .join('\n');
    const turnTarget = Math.max(6, Math.min(12, hosts.length * 3));

    return [
      `Continue the live NotebookLM-style podcast about "${options.videoTitle || 'Untitled Video'}" with PART ${partIdx + 1} of ${totalParts}.`,
      `Pick up seamlessly after the preceding conversation without re-introducing the show or hosts.`,
      `Host Panel: ${hosts.map((h) => `${h.name} (${h.role})`).join(', ')}`,
      '',
      `RECENT TURNS JUST SPOKEN:`,
      recentCtx || '(Continuing live discussion)',
      '',
      `Guidelines:`,
      `- Write ${turnTarget} natural spoken dialogue turns covering EVERY insight, datum, nuance, and [MM:SS] timestamp in SECTION ${partIdx + 1} below.`,
      isFinal
        ? `- Because this is the final section, conclude cleanly in the last turn inviting listener questions.`
        : `- Keep momentum flowing smoothly toward the next section without closing the episode.`,
      `- CRITICAL VOICE RULE: Hosts must NEVER announce or say their own names when starting a turn (NO "Alex:", "This is Sam,", or "Maya here,"). Stick to natural spoken dialogue strictly related to the script.`,
      `- Return valid JSON only matching:`,
      `{"turns":[{"speaker":"${hosts[partIdx % hosts.length].name}","text":"Spoken continuation...","timestampSec":0}]}`,
      '',
      `SECTION ${partIdx + 1} OF ${totalParts}:`,
      `"""`,
      String(options.sectionText || ''),
      `"""`
    ].join('\n');
  }

  function buildDeterministicPodcastEpisodePart(options = {}) {
    const hosts =
      Array.isArray(options.hosts) && options.hosts.length >= 2
        ? options.hosts
        : buildDefaultPodcastHosts(2);
    const partIdx = Math.max(0, Math.floor(options.partIndex || 0));
    const totalParts = Math.max(1, Math.floor(options.totalParts || 1));
    const isFirst = partIdx === 0;
    const isFinal = partIdx >= totalParts - 1;
    const title = (options.videoTitle || 'Video Deep Dive').trim();
    const insights = extractSummaryKeyInsights(options.sectionText);
    const turns = [];
    const baseSeq = Math.max(1, Math.floor(options.startTurnNumber || 1));

    if (isFirst) {
      const introHost = hosts[0];
      turns.push({
        id: `pod_turn_${baseSeq}`,
        speaker: introHost.name,
        role: introHost.role,
        voiceName: introHost.voiceName,
        pitch: introHost.pitch,
        text: `Welcome back! Today we are breaking down "${title}". ${insights[0] ? insights[0].text : 'Let us unpack the core thesis right away.'}`,
        timestampSec: insights[0]?.timestampSec ?? 0
      });
    }

    const startOffset = isFirst ? 1 : 0;
    for (let i = startOffset; i < insights.length; i++) {
      const ins = insights[i];
      const host = hosts[(partIdx + i) % hosts.length];
      const mod = (partIdx + i) % 4;
      let spoken = '';
      if (mod === 1) {
        spoken = `Digging deeper into that section: ${ins.text}`;
      } else if (mod === 2) {
        spoken = `Worth stress-testing that claim carefully — specifically, the video details that ${ins.text}`;
      } else if (mod === 3) {
        spoken = `In practical terms, notice what happens next: ${ins.text}`;
      } else {
        spoken = `Another key detail from this part of the video: ${ins.text}`;
      }
      turns.push({
        id: `pod_turn_${baseSeq + turns.length}`,
        speaker: host.name,
        role: host.role,
        voiceName: host.voiceName,
        pitch: host.pitch,
        text: spoken,
        timestampSec: ins.timestampSec ?? null
      });
    }

    if (turns.length === 0) {
      const host = hosts[partIdx % hosts.length];
      turns.push({
        id: `pod_turn_${baseSeq}`,
        speaker: host.name,
        role: host.role,
        voiceName: host.voiceName,
        pitch: host.pitch,
        text: `Continuing through "${title}", this section adds important supporting context to the overall breakdown.`,
        timestampSec: null
      });
    }

    if (isFinal) {
      const wrapHost = hosts[hosts.length - 1];
      turns.push({
        id: `pod_turn_${baseSeq + turns.length}`,
        speaker: wrapHost.name,
        role: wrapHost.role,
        voiceName: wrapHost.voiceName,
        pitch: wrapHost.pitch,
        text: `That brings together every part of our breakdown — jump in anytime with a text or voice question if you want to explore any detail further!`,
        timestampSec: null
      });
    }

    return {
      title: `Podcast: ${title}`,
      turns
    };
  }

  function appendPodcastEpisodeTurns(episode, newTurns, meta = {}) {
    const existing = Array.isArray(episode?.turns) ? episode.turns : [];
    const hostNames = (episode?.hosts || []).map((h) => h.name);
    const startLen = existing.length;
    const sanitizedAdditions = (Array.isArray(newTurns) ? newTurns : [])
      .map((t, idx) => ({
        ...t,
        id: t?.id && !existing.some((e) => e.id === t.id)
          ? t.id
          : `pod_turn_${startLen + idx + 1}_${Date.now().toString(36)}`,
        text: sanitizeSpokenTurnText(t?.text || '', hostNames)
      }))
      .filter((t) => Boolean(t.text));

    const generatedParts =
      typeof meta.generatedParts === 'number'
        ? meta.generatedParts
        : (episode.generatedParts ?? 1);
    const totalParts =
      typeof meta.totalParts === 'number'
        ? meta.totalParts
        : (episode.totalParts ?? generatedParts);
    const isComplete =
      typeof meta.isComplete === 'boolean'
        ? meta.isComplete
        : generatedParts >= totalParts;

    return {
      ...episode,
      turns: [...existing, ...sanitizedAdditions],
      generatedParts,
      totalParts,
      isComplete
    };
  }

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
      activeVersionIndex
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
      activeVersionIndex: nextIdx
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
      activeVersionIndex: nextIdx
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

  // --- STORAGE & PERSISTENCE HELPERS ---
  function getStoredKeys() {
    let keys = GM_getValue('keys', null);
    if (!Array.isArray(keys)) {
      const legacy = GM_getValue('gemini_api_key', null);
      if (legacy && typeof legacy === 'string' && legacy.trim()) {
        keys = [{ id: 'k_' + Math.random().toString(36).slice(2, 8), name: 'Default', key: legacy.trim() }];
        safeGmSet('keys', keys);
        safeGmDelete('gemini_api_key');
      } else {
        keys = [];
      }
    }
    return keys;
  }

  function saveStoredKeys(keys) {
    safeGmSet('keys', keys);
  }

  function getGlobalOpts() {
    const merged = Object.assign({}, DEFAULT_OPTS, GM_getValue('opts', {}));
    merged.autoFactCheck = normalizeAutoFactCheckSetting(merged.autoFactCheck);
    return merged;
  }

  function saveGlobalOpts(opts) {
    safeGmSet('opts', Object.assign({}, DEFAULT_OPTS, opts || {}, {
      autoFactCheck: normalizeAutoFactCheckSetting(opts?.autoFactCheck)
    }), { retryWithEviction: false });
  }

  function getAutoStart() {
    return Boolean(GM_getValue('autoStart', false));
  }

  function setAutoStart(val) {
    safeGmSet('autoStart', Boolean(val), { retryWithEviction: false });
  }

  function getLastModel() {
    return GM_getValue('lastModel', CONFIG.defaultModel);
  }

  function setLastModel(m) {
    safeGmSet('lastModel', m, { retryWithEviction: false });
  }

  function getLastKeyId() {
    return GM_getValue('lastKeyId', '');
  }

  function setLastKeyId(id) {
    safeGmSet('lastKeyId', id, { retryWithEviction: false });
  }

  function getLastSource() {
    return GM_getValue('lastSource', 'video');
  }

  function setLastSource(s) {
    safeGmSet('lastSource', s, { retryWithEviction: false });
  }

  function getCustomModels() {
    return GM_getValue('customModels', []);
  }

  function addCustomModel(id) {
    const clean = String(id || '').trim();
    if (!clean) return;
    const list = getCustomModels();
    if (!list.includes(clean)) {
      list.push(clean);
      safeGmSet('customModels', list, { retryWithEviction: false });
    }
  }

  function removeCustomModel(id) {
    const list = getCustomModels().filter((m) => m !== id);
    safeGmSet('customModels', list, { retryWithEviction: false });
    return list;
  }

  function normalizeOutputLanguage(val) {
    const clean = String(val || '').replace(/[\r\n<>]/g, '').trim();
    return clean ? clean.slice(0, 48) : 'English';
  }

  function getOutputLanguage() {
    return normalizeOutputLanguage(GM_getValue('output_language', CONFIG.outputLanguage || 'English'));
  }

  function setOutputLanguage(lang) {
    const norm = normalizeOutputLanguage(lang);
    safeGmSet('output_language', norm, { retryWithEviction: false });
    CONFIG.outputLanguage = norm;
    return norm;
  }

  function getLastTtsVoice() {
    return GM_getValue('lastTtsVoice', CONFIG.defaultTtsVoice);
  }

  function setLastTtsVoice(v) {
    safeGmSet('lastTtsVoice', v, { retryWithEviction: false });
  }

  function getLastTtsVolume() {
    const val = GM_getValue('lastTtsVolume', 1.0);
    return typeof val === 'number' && !isNaN(val) ? Math.max(0, Math.min(1, val)) : 1.0;
  }

  function setLastTtsVolume(v) {
    const vol = typeof v === 'number' && !isNaN(v) ? Math.max(0, Math.min(1, v)) : 1.0;
    safeGmSet('lastTtsVolume', vol, { retryWithEviction: false });
  }

  function getLastTtsRate() {
    const val = GM_getValue('lastTtsRate', 1.0);
    return typeof val === 'number' && !isNaN(val) ? Math.max(0.5, Math.min(2.0, val)) : 1.0;
  }

  function setLastTtsRate(r) {
    const rate = typeof r === 'number' && !isNaN(r) ? Math.max(0.5, Math.min(2.0, r)) : 1.0;
    safeGmSet('lastTtsRate', rate, { retryWithEviction: false });
  }

  function clampPitch(val) {
    const num = typeof val === 'number' ? val : parseFloat(val);
    if (!isFinite(num)) return 1.0;
    return Math.max(0.5, Math.min(2.0, Math.round(num * 100) / 100));
  }

  function getLastTtsPitch() {
    const val = GM_getValue('lastTtsPitch', CONFIG.defaultTtsPitch || 1.0);
    return clampPitch(val);
  }

  function setLastTtsPitch(p) {
    const pitch = clampPitch(p);
    safeGmSet('lastTtsPitch', pitch, { retryWithEviction: false });
  }

  function computeWaveformAmplitudes(options) {
    const barCount = Math.max(4, options?.barCount || 12);
    const volume = options?.volume !== undefined ? Math.max(0, Math.min(1, options.volume)) : 1.0;
    const pitch = options?.pitch !== undefined ? clampPitch(options.pitch) : 1.0;
    const rate = options?.rate !== undefined ? Math.max(0.25, Math.min(3, options.rate)) : 1.0;
    const t = (options?.timestamp !== undefined ? options.timestamp : Date.now()) / 1000;
    const pulse = Math.max(0, Math.min(1, options?.boundaryPulse || 0));

    if (!options?.isPlaying || volume === 0) {
      return new Array(barCount).fill(0.08);
    }

    const bars = [];
    const baseFreq = 3.2 * rate;

    for (let i = 0; i < barCount; i++) {
      const normIdx = i / (barCount - 1);
      const formantCenter = 0.35 * Math.sqrt(pitch);
      const formantWidth = 0.28;
      const formantDist = Math.abs(normIdx - formantCenter);
      const formantWeight = Math.exp(-Math.pow(formantDist / formantWidth, 2));

      const harmonic1 = Math.sin(t * baseFreq * 2.1 + i * 0.8) * 0.5 + 0.5;
      const harmonic2 = Math.sin(t * baseFreq * 4.3 - i * 1.2) * 0.3 + 0.3;
      const harmonic3 = Math.cos(t * baseFreq * 1.1 + i * 0.4) * 0.2 + 0.2;
      const attackBoost = pulse * (0.3 + 0.7 * Math.sin(i * 0.5));

      let amp = (formantWeight * 0.5 + 0.25) * (harmonic1 * 0.45 + harmonic2 * 0.35 + harmonic3 * 0.2) + attackBoost;
      amp = Math.max(0.08, Math.min(1.0, amp * volume));
      bars.push(Math.round(amp * 100) / 100);
    }
    return bars;
  }

  function getLastReadabilityTheme() {
    return GM_getValue('lastReadabilityTheme', CONFIG.defaultReadabilityTheme || 'system');
  }

  function setLastReadabilityTheme(theme) {
    safeGmSet('lastReadabilityTheme', theme, { retryWithEviction: false });
  }

  function detectYouTubeTheme(doc) {
    const targetDoc = doc || (typeof document !== 'undefined' ? document : null);
    if (!targetDoc) return 'dark';

    const docEl = targetDoc.documentElement;
    if (docEl) {
      if (typeof docEl.hasAttribute === 'function' && docEl.hasAttribute('dark')) return 'dark';
      if (typeof docEl.getAttribute === 'function') {
        const darkAttr = docEl.getAttribute('dark');
        if (darkAttr !== null && darkAttr !== 'false') return 'dark';
        const themeAttr = docEl.getAttribute('theme');
        if (themeAttr === 'dark') return 'dark';
      }
      if (docEl.classList && docEl.classList.contains && (docEl.classList.contains('dark') || docEl.classList.contains('yt-dark'))) {
        return 'dark';
      }
    }

    if (typeof targetDoc.querySelector === 'function') {
      if (targetDoc.querySelector('html[dark]')) return 'dark';
      if (targetDoc.querySelector('ytd-app[dark]')) return 'dark';
      const ytdApp = targetDoc.querySelector('ytd-app');
      if (ytdApp && typeof ytdApp.hasAttribute === 'function' && ytdApp.hasAttribute('dark')) return 'dark';
      if (targetDoc.body && typeof targetDoc.body.hasAttribute === 'function' && targetDoc.body.hasAttribute('dark')) return 'dark';
    }

    return 'light';
  }

  function getLastSyncYouTubeTheme() {
    return Boolean(GM_getValue('sync_yt_theme', true));
  }

  function setLastSyncYouTubeTheme(val) {
    safeGmSet('sync_yt_theme', Boolean(val), { retryWithEviction: false });
  }

  function normalizeAppThemeMode(val) {
    const normalized = String(val || '').trim().toLowerCase();
    if (normalized === 'light' || normalized === 'dark' || normalized === 'system') {
      return normalized;
    }
    return 'system';
  }

  function resolveEffectiveAppTheme(mode, systemPrefersDark) {
    const m = normalizeAppThemeMode(mode);
    if (m === 'light') return 'light';
    if (m === 'dark') return 'dark';
    return systemPrefersDark ? 'dark' : 'light';
  }

  function getSystemPrefersDark() {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return Boolean(window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
    return true;
  }

  const DEFAULT_UI_FORMATTING_PREFS = {
    fontFamily: 'system',
    fontSizePx: 14,
    density: 'comfortable'
  };

  const DEFAULT_GENERATED_TEXT_PREFS = {
    fontFamily: 'sans',
    fontSizePx: 14,
    lineHeight: 1.6,
    paragraphSpacing: 'normal',
    richFormatting: true
  };

  function normalizeUiFormattingPrefs(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const fontFamily = ['system', 'dm-sans', 'serif', 'mono'].includes(src.fontFamily)
      ? src.fontFamily
      : DEFAULT_UI_FORMATTING_PREFS.fontFamily;
    const rawSize = Number(src.fontSizePx);
    const fontSizePx = Number.isFinite(rawSize)
      ? Math.max(11, Math.min(18, Math.round(rawSize)))
      : DEFAULT_UI_FORMATTING_PREFS.fontSizePx;
    const density = ['compact', 'comfortable', 'relaxed'].includes(src.density)
      ? src.density
      : DEFAULT_UI_FORMATTING_PREFS.density;
    return { fontFamily, fontSizePx, density };
  }

  function normalizeGeneratedTextPrefs(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const fontFamily = ['sans', 'serif', 'mono'].includes(src.fontFamily)
      ? src.fontFamily
      : DEFAULT_GENERATED_TEXT_PREFS.fontFamily;
    const rawSize = Number(src.fontSizePx);
    const fontSizePx = Number.isFinite(rawSize)
      ? Math.max(12, Math.min(22, Math.round(rawSize)))
      : DEFAULT_GENERATED_TEXT_PREFS.fontSizePx;
    const rawLh = Number(src.lineHeight);
    const lineHeight = Number.isFinite(rawLh)
      ? Math.max(1.3, Math.min(2.0, Math.round(rawLh * 100) / 100))
      : DEFAULT_GENERATED_TEXT_PREFS.lineHeight;
    const paragraphSpacing = ['compact', 'normal', 'relaxed'].includes(src.paragraphSpacing)
      ? src.paragraphSpacing
      : DEFAULT_GENERATED_TEXT_PREFS.paragraphSpacing;
    const richFormatting = src.richFormatting === false || src.richFormatting === 'false'
      ? false
      : DEFAULT_GENERATED_TEXT_PREFS.richFormatting;
    return { fontFamily, fontSizePx, lineHeight, paragraphSpacing, richFormatting };
  }

  function resolveFormattingCssVars(uiRaw, genRaw) {
    const ui = normalizeUiFormattingPrefs(uiRaw);
    const gen = normalizeGeneratedTextPrefs(genRaw);
    const uiFontMap = {
      system: '"DM Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      'dm-sans': '"DM Sans", "Plus Jakarta Sans", system-ui, sans-serif',
      serif: '"Georgia", "Source Serif 4", Cambria, "Times New Roman", serif',
      mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
    };
    const genFontMap = {
      sans: '"DM Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      serif: '"Georgia", "Source Serif 4", Cambria, "Times New Roman", serif',
      mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
    };
    const densityPadMap = { compact: '8px', comfortable: '12px', relaxed: '16px' };
    const paraGapMap = { compact: '6px', normal: '11px', relaxed: '18px' };
    return {
      ui,
      gen,
      vars: {
        '--yt-ui-font': uiFontMap[ui.fontFamily],
        '--yt-ui-font-size': `${ui.fontSizePx}px`,
        '--yt-ui-density-pad': densityPadMap[ui.density],
        '--yt-gen-font': genFontMap[gen.fontFamily],
        '--yt-gen-font-size': `${gen.fontSizePx}px`,
        '--yt-gen-line-height': String(gen.lineHeight),
        '--yt-gen-para-gap': paraGapMap[gen.paragraphSpacing]
      }
    };
  }

  function getUiFormattingPrefs() {
    return normalizeUiFormattingPrefs(GM_getValue('ui_formatting_prefs', DEFAULT_UI_FORMATTING_PREFS));
  }

  function setUiFormattingPrefs(partialOrFull) {
    const merged = normalizeUiFormattingPrefs({ ...getUiFormattingPrefs(), ...(partialOrFull || {}) });
    safeGmSet('ui_formatting_prefs', merged, { retryWithEviction: false });
    applyShadowAppTheme();
    return merged;
  }

  function getGeneratedTextPrefs() {
    return normalizeGeneratedTextPrefs(GM_getValue('gen_formatting_prefs', DEFAULT_GENERATED_TEXT_PREFS));
  }

  function setGeneratedTextPrefs(partialOrFull) {
    const prev = getGeneratedTextPrefs();
    const merged = normalizeGeneratedTextPrefs({ ...prev, ...(partialOrFull || {}) });
    safeGmSet('gen_formatting_prefs', merged, { retryWithEviction: false });
    applyShadowAppTheme();
    if (prev.richFormatting !== merged.richFormatting) {
      for (const win of getOpenWindows()) {
        win.renderBody();
      }
    }
    return merged;
  }

  function resetFormattingPrefs() {
    safeGmSet('ui_formatting_prefs', { ...DEFAULT_UI_FORMATTING_PREFS }, { retryWithEviction: false });
    safeGmSet('gen_formatting_prefs', { ...DEFAULT_GENERATED_TEXT_PREFS }, { retryWithEviction: false });
    applyShadowAppTheme();
    for (const win of getOpenWindows()) {
      win.renderBody();
    }
  }

  function buildFollowUpModelCandidates(options) {
    const opts = options || {};
    const isTextEligible = (m) => {
      const lower = String(m || '').trim().toLowerCase();
      if (!lower) return false;
      return !/(?:transcribe|translate|tts|image|nano-banana|embed|aqa|imagen|veo|audio|live|robotics|computer-use|deep-research|learnlm|decision-)/.test(lower);
    };

    const ladder = Array.isArray(opts.fallbackLadder) ? opts.fallbackLadder : [];
    const selected = String(opts.selectedModel || '').trim();
    const isAskSelected = selected.toLowerCase().includes('ask');

    const ordered = [];
    const pushUnique = (model) => {
      const clean = String(model || '').trim();
      if (clean && !ordered.includes(clean)) {
        ordered.push(clean);
      }
    };

    if (selected && (isAskSelected || isTextEligible(selected))) {
      pushUnique(selected);
    }

    let startIdx = 0;
    if (selected && !isAskSelected) {
      const idx = ladder.indexOf(selected);
      startIdx = idx !== -1 ? idx + 1 : 0;
    }

    for (let i = startIdx; i < ladder.length; i++) {
      const candidate = String(ladder[i] || '').trim();
      if (candidate && isTextEligible(candidate)) {
        pushUnique(candidate);
      }
    }

    if (ordered.length <= 1 && ladder.length > 0) {
      for (let i = 0; i < ladder.length; i++) {
        const candidate = String(ladder[i] || '').trim();
        if (candidate && isTextEligible(candidate)) {
          pushUnique(candidate);
        }
      }
    }

    const avail = Array.isArray(opts.availableModels)
      ? opts.availableModels.map((m) => String(m || '').trim()).filter(Boolean)
      : [];
    if (avail.length === 0) {
      return ordered;
    }

    const availSet = new Set(avail);
    const filtered = [];
    for (const candidate of ordered) {
      if (candidate.toLowerCase().includes('ask')) {
        filtered.push(candidate);
        continue;
      }
      if (availSet.has(candidate)) {
        if (!filtered.includes(candidate)) filtered.push(candidate);
      } else if (availSet.has(candidate + '-preview')) {
        if (!filtered.includes(candidate + '-preview')) filtered.push(candidate + '-preview');
      } else if (candidate === selected && !filtered.includes(candidate)) {
        filtered.push(candidate);
      }
    }
    if (filtered.length <= 1 && ladder.length > 0) {
      for (const candidate of ladder) {
        if (!candidate || !isTextEligible(candidate)) continue;
        if (availSet.has(candidate) && !filtered.includes(candidate)) {
          filtered.push(candidate);
        } else if (availSet.has(candidate + '-preview') && !filtered.includes(candidate + '-preview')) {
          filtered.push(candidate + '-preview');
        }
      }
    }
    return filtered.length > 0 ? filtered : ordered;
  }

  const PASTEL_ACCENT_PRESETS = [
    { id: 'powder-blue', name: 'Powder Blue', hex: '#93C5FD' },
    { id: 'periwinkle', name: 'Periwinkle', hex: '#A5B4FC' },
    { id: 'soft-lavender', name: 'Soft Lavender', hex: '#C4B5FD' },
    { id: 'orchid-pink', name: 'Orchid Pink', hex: '#F0ABFC' },
    { id: 'blush-rose', name: 'Blush Rose', hex: '#FDA4AF' },
    { id: 'warm-peach', name: 'Warm Peach', hex: '#FDBA74' },
    { id: 'buttercream', name: 'Buttercream', hex: '#FDE047' },
    { id: 'mint-sage', name: 'Mint Sage', hex: '#86EFAC' },
    { id: 'seafoam', name: 'Seafoam', hex: '#6EE7B7' },
    { id: 'ice-aqua', name: 'Ice Aqua', hex: '#67E8F9' },
    { id: 'sky-mist', name: 'Sky Mist', hex: '#7DD3FC' },
    { id: 'dusty-lilac', name: 'Dusty Lilac', hex: '#D8B4FE' }
  ];

  const ACCENT_CSS_VAR_KEYS = [
    '--md-sys-color-primary',
    '--md-sys-color-on-primary',
    '--md-sys-color-primary-container',
    '--md-sys-color-on-primary-container',
    '--md-sys-color-secondary-container',
    '--md-sys-color-on-secondary-container',
    '--yt-spec-call-to-action',
    '--yt-spec-10-percent-layer',
    '--yt-accent-tint',
    '--yt-accent-tint-strong',
    '--yt-accent-border',
    '--yt-accent-border-strong'
  ];

  function normalizeContinueAudioOnMinimize(val) {
    if (val === false || val === 0) return false;
    if (typeof val === 'string') {
      const s = val.trim().toLowerCase();
      if (s === 'false' || s === '0' || s === 'off' || s === 'no') return false;
    }
    return true;
  }

  function shouldStopPlaybackOnMinimize(continueAudioOnMinimize, skipCommit = false) {
    if (skipCommit) return true;
    return !normalizeContinueAudioOnMinimize(continueAudioOnMinimize);
  }

  function normalizeAccentColorHex(raw) {
    const s = String(raw || '').trim();
    if (!s || s.toLowerCase() === 'default') return '';
    const m6 = /^#?([0-9a-f]{6})$/i.exec(s);
    if (m6) return `#${m6[1].toUpperCase()}`;
    const m3 = /^#?([0-9a-f]{3})$/i.exec(s);
    if (m3) {
      const [r, g, b] = m3[1].split('');
      return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
    }
    return '';
  }

  function hexToRgb(hex) {
    const clean = normalizeAccentColorHex(hex);
    if (!clean) return null;
    const n = parseInt(clean.slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgbToHex(r, g, b) {
    const clampByte = (v) => Math.max(0, Math.min(255, Math.round(v)));
    return (
      '#' +
      [clampByte(r), clampByte(g), clampByte(b)]
        .map((v) => v.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase()
    );
  }

  function rgbToHsl(r, g, b) {
    const rn = Math.max(0, Math.min(255, r)) / 255;
    const gn = Math.max(0, Math.min(255, g)) / 255;
    const bn = Math.max(0, Math.min(255, b)) / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    if (max === min) return { h: 0, s: 0, l: Math.round(l * 100) };
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h = 0;
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    return {
      h: Math.round((h / 6) * 360) % 360,
      s: Math.round(s * 100),
      l: Math.round(l * 100)
    };
  }

  function hslToHex(h, s, l) {
    const hue = (((Number(h) || 0) % 360) + 360) % 360;
    const sat = Math.max(0, Math.min(100, Number(s) || 0)) / 100;
    const lit = Math.max(0, Math.min(100, Number(l) || 0)) / 100;
    const a = sat * Math.min(lit, 1 - lit);
    const f = (n) => {
      const k = (n + hue / 30) % 12;
      const color = lit - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      return Math.round(255 * color);
    };
    return rgbToHex(f(0), f(8), f(4));
  }

  function getRelativeLuminance(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) return 0;
    const linear = [rgb.r, rgb.g, rgb.b].map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  }

  function getContrastRatio(hexA, hexB) {
    const l1 = getRelativeLuminance(hexA);
    const l2 = getRelativeLuminance(hexB);
    const bright = Math.max(l1, l2);
    const dark = Math.min(l1, l2);
    return (bright + 0.05) / (dark + 0.05);
  }

  function colorWheelPointToHex(nx, ny, lightness = 76) {
    const x = Number.isFinite(nx) ? nx : 0;
    const y = Number.isFinite(ny) ? ny : 0;
    const radius = Math.min(1, Math.hypot(x, y));
    const deg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
    const sat = Math.round(radius * 100);
    const lit = Math.max(40, Math.min(92, lightness));
    return hslToHex(deg, sat, lit);
  }

  function hexToColorWheelPoint(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) return { nx: 0, ny: 0 };
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    const r = Math.max(0, Math.min(1, hsl.s / 100));
    const rad = (hsl.h * Math.PI) / 180;
    return {
      nx: Number((r * Math.cos(rad)).toFixed(4)),
      ny: Number((r * Math.sin(rad)).toFixed(4))
    };
  }

  function resolveMaterialAccentPalette(accentHex, effectiveTheme) {
    const seedHex = normalizeAccentColorHex(accentHex);
    if (!seedHex) return null;
    const rgb = hexToRgb(seedHex);
    if (!rgb) return null;
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    const isLight = effectiveTheme === 'light';

    let primary = seedHex;
    let onPrimary = '#FFFFFF';
    let primaryContainer = seedHex;
    let onPrimaryContainer = '#0F172A';
    let secondaryContainer = seedHex;
    let onSecondaryContainer = '#0F172A';

    if (isLight) {
      const sat = Math.min(90, Math.max(hsl.s < 8 ? 0 : 48, hsl.s));
      let lit = 40;
      primary = hslToHex(hsl.h, sat, lit);
      while (
        lit > 16 &&
        (getContrastRatio(primary, '#FFFFFF') < 4.7 || getContrastRatio(primary, '#F3F3FA') < 4.55)
      ) {
        lit -= 2;
        primary = hslToHex(hsl.h, sat, lit);
      }
      onPrimary = getContrastRatio(primary, '#FFFFFF') >= getContrastRatio(primary, '#111318') ? '#FFFFFF' : '#111318';

      primaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 10 : Math.min(92, Math.max(58, hsl.s)), 89);
      onPrimaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 10 : Math.min(85, Math.max(48, hsl.s)), 15);
      if (getContrastRatio(onPrimaryContainer, primaryContainer) < 7.0) {
        onPrimaryContainer = '#0F172A';
      }

      secondaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 8 : Math.min(58, Math.max(28, hsl.s * 0.65)), 90);
      onSecondaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 10 : Math.min(68, Math.max(36, hsl.s * 0.6)), 18);
      if (getContrastRatio(onSecondaryContainer, secondaryContainer) < 6.5) {
        onSecondaryContainer = '#111318';
      }
    } else {
      const sat = hsl.s < 8 ? 8 : Math.min(92, Math.max(52, hsl.s));
      let lit = Math.max(72, Math.min(86, hsl.l >= 68 && hsl.l <= 88 ? hsl.l : 78));
      primary = hslToHex(hsl.h, sat, lit);
      while (lit < 90 && getContrastRatio(primary, '#282A31') < 5.2) {
        lit += 2;
        primary = hslToHex(hsl.h, sat, lit);
      }
      const darkInk = hslToHex(hsl.h, hsl.s < 8 ? 10 : Math.min(82, Math.max(42, sat)), 13);
      onPrimary = getContrastRatio(primary, darkInk) >= 7.0 ? darkInk : '#090D12';

      primaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 12 : Math.min(72, Math.max(34, sat * 0.78)), 25);
      onPrimaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 12 : Math.min(94, Math.max(62, sat)), 90);
      if (getContrastRatio(onPrimaryContainer, primaryContainer) < 6.0) {
        onPrimaryContainer = '#F8FAFC';
      }

      secondaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 10 : Math.min(48, Math.max(22, sat * 0.5)), 27);
      onSecondaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 12 : Math.min(84, Math.max(46, sat * 0.72)), 90);
      if (getContrastRatio(onSecondaryContainer, secondaryContainer) < 6.0) {
        onSecondaryContainer = '#F8FAFC';
      }
    }

    const pRgb = hexToRgb(primary) || rgb;
    return {
      seedHex,
      primary,
      onPrimary,
      primaryContainer,
      onPrimaryContainer,
      secondaryContainer,
      onSecondaryContainer,
      tintSoft: `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, ${isLight ? '0.12' : '0.16'})`,
      tintStrong: `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, ${isLight ? '0.20' : '0.24'})`,
      borderSoft: `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.48)`,
      borderStrong: `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.68)`
    };
  }

  function resolveAccentCssVars(accentHex, effectiveTheme) {
    const palette = resolveMaterialAccentPalette(accentHex, effectiveTheme);
    if (!palette) return {};
    return {
      '--md-sys-color-primary': palette.primary,
      '--md-sys-color-on-primary': palette.onPrimary,
      '--md-sys-color-primary-container': palette.primaryContainer,
      '--md-sys-color-on-primary-container': palette.onPrimaryContainer,
      '--md-sys-color-secondary-container': palette.secondaryContainer,
      '--md-sys-color-on-secondary-container': palette.onSecondaryContainer,
      '--yt-spec-call-to-action': palette.primary,
      '--yt-spec-10-percent-layer': palette.tintSoft,
      '--yt-accent-tint': palette.tintSoft,
      '--yt-accent-tint-strong': palette.tintStrong,
      '--yt-accent-border': palette.borderSoft,
      '--yt-accent-border-strong': palette.borderStrong
    };
  }

  const FREE_TEXT_MODELS = [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3-flash-preview',
    'gemini-flash-latest',
    'gemini-flash-lite-latest',
    'gemma-4-31b-it',
    'gemma-4-26b-a4b-it'
  ];

  const FREE_FACT_CHECK_MODELS = [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3-flash-preview',
    'gemini-flash-latest',
    'gemini-flash-lite-latest',
    'gemma-4-31b-it',
    'gemma-4-26b-a4b-it'
  ];

  const FREE_TRANSCRIBE_MODELS = [
    'gemini-3.5-transcribe',
    'gemini-3.5-transcribe-live',
    'gemini-3.5-live-translate-preview'
  ];

  const FREE_IMAGE_MODELS = ['gemini-3.1-flash-lite-image'];

  const IMAGE_MODEL_DISPLAY_NAMES = {
    'gemini-3.1-flash-lite-image': 'Nano Banana 2 Lite'
  };

  const FREE_TTS_MODELS = [
    'gemini-3.8-flash-tts',
    'gemini-3.8-flash-tts-preview',
    'gemini-2.5-flash-preview-tts',
    'gemini-2.5-pro-preview-tts'
  ];

  const FREE_TRANSLATE_MODELS = [
    'gemini-3.5-live-translate-preview',
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3-flash-preview'
  ];

  const FREE_LIVE_MODELS = [
    'gemini-3.8-live',
    'gemini-3.8-live-extended-thinking'
  ];

  const DECISION_COORDINATOR_MODEL = 'gemini-decision-1';

  const TRANSLATE_TARGET_LANGUAGES = [
    'English',
    'Spanish',
    'French',
    'German',
    'Japanese',
    'Korean',
    'Chinese (Simplified)',
    'Portuguese',
    'Hindi',
    'Arabic',
    'Italian',
    'Russian'
  ];

  function classifyGeminiApiError(statusOrErr, rawText = '') {
    const errObj = statusOrErr && typeof statusOrErr === 'object' ? statusOrErr : null;
    const status = typeof statusOrErr === 'number' ? statusOrErr : Number(errObj?.status || 0);
    const msg = String(errObj?.message || '');
    const violations = Array.isArray(errObj?.violations) ? errObj.violations.join(' ') : '';
    const combined = `${msg} ${String(errObj?.raw || '')} ${rawText} ${violations}`.toLowerCase();
    const retryMs = typeof errObj?.retryMs === 'number' ? errObj.retryMs : 0;

    if (status === 401 || /api key not valid|invalid api key|permission_denied.*api key|unauthenticated/.test(combined)) {
      return {
        kind: 'AUTH',
        shouldDropFileData: false,
        shouldDropTools: false,
        shouldCooldownModel: false,
        userFriendlyMessage: 'Invalid or missing Gemini API key. Check your API key in Settings.'
      };
    }

    if (
      /youtubevideoinput|8\s*hour|video\s*input\s*(limit|hour|quota)|file_data.*(?:unsupported|invalid|not supported)|gemma.*file_data/.test(combined)
    ) {
      return {
        kind: 'VIDEO_LIMIT',
        shouldDropFileData: true,
        shouldDropTools: false,
        shouldCooldownModel: false,
        userFriendlyMessage: 'Direct video stream limit or format unsupported on this model — retrying with transcript context.'
      };
    }

    if (
      /searchgrounding|grounding.*quota|google_search.*(?:unsupported|quota|not enabled)|google_maps.*unsupported|tool.*(?:unsupported|not supported|quota)/.test(combined)
    ) {
      return {
        kind: 'TOOL_LIMIT',
        shouldDropFileData: false,
        shouldDropTools: true,
        shouldCooldownModel: false,
        userFriendlyMessage: 'Search or grounding tool unavailable for this request — retrying directly.'
      };
    }

    if (
      status === 400 &&
      /developer instruction|systeminstruction|speechmetadata|thinking|resolution|multimodal|unsupported|invalid argument/.test(combined)
    ) {
      return {
        kind: 'UNSUPPORTED_FEATURE',
        shouldDropFileData: /file_data|multimodal|video|media/.test(combined),
        shouldDropTools: /tool|search|map|function|code/.test(combined),
        shouldCooldownModel: false,
        userFriendlyMessage: 'Model parameter adjusted automatically for compatibility.'
      };
    }

    if (
      status === 404 ||
      status === 503 ||
      /not found|overloaded|high demand|at capacity|model.*unavailable|does not support generatecontent/.test(combined)
    ) {
      const isBusy = status === 503 || /overloaded|high demand|at capacity/.test(combined);
      return {
        kind: 'MODEL_UNAVAILABLE',
        shouldDropFileData: false,
        shouldDropTools: false,
        shouldCooldownModel: true,
        userFriendlyMessage: isBusy
          ? 'This model is experiencing high demand — automatically switching to the next free model.'
          : 'This model is currently unavailable — switching to next free model.'
      };
    }

    if (status === 429) {
      const isDailyOrTierHard =
        /perday|daily.*quota|daily.*limit|billing|protier|plan.*exhausted|insufficient.*quota|resource has been exhausted.*day/.test(combined) ||
        retryMs > 120000;
      if (isDailyOrTierHard) {
        return {
          kind: 'QUOTA_EXHAUSTED',
          shouldDropFileData: false,
          shouldDropTools: false,
          shouldCooldownModel: true,
          userFriendlyMessage: 'Model quota limit reached — automatically trying next free model.'
        };
      }
      return {
        kind: 'RATE_LIMIT',
        shouldDropFileData: false,
        shouldDropTools: /tool|search|ground/.test(combined),
        shouldCooldownModel: true,
        userFriendlyMessage: 'Rate limit reached briefly on this model — try another free model or retry in a few seconds.'
      };
    }

    if (/timed out|network error|failed to fetch|offline/.test(combined)) {
      return {
        kind: 'NETWORK',
        shouldDropFileData: false,
        shouldDropTools: false,
        shouldCooldownModel: false,
        userFriendlyMessage: 'Temporary network error contacting Gemini — please retry or switch models.'
      };
    }

    return {
      kind: 'UNKNOWN',
      shouldDropFileData: false,
      shouldDropTools: false,
      shouldCooldownModel: false,
      userFriendlyMessage: msg || rawText || `Request failed (${status || 'error'}).`
    };
  }

  function parsePcmSampleRate(mimeType = '') {
    const m = /(?:^|;)\s*rate=(\d+)/i.exec(String(mimeType || ''));
    const parsed = m ? parseInt(m[1], 10) : 24000;
    return Number.isFinite(parsed) && parsed >= 8000 && parsed <= 192000 ? parsed : 24000;
  }

  function decodeBase64ToBytes(b64) {
    const clean = String(b64 || '').replace(/\s+/g, '');
    if (typeof Buffer !== 'undefined') {
      return Uint8Array.from(Buffer.from(clean, 'base64'));
    }
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }

  function encodeBytesToBase64(bytes) {
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(bytes).toString('base64');
    }
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function ensurePlayableWavBase64(base64Data, mimeType = '') {
    const cleanB64 = String(base64Data || '').replace(/\s+/g, '');
    const cleanMime = String(mimeType || '').trim().toLowerCase();
    if (!cleanB64) {
      return { base64: '', mimeType: cleanMime || 'audio/wav' };
    }
    if (
      cleanB64.startsWith('UklGR') ||
      /(?:audio\/wav|audio\/x-wav|audio\/mp3|audio\/mpeg|audio\/ogg|audio\/webm|audio\/aac|audio\/flac)/.test(cleanMime)
    ) {
      return { base64: cleanB64, mimeType: cleanMime || 'audio/wav' };
    }
    const pcmBytes = decodeBase64ToBytes(cleanB64);
    const sampleRate = parsePcmSampleRate(cleanMime);
    const numChannels = 1;
    const bitsPerSample = 16;
    const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
    const blockAlign = numChannels * (bitsPerSample / 8);
    const wav = new Uint8Array(44 + pcmBytes.length);
    const view = new DataView(wav.buffer);

    view.setUint8(0, 0x52); view.setUint8(1, 0x49); view.setUint8(2, 0x46); view.setUint8(3, 0x46);
    view.setUint32(4, 36 + pcmBytes.length, true);
    view.setUint8(8, 0x57); view.setUint8(9, 0x41); view.setUint8(10, 0x56); view.setUint8(11, 0x45);
    view.setUint8(12, 0x66); view.setUint8(13, 0x6d); view.setUint8(14, 0x74); view.setUint8(15, 0x20);
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    view.setUint8(36, 0x64); view.setUint8(37, 0x61); view.setUint8(38, 0x74); view.setUint8(39, 0x61);
    view.setUint32(40, pcmBytes.length, true);
    wav.set(pcmBytes, 44);

    return {
      base64: encodeBytesToBase64(wav),
      mimeType: 'audio/wav'
    };
  }

  function extractAudioPartFromGeminiResponse(res) {
    const candidates = Array.isArray(res?.candidates) ? res.candidates : [];
    for (const cand of candidates) {
      const parts = Array.isArray(cand?.content?.parts) ? cand.content.parts : [];
      for (const part of parts) {
        const inline = part?.inlineData || part?.inline_data;
        if (inline?.data && typeof inline.data === 'string' && inline.data.trim()) {
          return {
            data: inline.data.trim(),
            mimeType: String(inline.mimeType || inline.mime_type || 'audio/wav').trim()
          };
        }
      }
    }
    return null;
  }

  function buildTtsRequestBody(modelId, text, opts = {}) {
    const cleanModel = String(modelId || '').toLowerCase();
    const voiceName = String(opts.voiceName || 'Kore').trim() || 'Kore';
    const stylePrompt = String(opts.stylePrompt || '').trim();
    const includeMeta = opts.includeSpeechMetadata !== false && !cleanModel.startsWith('gemini-2.5-');

    const part = {
      text: String(text || '').slice(0, 6000)
    };
    if (includeMeta) {
      part.speechMetadata = {
        style: stylePrompt || 'Natural, warm, articulate and engaging narrator'
      };
    } else if (stylePrompt) {
      part.text = `[Voice direction: ${stylePrompt}]\n\n${part.text}`;
    }

    return {
      contents: [{ role: 'user', parts: [part] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName }
          }
        }
      }
    };
  }

  function rankBrowserSpeechVoices(voices, preferredLang = 'en') {
    const list = Array.isArray(voices) ? voices.slice() : [];
    const langPrefix = String(preferredLang || 'en').toLowerCase().split(/[-_]/)[0];

    const scoreVoice = (v) => {
      const name = String(v?.name || '').toLowerCase();
      const lang = String(v?.lang || '').toLowerCase();
      let score = 0;
      if (/natural|online|neural|wavenet|studio|aria|jenny|guy|enhanced|premium/.test(name)) score += 50;
      if (/google/.test(name)) score += 35;
      if (v?.localService === false) score += 15;
      if (lang.startsWith(langPrefix)) score += 20;
      if (/microsoft\s+(?:david|zira|mark|hazel|george|susan|heera|ravi|sabina|hortense)|espeak|festival|desktop/.test(name)) {
        score -= 45;
      }
      return score;
    };

    return list.sort((a, b) => {
      const diff = scoreVoice(b) - scoreVoice(a);
      if (diff !== 0) return diff;
      return String(a?.name || '').localeCompare(String(b?.name || ''));
    });
  }

  function normalizeCustomVoiceProfiles(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    const seen = new Set();
    const validBases = ['Kore', 'Puck', 'Zephyr', 'Fenrir', 'Charon'];

    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const name = String(item.name || '').trim().slice(0, 48);
      const stylePrompt = String(item.stylePrompt || item.prompt || '').trim().slice(0, 260);
      if (!name || !stylePrompt) continue;
      const rawBase = String(item.baseVoiceName || 'Kore').trim();
      const baseVoiceName = validBases.includes(rawBase) ? rawBase : 'Kore';
      const rawId = String(item.id || '').trim();
      const slug = rawId.startsWith('design:')
        ? rawId
        : 'design:' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);
      out.push({ id: slug, name, baseVoiceName, stylePrompt });
    }
    return out.slice(0, 20);
  }

  function deleteFollowUpTurnAtIndex(turns, idx) {
    const normList = normalizeFollowUpTurnsList(turns);
    if (!Number.isInteger(idx) || idx < 0 || idx >= normList.length) {
      return normList;
    }
    return [...normList.slice(0, idx), ...normList.slice(idx + 1)];
  }

  function clearFollowUpTurns() {
    return [];
  }

  function buildTranslatePrompt(text, targetLanguage, mode = 'summary') {
    const lang = normalizeOutputLanguage(targetLanguage);
    const clipped = String(text || '').slice(0, 60000);
    if (mode === 'transcript') {
      return buildTranslatedTranscriptPrompt(clipped, lang);
    }
    return `Translate the following YouTube video summary accurately into ${lang}.
Preserve all Markdown headings, bullet lists, [MM:SS] / [H:MM:SS] timestamps, URLs, and [[FRAME ...]] / [[IMG ...]] / [[GEN ...]] / [[IMAGE ...]] visual markers exactly as formatted.
Do not add commentary or omit sections.

TEXT TO TRANSLATE:
"""
${clipped}
"""`;
  }

  function buildTranslatedTranscriptPrompt(transcriptText, targetLanguage) {
    const lang = normalizeOutputLanguage(targetLanguage);
    const clipped = String(transcriptText || '').slice(0, 60000);
    return `Translate every spoken line in this YouTube transcript faithfully into ${lang}.
Preserve every [MM:SS] or [H:MM:SS] timestamp prefix and speaker label verbatim at the start of each line.
Keep natural meaning and tone; do not summarize or skip lines.

TRANSCRIPT TO TRANSLATE:
"""
${clipped}
"""`;
  }

  function buildLiveTranslateSetupPayload(targetLanguage) {
    const lang = normalizeOutputLanguage(targetLanguage);
    return {
      setup: {
        model: 'models/gemini-3.5-live-translate-preview',
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' }
            }
          }
        },
        outputAudioTranscription: {},
        systemInstruction: {
          parts: [
            {
              text: `Translate all incoming speech accurately and naturally into ${lang}. Output only the translated speech.`
            }
          ]
        }
      }
    };
  }

  function buildLiveFollowUpSetupPayload(modelIdOrOpts, opts = {}) {
    const hasOptsObjArg = Boolean(modelIdOrOpts && typeof modelIdOrOpts === 'object' && !Array.isArray(modelIdOrOpts));
    const resolvedOpts = hasOptsObjArg ? modelIdOrOpts : (opts || {});
    const rawModel = hasOptsObjArg ? (modelIdOrOpts.model || modelIdOrOpts.modelId || FREE_LIVE_MODELS[0]) : modelIdOrOpts;
    const cleanModel = String(rawModel || FREE_LIVE_MODELS[0]).replace(/^models\//, '').trim() || FREE_LIVE_MODELS[0];
    const isExtendedThinking = cleanModel.includes('extended-thinking');
    const genConfig = {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: String(resolvedOpts.voiceName || 'Kore').trim() || 'Kore' }
        }
      }
    };
    if (isExtendedThinking) {
      genConfig.thinkingConfig = {
        thinkingLevel: String(resolvedOpts.thinkingLevel || 'medium').trim() || 'medium'
      };
    }
    const baseInstruction =
      String(resolvedOpts.systemInstruction || '').trim() ||
      'You are having a concise, factual real-time voice conversation about a YouTube video. Cite timestamps [MM:SS] when helpful and skip sponsor segments.';
    const extraParts = [];
    if (!String(resolvedOpts.systemInstruction || '').trim()) {
      if (resolvedOpts.title) extraParts.push(`Video title: ${String(resolvedOpts.title).slice(0, 200)}`);
      if (resolvedOpts.summaryContext) extraParts.push(`Summary context: ${String(resolvedOpts.summaryContext).slice(0, 4000)}`);
    }
    const fullInstruction = extraParts.length > 0 ? `${baseInstruction}\n\n${extraParts.join('\n')}` : baseInstruction;
    return {
      setup: {
        model: `models/${cleanModel}`,
        generationConfig: genConfig,
        outputAudioTranscription: {},
        inputAudioTranscription: {},
        systemInstruction: {
          parts: [
            {
              text: fullInstruction
            }
          ]
        }
      }
    };
  }

  function buildDecisionRequestBody(task, candidates, criteria = {}) {
    const cleanCandidates = Array.from(
      new Set((Array.isArray(candidates) ? candidates : []).map((c) => String(c || '').trim()).filter(Boolean))
    );
    const sortedKeys = Object.keys(criteria || {})
      .map((k) => k.replace(/[^a-zA-Z0-9_.-]/g, '_'))
      .filter(Boolean)
      .sort();
    const normalizedCriteria = {};
    for (const k of sortedKeys) {
      normalizedCriteria[k] = String(criteria[k]);
    }

    return {
      model: DECISION_COORDINATOR_MODEL,
      questions: {
        route: {
          type: 'CHOICE',
          prompt: `Select the best available free Gemini model candidate for task "${task}" given runtime constraints.`,
          choices: cleanCandidates.length > 0 ? cleanCandidates : [...FREE_TEXT_MODELS],
          criteria: normalizedCriteria
        }
      }
    };
  }

  function parseDecisionChoice(res, candidates) {
    const validSet = new Set((Array.isArray(candidates) ? candidates : []).map((c) => String(c || '').trim()));
    const rawChoice =
      res?.answers?.route?.choice ??
      res?.answers?.route?.value ??
      res?.decisions?.[0]?.answer ??
      res?.choice ??
      res?.selected ??
      '';
    const picked = String(rawChoice || '').replace(/^models\//, '').trim();
    if (picked && (validSet.size === 0 || validSet.has(picked))) {
      return picked;
    }
    return candidates[0] || null;
  }

  const DEARROW_COMPARISON_CHOICES = ['SAME_FORMATTED_COPY', 'DISTINCT_DEARROW_TITLE'];

  function normalizeTitleForComparison(title) {
    const withoutEmoji = cleanDeArrowEmojis(String(title || ''));
    const withoutMarkers = cleanDeArrowUnformattedTitle(withoutEmoji);
    return withoutMarkers
      .replace(/[“”„‟]/g, '"')
      .replace(/[‘’‚‛]/g, "'")
      .replace(/['"`]/g, '')
      .replace(/[!?,.:;~—–\-_|/\\()[\]{}<>*#@$%^&+=]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function isDeArrowTitleSameAsOriginal(originalTitle, dearrowTitle) {
    const rawOrig = String(originalTitle || '').replace(/\s+/g, ' ').trim();
    const rawDa = String(dearrowTitle || '').replace(/\s+/g, ' ').trim();
    if (!rawOrig || !rawDa) return false;
    if (rawOrig.toLowerCase() === rawDa.toLowerCase()) return true;
    const normOrig = normalizeTitleForComparison(rawOrig);
    const normDa = normalizeTitleForComparison(rawDa);
    if (!normOrig || !normDa) return false;
    if (normOrig === normDa) return true;
    const autoFormattedOrig = normalizeTitleForComparison(
      formatDeArrowTitle(rawOrig, { formatMode: 'sentence', cleanEmojis: true })
    );
    if (autoFormattedOrig && autoFormattedOrig === normDa) return true;
    return false;
  }

  function buildDeArrowComparisonDecisionBody(originalTitle, dearrowTitle, criteria = {}) {
    const rawOrig = String(originalTitle || '').replace(/\s+/g, ' ').trim();
    const rawDa = String(dearrowTitle || '').replace(/\s+/g, ' ').trim();
    const mergedCriteria = Object.assign({}, criteria || {}, {
      dearrow_title: rawDa.slice(0, 220),
      normalized_match: String(isDeArrowTitleSameAsOriginal(rawOrig, rawDa)),
      original_title: rawOrig.slice(0, 220)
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
        dearrow_comparison: {
          type: 'CHOICE',
          prompt: `Compare Original YouTube title ("${rawOrig}") vs DeArrow title ("${rawDa}"). Choose SAME_FORMATTED_COPY if DeArrow only changed capitalization, punctuation, or emojis while keeping essentially the same wording; choose DISTINCT_DEARROW_TITLE if DeArrow provides genuinely distinct non-clickbait replacement wording.`,
          choices: [...DEARROW_COMPARISON_CHOICES],
          criteria: normalizedCriteria
        }
      }
    };
  }

  function parseDeArrowComparisonChoice(res, originalTitle = '', dearrowTitle = '') {
    const rawChoice =
      res?.answers?.dearrow_comparison?.choice ??
      res?.answers?.dearrow_comparison?.value ??
      res?.answers?.route?.choice ??
      res?.answers?.route?.value ??
      res?.decisions?.[0]?.answer ??
      res?.choice ??
      res?.selected ??
      '';
    const normalized = String(rawChoice || '').trim().toUpperCase();
    if (normalized === 'SAME_FORMATTED_COPY' || normalized === 'DISTINCT_DEARROW_TITLE') {
      return normalized;
    }
    return isDeArrowTitleSameAsOriginal(originalTitle, dearrowTitle)
      ? 'SAME_FORMATTED_COPY'
      : 'DISTINCT_DEARROW_TITLE';
  }
