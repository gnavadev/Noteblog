import type { Post, Topic } from '../blog/types';

export interface MagazineGridProps {
    selectedPostId: string | null;
    onSelectPost: (id: string) => void;
    onNewPost: () => void;
    onEditPost: (id: string) => void;
    onDeletePost: (id: string) => void;
    isAdmin?: boolean;
    selectedTopic?: string | null;
    posts: Post[];
    topics: Topic[];
    loading: boolean;
    loadMoreContent: (ids: string[]) => Promise<void>;
}

/** Per-card entrance stagger step, in seconds. */
export const CARD_STAGGER = 0.06;

/*
 * The card entrance is a CSS keyframe animation (`.post-card-enter` in
 * global.css), and each card starts its own: there is no parent
 * `staggerChildren` orchestration. A parent stagger re-runs whenever new
 * children are appended (e.g. by infinite scroll), which snapped
 * already-visible cards back to hidden and faded them in a second time.
 *
 * Framer Motion is only used for the exit when a card is removed.
 */
export const cardExit = {
    opacity: 0,
    scale: 0.97,
    transition: { duration: 0.18, ease: 'easeIn' as const }
};
