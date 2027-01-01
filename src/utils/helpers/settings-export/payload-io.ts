import {
  SETTINGS_EXPORT_FORMAT,
  SETTINGS_EXPORT_VERSION,
  normalizeExportedApiKeys,
  sanitizeSettingsObject,
  stripUnsafeObjectKeys,
  type ExportableSettingsData,
  type ExportedApiKeyEntry,
  type SettingsExportPayload,
  type SettingsImportParseResult
} from './types-and-sanitizers';

export function buildSettingsExportPayload(
  settingsInput: ExportableSettingsData & {
    apiKeys?: ExportedApiKeyEntry[];
    lastKeyId?: string;
  },
  options?: {
    includeApiKeys?: boolean;
    exportedAt?: string;
    appVersion?: string;
  }
): SettingsExportPayload {
  const includeKeys = Boolean(options?.includeApiKeys);
  const safeInput = (stripUnsafeObjectKeys(settingsInput || {}) || {}) as Record<string, unknown>;
  const { settings } = sanitizeSettingsObject(safeInput, { partial: false });

  const payload: SettingsExportPayload = {
    format: SETTINGS_EXPORT_FORMAT,
    version: SETTINGS_EXPORT_VERSION,
    exportedAt: options?.exportedAt || new Date().toISOString(),
    appVersion: options?.appVersion || '2.13.0',
    includesApiKeys: includeKeys,
    settings
  };

  if (includeKeys) {
    payload.apiKeys = normalizeExportedApiKeys(safeInput.apiKeys);
    const lkid = typeof safeInput.lastKeyId === 'string' ? safeInput.lastKeyId.trim() : '';
    if (lkid) {
      payload.lastKeyId = lkid;
    }
  }

  return payload;
}

export function parseSettingsImportPayload(rawInput: unknown): SettingsImportParseResult {
  let parsed: unknown = rawInput;
  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return { ok: false, error: 'Settings import JSON is empty.' };
    }
    if (trimmed.length > 524288) {
      return { ok: false, error: 'Settings file exceeds the 512 KB size limit.' };
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch (_) {
      return { ok: false, error: 'Invalid JSON syntax in imported settings file.' };
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Imported data must be a JSON object.' };
  }

  const cleanRoot = stripUnsafeObjectKeys(parsed) as Record<string, unknown>;
  if (
    typeof cleanRoot.format === 'string' &&
    cleanRoot.format !== SETTINGS_EXPORT_FORMAT
  ) {
    return {
      ok: false,
      error: `Unrecognized settings format "${cleanRoot.format}". Expected "${SETTINGS_EXPORT_FORMAT}".`
    };
  }

  const rawVersion = typeof cleanRoot.version === 'number' ? cleanRoot.version : 1;
  if (rawVersion > SETTINGS_EXPORT_VERSION) {
    return {
      ok: false,
      error: `Unsupported settings export version (${rawVersion}). Please update first.`
    };
  }

  const settingsCandidate =
    cleanRoot.settings && typeof cleanRoot.settings === 'object' && !Array.isArray(cleanRoot.settings)
      ? (cleanRoot.settings as Record<string, unknown>)
      : cleanRoot;

  const { settings, appliedKeys } = sanitizeSettingsObject(settingsCandidate, { partial: true });
  const apiKeys = Array.isArray(cleanRoot.apiKeys) ? normalizeExportedApiKeys(cleanRoot.apiKeys) : [];
  const lastKeyId = typeof cleanRoot.lastKeyId === 'string' ? cleanRoot.lastKeyId.trim() : '';

  if (appliedKeys.length === 0 && apiKeys.length === 0) {
    return {
      ok: false,
      error: 'No valid YouTube Feed Summariser settings found in imported JSON.'
    };
  }

  return {
    ok: true,
    formatVersion: rawVersion,
    includesApiKeys: Boolean(cleanRoot.includesApiKeys) || apiKeys.length > 0,
    hasApiKeys: apiKeys.length > 0,
    settings,
    appliedKeys,
    apiKeys,
    lastKeyId
  };
}

export function mergeImportedApiKeys(
  existingKeys: unknown,
  importedKeys: unknown
): ExportedApiKeyEntry[] {
  const existing = normalizeExportedApiKeys(existingKeys);
  const incoming = normalizeExportedApiKeys(importedKeys);
  if (incoming.length === 0) return existing;

  const bySecret = new Map<string, ExportedApiKeyEntry>();
  const usedIds = new Set<string>();
  const result: ExportedApiKeyEntry[] = [];

  for (const item of existing) {
    usedIds.add(item.id);
    const clone = { ...item };
    bySecret.set(clone.key, clone);
    result.push(clone);
  }

  for (const imp of incoming) {
    const matched = bySecret.get(imp.key);
    if (matched) {
      if (imp.name && !/^Key \d+$/.test(imp.name)) {
        matched.name = imp.name;
      }
      continue;
    }
    let nextId = imp.id || `k_imp_${result.length + 1}`;
    while (usedIds.has(nextId)) {
      nextId = `${nextId}_${result.length + 1}`;
    }
    usedIds.add(nextId);
    const created: ExportedApiKeyEntry = {
      id: nextId,
      name: imp.name || `Key ${result.length + 1}`,
      key: imp.key
    };
    bySecret.set(created.key, created);
    result.push(created);
  }

  return result;
}
