import { Link, useLocation } from "wouter";
import { MessageCircle, User, Trophy, Users } from "lucide-react";
import { getGetProfileQueryKey, useGetFriendUnreadCount, useGetOnlineStats, useGetProfile } from "@workspace/api-client-react";
import { useTelegram } from "./telegram-provider";
import { t } from "@/lib/i18n";

export function BottomNav() {
  const [location] = useLocation();
  const { language, user } = useTelegram();
  const telegramId = user?.id.toString() || "";
  const { data: profile } = useGetProfile(telegramId, { query: { queryKey: getGetProfileQueryKey(telegramId), enabled: Boolean(user?.id), retry: 1 } });
  const isIosStyle = profile?.bottomNavStyle === "ios";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: stats } = useGetOnlineStats({ query: { refetchInterval: 30_000 } } as any);
  const { data: unread } = useGetFriendUnreadCount(
    { telegramId: user?.id.toString() || "0" },
    { query: { enabled: Boolean(user?.id), refetchInterval: 5_000 } } as any,
  );

  const navItems = [
    { href: "/", icon: MessageCircle, label: t(language, "chat") },
    { href: "/leaderboard", icon: Trophy, label: t(language, "leaderboard") },
    { href: "/profile", icon: User, label: t(language, "profile") },
    { href: "/friends", icon: Users, label: t(language, "friends") },
  ];
  const iosNavItems = [navItems[3], navItems[0], navItems[1], navItems[2]];
  const visibleNavItems = isIosStyle ? iosNavItems : navItems;

  return (
    <div className={`relative z-50 shrink-0 pb-safe ${isIosStyle ? "ios-glass-nav" : "glass-nav"}`} data-testid="bottom-navigation">
      {/* Online indicator */}
      {stats && stats.online > 0 && (
        <div className="absolute -top-3 right-4 flex items-center gap-1 bg-background/90 border border-border rounded-full px-2 py-0.5 shadow-sm text-[10px] text-muted-foreground">
          <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse inline-block" />
          {stats.online} онлайн
        </div>
      )}

      <div className="flex items-center justify-around px-2 pt-1.5 pb-1">
        {visibleNavItems.map((item) => {
          const isActive = location === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex-1 flex flex-col items-center justify-center py-1.5 gap-0.5 transition-all active:scale-90"
            >
              {/* Pill background for active */}
              <div className={`
                relative
                flex items-center justify-center w-14 h-8 rounded-full transition-all duration-200
                ${isActive
                  ? isIosStyle
                   ? 'bg-gradient-to-br from-sky-500 to-blue-600 shadow-[0_0_16px_rgba(96,165,250,0.55)]'
                    : 'bg-primary/20 shadow-[0_0_12px_rgba(139,92,246,0.25)]'
                  : 'bg-transparent'}
              `}>
                <item.icon
                  size={20}
                  className={`transition-colors duration-200 ${isActive ? isIosStyle ? 'text-white' : 'text-primary' : 'text-muted-foreground'}`}
                  strokeWidth={isActive ? 2.5 : 1.8}
                />
                {item.href === "/friends" && Boolean(unread?.chats) && (
                  <span data-testid="badge-unread-friend-chats" className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-bold leading-none text-destructive-foreground">
                    {unread!.chats > 99 ? "99+" : unread!.chats}
                  </span>
                )}
              </div>
              <span className={`text-[10px] font-medium transition-colors duration-200 ${isActive ? isIosStyle ? 'text-white' : 'text-primary' : 'text-muted-foreground'}`}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
