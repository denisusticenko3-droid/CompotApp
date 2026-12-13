import { pgTable, serial, text, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const profilesTable = pgTable("profiles", {
  id: serial("id").primaryKey(),
  telegramId: text("telegram_id").notNull().unique(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name"),
  username: text("username"),
  customUsername: text("custom_username"),
  photoUrl: text("photo_url"),
  avatarPreset: text("avatar_preset"),
  avatarFrame: text("avatar_frame"),
  ownsHalloweenFrame1: boolean("owns_halloween_frame_1").notNull().default(false),
  ownsHalloweenFrame2: boolean("owns_halloween_frame_2").notNull().default(false),
  ownsHalloweenBadge: boolean("owns_halloween_badge").notNull().default(false),
  ownsBirthdayFrame: boolean("owns_birthday_frame").notNull().default(false),
  birthdayRewardClaimed: boolean("birthday_reward_claimed").notNull().default(false),
  birthdayAnimationSeen: boolean("birthday_animation_seen").notNull().default(false),
  channelTaskClaimed: boolean("channel_task_claimed").notNull().default(false),
  bottomNavStyle: text("bottom_nav_style").notNull().default("android"),
  missionDate: text("mission_date"),
  missionReplies: integer("mission_replies").notNull().default(0),
  missionClaims: integer("mission_claims").notNull().default(0),
  xp: integer("xp").notNull().default(0),
  friendXpDay: text("friend_xp_day"),
  friendXpToday: integer("friend_xp_today").notNull().default(0),
  messageCount: integer("message_count").notNull().default(0),
  rank: text("rank").notNull().default("Bronze Noob 🥉"),
  lang: text("lang").notNull().default("en"),
  theme: text("theme").notNull().default("dark"),
  isVerified: boolean("is_verified").notNull().default(false),
  isPremium: boolean("is_premium").notNull().default(false),
  isSupporter: boolean("is_supporter").notNull().default(false),
  isTester: boolean("is_tester").notNull().default(false),
  isBlogger: boolean("is_blogger").notNull().default(false),
  isHalloweenBadge: boolean("is_halloween_badge").notNull().default(false),
  isBlocked: boolean("is_blocked").notNull().default(false),
  isBot: boolean("is_bot").notNull().default(false),
  isAdmin: boolean("is_admin").notNull().default(false),
  lastSeen: timestamp("last_seen"),
  lastPremiumReward: timestamp("last_premium_reward"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertProfileSchema = createInsertSchema(profilesTable).omit({
  id: true,
  createdAt: true,
});
export type InsertProfile = z.infer<typeof insertProfileSchema>;
export type Profile = typeof profilesTable.$inferSelect;
