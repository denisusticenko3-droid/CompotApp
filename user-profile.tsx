import { useEffect, useState } from "react";
import { Link, useRoute } from "wouter";
import { ArrowLeft, Crown, UserCircle, Zap } from "lucide-react";
import { useTelegram } from "@/components/telegram-provider";
import { t } from "@/lib/i18n";
import testerBadge from "@assets/360_F_2026976967_WRp0hscntuBxCE4R1tyNkzYqQb3UOs97_1786992982051.jpg";
import bloggerBadge from "@assets/png-transparent-circle-blogger-theme-logo-business-nail-art-ra_1786992992043.png";
import verifyBadge from "@assets/images_1787017731397.webp";
import { AvatarFrameOverlay, BlockedAvatar, blockedBadge, halloweenBadge } from "@/components/profile-decorations";
import { PremiumSupportBadge } from "@/components/premium-support-badge";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

function Badges({ profile }: { profile: any }) {
  return <span className="ml-1 inline-flex items-center gap-1">{profile.isVerified && <img src={verifyBadge} className="h-5 w-5 rounded-full object-cover" alt="Verified" />}{profile.isPremium && <PremiumSupportBadge kind="premium" sizeClass="h-5 w-5" />}{profile.isSupporter && <PremiumSupportBadge kind="supporter" sizeClass="h-5 w-5" />}{profile.isTester && <img src={testerBadge} className="h-5 w-5 rounded-full object-cover" alt="Tester" />}{profile.isBlogger && <img src={bloggerBadge} className="h-5 w-5 rounded-full object-cover" alt="Blogger" />}{profile.isHalloweenBadge && <img src={halloweenBadge} className="h-5 w-5 rounded-full object-cover" alt="Halloween" />}{profile.isBlocked && <img src={blockedBadge} className="h-5 w-5 rounded-full object-contain" alt="Blocked" />}</span>;
}

export default function UserProfilePage() {
  const [, params] = useRoute("/user/:username");
  const { language } = useTelegram();
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const username = params?.username;
    if (!username) return;
    setLoading(true);
    fetch(`${BASE_URL}/api/profile/by-username/${encodeURIComponent(decodeURIComponent(username))}`)
      .then((response) => response.ok ? response.json() : null)
      .then(setProfile)
      .finally(() => setLoading(false));
  }, [params?.username]);
  if (loading) return <div className="h-full flex items-center justify-center"><div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" /></div>;
  if (!profile) return <div className="p-5"><Link href="/leaderboard" className="text-primary">← {t(language, "leaderboard")}</Link><p className="mt-8 text-center text-muted-foreground">{t(language, "profileNotFound")}</p></div>;
  return <div className="h-full overflow-y-auto scrollbar-none p-3">
    <Link href="/leaderboard" className="mb-3 inline-flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4" />{t(language, "leaderboard")}</Link>
    <section className="rounded-3xl border border-border/60 bg-card p-6 text-center shadow-lg">
       <div className="relative mx-auto mb-4 h-24 w-24">{profile.isBlocked ? <BlockedAvatar className="h-full w-full border-4 border-background shadow-xl" /> : <><AvatarFrameOverlay avatarFrame={profile.avatarFrame} /><div className={`absolute overflow-hidden rounded-full border-4 border-background bg-secondary shadow-xl ${profile.avatarFrame ? "inset-3" : "inset-0"}`}>{profile.photoUrl ? <img src={profile.photoUrl} alt="" className="h-full w-full object-cover" /> : <UserCircle className="h-full w-full p-5 text-muted-foreground" />}</div></>}</div>
      <h1 className="flex items-center justify-center text-2xl font-black">{profile.customUsername || profile.firstName}<Badges profile={profile} /></h1>
      <p className="mt-1 text-xs text-muted-foreground">@{profile.username || profile.customUsername || "player"}</p>
      <p className="mt-3 inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{profile.rank}</p>
      <div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-2xl bg-secondary p-4"><Zap className="mx-auto mb-1 h-5 w-5 text-primary" /><b className="block text-xl">{profile.xp.toLocaleString()}</b><span className="text-[10px] text-muted-foreground">{t(language, "xp")}</span></div><div className="rounded-2xl bg-secondary p-4"><Crown className="mx-auto mb-1 h-5 w-5 text-yellow-400" /><b className="block text-xl">{profile.messageCount.toLocaleString()}</b><span className="text-[10px] text-muted-foreground">{t(language, "messages")}</span></div></div>
    </section>
  </div>;
}