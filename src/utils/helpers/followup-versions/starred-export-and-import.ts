import {
  cloneNormalizedFollowUpTurns,
  getStarredFollowUpTurns,
  normalizeFollowUpTurn,
  normalizeFollowUpTurnsList,
  type NormalizedFollowUpTurn
} from './turns-and-branches';

export interface StarredFollowUpExportItem {
  index: number;
  question: string;
  answer: string;
  model: string;
}

export interface StarredFollowUpExportPayload {
  export_type: 'yt_summariser_starred_turns';
  schema_version: number;
  app_version: string;
  video_title: string;
  exported_at: string;
  starred_count: number;
  turns: StarredFollowUpExportItem[];
}

export function formatStarredFollowUpTurnsMarkdown(
  turns: any[],
  videoTitle = '',
  exportedAtIso = ''
): string {
  const starred = getStarredFollowUpTurns(turns);
  const title = String(videoTitle || '').trim() || 'YouTube Video';
  let iso = '';
  if (typeof exportedAtIso === 'string' && exportedAtIso.trim()) {
    const parsed = Date.parse(exportedAtIso);
    iso = Number.isFinite(parsed) ? new Date(parsed).toISOString() : '';
  }
  if (!iso) iso = new Date().toISOString();
  const safeTitle = title.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
  const lines = [
    '---',
    'export_type: yt_summariser_starred_turns',
    'version: "2.13.0"',
    `video_title: "${safeTitle}"`,
    `starred_count: ${starred.length}`,
    `exported_at: "${iso}"`,
    '---',
    '',
    `# Starred Follow-Up Turns — ${title}`,
    '',
    `- **Starred turns**: ${starred.length}`,
    `- **Exported**: ${iso.replace('T', ' ').slice(0, 19)} UTC`
  ];
  if (starred.length === 0) {
    lines.push('', '_No starred follow-up turns._', '');
    return lines.join('\n');
  }
  for (let i = 0; i < starred.length; i++) {
    const entry = starred[i];
    lines.push(
      '',
      '---',
      '',
      `## ${i + 1}. Turn #${entry.index + 1}`,
      '',
      `**Question**: ${String(entry.turn.q || '').trim()}`,
      '',
      `**Model**: \`${entry.turn.model || 'Gemini'}\``,
      '',
      String(entry.turn.a || '').trim()
    );
  }
  lines.push('');
  return lines.join('\n');
}

export function buildStarredFollowUpTurnsJson(
  turns: any[],
  videoTitle = '',
  exportedAtIso = ''
): StarredFollowUpExportPayload {
  const starred = getStarredFollowUpTurns(turns);
  const title = String(videoTitle || '').trim() || 'YouTube Video';
  let iso = '';
  if (typeof exportedAtIso === 'string' && exportedAtIso.trim()) {
    const parsed = Date.parse(exportedAtIso);
    iso = Number.isFinite(parsed) ? new Date(parsed).toISOString() : '';
  }
  if (!iso) iso = new Date().toISOString();
  return {
    export_type: 'yt_summariser_starred_turns',
    schema_version: 1,
    app_version: '2.13.0',
    video_title: title,
    exported_at: iso,
    starred_count: starred.length,
    turns: starred.map((entry) => ({
      index: entry.index,
      question: String(entry.turn.q || ''),
      answer: String(entry.turn.a || ''),
      model: String(entry.turn.model || 'Gemini')
    }))
  };
}

export interface StarredFollowUpMergeResult {
  ok: boolean;
  turns: NormalizedFollowUpTurn[];
  starredExistingCount: number;
  restoredCount: number;
  alreadyStarredCount: number;
  error?: string;
}

export function mergeStarredFollowUpTurnsFromJson(
  existingTurns: any[],
  rawJson: unknown
): StarredFollowUpMergeResult {
  const baseTurns = cloneNormalizedFollowUpTurns(normalizeFollowUpTurnsList(existingTurns));
  const text = typeof rawJson === 'string' ? rawJson.trim() : '';
  if (!text) {
    return {
      ok: false,
      turns: baseTurns,
      starredExistingCount: 0,
      restoredCount: 0,
      alreadyStarredCount: 0,
      error: 'Empty starred turns JSON.'
    };
  }
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {
      ok: false,
      turns: baseTurns,
      starredExistingCount: 0,
      restoredCount: 0,
      alreadyStarredCount: 0,
      error: 'Invalid JSON syntax.'
    };
  }
  if (!parsed || typeof parsed !== 'object' || parsed.export_type !== 'yt_summariser_starred_turns' || !Array.isArray(parsed.turns)) {
    return {
      ok: false,
      turns: baseTurns,
      starredExistingCount: 0,
      restoredCount: 0,
      alreadyStarredCount: 0,
      error: 'Unrecognized starred turns JSON schema.'
    };
  }

  let starredExistingCount = 0;
  let restoredCount = 0;
  let alreadyStarredCount = 0;

  for (let i = 0; i < parsed.turns.length; i++) {
    const raw = parsed.turns[i];
    if (!raw || typeof raw !== 'object') continue;
    const q = String(raw.question ?? raw.q ?? '').trim();
    const a = String(raw.answer ?? raw.a ?? '');
    const model = String(raw.model || 'Gemini').trim() || 'Gemini';
    if (!q && !a) continue;

    const existing = baseTurns.find((t) => String(t.q || '').trim() === q);
    if (existing) {
      if (existing.starred === true) {
        alreadyStarredCount++;
      } else {
        existing.starred = true;
        starredExistingCount++;
      }
      continue;
    }

    baseTurns.push(normalizeFollowUpTurn({ q, a, model, starred: true }));
    restoredCount++;
  }

  return {
    ok: true,
    turns: baseTurns,
    starredExistingCount,
    restoredCount,
    alreadyStarredCount
  };
}

export function formatStarredFollowUpImportSummary(
  result: Partial<StarredFollowUpMergeResult> | null | undefined
): string {
  if (!result || typeof result !== 'object' || !result.ok) {
    return result && typeof result.error === 'string' && result.error.trim()
      ? result.error.trim()
      : 'Could not import starred turns JSON.';
  }
  const added = Math.max(0, Number(result.restoredCount || 0) || 0);
  const promoted = Math.max(0, Number(result.starredExistingCount || 0) || 0);
  const already = Math.max(0, Number(result.alreadyStarredCount || 0) || 0);
  const parts: string[] = [];
  if (added > 0) parts.push(`${added} restored`);
  if (promoted > 0) parts.push(`${promoted} starred`);
  if (parts.length === 0) {
    return already > 0
      ? `All ${already} starred turn${already === 1 ? '' : 's'} already bookmarked`
      : 'No starred turns found in JSON';
  }
  return `Imported ★ turns: ${parts.join(', ')}${already > 0 ? ` (${already} already starred)` : ''}`;
}
