
// import { fetch } from 'undici';

const AUTH_URL = 'http://localhost:3001';
const NOTES_URL = 'http://localhost:3002';
const RSS_URL = 'http://localhost:3003';

async function main() {
    console.log('--- Verifying Apps ---');

    // Helper to validate OpenAPI
    const validateOpenApi = async (name: string, url: string) => {
        console.log(`\n[${name}] Checking OpenAPI...`);
        const res = await fetch(`${url}/openapi.json`);
        console.log(`[${name}] OpenAPI Status: ${res.status}`);
        if (res.status === 200) {
            try {
                const json = await res.json() as any;
                if (json.openapi && json.info && json.paths) {
                    console.log(`[${name}] Valid OpenAPI ${json.openapi} Schema found.`);
                    console.log(`[${name}] Info: ${JSON.stringify(json.info)}`);
                    console.log(`[${name}] Paths: ${Object.keys(json.paths).join(', ')}`);
                } else {
                    console.error(`[${name}] Invalid OpenAPI Schema structure:`, Object.keys(json));
                }
            } catch (e) {
                console.error(`[${name}] Failed to parse OpenAPI JSON:`, e);
            }
        }
    };

    await validateOpenApi('Auth', AUTH_URL);

    // 1. Verify Auth (Actions)

    console.log('[Auth] Signing Up...');
    const userCreds = { username: 'testuser_' + Date.now(), password: 'password123' };
    const signUpRes = await fetch(`${AUTH_URL}/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userCreds)
    });
    console.log(`[Auth] SignUp Status: ${signUpRes.status}`);

    console.log('[Auth] Signing In...');
    const signInRes = await fetch(`${AUTH_URL}/signin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userCreds)
    });
    console.log(`[Auth] SignIn Status: ${signInRes.status}`);
    const authData = await signInRes.json() as any;
    const token = authData.token;

    if (!token) {
        console.error('[Auth] Failed to get token. Aborting Notes check.');
        return;
    }
    console.log('[Auth] Token received.');

    await validateOpenApi('Notes', NOTES_URL);

    // 2. Verify Notes

    console.log('[Notes] Creating Note...');
    const noteRes = await fetch(`${NOTES_URL}/`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ title: 'Test Note', content: 'This is a test note' })
    });
    console.log(`[Notes] Create Note Status: ${noteRes.status}`);
    if (noteRes.status !== 200) {
        console.log(`[Notes] Error Body: ${await noteRes.text()}`);
    }

    console.log('[Notes] Listing Notes...');
    const listRes = await fetch(`${NOTES_URL}/`, {
        headers: { 'Authorization': `Bearer ${token}` }
    });
    console.log(`[Notes] List Notes Status: ${listRes.status}`);
    const notes = await listRes.json();
    console.log(`[Notes] Notes count: ${Array.isArray(notes) ? notes.length : 'Error'}`);

    await validateOpenApi('RSS', RSS_URL);

    // 3. Verify RSS
    try {
        console.log('[RSS] Fetching Feed...');
        const feedRes = await fetch(`${RSS_URL}/`);
        console.log(`[RSS] Get Feed Status: ${feedRes.status}`);
    } catch (e) {
        console.log(`[RSS] Connection failed: ${e}`);
    }
}

main().catch(console.error);
