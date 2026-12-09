import { createClient, SupabaseClient } from '@supabase/supabase-js';

let cached: SupabaseClient | null = null;

function getProjectRef(url: string): string | null {
  try {
    const hostname = new URL(url).hostname;
    return hostname.endsWith('.supabase.co')
      ? hostname.slice(0, -'.supabase.co'.length)
      : null;
  } catch {
    return null;
  }
}

function getLegacyJwtClaims(key: string): { ref?: string; role?: string } | null {
  if (!key.startsWith('eyJ')) return null;
  try {
    return JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export function getSupabaseAdmin(): SupabaseClient {
  if (cached) return cached;

  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Prefer the current server secret. Keep the legacy service-role variable as
  // a fallback, and also recognize sb_secret values stored under the old name.
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    const missing = [
      !url ? 'SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL)' : null,
      !key ? 'SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY)' : null,
    ].filter(Boolean);
    throw new Error(`Supabase server configuration is missing: ${missing.join(', ')}.`);
  }

  const expectedRef = getProjectRef(url);
  const claims = getLegacyJwtClaims(key);

  if (claims?.role === 'anon') {
    throw new Error('Supabase server key is an anon key. Configure a server-only secret/service-role key.');
  }
  if (claims?.role && claims.role !== 'service_role') {
    throw new Error('Supabase server key has an unexpected JWT role. Use a service_role or secret key.');
  }
  if (expectedRef && claims?.ref && expectedRef !== claims.ref) {
    throw new Error('Supabase URL and legacy service-role key belong to different projects.');
  }

  // New sb_secret keys are not JWTs. Older supabase-js clients add the API key
  // as a Bearer token by default; the Supabase gateway requires these new keys
  // in the apikey header only. Preserve real user JWTs if one is ever supplied.
  const supabaseFetch: typeof fetch = key.startsWith('sb_secret_')
    ? async (input, init) => {
        const headers = new Headers(init?.headers);
        if (headers.get('Authorization') === `Bearer ${key}`) {
          headers.delete('Authorization');
        }
        return fetch(input, { ...init, headers });
      }
    : fetch;

  cached = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: { fetch: supabaseFetch },
  });
  return cached;
}
