import { Router } from "express";
import { db } from "@workspace/db";
import { appSettingsTable, friendMessagesTable, friendshipsTable, messagesTable, miniGameSessionsTable, profilesTable } from "@workspace/db";
import { and, eq, desc, gt, sql, ilike, or } from "drizzle-orm";
import {
  GetProfileParams,
  UpsertProfileBody,
  GetLeaderboardQueryParams,
  PatchProfileBody,
  HeartbeatBody,
  AdminGrantVerifiedBody,
  AdminGrantSupporterBody,
  AdminGrantPremiumBody,
  AdminAdjustXpBody,
  AdminCreateBotBody,
  AdminDeleteBotBody,
  ClaimBirthdayCelebrationBody,
  ClaimChannelSubscriptionTaskBody,
  ClaimChannelSubscriptionTaskResponse,
  RedeemBirthdayFrameBody,
  CreateDailyMiniGameChallengeBody,
  SubmitDailyMiniGameAnswerBody,
  RedeemHalloweenItemBody,
  SetAdminUpdateModeBody,
} from "@workspace/api-zod";
import { isAdminUsername, normalizeUsername } from "../lib/admin";

const router = Router();

const RANKS = [
  { min: 0, label: "Bronze Noob 🥉" },
  { min: 100, label: "Silver Tryhard 🥈" },
  { min: 500, label: "Gold Sweatlord 🥇" },
  { min: 1500, label: "Platinum Bot 💎" },
  { min: 3000, label: "Diamond Gigachad 💠" },
  { min: 6000, label: "Grandmaster 🏆" },
  { min: 10000, label: "LEGENDARY GIGA-BOSS 👑" },
];

function getRank(xp: number): string {
  let rank = RANKS[0].label;
  for (const r of RANKS) {
    if (xp >= r.min) rank = r.label;
  }
  return rank;
}

const ONLINE_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes
const BIRTHDAY_START = "2026-12-01";
const BIRTHDAY_END = "2027-01-15";
const MISSION_TIERS = [
  { replies: 3, reward: 20, bit: 1 },
  { replies: 8, reward: 40, bit: 2 },
  { replies: 15, reward: 80, bit: 4 },
] as const;
const MINI_GAME_REWARDS = { math: 25, lucky: 50 } as const;
const CHANNEL_USERNAME = "@Compotbots";

type TelegramChatMember = {
  status: "creator" | "administrator" | "member" | "restricted" | "left" | "kicked";
  is_member?: boolean;
};

type TelegramApiEnvelope<T> = { ok: boolean; result?: T };
let channelBotAdminCache: { isAdmin: boolean; expiresAt: number } | null = null;

async function telegramApiCall<T>(token: string, method: string, payload: Record<string, string | number> = {}): Promise<T> {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json() as TelegramApiEnvelope<T>;
  if (!response.ok || !data.ok || data.result == null) {
    throw new Error("Telegram API request failed");
  }
  return data.result;
}

async function canBotVerifyChannelMembers(token: string): Promise<boolean> {
  if (channelBotAdminCache && channelBotAdminCache.expiresAt > Date.now()) {
    return channelBotAdminCache.isAdmin;
  }
  const bot = await telegramApiCall<{ id: number }>(token, "getMe");
  const member = await telegramApiCall<TelegramChatMember>(token, "getChatMember", {
    chat_id: CHANNEL_USERNAME,
    user_id: bot.id,
  });
  const isAdmin = member.status === "creator" || member.status === "administrator";
  channelBotAdminCache = { isAdmin, expiresAt: Date.now() + 60_000 };
  return isAdmin;
}

function kyivDate(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Kyiv",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function isUserOnline(lastSeen: Date | null): boolean {
  if (!lastSeen) return false;
  return Date.now() - lastSeen.getTime() < ONLINE_THRESHOLD_MS;
}

function formatProfile(p: typeof profilesTable.$inferSelect) {
  return {
    id: p.id,
    telegramId: p.telegramId,
    firstName: p.firstName,
    lastName: p.lastName ?? null,
    username: p.username ?? null,
    customUsername: p.customUsername ?? null,
    photoUrl: p.isBlocked ? null : p.photoUrl ?? null,
    avatarPreset: p.isBlocked ? null : p.avatarPreset ?? null,
    avatarFrame: p.avatarFrame ?? null,
    ownsHalloweenFrame1: p.ownsHalloweenFrame1,
    ownsHalloweenFrame2: p.ownsHalloweenFrame2,
    ownsHalloweenBadge: p.ownsHalloweenBadge,
    ownsBirthdayFrame: p.ownsBirthdayFrame,
    birthdayRewardClaimed: p.birthdayRewardClaimed,
    birthdayAnimationSeen: p.birthdayAnimationSeen,
    channelTaskClaimed: p.channelTaskClaimed,
    bottomNavStyle: p.bottomNavStyle,
    dailyMissionReplies: p.missionDate === new Date().toISOString().slice(0, 10) ? p.missionReplies : 0,
    dailyMissionClaims: p.missionDate === new Date().toISOString().slice(0, 10) ? p.missionClaims : 0,
    xp: p.xp,
    messageCount: p.messageCount,
    rank: p.rank,
    lang: p.lang,
    theme: p.theme,
    isVerified: p.isVerified,
    isPremium: p.isPremium,
    isSupporter: p.isSupporter,
    isTester: p.isTester,
    isBlogger: p.isBlogger,
    isHalloweenBadge: p.isHalloweenBadge,
    isBlocked: p.isBlocked,
    isBot: p.isBot,
    isAdmin: p.isAdmin,
    isOnline: isUserOnline(p.lastSeen),
    createdAt: p.createdAt.toISOString(),
  };
}

async function findByUsername(value: string) {
  const username = normalizeUsername(value);
  const rows = await db
    .select()
    .from(profilesTable)
    .where(
      or(
        ilike(profilesTable.username, username),
        ilike(profilesTable.customUsername, username),
        eq(profilesTable.telegramId, value.trim()),
      ),
    )
    .limit(1);
  return rows[0];
}

// GET /api/profile/:telegramId
router.get("/profile/:telegramId", async (req, res): Promise<void> => {
  const parsed = GetProfileParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { telegramId } = parsed.data;
  const rows = await db
    .select()
    .from(profilesTable)
    .where(eq(profilesTable.telegramId, telegramId))
    .limit(1);

  if (rows.length === 0) {
    res.status(404).json({ error: "Profile not found" });
    return;
  }

  res.json(formatProfile(rows[0]));
});

// POST /api/profile — upsert
router.post("/profile", async (req, res): Promise<void> => {
  const parsed = UpsertProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { telegramId, firstName, lastName, username, photoUrl, lang } = parsed.data;
  const isAdmin = isAdminUsername(username);

  const existing = await db
    .select()
    .from(profilesTable)
    .where(eq(profilesTable.telegramId, telegramId))
    .limit(1);

  let profile: typeof profilesTable.$inferSelect;

  if (existing.length === 0) {
    const [inserted] = await db
      .insert(profilesTable)
      .values({
        telegramId,
        firstName,
        lastName: lastName ?? null,
        username: username ?? null,
        photoUrl: photoUrl ?? null,
        lang: lang ?? "en",
        rank: getRank(0),
        isAdmin,
        lastSeen: new Date(),
      })
      .returning();
    profile = inserted;
  } else {
    const [updated] = await db
      .update(profilesTable)
      .set({
        firstName,
        lastName: lastName ?? null,
        username: username ?? null,
        photoUrl: existing[0].isBlocked ? null : existing[0].photoUrl ?? photoUrl ?? null, // keep custom photo if set
         // The Telegram locale is only a default for new profiles. Preserve the
         // language the user selected in the Mini App across later launches.
         lang: existing[0].lang || lang || "en",
        isAdmin: isAdmin || existing[0].isAdmin,
        lastSeen: existing[0].isBlocked ? existing[0].lastSeen : new Date(),
      })
      .where(eq(profilesTable.telegramId, telegramId))
      .returning();
    profile = updated;
  }

  res.json(formatProfile(profile));
});

// POST /api/profile/patch — update custom fields
router.post("/profile/patch", async (req, res): Promise<void> => {
  const parsed = PatchProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { telegramId, customUsername, photoUrl, avatarPreset, theme, lang, bottomNavStyle } = parsed.data;

  const existing = await db
    .select()
    .from(profilesTable)
    .where(eq(profilesTable.telegramId, telegramId))
    .limit(1);

  if (existing.length === 0) {
    res.status(404).json({ error: "Profile not found" });
    return;
  }

  if (existing[0].isBlocked) {
    res.status(403).json({ error: "User is blocked" });
    return;
  }

  const updateData: Partial<typeof profilesTable.$inferInsert> = {};
  if (customUsername !== undefined) updateData.customUsername = customUsername;
  if (photoUrl !== undefined) updateData.photoUrl = photoUrl;
  if (avatarPreset !== undefined) updateData.avatarPreset = avatarPreset;
  if (theme !== undefined) updateData.theme = theme;
  if (lang !== undefined) updateData.lang = lang;
  if (bottomNavStyle !== undefined) updateData.bottomNavStyle = bottomNavStyle;

  const [updated] = await db
    .update(profilesTable)
    .set(updateData)
    .where(eq(profilesTable.telegramId, telegramId))
    .returning();

  res.json(formatProfile(updated));
});

router.post("/profile/halloween-item", async (req, res): Promise<void> => {
  const parsed = RedeemHalloweenItemBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { telegramId, item, equipped } = parsed.data;
  const itemConfig = {
    frame1: { frame: "halloween-1" },
    frame2: { frame: "halloween-2" },
    badge: { frame: null },
  } as const;
  const config = itemConfig[item];

  const result = await db.transaction(async (tx) => {
    const [current] = await tx.select().from(profilesTable)
      .where(eq(profilesTable.telegramId, telegramId))
      .for("update")
      .limit(1);
    if (!current) return { error: "Profile not found", status: 404 as const };
    if (current.isBlocked) return { error: "Blocked profiles cannot change decorations", status: 403 as const };

    const active = item === "badge"
      ? current.isHalloweenBadge
      : current.avatarFrame === config.frame;
    const owns = item === "badge"
      ? current.ownsHalloweenBadge || active
      : item === "frame1"
        ? current.ownsHalloweenFrame1 || active
        : current.ownsHalloweenFrame2 || active;

    if (!equipped && !active) return { profile: current };
    if (equipped && !owns) {
      return { error: "The Halloween promotion has ended. Only previously earned items can be equipped.", status: 410 as const };
    }

    const updates: Partial<typeof profilesTable.$inferInsert> = {};
    if (item === "badge") {
      updates.isHalloweenBadge = equipped;
      updates.ownsHalloweenBadge = owns || equipped;
    } else if (item === "frame1") {
      updates.avatarFrame = equipped ? config.frame : null;
      updates.ownsHalloweenFrame1 = owns || equipped;
    } else {
      updates.avatarFrame = equipped ? config.frame : null;
      updates.ownsHalloweenFrame2 = owns || equipped;
    }
    const [updated] = await tx.update(profilesTable)
      .set(updates)
      .where(eq(profilesTable.telegramId, telegramId))
      .returning();
    return { profile: updated };
  });

  if ("status" in result) {
    res.status(result.status ?? 400).json({ error: result.error ?? "Could not update Halloween item" });
    return;
  }
  res.json(formatProfile(result.profile));
});

// GET /api/profile/by-username/:username — public profile view
router.get("/profile/by-username/:username", async (req, res): Promise<void> => {
  const profile = await findByUsername(req.params.username);
  if (!profile) {
    res.status(404).json({ error: "Profile not found" });
    return;
  }
  res.json(formatProfile(profile));
});

// POST /api/profile/heartbeat — update lastSeen
router.post("/profile/birthday-frame", async (req, res): Promise<void> => {
  const parsed = RedeemBirthdayFrameBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [current] = await db.select().from(profilesTable)
    .where(eq(profilesTable.telegramId, parsed.data.telegramId)).limit(1);
  if (!current) {
    res.status(404).json({ error: "Profile not found" });
    return;
  }
  if (current.isBlocked || !current.ownsBirthdayFrame) {
    res.status(403).json({ error: "This frame has not been earned by this profile" });
    return;
  }
  const [updated] = await db.update(profilesTable)
    .set({ avatarFrame: parsed.data.equipped ? "birthday-1" : current.avatarFrame === "birthday-1" ? null : current.avatarFrame })
    .where(eq(profilesTable.telegramId, parsed.data.telegramId))
    .returning();
  res.json(formatProfile(updated));
});

router.post("/profile/channel-subscription-task", async (req, res): Promise<void> => {
  const parsed = ClaimChannelSubscriptionTaskBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const telegramId = parsed.data.telegramId;
  const userId = Number(telegramId);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    res.status(400).json({ error: "Invalid Telegram user ID" });
    return;
  }

  const [profile] = await db.select().from(profilesTable)
    .where(eq(profilesTable.telegramId, telegramId)).limit(1);
  if (!profile || profile.isBlocked || profile.isBot) {
    res.status(403).json({ error: "Profile is unavailable" });
    return;
  }
  if (profile.channelTaskClaimed) {
    res.json(ClaimChannelSubscriptionTaskResponse.parse({
      subscribed: true,
      claimed: false,
      alreadyClaimed: true,
      xpAwarded: 0,
      xp: profile.xp,
      rank: profile.rank,
    }));
    return;
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    res.status(503).json({ error: "Channel subscription verification is not configured" });
    return;
  }

  let subscribed = false;
  try {
    if (!(await canBotVerifyChannelMembers(token))) {
      res.status(503).json({ error: "The channel bot must be an administrator to verify subscriptions" });
      return;
    }
    const member = await telegramApiCall<TelegramChatMember>(token, "getChatMember", {
      chat_id: CHANNEL_USERNAME,
      user_id: userId,
    });
    subscribed = member.status === "creator"
      || member.status === "administrator"
      || member.status === "member"
      || (member.status === "restricted" && member.is_member === true);
  } catch {
    res.status(502).json({ error: "Could not verify channel subscription" });
    return;
  }

  if (!subscribed) {
    res.json(ClaimChannelSubscriptionTaskResponse.parse({
      subscribed: false,
      claimed: false,
      alreadyClaimed: false,
      xpAwarded: 0,
      xp: profile.xp,
      rank: profile.rank,
    }));
    return;
  }

  const result = await db.transaction(async (tx) => {
    const [current] = await tx.select().from(profilesTable)
      .where(eq(profilesTable.telegramId, telegramId)).for("update").limit(1);
    if (!current || current.isBlocked || current.isBot) return null;
    if (current.channelTaskClaimed) {
      return {
        subscribed: true,
        claimed: false,
        alreadyClaimed: true,
        xpAwarded: 0,
        xp: current.xp,
        rank: current.rank,
      };
    }
    const xp = current.xp + 500;
    const rank = getRank(xp);
    await tx.update(profilesTable).set({
      channelTaskClaimed: true,
      xp,
      rank,
    }).where(eq(profilesTable.telegramId, telegramId));
    return {
      subscribed: true,
      claimed: true,
      alreadyClaimed: false,
      xpAwarded: 500,
      xp,
      rank,
    };
  });
  if (!result) {
    res.status(403).json({ error: "Profile is unavailable" });
    return;
  }
  res.json(ClaimChannelSubscriptionTaskResponse.parse(result));
});

router.post("/birthday/celebration", async (req, res): Promise<void> => {
  const parsed = ClaimBirthdayCelebrationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const today = kyivDate();
  if (today < BIRTHDAY_START || today >= BIRTHDAY_END) {
    res.status(403).json({ error: "The birthday event is not active" });
    return;
  }
  const result = await db.transaction(async (tx) => {
    const [current] = await tx.select().from(profilesTable)
      .where(eq(profilesTable.telegramId, parsed.data.telegramId))
      .for("update")
      .limit(1);
    if (!current || current.isBlocked || current.isBot) return null;
    const rewardGranted = !current.birthdayRewardClaimed;
    const showCelebration = !current.birthdayAnimationSeen;
    const xpAwarded = rewardGranted ? 5000 : 0;
    const nextXp = current.xp + xpAwarded;
    await tx.update(profilesTable).set({
      xp: nextXp,
      rank: getRank(nextXp),
      birthdayRewardClaimed: true,
      birthdayAnimationSeen: true,
      ownsBirthdayFrame: true,
    }).where(eq(profilesTable.telegramId, current.telegramId));
    return { showCelebration, rewardGranted, xpAwarded, birthdayFrameOwned: true };
  });
  if (!result) {
    res.status(403).json({ error: "Profile is unavailable" });
    return;
  }
  res.json(result);
});

router.post("/mini-games/challenge", async (req, res): Promise<void> => {
  const parsed = CreateDailyMiniGameChallengeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { telegramId, gameKey } = parsed.data;
  const [profile] = await db.select().from(profilesTable)
    .where(eq(profilesTable.telegramId, telegramId)).limit(1);
  if (!profile || profile.isBlocked || profile.isBot) {
    res.status(403).json({ error: "Profile is unavailable" });
    return;
  }
  const gameDate = new Date().toISOString().slice(0, 10);
  const numberA = gameKey === "math" ? 2 + Math.floor(Math.random() * 11) : 1;
  const numberB = gameKey === "math" ? 2 + Math.floor(Math.random() * 11) : 5;
  const answer = gameKey === "math"
    ? String(numberA + numberB)
    : String(1 + Math.floor(Math.random() * 5));
  await db.insert(miniGameSessionsTable).values({
    telegramId, gameKey, gameDate, numberA, numberB, answer,
  }).onConflictDoNothing({
    target: [miniGameSessionsTable.telegramId, miniGameSessionsTable.gameDate, miniGameSessionsTable.gameKey],
  });
  const [session] = await db.select().from(miniGameSessionsTable).where(and(
    eq(miniGameSessionsTable.telegramId, telegramId),
    eq(miniGameSessionsTable.gameDate, gameDate),
    eq(miniGameSessionsTable.gameKey, gameKey),
  )).limit(1);
  if (!session) {
    res.status(500).json({ error: "Could not start the game" });
    return;
  }
  res.json({
    gameKey,
    numberA: session.numberA,
    numberB: session.numberB,
    played: session.completed,
    reward: MINI_GAME_REWARDS[gameKey],
  });
});

router.post("/mini-games/answer", async (req, res): Promise<void> => {
  const parsed = SubmitDailyMiniGameAnswerBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { telegramId, gameKey } = parsed.data;
  const gameDate = new Date().toISOString().slice(0, 10);
  const result = await db.transaction(async (tx) => {
    const [session] = await tx.select().from(miniGameSessionsTable).where(and(
      eq(miniGameSessionsTable.telegramId, telegramId),
      eq(miniGameSessionsTable.gameDate, gameDate),
      eq(miniGameSessionsTable.gameKey, gameKey),
    )).for("update").limit(1);
    if (!session) return { error: "Start today's game first", status: 404 as const };
    if (session.completed) return { error: "Today's attempt has already been used", status: 409 as const };
    const [profile] = await tx.select().from(profilesTable)
      .where(eq(profilesTable.telegramId, telegramId)).for("update").limit(1);
    if (!profile || profile.isBlocked || profile.isBot) {
      return { error: "Profile is unavailable", status: 403 as const };
    }
    const won = parsed.data.answer.trim() === session.answer;
    const xpAwarded = won ? MINI_GAME_REWARDS[gameKey] : 0;
    const nextXp = profile.xp + xpAwarded;
    await tx.update(miniGameSessionsTable).set({ completed: true, won })
      .where(eq(miniGameSessionsTable.id, session.id));
    if (xpAwarded > 0) {
      await tx.update(profilesTable).set({ xp: nextXp, rank: getRank(nextXp) })
        .where(eq(profilesTable.telegramId, telegramId));
    }
    return { won, xpAwarded, xp: nextXp, rank: getRank(nextXp) };
  });
  if ("status" in result) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json(result);
});

router.post("/profile/heartbeat", async (req, res): Promise<void> => {
  const parsed = HeartbeatBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { telegramId } = parsed.data;

  const existing = await db
    .select()
    .from(profilesTable)
    .where(eq(profilesTable.telegramId, telegramId))
    .limit(1);

  let premiumReward = 0;
  if (existing.length > 0) {
    const profile = existing[0];
    if (profile.isBlocked) {
      res.status(403).json({ error: "User is blocked" });
      return;
    }
    const now = new Date();
    const lastReward = profile.lastPremiumReward?.getTime() ?? 0;
    const shouldReward = profile.isPremium && now.getTime() - lastReward >= 24 * 60 * 60 * 1000;
    const nextXp = profile.xp + (shouldReward ? 10 : 0);
    premiumReward = shouldReward ? 10 : 0;
    await db
      .update(profilesTable)
      .set({
        lastSeen: now,
        xp: nextXp,
        rank: getRank(nextXp),
        lastPremiumReward: shouldReward ? now : profile.lastPremiumReward,
      })
      .where(eq(profilesTable.telegramId, telegramId));
  }

  res.json({ ok: true, premiumReward });
});

// GET /api/leaderboard
router.get("/leaderboard", async (req, res): Promise<void> => {
  const parsed = GetLeaderboardQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { limit } = parsed.data;
  const rows = await db
    .select()
    .from(profilesTable)
    .orderBy(desc(profilesTable.xp))
    .limit(limit ?? 10);

  res.json(rows.map(formatProfile));
});

// GET /api/online-stats
router.get("/online-stats", async (_req, res): Promise<void> => {
  const threshold = new Date(Date.now() - ONLINE_THRESHOLD_MS);

  const [onlineResult] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(profilesTable)
    .where(gt(profilesTable.lastSeen, threshold));

  const [totalResult] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(profilesTable);

  res.json({
    online: onlineResult?.count ?? 0,
    total: totalResult?.count ?? 0,
  });
});

// helper: check admin and grant a flag
async function adminGrant(
  schema: typeof AdminGrantVerifiedBody | typeof AdminGrantSupporterBody | typeof AdminGrantPremiumBody,
  field: "isVerified" | "isSupporter" | "isPremium" | "isHalloweenBadge",
  req: import("express").Request,
  res: import("express").Response
): Promise<void> {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { adminUsername, targetUsername, revoke } = parsed.data;
  const adminRows = await findByUsername(adminUsername);
  if (!adminRows?.isAdmin || !isAdminUsername(adminRows.username)) {
    res.status(403).json({ error: "Not an admin" });
    return;
  }

  const target = await findByUsername(targetUsername);
  if (!target) {
    res.status(404).json({ error: "Target user not found" });
    return;
  }
  const [updated] = await db
    .update(profilesTable)
    .set(field === "isHalloweenBadge"
      ? { isHalloweenBadge: !revoke, ownsHalloweenBadge: !revoke }
      : { [field]: !revoke })
    .where(eq(profilesTable.telegramId, target.telegramId))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Target user not found" });
    return;
  }
  res.json(formatProfile(updated));
}

async function adminFlag(
  field: "isTester" | "isBlogger",
  req: import("express").Request,
  res: import("express").Response,
): Promise<void> {
  await adminGrant(AdminGrantVerifiedBody, field as "isVerified", req, res);
}

async function adminFrame(
  frame: "halloween-1" | "halloween-2" | "birthday-1",
  req: import("express").Request,
  res: import("express").Response,
): Promise<void> {
  const parsed = AdminGrantVerifiedBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { adminUsername, targetUsername, revoke } = parsed.data;
  const admin = await findByUsername(adminUsername);
  if (!admin?.isAdmin || !isAdminUsername(admin.username)) {
    res.status(403).json({ error: "Not an admin" });
    return;
  }
  const target = await findByUsername(targetUsername);
  if (!target) {
    res.status(404).json({ error: "Target user not found" });
    return;
  }
  const updateData: Partial<typeof profilesTable.$inferInsert> = frame === "halloween-1"
    ? { avatarFrame: revoke ? null : frame, ownsHalloweenFrame1: !revoke }
    : frame === "birthday-1"
      ? { avatarFrame: revoke ? null : frame, ownsBirthdayFrame: !revoke }
      : { avatarFrame: revoke ? null : frame, ownsHalloweenFrame2: !revoke };
  const [updated] = await db
    .update(profilesTable)
    .set(updateData)
    .where(eq(profilesTable.telegramId, target.telegramId))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Target user not found" });
    return;
  }
  res.json(formatProfile(updated));
}

async function adminBlock(
  req: import("express").Request,
  res: import("express").Response,
): Promise<void> {
  const parsed = AdminGrantVerifiedBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { adminUsername, targetUsername, revoke } = parsed.data;
  const admin = await findByUsername(adminUsername);
  if (!admin?.isAdmin || !isAdminUsername(admin.username)) {
    res.status(403).json({ error: "Not an admin" });
    return;
  }

  const target = await findByUsername(targetUsername);
  if (!target) {
    res.status(404).json({ error: "Target user not found" });
    return;
  }

  if (revoke) {
    const [updated] = await db
      .update(profilesTable)
      .set({ isBlocked: false })
      .where(eq(profilesTable.telegramId, target.telegramId))
      .returning();
    res.json(formatProfile(updated));
    return;
  }

  const updated = await db.transaction(async (tx) => {
    await tx.delete(messagesTable).where(eq(messagesTable.telegramId, target.telegramId));
    await tx.delete(friendMessagesTable).where(or(
      eq(friendMessagesTable.senderTelegramId, target.telegramId),
      eq(friendMessagesTable.recipientTelegramId, target.telegramId),
    ));
    await tx.delete(friendshipsTable).where(or(
      eq(friendshipsTable.requesterTelegramId, target.telegramId),
      eq(friendshipsTable.addresseeTelegramId, target.telegramId),
    ));
    await tx.delete(miniGameSessionsTable).where(eq(miniGameSessionsTable.telegramId, target.telegramId));
    const [blocked] = await tx
      .update(profilesTable)
      .set({
        customUsername: null,
        photoUrl: null,
        avatarPreset: null,
        avatarFrame: null,
        xp: 0,
        messageCount: 0,
        rank: getRank(0),
        isVerified: false,
        isPremium: false,
        isSupporter: false,
        isTester: false,
        isBlogger: false,
        isHalloweenBadge: false,
        ownsHalloweenFrame1: false,
        ownsHalloweenFrame2: false,
        ownsHalloweenBadge: false,
        ownsBirthdayFrame: false,
        birthdayRewardClaimed: false,
        birthdayAnimationSeen: false,
        channelTaskClaimed: false,
        bottomNavStyle: "android",
        missionDate: null,
        missionReplies: 0,
        missionClaims: 0,
        friendXpDay: null,
        friendXpToday: 0,
        isBlocked: true,
        lastSeen: new Date(Date.now() - 10 * 60 * 1000),
        lastPremiumReward: null,
      })
      .where(eq(profilesTable.telegramId, target.telegramId))
      .returning();
    return blocked;
  });

  res.json(formatProfile(updated));
}

// Admin search is username-first so IDs never need to be copied around.
router.get("/admin/users", async (req, res): Promise<void> => {
  const adminUsername = String(req.query.adminUsername ?? "");
  const admin = await findByUsername(adminUsername);
  if (!admin?.isAdmin || !isAdminUsername(admin.username)) {
    res.status(403).json({ error: "Not an admin" });
    return;
  }
  const search = String(req.query.search ?? "").trim();
  const where = search
    ? or(
        ilike(profilesTable.username, `%${search.replace(/^@+/, "")}%`),
        ilike(profilesTable.customUsername, `%${search.replace(/^@+/, "")}%`),
        ilike(profilesTable.firstName, `%${search}%`),
        ilike(profilesTable.telegramId, `%${search}%`),
      )
    : undefined;
  const rows = await db
    .select()
    .from(profilesTable)
    .where(where)
    .orderBy(desc(profilesTable.createdAt))
    .limit(50);
  res.json(rows.map(formatProfile));
});

router.post("/admin/xp", async (req, res): Promise<void> => {
  const parsed = AdminAdjustXpBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const admin = await findByUsername(parsed.data.adminUsername);
  const target = await findByUsername(parsed.data.targetUsername);
  if (!admin?.isAdmin || !isAdminUsername(admin.username)) {
    res.status(403).json({ error: "Not an admin" });
    return;
  }
  if (!target) {
    res.status(404).json({ error: "Target user not found" });
    return;
  }
  const xp = Math.max(0, target.xp + parsed.data.amount);
  const [updated] = await db.update(profilesTable).set({ xp, rank: getRank(xp) })
    .where(eq(profilesTable.telegramId, target.telegramId)).returning();
  res.json(formatProfile(updated));
});

// POST /api/admin/verify
router.post("/admin/verify", (req, res) => adminGrant(AdminGrantVerifiedBody, "isVerified", req, res));

// POST /api/admin/supporter
router.post("/admin/supporter", (req, res) => adminGrant(AdminGrantSupporterBody, "isSupporter", req, res));

// POST /api/admin/premium
router.post("/admin/premium", (req, res) => adminGrant(AdminGrantPremiumBody, "isPremium", req, res));
router.post("/admin/tester", (req, res) => adminFlag("isTester", req, res));
router.post("/admin/blogger", (req, res) => adminFlag("isBlogger", req, res));
router.post("/admin/halloween-frame-1", (req, res) => adminFrame("halloween-1", req, res));
router.post("/admin/birthday-frame", (req, res) => adminFrame("birthday-1", req, res));
router.post("/admin/halloween-frame-2", (req, res) => adminFrame("halloween-2", req, res));
router.post("/admin/halloween-badge", (req, res) => adminGrant(AdminGrantVerifiedBody, "isHalloweenBadge", req, res));
router.post("/admin/block", adminBlock);

router.post("/admin/bots", async (req, res): Promise<void> => {
  const parsed = AdminCreateBotBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const admin = await findByUsername(parsed.data.adminUsername);
  if (!admin?.isAdmin || !isAdminUsername(admin.username)) {
    res.status(403).json({ error: "Not an admin" });
    return;
  }
  const cleanUsername = parsed.data.username.replace(/^@+/, "");
  const existing = await findByUsername(cleanUsername);
  if (existing) {
    res.status(409).json({ error: "Username already exists" });
    return;
  }
  const [created] = await db.insert(profilesTable).values({
    telegramId: `bot:${normalizeUsername(cleanUsername)}`,
    firstName: parsed.data.firstName?.trim() || cleanUsername,
    username: cleanUsername,
    photoUrl: parsed.data.photoUrl ?? null,
    isBot: true,
    lastSeen: new Date(Date.now() - 10 * 60 * 1000),
    rank: getRank(0),
  }).returning();
  res.json(formatProfile(created));
});

router.post("/admin/bots/delete", async (req, res): Promise<void> => {
  const parsed = AdminDeleteBotBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const admin = await findByUsername(parsed.data.adminUsername);
  if (!admin?.isAdmin || !isAdminUsername(admin.username)) {
    res.status(403).json({ error: "Not an admin" });
    return;
  }

  const targetTelegramId = parsed.data.targetTelegramId;
  const deleted = await db.transaction(async (tx) => {
    const [target] = await tx.select({ isBot: profilesTable.isBot })
      .from(profilesTable)
      .where(eq(profilesTable.telegramId, targetTelegramId))
      .limit(1);
    if (!target?.isBot) return false;

    await tx.delete(miniGameSessionsTable).where(eq(miniGameSessionsTable.telegramId, targetTelegramId));
    await tx.delete(messagesTable).where(eq(messagesTable.telegramId, targetTelegramId));
    await tx.delete(friendMessagesTable).where(or(
      eq(friendMessagesTable.senderTelegramId, targetTelegramId),
      eq(friendMessagesTable.recipientTelegramId, targetTelegramId),
    ));
    await tx.delete(friendshipsTable).where(or(
      eq(friendshipsTable.requesterTelegramId, targetTelegramId),
      eq(friendshipsTable.addresseeTelegramId, targetTelegramId),
    ));
    const removed = await tx.delete(profilesTable).where(and(
      eq(profilesTable.telegramId, targetTelegramId),
      eq(profilesTable.isBot, true),
    )).returning({ telegramId: profilesTable.telegramId });
    return removed.length > 0;
  });
  if (!deleted) {
    res.status(404).json({ error: "Bot profile not found" });
    return;
  }
  res.json({ ok: true, telegramId: targetTelegramId });
});

router.get("/update-mode", async (_req, res): Promise<void> => {
  const [settings] = await db.select({ enabled: appSettingsTable.updateModeEnabled })
    .from(appSettingsTable)
    .where(eq(appSettingsTable.id, 1))
    .limit(1);
  res.json({ enabled: settings?.enabled ?? false });
});

router.post("/admin/update-mode", async (req, res): Promise<void> => {
  const parsed = SetAdminUpdateModeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const admin = await findByUsername(parsed.data.adminUsername);
  if (!admin?.isAdmin || !isAdminUsername(admin.username)) {
    res.status(403).json({ error: "Not an admin" });
    return;
  }
  const [settings] = await db.insert(appSettingsTable).values({
    id: 1,
    updateModeEnabled: parsed.data.enabled,
  }).onConflictDoUpdate({
    target: appSettingsTable.id,
    set: { updateModeEnabled: parsed.data.enabled },
  }).returning({ enabled: appSettingsTable.updateModeEnabled });
  res.json({ enabled: settings.enabled });
});

export default router;
