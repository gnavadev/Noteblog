import { createClient } from '@supabase/supabase-js';
import { createServerClient, parseCookieHeader } from '@supabase/ssr';
import type { AstroCookies } from 'astro';
import { SITE_ORIGIN } from './seo';

function getSupabaseEnv() {
    const supabaseUrl = import.meta.env.PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
        throw new Error('Missing PUBLIC_SUPABASE_URL or PUBLIC_SUPABASE_ANON_KEY');
    }

    return { supabaseUrl, supabaseAnonKey };
}

/** How long a public read may be served from cache, i.e. how stale it can be. */
const PUBLIC_READ_TTL_SECONDS = 15 * 60;

/**
 * fetch() that keeps public Supabase reads in Cloudflare's cache, so crawler
 * and visitor traffic doesn't turn into Supabase egress. Needed because
 * Cloudflare does not cache Worker responses based on their `s-maxage` header.
 *
 * Only for the anon client: responses are shared between all visitors.
 */
const cachedPublicFetch: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    // `caches.default` only exists on Cloudflare (not in `astro dev`).
    const cache = (globalThis as any).caches?.default as Cache | undefined;
    if (!cache || request.method !== 'GET') return fetch(request);

    const key = new URL('/__supabase-cache', SITE_ORIGIN);
    key.searchParams.set('url', request.url);
    key.searchParams.set('accept', request.headers.get('Accept') ?? '');

    try {
        const hit = await cache.match(key.href);
        if (hit) return hit;
    } catch (err) {
        console.error('[supabase-cache] match', err);
    }

    const response = await fetch(request);
    if (response.status !== 200) return response;

    const body = await response.text();
    const contentType = response.headers.get('Content-Type') ?? 'application/json';
    // Don't remember "no rows": the post may be published a moment later.
    if (body !== '[]') {
        try {
            await cache.put(
                key.href,
                new Response(body, {
                    headers: {
                        'Content-Type': contentType,
                        'Cache-Control': `public, max-age=${PUBLIC_READ_TTL_SECONDS}`,
                    },
                })
            );
        } catch (err) {
            console.error('[supabase-cache] put', err);
        }
    }
    return new Response(body, { headers: { 'Content-Type': contentType } });
};

/**
 * Stateless anon client for SSR / Workers (no browser APIs, no cookies).
 * Use for public reads: sitemaps, public post lists, etc. Results are cached
 * for PUBLIC_READ_TTL_SECONDS.
 */
export function createSupabaseAnonClient() {
    const { supabaseUrl, supabaseAnonKey } = getSupabaseEnv();
    return createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
        },
        global: { fetch: cachedPublicFetch },
    });
}

/**
 * Creates a Supabase client that reads the auth session from the incoming
 * request cookies. Use this in SSR Astro pages to verify auth server-side
 * and to load private notes the visitor is allowed to see.
 */
export function createSupabaseServerClient(request: Request, cookies: AstroCookies) {
    const { supabaseUrl, supabaseAnonKey } = getSupabaseEnv();

    return createServerClient(supabaseUrl, supabaseAnonKey, {
        cookies: {
            getAll() {
                return parseCookieHeader(request.headers.get('Cookie') ?? '')
                    .filter((c): c is { name: string; value: string } => c.value !== undefined);
            },
            setAll(cookiesToSet) {
                cookiesToSet.forEach(({ name, value, options }) => {
                    cookies.set(name, value, options);
                });
            },
        },
    });
}
