import { describe, expect, it, beforeAll, afterAll } from "bun:test";
import { app } from "../src/index";

describe("Auth API", () => {
    const testUser = {
        username: `testuser_${Date.now()}`,
        password: "testpassword123"
    };
    let authToken: string;

    describe("POST /auth/signup", () => {
        it("should create a new user and return token", async () => {
            const res = await app.request("/auth/signup", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(testUser)
            });

            expect(res.status).toBe(201);
            const data = await res.json();
            expect(data.token).toBeDefined();
            expect(data.user).toBeDefined();
            expect(data.user.username).toBe(testUser.username);
        });

        it("should reject duplicate username", async () => {
            const res = await app.request("/auth/signup", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(testUser)
            });

            expect(res.status).toBe(409);
        });

        it("should reject missing fields", async () => {
            const res = await app.request("/auth/signup", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username: "test" })
            });

            expect(res.status).toBe(400);
        });
    });

    describe("POST /auth/signin", () => {
        it("should sign in with valid credentials", async () => {
            const res = await app.request("/auth/signin", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(testUser)
            });

            expect(res.status).toBe(200);
            const data = await res.json();
            expect(data.token).toBeDefined();
            authToken = data.token;
        });

        it("should reject invalid password", async () => {
            const res = await app.request("/auth/signin", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...testUser, password: "wrong" })
            });

            expect(res.status).toBe(401);
        });

        it("should reject non-existent user", async () => {
            const res = await app.request("/auth/signin", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username: "nonexistent", password: "test" })
            });

            expect(res.status).toBe(401);
        });
    });
});
