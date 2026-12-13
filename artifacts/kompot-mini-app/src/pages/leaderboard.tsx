import { Link } from "wouter";
import { Medal, Trophy, UserCircle } from "lucide-react";
import { useGetLeaderboard, useGetOnlineStats } from "@workspace/api-client-react";
import { useTelegram } from "@/components/telegram-provider";
import { t } from "@/lib/i18n";
import testerBadge from "@assets/360_F_2026976967_WRp0hscntuBxCE4R1tyNkzYqQb3UOs97_1786992982051.jpg";
import bloggerBadge from "@assets/png-transparent-circle-blogger-theme-logo-business-nail-art-ra_1786992992043.png";
import verifyBadge from "@assets/images_1787017731397.webp";
import { AvatarFrameOverlay, BlockedAvatar, blockedBadge, halloweenBadge } from "@/components/profile-decorations";
import { PremiumSupportBadge } from "@/components/premium-support-badge";

function Badges({ player }: { player: any }) {
  return <span className="ml-1 inline-flex items-center gap-0.5 align-middle">
    {player.isVerified && <img src={verifyBadge} className="h-4 w-4 rounded-full object-cover" alt="Verified" />}
    {player.isPremium && <PremiumSupportBadge kind="premium" sizeClass="h-4 w-4" />}
    {player.isSupporter && <PremiumSupportBadge kind="supporter" sizeClass="h-4 w-4" />}
    {player.isTester && <img src={testerBadge} className="h-4 w-4 rounded-full object-cover" alt="Tester" />}
    {player.isBlogger && <img src={bloggerBadge} className="h-4 w-4 rounded-full object-cover" alt="Blogger" />}
    {player.isHalloweenBadge && <img src={halloweenBadge} className="h-4 w-4 rounded-full object-cover" alt="Halloween" />}
    {player.isBlocked && <img src={blockedBadge} className="h-4 w-4 rounded-full object-contain" alt="Blocked" />}
  </span>;
}

export default function LeaderboardPage() {
  const { user, language } = useTelegram();
  const { data: leaderboard, isLoading } = useGetLeaderboard({ limit: 30 });
  const { data: stats } = useGetOnlineStats({ query: { refetchInterval: 30_000 } } as any);

  if (isLoading) return <div className="h-full flex items-center justify-center"><div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" /></div>;

  return <div className="h-full overflow-y-auto scrollbar-none px-3 pb-4 pt-3">
    <header className="mb-4 text-center">
      <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary"><Trophy className="h-7 w-7" /></div>
      <h1 className="text-xl font-black">{t(language, "leaderboard")}</h1>
      {stats && <p className="mt-1 text-xs text-muted-foreground"><span className="mr-1 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-green-500" />{stats.online} {t(language, "online")} · {stats.total} {t(language, "total")}</p>}
    </header>
    <div className="overflow-hidden rounded-2xl border border-border/50 bg-card shadow-sm">
      {leaderboard?.map((player, idx) => {
        const isCurrent = player.telegramId === user?.id.toString();
        const username = player.username || player.customUsername;
        return <Link key={player.id} href={username ? `/user/${encodeURIComponent(username)}` : "/profile"} className={`flex items-center gap-3 border-b border-border/30 px-3 py-3 last:border-0 hover:bg-secondary/40 ${isCurrent ? "bg-primary/5" : ""}`}>
          <div className="flex w-7 shrink-0 justify-center">{idx < 3 ? <Medal className={`h-5 w-5 ${idx === 0 ? "text-yellow-400" : idx === 1 ? "text-slate-400" : "text-amber-700"}`} /> : <span className="font-mono text-sm font-bold text-muted-foreground">{idx + 1}</span>}</div>
           <div className="relative h-9 w-9 shrink-0">
             {player.isBlocked ? <BlockedAvatar className="h-full w-full" /> : <><AvatarFrameOverlay avatarFrame={player.avatarFrame} /><div className={`absolute overflow-hidden rounded-full ${player.avatarFrame ? "inset-1" : "inset-0"}`}>
               {player.photoUrl ? <img src={player.photoUrl} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center bg-secondary"><UserCircle className="h-5 w-5 text-muted-foreground" /></div>}
             </div></>}
            {player.isOnline && <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-card bg-green-500" />}
          </div>
          <div className="min-w-0 flex-1"><div className="truncate text-sm font-bold">{player.customUsername || player.firstName}<Badges player={player} />{isCurrent && <span className="ml-1 rounded bg-primary px-1.5 py-0.5 text-[9px] text-primary-foreground">YOU</span>}</div><div className="truncate text-xs text-muted-foreground">{player.username ? `@${player.username}` : player.rank}</div></div>
          <div className="shrink-0 text-right"><div className="font-mono text-sm font-bold text-primary">{player.xp.toLocaleString()}</div><div className="text-[9px] uppercase text-muted-foreground">XP</div></div>
        </Link>;
      })}
    </div>
  </div>;
}