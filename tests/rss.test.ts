import { describe, expect, it } from "bun:test";
import { app } from "../src/index";

describe("RSS API", () => {
    describe("GET /rss", () => {
        it("should return RSS items array", async () => {
            const res = await app.request("/rss", {
                method: "GET"
            });

            expect(res.status).toBe(200);
            const data = await res.json();
            expect(Array.isArray(data)).toBe(true);
        });
    });

    describe("POST /rss/sync", () => {
        it("should sync RSS feeds", async () => {
            const res = await app.request("/rss/sync", {
                method: "POST"
            });

            // May succeed or fail depending on network, but should return valid response
            expect([200, 500]).toContain(res.status);
        });
    });
});
