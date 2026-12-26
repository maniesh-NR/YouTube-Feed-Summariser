import { createEffect, createMemo, createSignal, on, onCleanup, onMount } from 'solid-js';
import {
  ACCENT_CSS_VAR_KEYS,
  DEFAULT_GENERATED_TEXT_PREFS,
  DEFAULT_UI_FORMATTING_PREFS,
  clampWindowBounds,
  normalizeAccentColorHex,
  normalizeAppThemeMode,
  normalizeContinueAudioOnMinimize,
  normalizeGeneratedTextPrefs,
  normalizeUiFormattingPrefs,
  resolveAccentCssVars,
  resolveEffectiveAppTheme,
  resolveFormattingCssVars,
  type AppThemeMode,
  type EffectiveTheme,
  type GeneratedTextFormattingPrefs,
  type UiFormattingPrefs,
  type WindowBounds
} from '../utils/userscript-helpers';
import { computeDefaultSettingsBounds } from '../utils/simulator-title-synth';
import { getBrowserLocalStorage, safeSimSetString } from '../utils/simulator-storage';

export function useSimThemeAndChrome(announceLive: (msg: string) => void) {
  const [appThemeMode, setAppThemeMode] = createSignal<AppThemeMode>(
    (() => {
      try {
        return normalizeAppThemeMode(localStorage.getItem('yt_app_theme_mode'));
      } catch {
        return 'system';
      }
    })()
  );
  const [systemPrefersDark, setSystemPrefersDark] = createSignal<boolean>(
    (() => {
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        return window.matchMedia('(prefers-color-scheme: dark)').matches;
      }
      return false;
    })()
  );

  onMount(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPrefersDark(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    onCleanup(() => mq.removeEventListener('change', onChange));
  });

  const effectiveTheme = createMemo<EffectiveTheme>(() =>
    resolveEffectiveAppTheme(appThemeMode(), systemPrefersDark())
  );

  createEffect(
    on(
      () => [appThemeMode(), effectiveTheme()],
      () => {
        const root = document.documentElement;
        root.classList.toggle('dark', effectiveTheme() === 'dark');
        root.dataset.appThemeMode = appThemeMode();
        root.dataset.appTheme = effectiveTheme();
        root.style.colorScheme = effectiveTheme();
        safeSimSetString(getBrowserLocalStorage(), 'yt_app_theme_mode', appThemeMode());
      }
    )
  );

  const handleSetAppThemeMode = (nextMode: AppThemeMode) => {
    const normalized = normalizeAppThemeMode(nextMode);
    setAppThemeMode(normalized);
    announceLive(`Appearance switched to ${normalized} mode`);
  };

  const [uiFormatting, setUiFormatting] = createSignal<UiFormattingPrefs>(
    (() => {
      try {
        const raw = localStorage.getItem('yt_ui_formatting');
        return normalizeUiFormattingPrefs(raw ? JSON.parse(raw) : DEFAULT_UI_FORMATTING_PREFS);
      } catch {
        return DEFAULT_UI_FORMATTING_PREFS;
      }
    })()
  );
  const [genFormatting, setGenFormatting] = createSignal<GeneratedTextFormattingPrefs>(
    (() => {
      try {
        const raw = localStorage.getItem('yt_gen_formatting');
        return normalizeGeneratedTextPrefs(raw ? JSON.parse(raw) : DEFAULT_GENERATED_TEXT_PREFS);
      } catch {
        return DEFAULT_GENERATED_TEXT_PREFS;
      }
    })()
  );

  createEffect(
    on(
      () => [uiFormatting(), genFormatting()],
      () => {
        const resolved = resolveFormattingCssVars(uiFormatting(), genFormatting());
        if (typeof document !== 'undefined') {
          const root = document.documentElement;
          for (const [k, v] of Object.entries(resolved.vars)) {
            root.style.setProperty(k, v);
          }
        }
        const simStorage = getBrowserLocalStorage();
        safeSimSetString(simStorage, 'yt_ui_formatting', JSON.stringify(uiFormatting()));
        safeSimSetString(simStorage, 'yt_gen_formatting', JSON.stringify(genFormatting()));
      }
    )
  );

  const [uiAccentColor, setUiAccentColor] = createSignal<string>(
    (() => {
      try {
        return normalizeAccentColorHex(localStorage.getItem('yt_ui_accent_color'));
      } catch {
        return '';
      }
    })()
  );

  createEffect(
    on(
      () => [uiAccentColor(), effectiveTheme()],
      () => {
        if (typeof document !== 'undefined') {
          const root = document.documentElement;
          const vars = resolveAccentCssVars(uiAccentColor(), effectiveTheme());
          for (const k of ACCENT_CSS_VAR_KEYS) {
            if (k in vars) {
              root.style.setProperty(k, vars[k]);
            } else {
              root.style.removeProperty(k);
            }
          }
          root.dataset.uiAccent = uiAccentColor() || 'default';
        }
        safeSimSetString(getBrowserLocalStorage(), 'yt_ui_accent_color', uiAccentColor());
      }
    )
  );

  const [continueAudioOnMinimize, setContinueAudioOnMinimize] = createSignal<boolean>(
    (() => {
      try {
        const raw = localStorage.getItem('yt_continue_audio_on_minimize');
        return raw === null ? true : normalizeContinueAudioOnMinimize(raw);
      } catch {
        return true;
      }
    })()
  );

  createEffect(
    on(
      () => [continueAudioOnMinimize()],
      () => {
        safeSimSetString(
          getBrowserLocalStorage(),
          'yt_continue_audio_on_minimize',
          String(continueAudioOnMinimize())
        );
      }
    )
  );

  const [settingsBounds, setSettingsBounds] = createSignal<WindowBounds>(
    (() => {
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
      try {
        const raw = localStorage.getItem('yt_settings_bounds');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed.width === 'number' && typeof parsed.height === 'number') {
            return clampWindowBounds(parsed, { width: vw, height: vh }, 360, 340);
          }
        }
      } catch {}
      return computeDefaultSettingsBounds(vw, vh);
    })()
  );
  createEffect(
    on(
      () => [settingsBounds()],
      () => {
        safeSimSetString(getBrowserLocalStorage(), 'yt_settings_bounds', JSON.stringify(settingsBounds()));
      }
    )
  );

  return {
    appThemeMode,
    setAppThemeMode,
    effectiveTheme,
    handleSetAppThemeMode,
    uiFormatting,
    setUiFormatting,
    genFormatting,
    setGenFormatting,
    uiAccentColor,
    setUiAccentColor,
    continueAudioOnMinimize,
    setContinueAudioOnMinimize,
    settingsBounds,
    setSettingsBounds
  };
}
