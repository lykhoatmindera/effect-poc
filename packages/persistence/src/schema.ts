import { pgTable, serial, text, timestamp, integer } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

export const users = pgTable("users", {
    id: serial("id").primaryKey(),
    username: text("username").notNull().unique(),
    password: text("password").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
    notes: many(notes),
}));

export const notes = pgTable("notes", {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
        .references(() => users.id)
        .notNull(),
    title: text("title").notNull(),
    content: text("content").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const notesRelations = relations(notes, ({ one }) => ({
    author: one(users, {
        fields: [notes.userId],
        references: [users.id],
    }),
}));

export const rssFeeds = pgTable("rss_feeds", {
    id: serial("id").primaryKey(),
    url: text("url").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    lastSyncedAt: timestamp("last_synced_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const rssFeedsRelations = relations(rssFeeds, ({ many }) => ({
    items: many(rssItems),
}));

export const rssItems = pgTable("rss_items", {
    id: serial("id").primaryKey(),
    feedId: integer("feed_id")
        .references(() => rssFeeds.id)
        .notNull(),
    title: text("title").notNull(),
    link: text("link").notNull().unique(),
    description: text("description").notNull(),
    pubDate: text("pub_date").notNull(),
    source: text("source").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const rssItemsRelations = relations(rssItems, ({ one }) => ({
    feed: one(rssFeeds, {
        fields: [rssItems.feedId],
        references: [rssFeeds.id],
    }),
}));
