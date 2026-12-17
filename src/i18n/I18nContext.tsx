import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { Locale, LocalizedText } from '../types/game';
import { pickLocalized, UI_STRINGS } from './translations';

export interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  pick: (text: LocalizedText) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export interface I18nProviderProps {
  initialLocale?: Locale;
  locale?: Locale;
  onLocaleChange?: (locale: Locale) => void;
  children: React.ReactNode;
}

export function I18nProvider({
  initialLocale = 'zh-TW',
  locale: controlledLocale,
  onLocaleChange,
  children,
}: I18nProviderProps) {
  const [internalLocale, setInternalLocale] = useState<Locale>(
    controlledLocale ?? initialLocale,
  );

  useEffect(() => {
    if (controlledLocale !== undefined && controlledLocale !== internalLocale) {
      setInternalLocale(controlledLocale);
    }
  }, [controlledLocale, internalLocale]);

  const activeLocale = controlledLocale ?? internalLocale;

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = activeLocale;
      const title = UI_STRINGS['app.title']?.[activeLocale];
      if (title) {
        document.title = title;
      }
    }
  }, [activeLocale]);

  const setLocale = useCallback(
    (next: Locale) => {
      setInternalLocale(next);
      onLocaleChange?.(next);
    },
    [onLocaleChange],
  );

  const t = useCallback(
    (key: string, params?: Record<string, string | number>): string => {
      const entry = UI_STRINGS[key];
      let text = entry
        ? (entry[activeLocale] ?? entry.en ?? entry['zh-TW'] ?? key)
        : key;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          text = text.replaceAll(`{${k}}`, String(v));
        }
      }
      return text;
    },
    [activeLocale],
  );

  const pick = useCallback(
    (text: LocalizedText): string => pickLocalized(text, activeLocale),
    [activeLocale],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      locale: activeLocale,
      setLocale,
      t,
      pick,
    }),
    [activeLocale, setLocale, t, pick],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside an <I18nProvider>');
  }
  return ctx;
}
