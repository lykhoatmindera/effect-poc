import { Effect, Layer, Context } from "effect";
import { RSSRepository } from "../domain/rss";
import { RSSParser } from "../domain/rss";
import * as Errors from "../domain/errors";

export class RSSService extends Context.Tag("RSSService")<
    RSSService,
    {
        readonly syncFeeds: () => Effect.Effect<void, Errors.DatabaseError | Errors.RSSFeedNotFound | Errors.ParseError>;
        readonly getFeeds: () => Effect.Effect<any[], Errors.DatabaseError>;
        readonly getLatestItems: (limit: number) => Effect.Effect<any[], Errors.DatabaseError>;
    }
>() { }

export const RSSServiceLive = Layer.effect(
    RSSService,
    Effect.gen(function* (_) {
        const rssRepo = yield* _(RSSRepository);
        const rssParser = yield* _(RSSParser);

        const syncFeeds = Effect.gen(function* (_) {
            const feeds = yield* _(rssRepo.findAllFeeds());
            if (feeds.length === 0) {
                // Add default feeds if empty? Or managed via API.
                // For now, assuming they are added via API or seeding.
                // "The following Australian news RSS feeds have been integrated...".
                // I should probably seed them in a migration or here if empty.
                // I'll seed them if empty for convenience.
                const defaultFeeds = [
                    { url: "https://www.news.com.au/content-feeds/latest-news-national/", name: "News.com.au", description: "Latest National News" },
                    { url: "https://www.abc.net.au/news/feed/51120/rss.xml", name: "ABC News", description: "Just In" },
                    { url: "https://www.9news.com.au/rss", name: "9News", description: "Top Stories" }
                ];
                for (const f of defaultFeeds) {
                    yield* _(rssRepo.createFeed(f));
                }
                // Fetch again
            }

            const currentFeeds = yield* _(rssRepo.findAllFeeds());

            for (const feed of currentFeeds) {
                // Fetch and parse
                const parsed = yield* _(rssParser.parse(feed.url));
                // Upsert items
                const itemsToInsert = parsed.items.map(item => ({
                    ...item,
                    feedId: feed.id
                }));
                yield* _(rssRepo.upsertItems(itemsToInsert));
                // Update last synced
                yield* _(rssRepo.updateFeedLastSynced(feed.id, new Date()));
            }
        });

        return RSSService.of({
            syncFeeds: () => syncFeeds,
            getFeeds: rssRepo.findAllFeeds,
            getLatestItems: rssRepo.findLatestItems
        });
    })
);
