import { Hono } from "hono";
import { Runtime, Effect, Exit } from "effect";
import { AuthService } from "../../../application/AuthService";
import { User, UserInsert } from "../../../domain/user";
import { defineRoute } from "../openapi";
import { Schema } from "@effect/schema";

export const createAuthRoutes = (runtime: Runtime.Runtime<AuthService>) => {
    const app = new Hono();

    // Sign Up
    defineRoute<UserInsert, { token: string; user: User }>(app, runtime, {
        method: "post",
        path: "/signup",
        prefix: "/auth",
        summary: "Register a new user",
        tags: ["Auth"],
        request: {
            body: UserInsert
        },
        response: {
            201: Schema.Struct({
                token: Schema.String,
                user: User
            })
        },
        handler: (c, input) => Effect.gen(function* (_) {
            const authService = yield* _(AuthService);
            const result = yield* _(authService.signUp(input)); // input is validated UserInsert
            c.status(201);
            return result;
        }).pipe(
            Effect.catchTags({
                "UserAlreadyExists": () => Effect.succeed(c.json({ error: "User already exists" }, 409)),
                "DatabaseError": (e) => Effect.succeed(c.json({ error: "Internal Server Error" }, 500))
            }) as any
        )
    });

    // Sign In
    defineRoute<UserInsert, { token: string; user: User }>(app, runtime, {
        method: "post",
        path: "/signin",
        prefix: "/auth",
        summary: "Sign in",
        tags: ["Auth"],
        request: {
            body: UserInsert
        },
        response: {
            200: Schema.Struct({
                token: Schema.String,
                user: User
            })
        },
        handler: (c, input) => Effect.gen(function* (_) {
            const authService = yield* _(AuthService);
            const result = yield* _(authService.signIn(input));
            return result;
        }).pipe(
            Effect.catchTags({
                "InvalidCredentials": () => Effect.succeed(c.json({ error: "Invalid credentials" }, 401)),
                "DatabaseError": (e) => Effect.succeed(c.json({ error: "Internal Server Error" }, 500))
            }) as any
        )
    });

    return app;
};
