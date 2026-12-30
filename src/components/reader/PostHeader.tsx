import React from 'react';
import { Share2, Maximize2, Minimize2, X, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useToast } from "@/hooks/use-toast";
import type { Post } from './types';
import { getOptimizedImageUrl } from '@/lib/auth-utils';

interface PostHeaderProps {
    post: Post;
    isExpanded: boolean;
    onToggleExpand: () => void;
    onClose: () => void;
}

const PostHeader: React.FC<PostHeaderProps> = ({
    post,
    isExpanded,
    onToggleExpand,
    onClose
}) => {
    const { toast } = useToast();
    const cover = getOptimizedImageUrl(post.featured_image, 1400);

    const handleShare = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            toast({
                title: "Link copied!",
                description: "The post URL has been copied to your clipboard.",
            });
        } catch (err) {
            toast({
                title: "Failed to copy",
                description: "Could not copy link to clipboard.",
                variant: "destructive"
            });
        }
    };

    return (
        // Fade only (CSS, see .reader-content-fade): this element contains the
        // `position: fixed` action buttons, which a transform would drag along.
        <div
            className={cn(
                "reader-content-fade relative flex items-end p-8 transition-[height] duration-700 ease-in-out",
                isExpanded ? "h-[45vh]" : "h-[25vh]"
            )}
            style={{
                background: `linear-gradient(rgba(0,0,0,0.1), rgba(0,0,0,0.6))${cover ? `, url(${cover}) center/cover no-repeat` : ''}`,
            }}
        >
            <div className="fixed top-6 right-6 z-50 flex items-center gap-3">
                <Button
                    size="icon"
                    variant="ghost"
                    className="rounded-full bg-black/20 hover:bg-black/40 backdrop-blur-md text-white border-none h-10 w-10 transition-colors"
                    onClick={handleShare}
                >
                    <Share2 className="h-4 w-4" />
                </Button>

                {/* Mobile: Focus View Button (New Tab) — full load, not ClientRouter */}
                <Button
                    size="icon"
                    variant="ghost"
                    className="rounded-full bg-black/20 hover:bg-black/40 backdrop-blur-md text-white border-none h-10 w-10 transition-colors flex sm:hidden"
                    asChild
                >
                    <a
                        href={`/post/${post.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-astro-reload
                        title="Open dedicated focus page in new tab"
                    >
                        <ExternalLink className="h-4 w-4" />
                    </a>
                </Button>

                {/* Desktop: Minimize/Maximize Toggle */}
                <Button
                    size="icon"
                    variant="ghost"
                    className="rounded-full bg-black/20 hover:bg-black/40 backdrop-blur-md text-white border-none h-10 w-10 transition-colors hidden sm:flex"
                    onClick={onToggleExpand}
                >
                    {isExpanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </Button>

                <Button
                    size="icon"
                    variant="ghost"
                    className="rounded-full bg-black/20 hover:bg-black/40 backdrop-blur-md text-white border-none h-10 w-10 transition-colors"
                    onClick={onClose}
                >
                    <X className="h-4 w-4" />
                </Button>
            </div>
        </div>
    );
};

export default PostHeader;
