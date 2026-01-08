import { Schema } from "@effect/schema";
import { Context, Effect } from "effect";
import { DatabaseError, RSSFeedNotFound, ParseError } from "./errors";

export const RSSFeed = Schema.Struct({
    id: Schema.Number,
    url: Schema.String,
    name: Schema.String,
    description: Schema.String,
    lastSyncedAt: Schema.NullOr(Schema.DateFromSelf.annotations({ jsonSchema: { type: "string", format: "date-time" } })),
    createdAt: Schema.DateFromSelf.annotations({ jsonSchema: { type: "string", format: "date-time" } }),
    updatedAt: Schema.DateFromSelf.annotations({ jsonSchema: { type: "string", format: "date-time" } }),
});

export type RSSFeed = Schema.Schema.Type<typeof RSSFeed>;

export const RSSItem = Schema.Struct({
    id: Schema.Number,
    feedId: Schema.Number,
    title: Schema.String,
    link: Schema.String,
    description: Schema.String,
    pubDate: Schema.String, // Normalized string or Date? Prompt says pubDate: Publication timestamp. Let's use Date if possible or String. String for now as normalization might be required.
    source: Schema.String,
    createdAt: Schema.DateFromSelf.annotations({ jsonSchema: { type: "string", format: "date-time" } }),
});

export type RSSItem = Schema.Schema.Type<typeof RSSItem>;

export const RSSItemInsert = Schema.Struct({
    feedId: Schema.Number,
    title: Schema.String,
    link: Schema.String,
    description: Schema.String,
    pubDate: Schema.String,
    source: Schema.String,
});
export type RSSItemInsert = Schema.Schema.Type<typeof RSSItemInsert>;

export class RSSRepository extends Context.Tag("RSSRepository")<
    RSSRepository,
    {
        readonly findAllFeeds: () => Effect.Effect<RSSFeed[], DatabaseError>;
        readonly getFeedById: (id: number) => Effect.Effect<RSSFeed | null, DatabaseError>;
        readonly createFeed: (feed: Omit<RSSFeed, "id" | "createdAt" | "updatedAt" | "lastSyncedAt">) => Effect.Effect<RSSFeed, DatabaseError>;
        readonly updateFeedLastSynced: (
            id: number,
            syncedAt: Date
        ) => Effect.Effect<RSSFeed, RSSFeedNotFound | DatabaseError>;
        readonly upsertItems: (
            items: RSSItemInsert[]
        ) => Effect.Effect<void, DatabaseError>;
        readonly findLatestItems: (
            limit: number
        ) => Effect.Effect<RSSItem[], DatabaseError>;
    }
>() { }

export class RSSParser extends Context.Tag("RSSParser")<
    RSSParser,
    {
        readonly parse: (url: string) => Effect.Effect<{
            items: Omit<RSSItemInsert, "feedId">[];
            title?: string;
            description?: string;
        }, ParseError>;
    }
>() { }
