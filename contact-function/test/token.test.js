import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { graphToken, clearTokenCache } from '../src/token.js';

const env = { IDENTITY_ENDPOINT: 'http://127.0.0.1:41000/msi/token', IDENTITY_HEADER: 'secret-header' };
beforeEach(() => clearTokenCache());

function stubFetch(responder) {
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, opts) => { calls.push({ url: String(url), opts }); return responder(calls.length); };
  return { calls, restore: () => { globalThis.fetch = real; } };
}

test('asks the identity endpoint for a Graph token and caches it', async () => {
  const expiresOn = String(Math.floor(Date.now() / 1000) + 3600);
  const s = stubFetch(() => new Response(JSON.stringify({ access_token: 'abc', expires_on: expiresOn }), { status: 200 }));
  try {
    assert.equal(await graphToken(env), 'abc');
    assert.equal(await graphToken(env), 'abc');
    assert.equal(s.calls.length, 1);
    const u = new URL(s.calls[0].url);
    assert.equal(u.searchParams.get('resource'), 'https://graph.microsoft.com');
    assert.equal(u.searchParams.get('api-version'), '2019-08-01');
    assert.equal(s.calls[0].opts.headers['X-IDENTITY-HEADER'], 'secret-header');
  } finally { s.restore(); }
});

test('fetches a new token once the cached one is near expiry', async () => {
  const soon = String(Math.floor(Date.now() / 1000) + 60);
  const s = stubFetch(() => new Response(JSON.stringify({ access_token: 't', expires_on: soon }), { status: 200 }));
  try {
    await graphToken(env);
    await graphToken(env);
    assert.equal(s.calls.length, 2);
  } finally { s.restore(); }
});

test('fails clearly when the app has no managed identity', async () => {
  await assert.rejects(graphToken({}), /managed identity is not enabled/);
});

test('reports the endpoint error', async () => {
  const s = stubFetch(() => new Response('nope', { status: 400 }));
  try {
    await assert.rejects(graphToken(env), /managed identity token 400: nope/);
  } finally { s.restore(); }
});
