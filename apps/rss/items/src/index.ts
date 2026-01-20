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
    RSSItem,
} from "@notes-app/application";
import {
    DatabaseLive,
    RSSRepositoryLive,
} from "@notes-app/persistence";
import { RSSParserLive } from "@notes-app/adapters";

// --- API Definition ---

const RSSItemsGroup = HttpApiGroup.make("rss")
    .add(
        HttpApiEndpoint.get("getLatestItems", "/")
            .setUrlParams(Schema.Struct({ limit: Schema.optional(Schema.NumberFromString) }))
            .addSuccess(Schema.Array(RSSItem))
            .addError(Schema.String)
    );

export const RSSItemsApi = HttpApi.make("rss_items_api")
    .add(RSSItemsGroup)
    .annotate(OpenApi.Title, "RSS Items API")
    .annotate(OpenApi.Version, "1.0.0");

// --- API Implementation ---

const RSSLive = HttpApiBuilder.group(RSSItemsApi, "rss", (handlers) =>
    handlers.handle("getLatestItems", ({ urlParams }) =>
        Effect.gen(function* () {
            const rssService = yield* RSSService;
            const limit = urlParams.limit ?? 50;
            return yield* rssService.getLatestItems(limit).pipe(
                Effect.catchAll(() => Effect.fail("Failed to get RSS items"))
            );
        })
    )
);

const ApiLive = HttpApiBuilder.api(RSSItemsApi).pipe(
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
    const ServerLive = NodeHttpServer.layer(createServer, { port: 3008 });
    const HttpLive = HttpApiBuilder.serve().pipe(
        Layer.provide(
            HttpApiBuilder.middlewareOpenApi({ path: "/openapi.json" })
        ),
        Layer.provide(ServerLive),
        Layer.provide(ApiLive)
    );

    Effect.runFork(Layer.launch(HttpLive as any));
    console.log("RSS Items Lambda running on http://localhost:3008");
    console.log("OpenAPI spec: http://localhost:3008/openapi.json");
}
