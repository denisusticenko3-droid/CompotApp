import { Router } from "express";
import { and, asc, desc, eq, ilike, inArray, isNull, or } from "drizzle-orm";
import { db, friendMessagesTable, friendshipsTable, profilesTable } from "@workspace/db";
import {
  GetFriendUnreadCountQueryParams,
  ListFriendCandidatesQueryParams,
  ListFriendConversationsQueryParams,
  ListFriendMessagesQueryParams,
  ListFriendRequestsQueryParams,
  RespondToFriendRequestBody,
  RespondToFriendRequestParams,
  SendFriendMessageBody,
  SendFriendRequestBody,
} from "@workspace/api-zod";
import { isAdminUsername, normalizeUsername } from "../lib/admin";

const router = Router();
const FRIEND_XP_PER_REPLY = 5;
const FRIEND_XP_DAILY_LIMIT = 50;
const DAILY_MISSION_TIERS = [
  { replies: 3, reward: 20, bit: 1 },
  { replies: 8, reward: 40, bit: 2 },
  { replies: 15, reward: 80, bit: 4 },
] as const;

function isSupportDeveloper(profile: typeof profilesTable.$inferSelect): boolean {
  const username = normalizeUsername(profile.username ?? "");
  return username === "ntytrl" || username === "dachik228";
}

function isAnnouncementsOnlyDeveloper(profile: typeof profilesTable.$inferSelect): boolean {
  return profile.isAdmin && normalizeUsername(profile.username ?? "") === "dev";
}

function isDeveloperChat(profile: typeof profilesTable.$inferSelect): boolean {
  return isAnnouncementsOnlyDeveloper(profile) || isSupportDeveloper(profile);
}

const RANKS = [
  { min: 0, label: "Bronze Noob 🥉" },
  { min: 100, label: "Silver Tryhard 🥈" },
  { min: 500, label: "Gold Sweatlord 🥇" },
  { min: 1500, label: "Platinum Bot 💎" },
  { min: 3000, label: "Diamond Gigachad 💠" },
  { min: 6000, label: "Grandmaster 🏆" },
  { min: 10000, label: "LEGENDARY GIGA-BOSS 👑" },
];

function rankForXp(xp: number): string {
  let rank = RANKS[0].label;
  for (const entry of RANKS) if (xp >= entry.min) rank = entry.label;
  return rank;
}

function formatProfile(profile: typeof profilesTable.$inferSelect) {
  return {
    id: profile.id,
    telegramId: profile.telegramId,
    firstName: profile.firstName,
    lastName: profile.lastName ?? null,
    username: profile.username ?? null,
    customUsername: profile.customUsername ?? null,
    photoUrl: profile.isBlocked ? null : profile.photoUrl ?? null,
    avatarPreset: profile.isBlocked ? null : profile.avatarPreset ?? null,
    avatarFrame: profile.avatarFrame ?? null,
    ownsHalloweenFrame1: profile.ownsHalloweenFrame1,
    ownsHalloweenFrame2: profile.ownsHalloweenFrame2,
    ownsHalloweenBadge: profile.ownsHalloweenBadge,
    ownsBirthdayFrame: profile.ownsBirthdayFrame,
    birthdayRewardClaimed: profile.birthdayRewardClaimed,
    birthdayAnimationSeen: profile.birthdayAnimationSeen,
    channelTaskClaimed: profile.channelTaskClaimed,
    bottomNavStyle: profile.bottomNavStyle,
    dailyMissionReplies: profile.missionDate === new Date().toISOString().slice(0, 10) ? profile.missionReplies : 0,
    dailyMissionClaims: profile.missionDate === new Date().toISOString().slice(0, 10) ? profile.missionClaims : 0,
    xp: profile.xp,
    messageCount: profile.messageCount,
    rank: profile.rank,
    lang: profile.lang,
    theme: profile.theme,
    isVerified: profile.isVerified,
    isPremium: profile.isPremium,
    isSupporter: profile.isSupporter,
    isTester: profile.isTester,
    isBlogger: profile.isBlogger,
    isHalloweenBadge: profile.isHalloweenBadge,
    isBlocked: profile.isBlocked,
    isBot: profile.isBot,
    isAdmin: profile.isAdmin,
    isOnline: Boolean(profile.lastSeen && Date.now() - profile.lastSeen.getTime() < 5 * 60 * 1000),
    createdAt: profile.createdAt.toISOString(),
  };
}

function formatMessage(message: typeof friendMessagesTable.$inferSelect, viewerTelegramId: string) {
  return {
    id: message.id,
    senderTelegramId: message.senderTelegramId,
    recipientTelegramId: message.recipientTelegramId,
    text: message.text,
    createdAt: message.createdAt.toISOString(),
    isMine: message.senderTelegramId === viewerTelegramId,
  };
}

async function getProfile(telegramId: string) {
  const [profile] = await db.select().from(profilesTable)
    .where(eq(profilesTable.telegramId, telegramId)).limit(1);
  return profile;
}

async function hasAcceptedFriendship(first: string, second: string) {
  const [relation] = await db.select({ id: friendshipsTable.id }).from(friendshipsTable)
    .where(and(
      eq(friendshipsTable.status, "accepted"),
      or(
        and(eq(friendshipsTable.requesterTelegramId, first), eq(friendshipsTable.addresseeTelegramId, second)),
        and(eq(friendshipsTable.requesterTelegramId, second), eq(friendshipsTable.addresseeTelegramId, first)),
      ),
    )).limit(1);
  return Boolean(relation);
}

async function canReadConversation(first: typeof profilesTable.$inferSelect, second: typeof profilesTable.$inferSelect) {
  if (first.isBlocked || second.isBlocked) return false;
  if (isDeveloperChat(first) || isDeveloperChat(second)) return true;
  return hasAcceptedFriendship(first.telegramId, second.telegramId);
}

router.get("/friends/candidates", async (req, res): Promise<void> => {
  const parsed = ListFriendCandidatesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const viewer = await getProfile(parsed.data.telegramId);
  if (!viewer || viewer.isBlocked) {
    res.status(403).json({ error: "User is not allowed to use friends" });
    return;
  }
  const search = parsed.data.search?.trim();
  const searchTerms = search?.replace(/^@+/, "") ?? "";
  const where = searchTerms
    ? and(
        eq(profilesTable.isBlocked, false),
        or(
          ilike(profilesTable.username, `%${searchTerms}%`),
          ilike(profilesTable.customUsername, `%${searchTerms}%`),
          ilike(profilesTable.firstName, `%${searchTerms}%`),
        ),
      )
    : eq(profilesTable.isBlocked, false);
  const [candidates, relations] = await Promise.all([
    db.select().from(profilesTable).where(where).orderBy(desc(profilesTable.xp)).limit(80),
    db.select().from(friendshipsTable).where(or(
      eq(friendshipsTable.requesterTelegramId, viewer.telegramId),
      eq(friendshipsTable.addresseeTelegramId, viewer.telegramId),
    )),
  ]);
  const relationMap = new Map<string, { relationship: "none" | "sent" | "received" | "friend"; requestId: number | null }>();
  for (const relation of relations) {
    const peer = relation.requesterTelegramId === viewer.telegramId
      ? relation.addresseeTelegramId
      : relation.requesterTelegramId;
    if (relation.status === "accepted") {
      relationMap.set(peer, { relationship: "friend", requestId: null });
    } else if (relation.status === "pending") {
      relationMap.set(peer, {
        relationship: relation.requesterTelegramId === viewer.telegramId ? "sent" : "received",
        requestId: relation.requesterTelegramId === viewer.telegramId ? null : relation.id,
      });
    }
  }
  res.json(candidates
    .filter((candidate) => candidate.telegramId !== viewer.telegramId)
    .map((candidate) => ({
      profile: formatProfile(candidate),
      ...(relationMap.get(candidate.telegramId) ?? { relationship: "none" as const, requestId: null }),
    })));
});

router.get("/friends/requests", async (req, res): Promise<void> => {
  const parsed = ListFriendRequestsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const telegramId = parsed.data.telegramId;
  const viewer = await getProfile(telegramId);
  if (!viewer || viewer.isBlocked) {
    res.status(403).json({ error: "User is not allowed to use friends" });
    return;
  }
  const requests = await db.select().from(friendshipsTable).where(and(
    eq(friendshipsTable.addresseeTelegramId, telegramId),
    eq(friendshipsTable.status, "pending"),
  )).orderBy(desc(friendshipsTable.createdAt));
  const senderIds = requests.map((request) => request.requesterTelegramId);
  const senders = senderIds.length
    ? await db.select().from(profilesTable).where(inArray(profilesTable.telegramId, senderIds))
    : [];
  const senderMap = new Map(senders.map((sender) => [sender.telegramId, sender]));
  res.json(requests.flatMap((request) => {
    const sender = senderMap.get(request.requesterTelegramId);
    return sender && !sender.isBlocked
      ? [{ id: request.id, profile: formatProfile(sender), createdAt: request.createdAt.toISOString() }]
      : [];
  }));
});

router.post("/friends/requests", async (req, res): Promise<void> => {
  const parsed = SendFriendRequestBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { telegramId, targetTelegramId } = parsed.data;
  if (telegramId === targetTelegramId) {
    res.status(400).json({ error: "Cannot add yourself" });
    return;
  }
  const [sender, target] = await Promise.all([getProfile(telegramId), getProfile(targetTelegramId)]);
  if (!sender || sender.isBlocked) {
    res.status(403).json({ error: "User is not allowed to use friends" });
    return;
  }
  if (!target || target.isBlocked) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  if (target.isAdmin && isAdminUsername(target.username) && !sender.isAdmin) {
    res.status(403).json({ error: "Friend requests to the developer are disabled" });
    return;
  }
  if (sender.isBot) {
    res.status(403).json({ error: "Bots do not send friend requests" });
    return;
  }

  const [forward, reverse] = await Promise.all([
    db.select().from(friendshipsTable).where(and(
      eq(friendshipsTable.requesterTelegramId, telegramId),
      eq(friendshipsTable.addresseeTelegramId, targetTelegramId),
    )).limit(1),
    db.select().from(friendshipsTable).where(and(
      eq(friendshipsTable.requesterTelegramId, targetTelegramId),
      eq(friendshipsTable.addresseeTelegramId, telegramId),
    )).limit(1),
  ]);
  const existing = forward[0] ?? reverse[0];
  if (existing?.status === "accepted") {
    res.json({ status: "accepted" });
    return;
  }
  if (existing?.status === "pending" && existing.requesterTelegramId !== telegramId) {
    const [accepted] = await db.update(friendshipsTable).set({ status: "accepted", respondedAt: new Date() })
      .where(eq(friendshipsTable.id, existing.id)).returning();
    res.json({ status: accepted.status });
    return;
  }

  const status = target.isBot ? "accepted" : "pending";
  if (existing) {
    await db.update(friendshipsTable).set({
      requesterTelegramId: telegramId,
      addresseeTelegramId: targetTelegramId,
      status,
      respondedAt: status === "accepted" ? new Date() : null,
    })
      .where(eq(friendshipsTable.id, existing.id));
  } else {
    await db.insert(friendshipsTable).values({
      requesterTelegramId: telegramId,
      addresseeTelegramId: targetTelegramId,
      status,
      respondedAt: status === "accepted" ? new Date() : null,
    });
  }
  res.json({ status });
});

router.patch("/friends/requests/:requestId", async (req, res): Promise<void> => {
  const params = RespondToFriendRequestParams.safeParse(req.params);
  const body = RespondToFriendRequestBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Invalid friend request decision" });
    return;
  }
  const viewer = await getProfile(body.data.telegramId);
  if (!viewer || viewer.isBlocked) {
    res.status(403).json({ error: "User is not allowed to use friends" });
    return;
  }
  const [request] = await db.select().from(friendshipsTable).where(and(
    eq(friendshipsTable.id, params.data.requestId),
    eq(friendshipsTable.addresseeTelegramId, viewer.telegramId),
    eq(friendshipsTable.status, "pending"),
  )).limit(1);
  if (!request) {
    res.status(404).json({ error: "Friend request not found" });
    return;
  }
  const status = body.data.accept ? "accepted" : "declined";
  await db.update(friendshipsTable).set({ status, respondedAt: new Date() })
    .where(eq(friendshipsTable.id, request.id));
  res.json({ status });
});

router.get("/friends/conversations", async (req, res): Promise<void> => {
  const parsed = ListFriendConversationsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const viewer = await getProfile(parsed.data.telegramId);
  if (!viewer || viewer.isBlocked) {
    res.status(403).json({ error: "User is not allowed to use friends" });
    return;
  }
  const relations = await db.select().from(friendshipsTable).where(and(
    eq(friendshipsTable.status, "accepted"),
    or(
      eq(friendshipsTable.requesterTelegramId, viewer.telegramId),
      eq(friendshipsTable.addresseeTelegramId, viewer.telegramId),
    ),
  ));
  const peerIds = new Set(relations.map((relation) =>
    relation.requesterTelegramId === viewer.telegramId ? relation.addresseeTelegramId : relation.requesterTelegramId));
  const recentMessages = await db.select().from(friendMessagesTable).where(or(
    eq(friendMessagesTable.senderTelegramId, viewer.telegramId),
    eq(friendMessagesTable.recipientTelegramId, viewer.telegramId),
  )).orderBy(desc(friendMessagesTable.createdAt)).limit(500);
  const [allProfiles, unreadMessages] = await Promise.all([
    recentMessages.length
      ? db.select().from(profilesTable).where(inArray(profilesTable.telegramId, [
          ...peerIds,
          ...recentMessages.map((message) => message.senderTelegramId === viewer.telegramId
            ? message.recipientTelegramId
            : message.senderTelegramId),
        ]))
      : peerIds.size
        ? db.select().from(profilesTable).where(inArray(profilesTable.telegramId, [...peerIds]))
        : Promise.resolve([]),
    db.select().from(friendMessagesTable).where(and(
      eq(friendMessagesTable.recipientTelegramId, viewer.telegramId),
      isNull(friendMessagesTable.readAt),
    )),
  ]);
  const profileMap = new Map(allProfiles.map((profile) => [profile.telegramId, profile]));
  const latest = new Map<string, typeof friendMessagesTable.$inferSelect>();
  for (const message of recentMessages) {
    const peerId = message.senderTelegramId === viewer.telegramId
      ? message.recipientTelegramId
      : message.senderTelegramId;
    const peer = profileMap.get(peerId);
    if (!peer || peer.isBlocked) continue;
    if (isDeveloperChat(viewer) || isDeveloperChat(peer)) peerIds.add(peerId);
    if (peerIds.has(peerId) && !latest.has(peerId)) latest.set(peerId, message);
  }
  const expandedProfiles = peerIds.size
    ? await db.select().from(profilesTable).where(inArray(profilesTable.telegramId, [...peerIds]))
    : [];
  const expandedMap = new Map(expandedProfiles.map((profile) => [profile.telegramId, profile]));
  const unreadByPeer = new Map<string, number>();
  for (const message of unreadMessages) {
    unreadByPeer.set(message.senderTelegramId, (unreadByPeer.get(message.senderTelegramId) ?? 0) + 1);
  }
  const conversations = [...peerIds].flatMap((peerId) => {
    const peer = expandedMap.get(peerId);
    if (!peer || peer.isBlocked) return [];
    const message = latest.get(peerId);
    return [{
      profile: formatProfile(peer),
      lastMessage: message ? formatMessage(message, viewer.telegramId) : null,
      unreadCount: unreadByPeer.get(peerId) ?? 0,
    }];
  });
  conversations.sort((a, b) =>
    new Date(b.lastMessage?.createdAt ?? 0).getTime() - new Date(a.lastMessage?.createdAt ?? 0).getTime());
  res.json(conversations);
});

router.get("/friends/messages", async (req, res): Promise<void> => {
  const parsed = ListFriendMessagesQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { telegramId, peerTelegramId } = parsed.data;
  const [viewer, peer] = await Promise.all([getProfile(telegramId), getProfile(peerTelegramId)]);
  if (!viewer || viewer.isBlocked || !peer || peer.isBlocked) {
    res.status(403).json({ error: "Chat not available" });
    return;
  }
  if (!(await canReadConversation(viewer, peer))) {
    res.status(403).json({ error: "Chat not available" });
    return;
  }
  await db.update(friendMessagesTable).set({ readAt: new Date() }).where(and(
    eq(friendMessagesTable.senderTelegramId, peerTelegramId),
    eq(friendMessagesTable.recipientTelegramId, telegramId),
    isNull(friendMessagesTable.readAt),
  ));
  const messages = await db.select().from(friendMessagesTable).where(or(
    and(
      eq(friendMessagesTable.senderTelegramId, telegramId),
      eq(friendMessagesTable.recipientTelegramId, peerTelegramId),
    ),
    and(
      eq(friendMessagesTable.senderTelegramId, peerTelegramId),
      eq(friendMessagesTable.recipientTelegramId, telegramId),
    ),
  )).orderBy(desc(friendMessagesTable.createdAt)).limit(500);
  res.json(messages.reverse().map((message) => formatMessage(message, telegramId)));
});

router.post("/friends/messages", async (req, res): Promise<void> => {
  const parsed = SendFriendMessageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { telegramId, peerTelegramId } = parsed.data;
  const text = parsed.data.text.trim();
  if (!text || text.length > 4000 || telegramId === peerTelegramId) {
    res.status(400).json({ error: "Message is empty or invalid" });
    return;
  }
  const [sender, peer] = await Promise.all([getProfile(telegramId), getProfile(peerTelegramId)]);
  if (!sender || sender.isBlocked || !peer || peer.isBlocked) {
    res.status(403).json({ error: "Chat not available" });
    return;
  }
  const senderIsAdmin = sender.isAdmin && isAdminUsername(sender.username);
  const senderCanMessageAnyone = senderIsAdmin || isSupportDeveloper(sender);
  const peerIsReadOnlyDeveloper = isAnnouncementsOnlyDeveloper(peer);
  const peerIsOpenDeveloper = isSupportDeveloper(peer);
  if (sender.isBot) {
    res.status(403).json({ error: "Bots do not send messages" });
    return;
  }
  if (peer.isBot) {
    res.status(403).json({ error: "This chat is unavailable" });
    return;
  }
  if (!senderCanMessageAnyone && (peerIsReadOnlyDeveloper || (!peerIsOpenDeveloper && !(await hasAcceptedFriendship(telegramId, peerTelegramId))))) {
    res.status(403).json({ error: peerIsReadOnlyDeveloper ? "Only the developer can send messages in this chat" : "Add this user as a friend first" });
    return;
  }
  const result = await db.transaction(async (tx) => {
    // Lock both profiles in a stable order so simultaneous sends cannot both
    // claim the same reply or exceed the daily XP cap.
    const lockedProfiles = await tx.select().from(profilesTable)
      .where(inArray(profilesTable.telegramId, [telegramId, peerTelegramId]))
      .orderBy(asc(profilesTable.telegramId))
      .for("update");
    const lockedSender = lockedProfiles.find((profile) => profile.telegramId === telegramId);
    const lockedPeer = lockedProfiles.find((profile) => profile.telegramId === peerTelegramId);
    if (!lockedSender || !lockedPeer || lockedSender.isBlocked || lockedPeer.isBlocked) {
      return { error: "Chat not available", status: 403 as const };
    }

    const [previous] = await tx.select({
      senderTelegramId: friendMessagesTable.senderTelegramId,
    }).from(friendMessagesTable).where(or(
      and(
        eq(friendMessagesTable.senderTelegramId, telegramId),
        eq(friendMessagesTable.recipientTelegramId, peerTelegramId),
      ),
      and(
        eq(friendMessagesTable.senderTelegramId, peerTelegramId),
        eq(friendMessagesTable.recipientTelegramId, telegramId),
      ),
    )).orderBy(desc(friendMessagesTable.createdAt), desc(friendMessagesTable.id)).limit(1);

    const [saved] = await tx.insert(friendMessagesTable).values({
      senderTelegramId: telegramId,
      recipientTelegramId: peerTelegramId,
      text,
    }).returning();

    const senderIsAdmin = (lockedSender.isAdmin && isAdminUsername(lockedSender.username)) || isSupportDeveloper(lockedSender);
    const peerIsAdmin = (lockedPeer.isAdmin && isAdminUsername(lockedPeer.username)) || isSupportDeveloper(lockedPeer);
    const isReply = previous && previous.senderTelegramId !== telegramId && !senderIsAdmin && !peerIsAdmin;
    if (isReply) {
      const today = new Date().toISOString().slice(0, 10);
      for (const participant of [lockedSender, lockedPeer]) {
        const earnedToday = participant.friendXpDay === today ? participant.friendXpToday : 0;
        const friendReward = Math.min(FRIEND_XP_PER_REPLY, FRIEND_XP_DAILY_LIMIT - earnedToday);
        let missionReplies = participant.missionDate === today ? participant.missionReplies : 0;
        let missionClaims = participant.missionDate === today ? participant.missionClaims : 0;
        missionReplies += 1;
        let missionReward = 0;
        for (const tier of DAILY_MISSION_TIERS) {
          if (missionReplies >= tier.replies && (missionClaims & tier.bit) === 0) {
            missionClaims |= tier.bit;
            missionReward += tier.reward;
          }
        }
        const nextXp = participant.xp + friendReward + missionReward;
        await tx.update(profilesTable).set({
          xp: nextXp,
          rank: rankForXp(nextXp),
          friendXpDay: today,
          friendXpToday: earnedToday + friendReward,
          missionDate: today,
          missionReplies,
          missionClaims,
        }).where(eq(profilesTable.telegramId, participant.telegramId));
      }
    }
    return { message: saved };
  });

  if ("status" in result) {
    res.status(result.status ?? 400).json({ error: result.error ?? "Chat not available" });
    return;
  }
  res.json(formatMessage(result.message, telegramId));
});

router.get("/friends/unread", async (req, res): Promise<void> => {
  const parsed = GetFriendUnreadCountQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const viewer = await getProfile(parsed.data.telegramId);
  if (!viewer || viewer.isBlocked) {
    res.status(403).json({ error: "User is not allowed to use friends" });
    return;
  }
  const rows = await db.select({ senderTelegramId: friendMessagesTable.senderTelegramId })
    .from(friendMessagesTable).where(and(
      eq(friendMessagesTable.recipientTelegramId, viewer.telegramId),
      isNull(friendMessagesTable.readAt),
    ));
  res.json({ chats: new Set(rows.map((row) => row.senderTelegramId)).size });
});

export default router;
