import { describe, expect, it, beforeAll } from "bun:test";
import { app } from "../src/index";

describe("Notes API", () => {
    let authToken: string;
    let createdNoteId: number;

    const testUser = {
        username: `noteuser_${Date.now()}`,
        password: "testpassword123"
    };

    beforeAll(async () => {
        // Create a user and get token
        const signupRes = await app.request("/auth/signup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(testUser)
        });
        const data = await signupRes.json();
        authToken = data.token;
    });

    describe("POST /notes", () => {
        it("should create a note", async () => {
            const res = await app.request("/notes", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${authToken}`
                },
                body: JSON.stringify({ title: "Test Note", content: "Test content" })
            });

            expect(res.status).toBe(201);
            const data = await res.json();
            expect(data.title).toBe("Test Note");
            expect(data.content).toBe("Test content");
            expect(data.id).toBeDefined();
            createdNoteId = data.id;
        });

        it("should reject without auth", async () => {
            const res = await app.request("/notes", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title: "Test", content: "Test" })
            });

            expect(res.status).toBe(401);
        });

        it("should reject missing fields", async () => {
            const res = await app.request("/notes", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${authToken}`
                },
                body: JSON.stringify({ title: "Only title" })
            });

            expect(res.status).toBe(400);
        });
    });

    describe("GET /notes", () => {
        it("should list user notes", async () => {
            const res = await app.request("/notes", {
                method: "GET",
                headers: { "Authorization": `Bearer ${authToken}` }
            });

            expect(res.status).toBe(200);
            const data = await res.json();
            expect(Array.isArray(data)).toBe(true);
            expect(data.length).toBeGreaterThan(0);
        });
    });

    describe("GET /notes/:id", () => {
        it("should get a specific note", async () => {
            const res = await app.request(`/notes/${createdNoteId}`, {
                method: "GET",
                headers: { "Authorization": `Bearer ${authToken}` }
            });

            expect(res.status).toBe(200);
            const data = await res.json();
            expect(data.id).toBe(createdNoteId);
        });

        it("should return 404 for non-existent note", async () => {
            const res = await app.request("/notes/99999", {
                method: "GET",
                headers: { "Authorization": `Bearer ${authToken}` }
            });

            expect(res.status).toBe(404);
        });
    });

    describe("PUT /notes/:id", () => {
        it("should update a note", async () => {
            const res = await app.request(`/notes/${createdNoteId}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${authToken}`
                },
                body: JSON.stringify({ title: "Updated Title", content: "Updated content" })
            });

            expect(res.status).toBe(200);
            const data = await res.json();
            expect(data.title).toBe("Updated Title");
        });
    });

    describe("DELETE /notes/:id", () => {
        it("should delete a note", async () => {
            const res = await app.request(`/notes/${createdNoteId}`, {
                method: "DELETE",
                headers: { "Authorization": `Bearer ${authToken}` }
            });

            expect(res.status).toBe(200);
        });

        it("should return 404 after deletion", async () => {
            const res = await app.request(`/notes/${createdNoteId}`, {
                method: "GET",
                headers: { "Authorization": `Bearer ${authToken}` }
            });

            expect(res.status).toBe(404);
        });
    });
});
