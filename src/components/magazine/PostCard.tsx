import React from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeExternalLinks from 'rehype-external-links';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useInView } from 'react-intersection-observer';
import { cardExit } from './types';
import type { Post, Topic } from '../blog/types';
import { stripCherryFormatting } from '@/lib/markdown-utils';
import { getOptimizedImageUrl } from '@/lib/auth-utils';

interface PostCardProps {
    post: Post;
    isSelected: boolean;
    isAdmin: boolean;
    topicColor: string;
    /** Entrance delay in seconds (stagger). */
    delay?: number;
    /** Play the entrance right away instead of waiting to scroll into view. */
    animateOnMount?: boolean;
    onSelectPost: (id: string) => void;
    onEditPost: (id: string) => void;
    onDeleteRequest: (id: string) => void;
}

/** Featured image that fades in once decoded instead of popping in. */
const FadeInImage: React.FC<React.ImgHTMLAttributes<HTMLImageElement>> = ({ className, onLoad, ...props }) => {
    const [loaded, setLoaded] = React.useState(false);
    return (
        <img
            {...props}
            // Already-cached images may finish before hydration, so onLoad never fires.
            ref={(el) => { if (el?.complete && el.naturalWidth > 0 && !loaded) setLoaded(true); }}
            onLoad={(e) => { setLoaded(true); onLoad?.(e); }}
            className={cn(className, "transition-opacity duration-500 ease-out", loaded ? "opacity-100" : "opacity-0")}
        />
    );
};

const PostCard: React.FC<PostCardProps> = ({
    post,
    isSelected,
    isAdmin,
    topicColor,
    delay = 0,
    animateOnMount = false,
    onSelectPost,
    onEditPost,
    onDeleteRequest
}) => {
    // Cards in the first batch animate straight away (this also works in the
    // server-rendered HTML, before hydration). Cards loaded later wait until
    // they scroll into view. The decision is made once at mount, so later
    // re-renders never restart the animation.
    const [revealOnMount] = React.useState(animateOnMount);
    const { ref: inViewRef, inView } = useInView({
        triggerOnce: true,
        threshold: 0.1,
        skip: revealOnMount,
    });
    const revealed = revealOnMount || inView;

    return (
        /*
          Outer element: entrance/exit only (Framer Motion owns its opacity + transform).
          Inner element: hover lift via CSS. Keeping them on separate elements means
          CSS transitions never fight Framer's per-frame transform updates.
        */
        <motion.div
            ref={inViewRef}
            exit={cardExit}
            id={post.id}
            className={cn("h-full min-h-[320px]", revealed ? "post-card-enter" : "post-card-pending")}
            style={revealed && delay ? { animationDelay: `${delay}s` } : undefined}
        >
        <div
            className={cn(
                "flex flex-col overflow-hidden h-full",
                "bg-card rounded-[24px] border border-border shadow-sm",
                "transition-[transform,box-shadow] duration-300 ease-out will-change-transform",
                "hover:-translate-y-2 hover:shadow-xl",
                isSelected && "ring-2 ring-primary border-transparent shadow-primary/10"
            )}
        >
            {/*
              href = real focus URL (middle-click / open in new tab / crawlers).
              Primary click opens the in-shell side reader preview.
            */}
            <a
                href={`/post/${post.id}`}
                className="flex flex-col h-full w-full"
                data-astro-prefetch="hover"
                onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                        return;
                    }
                    e.preventDefault();
                    window.history.pushState({}, '', `/post/${post.id}`);
                    onSelectPost(post.id);
                }}
            >
                <div className="aspect-video w-full relative bg-muted shrink-0 overflow-hidden">
                    {post.featured_image && (
                        <FadeInImage
                            src={getOptimizedImageUrl(post.featured_image, 800)}
                            alt={post.title}
                            loading="lazy"
                            decoding="async"
                            className="absolute inset-0 w-full h-full object-cover"
                            style={{ viewTransitionName: `post-image-${post.id}` }}
                        />
                    )}
                    <div className="absolute top-4 left-4">
                        <Badge
                            className="bg-primary/90 text-primary-foreground backdrop-blur-sm border-none font-bold uppercase tracking-wider text-[10px] px-2.5 py-1"
                            style={{ backgroundColor: `${topicColor}cc` }}
                        >
                            {post.topic}
                        </Badge>
                    </div>

                    {isAdmin && (
                        <div className="absolute top-3 right-3" onClick={e => {
                            e.preventDefault();
                            e.stopPropagation();
                        }}>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant="secondary"
                                        size="icon"
                                        className="h-8 w-8 rounded-full bg-background/80 hover:bg-background shadow-sm border-none backdrop-blur-sm"
                                    >
                                        <Pencil className="h-4 w-4 text-primary" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-40">
                                    <DropdownMenuItem onClick={() => onEditPost(post.id)}>
                                        <Pencil className="mr-2 h-4 w-4" />
                                        <span>Edit</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                        className="text-destructive focus:text-destructive"
                                        onClick={() => onDeleteRequest(post.id)}
                                    >
                                        <Trash2 className="mr-2 h-4 w-4" />
                                        <span>Delete</span>
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    )}
                </div>

                <div className="p-4 flex-1 flex flex-col gap-2">
                    <h3
                        className="text-base font-extrabold leading-tight tracking-tight text-foreground line-clamp-1 min-h-[1.25rem]"
                        style={{ viewTransitionName: `post-title-${post.id}` }}
                    >
                        {post.title}
                    </h3>

                    <div className="h-px w-full bg-gradient-to-r from-border to-transparent opacity-50" />

                    <div className="text-[0.75rem] text-muted-foreground leading-relaxed line-clamp-2 italic opacity-80 overflow-hidden">
                        <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            rehypePlugins={[[rehypeExternalLinks, { target: '_blank', rel: ['noopener', 'noreferrer'] }]]}
                            allowedElements={['p', 'span', 'strong', 'em', 'a']}
                            unwrapDisallowed={true}
                            components={{
                                p: ({ children }) => <span className="inline">{children} </span>,
                                strong: ({ children }) => <strong className="font-bold">{children}</strong>,
                                em: ({ children }) => <em className="italic">{children}</em>,
                                code: ({ children }) => <span className="bg-muted px-1.5 py-0.5 rounded text-[0.9em] font-mono">{children}</span>,
                                a: ({ children }) => <span className="text-primary">{children}</span>
                            }}
                        >
                            {stripCherryFormatting(post.excerpt || '')}
                        </ReactMarkdown>
                    </div>

                    <div className="mt-auto pt-3 flex items-center justify-between text-[0.7rem] font-medium text-muted-foreground border-t border-border/10">
                        <div className="flex items-center gap-2">
                            <Avatar className="h-6 w-6 border border-border">
                                <AvatarImage src="/GabrielPhoto.jpg" />
                                <AvatarFallback>G</AvatarFallback>
                            </Avatar>
                            <span className="opacity-80">
                                {new Date(post.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}
                            </span>
                        </div>
                        <span className="opacity-60">{post.read_time_minutes} min read</span>
                    </div>
                </div>
            </a>
        </div>
        </motion.div>
    );
};

export default PostCard;
