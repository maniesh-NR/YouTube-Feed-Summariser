import { FREE_FACT_CHECK_MODELS, FREE_IMAGE_MODELS } from '../model-catalog';
import type { ExportedApiKeyEntry, ImportedSummaryDefaults } from './types-and-sanitizers';

const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function stripUnsafeObjectKeys(input: unknown): unknown {
  if (Array.isArray(input)) {
    return input.map((item) => stripUnsafeObjectKeys(item));
  }
  if (!input || typeof input !== 'object') {
    return input;
  }
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(input as Record<string, unknown>)) {
    if (FORBIDDEN_OBJECT_KEYS.has(key)) continue;
    out[key] = stripUnsafeObjectKeys((input as Record<string, unknown>)[key]);
  }
  return out;
}

export function clampFiniteNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : parseFloat(String(val ?? ''));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizeExportedApiKeys(rawKeys: unknown): ExportedApiKeyEntry[] {
  if (!Array.isArray(rawKeys)) return [];
  const seenSecrets = new Set<string>();
  const seenIds = new Set<string>();
  const out: ExportedApiKeyEntry[] = [];
  for (let i = 0; i < rawKeys.length; i++) {
    const entry = rawKeys[i] as Record<string, unknown> | null | undefined;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const keySecret = typeof entry.key === 'string' ? entry.key.trim() : '';
    if (!keySecret || seenSecrets.has(keySecret)) continue;
    seenSecrets.add(keySecret);

    const rawId = typeof entry.id === 'string' ? entry.id.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
    let id = rawId || `k_imp_${out.length + 1}`;
    while (seenIds.has(id)) {
      id = `${id}_${out.length + 1}`;
    }
    seenIds.add(id);

    const rawName = typeof entry.name === 'string' ? entry.name.trim() : '';
    out.push({
      id,
      name: rawName.slice(0, 64) || `Key ${out.length + 1}`,
      key: keySecret
    });
  }
  return out;
}

export function sanitizeImportedCustomModels(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim();
    if (!clean || clean.length > 100 || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 50) break;
  }
  return out;
}

export function sanitizeSummaryDefaultsObject(raw: unknown): ImportedSummaryDefaults | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const out: ImportedSummaryDefaults = {};
  if ('transcriptMode' in src) {
    out.transcriptMode = src.transcriptMode === 'deep' ? 'deep' : 'fast';
  }
  const boolKeys = [
    'fc',
    'autoFactCheck',
    'src',
    'img',
    'gen',
    'gsearch',
    'gmaps',
    'code',
    'fallback',
    'txFallback'
  ] as const;
  for (const k of boolKeys) {
    if (k in src && typeof src[k] === 'boolean') {
      out[k] = src[k] as boolean;
    }
  }
  if ('think' in src) {
    const t = String(src.think || '');
    out.think = t === 'low' || t === 'medium' || t === 'high' ? t : '';
  }
  if ('mres' in src) {
    const m = String(src.mres || '');
    out.mres =
      m === 'MEDIA_RESOLUTION_LOW' || m === 'MEDIA_RESOLUTION_MEDIUM' || m === 'MEDIA_RESOLUTION_HIGH'
        ? m
        : '';
  }
  if ('retries' in src) {
    out.retries = Math.round(clampFiniteNumber(src.retries, 0, 5, 2));
  }
  if ('factModel' in src && typeof src.factModel === 'string') {
    const fm = src.factModel.trim();
    out.factModel = !fm || (FREE_FACT_CHECK_MODELS as readonly string[]).includes(fm) ? fm : '';
  }
  if ('imgModel' in src) {
    out.imgModel = FREE_IMAGE_MODELS[0];
  }
  if ('imgAspect' in src && typeof src.imgAspect === 'string') {
    const asp = src.imgAspect.trim();
    out.imgAspect = ['', '16:9', '1:1', '4:3', '9:16'].includes(asp) ? asp : '';
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
