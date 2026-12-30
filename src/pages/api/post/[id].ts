import type { APIRoute } from 'astro';
import { loadPublicPost } from '../../../lib/blog-data';

export const prerender = false;

/**
 * Full public post as JSON for the in-shell reader. Reading it here instead of
 * from Supabase directly lets visitors share the Worker's cache.
 */
export const GET: APIRoute = async ({ params }) => {
    const post = params.id ? await loadPublicPost(params.id) : null;
    return Response.json(post, {
        status: post ? 200 : 404,
        headers: { 'Cache-Control': post ? 'public, max-age=60' : 'no-store' },
    });
};
