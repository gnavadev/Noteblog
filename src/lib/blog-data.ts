import { createSupabaseAnonClient } from './supabase-server';

const POST_LIST_COLUMNS =
    'id, created_at, title, topic, user_id, color, is_public, layout_json, category_color, read_time_minutes, featured_image, topic_id';

/**
 * Loads the data needed to server-render the blog shell: public posts,
 * ordered topics, and a lightweight text excerpt for each post (the content
 * body is discarded).
 *
 * Posts with images embedded as base64 are left without an excerpt, because
 * their text can be megabytes. The grid loads those excerpts when needed.
 */
export async function loadBlogIndex() {
    const supabase = createSupabaseAnonClient();
    const [postsResult, topicsResult, contentResult] = await Promise.all([
        supabase
            .from('notes')
            .select(POST_LIST_COLUMNS)
            .eq('is_public', true)
            .order('created_at', { ascending: false }),
        supabase.from('topics').select('*').order('order', { ascending: true }),
        supabase
            .from('notes')
            .select('id, content')
            .eq('is_public', true)
            .not('content', 'like', '%;base64,%'),
    ]);

    const excerpts = new Map<string, string>(
        (contentResult.data || []).map((row) => [row.id, (row.content ?? '').substring(0, 400)])
    );
    const posts = (postsResult.data || []).map((post) => ({
        ...post,
        excerpt: excerpts.get(post.id),
    }));

    return { posts, topics: topicsResult.data || [] };
}

/** One full public post, or null if it doesn't exist or is private. */
export async function loadPublicPost(id: string) {
    const { data } = await createSupabaseAnonClient()
        .from('notes')
        .select('*')
        .eq('id', id)
        .eq('is_public', true)
        .maybeSingle();
    return data;
}
