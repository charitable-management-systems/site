// Gets a Microsoft Graph token for the Function App's managed identity, using the
// token endpoint App Service and Azure Functions give every app with an identity
// (IDENTITY_ENDPOINT / IDENTITY_HEADER). Cached until five minutes before it expires.

let cached = { token: '', expires: 0 };

export async function graphToken(env = process.env) {
  if (cached.token && Date.now() < cached.expires) return cached.token;
  if (!env.IDENTITY_ENDPOINT || !env.IDENTITY_HEADER) {
    throw new Error('managed identity is not enabled on this Function App');
  }
  const url = new URL(env.IDENTITY_ENDPOINT);
  url.searchParams.set('resource', 'https://graph.microsoft.com');
  url.searchParams.set('api-version', '2019-08-01');
  const r = await fetch(url, { headers: { 'X-IDENTITY-HEADER': env.IDENTITY_HEADER }, signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`managed identity token ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const t = await r.json();
  cached = { token: t.access_token, expires: Number(t.expires_on) * 1000 - 5 * 60_000 };
  return cached.token;
}

export function clearTokenCache() {
  cached = { token: '', expires: 0 };
}
