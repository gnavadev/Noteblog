// Browser only. The `import.meta.env.SSR` checks keep Cherry and Mermaid out of
// the Cloudflare Worker, which has a size limit and never runs them.

// Track if plugins have been registered to avoid duplicate registration warnings
let pluginsRegistered = false;
let enginePluginsRegistered = false;
let CachedCherryClass: any = null;
let CachedCherryEngineClass: any = null;
let mermaidPromise: Promise<any> | null = null;

/**
 * Cherry's diagram plugin adds its own `style` right after "<svg ". Mermaid 13
 * already has one there with all the colors, and browsers ignore the second, so
 * diagrams turned black in the editor. With a line break instead of that space
 * the plugin leaves the drawing alone.
 */
function loadMermaid(): Promise<any> {
    mermaidPromise ??= import('mermaid').then(({ default: mermaid }: { default: any }) => {
        const render = mermaid.render.bind(mermaid);
        mermaid.render = async (id: string, text: string, container?: Element) => {
            const result = await render(id, text, container);
            return { ...result, svg: result.svg.replace('<svg ', '<svg\n') };
        };
        return mermaid;
    });
    return mermaidPromise;
}

/**
 * Register Cherry plugins async.
 * This should be called strictly when the Editor is about to mount.
 */
export async function getCherryWithPlugins(): Promise<any> {
    if (import.meta.env.SSR) return null;
    if (CachedCherryClass) {
        return CachedCherryClass;
    }

    try {
        const [
            { default: CherryClass },
            { default: CherryMermaidPlugin },
            { default: CherryTableEchartsPlugin },
            mermaid
        ] = await Promise.all([
            import('cherry-markdown/dist/cherry-markdown.core.esm.js'),
            import('cherry-markdown/dist/addons/cherry-code-block-mermaid-plugin.esm.js'),
            import('cherry-markdown/dist/addons/advance/cherry-table-echarts-plugin.esm.js'),
            loadMermaid()
        ]);

        if (!pluginsRegistered) {
            // The plugin still looks for `mermaidAPI`, which Mermaid 13 removed.
            CherryClass.usePlugin(CherryMermaidPlugin, { mermaid, mermaidAPI: mermaid });
            CherryClass.usePlugin(CherryTableEchartsPlugin);
            pluginsRegistered = true;
        }

        CachedCherryClass = CherryClass;
        return CherryClass;
    } catch (e) {
        console.error("Failed to lazily load Cherry plugins:", e);
        throw e;
    }
}

/**
 * Lazily fetches the lightweight Cherry Engine (no Editor DOM), its plugins, and dependencies.
 */
export async function getCherryEngineWithPlugins(): Promise<any> {
    if (import.meta.env.SSR) return null;
    if (CachedCherryEngineClass) {
        return CachedCherryEngineClass;
    }

    try {
        const [
            { default: CherryEngineClass },
            { default: CherryTableEchartsPlugin },
            mermaid
        ] = await Promise.all([
            import('cherry-markdown/dist/cherry-markdown.engine.core.esm.js'),
            // @ts-ignore - addons don't have types
            import('cherry-markdown/dist/addons/advance/cherry-table-echarts-plugin.esm.js'),
            loadMermaid()
        ]);

        if (typeof window !== 'undefined') {
            window.mermaid = mermaid;
        }

        CachedCherryEngineClass = {
            CherryEngineClass,
            CherryTableEchartsPlugin,
            mermaid
        };

        return CachedCherryEngineClass;
    } catch (e) {
        console.error("Failed to lazily load Cherry Engine plugins:", e);
        throw e;
    }
}
