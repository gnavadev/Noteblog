import { useState, useEffect } from 'react';

declare global {
    interface Window {
        echarts: any;
        katex: any;
        MathJax: any;
        mermaid: any;
    }
}

const pendingScripts = new Map<string, Promise<void>>();

/** Loads a script once, however many components ask for it at the same time. */
function loadScript(src: string, globalKey: string): Promise<void> {
    if ((window as any)[globalKey]) return Promise.resolve();

    let pending = pendingScripts.get(src);
    if (!pending) {
        pending = new Promise((resolve) => {
            const script = document.createElement('script');
            script.src = src;
            script.async = true;
            script.onload = () => resolve();
            script.onerror = () => {
                console.warn(`Failed to load ${src}, continuing...`);
                pendingScripts.delete(src); // allow a later retry
                resolve(); // Resolve anyway to not block editor
            };
            document.head.appendChild(script);
        });
        pendingScripts.set(src, pending);
    }
    return pending;
}

/**
 * Custom hook to load Cherry Markdown external dependencies (ECharts, MathJax)
 * with a safety timeout to prevent blocking if scripts fail to load.
 *
 * - `dependenciesLoaded`: stop waiting (scripts are ready, or 2 seconds passed)
 * - `scriptsReady`: loading really finished, possibly after that timeout
 */
export function useCherryDependencies() {
    const [dependenciesLoaded, setDependenciesLoaded] = useState(false);
    const [scriptsReady, setScriptsReady] = useState(false);

    useEffect(() => {
        let cancelled = false;
        const timeout = setTimeout(() => setDependenciesLoaded(true), 2000);

        Promise.all([
            loadScript('/libs/echarts.min.js', 'echarts'),
            loadScript('https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-svg.js', 'MathJax'),
        ]).then(() => {
            if (cancelled) return;
            clearTimeout(timeout);
            setDependenciesLoaded(true);
            setScriptsReady(true);
        });

        return () => {
            cancelled = true;
            clearTimeout(timeout);
        };
    }, []);

    return { dependenciesLoaded, scriptsReady };
}

export default useCherryDependencies;
