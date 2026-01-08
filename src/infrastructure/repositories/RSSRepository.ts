import { Effect, Layer } from "effect";
import { Database } from "../database/client";
import { rssFeeds, rssItems } from "../database/schema";
import { RSSRepository } from "../../domain/rss";
import { DatabaseError, RSSFeedNotFound } from "../../domain/errors";
import { eq, desc } from "drizzle-orm";

export const RSSRepositoryLive = Layer.effect(
    RSSRepository,
    Effect.gen(function* (_) {
        const db = yield* _(Database);

        return RSSRepository.of({
            findAllFeeds: () => Effect.tryPromise({
                try: async () => await db.select().from(rssFeeds),
                catch: (e) => new DatabaseError({ cause: e })
            }),
            getFeedById: (id) => Effect.tryPromise({
                try: async () => (await db.select().from(rssFeeds).where(eq(rssFeeds.id, id)))[0] || null,
                catch: (e) => new DatabaseError({ cause: e })
            }),
            createFeed: (feed) => Effect.tryPromise({
                try: async () => (await db.insert(rssFeeds).values(feed).returning())[0],
                catch: (e) => new DatabaseError({ cause: e })
            }),
            updateFeedLastSynced: (id, syncedAt) => Effect.tryPromise({
                try: async () => {
                    const [res] = await db.update(rssFeeds).set({ lastSyncedAt: syncedAt, updatedAt: new Date() }).where(eq(rssFeeds.id, id)).returning();
                    if (!res) throw new RSSFeedNotFound({ id });
                    return res;
                },
                catch: (e) => e instanceof RSSFeedNotFound ? e : new DatabaseError({ cause: e })
            }),
            upsertItems: (items) => Effect.tryPromise({
                try: async () => {
                    if (items.length === 0) return;
                    await db.insert(rssItems).values(items).onConflictDoNothing({ target: rssItems.link });
                },
                catch: (e) => new DatabaseError({ cause: e })
            }),
            findLatestItems: (limit) => Effect.tryPromise({
                try: async () => await db.select().from(rssItems).orderBy(desc(rssItems.createdAt)).limit(limit),
                catch: (e) => new DatabaseError({ cause: e })
            })
        })
    })
);
