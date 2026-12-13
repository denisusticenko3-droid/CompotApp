import { index, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const friendMessagesTable = pgTable("friend_messages", {
  id: serial("id").primaryKey(),
  senderTelegramId: text("sender_telegram_id").notNull(),
  recipientTelegramId: text("recipient_telegram_id").notNull(),
  text: text("text").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  readAt: timestamp("read_at"),
}, (table) => [
  index("friend_messages_sender_recipient_idx").on(table.senderTelegramId, table.recipientTelegramId),
  index("friend_messages_recipient_read_idx").on(table.recipientTelegramId, table.readAt),
]);

export const insertFriendMessageSchema = createInsertSchema(friendMessagesTable).omit({
  id: true,
  createdAt: true,
  readAt: true,
});
export type InsertFriendMessage = z.infer<typeof insertFriendMessageSchema>;
export type FriendMessage = typeof friendMessagesTable.$inferSelect;
