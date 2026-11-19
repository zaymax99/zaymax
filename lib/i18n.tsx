import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { polishTranslationFor } from "./i18n-pl";
import { COLD_START_BUDGET_MS } from "./startup-motion";

export type AppLanguage = "de" | "en" | "pl";
export type AppLocale = "de-DE" | "en-US" | "pl-PL";

type LanguageContextValue = {
  language: AppLanguage;
  locale: AppLocale;
  ready: boolean;
  setLanguage: (language: AppLanguage) => Promise<void>;
  applyStoredLanguage: (language: AppLanguage) => void;
  t: (german: string, english: string, polish?: string) => string;
};

export const LANGUAGE_STORAGE_KEY = "zaymax.language.v1";

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>("de");
  const [ready, setReady] = useState(false);
  const revision = useRef(0);

  useEffect(() => {
    const request = ++revision.current;
    let mounted = true;
    // A stalled preference read must not keep the complete navigation tree
    // unmounted indefinitely. Usually the saved language wins before this limit.
    const deadline = setTimeout(() => {
      if (mounted) setReady(true);
    }, COLD_START_BUDGET_MS);
    void AsyncStorage.getItem(LANGUAGE_STORAGE_KEY)
      .then((saved) => {
        if (mounted && request === revision.current)
          setLanguageState(saved === "en" || saved === "pl" ? saved : "de");
      })
      .catch(() => {
        // Retain the current/default language; a late failure is not a choice.
      })
      .finally(() => {
        clearTimeout(deadline);
        if (mounted) setReady(true);
      });
    return () => {
      mounted = false;
      clearTimeout(deadline);
    };
  }, []);

  const setLanguage = useCallback(async (nextLanguage: AppLanguage) => {
    const request = ++revision.current;
    await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
    if (request === revision.current) setLanguageState(nextLanguage);
  }, []);

  const applyStoredLanguage = useCallback((nextLanguage: AppLanguage) => {
    revision.current += 1;
    setLanguageState(nextLanguage);
    setReady(true);
  }, []);

  const t = useCallback(
    (german: string, english: string, polish?: string) =>
      translate(german, english, language, polish),
    [language],
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      locale: appLocaleForLanguage(language),
      ready,
      setLanguage,
      // Restore/reset already committed storage. Reflect that validated value
      // without a second write that could fail after the data operation succeeds.
      applyStoredLanguage,
      t,
    }),
    [language, ready, setLanguage, applyStoredLanguage, t],
  );

  return (
    <LanguageContext.Provider value={value}>
      {ready ? children : null}
    </LanguageContext.Provider>
  );
}

export function appLocaleForLanguage(language: AppLanguage): AppLocale {
  if (language === "pl") return "pl-PL";
  return language === "de" ? "de-DE" : "en-US";
}

export function usesDecimalComma(language: AppLanguage) {
  return language === "de" || language === "pl";
}

export function translate(
  german: string,
  english: string,
  language: AppLanguage,
  polish?: string,
) {
  if (language === "de") return german;
  if (language === "en") return english;
  return polish ?? polishTranslationFor(german) ?? english;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context)
    throw new Error("useLanguage must be used within LanguageProvider");
  return context;
}
