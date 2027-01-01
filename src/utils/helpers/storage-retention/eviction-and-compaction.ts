import {
  MANAGED_SUMMARY_CACHE_PREFIXES,
  MAX_CACHE_ENTRY_BYTES,
  STALE_WINDOW_TTL_MS,
  estimateSerializedBytes,
  normalizeIndexMap,
  normalizeTimestampValue
} from './classification-and-sizing';

export function isActiveWindowRecordForProtection(
  winMeta: unknown,
  nowMs: number = Date.now(),
  staleTtlMs: number = STALE_WINDOW_TTL_MS
): boolean {
  if (!winMeta || typeof winMeta !== 'object' || Array.isArray(winMeta)) return false;
  const meta = winMeta as { busy?: unknown; status?: unknown; hb?: unknown; created?: unknown };
  if (meta.busy === true || meta.status === 'loading') return true;
  const lastActivity = normalizeTimestampValue(meta.hb, normalizeTimestampValue(meta.created, 0));
  if (lastActivity > 0 && nowMs - lastActivity > Math.max(60000, staleTtlMs)) {
    return false;
  }
  return true;
}

export function compactOversizedCacheEntry<T extends Record<string, any>>(
  entry: T,
  maxEntryBytes: number = MAX_CACHE_ENTRY_BYTES,
  key = ''
): { entry: T; bytes: number; compacted: boolean; fits: boolean } {
  const initialBytes = estimateSerializedBytes(key, entry);
  if (initialBytes <= maxEntryBytes || !entry || typeof entry !== 'object') {
    return {
      entry,
      bytes: initialBytes,
      compacted: false,
      fits: initialBytes <= maxEntryBytes
    };
  }

  const cloned: Record<string, any> = Object.assign({}, entry);
  let compacted = false;
  if (cloned.images && typeof cloned.images === 'object' && !Array.isArray(cloned.images)) {
    const trimmedImages: Record<string, any> = {};
    let removedHeavyImage = false;
    for (const [imgKey, imgVal] of Object.entries(cloned.images)) {
      if (estimateSerializedBytes(imgKey, imgVal) <= 2048) {
        trimmedImages[imgKey] = imgVal;
      } else {
        removedHeavyImage = true;
      }
    }
    if (removedHeavyImage) {
      compacted = true;
      cloned.images = Object.keys(trimmedImages).length > 0 ? trimmedImages : null;
      const existingNotes = Array.isArray(cloned.notes) ? cloned.notes.slice() : [];
      const omitNote = 'Note: Heavy embedded images were omitted from persistent cache to stay within entry size limit.';
      if (!existingNotes.includes(omitNote)) {
        existingNotes.push(omitNote);
      }
      cloned.notes = existingNotes;
    }
  }

  const nextBytes = estimateSerializedBytes(key, cloned);
  return {
    entry: cloned as T,
    bytes: nextBytes,
    compacted,
    fits: nextBytes <= maxEntryBytes
  };
}

export interface BoundedEvictionResult {
  kept: Record<string, number>;
  keptBytesMap: Record<string, number>;
  evicted: string[];
  keptCount: number;
  keptBytes: number;
  evictedBytes: number;
  protectedRemainingCount: number;
  status: 'ok' | 'evicted' | 'all_protected';
}

export function planBoundedEviction(options: {
  index: Record<string, number>;
  entryBytes?: Record<string, number> | null;
  maxEntries: number;
  maxBytes?: number;
  protectedKeys?: Iterable<string>;
  skipKeys?: Iterable<string>;
  defaultEntryBytes?: number;
}): BoundedEvictionResult {
  const maxEntries = Math.max(1, Math.floor(options.maxEntries || 1));
  const maxBytes = typeof options.maxBytes === 'number' && options.maxBytes > 0 ? Math.floor(options.maxBytes) : 0;
  const defaultBytes = typeof options.defaultEntryBytes === 'number' && options.defaultEntryBytes > 0 ? options.defaultEntryBytes : 512;
  const protectedSet = new Set<string>(options.protectedKeys || []);
  const skipSet = new Set<string>(options.skipKeys || []);

  const kept = normalizeIndexMap(options.index);
  const keptBytesMap: Record<string, number> = {};
  let totalBytes = 0;
  for (const key of Object.keys(kept)) {
    const rawB = options.entryBytes && typeof options.entryBytes[key] === 'number' && Number.isFinite(options.entryBytes[key]) && options.entryBytes[key] > 0
      ? Math.floor(options.entryBytes[key])
      : defaultBytes;
    keptBytesMap[key] = rawB;
    totalBytes += rawB;
  }

  let remainingCount = Object.keys(kept).length;
  const needsCountTrim = remainingCount > maxEntries;
  const needsBytesTrim = maxBytes > 0 && totalBytes > maxBytes;

  if (!needsCountTrim && !needsBytesTrim) {
    return {
      kept,
      keptBytesMap,
      evicted: [],
      keptCount: remainingCount,
      keptBytes: totalBytes,
      evictedBytes: 0,
      protectedRemainingCount: Object.keys(kept).filter((k) => protectedSet.has(k)).length,
      status: 'ok'
    };
  }

  const sorted = Object.entries(kept).sort((a, b) => {
    const diff = a[1] - b[1];
    if (diff !== 0) return diff;
    return a[0].localeCompare(b[0]);
  });

  const evicted: string[] = [];
  let evictedBytes = 0;
  for (const [key] of sorted) {
    if (remainingCount <= maxEntries && (maxBytes <= 0 || totalBytes <= maxBytes)) break;
    if (protectedSet.has(key) || skipSet.has(key)) continue;
    const b = keptBytesMap[key] || 0;
    delete kept[key];
    delete keptBytesMap[key];
    totalBytes = Math.max(0, totalBytes - b);
    evictedBytes += b;
    remainingCount--;
    evicted.push(key);
  }

  const stillOverBudget = remainingCount > maxEntries || (maxBytes > 0 && totalBytes > maxBytes);
  return {
    kept,
    keptBytesMap,
    evicted,
    keptCount: remainingCount,
    keptBytes: totalBytes,
    evictedBytes,
    protectedRemainingCount: Object.keys(kept).filter((k) => protectedSet.has(k)).length,
    status: stillOverBudget ? 'all_protected' : evicted.length > 0 ? 'evicted' : 'ok'
  };
}

export function extractVideoIdFromManagedCacheKey(key: string): string {
  if (!key || typeof key !== 'string') return '';
  if (!MANAGED_SUMMARY_CACHE_PREFIXES.some((p) => key.startsWith(p))) return '';
  const rest = key.slice(4);
  if (!rest) return '';
  const colonIdx = rest.indexOf(':');
  if (colonIdx > 0 && colonIdx < rest.length - 1) {
    return rest.slice(colonIdx + 1);
  }
  return rest;
}

export function isValidManagedCachePayload(entry: unknown): boolean {
  return Boolean(
    entry &&
      typeof entry === 'object' &&
      !Array.isArray(entry) &&
      typeof (entry as { text?: unknown }).text === 'string' &&
      ((entry as { text: string }).text).length > 0
  );
}
