import React from 'react';
import { Clock, Calendar, Maximize2, Minimize2, Loader2, BookOpen, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';

import CherryEngineViewer from './blog/CherryEngineViewer';
import Comments from './comments/Comments';
import { usePost, PostHeader } from './reader';
import type { ReaderPanelProps } from './reader/types';

/**
 * Staggered entrance for the reader sections. Pure CSS (see `.reader-enter`
 * in global.css): it runs on the compositor, so it stays smooth while the
 * markdown renders, and it never hands values back to JS at the end.
 */
const enter = (step: number) => ({
    className: 'reader-enter',
    style: step ? { animationDelay: `${step * 0.06}s` } : undefined,
});

const ReaderPanel: React.FC<ReaderPanelProps> = ({
    selectedPostId,
    initialPost,
    topics,
    isExpanded,
    onToggleExpand,
    onClose,
    colorMode,
    isAdmin
}) => {
    const { post, loading } = usePost({ selectedPostId, initialPost, isAdmin });

    if (loading && !post) {
        return (
            <div className="flex flex-col items-center justify-center h-full bg-background gap-4">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <span className="text-sm font-medium animate-pulse">Entering Reading Mode...</span>
            </div>
        );
    }

    if (!post) {
        return (
            <div className="h-full flex flex-col items-center justify-center p-10 text-center bg-background">
                <div className="max-w-[320px] flex flex-col items-center gap-6">
                    <div className="bg-muted rounded-full p-8">
                        <BookOpen className="h-16 w-16 text-muted-foreground opacity-30" />
                    </div>
                    <div className="space-y-2">
                        <h2 className="text-2xl font-bold tracking-tight">Select a Story</h2>
                        <p className="text-muted-foreground">
                            Dive into Gabriel's library of thoughts, projects, and travel essays.
                        </p>
                    </div>
                    <Button variant="outline" onClick={onClose} className="rounded-full px-8">
                        Back to Grid
                    </Button>
                </div>
            </div>
        );
    }

    const topicColor = topics.find(t => t.name === post.topic)?.color || '#007aff';

    return (
        <div
            // Keyed by post so the entrance replays when a different post opens.
            key={post.id}
            id="reader-scroll-container"
            className="bg-sidebar overflow-y-auto overflow-x-hidden flex-1 w-full relative h-full scroll-smooth"
            data-is-expanded={isExpanded}
        >
            <PostHeader
                post={post}
                isExpanded={isExpanded}
                onToggleExpand={onToggleExpand}
                onClose={onClose}
            />

            <div
                className={cn(
                    "mx-auto py-12 px-8 transition-[max-width] duration-700 ease-in-out relative",
                    isExpanded ? "max-w-6xl" : "max-w-5xl"
                )}
            >
                <Badge
                    // Fade only: a transform animation would override its -translate-y-1/2.
                    className="reader-content-fade absolute top-0 left-8 -translate-y-1/2 px-4 py-1.5 rounded-full text-[0.7rem] font-black uppercase tracking-[0.2em] text-white shadow-xl shadow-primary/20 border-none z-40"
                    style={{ backgroundColor: topicColor, animationDelay: '0.1s' }}
                >
                    {post.topic}
                </Badge>

                <header className="mb-10 flex flex-col gap-6">
                    <div {...enter(1)}>
                        <h1 className={cn(
                            "font-extrabold tracking-tight transition-all duration-700 leading-[1.1]",
                            isExpanded ? "text-5xl" : "text-4xl"
                        )}>
                            {post.title}
                        </h1>
                    </div>

                    <div {...enter(2)} className={cn(enter(2).className, "flex items-center justify-between flex-wrap gap-6")}>
                        <div className="flex items-center gap-4">
                            <Avatar className={cn(
                                "border-2 border-primary/10 shadow-lg transition-all duration-700",
                                isExpanded ? "h-14 w-14" : "h-12 w-12"
                            )}>
                                <AvatarImage src="/GabrielPhoto.jpg" />
                                <AvatarFallback>G</AvatarFallback>
                            </Avatar>
                            <div className="space-y-0.5">
                                <span className="block font-bold text-[1.05rem]">Gabriel Nava</span>
                                <div className="flex items-center gap-2 text-sm text-muted-foreground font-medium">
                                    <Calendar className="h-3.5 w-3.5" />
                                    <span>{new Date(post.created_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}</span>
                                </div>
                            </div>
                            <Button
                                variant="secondary"
                                size="sm"
                                className="ml-4 gap-2 shadow-sm hidden sm:flex font-semibold text-secondary-foreground hover:bg-secondary/80"
                                asChild
                            >
                                <a
                                    href={`/post/${post.id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    data-astro-reload
                                    title="Open dedicated focus page in new tab"
                                >
                                    <span>Focus View</span>
                                    <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                            </Button>
                        </div>
                        <div className="flex items-center gap-6 text-sm font-semibold text-muted-foreground">
                            <div className="flex items-center gap-2 px-4 py-2 bg-muted rounded-full">
                                <Clock className="h-4 w-4 text-primary" />
                                <span>{post.read_time_minutes} min read</span>
                            </div>

                            <Button
                                size="sm"
                                variant="default"
                                className="rounded-full px-4 font-bold shadow-lg shadow-primary/20 flex sm:hidden"
                                asChild
                            >
                                <a
                                    href={`/post/${post.id}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    data-astro-reload
                                >
                                    <ExternalLink className="h-4 w-4 mr-2" />
                                    <span>Focus View</span>
                                </a>
                            </Button>

                            <Button
                                size="sm"
                                variant={isExpanded ? "destructive" : "default"}
                                onClick={onToggleExpand}
                                className="rounded-full px-6 font-bold shadow-lg shadow-primary/20 hidden sm:flex"
                            >
                                {isExpanded ? <Minimize2 className="h-4 w-4 mr-2" /> : <Maximize2 className="h-4 w-4 mr-2" />}
                                {isExpanded ? 'Minimize' : 'Expand View'}
                            </Button>
                        </div>
                    </div>
                </header>

                <Separator className="mb-10 opacity-50" />

                <div {...enter(3)}>
                    <div
                        className="markdown-reader-content w-full min-h-[400px]"
                        data-color-mode={colorMode}
                    >
                        <div className="min-h-[400px]">
                            {post.content ? (
                                <CherryEngineViewer content={post.content} colorMode={colorMode} fadeIn />
                            ) : loading ? (
                                // Only the body waits for the full post; the header is already shown.
                                <div className="flex items-center justify-center gap-3 pt-16 text-sm font-medium text-muted-foreground">
                                    <Loader2 className="h-5 w-5 animate-spin text-primary" />
                                    <span>Loading story...</span>
                                </div>
                            ) : (
                                <p className="pt-16 text-center text-sm text-muted-foreground">
                                    This story could not be loaded.
                                </p>
                            )}
                        </div>
                    </div>
                </div>

                <div {...enter(4)}>
                    <Separator className="my-16" />

                    <Comments postId={post.id} isAdmin={isAdmin} />

                    <Separator className="my-16" />

                    <footer className="text-center text-sm font-medium text-muted-foreground opacity-50 py-8">
                        <p>© {new Date().getFullYear()} Gabriel Nava — Crafting Digital Experiences</p>
                    </footer>
                </div>
            </div>
        </div>
    );
};

export default ReaderPanel;
