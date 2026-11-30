import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu } from "lucide-react";
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import MagazineGrid from '../MagazineGrid';
import PostItBoard from '../PostItBoard';
import ReaderPanel from '../ReaderPanel';
import LandingPage from './LandingPage';
import type { Post, Topic } from './types';

interface ContentAreaProps {
    isMobile: boolean;
    showPostIt: boolean;
    showLanding: boolean;
    adminAvatar: string | null;
    user: any;
    posts: Post[];
    topics: Topic[];
    selectedPostId: string | null;
    handleSelectPost: (id: string | null) => void;
    handleNewPost: () => void;
    handleEditPost: (id: string) => void;
    handleDeletePost: (id: string) => void;
    isAdmin: boolean;
    selectedTopic: string | null;
    loading: boolean;
    isReaderExpanded: boolean;
    setIsReaderExpanded: (value: boolean) => void;
    colorMode: 'light' | 'dark';
    loadMoreContent: (ids: string[]) => Promise<void>;
}

const ContentArea: React.FC<ContentAreaProps> = ({
    isMobile,
    showPostIt,
    showLanding,
    adminAvatar,
    user,
    posts,
    topics,
    selectedPostId,
    handleSelectPost,
    handleNewPost,
    handleEditPost,
    handleDeletePost,
    isAdmin,
    selectedTopic,
    loading,
    isReaderExpanded,
    setIsReaderExpanded,
    colorMode,
    loadMoreContent
}) => {
    const { openMobile } = useSidebar();
    const readerWidth = isReaderExpanded ? '100vw' : 'clamp(320px, 60vw, 800px)';

    return (
        <main
            className="flex-1 h-full min-h-0 overflow-x-hidden overflow-y-auto"
            id="grid-scroll-container"
        >
            {isMobile && !openMobile && (
                <div className="fixed top-6 left-6 z-[100]">
                    <SidebarTrigger className="h-12 w-12 rounded-full shadow-lg bg-background border-none flex items-center justify-center">
                        <Menu className="h-6 w-6" />
                    </SidebarTrigger>
                </div>
            )}

            {showLanding ? (
                <LandingPage onBrowsePosts={() => handleSelectPost(null)} avatarUrl={adminAvatar} />
            ) : showPostIt ? (
                <div className="h-full bg-card overflow-hidden border border-border shadow-xl">
                    <PostItBoard user={user} isAdmin={isAdmin} />
                </div>
            ) : (
                <MagazineGrid
                    selectedPostId={selectedPostId}
                    onSelectPost={handleSelectPost}
                    onNewPost={handleNewPost}
                    onEditPost={handleEditPost}
                    onDeletePost={handleDeletePost}
                    isAdmin={isAdmin}
                    selectedTopic={selectedTopic}
                    posts={posts}
                    topics={topics}
                    loading={loading}
                    loadMoreContent={loadMoreContent}
                />
            )}

            <AnimatePresence>
                {selectedPostId && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{
                                opacity: isReaderExpanded ? 0 : 1,
                                transition: { duration: 0.6, ease: [0.4, 0, 0.2, 1] }
                            }}
                            exit={{ opacity: 0 }}
                            onClick={() => handleSelectPost(null)}
                            className="fixed inset-0 bg-black/20 backdrop-blur-[4px] z-[190]"
                            style={{ pointerEvents: isReaderExpanded ? 'none' : 'auto' }}
                        />

                        <motion.div
                            // Start at the target width: without it the width animated up
                            // from the content's natural size while the panel slid in.
                            initial={{ x: '100%', width: readerWidth }}
                            animate={{ x: 0, width: readerWidth }}
                            exit={{ x: '100%' }}
                            transition={{
                                width: { duration: 0.7, ease: [0.4, 0, 0.2, 1] },
                                x: { type: 'spring', damping: 28, stiffness: 180 }
                            }}
                            // No `layout` here: width is animated explicitly, and layout
                            // projection on top of it scaled/distorted the content.
                            className={cn(
                                "fixed top-0 right-0 bottom-0 z-[200] bg-sidebar shadow-2xl overflow-hidden flex flex-col border-l border-border",
                                isReaderExpanded && "z-[5000]"
                            )}
                        >
                            <ReaderPanel
                                selectedPostId={selectedPostId}
                                initialPost={posts.find((p: Post) => p.id === selectedPostId) || null}
                                topics={topics}
                                isExpanded={isReaderExpanded}
                                onToggleExpand={() => setIsReaderExpanded(!isReaderExpanded)}
                                onClose={() => handleSelectPost(null)}
                                colorMode={colorMode}
                                isAdmin={isAdmin}
                            />
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </main>
    );
};

export default ContentArea;
