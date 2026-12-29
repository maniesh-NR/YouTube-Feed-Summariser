export interface FollowUpTurnVersion {
  question: string;
  answer: string;
  model: string;
  fallbackFrom?: string;
  createdAt?: number;
}

export interface NormalizedFollowUpTurn {
  q: string;
  a: string;
  model: string;
  versions: FollowUpTurnVersion[];
  activeVersionIndex: number;
  starred?: boolean;
}

export function normalizeFollowUpTurn(raw: any): NormalizedFollowUpTurn {
  const rawVersions = Array.isArray(raw?.versions) ? raw.versions : [];
  const baseQuestion = String(raw?.q ?? raw?.question ?? '').trim();
  const baseAnswer = String(raw?.a ?? raw?.answer ?? '');
  const baseModel = String(raw?.model || '').trim() || 'Gemini';

  const versions: FollowUpTurnVersion[] =
    rawVersions.length > 0
      ? rawVersions.map((v: any) => ({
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

export function normalizeFollowUpTurnsList(turns: any[]): NormalizedFollowUpTurn[] {
  return (Array.isArray(turns) ? turns : []).map((t) => normalizeFollowUpTurn(t));
}

export function getActiveFollowUpVersion(turn: any): FollowUpTurnVersion {
  const norm = normalizeFollowUpTurn(turn);
  return norm.versions[norm.activeVersionIndex];
}

export function appendFollowUpTurnVersion(
  turn: any,
  version: FollowUpTurnVersion
): NormalizedFollowUpTurn {
  const norm = normalizeFollowUpTurn(turn);
  const cleanVer: FollowUpTurnVersion = {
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

export function stepFollowUpTurnVersion(
  turn: any,
  delta: number
): NormalizedFollowUpTurn {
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

export function normalizeContinueAudioOnMinimize(val: unknown): boolean {
  if (val === false || val === 0) return false;
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase();
    if (s === 'false' || s === '0' || s === 'off' || s === 'no') return false;
  }
  return true;
}

export function shouldStopPlaybackOnMinimize(
  continueAudioOnMinimize: unknown,
  skipCommit = false
): boolean {
  if (skipCommit) return true;
  return !normalizeContinueAudioOnMinimize(continueAudioOnMinimize);
}

export const MAX_FOLLOWUP_BRANCHES = 10;

export interface FollowUpBranchSnapshot {
  id: string;
  label: string;
  createdAt: number;
  turns: NormalizedFollowUpTurn[];
}

function cloneNormalizedFollowUpTurns(turns: NormalizedFollowUpTurn[]): NormalizedFollowUpTurn[] {
  return turns.map((t) => ({
    q: t.q,
    a: t.a,
    model: t.model,
    activeVersionIndex: t.activeVersionIndex,
    versions: t.versions.map((v) => ({ ...v })),
    ...(t.starred ? { starred: true } : {})
  }));
}

export function branchFollowUpTurnsAtIndex(
  turns: any[],
  idx: number
): NormalizedFollowUpTurn[] | null {
  const normList = normalizeFollowUpTurnsList(turns);
  if (!Number.isInteger(idx) || idx < 0 || idx >= normList.length) {
    return null;
  }
  return cloneNormalizedFollowUpTurns(normList.slice(0, idx + 1));
}

export function buildFollowUpBranchLabel(turns: any[], idx: number): string {
  const normList = normalizeFollowUpTurnsList(turns);
  if (!Number.isInteger(idx) || idx < 0 || idx >= normList.length) {
    return 'Branch';
  }
  const q = String(normList[idx].q || '').replace(/\s+/g, ' ').trim();
  if (!q) return `Branch · Turn ${idx + 1}`;
  const clipped = q.length > 32 ? `${q.slice(0, 31).trimEnd()}…` : q;
  return `Branch · T${idx + 1}: ${clipped}`;
}

export function normalizeFollowUpBranchesList(raw: any): FollowUpBranchSnapshot[] {
  if (!Array.isArray(raw)) return [];
  const out: FollowUpBranchSnapshot[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const turns = normalizeFollowUpTurnsList(item.turns);
    if (turns.length === 0) continue;
    const rawId = typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : `br_${i + 1}`;
    if (seen.has(rawId)) continue;
    seen.add(rawId);
    const label =
      typeof item.label === 'string' && item.label.trim()
        ? item.label.trim().slice(0, 64)
        : `Branch (${turns.length})`;
    const createdAt =
      typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : 0;
    out.push({ id: rawId, label, createdAt, turns: cloneNormalizedFollowUpTurns(turns) });
  }
  return out.slice(-MAX_FOLLOWUP_BRANCHES);
}

export function createFollowUpBranchSnapshot(
  existingBranches: any,
  turns: any[],
  idx: number,
  options?: { id?: string; label?: string; createdAt?: number }
): { branch: FollowUpBranchSnapshot; branches: FollowUpBranchSnapshot[] } | null {
  const sliced = branchFollowUpTurnsAtIndex(turns, idx);
  if (!sliced) return null;
  const createdAt =
    options && typeof options.createdAt === 'number' && Number.isFinite(options.createdAt)
      ? options.createdAt
      : Date.now();
  const id =
    options && typeof options.id === 'string' && options.id.trim()
      ? options.id.trim().slice(0, 64)
      : `br_${createdAt}_${idx + 1}`;
  const label =
    options && typeof options.label === 'string' && options.label.trim()
      ? options.label.trim().slice(0, 64)
      : buildFollowUpBranchLabel(turns, idx);
  const branch: FollowUpBranchSnapshot = { id, label, createdAt, turns: sliced };
  const prev = normalizeFollowUpBranchesList(existingBranches).filter((b) => b.id !== id);
  const branches = [...prev, branch].slice(-MAX_FOLLOWUP_BRANCHES);
  return { branch, branches };
}

export function toggleFollowUpTurnStarAtIndex(
  turns: any[],
  idx: number
): { turns: NormalizedFollowUpTurn[]; starred: boolean; found: boolean } {
  const normList = normalizeFollowUpTurnsList(turns);
  if (!Number.isInteger(idx) || idx < 0 || idx >= normList.length) {
    return { turns: cloneNormalizedFollowUpTurns(normList), starred: false, found: false };
  }
  const nextTurns = cloneNormalizedFollowUpTurns(normList);
  const nextStarred = !nextTurns[idx].starred;
  if (nextStarred) {
    nextTurns[idx].starred = true;
  } else {
    delete nextTurns[idx].starred;
  }
  return { turns: nextTurns, starred: nextStarred, found: true };
}

export function getStarredFollowUpTurns(
  turns: any[]
): Array<{ index: number; turn: NormalizedFollowUpTurn }> {
  const normList = normalizeFollowUpTurnsList(turns);
  const out: Array<{ index: number; turn: NormalizedFollowUpTurn }> = [];
  for (let i = 0; i < normList.length; i++) {
    if (normList[i].starred === true) {
      out.push({ index: i, turn: normList[i] });
    }
  }
  return out;
}

export interface FollowUpBranchSearchHit {
  branchId: string;
  branchLabel: string;
  turnIndex: number;
  field: 'q' | 'a';
  snippet: string;
}

export interface FollowUpBranchSearchResult {
  query: string;
  totalMatches: number;
  hits: FollowUpBranchSearchHit[];
}

export function searchFollowUpBranches(
  branches: any,
  rawQuery: unknown
): FollowUpBranchSearchResult {
  const query = String(rawQuery || '').trim();
  if (!query) return { query, totalMatches: 0, hits: [] };
  const qLower = query.toLowerCase();
  const list = normalizeFollowUpBranchesList(branches);
  const hits: FollowUpBranchSearchHit[] = [];

  for (let bIdx = 0; bIdx < list.length; bIdx++) {
    const branch = list[bIdx];
    for (let tIdx = 0; tIdx < branch.turns.length; tIdx++) {
      const turn = branch.turns[tIdx];
      const fields: Array<{ key: 'q' | 'a'; text: string }> = [
        { key: 'q', text: String(turn.q || '') },
        { key: 'a', text: String(turn.a || '') }
      ];
      for (const f of fields) {
        const clean = f.text.replace(/\s+/g, ' ').trim();
        const at = clean.toLowerCase().indexOf(qLower);
        if (at === -1) continue;
        const start = Math.max(0, at - 32);
        const end = Math.min(clean.length, at + qLower.length + 40);
        const snippet = `${start > 0 ? '…' : ''}${clean.slice(start, end).trim()}${end < clean.length ? '…' : ''}`;
        hits.push({
          branchId: branch.id,
          branchLabel: branch.label,
          turnIndex: tIdx,
          field: f.key,
          snippet
        });
      }
    }
  }

  return { query, totalMatches: hits.length, hits };
}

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

