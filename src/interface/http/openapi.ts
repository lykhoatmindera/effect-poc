import { Context, Hono } from "hono";
import { Schema } from "@effect/schema";
import { Effect, Exit, Runtime } from "effect";
import { OpenAPIRegistry, OpenAPIPathMethod } from "../../infrastructure/openapi/registry";
import { validator } from "hono/validator";

export interface RouteOptions<I, O> {
    method: OpenAPIPathMethod;
    path: string;
    summary?: string;
    description?: string;
    tags?: string[];
    request?: {
        body?: Schema.Schema<any, I>;
        params?: Schema.Schema<any>;
        query?: Schema.Schema<any>;
    };
    response?: {
        [status: number]: Schema.Schema<any, any>;
    };
    security?: Array<Record<string, string[]>>;
    prefix?: string;
    handler: (c: Context, input: I) => Effect.Effect<O, any, any>;
}

export const defineRoute = <I, O>(
    app: Hono<any>,
    runtime: Runtime.Runtime<any>,
    options: RouteOptions<I, O>
) => {
    // 1. Register with OpenAPI
    // Append prefix if provided, ensure clean slashes
    const prefix = options.prefix || "";
    // Remove trailing slash from prefix if path starts with slash, or handle joining smart?
    // Simple join: prefix + path.
    // e.g. prefix "/notes", path "/" -> "/notes/"
    // e.g. prefix "/notes", path "/:id" -> "/notes/:id"
    // e.g. prefix "", path "/signup" -> "/signup"
    let fullPath = prefix + options.path;
    // Fix double slashes if any (though Hono might tolerate, OpenAPI spec prefers clean)
    // Actually registry converts :id to {id}, so we should be careful.
    // Simple concat is usually fine if prefix doesn't have trailing slash and path has leading slash.

    // If path is "/" and prefix is "/notes", we might want "/notes" or "/notes/"
    // usually /notes is better.
    if (options.path === "/" && prefix && prefix.endsWith("/")) {
        fullPath = prefix.slice(0, -1);
    } else if (options.path === "/" && prefix) {
        // keep prefix as is if it doesn't end in slash?
        // if prefix is /notes, fullPath is /notes/
    }

    // Better strategy:
    // If path is "/" and prefix is set, use prefix (unless we really want trailing slash).
    // Let's just do simple concat for now, user can adjust input.
    // Actually, usually app.route('/notes') mounts subapp.
    // subapp.get('/') matches /notes or /notes/ depending on strictness.
    // Let's assume passed prefix leads to correct concat.

    OpenAPIRegistry.getInstance().register({
        method: options.method,
        path: fullPath,
        summary: options.summary,
        description: options.description,
        tags: options.tags,
        request: options.request ? {
            body: options.request.body as any,
            params: options.request.params as any,
            query: options.request.query as any
        } : undefined,
        response: options.response as any,
        security: options.security
    });

    // 2. Define Hono Route
    const method = options.method;
    const path = options.path;

    // Use Hono's validator if body schema provided
    const handlers: any[] = [];
    if (options.request?.body) {
        handlers.push(
            validator("json", (value, c) => {
                const parse = Schema.decodeUnknownEither(options.request!.body!);
                const result = parse(value);
                if (result._tag === "Left") {
                    return c.json({ error: "Validation Failed", details: result.left }, 400);
                }
                return result.right;
            })
        );
    }

    // Main Handler
    handlers.push(async (c: Context) => {
        // Get valid input from validator (if present) or body (if not validated ?? wait validator attaches to c.req.valid)
        // Hono validator puts result in c.req.valid('json')
        let input: any = {};
        if (options.request?.body) {
            input = (c.req.valid as any)("json");
        }

        // Execute Effect Handler
        const program = options.handler(c, input);

        // Run with Runtime
        const result = await Runtime.runPromiseExit(runtime)(program);

        if (result._tag === "Failure") {
            // Handle error logic (assuming standard structured error handling is done inside handler or here)
            // For now, let's dump error. Ideally we map Domain Errors to Status Codes.
            // Since we use manual JSON parsing mostly before, we now switch to automated.
            // Let's assume the handler handles errors or we catch them here.
            // But if handler returns Effect.fail, we need to handle it.
            const cause = result.cause;
            console.error("Effect Failure:", cause);
            return c.json({ error: "Internal Server Error" }, 500);
        }

        if (result.value instanceof Response) {
            return result.value;
        }

        return c.json(result.value);
    });

    (app as any)[method](path, ...handlers);
};
