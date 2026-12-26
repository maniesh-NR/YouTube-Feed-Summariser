export type ResponseRatingValue = 'up' | 'down' | null;

export interface ResponseRatingRecord {
  videoId: string;
  targetType: 'summary' | 'transcript' | 'followup';
  targetId: string;
  rating: 'up' | 'down';
  note?: string;
  updatedAt: number;
}

export function normalizeResponseRating(val: unknown): ResponseRatingValue {
  if (val === 'up' || val === 'down') return val;
  return null;
}

export function buildResponseRatingKey(
  videoId: string,
  targetType: 'summary' | 'transcript' | 'followup' | string,
  targetId = 'main'
): string {
  return `${videoId}:${targetType}:${targetId || 'main'}`;
}

export function applyResponseRating(
  ratingsMap: Record<string, ResponseRatingRecord>,
  options: {
    videoId: string;
    targetType: 'summary' | 'transcript' | 'followup';
    targetId?: string;
    rating: 'up' | 'down';
    note?: string;
    timestamp?: number;
  }
): {
  nextMap: Record<string, ResponseRatingRecord>;
  record: ResponseRatingRecord | null;
} {
  const targetId = options.targetId || 'main';
  const key = buildResponseRatingKey(options.videoId, options.targetType, targetId);
  const existing = ratingsMap[key];
  const nextMap = { ...ratingsMap };

  if (existing && existing.rating === options.rating && options.note === undefined) {
    delete nextMap[key];
    return { nextMap, record: null };
  }

  const record: ResponseRatingRecord = {
    videoId: options.videoId,
    targetType: options.targetType,
    targetId,
    rating: options.rating,
    note: options.note !== undefined ? options.note : existing?.note,
    updatedAt: options.timestamp ?? Date.now()
  };
  nextMap[key] = record;
  return { nextMap, record };
}
