import { eq } from "drizzle-orm";
import { db, profilesTable } from "@workspace/db";
import { logger } from "./logger";

const RANKS = [
  { min: 0, label: "Bronze Noob 🥉" },
  { min: 100, label: "Silver Tryhard 🥈" },
  { min: 500, label: "Gold Sweatlord 🥇" },
  { min: 1500, label: "Platinum Bot 💎" },
  { min: 3000, label: "Diamond Gigachad 💠" },
  { min: 6000, label: "Grandmaster 🏆" },
  { min: 10000, label: "LEGENDARY GIGA-BOSS 👑" },
];
const nextFrameChangeAt = new Map<string, number>();

function getRank(xp: number): string {
  let rank = RANKS[0].label;
  for (const rankEntry of RANKS) {
    if (xp >= rankEntry.min) rank = rankEntry.label;
  }
  return rank;
}

function isBirthdayWindow(): boolean {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Kyiv",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return day >= "2026-11-17" && day < "2026-11-20";
}

function getsBirthdayFrame(telegramId: string): boolean {
  return Array.from(telegramId).reduce((sum, character) => sum + character.charCodeAt(0), 0) % 3 === 0;
}

async function updateBotActivity(): Promise<void> {
  try {
    const bots = await db.select({
      telegramId: profilesTable.telegramId,
      xp: profilesTable.xp,
      isBlocked: profilesTable.isBlocked,
      avatarFrame: profilesTable.avatarFrame,
      ownsHalloweenFrame1: profilesTable.ownsHalloweenFrame1,
      ownsHalloweenFrame2: profilesTable.ownsHalloweenFrame2,
      ownsBirthdayFrame: profilesTable.ownsBirthdayFrame,
    }).from(profilesTable).where(eq(profilesTable.isBot, true));
    const now = Date.now();

    await Promise.all(bots.map(async (bot) => {
      if (bot.isBlocked) return;

      const online = Math.random() < 0.45;
      const xp = bot.xp + 2 + Math.floor(Math.random() * 7);
      const ownsBirthdayFrame = bot.ownsBirthdayFrame || (isBirthdayWindow() && getsBirthdayFrame(bot.telegramId));
      const availableFrames = [
        ...(bot.ownsHalloweenFrame1 ? ["halloween-1"] : []),
        ...(bot.ownsHalloweenFrame2 ? ["halloween-2"] : []),
        ...(ownsBirthdayFrame ? ["birthday-1"] : []),
      ];
      let avatarFrame = bot.avatarFrame;
      const nextChange = nextFrameChangeAt.get(bot.telegramId);
      if (nextChange === undefined) {
        nextFrameChangeAt.set(bot.telegramId, now + 15 * 60_000 + Math.floor(Math.random() * 15 * 60_000));
      } else if (now >= nextChange) {
        const alternatives = availableFrames.filter((frame) => frame !== bot.avatarFrame);
        if (alternatives.length) avatarFrame = alternatives[Math.floor(Math.random() * alternatives.length)];
        nextFrameChangeAt.set(bot.telegramId, now + 15 * 60_000 + Math.floor(Math.random() * 15 * 60_000));
      }
      await db.update(profilesTable).set({
        lastSeen: online ? new Date(now) : new Date(now - 10 * 60 * 1000),
        xp,
        rank: getRank(xp),
        avatarFrame,
        ownsBirthdayFrame,
      }).where(eq(profilesTable.telegramId, bot.telegramId));
    }));
  } catch (error) {
    logger.error({ err: error }, "Bot activity simulation failed");
  }
}

export function startBotActivity(): void {
  const timer = setInterval(() => void updateBotActivity(), 60_000);
  timer.unref();
  void updateBotActivity();
}
