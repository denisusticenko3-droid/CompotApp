import { boolean, index, integer, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const miniGameSessionsTable = pgTable("mini_game_sessions", {
  id: serial("id").primaryKey(),
  telegramId: text("telegram_id").notNull(),
  gameKey: text("game_key").notNull(),
  gameDate: text("game_date").notNull(),
  numberA: integer("number_a").notNull(),
  numberB: integer("number_b").notNull(),
  answer: text("answer").notNull(),
  completed: boolean("completed").notNull().default(false),
  won: boolean("won").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  uniqueIndex("mini_game_user_day_key").on(table.telegramId, table.gameDate, table.gameKey),
  index("mini_game_user_date_idx").on(table.telegramId, table.gameDate),
]);
