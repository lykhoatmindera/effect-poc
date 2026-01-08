import { JSONSchema, Schema } from "@effect/schema";

export type OpenAPIPathMethod = "get" | "post" | "put" | "delete" | "patch";

export interface RouteDefinition {
    method: OpenAPIPathMethod;
    path: string;
    summary?: string;
    description?: string;
    tags?: string[];
    request?: {
        body?: Schema.Schema<any>;
        params?: Schema.Schema<any>;
        query?: Schema.Schema<any>;
    };
    response?: {
        [status: number]: Schema.Schema<any>;
    };
    security?: Array<Record<string, string[]>>;
}

export class OpenAPIRegistry {
    private static instance: OpenAPIRegistry;
    private routes: RouteDefinition[] = [];

    private constructor() { }

    static getInstance(): OpenAPIRegistry {
        if (!OpenAPIRegistry.instance) {
            OpenAPIRegistry.instance = new OpenAPIRegistry();
        }
        return OpenAPIRegistry.instance;
    }

    register(route: RouteDefinition) {
        this.routes.push(route);
    }

    generateOpenAPI() {
        const paths: Record<string, any> = {};
        const components: Record<string, any> = { schemas: {} };

        for (const route of this.routes) {
            if (!paths[route.path]) {
                paths[route.path] = {};
            }

            // Convert Hono path parameters (:id) to OpenAPI ({id})
            const openAPIPath = route.path.replace(/:([a-zA-Z0-9_]+)/g, "{$1}");
            if (!paths[openAPIPath]) {
                paths[openAPIPath] = {};
            }

            const operation: any = {
                summary: route.summary,
                description: route.description,
                tags: route.tags,
                responses: {},
                security: route.security
            };

            // Request Body
            if (route.request?.body) {
                const schema = JSONSchema.make(route.request.body);
                operation.requestBody = {
                    content: {
                        "application/json": {
                            schema: schema
                        }
                    }
                };
            }

            // Responses
            if (route.response) {
                for (const [status, schema] of Object.entries(route.response)) {
                    const jsonSchema = JSONSchema.make(schema);
                    operation.responses[status] = {
                        description: "Response", // Could be customizable
                        content: {
                            "application/json": {
                                schema: jsonSchema
                            }
                        }
                    };
                }
            } else {
                operation.responses["200"] = { description: "OK" };
            }

            paths[openAPIPath][route.method] = operation;
        }

        return {
            openapi: "3.1.0",
            info: {
                title: "Notes App API",
                version: "1.0.0",
                description: "API for Notes Application built with Bun, Hono, and Effect"
            },
            paths,
            components: {
                securitySchemes: {
                    BearerAuth: {
                        type: "http",
                        scheme: "bearer",
                        bearerFormat: "JWT"
                    }
                },
                ...components
            }
        };
    }
}
