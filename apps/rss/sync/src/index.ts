import {
    HttpApi,
    HttpApiBuilder,
    HttpApiEndpoint,
    HttpApiGroup,
    OpenApi,
} from "@effect/platform";
import { NodeHttpServer } from "@effect/platform-node";
import { Effect, Layer, Schema } from "effect";
import { createServer } from "node:http";
import { LambdaHandler } from "@effect-aws/lambda";
import {
    RSSService,
    RSSServiceLive,
} from "@notes-app/application";
import {
    DatabaseLive,
    RSSRepositoryLive,
} from "@notes-app/persistence";
import { RSSParserLive } from "@notes-app/adapters";

// --- API Definition ---

const RSSSyncGroup = HttpApiGroup.make("rss")
    .add(
        HttpApiEndpoint.post("syncFeeds", "/sync")
            .addSuccess(Schema.Struct({ success: Schema.Boolean }))
            .addError(Schema.String)
    );

export const RSSSyncApi = HttpApi.make("rss_sync_api")
    .add(RSSSyncGroup)
    .annotate(OpenApi.Title, "RSS Sync API")
    .annotate(OpenApi.Version, "1.0.0");

// --- API Implementation ---

const RSSLive = HttpApiBuilder.group(RSSSyncApi, "rss", (handlers) =>
    handlers.handle("syncFeeds", () =>
        Effect.gen(function* () {
            const rssService = yield* RSSService;
            yield* rssService.syncFeeds().pipe(
                Effect.catchAll(() => Effect.fail("Failed to sync RSS feeds"))
            );
            return { success: true };
        })
    )
);

const ApiLive = HttpApiBuilder.api(RSSSyncApi).pipe(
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
    const ServerLive = NodeHttpServer.layer(createServer, { port: 3009 });
    const HttpLive = HttpApiBuilder.serve().pipe(
        Layer.provide(
            HttpApiBuilder.middlewareOpenApi({ path: "/openapi.json" })
        ),
        Layer.provide(ServerLive),
        Layer.provide(ApiLive)
    );

    Effect.runFork(Layer.launch(HttpLive as any));
    console.log("RSS Sync Lambda running on http://localhost:3009");
    console.log("OpenAPI spec: http://localhost:3009/openapi.json");
}
