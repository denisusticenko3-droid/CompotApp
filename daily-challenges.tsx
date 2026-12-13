import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetProfileQueryKey, type Profile } from "@workspace/api-client-react";
import { useTelegram } from "./telegram-provider";
import { t } from "@/lib/i18n";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";
type GameKey = "math" | "lucky";
type Challenge = { gameKey: GameKey; numberA: number; numberB: number; played: boolean; reward: number };
const GAME_KEYS: GameKey[] = ["math", "lucky"];
const MISSION_TIERS = [
  { replies: 3, reward: 20, bit: 1 },
  { replies: 8, reward: 40, bit: 2 },
  { replies: 15, reward: 80, bit: 4 },
] as const;

export function DailyChallenges({ profile }: { profile: Profile }) {
  const { language, user } = useTelegram();
  const queryClient = useQueryClient();
  const telegramId = user?.id.toString() || "";
  const [challenges, setChallenges] = useState<Partial<Record<GameKey, Challenge>>>({});
  const [answers, setAnswers] = useState<Partial<Record<GameKey, string>>>({});
  const [results, setResults] = useState<Partial<Record<GameKey, string>>>({});
  const [busy, setBusy] = useState<GameKey | "">("");

  const loadChallenge = async (gameKey: GameKey) => {
    if (!telegramId) return;
    setBusy(gameKey);
    try {
      const response = await fetch(`${BASE_URL}/api/mini-games/challenge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telegramId, gameKey }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load the game");
      setChallenges((current) => ({ ...current, [gameKey]: data as Challenge }));
    } catch (cause) {
      setResults((current) => ({ ...current, [gameKey]: cause instanceof Error ? cause.message : t(language, "gameWrong") }));
    } finally {
      setBusy("");
    }
  };

  useEffect(() => {
    if (telegramId) GAME_KEYS.forEach((key) => void loadChallenge(key));
    // Loading the persisted daily challenges is safe to repeat; the server enforces one attempt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [telegramId]);

  const submitAnswer = async (gameKey: GameKey) => {
    if (!telegramId || !answers[gameKey] || busy) return;
    setBusy(gameKey);
    try {
      const response = await fetch(`${BASE_URL}/api/mini-games/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ telegramId, gameKey, answer: answers[gameKey] }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not submit your answer");
      setChallenges((current) => ({ ...current, [gameKey]: current[gameKey] ? { ...current[gameKey]!, played: true } : undefined }));
      setResults((current) => ({
        ...current,
        [gameKey]: data.won ? t(language, "gameCorrect").replace("{xp}", String(data.xpAwarded)) : t(language, "gameWrong"),
      }));
      void queryClient.invalidateQueries({ queryKey: getGetProfileQueryKey(telegramId) });
    } catch (cause) {
      setResults((current) => ({ ...current, [gameKey]: cause instanceof Error ? cause.message : t(language, "gameWrong") }));
    } finally {
      setBusy("");
    }
  };

  return (
    <section className="rounded-2xl border border-border/50 bg-card p-4" data-testid="section-daily-challenges">
      <h2 className="mb-3 text-sm font-black">{t(language, "missionTitle")}</h2>
      <p className="mb-3 text-[10px] text-muted-foreground">{t(language, "missionProgress").replace("{count}", String(profile.dailyMissionReplies))}</p>
      <div className="space-y-2">
        {MISSION_TIERS.map((tier) => {
          const progress = Math.min(profile.dailyMissionReplies / tier.replies, 1);
          const claimed = (profile.dailyMissionClaims & tier.bit) !== 0;
          return (
            <div key={tier.replies} className="rounded-xl bg-secondary/60 p-2.5">
              <div className="mb-1 flex items-center justify-between gap-2 text-[10px]">
                <span>{t(language, "missionGoal").replace("{count}", String(tier.replies)).replace("{xp}", String(tier.reward))}</span>
                <b className={claimed ? "text-green-500" : "text-muted-foreground"}>{claimed ? "✓" : `${Math.min(profile.dailyMissionReplies, tier.replies)}/${tier.replies}`}</b>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-background"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress * 100}%` }} /></div>
            </div>
          );
        })}
      </div>

      <h2 className="mb-2 mt-5 text-sm font-black">{t(language, "miniGamesTitle")}</h2>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {GAME_KEYS.map((gameKey) => {
          const challenge = challenges[gameKey];
          return (
            <div key={gameKey} className="rounded-xl border border-border/50 bg-secondary/50 p-3">
              <div className="flex items-center justify-between gap-2">
                <b className="text-xs">{t(language, gameKey === "math" ? "mathGame" : "luckyGame")}</b>
                <span className="text-[9px] font-bold text-primary">+{challenge?.reward ?? (gameKey === "math" ? 25 : 50)} XP</span>
              </div>
              {!challenge ? (
                <button type="button" onClick={() => void loadChallenge(gameKey)} disabled={busy !== ""} className="mt-2 w-full rounded-lg bg-primary px-3 py-2 text-[10px] font-bold text-primary-foreground disabled:opacity-50">{t(language, "startGame")}</button>
              ) : challenge.played ? (
                <p className="mt-2 rounded-lg bg-background/70 px-2 py-2 text-center text-[10px] text-muted-foreground">{results[gameKey] || t(language, "attemptUsed")}</p>
              ) : (
                <>
                  <p className="mt-2 text-center text-sm font-black">
                    {gameKey === "math" ? `${challenge.numberA} + ${challenge.numberB} = ?` : `${challenge.numberA}–${challenge.numberB}`}
                  </p>
                  {gameKey === "lucky" ? (
                    <div className="mt-2 grid grid-cols-5 gap-1">
                      {[1, 2, 3, 4, 5].map((number) => <button key={number} type="button" onClick={() => setAnswers((current) => ({ ...current, [gameKey]: String(number) }))} className={`rounded-md py-1.5 text-[10px] font-bold ${answers[gameKey] === String(number) ? "bg-primary text-primary-foreground" : "bg-background"}`}>{number}</button>)}
                    </div>
                  ) : (
                    <input type="number" inputMode="numeric" value={answers[gameKey] ?? ""} onChange={(event) => setAnswers((current) => ({ ...current, [gameKey]: event.target.value }))} placeholder={t(language, "answerLabel")} className="mt-2 w-full rounded-lg border border-border bg-background px-2 py-2 text-center text-xs" />
                  )}
                  <button type="button" onClick={() => void submitAnswer(gameKey)} disabled={!answers[gameKey] || busy !== ""} className="mt-2 w-full rounded-lg bg-primary px-3 py-2 text-[10px] font-bold text-primary-foreground disabled:opacity-50">{busy === gameKey ? "…" : t(language, "submitAnswer")}</button>
                  {results[gameKey] && <p className="mt-2 text-center text-[10px]">{results[gameKey]}</p>}
                </>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
