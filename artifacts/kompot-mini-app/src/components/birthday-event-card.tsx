import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetProfileQueryKey, type Profile } from "@workspace/api-client-react";
import { useTelegram } from "./telegram-provider";
import { AvatarFrameOverlay } from "./profile-decorations";
import { t } from "@/lib/i18n";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";
const EVENT_START = new Date("2026-11-17T00:00:00+02:00").getTime();
const EVENT_END = new Date("2026-11-20T00:00:00+02:00").getTime();

export function BirthdayEventCard({ profile }: { profile: Profile }) {
  const { language, user } = useTelegram();
  const queryClient = useQueryClient();
  const [now, setNow] = useState(Date.now());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  const active = now >= EVENT_START && now < EVENT_END;
  const visible = now < EVENT_END || profile.ownsBirthdayFrame;
  if (!visible) return null;

  const remaining = Math.max(0, EVENT_START - now);
  const days = Math.floor(remaining / 86_400_000);
  const hours = Math.floor((remaining % 86_400_000) / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  const seconds = Math.floor((remaining % 60_000) / 1_000);

  const toggleFrame = async () => {
    if (!user?.id || !profile.ownsBirthdayFrame || saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`${BASE_URL}/api/profile/birthday-frame`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telegramId: user.id.toString(), equipped: profile.avatarFrame !== "birthday-1" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update the frame");
      queryClient.setQueryData(getGetProfileQueryKey(user.id.toString()), data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t(language, "itemSaveFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="relative overflow-hidden rounded-2xl border border-amber-400/40 bg-gradient-to-br from-amber-300/15 via-orange-500/10 to-primary/10 p-4" data-testid="section-birthday-frame">
      <div className="absolute -right-6 -top-8 h-28 w-28 rounded-full bg-amber-300/20 blur-2xl" />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-500">{t(language, "birthdayEventTitle")}</p>
          <h2 className="mt-1 text-sm font-black">{t(language, "birthdayFrameName")}</h2>
          <p className="mt-1 text-[10px] text-muted-foreground">{t(language, "birthdayEventDates")}</p>
          <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">{t(language, "birthdayRewardDetails")}</p>
          {profile.isAdmin && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event("kompot:birthday-preview"))}
              className="mt-2 rounded-full border border-amber-300/40 bg-white/10 px-2.5 py-1 text-[10px] font-bold text-amber-700 dark:text-amber-200"
              data-testid="button-preview-birthday"
            >
              {t(language, "birthdayPreview")}
            </button>
          )}
          {!active && now < EVENT_START && (
            <p className="mt-2 text-[10px] font-bold text-amber-600">{t(language, "birthdayStartsIn")}</p>
          )}
          {!active && now < EVENT_START && (
            <p className="font-mono text-xs font-bold text-amber-600" data-testid="birthday-countdown">
              {days}d {String(hours).padStart(2, "0")}:{String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")}
            </p>
          )}
          {active && profile.birthdayRewardClaimed && <p className="mt-2 text-[10px] font-semibold text-amber-600">{t(language, "birthdayRewardNotice").replace("{xp}", "5,000")}</p>}
        </div>
        <div className="relative h-16 w-16 shrink-0">
          <div className="absolute inset-[13px] grid place-items-center overflow-hidden rounded-full bg-card">
            {profile.photoUrl ? <img src={profile.photoUrl} alt="" className="h-full w-full object-cover" /> : <span aria-hidden="true">🎈</span>}
          </div>
          <AvatarFrameOverlay avatarFrame="birthday-1" />
        </div>
      </div>
      {profile.ownsBirthdayFrame && (
        <div className="relative mt-3 flex items-center justify-between gap-3 border-t border-amber-400/20 pt-3">
          <span className="text-[10px] font-semibold text-muted-foreground">{t(language, "ownedItem")}</span>
          <button type="button" onClick={() => void toggleFrame()} disabled={saving} className="rounded-lg bg-primary px-3 py-1.5 text-[10px] font-bold text-primary-foreground disabled:opacity-50" data-testid="button-toggle-birthday-frame">
            {saving ? "…" : profile.avatarFrame === "birthday-1" ? t(language, "removeItem") : t(language, "equipItem")}
          </button>
        </div>
      )}
      {error && <p className="relative mt-2 text-center text-[10px] text-destructive">{error}</p>}
    </section>
  );
}
