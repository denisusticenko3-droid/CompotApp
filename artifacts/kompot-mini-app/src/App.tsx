import { useState, useCallback, useEffect, useRef } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, Router as WouterRouter } from 'wouter';
import { TelegramProvider } from '@/components/telegram-provider';
import { Layout } from '@/components/layout';
import { Splash } from '@/components/splash';
import { useTelegram } from '@/components/telegram-provider';
import blockedBadge from "@assets/png-transparent-no-symbol-sign-stop-miscellaneous-template-tex_1789627338214.png";
import { getGetProfileQueryKey, getGetUpdateModeQueryKey, useGetProfile, useGetUpdateMode } from "@workspace/api-client-react";
import { RefreshCw } from "lucide-react";
import { t } from "@/lib/i18n";
import "@/components/birthday-effects.css";

import ChatPage from '@/pages/chat';
import ProfilePage from '@/pages/profile';
import LeaderboardPage from '@/pages/leaderboard';
import UserProfilePage from '@/pages/user-profile';
import FriendsPage from '@/pages/friends';

const queryClient = new QueryClient();
const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

function Router() {
  const { user, isBlocked, isDev, webApp, language } = useTelegram();
  const telegramId = user?.id.toString() || "";
  const { data: profile } = useGetProfile(telegramId, { query: { queryKey: getGetProfileQueryKey(telegramId), enabled: Boolean(telegramId), retry: 1 } });
  const { data: updateMode } = useGetUpdateMode({ query: { queryKey: getGetUpdateModeQueryKey(), refetchInterval: 5_000, retry: 1 } });
  const [birthdayCelebration, setBirthdayCelebration] = useState<{ xpAwarded: number; preview: boolean } | null>(null);
  const [newYearStage, setNewYearStage] = useState(false);
  const birthdayRequestStarted = useRef<string | null>(null);
  const showUpdateScreen = Boolean(updateMode?.enabled && !isDev && !profile?.isAdmin);

  useEffect(() => {
    if (!telegramId || !profile || profile.isBot || isBlocked || showUpdateScreen) return;
    const checkBirthday = async () => {
      const day = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/Kyiv", year: "numeric", month: "2-digit", day: "2-digit",
      }).format(new Date());
      if (day < "2026-12-01" || day >= "2027-01-15" || birthdayRequestStarted.current === telegramId) return;
      if (profile.birthdayRewardClaimed && profile.birthdayAnimationSeen) return;
      birthdayRequestStarted.current = telegramId;
      try {
        const response = await fetch(`${BASE_URL}/api/birthday/celebration`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ telegramId }),
        });
        if (!response.ok) {
          if (birthdayRequestStarted.current === telegramId) birthdayRequestStarted.current = null;
          return;
        }
        const result = await response.json() as { showCelebration: boolean; xpAwarded: number };
        if (result.showCelebration) { setNewYearStage(false); setBirthdayCelebration({ xpAwarded: result.xpAwarded, preview: false }); }
        void queryClient.invalidateQueries({ queryKey: getGetProfileQueryKey(telegramId) });
      } catch {
        if (birthdayRequestStarted.current === telegramId) birthdayRequestStarted.current = null;
      }
    };
    void checkBirthday();
    const interval = window.setInterval(() => void checkBirthday(), 30_000);
    return () => window.clearInterval(interval);
  }, [telegramId, profile?.id, profile?.birthdayRewardClaimed, profile?.birthdayAnimationSeen, profile?.isBot, isBlocked, showUpdateScreen]);

  useEffect(() => {
    const showPreview = () => { setNewYearStage(false); setBirthdayCelebration({ xpAwarded: 0, preview: true }); };
    window.addEventListener("kompot:birthday-preview", showPreview);
    return () => window.removeEventListener("kompot:birthday-preview", showPreview);
  }, []);

  if (isBlocked) {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-background px-8 text-center">
        <div className="mb-6 flex h-32 w-32 items-center justify-center rounded-full bg-white shadow-xl">
          <img src={blockedBadge} alt="Blocked" className="h-full w-full object-contain" />
        </div>
        <h1 className="text-xl font-black">Вас заблокував адміністратор</h1>
        <p className="mt-3 max-w-xs text-sm text-muted-foreground">
          Будь ласка, спробуйте подати апеляцію{" "}
          <button
            type="button"
            onClick={() => webApp?.openTelegramLink("https://t.me/Ntytrl") ?? window.open("https://t.me/Ntytrl", "_blank", "noopener,noreferrer")}
            className="font-bold text-primary underline underline-offset-2"
          >
            @Ntytrl
          </button>
        </p>
      </div>
    );
  }
  return (
    <>
      <Layout>
        <Switch>
          <Route path="/" component={ChatPage} />
          <Route path="/profile" component={ProfilePage} />
          <Route path="/friends" component={FriendsPage} />
          <Route path="/leaderboard" component={LeaderboardPage} />
          <Route path="/user/:username" component={UserProfilePage} />
          <Route component={NotFound} />
        </Switch>
      </Layout>
      {showUpdateScreen && (
        <div className="fixed inset-0 z-[100] grid min-h-[100dvh] place-items-center bg-background px-6 text-foreground" role="dialog" aria-modal="true" aria-labelledby="update-mode-title" data-testid="screen-update-mode">
          <div className="flex w-full max-w-sm flex-col items-center text-center">
            <div className="mb-6 grid h-20 w-20 place-items-center rounded-3xl border border-primary/20 bg-primary/10 text-primary">
              <RefreshCw className="h-9 w-9 animate-spin" />
            </div>
            <h1 id="update-mode-title" className="text-2xl font-black tracking-tight">Разработчик делает обновления</h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Ваши данные сохраняются. Все обновления и информация о сроках выхода будут в этом канале:
            </p>
            <a
              href="https://t.me/Compotbots"
              target="_blank"
              rel="noopener noreferrer"
              onClick={(event) => {
                if (webApp) {
                  event.preventDefault();
                  webApp.openTelegramLink("https://t.me/Compotbots");
                }
              }}
              className="mt-5 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground"
              data-testid="link-update-channel"
            >
              t.me/Compotbots
            </a>
          </div>
        </div>
      )}
      {birthdayCelebration && !showUpdateScreen && (
        <div className="fixed inset-0 z-[110] grid place-items-center overflow-hidden bg-gradient-to-b from-slate-950/95 to-sky-950/95 px-5 text-white backdrop-blur-md" role="dialog" aria-modal="true" aria-labelledby="birthday-title" data-testid="birthday-celebration">
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {Array.from({ length: 36 }, (_, index) => (
              <span
                key={index}
                className="ny-snowflake"
                style={{
                  left: `${(index * 37) % 100}%`,
                  animationDelay: `${(index % 8) * 0.7}s`,
                  animationDuration: `${6 + (index % 5)}s`,
                }}
              >
                {index % 3 === 0 ? "❄" : index % 3 === 1 ? "❅" : "❆"}
              </span>
            ))}
          </div>
          {!newYearStage ? (
          <div className="relative z-10 max-w-sm rounded-3xl border border-sky-200/30 bg-white/10 p-7 text-center shadow-2xl backdrop-blur-xl">
            <div className="mb-3 text-5xl" aria-hidden="true">🎂</div>
            <h1 id="birthday-title" className="text-3xl font-black tracking-tight">{t(language, "birthdayHeadline")}</h1>
            <p className="mt-2 text-lg font-bold text-sky-200">{t(language, "birthdayGreeting")}</p>
            <p className="mt-4 text-sm text-white/85">
              {birthdayCelebration.preview
                ? t(language, "birthdayPreviewOnly")
                : t(language, "birthdayRewardNotice").replace("{xp}", birthdayCelebration.xpAwarded.toLocaleString())}
            </p>
            <button type="button" onClick={() => setNewYearStage(true)} className="mt-6 rounded-xl bg-sky-200 px-5 py-3 text-sm font-black text-slate-900" data-testid="button-close-birthday">
              {t(language, "continue")}
            </button>
          </div>
          ) : (
          <div className="relative z-10 max-w-sm rounded-3xl border border-sky-200/30 bg-white/10 p-7 text-center shadow-2xl backdrop-blur-xl" data-testid="newyear-celebration">
            <div className="mb-3 text-5xl" aria-hidden="true">🎄</div>
            <h1 className="text-3xl font-black tracking-tight">{t(language, "newYearHeadline")}</h1>
            <p className="mt-4 text-sm text-white/85">{t(language, "newYearWish")}</p>
            <button type="button" onClick={() => { setBirthdayCelebration(null); setNewYearStage(false); }} className="mt-6 rounded-xl bg-sky-200 px-5 py-3 text-sm font-black text-slate-900" data-testid="button-close-newyear">
              {t(language, "continue")}
            </button>
          </div>
          )}
        </div>
      )}
    </>
  );
}

function App() {
  const [splashDone, setSplashDone] = useState(false);
  const handleSplashDone = useCallback(() => setSplashDone(true), []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          {!splashDone && <Splash onDone={handleSplashDone} />}
          <TelegramProvider>
            <Router />
          </TelegramProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
