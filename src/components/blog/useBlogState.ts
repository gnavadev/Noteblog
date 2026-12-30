import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '../../lib/supabase';
import { useToast } from "@/hooks/use-toast";
import { isAdmin as checkAdmin, getAvatarUrl } from '@/lib/auth-utils';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import type { Post } from './types';
import { useTopics } from '../TopicProvider';

export function useBlogState(
    initialPosts: Post[] = [],
    initialSelectedPostId: string | null = null,
    initialTopic: string | null = null,
    initialShowPostIt: boolean = false,
    initialShowLanding: boolean = false
) {
    const { toast } = useToast();
    const { topics: dbTopics, getTopicColor, deleteTopicIfEmpty } = useTopics();
    const [posts, setPosts] = useState<Post[]>(initialPosts);
    const [loading, setLoading] = useState(initialPosts.length === 0);
    const [selectedPostId, setSelectedPostId] = useState<string | null>(initialSelectedPostId);
    const [selectedTopic, setSelectedTopic] = useState<string | null>(initialTopic);

    const { user } = useCurrentUser();
    const [adminAvatar, setAdminAvatar] = useState<string | null>(() =>
        typeof window !== 'undefined' ? localStorage.getItem('adminAvatar') : null
    );
    const [isReaderExpanded, setIsReaderExpanded] = useState(!!initialSelectedPostId);
    const [showPostIt, setShowPostIt] = useState(initialShowPostIt);
    const [showLanding, setShowLanding] = useState(initialShowLanding);

    const isAdmin = checkAdmin(user?.id);

    // Derived State: Calculate topics and counts whenever posts or DB topics change
    const topics = useMemo(() => {
        const counts = posts.reduce((acc: any, post: Post) => {
            const topicName = post.topic || 'Uncategorized';
            acc[topicName] = (acc[topicName] || 0) + 1;
            return acc;
        }, {});

        // Merge counts into DB topics
        let mergedTopics = dbTopics.map(t => ({
            ...t,
            count: counts[t.name] || 0
        }));

        // Handle topics that exist in posts but not in DB yet (fallback)
        Object.keys(counts).forEach(name => {
            if (!mergedTopics.find(t => t.name === name)) {
                mergedTopics.push({
                    id: '',
                    name,
                    count: counts[name],
                    color: getTopicColor(name)
                });
            }
        });

        // Apply saved order
        const savedOrderStr = typeof window !== 'undefined' ? localStorage.getItem('topicOrder') : null;
        if (savedOrderStr) {
            try {
                const savedOrder = JSON.parse(savedOrderStr) as string[];
                mergedTopics.sort((a, b) => {
                    const indexA = savedOrder.indexOf(a.name);
                    const indexB = savedOrder.indexOf(b.name);
                    if (indexA === -1 && indexB === -1) return 0;
                    if (indexA === -1) return 1;
                    if (indexB === -1) return -1;
                    return indexA - indexB;
                });
            } catch (e) { /* ignore */ }
        }
        return mergedTopics;
    }, [posts, dbTopics, getTopicColor]);

    useEffect(() => {
        // On mobile, force expanded view (no small preview). On desktop, start collapsed.
        if (typeof window !== 'undefined' && window.innerWidth < 640) {
            setIsReaderExpanded(true);
        } else {
            setIsReaderExpanded(false);
        }
    }, [selectedPostId]);

    const fetchPosts = useCallback(async (currentUser = user) => {
        const isAdminUser = checkAdmin(currentUser?.id);

        let query = supabase
            .from('notes')
            .select("id, created_at, title, topic, user_id, color, is_public, layout_json, category_color, read_time_minutes, featured_image, topic_id");

        if (!isAdminUser) {
            query = query.eq('is_public', true);
        }

        const { data, error } = await query.order('created_at', { ascending: false });

        if (!error && data) {
            // Merge with existing posts to preserve excerpts/content we already loaded
            setPosts((currentPosts) => {
                return data.map((newPost: any) => {
                    const existingPost = currentPosts.find(p => p.id === newPost.id);
                    if (existingPost) {
                        return {
                            ...newPost,
                            content: (existingPost as any).content || newPost.content,
                            excerpt: (existingPost as any).excerpt ?? newPost.excerpt
                        };
                    }
                    return newPost;
                });
            });
        }
        setLoading(false);
    }, [user]);

    // Cache admin avatar when user signs in
    useEffect(() => {
        if (checkAdmin(user?.id)) {
            const avatar = getAvatarUrl(user?.user_metadata);
            if (avatar) {
                setAdminAvatar(avatar);
                localStorage.setItem('adminAvatar', avatar);
            }
        }
    }, [user]);

    // Effect: Data Refresh & Realtime Subscriptions
    const skippedInitialFetch = useRef(false);

    useEffect(() => {
        // Skip the first fetch if the server already provided fresh posts.
        // Re-fetch when user state changes (e.g. admin logs in to see private posts).
        const isFirstRun = !skippedInitialFetch.current;
        skippedInitialFetch.current = true;

        if (!isFirstRun || initialPosts.length === 0) {
            fetchPosts();
        }

        // Live updates are for the admin only. For visitors they would mean an
        // open connection each, and every open tab refetching on every edit.
        if (!isAdmin) return;

        const dbChannel = supabase
            .channel('magazine_db_changes')
            .on('postgres_changes',
                { event: '*', schema: 'public', table: 'notes' },
                () => fetchPosts()
            )
            .subscribe();

        const broadcastChannel = supabase
            .channel('blog_updates')
            .on('broadcast', { event: 'refresh' }, () => {
                fetchPosts();
            })
            .subscribe();

        return () => {
            supabase.removeChannel(dbChannel);
            supabase.removeChannel(broadcastChannel);
        };
    }, [user, isAdmin, fetchPosts]);

    // PopState handler for browser navigation
    useEffect(() => {
        const handlePopState = () => {
            const path = window.location.pathname;
            if (path === '/' || path === '') {
                setSelectedPostId(null);
                setSelectedTopic(null);
                setShowPostIt(false);
                setShowLanding(true);
            } else if (path === '/posts') {
                setSelectedPostId(null);
                setSelectedTopic(null);
                setShowPostIt(false);
                setShowLanding(false);
            } else if (path.startsWith('/post/')) {
                const id = path.replace('/post/', '');
                setSelectedPostId(id);
                setSelectedTopic(null);
                setShowPostIt(false);
                setShowLanding(false);
            } else if (path.startsWith('/topic/')) {
                const topic = decodeURIComponent(path.replace('/topic/', ''));
                setSelectedTopic(topic);
                setSelectedPostId(null);
                setShowPostIt(false);
                setShowLanding(false);
            } else if (path === '/board') {
                setShowPostIt(true);
                setSelectedPostId(null);
                setSelectedTopic(null);
                setShowLanding(false);
            }
        };

        window.addEventListener('popstate', handlePopState);
        return () => window.removeEventListener('popstate', handlePopState);
    }, []);

    const handleSelectLanding = useCallback(() => {
        setShowLanding(true);
        setShowPostIt(false);
        setSelectedPostId(null);
        setSelectedTopic(null);
        window.history.pushState({}, '', '/');
    }, []);

    const handleSelectPostIt = useCallback(() => {
        setShowPostIt(true);
        setShowLanding(false);
        setSelectedPostId(null);
        setSelectedTopic(null);
        window.history.pushState({}, '', '/board');
    }, []);

    /** Open the in-shell side reader (magazine preview). Use real /post/{id} links for full page. */
    const handleSelectPost = useCallback((id: string | null) => {
        setSelectedPostId(id);
        setShowPostIt(false);
        setShowLanding(false);
        if (id === null) {
            window.history.pushState({}, '', '/posts');
        } else {
            window.history.pushState({}, '', `/post/${id}`);
        }
    }, []);

    const handleSelectTopic = useCallback((topic: string | null) => {
        setSelectedTopic(topic);
        setShowPostIt(false);
        setShowLanding(false);
        setSelectedPostId(null);
        if (topic === null) {
            window.history.pushState({}, '', '/posts');
        } else {
            window.history.pushState({}, '', `/topic/${encodeURIComponent(topic)}`);
        }
    }, []);

    const handleUpdateTopicOrder = useCallback((newOrder: string[]) => {
        localStorage.setItem('topicOrder', JSON.stringify(newOrder));
        // Note: Sort is now handled by useMemo, so we just need to force a re-render if needed
        // but since we save to localStorage and useMemo depends on posts/dbTopics, 
        // we might want a small state or just use the local storage as source in useMemo.
        // For now, let's keep it simple.
        fetchPosts();
    }, [fetchPosts]);

    const handleNewPost = useCallback(() => {
        window.location.href = '/editor/new';
    }, []);

    const handleSavePost = handleNewPost; // Compatibility alias if needed

    const handleEditPost = useCallback((id: string) => {
        window.location.href = `/editor/${id}`;
    }, []);

    const handleDeletePost = useCallback(async (id: string) => {
        try {
            const postToDelete = posts.find(p => p.id === id);
            const { error } = await supabase.from('notes').delete().eq('id', id);
            if (error) throw error;
            if (selectedPostId === id) setSelectedPostId(null);

            if (postToDelete?.topic) {
                await deleteTopicIfEmpty(postToDelete.topic);
            }

            await supabase.channel('blog_updates').send({
                type: 'broadcast',
                event: 'refresh',
                payload: { action: 'deleted', postId: id }
            });
            await fetchPosts();
            toast({ title: "Post deleted successfully" });
        } catch (error: any) {
            console.error('Failure deleting post:', error);
            toast({ title: "Delete failed", description: error.message, variant: "destructive" });
        }
    }, [selectedPostId, fetchPosts, toast, posts, deleteTopicIfEmpty]);

    const loadMoreContent = useCallback(async (postsToLoadIdList: string[]) => {
        if (!postsToLoadIdList.length) return;
        setLoading(true);

        try {
            const { data, error } = await supabase
                .from('notes')
                .select('id, content')
                .in('id', postsToLoadIdList);

            if (error) throw error;
            if (data) {
                setPosts(currentPosts => currentPosts.map(p => {
                    if (!postsToLoadIdList.includes(p.id)) return p;
                    // Always set an excerpt, even an empty one: a post left
                    // without one would be requested again on every render.
                    const content: string = data.find(newD => newD.id === p.id)?.content ?? '';
                    const rawText = content.replace(/data:image\/[^;]+;base64,[^\)"]+/g, '');
                    return { ...p, excerpt: rawText.substring(0, 400) };
                }));
            }
        } catch (error) {
            console.error('Failed to load more content:', error);
            toast({ title: "Failed to load older posts", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    return {
        // State
        posts,
        topics,
        loading,
        selectedPostId,
        selectedTopic,
        user,
        adminAvatar,
        isReaderExpanded,
        setIsReaderExpanded,
        showPostIt,
        showLanding,
        isAdmin,
        // Handlers
        handleSelectLanding,
        handleSelectPostIt,
        handleSelectPost,
        handleSelectTopic,
        handleUpdateTopicOrder,
        handleNewPost,
        handleEditPost,
        handleDeletePost,
        fetchPosts,
        loadMoreContent,
    };
}
