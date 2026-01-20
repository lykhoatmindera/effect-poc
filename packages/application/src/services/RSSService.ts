import { Effect, Layer, Context } from "effect";
import { RSSRepository, RSSFeed, RSSItem } from "../domain/rss.js";
import { RSSParser } from "../domain/rss.js";
import { DatabaseError, RSSFeedNotFound, ParseError } from "../domain/errors.js";

// --- Service Interface ---

export class RSSService extends Context.Tag("@notes-app/RSSService")<
    RSSService,
    {
        readonly syncFeeds: () => Effect.Effect<void, DatabaseError | RSSFeedNotFound | ParseError>;
        readonly getFeeds: () => Effect.Effect<RSSFeed[], DatabaseError>;
        readonly getLatestItems: (limit: number) => Effect.Effect<RSSItem[], DatabaseError>;
    }
>() {}

// --- Service Implementation ---

export const RSSServiceLive = Layer.effect(
    RSSService,
    Effect.gen(function* () {
        const rssRepo = yield* RSSRepository;
        const rssParser = yield* RSSParser;

        const syncFeeds = Effect.gen(function* () {
            const feeds = yield* rssRepo.findAllFeeds();

            // Seed default feeds if none exist
            if (feeds.length === 0) {
                const defaultFeeds = [
                    {
                        url: "https://www.news.com.au/content-feeds/latest-news-national/",
                        name: "News.com.au",
                        description: "Latest National News",
                    },
                    {
                        url: "https://www.abc.net.au/news/feed/51120/rss.xml",
                        name: "ABC News",
                        description: "Just In",
                    },
                    {
                        url: "https://www.9news.com.au/rss",
                        name: "9News",
                        description: "Top Stories",
                    },
                ];
                for (const f of defaultFeeds) {
                    yield* rssRepo.createFeed(f);
                }
            }

            const currentFeeds = yield* rssRepo.findAllFeeds();

            for (const feed of currentFeeds) {
                // Fetch and parse
                const parsed = yield* rssParser.parse(feed.url);

                // Upsert items
                const itemsToInsert = parsed.items.map((item) => ({
                    ...item,
                    feedId: feed.id,
                }));
                yield* rssRepo.upsertItems(itemsToInsert);

                // Update last synced
                yield* rssRepo.updateFeedLastSynced(feed.id, new Date());
            }
        });

        return {
            syncFeeds: () => syncFeeds,
            getFeeds: rssRepo.findAllFeeds,
            getLatestItems: rssRepo.findLatestItems,
        };
    })
);
