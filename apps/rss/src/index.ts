import { HttpApi, HttpApiBuilder, HttpApiEndpoint, HttpApiGroup, OpenApi } from "@effect/platform";
import { NodeHttpServer } from "@effect/platform-node";
import { Effect, Layer } from "effect";
import { createServer } from "node:http";
import { LambdaHandler } from "@effect-aws/lambda";
import { Schema } from "effect";
import {
    DatabaseLive,
    RSSRepositoryLive,
    RSSParserLive,
    RSSServiceLive,
    RSSService,
    RSSItem
} from "@notes-app/core";

// API Definition


const RSSGroup = HttpApiGroup.make("rss")
    .add(
        HttpApiEndpoint.get("getLatestItems", "/")
            .setUrlParams(Schema.Struct({ limit: Schema.optional(Schema.NumberFromString) }))
            .addSuccess(Schema.Array(RSSItem))
            .addError(Schema.String)
    )
    .add(
        HttpApiEndpoint.post("syncFeeds", "/sync")
            .addSuccess(Schema.Struct({ success: Schema.Boolean }))
            .addError(Schema.String)
    );

export const RSSApi = HttpApi.make("rss_api")
    .add(RSSGroup)
    .annotate(OpenApi.Title, "RSS Service API")
    .annotate(OpenApi.Version, "1.0.0");

// --- API Implementation ---

const RSSLive = HttpApiBuilder.group(RSSApi, "rss", (handlers) =>
    handlers
        .handle("getLatestItems", ({ urlParams }) =>
            Effect.gen(function* (_) {
                const rssService = yield* _(RSSService);
                const limit = urlParams.limit ?? 50;
                return yield* _(rssService.getLatestItems(limit).pipe(
                    Effect.catchAll(() => Effect.fail("Failed to fetch RSS items"))
                ));
            })
        )
        .handle("syncFeeds", () =>
            Effect.gen(function* (_) {
                const rssService = yield* _(RSSService);
                yield* _(rssService.syncFeeds().pipe(
                    Effect.catchAll(() => Effect.fail("Sync failed"))
                ));
                return { success: true };
            })
        )
);

const ApiLive = HttpApiBuilder.api(RSSApi).pipe(
    Layer.provide(RSSLive),
    Layer.provide(RSSServiceLive),
    Layer.provide(RSSRepositoryLive),
    Layer.provide(RSSParserLive),
    Layer.provide(DatabaseLive)
);

// --- Entry Points ---

// AWS Lambda Handler
export const handler = LambdaHandler.fromHttpApi(ApiLive as any);

// Local Dev Server
if (process.env.NODE_ENV !== "production") {
    const ServerLive = NodeHttpServer.layer(createServer, { port: 3003 });
    const HttpLive = HttpApiBuilder.serve().pipe(
        Layer.provide(HttpApiBuilder.middlewareOpenApi({ path: "/openapi.json" })),
        Layer.provide(ServerLive),
        Layer.provide(ApiLive)
    );

    Effect.runFork(Layer.launch(HttpLive));
    console.log("RSS Lambda running on http://localhost:3003");
    console.log("OpenAPI spec: http://localhost:3003/openapi.json");
}
