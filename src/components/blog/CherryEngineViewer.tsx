import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import 'cherry-markdown/dist/cherry-markdown.css';
import { cn } from '@/lib/utils';
import { proxyContentImages } from '@/lib/markdown-utils';
import { getCherryEngineWithPlugins } from '../cherry/cherryPlugins';
import { useCherryDependencies } from '../cherry/useCherryDependencies';

interface CherryEngineViewerProps {
    content: string;
    colorMode?: 'light' | 'dark' | 'auto';
    /** Fade the body in once it has rendered (used by the reader panel). */
    fadeIn?: boolean;
    /** Called once, before paint, in the commit that first shows the rendered markdown. */
    onRendered?: () => void;
}

/**
 * Whether the markdown uses anything that needs the external scripts
 * (MathJax for `$` math, ECharts for chart tables). Posts that don't can
 * render as soon as the engine is ready instead of waiting up to 2s for them.
 */
function needsExternalDeps(markdown: string): boolean {
    return /\$|:(bar|line|pie|radar|map|heatmap|scatter|gauge|funnel|sankey|tree|treemap|sunburst|graph|boxplot|candlestick|parallel)\b/i.test(markdown);
}

function escapeHtml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Reads the active color scheme from the document root or media query. */
function detectColorMode(): 'light' | 'dark' {
    const root = document.documentElement;
    if (root.classList.contains('dark') || root.getAttribute('data-theme') === 'dark') return 'dark';
    if (root.classList.contains('light') || root.getAttribute('data-theme') === 'light') return 'light';
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

const LOCALE_DATA = {
    maxValue: 'Max',
    minValue: 'Min',
    chartRenderError: 'Chart Error',
    saveAsImage: 'Save as Image',
    copy: 'Copy',
};

// Shim that satisfies `this.cherry.locale` lookups inside CherryEngine plugins.
const CHERRY_SHIM = {
    locale: LOCALE_DATA,
    locales: { en_US: LOCALE_DATA },
    options: { locale: LOCALE_DATA, locales: { en_US: LOCALE_DATA } },
};

/**
 * Recursively walks an object graph and patches any node that has a `cherry`
 * property whose `locale` is missing or is a string (the key, not the data).
 * This catches plugin instances nested arbitrarily deep inside the engine.
 */
function patchCherryLocale(root: any, visited = new WeakSet()): void {
    if (!root || typeof root !== 'object' || visited.has(root)) return;
    visited.add(root);

    if ('cherry' in root && root.cherry) {
        if (!root.cherry.locale || typeof root.cherry.locale === 'string') {
            root.cherry.locale = LOCALE_DATA;
            root.cherry.locales = { en_US: LOCALE_DATA };
        }
    }

    // Also patch direct locale reference (engine itself may be `this.cherry`)
    if ('locale' in root && typeof root.locale === 'string') {
        root.locale = LOCALE_DATA;
    }

    for (const key of Object.keys(root)) {
        try {
            const val = root[key];
            if (val && typeof val === 'object') patchCherryLocale(val, visited);
        } catch {
            // skip non-enumerable / accessor traps
        }
    }
}

const CherryEngineViewer: React.FC<CherryEngineViewerProps> = ({ content, colorMode = 'auto', fadeIn = false, onRendered }) => {
    const [html, setHtml] = useState<string>('');
    const [resolvedMode, setResolvedMode] = useState<'light' | 'dark'>(
        colorMode === 'auto' ? detectColorMode() : colorMode
    );

    // Keep resolvedMode in sync when colorMode prop changes
    useEffect(() => {
        if (colorMode !== 'auto') setResolvedMode(colorMode);
    }, [colorMode]);

    // Watch for theme changes on the document root (class or data-theme attribute)
    // so the Focus View's theme toggle button is reflected immediately.
    useEffect(() => {
        if (colorMode !== 'auto') return;

        const observer = new MutationObserver(() => {
            setResolvedMode(detectColorMode());
        });

        observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['class', 'data-theme'],
        });

        // Also watch the system preference in case no class/attr is used
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        const onMqChange = () => setResolvedMode(detectColorMode());
        mq.addEventListener('change', onMqChange);

        return () => {
            observer.disconnect();
            mq.removeEventListener('change', onMqChange);
        };
    }, [colorMode]);
    const engineRef = useRef<any>(null);
    const tableEchartsRef = useRef<any>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const { dependenciesLoaded, scriptsReady } = useCherryDependencies();

    useEffect(() => {
        let isCancelled = false;

        const initAndRender = async () => {
            // Reset engine when theme changes so codeBlockTheme re-initializes correctly,
            // or when the external scripts arrived after it was built without them.
            if (
                engineRef.current &&
                (engineRef.current.__resolvedMode !== resolvedMode ||
                    (scriptsReady && !engineRef.current.__scriptsReady))
            ) {
                engineRef.current = null;
            }

            if (!engineRef.current) {
                try {
                    const {
                        CherryEngineClass,
                        CherryTableEchartsPlugin,
                        mermaid
                    } = await getCherryEngineWithPlugins();

                    if (isCancelled) return;

                    engineRef.current = new CherryEngineClass({
                        locale: 'en_US',
                        locales: { en_US: LOCALE_DATA },
                        themeSettings: {
                            mainTheme: resolvedMode === 'dark' ? 'dark' : 'default',
                            codeBlockTheme: resolvedMode === 'dark' ? 'atom-one-dark' : 'github',
                        },
                        engine: {
                            syntax: {
                                codeBlock: {
                                    theme: 'twilight',
                                    wrap: true,
                                    lineNumber: false,
                                    // Only marks the diagrams: mermaid draws them after render
                                    // (below). The theme is in the markup so that switching it
                                    // changes the HTML and draws them again.
                                    customRenderer: {
                                        mermaid: {
                                            render: (source: string) =>
                                                `<div class="mermaid" data-theme="${resolvedMode}">${escapeHtml(source)}</div>`,
                                        },
                                    },
                                },
                                // The chart plugin throws when echarts hasn't loaded yet.
                                table: window.echarts
                                    ? {
                                        enableChart: true,
                                        chartRenderEngine: CherryTableEchartsPlugin,
                                        externals: ['echarts'],
                                    }
                                    : { enableChart: false },
                                fontEmphasis: { allowWhitespace: false },
                                strikethrough: { needWhitespace: false },
                                mathBlock: { engine: 'MathJax' },
                                inlineMath: { engine: 'MathJax' },
                                emoji: { useUnicode: true },
                            },
                        },
                        externals: {
                            echarts: window.echarts,
                        },
                        mermaid,
                    });

                    const engine = engineRef.current;

                    // Patch the engine instance itself — it IS `this.cherry` for many plugins.
                    // Tag the engine with current theme so we can detect mode changes above.
                    engine.__resolvedMode = resolvedMode;
                    engine.__scriptsReady = scriptsReady;

                    // IMPORTANT: set locale to the data object, not the key string, so that
                    // `this.cherry.locale.saveAsImage` resolves correctly.
                    engine.locale = LOCALE_DATA;
                    engine.locales = { en_US: LOCALE_DATA };
                    engine.cherry = CHERRY_SHIM;

                    if (engine.options) {
                        // Must be the data object here too — NOT the 'en_US' string.
                        engine.options.locale = LOCALE_DATA;
                        engine.options.locales = { en_US: LOCALE_DATA };
                        engine.options.cherry = CHERRY_SHIM;
                    }

                    // The engine looks for the page it renders into (math, front matter).
                    // Only the full editor sets that up, so point it at this viewer.
                    engine.$cherry.previewer = {
                        getDom: () => containerRef.current ?? document.createElement('div'),
                        isPreviewerHidden: () => false,
                    };

                    // Deep-patch any nested plugin instances that captured a cherry
                    // reference during construction before we could set locale above.
                    patchCherryLocale(engine);

                    // Standalone plugin instance for manual post-render ECharts triggers.
                    if (window.echarts) {
                        tableEchartsRef.current = new CherryTableEchartsPlugin({
                            echarts: window.echarts,
                            cherry: CHERRY_SHIM,
                        });
                    }
                } catch (e) {
                    console.error('Failed to init Cherry Engine:', e);
                }
            }

            if (engineRef.current && content) {
                try {
                    const markup = engineRef.current.makeHtml(proxyContentImages(content));
                    if (!isCancelled) setHtml(markup);
                } catch (e) {
                    console.error('Failed to render markdown:', e);
                    if (!isCancelled) setHtml('<p>Error rendering content</p>');
                }
            }
        };

        if (content && (dependenciesLoaded || !needsExternalDeps(content))) {
            initAndRender();
        }

        return () => {
            isCancelled = true;
        };
    }, [content, dependenciesLoaded, scriptsReady, resolvedMode]);

    // Notify before the browser paints, so a caller can swap out a placeholder
    // in the very same frame (no blank gap between the two).
    const renderedNotified = useRef(false);
    useLayoutEffect(() => {
        if (html && !renderedNotified.current) {
            renderedNotified.current = true;
            onRendered?.();
        }
    }, [html, onRendered]);

    // Post-render triggers: Mermaid, ECharts
    useEffect(() => {
        if (!html || !containerRef.current) return;

        const container = containerRef.current;

        // 1. Mermaid. Waits for the next frame: it measures text, which fails
        // while the viewer is still hidden behind the server-rendered copy.
        const mermaidFrame = requestAnimationFrame(async () => {
            const nodes = container.querySelectorAll('div.mermaid');
            if (!window.mermaid || !nodes.length) return;
            try {
                window.mermaid.initialize({
                    startOnLoad: false,
                    theme: resolvedMode === 'dark' ? 'dark' : 'default',
                    securityLevel: 'strict',
                });
                await window.mermaid.run({ nodes });
            } catch (err) {
                console.error('Mermaid render error:', err);
            }
        });

        // Helper: initialize a single chart element (used by post-render AND ResizeObserver)
        const initChartElement = (el: any, parentContainer: HTMLElement) => {
            try {
                const chartType = el.getAttribute('data-chart-type');
                const tableDataStr = el.getAttribute('data-table-data');
                const optionsStr = el.getAttribute('data-chart-options');

                if (!chartType || !tableDataStr) return false;
                if (el.offsetWidth <= 0 || el.offsetHeight <= 0) return false;

                const tableData = JSON.parse(tableDataStr);
                const chartOptions = optionsStr ? JSON.parse(optionsStr) : {};
                const plugin = tableEchartsRef.current;
                // @ts-ignore
                plugin.$buildEchartsThemeFromCss(parentContainer);
                // @ts-ignore
                const fullOptions = plugin.$generateChartOptions(chartType, tableData, chartOptions);
                // @ts-ignore
                plugin.createChart(el, fullOptions, chartType);
                el.setAttribute('data-processed', 'true');
                return true;
            } catch (err) {
                console.error('ECharts chart init error:', err);
                return false;
            }
        };

        // 2. ECharts – try immediately, then retry after a delay if echarts isn't ready yet
        const tryProcessCharts = () => {
            if (!window.echarts || !tableEchartsRef.current) return false;
            let allProcessed = true;
            container.querySelectorAll('.cherry-echarts-wrapper').forEach((chartContainer: any, idx: number) => {
                if (chartContainer.getAttribute('data-processed')) return;
                const existingInstance = window.echarts.getInstanceByDom(chartContainer);
                if (existingInstance) {
                    chartContainer.setAttribute('data-processed', 'true');
                    return;
                }
                const ok = initChartElement(chartContainer, container);
                if (!ok) allProcessed = false;
            });
            return allProcessed;
        };

        tryProcessCharts();

        // Retry after delays in case window.echarts loaded late or containers had zero dims
        const retryTimers = [
            setTimeout(() => tryProcessCharts(), 300),
            setTimeout(() => tryProcessCharts(), 800),
            setTimeout(() => tryProcessCharts(), 1500),
        ];

        return () => {
            cancelAnimationFrame(mermaidFrame);
            retryTimers.forEach(t => clearTimeout(t));
        };
    }, [html, resolvedMode]);

    useEffect(() => {
        if (!containerRef.current) return;
        const container = containerRef.current;

        // Helper: initialize a chart element inside the ResizeObserver
        const initChartInResize = (el: any, idx: number) => {
            try {
                const chartType = el.getAttribute('data-chart-type');
                const tableDataStr = el.getAttribute('data-table-data');
                const optionsStr = el.getAttribute('data-chart-options');

                if (!chartType || !tableDataStr || el.offsetWidth <= 0) return;

                const tableData = JSON.parse(tableDataStr);
                const chartOptions = optionsStr ? JSON.parse(optionsStr) : {};
                const plugin = tableEchartsRef.current;
                // @ts-ignore
                plugin.$buildEchartsThemeFromCss(container);
                // @ts-ignore
                const fullOptions = plugin.$generateChartOptions(chartType, tableData, chartOptions);
                // @ts-ignore
                plugin.createChart(el, fullOptions, chartType);
                el.setAttribute('data-processed', 'true');
            } catch (err) {
                console.error('ECharts re-init on resize error:', err);
            }
        };

        const ro = new ResizeObserver(() => {
            if (!window.echarts || !tableEchartsRef.current) return;
            container.querySelectorAll('.cherry-echarts-wrapper').forEach((el: any, idx: number) => {
                const instance = window.echarts.getInstanceByDom(el);

                if (instance && !instance.isDisposed()) {
                    instance.resize();
                } else {
                    // Either never initialized, or disposed during animation.
                    // (Re-)initialize from data attributes.
                    initChartInResize(el, idx);
                }
            });
        });

        ro.observe(container);
        return () => ro.disconnect();
    }, [html, resolvedMode]);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            if (tableEchartsRef.current && typeof tableEchartsRef.current.onDestroy === 'function') {
                tableEchartsRef.current.onDestroy();
            }
        };
    }, []);

    return (
        <div
            ref={containerRef}
            className={cn(
                'cherry-viewer-root',
                'cherry',
                'cherry-editor',
                resolvedMode === 'dark' ? 'theme__dark' : 'theme__default',
            )}
            style={{
                width: '100%',
                height: 'auto',
                display: 'block',
                background: 'transparent',
                border: 'none',
            }}
        >
            <div className="cherry-previewer" style={{ display: 'block', width: '100%', padding: 0 }}>
                <div
                    // Fade the body in once it has rendered. The class is only
                    // added once (html goes from '' to markup), so later updates
                    // such as a theme change don't replay it.
                    className={cn('cherry-markdown', fadeIn && html && 'reader-content-fade')}
                    style={{ width: '100%' }}
                    dangerouslySetInnerHTML={{ __html: html }}
                />
            </div>
        </div>
    );
};

export default CherryEngineViewer;