import type { Post, Topic } from '../blog/types';
export type { Post, Topic };

export interface ReaderPanelProps {
    selectedPostId: string | null;
    initialPost: Post | null;
    topics: Topic[];
    isExpanded: boolean;
    onToggleExpand: () => void;
    onClose: () => void;
    colorMode: 'light' | 'dark';
    isAdmin: boolean;
}
