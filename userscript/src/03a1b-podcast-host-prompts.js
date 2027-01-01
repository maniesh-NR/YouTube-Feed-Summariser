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
