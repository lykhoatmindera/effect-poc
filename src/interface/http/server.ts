import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { verify } from "hono/jwt";

export const authMiddleware = createMiddleware(async (c, next) => {
    const token = c.req.header('Authorization')?.split(' ')[1];
    if (!token) return c.json({ error: 'Unauthorized' }, 401);
    try {
        const payload = await verify(token, process.env.JWT_SECRET || 'secret');
        c.set('user', payload);
        await next();
    } catch {
        return c.json({ error: 'Unauthorized' }, 401);
    }
});

// Middleware for error handling could be here too.
