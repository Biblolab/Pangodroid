/**
 * Global state: Pangolin connection settings (server, API key, org, site),
 * language and colour theme. Secrets live in expo-secure-store.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import * as SecureStore from 'expo-secure-store';
import { getLocales } from 'expo-localization';
import { PangolinApiClient } from '../api/pangolin';
import {
  resolveLang,
  translate,
  setCurrentLang,
  type AppLang,
  type LangChoice,
  type TransKey,
} from '../i18n/translations';
import type { ConnectionSettings } from '../types';
import { DEFAULT_THEME, isThemeName, type ThemeName } from '../theme/palettes';

const KEY_URL = 'pangolin.baseUrl';
const KEY_API_KEY = 'pangolin.apiKey';
const KEY_ORG_ID = 'pangolin.orgId';
const KEY_ORG_NAME = 'pangolin.orgName';
const KEY_SITE_ID = 'pangolin.siteId';
const KEY_SITE_NAME = 'pangolin.siteName';
const KEY_LANG = 'pangolin.langChoice';
const KEY_THEME = 'pangolin.themeName';

function deviceLanguageCode(): string {
  try {
    return getLocales()[0]?.languageCode ?? 'en';
  } catch {
    return 'en';
  }
}

interface SettingsValue {
  ready: boolean;
  status: 'loading' | 'disconnected' | 'connected';
  settings: ConnectionSettings | null;
  client: PangolinApiClient | null;
  saveConnection: (conn: ConnectionSettings) => Promise<void>;
  disconnect: () => Promise<void>;
  langChoice: LangChoice;
  lang: AppLang;
  setLangChoice: (choice: LangChoice) => Promise<void>;
  themeName: ThemeName;
  setThemeName: (name: ThemeName) => Promise<void>;
  t: (key: TransKey, vars?: Record<string, string | number>) => string;
}

const SettingsContext = createContext<SettingsValue | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<ConnectionSettings | null>(null);
  const [status, setStatus] = useState<'loading' | 'disconnected' | 'connected'>('loading');
  const [langChoice, setLangChoiceState] = useState<LangChoice>('system');
  const [themeName, setThemeNameState] = useState<ThemeName>(DEFAULT_THEME);
  const [ready, setReady] = useState(false);

  const lang = useMemo(
    () => resolveLang(langChoice, deviceLanguageCode()),
    [langChoice],
  );

  useEffect(() => {
    setCurrentLang(lang);
  }, [lang]);

  const t = useCallback(
    (key: TransKey, vars?: Record<string, string | number>) => translate(lang, key, vars),
    [lang],
  );

  const persist = useCallback(async (s: ConnectionSettings) => {
    await SecureStore.setItemAsync(KEY_URL, s.baseUrl);
    await SecureStore.setItemAsync(KEY_API_KEY, s.apiKey);
    await SecureStore.setItemAsync(KEY_ORG_ID, s.orgId);
    await SecureStore.setItemAsync(KEY_ORG_NAME, s.orgName);
    if (s.siteId !== null && s.siteId !== undefined) await SecureStore.setItemAsync(KEY_SITE_ID, String(s.siteId));
    else await SecureStore.deleteItemAsync(KEY_SITE_ID);
    if (s.siteName) await SecureStore.setItemAsync(KEY_SITE_NAME, s.siteName);
    else await SecureStore.deleteItemAsync(KEY_SITE_NAME);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [url, apiKey, orgId, orgName, siteId, siteName, storedLang, storedTheme] =
          await Promise.all([
            SecureStore.getItemAsync(KEY_URL),
            SecureStore.getItemAsync(KEY_API_KEY),
            SecureStore.getItemAsync(KEY_ORG_ID),
            SecureStore.getItemAsync(KEY_ORG_NAME),
            SecureStore.getItemAsync(KEY_SITE_ID),
            SecureStore.getItemAsync(KEY_SITE_NAME),
            SecureStore.getItemAsync(KEY_LANG),
            SecureStore.getItemAsync(KEY_THEME),
          ]);
        if (storedLang === 'en' || storedLang === 'nb' || storedLang === 'es' || storedLang === 'fr' || storedLang === 'system') {
          setLangChoiceState(storedLang);
        }
        if (isThemeName(storedTheme)) setThemeNameState(storedTheme);
        if (url && apiKey && orgId) {
          setSettings({
            baseUrl: url,
            apiKey,
            orgId,
            orgName: orgName || orgId,
            siteId: siteId ? Number(siteId) : null,
            siteName: siteName ?? null,
          });
          setStatus('connected');
        } else {
          setStatus('disconnected');
        }
      } catch {
        setStatus('disconnected');
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const saveConnection = useCallback(
    async (conn: ConnectionSettings) => {
      await persist(conn);
      setSettings(conn);
      setStatus('connected');
    },
    [persist],
  );

  const disconnect = useCallback(async () => {
    await Promise.all([
      SecureStore.deleteItemAsync(KEY_URL),
      SecureStore.deleteItemAsync(KEY_API_KEY),
      SecureStore.deleteItemAsync(KEY_ORG_ID),
      SecureStore.deleteItemAsync(KEY_ORG_NAME),
      SecureStore.deleteItemAsync(KEY_SITE_ID),
      SecureStore.deleteItemAsync(KEY_SITE_NAME),
    ]);
    setSettings(null);
    setStatus('disconnected');
  }, []);

  const setLangChoice = useCallback(async (choice: LangChoice) => {
    await SecureStore.setItemAsync(KEY_LANG, choice);
    setLangChoiceState(choice);
  }, []);

  const setThemeName = useCallback(async (name: ThemeName) => {
    await SecureStore.setItemAsync(KEY_THEME, name);
    setThemeNameState(name);
  }, []);

  const client = useMemo(
    () =>
      settings
        ? new PangolinApiClient({ baseUrl: settings.baseUrl, apiKey: settings.apiKey })
        : null,
    [settings],
  );

  const value = useMemo<SettingsValue>(
    () => ({
      ready,
      status,
      settings,
      client,
      saveConnection,
      disconnect,
      langChoice,
      lang,
      setLangChoice,
      themeName,
      setThemeName,
      t,
    }),
    [ready, status, settings, client, saveConnection, disconnect, langChoice, lang, setLangChoice, themeName, setThemeName, t],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
