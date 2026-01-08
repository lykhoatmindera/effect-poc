import { Hono } from "hono";
import { Runtime, Effect } from "effect";
import { RSSService } from "../../../application/RSSService";
import { defineRoute } from "../openapi";
import { Schema } from "@effect/schema";
import { RSSItem } from "../../../domain/rss";

export const createRSSRoutes = (runtime: Runtime.Runtime<RSSService>) => {
    const app = new Hono();

    defineRoute(app, runtime, {
        method: "get",
        path: "/",
        prefix: "/rss",
        summary: "Get latest RSS items",
        tags: ["RSS"],
        response: {
            200: Schema.Array(RSSItem)
        },
        handler: (c, _) => Effect.gen(function* (_) {
            const service = yield* _(RSSService);
            return yield* _(service.getLatestItems(50));
        }).pipe(
            Effect.catchAll((e) => Effect.succeed(c.json({ error: "Failed to fetch RSS items" }, 500)) as any)
        )
    });

    defineRoute(app, runtime, {
        method: "post",
        path: "/sync",
        prefix: "/rss",
        summary: "Trigger RSS Feed Sync",
        tags: ["RSS"],
        response: {
            200: Schema.Struct({ success: Schema.Boolean })
        },
        handler: (c, _) => Effect.gen(function* (_) {
            const service = yield* _(RSSService);
            yield* _(service.syncFeeds());
            return { success: true };
        }).pipe(
            Effect.catchAll((e) => Effect.succeed(c.json({ error: "Sync failed" }, 500)) as any)
        )
    });

    return app;
}
