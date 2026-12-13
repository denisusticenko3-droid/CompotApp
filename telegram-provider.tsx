import { createContext, useContext, useEffect, useState, useRef, ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useUpsertProfile, getGetProfileQueryKey } from '@workspace/api-client-react';

interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
}

interface WebApp {
  initDataUnsafe: { user?: TelegramUser };
  themeParams: Record<string, string>;
  ready: () => void;
  expand: () => void;
  close: () => void;
  openLink: (url: string) => void;
  openTelegramLink: (url: string) => void;
}

export interface TelegramContextType {
  webApp: WebApp | null;
  user: TelegramUser | null;
  isDev: boolean;
  isBlocked: boolean;
  setIsBlocked: (blocked: boolean) => void;
  language: LangCode;
  setLanguage: (language: LangCode) => void;
}

const TelegramContext = createContext<TelegramContextType | undefined>(undefined);

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, '') || '';
const THEME_NAMES = ['dark', 'white', 'gray', 'midnight', 'sunset'] as const;
type SavedTheme = (typeof THEME_NAMES)[number];
export const LANGUAGES = ['en', 'uk', 'ru', 'de', 'fr', 'es', 'pl', 'cs', 'be', 'kk'] as const;
export type LangCode = (typeof LANGUAGES)[number];

export function TelegramProvider({ children }: { children: ReactNode }) {
  const [webApp, setWebApp] = useState<WebApp | null>(null);
  const [user, setUser] = useState<TelegramUser | null>(null);
  const [isDev, setIsDev] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [language, setLanguageState] = useState<LangCode>('en');
  const upsertProfile = useUpsertProfile();
  const queryClient = useQueryClient();
  const heartbeatIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const applyTheme = (theme: string | null | undefined) => {
    if (theme && theme !== 'dark' && THEME_NAMES.includes(theme as SavedTheme)) {
      document.documentElement.setAttribute('data-theme', theme);
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  };

  const sendHeartbeat = async (telegramId: string) => {
    try {
      await fetch(`${BASE_URL}/api/profile/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ telegramId }),
      });
    } catch { /* ignore */ }
  };

  useEffect(() => {
    const tg = (window as any).Telegram?.WebApp;
    let currentUser: TelegramUser | null = null;

    if (tg?.initDataUnsafe?.user) {
      tg.ready();
      tg.expand();
      setWebApp(tg);
      currentUser = tg.initDataUnsafe.user as TelegramUser;

      if (tg.themeParams) {
        // Keep the app's saved theme authoritative. Telegram's colors used to
        // be written as inline CSS variables here, which overrode dark/white/gray.
      }
    } else {
      currentUser = {
        id: 123456789,
        first_name: 'Dev',
        last_name: 'User',
        username: 'Dev',
        language_code: 'en',
        photo_url: undefined,
      };
      setIsDev(true);
    }

    setUser(currentUser);

    if (currentUser) {
      const tid = currentUser.id.toString();
      const localTheme = localStorage.getItem(`kompot-theme:${tid}`);
      if (localTheme) applyTheme(localTheme);
      upsertProfile.mutate({
        data: {
          telegramId: tid,
          firstName: currentUser.first_name,
          lastName: currentUser.last_name || null,
          username: currentUser.username || null,
          photoUrl: currentUser.photo_url || null,
          lang: (LANGUAGES.includes(currentUser.language_code as LangCode)
            ? currentUser.language_code 
            : 'en') as LangCode,
        }
      }, {
        onSuccess: (profile) => {
          queryClient.setQueryData(getGetProfileQueryKey(tid), profile);
          setIsBlocked(Boolean(profile.isBlocked));
          const savedLanguage = LANGUAGES.includes(profile.lang as LangCode)
            ? profile.lang as LangCode
            : 'en';
          setLanguageState(savedLanguage);
          // Keep a locally selected theme visible while the profile is syncing.
          const serverTheme = profile.theme === 'dark' && localTheme
            ? localTheme
            : profile.theme;
          applyTheme(serverTheme);
          if (serverTheme && THEME_NAMES.includes(serverTheme as SavedTheme)) {
            localStorage.setItem(`kompot-theme:${tid}`, serverTheme);
          }
        }
      });

      // Heartbeat on load and every 60 seconds
      sendHeartbeat(tid);
      heartbeatIntervalRef.current = setInterval(() => sendHeartbeat(tid), 60_000);
    }

    return () => {
      if (heartbeatIntervalRef.current) clearInterval(heartbeatIntervalRef.current);
    };
  // Initialize once. The mutation object returned by TanStack Query is not
  // referentially stable; including it here would re-register the provider on
  // every render and create an update loop.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setLanguage = (nextLanguage: LangCode) => {
    setLanguageState(nextLanguage);
    if (!user?.id) return;
    void fetch(`${BASE_URL}/api/profile/patch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ telegramId: user.id.toString(), lang: nextLanguage }),
    }).then(async (response) => {
      if (!response.ok) throw new Error('Could not save language');
      const profile = await response.json();
      queryClient.setQueryData(getGetProfileQueryKey(user.id.toString()), profile);
    }).catch(() => {
      // Keep the selected language in the UI; the next profile refresh retries.
    });
  };

  return (
    <TelegramContext.Provider value={{ webApp, user, isDev, isBlocked, setIsBlocked, language, setLanguage }}>
      {children}
    </TelegramContext.Provider>
  );
}

export function useTelegram() {
  const context = useContext(TelegramContext);
  if (!context) throw new Error('useTelegram must be used within TelegramProvider');
  return context;
}
