import { createEffect, createSignal, on } from 'solid-js';
import {
  FREE_LIVE_MODELS,
  FREE_TRANSCRIBE_MODELS,
  FREE_TRANSLATE_MODELS,
  FREE_TTS_MODELS,
  buildDefaultPodcastHosts,
  clampPitch,
  normalizeAutoFactCheckSetting,
  normalizeCustomPromptTemplates,
  normalizeCustomVoiceProfiles,
  normalizeOutputLanguage,
  normalizePodcastHostCount,
  normalizePodcastSynthesisMode,
  normalizeVoiceInputEngine,
  resolveActivePromptTemplate,
  type CustomVoiceProfile,
  type PodcastHost,
  type PodcastSynthesisMode,
  type SummaryPromptTemplate,
  type VoiceInputEngine
} from '../utils/userscript-helpers';
import { getBrowserLocalStorage, safeSimSetString } from '../utils/simulator-storage';
import type { StoredApiKeyEntry, SummaryDefaultOpts } from '../components/SettingsModal';

function readString(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function readClampedFloat(key: string, fallback: number, min: number, max: number): number {
  try {
    const n = parseFloat(localStorage.getItem(key) || String(fallback));
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Centralizes persisted simulator preferences (models, language, readability,
 * podcast defaults, TTS defaults, API keys, custom models, and voice profiles).
 */
export function useSimPreferences(defaultSummaryOpts: SummaryDefaultOpts) {
  const [defaultSummaryModel, setDefaultSummaryModel] = createSignal<string>(
    readString('yt_default_summary_model', 'gemini-3.8-flash')
  );
  createEffect(on(() => [defaultSummaryModel()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_summary_model', defaultSummaryModel());
  }));

  const [defaultSummarySource, setDefaultSummarySource] = createSignal<'video' | 'text'>((() => {
    try {
      return localStorage.getItem('yt_default_summary_source') === 'text' ? 'text' : 'video';
    } catch {
      return 'video';
    }
  })());
  createEffect(on(() => [defaultSummarySource()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_summary_source', defaultSummarySource());
  }));

  const [outputLanguage, setOutputLanguage] = createSignal<string>((() => {
    try {
      return normalizeOutputLanguage(localStorage.getItem('yt_output_language') || 'English');
    } catch {
      return 'English';
    }
  })());
  createEffect(on(() => [outputLanguage()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_output_language', normalizeOutputLanguage(outputLanguage()));
  }));

  const [autoStartSummary, setAutoStartSummary] = createSignal<boolean>((() => {
    try {
      return localStorage.getItem('yt_auto_start_summary') !== 'false';
    } catch {
      return true;
    }
  })());
  createEffect(on(() => [autoStartSummary()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_auto_start_summary', String(autoStartSummary()));
  }));

  const [summaryDefaults, setSummaryDefaults] = createSignal<SummaryDefaultOpts>((() => {
    try {
      const raw = localStorage.getItem('yt_summary_default_opts');
      if (!raw) return defaultSummaryOpts;
      const parsed = JSON.parse(raw);
      return {
        ...defaultSummaryOpts,
        ...parsed,
        autoFactCheck: normalizeAutoFactCheckSetting(parsed?.autoFactCheck)
      };
    } catch {
      return defaultSummaryOpts;
    }
  })());
  createEffect(on(() => [summaryDefaults()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_summary_default_opts', JSON.stringify(summaryDefaults()));
  }));

  const [defaultReadabilityTheme, setDefaultReadabilityTheme] = createSignal<'system' | 'light' | 'sepia' | 'dark'>((() => {
    try {
      const v = localStorage.getItem('yt_default_readability_theme');
      return v === 'light' || v === 'sepia' || v === 'dark' ? v : 'system';
    } catch {
      return 'system';
    }
  })());
  createEffect(on(() => [defaultReadabilityTheme()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_readability_theme', defaultReadabilityTheme());
  }));

  const [defaultSyncYouTubeTheme, setDefaultSyncYouTubeTheme] = createSignal<boolean>((() => {
    try {
      return localStorage.getItem('yt_default_sync_yt_theme') !== 'false';
    } catch {
      return true;
    }
  })());
  createEffect(on(() => [defaultSyncYouTubeTheme()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_sync_yt_theme', String(defaultSyncYouTubeTheme()));
  }));

  const [defaultPodcastHostCount, setDefaultPodcastHostCount] = createSignal<number>((() => {
    try {
      return normalizePodcastHostCount(Number(localStorage.getItem('yt_default_podcast_host_count') || 2));
    } catch {
      return 2;
    }
  })());
  const [defaultPodcastHosts, setDefaultPodcastHosts] = createSignal<PodcastHost[]>((() => {
    try {
      const cnt = normalizePodcastHostCount(Number(localStorage.getItem('yt_default_podcast_host_count') || 2));
      const raw = localStorage.getItem('yt_default_podcast_hosts');
      return buildDefaultPodcastHosts(cnt, raw ? JSON.parse(raw) : undefined);
    } catch {
      return buildDefaultPodcastHosts(2);
    }
  })());
  createEffect(on(() => [defaultPodcastHostCount(), defaultPodcastHosts()], () => {
    const simStorage = getBrowserLocalStorage();
    safeSimSetString(simStorage, 'yt_default_podcast_host_count', String(defaultPodcastHostCount()));
    safeSimSetString(simStorage, 'yt_default_podcast_hosts', JSON.stringify(defaultPodcastHosts()));
  }));

  const [podcastSynthesisMode, setPodcastSynthesisMode] = createSignal<PodcastSynthesisMode>((() => {
    try {
      return normalizePodcastSynthesisMode(localStorage.getItem('yt_podcast_synthesis_mode'));
    } catch {
      return 'gemini_tts';
    }
  })());
  createEffect(on(() => [podcastSynthesisMode()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_podcast_synthesis_mode', podcastSynthesisMode());
  }));

  const [defaultPodcastRate, setDefaultPodcastRate] = createSignal<number>(
    readClampedFloat('yt_default_podcast_rate', 1.0, 0.75, 2.0)
  );
  createEffect(on(() => [defaultPodcastRate()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_podcast_rate', String(defaultPodcastRate()));
  }));

  const [defaultSkipSilence, setDefaultSkipSilence] = createSignal<boolean>((() => {
    try {
      return localStorage.getItem('yt_default_skip_silence') !== 'false';
    } catch {
      return true;
    }
  })());
  createEffect(on(() => [defaultSkipSilence()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_skip_silence', String(defaultSkipSilence()));
  }));

  const [voiceInputEngine, setVoiceInputEngine] = createSignal<VoiceInputEngine>((() => {
    try {
      return normalizeVoiceInputEngine(localStorage.getItem('yt_voice_input_engine'));
    } catch {
      return 'browser';
    }
  })());
  createEffect(on(() => [voiceInputEngine()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_voice_input_engine', voiceInputEngine());
  }));

  const [defaultTtsVoice, setDefaultTtsVoice] = createSignal<string>(
    readString('yt_default_tts_voice', 'ai:Kore')
  );
  createEffect(on(() => [defaultTtsVoice()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_tts_voice', defaultTtsVoice());
  }));

  const [defaultTtsRate, setDefaultTtsRate] = createSignal<number>(
    readClampedFloat('yt_default_tts_rate', 1.0, 0.5, 2.0)
  );
  createEffect(on(() => [defaultTtsRate()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_tts_rate', String(defaultTtsRate()));
  }));

  const [defaultTtsPitch, setDefaultTtsPitch] = createSignal<number>((() => {
    try {
      const n = parseFloat(localStorage.getItem('lastTtsPitch') || '1.0');
      return Number.isFinite(n) ? clampPitch(n) : 1.0;
    } catch {
      return 1.0;
    }
  })());
  createEffect(on(() => [defaultTtsPitch()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'lastTtsPitch', String(defaultTtsPitch()));
  }));

  const [defaultTtsVolume, setDefaultTtsVolume] = createSignal<number>(
    readClampedFloat('yt_default_tts_volume', 1.0, 0, 1)
  );
  createEffect(on(() => [defaultTtsVolume()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_default_tts_volume', String(defaultTtsVolume()));
  }));

  const [simApiKeys, setSimApiKeys] = createSignal<StoredApiKeyEntry[]>((() => {
    try {
      const raw = localStorage.getItem('yt_sim_api_keys');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  })());
  createEffect(on(() => [simApiKeys()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_sim_api_keys', JSON.stringify(simApiKeys()));
  }));

  const [customModels, setCustomModels] = createSignal<string[]>((() => {
    try {
      const raw = localStorage.getItem('yt_custom_models');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  })());
  createEffect(on(() => [customModels()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_custom_models', JSON.stringify(customModels()));
  }));

  const [decisionCoordinatorEnabled, setDecisionCoordinatorEnabled] = createSignal<boolean>((() => {
    try {
      return localStorage.getItem('yt_decision_coordinator_enabled') !== 'false';
    } catch {
      return true;
    }
  })());
  createEffect(on(() => [decisionCoordinatorEnabled()], () => {
    safeSimSetString(
      getBrowserLocalStorage(),
      'yt_decision_coordinator_enabled',
      String(decisionCoordinatorEnabled())
    );
  }));
  const [decisionCoordinatorSessionUnavailable, setDecisionCoordinatorSessionUnavailable] =
    createSignal<boolean>(false);

  const [transcribeModel, setTranscribeModel] = createSignal<string>(
    readString('yt_transcribe_model', FREE_TRANSCRIBE_MODELS[0])
  );
  createEffect(on(() => [transcribeModel()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_transcribe_model', transcribeModel());
  }));

  const [translatedTranscriptEnabled, setTranslatedTranscriptEnabled] = createSignal<boolean>((() => {
    try {
      return localStorage.getItem('yt_translated_transcript_enabled') === 'true';
    } catch {
      return false;
    }
  })());
  createEffect(on(() => [translatedTranscriptEnabled()], () => {
    safeSimSetString(
      getBrowserLocalStorage(),
      'yt_translated_transcript_enabled',
      String(translatedTranscriptEnabled())
    );
  }));

  const [translateModel, setTranslateModel] = createSignal<string>(
    readString('yt_translate_model', FREE_TRANSLATE_MODELS[0])
  );
  createEffect(on(() => [translateModel()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_translate_model', translateModel());
  }));

  const [translateTargetLang, setTranslateTargetLang] = createSignal<string>(
    readString('yt_translate_target_lang', 'Spanish')
  );
  createEffect(on(() => [translateTargetLang()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_translate_target_lang', translateTargetLang());
  }));

  const [selectedTtsModel, setSelectedTtsModel] = createSignal<string>(
    readString('yt_tts_model', FREE_TTS_MODELS[0])
  );
  createEffect(on(() => [selectedTtsModel()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_tts_model', selectedTtsModel());
  }));

  const [liveFollowUpModel, setLiveFollowUpModel] = createSignal<string>(
    readString('yt_live_followup_model', FREE_LIVE_MODELS[0])
  );
  createEffect(on(() => [liveFollowUpModel()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_live_followup_model', liveFollowUpModel());
  }));

  const [customVoiceProfiles, setCustomVoiceProfiles] = createSignal<CustomVoiceProfile[]>((() => {
    try {
      const raw = localStorage.getItem('yt_custom_voice_profiles');
      return raw ? normalizeCustomVoiceProfiles(JSON.parse(raw)) : [];
    } catch {
      return [];
    }
  })());
  createEffect(on(() => [customVoiceProfiles()], () => {
    safeSimSetString(
      getBrowserLocalStorage(),
      'yt_custom_voice_profiles',
      JSON.stringify(customVoiceProfiles())
    );
  }));

  const [customPromptTemplates, setCustomPromptTemplates] = createSignal<SummaryPromptTemplate[]>((() => {
    try {
      const raw = localStorage.getItem('yt_custom_prompt_templates');
      return raw ? normalizeCustomPromptTemplates(JSON.parse(raw)) : [];
    } catch {
      return [];
    }
  })());
  createEffect(on(() => [customPromptTemplates()], () => {
    safeSimSetString(
      getBrowserLocalStorage(),
      'yt_custom_prompt_templates',
      JSON.stringify(normalizeCustomPromptTemplates(customPromptTemplates()))
    );
  }));

  const [activePromptTemplateId, setActivePromptTemplateId] = createSignal<string>((() => {
    try {
      const rawId = localStorage.getItem('yt_active_prompt_template_id') || '';
      const active = resolveActivePromptTemplate(rawId, customPromptTemplates());
      return active ? active.id : '';
    } catch {
      return '';
    }
  })());
  createEffect(on(() => [activePromptTemplateId(), customPromptTemplates()], () => {
    const active = resolveActivePromptTemplate(activePromptTemplateId(), customPromptTemplates());
    safeSimSetString(getBrowserLocalStorage(), 'yt_active_prompt_template_id', active ? active.id : '');
  }));

  return {
    defaultSummaryModel,
    setDefaultSummaryModel,
    defaultSummarySource,
    setDefaultSummarySource,
    outputLanguage,
    setOutputLanguage,
    autoStartSummary,
    setAutoStartSummary,
    summaryDefaults,
    setSummaryDefaults,
    defaultReadabilityTheme,
    setDefaultReadabilityTheme,
    defaultSyncYouTubeTheme,
    setDefaultSyncYouTubeTheme,
    defaultPodcastHostCount,
    setDefaultPodcastHostCount,
    defaultPodcastHosts,
    setDefaultPodcastHosts,
    podcastSynthesisMode,
    setPodcastSynthesisMode,
    defaultPodcastRate,
    setDefaultPodcastRate,
    defaultSkipSilence,
    setDefaultSkipSilence,
    voiceInputEngine,
    setVoiceInputEngine,
    defaultTtsVoice,
    setDefaultTtsVoice,
    defaultTtsRate,
    setDefaultTtsRate,
    defaultTtsPitch,
    setDefaultTtsPitch,
    defaultTtsVolume,
    setDefaultTtsVolume,
    simApiKeys,
    setSimApiKeys,
    customModels,
    setCustomModels,
    decisionCoordinatorEnabled,
    setDecisionCoordinatorEnabled,
    decisionCoordinatorSessionUnavailable,
    setDecisionCoordinatorSessionUnavailable,
    transcribeModel,
    setTranscribeModel,
    translatedTranscriptEnabled,
    setTranslatedTranscriptEnabled,
    translateModel,
    setTranslateModel,
    translateTargetLang,
    setTranslateTargetLang,
    selectedTtsModel,
    setSelectedTtsModel,
    liveFollowUpModel,
    setLiveFollowUpModel,
    customVoiceProfiles,
    setCustomVoiceProfiles,
    customPromptTemplates,
    setCustomPromptTemplates,
    activePromptTemplateId,
    setActivePromptTemplateId
  };
}
