import { useState, useEffect, useCallback } from 'react';
import { actions } from 'astro:actions';
import { supabase } from '../../lib/supabase';
import { useToast } from "@/hooks/use-toast";
import { useCurrentUser } from '@/hooks/useCurrentUser';
import type { Comment } from './types';

export function useComments(postId: string) {
    const [comments, setComments] = useState<Comment[]>([]);
    const { user, loginWithProvider } = useCurrentUser();
    const [loading, setLoading] = useState(false);
    const { toast } = useToast();

    const buildCommentTree = useCallback((flatComments: any[]): Comment[] => {
        const commentMap: { [key: string]: Comment } = {};
        const roots: Comment[] = [];

        flatComments.forEach(c => {
            commentMap[c.id] = { ...c, replies: [] };
        });

        flatComments.forEach(c => {
            if (c.parent_id && commentMap[c.parent_id]) {
                commentMap[c.parent_id].replies?.push(commentMap[c.id]);
            } else {
                roots.push(commentMap[c.id]);
            }
        });

        return roots.sort((a, b) => {
            if (a.is_pinned && !b.is_pinned) return -1;
            if (!a.is_pinned && b.is_pinned) return 1;
            return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        });
    }, []);

    const fetchComments = useCallback(async () => {
        const { data, error } = await supabase
            .from('comments')
            .select('*')
            .eq('post_id', postId)
            .order('created_at', { ascending: true });

        if (error) {
            console.error('Error fetching comments:', error);
        } else if (data) {
            const nested = buildCommentTree(data);
            setComments(nested);
        }
    }, [postId, buildCommentTree]);

    useEffect(() => {
        fetchComments();
    }, [fetchComments]);

    // Live updates, only for signed-in people (visitors see comments as of page load)
    const userId = user?.id;
    useEffect(() => {
        if (!userId) return;

        const channel = supabase
            .channel('public:comments')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'comments', filter: `post_id=eq.${postId}` }, () => {
                fetchComments();
            })
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [userId, postId, fetchComments]);

    const handlePostComment = useCallback(async (content: string, parentId: string | null = null) => {
        if (!content.trim() || !user) return false;

        if (!parentId) setLoading(true);

        const { error } = await actions.createComment({
            postId,
            content: content.trim(),
            parentId: parentId ?? null,
        });

        if (!parentId) setLoading(false);

        if (error) {
            toast({ title: "Failed to post", description: error.message, variant: "destructive" });
            return false;
        }

        toast({ title: parentId ? "Reply added!" : "Comment posted!" });
        fetchComments();
        return true;
    }, [user, postId, toast, fetchComments]);

    const handleEditComment = useCallback(async (commentId: string, newContent: string) => {
        const { error } = await actions.editComment({
            commentId,
            content: newContent.trim(),
        });

        if (error) {
            toast({ title: "Update failed", description: error.message, variant: "destructive" });
        } else {
            toast({ title: "Comment updated" });
            fetchComments();
        }
    }, [toast, fetchComments]);

    const handleDeleteComment = useCallback(async (commentId: string) => {
        const { error } = await actions.deleteComment({ commentId });

        if (error) {
            console.error('Error deleting comment:', error);
            toast({ title: "Delete failed", description: error.message, variant: "destructive" });
        } else {
            toast({ title: "Comment deleted" });
            fetchComments();
        }
    }, [toast, fetchComments]);

    const handlePinComment = useCallback(async (commentId: string, isPinned: boolean) => {
        const { error } = await actions.pinComment({ commentId, isPinned });

        if (error) {
            toast({ title: "Action failed", description: error.message, variant: "destructive" });
        } else {
            toast({ title: isPinned ? "Comment Pinned" : "Comment Unpinned" });
            fetchComments();
        }
    }, [toast, fetchComments]);

    return {
        comments,
        user,
        loading,
        handlePostComment,
        handleEditComment,
        handleDeleteComment,
        handlePinComment,
        handleLogin: loginWithProvider,
    };
}
