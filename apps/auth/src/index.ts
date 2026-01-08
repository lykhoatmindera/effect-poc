import { Hono } from "hono";
import { Effect, Layer, ManagedRuntime, Runtime } from "effect";
import { serve } from "@hono/node-server";
import { handle } from "hono/aws-lambda";
import { Schema, JSONSchema } from "@effect/schema";
import {
    DatabaseLive,
    UserRepositoryLive,
    AuthServiceLive,
    AuthService,
    UserInsert,
    User
} from "@notes-app/core";

// Minimal layer - only what Auth needs
const AuthLayer = AuthServiceLive.pipe(
    Layer.provide(UserRepositoryLive),
    Layer.provide(DatabaseLive)
);

const runtime = ManagedRuntime.make(AuthLayer);
const app = new Hono();

// Initialize Runtime
const rt = await runtime.runtime();

// OpenAPI Schema definitions
const AuthResponse = Schema.Struct({
    token: Schema.String,
    user: Schema.Struct({
        id: Schema.Number,
        username: Schema.String,
        createdAt: Schema.Date,
        updatedAt: Schema.Date
    })
});

// Sign Up
app.post("/signup", async (c) => {
    const body = await c.req.json();
    const parse = Schema.decodeUnknownEither(UserInsert);
    const result = parse(body);

    if (result._tag === "Left") {
        return c.json({ error: "Validation failed" }, 400);
    }

    const program = Effect.gen(function* (_) {
        const authService = yield* _(AuthService);
        return yield* _(authService.signUp(result.right));
    });

    const exit = await Runtime.runPromiseExit(rt)(program);

    if (exit._tag === "Failure") {
        return c.json({ error: "Registration failed" }, 500);
    }

    return c.json(exit.value, 201);
});

// Sign In
app.post("/signin", async (c) => {
    const body = await c.req.json();
    const parse = Schema.decodeUnknownEither(UserInsert);
    const result = parse(body);

    if (result._tag === "Left") {
        return c.json({ error: "Validation failed" }, 400);
    }

    const program = Effect.gen(function* (_) {
        const authService = yield* _(AuthService);
        return yield* _(authService.signIn(result.right));
    });

    const exit = await Runtime.runPromiseExit(rt)(program);

    if (exit._tag === "Failure") {
        return c.json({ error: "Invalid credentials" }, 401);
    }

    return c.json(exit.value);
});

// OpenAPI Spec endpoint
app.get("/openapi.json", (c) => {
    return c.json({
        openapi: "3.1.0",
        info: {
            title: "Auth Service API",
            version: "1.0.0",
            description: "Authentication microservice for Notes App"
        },
        paths: {
            "/signup": {
                post: {
                    summary: "Register a new user",
                    tags: ["Auth"],
                    requestBody: {
                        required: true,
                        content: {
                            "application/json": {
                                schema: JSONSchema.make(UserInsert)
                            }
                        }
                    },
                    responses: {
                        "201": {
                            description: "User created successfully",
                            content: {
                                "application/json": {
                                    schema: JSONSchema.make(AuthResponse)
                                }
                            }
                        },
                        "400": { description: "Validation failed" },
                        "500": { description: "Registration failed" }
                    }
                }
            },
            "/signin": {
                post: {
                    summary: "Sign in with credentials",
                    tags: ["Auth"],
                    requestBody: {
                        required: true,
                        content: {
                            "application/json": {
                                schema: JSONSchema.make(UserInsert)
                            }
                        }
                    },
                    responses: {
                        "200": {
                            description: "Login successful",
                            content: {
                                "application/json": {
                                    schema: JSONSchema.make(AuthResponse)
                                }
                            }
                        },
                        "400": { description: "Validation failed" },
                        "401": { description: "Invalid credentials" }
                    }
                }
            }
        }
    });
});

// Health Check
app.get("/health", (c) => c.text("OK"));

// Export for AWS Lambda
export const handler = handle(app);

// Local dev server
console.log(`Starting server... NODE_ENV=${process.env.NODE_ENV}`);
if (process.env.NODE_ENV !== "production") {
    serve({
        fetch: app.fetch,
        port: 3001
    });
    console.log("Auth Lambda running on http://localhost:3001");
    console.log("OpenAPI spec: http://localhost:3001/openapi.json");
} else {
    console.log("Not starting local server because NODE_ENV is production");
}

