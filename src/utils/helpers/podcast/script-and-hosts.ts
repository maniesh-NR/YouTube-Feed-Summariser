import { clampPitch, parseTimestampToSeconds } from '../primitives';
import { formatMathSymbolsInText } from '../math-formatting';

// --- FEAT-07: Interactive Multi-Host Podcast Studio (NotebookLM-Style) ---
export type GeminiPrebuiltVoice = 'Kore' | 'Puck' | 'Zephyr' | 'Fenrir' | 'Charon';

export interface PodcastHost {
  id: string;
  name: string;
  role: string;
  voiceName: GeminiPrebuiltVoice;
  pitch: number;
  style: string;
  color: string;
}

export interface PodcastTurn {
  id: string;
  speaker: string;
  role: string;
  voiceName: string;
  pitch: number;
  text: string;
  isUser?: boolean;
  isResponse?: boolean;
  isVoiceInput?: boolean;
  timestampSec?: number | null;
}

export interface PodcastEpisode {
  episodeId?: string;
  title: string;
  hostCount: number;
  hosts: PodcastHost[];
  turns: PodcastTurn[];
  createdAt: number;
  updatedAt?: number;
  isComplete?: boolean;
  generatedParts?: number;
  totalParts?: number;
}

const DEFAULT_PODCAST_HOST_POOL: Array<Omit<PodcastHost, 'id'>> = [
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

export function normalizePodcastHostCount(raw: unknown, min = 2, max = 6): number {
  const safeMin = Math.max(2, Math.floor(min));
  const safeMax = Math.max(safeMin, Math.floor(max));
  const n = typeof raw === 'number' ? raw : parseInt(String(raw ?? ''), 10);
  if (!Number.isFinite(n)) return safeMin;
  return Math.max(safeMin, Math.min(safeMax, Math.floor(n)));
}

export function buildDefaultPodcastHosts(
  hostCount: unknown,
  customHosts?: Array<Partial<PodcastHost>>
): PodcastHost[] {
  const count = normalizePodcastHostCount(hostCount);
  const hosts: PodcastHost[] = [];
  for (let i = 0; i < count; i++) {
    const preset = DEFAULT_PODCAST_HOST_POOL[i % DEFAULT_PODCAST_HOST_POOL.length];
    const suffix = i >= DEFAULT_PODCAST_HOST_POOL.length ? ` ${Math.floor(i / DEFAULT_PODCAST_HOST_POOL.length) + 1}` : '';
    const custom = Array.isArray(customHosts) ? customHosts[i] : undefined;
    const validVoice: GeminiPrebuiltVoice =
      custom?.voiceName && ['Kore', 'Puck', 'Zephyr', 'Fenrir', 'Charon'].includes(custom.voiceName)
        ? (custom.voiceName as GeminiPrebuiltVoice)
        : preset.voiceName;
    const cleanName = typeof custom?.name === 'string' && custom.name.trim()
      ? custom.name.trim().slice(0, 32)
      : `${preset.name}${suffix}`;
    const cleanRole = typeof custom?.role === 'string' && custom.role.trim()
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

export function buildPodcastScriptPrompt(options: {
  videoTitle: string;
  summaryText: string;
  hosts: PodcastHost[];
}): string {
  const hosts = Array.isArray(options.hosts) && options.hosts.length >= 2
    ? options.hosts
    : buildDefaultPodcastHosts(2);
  const rosterDesc = hosts
    .map((h, idx) => `${idx + 1}. ${h.name} (${h.role}) — ${h.style}`)
    .join('\n');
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

export function buildPodcastInteractionPrompt(options: {
  videoTitle: string;
  summaryText: string;
  hosts: PodcastHost[];
  recentTurns: PodcastTurn[];
  listenerQuery: string;
  isVoice?: boolean;
}): string {
  const hosts = Array.isArray(options.hosts) && options.hosts.length >= 2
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

export function matchPodcastHost(speakerRaw: string, hosts: PodcastHost[], fallbackIdx: number): PodcastHost {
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

export function extractTimestampSecFromText(text: string): number | null {
  const m = /\[((?:\d{1,2}:)?\d{1,2}:\d{2})\]/.exec(String(text || ''));
  if (!m) return null;
  const sec = parseTimestampToSeconds(m[1]);
  return Number.isFinite(sec) ? sec : null;
}

function escapeRegexLiteral(str: string): string {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function sanitizeSpokenTurnText(raw: string, hostNames?: string[]): string {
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

export function parsePodcastScriptResponse(
  rawText: string,
  hosts: PodcastHost[],
  options: { episodeTitle?: string; markAsResponse?: boolean } = {}
): { title: string; turns: PodcastTurn[] } {
  const safeHosts = Array.isArray(hosts) && hosts.length >= 2 ? hosts : buildDefaultPodcastHosts(2);
  const hostNames = safeHosts.map((h) => h.name);
  const raw = String(rawText || '').trim();
  const defaultTitle = options.episodeTitle || 'Audio Deep Dive';

  if (!raw) {
    return { title: defaultTitle, turns: [] };
  }

  // 1. Try JSON parsing (raw or extracted fenced block / outermost object)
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
      const turns: PodcastTurn[] = [];
      rawTurns.forEach((item: any, idx: number) => {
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

  // 2. Fallback: labeled lines ("Alex: ...", "**Sam:** ...", "[Maya]: ...")
  const turns: PodcastTurn[] = [];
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

function stripInlineMarkdown(str: string): string {
  if (!str) return '';
  return formatMathSymbolsInText(str)
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
    .trim();
}

export function extractSummaryKeyInsights(summaryText: string): Array<{ text: string; timestampSec: number | null }> {
  const formatted = formatMathSymbolsInText(String(summaryText || ''))
    .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '');
  const lines = formatted
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const insights: Array<{ text: string; timestampSec: number | null }> = [];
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

export function buildDeterministicPodcastEpisode(options: {
  videoTitle: string;
  summaryText: string;
  hosts: PodcastHost[];
}): PodcastEpisode {
  const hosts = Array.isArray(options.hosts) && options.hosts.length >= 2
    ? options.hosts
    : buildDefaultPodcastHosts(2);
  const title = (options.videoTitle || 'Video Deep Dive').trim();
  const insights = extractSummaryKeyInsights(options.summaryText);
  const turns: PodcastTurn[] = [];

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
    text: `That wraps our full breakdown — jump in anytime with a text or voice question if you want us to zoom into any point!`,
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
