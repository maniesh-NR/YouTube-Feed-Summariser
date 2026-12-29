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


