import { normalizeAccentColorHex } from './accent-theme';
import {
  normalizeAltTitleMode,
  normalizeChannelTitleRules,
  type AltTitleGenerationMode
} from './alt-titles';
import { normalizeContinueAudioOnMinimize } from './followup-versions';
import {
  normalizeAppThemeMode,
  normalizeGeneratedTextPrefs,
  normalizeUiFormattingPrefs,
  type AppThemeMode,
  type GeneratedTextFormattingPrefs,
  type UiFormattingPrefs
} from './formatting-prefs';
import {
  FREE_FACT_CHECK_MODELS,
  FREE_IMAGE_MODELS,
  FREE_LIVE_MODELS,
  FREE_TEXT_MODELS,
  FREE_TRANSCRIBE_MODELS,
  FREE_TRANSLATE_MODELS,
  FREE_TTS_MODELS
} from './model-catalog';
import {
  buildDefaultPodcastHosts,
  normalizePodcastHostCount,
  type PodcastHost
} from './podcast';
import { clampPitch } from './primitives';
import {
  normalizeSummaryPersona,
  type SummaryPersona
} from './summary-personas';
import {
  normalizeCustomVoiceProfiles,
  normalizePodcastSynthesisMode,
  normalizeVoiceInputEngine,
  type CustomVoiceProfile,
  type PodcastSynthesisMode,
  type VoiceInputEngine
} from './tts-audio';

export type HistoryTabVisibility = 'always' | 'with_tabs' | 'never';
export type HistoryPageScope = 'all_pages' | 'home_only';

export function normalizeHistoryTabVisibility(val: unknown): HistoryTabVisibility {
  if (val === 'always' || val === 'with_tabs' || val === 'never') {
    return val;
  }
  return 'always';
}

export function normalizeHistoryPageScope(val: unknown): HistoryPageScope {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'home_only' || s === 'home' || s === 'feed_only') {
    return 'home_only';
  }
  return 'all_pages';
}

export function normalizeOutputLanguage(val: unknown): string {
  const clean = String(val || '').replace(/[\r\n<>]/g, '').trim();
  return clean ? clean.slice(0, 48) : 'English';
}

// --- SETTINGS EXPORT & IMPORT HELPERS ---

export const SETTINGS_EXPORT_FORMAT = 'yt-feed-summariser-settings';
export const SETTINGS_EXPORT_VERSION = 1;

export interface ExportedApiKeyEntry {
  id: string;
  name: string;
  key: string;
}

export interface ImportedSummaryDefaults {
  transcriptMode?: 'fast' | 'deep';
  fc?: boolean;
  autoFactCheck?: boolean;
  src?: boolean;
  img?: boolean;
  gen?: boolean;
  gsearch?: boolean;
  gmaps?: boolean;
  code?: boolean;
  fallback?: boolean;
  txFallback?: boolean;
  think?: '' | 'low' | 'medium' | 'high';
  mres?: '' | 'MEDIA_RESOLUTION_LOW' | 'MEDIA_RESOLUTION_MEDIUM' | 'MEDIA_RESOLUTION_HIGH';
  retries?: number;
  factModel?: string;
  imgModel?: string;
  imgAspect?: string;
}

export interface ExportableSettingsData {
  appThemeMode?: AppThemeMode;
  uiAccentColor?: string;
  uiFormatting?: UiFormattingPrefs;
  genFormatting?: GeneratedTextFormattingPrefs;
  defaultReadabilityTheme?: 'system' | 'light' | 'sepia' | 'dark';
  syncYouTubeTheme?: boolean;
  defaultSummaryModel?: string;
  defaultSummarySource?: 'video' | 'text';
  summaryPersona?: SummaryPersona;
  outputLanguage?: string;
  autoStartSummary?: boolean;
  decisionCoordinatorEnabled?: boolean;
  translateModel?: string;
  translateTargetLang?: string;
  liveFollowUpModel?: string;
  summaryDefaults?: ImportedSummaryDefaults;
  altTitleMode?: AltTitleGenerationMode;
  channelTitleRules?: Record<string, 'exempt' | 'force_ai'>;
  defaultPodcastHostCount?: number;
  defaultPodcastHosts?: PodcastHost[];
  podcastSynthesisMode?: PodcastSynthesisMode;
  defaultPodcastRate?: number;
  continueAudioOnMinimize?: boolean;
  followAlong?: boolean;
  defaultSkipSilence?: boolean;
  voiceInputEngine?: VoiceInputEngine;
  transcribeModel?: string;
  translatedTranscriptEnabled?: boolean;
  selectedTtsModel?: string;
  defaultTtsVoice?: string;
  defaultTtsRate?: number;
  defaultTtsPitch?: number;
  defaultTtsVolume?: number;
  customVoiceProfiles?: CustomVoiceProfile[];
  showHistoryBottomTab?: boolean;
  historyPageScope?: HistoryPageScope;
  historyTabVisibility?: HistoryTabVisibility;
  customModels?: string[];
}

export interface SettingsExportPayload {
  format: typeof SETTINGS_EXPORT_FORMAT;
  version: number;
  exportedAt: string;
  appVersion: string;
  includesApiKeys: boolean;
  settings: ExportableSettingsData;
  apiKeys?: ExportedApiKeyEntry[];
  lastKeyId?: string;
}

export type SettingsImportParseResult =
  | {
      ok: true;
      formatVersion: number;
      includesApiKeys: boolean;
      hasApiKeys: boolean;
      settings: ExportableSettingsData;
      appliedKeys: string[];
      apiKeys: ExportedApiKeyEntry[];
      lastKeyId: string;
    }
  | {
      ok: false;
      error: string;
    };

const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function stripUnsafeObjectKeys(input: unknown): unknown {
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

function sanitizeImportedCustomModels(raw: unknown): string[] {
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

function sanitizeSummaryDefaultsObject(raw: unknown): ImportedSummaryDefaults | undefined {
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

function sanitizeSettingsObject(
  rawSettings: Record<string, unknown>,
  options?: { partial?: boolean }
): { settings: ExportableSettingsData; appliedKeys: string[] } {
  const partial = Boolean(options?.partial);
  const src = rawSettings || {};
  const has = (k: string) => !partial || Object.prototype.hasOwnProperty.call(src, k);
  const out: ExportableSettingsData = {};
  const appliedKeys: string[] = [];
  const customModelsList = has('customModels') ? sanitizeImportedCustomModels(src.customModels) : [];

  if (has('appThemeMode')) {
    out.appThemeMode = normalizeAppThemeMode(src.appThemeMode);
    appliedKeys.push('appThemeMode');
  }
  if (has('uiAccentColor')) {
    out.uiAccentColor = normalizeAccentColorHex(src.uiAccentColor);
    appliedKeys.push('uiAccentColor');
  }
  if (has('uiFormatting')) {
    out.uiFormatting = normalizeUiFormattingPrefs(src.uiFormatting);
    appliedKeys.push('uiFormatting');
  }
  if (has('genFormatting')) {
    out.genFormatting = normalizeGeneratedTextPrefs(src.genFormatting);
    appliedKeys.push('genFormatting');
  }
  if (has('defaultReadabilityTheme')) {
    const rt = String(src.defaultReadabilityTheme || '').toLowerCase();
    out.defaultReadabilityTheme =
      rt === 'light' || rt === 'sepia' || rt === 'dark' ? rt : 'system';
    appliedKeys.push('defaultReadabilityTheme');
  }
  if (has('syncYouTubeTheme')) {
    out.syncYouTubeTheme = src.syncYouTubeTheme !== false;
    appliedKeys.push('syncYouTubeTheme');
  }

  if (has('customModels')) {
    out.customModels = customModelsList;
    appliedKeys.push('customModels');
  }
  if (has('defaultSummaryModel')) {
    const rawMod = typeof src.defaultSummaryModel === 'string' ? src.defaultSummaryModel.trim() : '';
    const isAllowedBuiltin =
      rawMod === 'Ask' || (FREE_TEXT_MODELS as readonly string[]).includes(rawMod);
    const isCustom = rawMod && customModelsList.includes(rawMod);
    out.defaultSummaryModel = isAllowedBuiltin || isCustom ? rawMod : FREE_TEXT_MODELS[0];
    appliedKeys.push('defaultSummaryModel');
  }
  if (has('defaultSummarySource')) {
    out.defaultSummarySource = src.defaultSummarySource === 'text' ? 'text' : 'video';
    appliedKeys.push('defaultSummarySource');
  }
  if (has('summaryPersona')) {
    out.summaryPersona = normalizeSummaryPersona(src.summaryPersona);
    appliedKeys.push('summaryPersona');
  }
  if (has('outputLanguage')) {
    out.outputLanguage = normalizeOutputLanguage(src.outputLanguage || 'English');
    appliedKeys.push('outputLanguage');
  }
  if (has('autoStartSummary')) {
    out.autoStartSummary = Boolean(src.autoStartSummary);
    appliedKeys.push('autoStartSummary');
  }
  if (has('decisionCoordinatorEnabled')) {
    out.decisionCoordinatorEnabled = src.decisionCoordinatorEnabled !== false;
    appliedKeys.push('decisionCoordinatorEnabled');
  }
  if (has('translateModel')) {
    const tm = typeof src.translateModel === 'string' ? src.translateModel.trim() : '';
    out.translateModel = (FREE_TRANSLATE_MODELS as readonly string[]).includes(tm)
      ? tm
      : FREE_TRANSLATE_MODELS[0];
    appliedKeys.push('translateModel');
  }
  if (has('translateTargetLang')) {
    out.translateTargetLang = normalizeOutputLanguage(src.translateTargetLang || 'Spanish');
    appliedKeys.push('translateTargetLang');
  }
  if (has('liveFollowUpModel')) {
    const lm = typeof src.liveFollowUpModel === 'string' ? src.liveFollowUpModel.trim() : '';
    out.liveFollowUpModel = (FREE_LIVE_MODELS as readonly string[]).includes(lm)
      ? lm
      : FREE_LIVE_MODELS[0];
    appliedKeys.push('liveFollowUpModel');
  }
  if (has('summaryDefaults')) {
    const sd = sanitizeSummaryDefaultsObject(src.summaryDefaults);
    if (sd) {
      out.summaryDefaults = sd;
      appliedKeys.push('summaryDefaults');
    }
  }

  if (has('altTitleMode')) {
    out.altTitleMode = normalizeAltTitleMode(src.altTitleMode);
    appliedKeys.push('altTitleMode');
  }
  if (has('channelTitleRules')) {
    out.channelTitleRules = normalizeChannelTitleRules(src.channelTitleRules);
    appliedKeys.push('channelTitleRules');
  }

  const hostCount = has('defaultPodcastHostCount')
    ? normalizePodcastHostCount(src.defaultPodcastHostCount)
    : undefined;
  if (hostCount !== undefined) {
    out.defaultPodcastHostCount = hostCount;
    appliedKeys.push('defaultPodcastHostCount');
  }
  if (has('defaultPodcastHosts')) {
    const cnt = hostCount ?? (Array.isArray(src.defaultPodcastHosts) ? normalizePodcastHostCount(src.defaultPodcastHosts.length) : 2);
    out.defaultPodcastHosts = buildDefaultPodcastHosts(cnt, src.defaultPodcastHosts as Array<Partial<PodcastHost>>);
    appliedKeys.push('defaultPodcastHosts');
  }
  if (has('podcastSynthesisMode')) {
    out.podcastSynthesisMode = normalizePodcastSynthesisMode(src.podcastSynthesisMode);
    appliedKeys.push('podcastSynthesisMode');
  }
  if (has('defaultPodcastRate')) {
    out.defaultPodcastRate = Math.round(clampFiniteNumber(src.defaultPodcastRate, 0.75, 2.0, 1.0) * 100) / 100;
    appliedKeys.push('defaultPodcastRate');
  }
  if (has('continueAudioOnMinimize')) {
    out.continueAudioOnMinimize = normalizeContinueAudioOnMinimize(src.continueAudioOnMinimize);
    appliedKeys.push('continueAudioOnMinimize');
  }

  if (has('followAlong')) {
    out.followAlong = src.followAlong !== false;
    appliedKeys.push('followAlong');
  }
  if (has('defaultSkipSilence')) {
    out.defaultSkipSilence = src.defaultSkipSilence !== false;
    appliedKeys.push('defaultSkipSilence');
  }
  if (has('voiceInputEngine')) {
    out.voiceInputEngine = normalizeVoiceInputEngine(src.voiceInputEngine);
    appliedKeys.push('voiceInputEngine');
  }
  if (has('transcribeModel')) {
    const trm = typeof src.transcribeModel === 'string' ? src.transcribeModel.trim() : '';
    out.transcribeModel = (FREE_TRANSCRIBE_MODELS as readonly string[]).includes(trm)
      ? trm
      : FREE_TRANSCRIBE_MODELS[0];
    appliedKeys.push('transcribeModel');
  }
  if (has('translatedTranscriptEnabled')) {
    out.translatedTranscriptEnabled = src.translatedTranscriptEnabled === true;
    appliedKeys.push('translatedTranscriptEnabled');
  }
  if (has('selectedTtsModel')) {
    const ttsm = typeof src.selectedTtsModel === 'string' ? src.selectedTtsModel.trim() : '';
    out.selectedTtsModel = (FREE_TTS_MODELS as readonly string[]).includes(ttsm)
      ? ttsm
      : FREE_TTS_MODELS[0];
    appliedKeys.push('selectedTtsModel');
  }
  if (has('defaultTtsVoice')) {
    const v = typeof src.defaultTtsVoice === 'string' ? src.defaultTtsVoice.trim() : '';
    out.defaultTtsVoice = v || 'ai:Kore';
    appliedKeys.push('defaultTtsVoice');
  }
  if (has('defaultTtsRate')) {
    out.defaultTtsRate = Math.round(clampFiniteNumber(src.defaultTtsRate, 0.5, 2.0, 1.0) * 100) / 100;
    appliedKeys.push('defaultTtsRate');
  }
  if (has('defaultTtsPitch')) {
    out.defaultTtsPitch = clampPitch(src.defaultTtsPitch);
    appliedKeys.push('defaultTtsPitch');
  }
  if (has('defaultTtsVolume')) {
    out.defaultTtsVolume = Math.round(clampFiniteNumber(src.defaultTtsVolume, 0, 1, 1.0) * 100) / 100;
    appliedKeys.push('defaultTtsVolume');
  }
  if (has('customVoiceProfiles')) {
    out.customVoiceProfiles = normalizeCustomVoiceProfiles(src.customVoiceProfiles);
    appliedKeys.push('customVoiceProfiles');
  }

  if (has('showHistoryBottomTab')) {
    out.showHistoryBottomTab = src.showHistoryBottomTab !== false;
    appliedKeys.push('showHistoryBottomTab');
  }
  if (has('historyPageScope')) {
    out.historyPageScope = normalizeHistoryPageScope(src.historyPageScope);
    appliedKeys.push('historyPageScope');
  }
  if (has('historyTabVisibility')) {
    out.historyTabVisibility = normalizeHistoryTabVisibility(src.historyTabVisibility);
    appliedKeys.push('historyTabVisibility');
  }

  return { settings: out, appliedKeys };
}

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
