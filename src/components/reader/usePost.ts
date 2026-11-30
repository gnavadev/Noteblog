import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import type { Post } from './types';

interface UsePostOptions {
    selectedPostId: string | null;
    initialPost: Post | null;
}

interface UsePostResult {
    /**
     * The post to show. While the full body is still loading this is the
     * list entry (title, image, topic, date...), so the reader can render its
     * header straight away instead of swapping a spinner for the whole panel.
     */
    post: Post | null;
    /** True while the full post (with `content`) is being fetched. */
    loading: boolean;
}

export function usePost({ selectedPostId, initialPost }: UsePostOptions): UsePostResult {
    const [fetched, setFetched] = useState<Post | null>(null);
    const [fetchingId, setFetchingId] = useState<string | null>(null);
    const [failedId, setFailedId] = useState<string | null>(null);

    const initialHasContent = !!(initialPost && initialPost.id === selectedPostId && initialPost.content);

    const fetchPost = useCallback(async (id: string) => {
        setFetchingId(id);
        setFailedId(null);
        try {
            const { data, error } = await supabase
                .from('notes')
                .select('*')
                .eq('id', id)
                .single();

            if (!error && data) {
                setFetched(data);
            } else {
                setFailedId(id);
            }
        } catch (err) {
            console.error('Failed to fetch post:', err);
            setFailedId(id);
        } finally {
            setFetchingId((current) => (current === id ? null : current));
        }
    }, []);

    // Fetch the full post unless the list entry already carries its content.
    useEffect(() => {
        if (selectedPostId && !initialHasContent) {
            fetchPost(selectedPostId);
        }
    }, [selectedPostId, initialHasContent, fetchPost]);

    // Subscribe to realtime updates
    useEffect(() => {
        const channel = supabase
            .channel('reader_updates')
            .on('broadcast', { event: 'refresh' }, (payload: { payload: { postId: string } }) => {
                if (selectedPostId && payload.payload.postId === selectedPostId) {
                    fetchPost(selectedPostId);
                }
            })
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [selectedPostId, fetchPost]);

    if (!selectedPostId) return { post: null, loading: false };

    const fetchedMatch = fetched && fetched.id === selectedPostId ? fetched : null;
    const initialMatch = initialPost && initialPost.id === selectedPostId ? initialPost : null;
    // Prefer the freshly fetched full post, then the list entry.
    const post = (fetchedMatch?.content ? fetchedMatch : null) ?? initialMatch ?? fetchedMatch;

    // Loading until we have content, unless the fetch for this id failed.
    // (Also true on the very first render, before the fetch effect runs, so
    // the "Select a Story" empty state never flashes.)
    const loading = !post?.content && failedId !== selectedPostId && (fetchingId === selectedPostId || !fetchedMatch);

    return { post, loading };
}

export default usePost;
