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
    activeVersionIndex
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
    activeVersionIndex: nextIdx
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
    activeVersionIndex: nextIdx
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
