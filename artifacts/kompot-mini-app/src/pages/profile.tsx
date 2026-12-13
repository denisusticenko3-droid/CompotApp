import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Camera, Check, Crown, Edit3, Minus, Moon, Palette,
  Plus, Search, Shield, Star, Sun, Trash2, UserCircle, X, Zap,
} from "lucide-react";
import { useTelegram, LANGUAGES, type LangCode } from "@/components/telegram-provider";
import { LANGUAGE_LABELS, t } from "@/lib/i18n";
import {
  getGetProfileQueryKey, getGetUpdateModeQueryKey, useAdminCreateBot,
  useAdminDeleteBot, useGetProfile, useGetUpdateMode, useSetAdminUpdateMode,
} from "@workspace/api-client-react";
import verifyBadge from "@assets/images_1787017731397.webp";
import testerBadge from "@assets/360_F_2026976967_WRp0hscntuBxCE4R1tyNkzYqQb3UOs97_1786992982051.jpg";
import bloggerBadge from "@assets/png-transparent-circle-blogger-theme-logo-business-nail-art-ra_1786992992043.png";
import appleLogo from "@assets/apple_1794779270344.png";
import androidLogo from "@assets/Android-Logo-2014_1794779316093.png";
import { AvatarFrameOverlay, BlockedAvatar, blockedBadge, halloweenBadge } from "@/components/profile-decorations";
import { BirthdayEventCard } from "@/components/birthday-event-card";
import { DailyChallenges } from "@/components/daily-challenges";
import { PremiumSupportBadge } from "@/components/premium-support-badge";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";
const AVATAR_PRESETS = [
  ["bot1", "https://api.dicebear.com/7.x/bottts/svg?seed=kompot1", "🤖"],
  ["warrior", "https://api.dicebear.com/7.x/adventurer/svg?seed=warrior1", "⚔️"],
  ["wizard", "https://api.dicebear.com/7.x/adventurer/svg?seed=wizard99", "🧙"],
  ["alien", "https://api.dicebear.com/7.x/bottts/svg?seed=alien42", "👾"],
  ["dragon", "https://api.dicebear.com/7.x/bottts/svg?seed=dragon52", "🐲"],
  ["ninja", "https://api.dicebear.com/7.x/adventurer/svg?seed=ninja88", "🥷"],
  ["ghost", "https://api.dicebear.com/7.x/lorelei/svg?seed=ghost77", "👻"],
  ["crown", "https://api.dicebear.com/7.x/adventurer/svg?seed=crown100", "👑"],
] as const;

const THEMES = [
  { key: "dark", label: "dark", icon: Moon, bg: "#0d0c18" },
  { key: "white", label: "white", icon: Sun, bg: "#ffffff" },
  { key: "gray", label: "gray", icon: Palette, bg: "#30303b" },
  { key: "midnight", label: "midnight", icon: Moon, bg: "#07152a" },
  { key: "sunset", label: "sunset", icon: Sun, bg: "#351c28" },
] as const;

type Theme = (typeof THEMES)[number]["key"];
type PublicProfile = any;

function Badges({ profile, large = false }: { profile: PublicProfile; large?: boolean }) {
  const size = large ? "w-5 h-5" : "w-4 h-4";
  return (
    <span className="inline-flex items-center gap-1 ml-1 align-middle">
      {profile.isVerified && <img src={verifyBadge} className={`${size} rounded-full object-cover`} alt="Verified" title="Verified" />}
      {profile.isPremium && <PremiumSupportBadge kind="premium" sizeClass={size} />}
      {profile.isSupporter && <PremiumSupportBadge kind="supporter" sizeClass={size} />}
      {profile.isTester && <img src={testerBadge} className={`${size} rounded-full object-cover`} alt="Tester" title="Tester" />}
      {profile.isBlogger && <img src={bloggerBadge} className={`${size} rounded-full object-cover`} alt="Blogger" title="Blogger" />}
      {profile.isHalloweenBadge && <img src={halloweenBadge} className={`${size} rounded-full object-cover`} alt="Halloween" title="Halloween" />}
      {profile.isBlocked && <img src={blockedBadge} className={`${size} rounded-full object-contain`} alt="Blocked" title="Blocked" />}
    </span>
  );
}

function avatarFor(profile: PublicProfile) {
  return profile.photoUrl || AVATAR_PRESETS.find(([key]) => key === profile.avatarPreset)?.[1] || null;
}

export default function ProfilePage() {
  const { user, language, setLanguage, setIsBlocked, webApp } = useTelegram();
  const queryClient = useQueryClient();
  const telegramId = user?.id.toString() || "0";
  const fileInputRef = useRef<HTMLInputElement>(null);
  const botPhotoInputRef = useRef<HTMLInputElement>(null);
  const { data: profile, isLoading } = useGetProfile(telegramId, { query: { enabled: !!user?.id, retry: 2 } } as any);
  const [editMode, setEditMode] = useState(false);
  const [editUsername, setEditUsername] = useState("");
  const [adminSearch, setAdminSearch] = useState("");
  const [adminUsers, setAdminUsers] = useState<PublicProfile[]>([]);
  const [adminMessage, setAdminMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [decorationPending, setDecorationPending] = useState("");
  const [decorationMessage, setDecorationMessage] = useState("");
  const [newBotName, setNewBotName] = useState("");
  const [newBotUsername, setNewBotUsername] = useState("");
  const [newBotPhoto, setNewBotPhoto] = useState<string | null>(null);
  const createBotMutation = useAdminCreateBot();
  const deleteBotMutation = useAdminDeleteBot();
  const updateModeQuery = useGetUpdateMode({ query: { queryKey: getGetUpdateModeQueryKey(), refetchInterval: 5_000, retry: 1 } });
  const updateModeMutation = useSetAdminUpdateMode();

  const patchProfile = async (updates: Record<string, unknown>) => {
    const response = await fetch(`${BASE_URL}/api/profile/patch`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ telegramId, ...updates }),
    });
    if (!response.ok) throw new Error("Could not save profile");
    const updated = await response.json();
    queryClient.setQueryData(getGetProfileQueryKey(telegramId), updated);
    return updated;
  };

  const loadAdminUsers = async () => {
    if (!profile?.isAdmin) return;
    const params = new URLSearchParams({ adminUsername: user?.username || "Dev" });
    if (adminSearch.trim()) params.set("search", adminSearch.trim());
    const response = await fetch(`${BASE_URL}/api/admin/users?${params}`);
    if (response.ok) setAdminUsers(await response.json());
  };

  useEffect(() => { void loadAdminUsers(); }, [profile?.isAdmin, adminSearch, user?.username]);

  const saveAvatar = async (photoUrl: string, avatarPreset: string | null) => {
    try { await patchProfile({ photoUrl, avatarPreset }); } catch { setAdminMessage("Could not save photo"); }
  };

  const handleFileAvatar = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) { setAdminMessage("Photo must be under 2 MB"); return; }
    const reader = new FileReader();
    reader.onload = () => void saveAvatar(String(reader.result), null);
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const handleTheme = async (theme: Theme) => {
    if (theme === "dark") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(`kompot-theme:${telegramId}`, theme);
    try { await patchProfile({ theme }); } catch { /* UI theme still works locally */ }
  };

  const saveUsername = async () => {
    const clean = editUsername.trim().replace(/^@+/, "");
    if (!clean) return;
    setSaving(true);
    try { await patchProfile({ customUsername: clean }); setEditMode(false); }
    catch { setAdminMessage("Could not save username"); }
    finally { setSaving(false); }
  };

  const openTelegram = (url: string) => {
    if (webApp?.openTelegramLink) webApp.openTelegramLink(url);
    else window.open(url, "_blank", "noopener,noreferrer");
  };

  const adminAction = async (endpoint: string, targetUsername: string, revoke = false, amount?: number) => {
    const body = amount === undefined
      ? { adminUsername: user?.username || "Dev", targetUsername, revoke }
      : { adminUsername: user?.username || "Dev", targetUsername, amount };
    const response = await fetch(`${BASE_URL}/api/admin/${endpoint}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) { setAdminMessage(`❌ ${data.error || "Action failed"}`); return; }
    setAdminMessage("✅ Saved");
    await loadAdminUsers();
    if (targetUsername.toLowerCase() === (profile?.username || "").toLowerCase()) {
      queryClient.setQueryData(getGetProfileQueryKey(telegramId), data);
    }
    if (data.telegramId === telegramId) setIsBlocked(Boolean(data.isBlocked));
    setTimeout(() => setAdminMessage(""), 1800);
  };

  const handleBotPhoto = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) {
      setAdminMessage("Photo must be under 2 MB");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setNewBotPhoto(String(reader.result));
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const createBot = async () => {
    const username = newBotUsername.trim().replace(/^@+/, "");
    if (!username) return;
    try {
      await createBotMutation.mutateAsync({
        data: {
          adminUsername: user?.username || "Dev",
          username,
          firstName: newBotName.trim(),
          photoUrl: newBotPhoto,
        },
      });
      setNewBotName("");
      setNewBotUsername("");
      setNewBotPhoto(null);
      setAdminMessage("✅ Bot created");
      await loadAdminUsers();
      setTimeout(() => setAdminMessage(""), 1800);
    } catch (error) {
      const message = (error as { data?: { error?: string } })?.data?.error;
      setAdminMessage(`❌ ${message || "Could not create bot"}`);
    }
  };

  const deleteBot = async (target: PublicProfile) => {
    const username = String(target.username || target.firstName || "bot").replace(/^@+/, "");
    const confirmation = t(language, "deleteBotConfirm").replace("{name}", username);
    if (!window.confirm(confirmation)) return;
    try {
      await deleteBotMutation.mutateAsync({
        data: {
          adminUsername: user?.username || "Dev",
          targetTelegramId: target.telegramId,
        },
      });
      setAdminUsers((current) => current.filter((item) => item.telegramId !== target.telegramId));
      setAdminMessage(t(language, "botDeleted"));
      setTimeout(() => setAdminMessage(""), 1800);
    } catch {
      setAdminMessage(`❌ ${t(language, "botDeleteFailed")}`);
    }
  };

  const toggleUpdateMode = async () => {
    const enabled = updateModeQuery.data?.enabled;
    if (enabled === undefined) return;
    try {
      const status = await updateModeMutation.mutateAsync({
        data: { adminUsername: user?.username || "Dev", enabled: !enabled },
      });
      queryClient.setQueryData(getGetUpdateModeQueryKey(), status);
      setAdminMessage(t(language, status.enabled ? "updateModeEnabled" : "updateModeDisabled"));
      setTimeout(() => setAdminMessage(""), 2200);
    } catch {
      setAdminMessage(`❌ ${t(language, "updateModeFailed")}`);
    }
  };

  const toggleHalloweenItem = async (item: "frame1" | "frame2" | "badge") => {
    if (!profile || decorationPending) return;
    const costs = { frame1: 700, frame2: 1000, badge: 450 } as const;
    const isEquipped = item === "badge"
      ? profile.isHalloweenBadge
      : profile.avatarFrame === (item === "frame1" ? "halloween-1" : "halloween-2");
    const isOwned = item === "badge"
      ? profile.ownsHalloweenBadge || profile.isHalloweenBadge
      : item === "frame1"
        ? profile.ownsHalloweenFrame1 || profile.avatarFrame === "halloween-1"
        : profile.ownsHalloweenFrame2 || profile.avatarFrame === "halloween-2";
    setDecorationPending(item);
    setDecorationMessage("");
    try {
      const response = await fetch(`${BASE_URL}/api/profile/halloween-item`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telegramId, item, equipped: !isEquipped }),
      });
      const result = await response.json();
      if (!response.ok) {
        setDecorationMessage(response.status === 400 ? t(language, "notEnoughXp") : t(language, "itemSaveFailed"));
        return;
      }
      queryClient.setQueryData(getGetProfileQueryKey(telegramId), result);
      setDecorationMessage(t(language, !isOwned ? "itemPurchased" : isEquipped ? "itemRemoved" : "itemEquipped"));
    } catch {
      setDecorationMessage(t(language, "itemSaveFailed"));
    } finally {
      setDecorationPending("");
    }
  };

  if (!user || isLoading) return <div className="h-full flex items-center justify-center"><div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" /></div>;
  if (!profile) return <div className="h-full flex items-center justify-center text-muted-foreground px-8 text-center">Profile is loading. Open this tab again in a second.</div>;

  const displayName = profile.customUsername || profile.firstName || user.first_name;
  const currentTheme = THEMES.some((item) => item.key === profile.theme) ? profile.theme as Theme : "dark";
  const level = Math.floor(profile.xp / 1000) + 1;
  const previewAvatar = avatarFor(profile) || AVATAR_PRESETS[1][1];
  const halloweenItems = [
    {
      id: "frame1" as const, name: t(language, "halloweenFrame1"), cost: 700,
      owned: profile.ownsHalloweenFrame1 || profile.avatarFrame === "halloween-1",
      equipped: profile.avatarFrame === "halloween-1", frame: "halloween-1",
    },
    {
      id: "frame2" as const, name: t(language, "halloweenFrame2"), cost: 1000,
      owned: profile.ownsHalloweenFrame2 || profile.avatarFrame === "halloween-2",
      equipped: profile.avatarFrame === "halloween-2", frame: "halloween-2",
    },
    {
      id: "badge" as const, name: t(language, "halloweenBadge"), cost: 450,
      owned: profile.ownsHalloweenBadge || profile.isHalloweenBadge,
      equipped: profile.isHalloweenBadge, frame: null,
    },
  ];
  const ownedHalloweenItems = halloweenItems.filter((item) => item.owned);

  return (
    <div className="h-full overflow-y-auto scrollbar-none px-3 pt-3 pb-5 space-y-3">
      <section className="relative overflow-hidden rounded-3xl border border-border/60 bg-card p-5 text-center shadow-lg">
        <div className="absolute -top-20 -right-12 h-44 w-44 rounded-full bg-primary/20 blur-3xl" />
        <div className="relative mx-auto h-24 w-24">
          <AvatarFrameOverlay avatarFrame={profile.avatarFrame} />
          <button onClick={() => fileInputRef.current?.click()} className={`absolute overflow-hidden rounded-full border-4 border-background bg-secondary shadow-xl ${profile.avatarFrame ? "inset-3" : "inset-0"}`}>
            {avatarFor(profile) ? <img src={avatarFor(profile)} alt={displayName} className="h-full w-full object-cover" /> : <UserCircle className="h-full w-full p-5 text-muted-foreground" />}
          </button>
          <span className="absolute -bottom-2 -right-2 rounded-full border border-background bg-primary px-2 py-1 text-[10px] font-bold text-primary-foreground">⭐ {level}</span>
        </div>
        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileAvatar} />
        <div className="relative mt-4">
          {editMode ? (
            <div className="flex items-center justify-center gap-2">
              <input autoFocus value={editUsername} onChange={(event) => setEditUsername(event.target.value)} onKeyDown={(event) => event.key === "Enter" && void saveUsername()} className="w-44 rounded-xl border border-border bg-secondary px-3 py-2 text-center font-bold outline-none focus:border-primary" placeholder="@username" maxLength={24} />
              <button onClick={() => void saveUsername()} disabled={saving} className="rounded-full bg-primary p-2 text-primary-foreground"><Check className="w-4 h-4" /></button>
              <button onClick={() => setEditMode(false)} className="rounded-full bg-secondary p-2"><X className="w-4 h-4" /></button>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-1">
              <h1 className="text-2xl font-black truncate max-w-[75%]">{displayName}</h1>
              <Badges profile={profile} large />
              <button onClick={() => { setEditUsername(displayName); setEditMode(true); }} className="p-1 text-muted-foreground"><Edit3 className="w-4 h-4" /></button>
            </div>
          )}
          <p className="mt-1 text-xs text-muted-foreground">@{profile.username || profile.customUsername || "player"}</p>
          <p className="mt-3 inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{profile.rank}</p>
        </div>
      </section>

      <BirthdayEventCard profile={profile} />

      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-border/50 bg-card p-4 text-center"><Zap className="mx-auto mb-2 h-5 w-5 text-primary" /><b className="block text-2xl">{profile.xp.toLocaleString()}</b><span className="text-[10px] uppercase text-muted-foreground">{t(language, "xp")}</span></div>
        <div className="rounded-2xl border border-border/50 bg-card p-4 text-center"><Star className="mx-auto mb-2 h-5 w-5 text-yellow-400" /><b className="block text-2xl">{profile.messageCount.toLocaleString()}</b><span className="text-[10px] uppercase text-muted-foreground">{t(language, "messages")}</span></div>
      </section>
      <DailyChallenges profile={profile} />

      <section className="rounded-2xl border border-border/50 bg-card p-4">
        <div className="mb-3 flex items-center justify-between"><b>{t(language, "avatar")}</b><Camera className="h-4 w-4 text-muted-foreground" /></div>
        <div className="grid grid-cols-4 gap-2">
          {AVATAR_PRESETS.map(([key, url, emoji]) => <button key={key} onClick={() => void saveAvatar(url, key)} className={`aspect-square overflow-hidden rounded-xl border-2 ${profile.avatarPreset === key ? "border-primary" : "border-transparent"}`}><img src={url} alt={emoji} className="h-full w-full object-cover" /></button>)}
        </div>
        <button onClick={() => fileInputRef.current?.click()} className="mt-3 w-full rounded-xl border border-dashed border-border py-2 text-xs text-muted-foreground"><Camera className="mr-1 inline h-4 w-4" />{t(language, "uploadPhoto")}</button>
      </section>

      <section className="rounded-2xl border border-border/50 bg-card p-4">
        <div className="mb-3 flex items-center justify-between"><b>{t(language, "language")}</b><span className="text-xs text-muted-foreground">{LANGUAGE_LABELS[language].flag} {LANGUAGE_LABELS[language].label}</span></div>
        <div className="grid grid-cols-2 gap-2">
          {LANGUAGES.map((code) => <button key={code} onClick={() => setLanguage(code)} className={`rounded-xl border px-3 py-2 text-left text-xs ${language === code ? "border-primary bg-primary/10 font-bold" : "border-border/50 bg-secondary"}`}><span className="mr-2">{LANGUAGE_LABELS[code].flag}</span>{LANGUAGE_LABELS[code].label}</button>)}
        </div>
      </section>

      <section className="rounded-2xl border border-border/50 bg-card p-4">
        <b className="mb-3 block">{t(language, "theme")}</b>
        <div className="grid grid-cols-5 gap-1.5">
          {THEMES.map(({ key, label, icon: Icon, bg }) => <button key={key} onClick={() => void handleTheme(key)} className={`rounded-xl border p-2 ${currentTheme === key ? "border-primary bg-primary/10" : "border-transparent bg-secondary"}`}><span className="mx-auto mb-1 block h-7 w-7 rounded-full border border-border" style={{ background: bg }} /><Icon className="mx-auto h-3 w-3" /><span className="mt-1 block text-[9px]">{key === "dark" || key === "white" || key === "gray" ? t(language, key) : label}</span></button>)}
        </div>
      </section>

      <section className="rounded-2xl border border-border/50 bg-card p-4" data-testid="section-navigation-style">
        <b className="mb-3 block">{t(language, "navigationStyle")}</b>
        <div className="grid grid-cols-2 gap-2">
          {([
            { key: "ios", label: t(language, "navIos"), image: appleLogo },
            { key: "android", label: t(language, "navAndroid"), image: androidLogo },
          ] as const).map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={profile.bottomNavStyle === option.key}
              onClick={() => void patchProfile({ bottomNavStyle: option.key }).catch(() => setAdminMessage("Could not save navigation style"))}
              className={`flex items-center gap-2 rounded-xl border p-2 text-left text-[10px] ${profile.bottomNavStyle === option.key ? "border-primary bg-primary/10 font-bold" : "border-border/50 bg-secondary"}`}
              data-testid={`button-navigation-${option.key}`}
            >
              <img src={option.image} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
              <span>{option.label}</span>
            </button>
          ))}
        </div>
      </section>

      {!profile.isPremium && <section className="rounded-2xl border border-violet-400/30 bg-violet-500/10 p-4"><div className="flex items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-2"><PremiumSupportBadge kind="premium" sizeClass="h-10 w-10" /><div><b>{t(language, "premium")}</b><p className="mt-1 text-xs text-muted-foreground">{t(language, "premiumHint")}</p></div></div><button onClick={() => openTelegram("https://t.me/Ntytrl")} className="shrink-0 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-primary-foreground"><Crown className="mr-1 inline h-3.5 w-3.5" />{t(language, "buyPremium")}</button></div></section>}
      {ownedHalloweenItems.length > 0 && <section className="rounded-2xl border border-orange-500/30 bg-orange-500/[0.06] p-4" data-testid="section-halloween-items">
        <div className="mb-3 flex items-center justify-between gap-2">
          <b className="text-sm">{t(language, "halloweenCollection")}</b>
          <span className="text-[10px] font-bold text-primary">{profile.xp.toLocaleString()} XP</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {ownedHalloweenItems.map((item) => (
            <div key={item.id} className="flex min-w-0 flex-col items-center rounded-xl border border-border/50 bg-card/80 px-1.5 py-2 text-center">
              {item.frame ? (
                <div className="relative mb-2 h-14 w-14">
                  <div className="absolute inset-[7px] overflow-hidden rounded-full bg-secondary">
                    <img src={previewAvatar} alt="" className="h-full w-full object-cover" />
                  </div>
                  <AvatarFrameOverlay avatarFrame={item.frame} />
                </div>
              ) : (
                <img src={halloweenBadge} alt={item.name} className="mb-2 h-14 w-14 rounded-full object-cover" />
              )}
              <b className="min-h-8 text-[9px] leading-tight">{item.name}</b>
              <span className="mt-1 text-[9px] text-muted-foreground">{t(language, "ownedItem")}</span>
              <button
                type="button"
                disabled={decorationPending !== ""}
                onClick={() => void toggleHalloweenItem(item.id)}
                data-testid={`button-halloween-${item.id}`}
                className="mt-2 w-full rounded-lg bg-primary px-1 py-1.5 text-[9px] font-bold text-primary-foreground disabled:opacity-40"
              >
                {decorationPending === item.id ? "…" : item.equipped ? t(language, "removeItem") : t(language, "equipItem")}
              </button>
            </div>
          ))}
        </div>
        {decorationMessage && <p role="status" className="mt-2 text-center text-[10px] text-muted-foreground">{decorationMessage}</p>}
      </section>}
      <button onClick={() => openTelegram("https://t.me/Ntytrl")} className="flex w-full items-center gap-3 rounded-2xl border border-border/50 bg-card p-4 text-left"><PremiumSupportBadge kind="supporter" sizeClass="h-10 w-10" /><span><b>{t(language, "support")}</b><span className="mt-1 block text-xs text-muted-foreground">{t(language, "supportHint")}</span></span></button>

      {profile.isAdmin && <section className="rounded-2xl border border-primary/30 bg-card p-4">
        <div className="mb-3 flex items-center gap-2"><Shield className="h-4 w-4 text-primary" /><b>{t(language, "admin")}</b></div>
        <div className="mb-3 flex gap-2"><div className="relative flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><input value={adminSearch} onChange={(event) => setAdminSearch(event.target.value)} placeholder={t(language, "findUser")} className="w-full rounded-xl border border-border bg-secondary py-2 pl-9 pr-2 text-sm outline-none focus:border-primary" /></div><button onClick={() => void loadAdminUsers()} className="rounded-xl bg-primary px-3 text-primary-foreground"><Search className="h-4 w-4" /></button></div>
        <div className="mb-3 flex items-center gap-3 rounded-xl border border-border/50 bg-secondary/60 p-3">
          <div className="min-w-0 flex-1">
            <b className="block text-xs">{t(language, "updateMode")}</b>
            <span className="text-[10px] text-muted-foreground">{updateModeQuery.data?.enabled ? t(language, "updateModeEnabled") : t(language, "updateModeDisabled")}</span>
          </div>
          <button
            type="button"
            disabled={updateModeQuery.data === undefined || updateModeMutation.isPending}
            onClick={() => void toggleUpdateMode()}
            aria-pressed={Boolean(updateModeQuery.data?.enabled)}
            data-testid="button-toggle-update-mode"
            className={`shrink-0 rounded-xl px-3 py-2 text-[10px] font-bold disabled:opacity-50 ${updateModeQuery.data?.enabled ? "bg-destructive text-destructive-foreground" : "bg-primary text-primary-foreground"}`}
          >
            {updateModeQuery.data?.enabled ? t(language, "disableUpdateMode") : t(language, "enableUpdateMode")}
          </button>
        </div>
        <div className="mb-3 rounded-xl border border-border/50 bg-secondary/60 p-3">
          <b className="mb-2 block text-xs">{t(language, "createBot")}</b>
          <div className="grid grid-cols-2 gap-2">
            <input data-testid="input-new-bot-name" aria-label={t(language, "botDisplayName")} value={newBotName} onChange={(event) => setNewBotName(event.target.value)} placeholder={t(language, "botDisplayNamePlaceholder")} maxLength={64} className="min-w-0 rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
            <input data-testid="input-new-bot-username" aria-label={t(language, "botUsername")} value={newBotUsername} onChange={(event) => setNewBotUsername(event.target.value)} placeholder="@Sacsa" maxLength={32} className="min-w-0 rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
            <input ref={botPhotoInputRef} type="file" accept="image/*" className="hidden" onChange={handleBotPhoto} />
            <button data-testid="button-new-bot-photo" type="button" onClick={() => botPhotoInputRef.current?.click()} className="rounded-lg border border-border px-3 py-2 text-xs">{newBotPhoto ? t(language, "photoAdded") : t(language, "addPhoto")}</button>
            <button data-testid="button-create-bot" type="button" disabled={createBotMutation.isPending || !newBotName.trim() || !newBotUsername.trim()} onClick={() => void createBot()} className="rounded-lg bg-primary px-3 py-2 text-xs font-bold text-primary-foreground disabled:opacity-50">{t(language, "create")}</button>
          </div>
        </div>
        {adminMessage && <p className="mb-2 text-center text-xs font-bold">{adminMessage}</p>}
        <div className="space-y-2">
          {adminUsers.map((target) => <div key={target.id} className="rounded-xl border border-border/50 bg-secondary/60 p-3">
              <div className="mb-2 flex items-center gap-2"><div className="relative h-8 w-8 shrink-0">{target.isBlocked ? <BlockedAvatar className="h-full w-full" /> : <><AvatarFrameOverlay avatarFrame={target.avatarFrame} /><div className={`absolute overflow-hidden rounded-full bg-card ${target.avatarFrame ? "inset-1" : "inset-0"}`}><img src={avatarFor(target) || ""} className="h-full w-full object-cover" alt="" /></div></>}</div><div className="min-w-0 flex-1"><b className="block truncate">{target.customUsername || target.firstName}<Badges profile={target} />{target.isBot && <span className="ml-1 rounded bg-primary/10 px-1.5 py-0.5 text-[8px] font-bold text-primary">{t(language, "botAccount")}</span>}</b><span className="text-[10px] text-muted-foreground">@{target.username || target.customUsername || "no_username"} · {target.xp} XP</span></div></div>
            <div className="grid grid-cols-2 gap-1.5">
              {([["verify", "verified", target.isVerified], ["premium", "premium", target.isPremium], ["supporter", "supporter", target.isSupporter], ["tester", "tester", target.isTester], ["blogger", "blogger", target.isBlogger]] as const).map(([endpoint, label, active]) => <button key={endpoint} onClick={() => void adminAction(endpoint, target.username || target.customUsername, active)} className={`rounded-lg border px-2 py-1.5 text-[10px] font-bold ${active ? "border-destructive/30 text-destructive" : "border-primary/30 text-primary"}`}>{active ? t(language, "remove") : t(language, "give")} {t(language, label)}</button>)}
                <div className="col-span-2 grid grid-cols-2 gap-1.5">
                  <button onClick={() => void adminAction("halloween-frame-1", target.username || target.customUsername, target.avatarFrame === "halloween-1")} className={`rounded-lg border px-2 py-1.5 text-[10px] font-bold ${target.avatarFrame === "halloween-1" ? "border-destructive/30 text-destructive" : "border-orange-500/40 text-orange-500"}`}>{target.avatarFrame === "halloween-1" ? t(language, "remove") : t(language, "give")} {t(language, "halloweenFrame1")}</button>
                  <button onClick={() => void adminAction("halloween-frame-2", target.username || target.customUsername, target.avatarFrame === "halloween-2")} className={`rounded-lg border px-2 py-1.5 text-[10px] font-bold ${target.avatarFrame === "halloween-2" ? "border-destructive/30 text-destructive" : "border-orange-500/40 text-orange-500"}`}>{target.avatarFrame === "halloween-2" ? t(language, "remove") : t(language, "give")} {t(language, "halloweenFrame2")}</button>
                  <button onClick={() => void adminAction("birthday-frame", target.username || target.customUsername, target.avatarFrame === "birthday-1")} className={`rounded-lg border px-2 py-1.5 text-[10px] font-bold ${target.avatarFrame === "birthday-1" ? "border-destructive/30 text-destructive" : "border-amber-500/40 text-amber-500"}`}>{target.avatarFrame === "birthday-1" ? t(language, "remove") : t(language, "give")} {t(language, "birthdayFrameName")}</button>
                  <button onClick={() => void adminAction("halloween-badge", target.username || target.customUsername, target.isHalloweenBadge)} className={`rounded-lg border px-2 py-1.5 text-[10px] font-bold ${target.isHalloweenBadge ? "border-destructive/30 text-destructive" : "border-orange-500/40 text-orange-500"}`}>{target.isHalloweenBadge ? t(language, "remove") : t(language, "give")} {t(language, "halloweenBadge")}</button>
                </div>
                 <button onClick={() => void adminAction("block", target.username || target.customUsername || target.telegramId, target.isBlocked)} className={`mt-1 w-full rounded-lg border px-2 py-1.5 text-[10px] font-bold ${target.isBlocked ? "border-primary/30 text-primary" : "border-destructive/30 text-destructive"}`}>{target.isBlocked ? t(language, "unblockUser") : t(language, "blockUser")}</button>
                  {target.isBot && <button type="button" disabled={deleteBotMutation.isPending} onClick={() => void deleteBot(target)} data-testid={`button-delete-bot-${target.telegramId}`} className="col-span-2 mt-1 flex w-full items-center justify-center gap-1.5 rounded-lg border border-destructive/30 px-2 py-1.5 text-[10px] font-bold text-destructive disabled:opacity-50"><Trash2 className="h-3 w-3" />{t(language, "deleteBot")}</button>}
              <div className="col-span-2 flex gap-1.5"><button onClick={() => void adminAction("xp", target.username || target.customUsername, false, 10)} className="flex-1 rounded-lg border border-green-500/30 py-1.5 text-[10px] font-bold text-green-500"><Plus className="mr-1 inline h-3 w-3" />10 XP</button><button onClick={() => void adminAction("xp", target.username || target.customUsername, false, -10)} className="flex-1 rounded-lg border border-destructive/30 py-1.5 text-[10px] font-bold text-destructive"><Minus className="mr-1 inline h-3 w-3" />10 XP</button></div>
            </div>
          </div>)}
          {!adminUsers.length && <p className="py-3 text-center text-xs text-muted-foreground">{t(language, "noUsers")}</p>}
        </div>
      </section>}
    </div>
  );
}