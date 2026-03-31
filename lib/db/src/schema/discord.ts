import { pgTable, serial, text, integer, boolean, timestamp, unique } from "drizzle-orm/pg-core";

export const mediatorConfigs = pgTable(
  "mediator_configs",
  {
    id: serial("id").primaryKey(),
    guildId: text("guild_id").notNull(),
    userId: text("user_id").notNull(),
    pixKey: text("pix_key"),
    email: text("email"),
    emailPassword: text("email_password"),
    updatedAt: timestamp("updated_at").defaultNow(),
  },
  (t) => [unique().on(t.guildId, t.userId)],
);

export const mediatorAssignments = pgTable(
  "mediator_assignments",
  {
    id: serial("id").primaryKey(),
    guildId: text("guild_id").notNull(),
    channelId: text("channel_id").notNull(),
    mediatorId: text("mediator_id").notNull(),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (t) => [unique().on(t.guildId, t.channelId)],
);

export const queues = pgTable("queues", {
  id: serial("id").primaryKey(),
  guildId: text("guild_id").notNull(),
  channelId: text("channel_id").notNull(),
  messageId: text("message_id"),
  hour: integer("hour").notNull(),
  value: text("value").notNull(),
  maxPlayers: integer("max_players").default(50),
  isActive: boolean("is_active").default(true),
  queueNumber: integer("queue_number").default(1),
  createdAt: timestamp("created_at").defaultNow(),
});

export const queuePlayers = pgTable(
  "queue_players",
  {
    id: serial("id").primaryKey(),
    queueId: integer("queue_id").notNull(),
    userId: text("user_id").notNull(),
    displayName: text("display_name").notNull(),
    joinedAt: timestamp("joined_at").defaultNow(),
  },
  (t) => [unique().on(t.queueId, t.userId)],
);

export const supportTickets = pgTable("support_tickets", {
  id: serial("id").primaryKey(),
  guildId: text("guild_id").notNull(),
  userId: text("user_id").notNull(),
  channelId: text("channel_id").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  closedAt: timestamp("closed_at"),
});
