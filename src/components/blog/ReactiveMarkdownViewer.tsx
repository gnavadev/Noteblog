import React from 'react';
import CherryEngineViewer from './CherryEngineViewer';

interface ReactiveMarkdownViewerProps {
    content: string;
    className?: string;
    /**
     * id of the server-rendered copy of this article. It stays visible until
     * Cherry has rendered, and is removed in the same frame Cherry's output
     * appears, so readers never see a blank gap or a layout jump.
     */
    ssrContentId?: string;
}

const ReactiveMarkdownViewer: React.FC<ReactiveMarkdownViewerProps> = ({ content, ssrContentId }) => {
    // While the server copy is showing, keep the (still empty) viewer out of
    // the layout: Cherry's CSS gives it a min-height, which pushed the rest of
    // the page down until the swap.
    const [ready, setReady] = React.useState(!ssrContentId);

    // Runs in a layout effect, so the removal and this state update are both
    // applied before the browser paints the new frame.
    const handleRendered = React.useCallback(() => {
        if (ssrContentId) document.getElementById(ssrContentId)?.remove();
        setReady(true);
    }, [ssrContentId]);

    return (
        <div style={ready ? undefined : { display: 'none' }}>
            <CherryEngineViewer
                content={content}
                onRendered={handleRendered}
            />
        </div>
    );
};

export default ReactiveMarkdownViewer;
