import {
  computeTitleComparisonMetrics,
  computeTitleWordDiff,
  type TitleComparableVideo,
  type TitleComparisonMetrics
} from './metrics-and-diff';
import type { AltTitleGenerationMode, ChannelTitleRule } from '../userscript-helpers';

export interface TitleSandboxInput {
  channel: string;
  originalTitle: string;
  dearrowTitle: string;
  aiTitle: string;
  dearrowSimulated: boolean;
  isMusic: boolean;
  isAiGenerated: boolean;
  altTitleMode: AltTitleGenerationMode;
  channelRule: ChannelTitleRule;
}

export interface TitleSandboxPreset {
  id: string;
  label: string;
  input: TitleSandboxInput;
}

export const TITLE_SANDBOX_PRESETS: TitleSandboxPreset[] = [
  {
    id: 'substantive',
    label: 'Clickbait + DeArrow Rewrite',
    input: {
      channel: 'Chip Lab',
      originalTitle: 'THIS GPU CHANGES EVERYTHING!! 🤯',
      dearrowTitle: 'RTX benchmark tests show 22% faster ray tracing',
      aiTitle: 'Benchmarks show 22% ray-tracing speedup and lower power draw at 4K',
      dearrowSimulated: true,
      isMusic: false,
      isAiGenerated: false,
      altTitleMode: 'on',
      channelRule: 'default'
    }
  },
  {
    id: 'format_copy',
    label: 'Format-Only DeArrow Copy',
    input: {
      channel: 'Space Daily',
      originalTitle: 'MARS ROVER FINDS ICE WATER!!',
      dearrowTitle: 'Mars rover finds ice water',
      aiTitle: 'Perseverance spectrometer detects subsurface ice deposits in Jezero Crater',
      dearrowSimulated: true,
      isMusic: false,
      isAiGenerated: false,
      altTitleMode: 'on',
      channelRule: 'default'
    }
  },
  {
    id: 'music_exempt',
    label: 'Music Exemption',
    input: {
      channel: 'Artist VEVO',
      originalTitle: 'Midnight Drive (Official Music Video)',
      dearrowTitle: '',
      aiTitle: 'Synth-pop single featuring neon night driving footage',
      dearrowSimulated: true,
      isMusic: true,
      isAiGenerated: false,
      altTitleMode: 'on',
      channelRule: 'default'
    }
  }
];

export function evaluateTitleSandbox(input: TitleSandboxInput) {
  const channel = input.channel.trim() || 'Sandbox Channel';
  const channelRules: Record<string, 'exempt' | 'force_ai'> = {};
  if (input.channelRule === 'exempt' || input.channelRule === 'force_ai') {
    channelRules[channel.toLowerCase()] = input.channelRule;
  }

  const video: TitleComparableVideo = {
    id: 'sandbox_custom',
    title: input.originalTitle,
    originalTitle: input.originalTitle,
    dearrowTitle: input.dearrowTitle,
    aiTitle: input.aiTitle,
    channel,
    isMusic: input.isMusic,
    isAiGenerated: input.isAiGenerated
  };

  const metrics = computeTitleComparisonMetrics(video, {
    dearrowSimulated: input.dearrowSimulated,
    altTitlesEnabled: input.altTitleMode !== 'off',
    altTitleMode: input.altTitleMode,
    channelRules,
    manualOverride: null,
    dearrowToggledOriginal: false
  });

  const diffs = {
    origToDearrow: metrics.hasDeArrow
      ? computeTitleWordDiff(metrics.originalTitle, metrics.dearrowFormatted)
      : null,
    origToAi: metrics.hasAiTitle
      ? computeTitleWordDiff(metrics.originalTitle, metrics.aiTitleDisplay)
      : null,
    dearrowToAi:
      metrics.hasDeArrow && metrics.hasAiTitle
        ? computeTitleWordDiff(metrics.dearrowFormatted, metrics.aiTitleDisplay)
        : null
  };

  const activeTitle =
    metrics.effectiveDisplayMode === 'ai'
      ? metrics.aiTitleDisplay
      : metrics.effectiveDisplayMode === 'dearrow'
      ? metrics.dearrowFormatted
      : metrics.originalTitle;

  return { metrics, diffs, activeTitle };
}

export const SANDBOX_PRESETS_STORAGE_KEY = 'yt_sim_title_sandbox_presets_v1';
export const MAX_SAVED_SANDBOX_PRESETS = 20;

interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function normalizeSandboxInput(raw: unknown): TitleSandboxInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const altTitleMode: AltTitleGenerationMode =
    obj.altTitleMode === 'manual' || obj.altTitleMode === 'off' ? obj.altTitleMode : 'on';
  const channelRule: ChannelTitleRule =
    obj.channelRule === 'exempt' || obj.channelRule === 'force_ai' ? obj.channelRule : 'default';
  return {
    channel: typeof obj.channel === 'string' ? obj.channel : 'Sandbox Channel',
    originalTitle: typeof obj.originalTitle === 'string' ? obj.originalTitle : '',
    dearrowTitle: typeof obj.dearrowTitle === 'string' ? obj.dearrowTitle : '',
    aiTitle: typeof obj.aiTitle === 'string' ? obj.aiTitle : '',
    dearrowSimulated: typeof obj.dearrowSimulated === 'boolean' ? obj.dearrowSimulated : true,
    isMusic: Boolean(obj.isMusic),
    isAiGenerated: Boolean(obj.isAiGenerated),
    altTitleMode,
    channelRule
  };
}

export function loadSavedSandboxPresets(storage?: StorageLike | null): TitleSandboxPreset[] {
  const store = storage ?? getDefaultStorage();
  if (!store) return [];
  try {
    const raw = store.getItem(SANDBOX_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: TitleSandboxPreset[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? obj.id.trim() : '';
      const label = typeof obj.label === 'string' ? obj.label.trim() : '';
      const input = normalizeSandboxInput(obj.input);
      if (!id || !label || !input) continue;
      out.push({ id, label: label.slice(0, 60), input });
      if (out.length >= MAX_SAVED_SANDBOX_PRESETS) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function persistSavedSandboxPresets(
  presets: TitleSandboxPreset[],
  storage?: StorageLike | null
): boolean {
  const store = storage ?? getDefaultStorage();
  if (!store) return false;
  try {
    store.setItem(
      SANDBOX_PRESETS_STORAGE_KEY,
      JSON.stringify(presets.slice(0, MAX_SAVED_SANDBOX_PRESETS))
    );
    return true;
  } catch {
    return false;
  }
}

export function saveSandboxPreset(
  existing: TitleSandboxPreset[],
  rawLabel: string,
  input: TitleSandboxInput,
  nowMs: number = Date.now()
): TitleSandboxPreset[] {
  const label = rawLabel.trim().slice(0, 60);
  if (!label) return existing;
  const normalized = normalizeSandboxInput(input);
  if (!normalized) return existing;
  const matchIdx = existing.findIndex((p) => p.label.toLowerCase() === label.toLowerCase());
  if (matchIdx >= 0) {
    const next = [...existing];
    next[matchIdx] = { ...next[matchIdx], label, input: normalized };
    return next;
  }
  const suffix = Math.random().toString(36).slice(2, 6);
  const created: TitleSandboxPreset = {
    id: `custom_${nowMs}_${suffix}`,
    label,
    input: normalized
  };
  return [created, ...existing].slice(0, MAX_SAVED_SANDBOX_PRESETS);
}

export function deleteSandboxPreset(
  existing: TitleSandboxPreset[],
  presetId: string
): TitleSandboxPreset[] {
  return existing.filter((p) => p.id !== presetId);
}

