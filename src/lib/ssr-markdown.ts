import { marked, Marked, type Tokens } from 'marked';
import './prism-setup';
import Prism from 'prismjs';
import { proxyContentImages, stripCherryFormatting } from './markdown-utils';

marked.use({ gfm: true, breaks: true });

/** Lightly strips Cherry-only markers so GFM still parses cleanly. */
function cleanCherryMarkdown(markdown: string): string {
    return stripCherryFormatting(markdown)
        // Remove common cherry block fences that confuse marked
        .replace(/^:::[^\n]*$/gm, '')
        .replace(/!!\s*(.*?)\s*!!/g, '$1');
}

function stripScripts(html: string): string {
    return html
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
        .replace(/\son\w+="[^"]*"/gi, '')
        .replace(/\son\w+='[^']*'/gi, '');
}

function plainTextFallback(markdown: string): string {
    const escaped = markdown
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    return `<pre class="whitespace-pre-wrap font-sans">${escaped}</pre>`;
}

/**
 * Convert markdown to HTML for SSR crawler fallback (Workers-safe).
 * Not a full Cherry renderer — readers get CherryEngine on the client.
 */
export function markdownToHtml(markdown: string | null | undefined): string {
    if (!markdown?.trim()) return '';

    try {
        const raw = marked.parse(cleanCherryMarkdown(markdown), { async: false }) as string;
        return stripScripts(raw);
    } catch {
        // Fallback: plain text so agents still see something
        return plainTextFallback(markdown);
    }
}

// ─────────────────────────────────────────────────────────────────────────
// Cherry-shaped SSR output
//
// The focus page shows this server HTML first and swaps in CherryEngine's
// client render once it's ready. To make that swap invisible, the markup
// mirrors what CherryEngine produces: the same wrappers and classes (so
// cherry-markdown.css styles it identically), the same Prism token spans in
// code blocks, and Cherry's own `:::` panel/alignment blocks and `!!` colors.
// Exotic Cherry syntax (math, mermaid, charts...) is still only rendered by
// CherryEngine itself.
// ─────────────────────────────────────────────────────────────────────────

function escapeAttr(value: string): string {
    return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** Heading id, matching Cherry's for plain-text headings ("Heading Two" -> "heading-two"). */
function headingSlug(html: string): string {
    return html
        .replace(/<[^>]+>/g, '')
        .replace(/&[a-z0-9#]+;/gi, '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '-');
}

/** Cherry's `::: type` names, see CherryEngine's Panel hook ($getTargetType). */
const PANEL_TYPES: Record<string, string> = {
    primary: 'primary', p: 'primary',
    info: 'info', i: 'info',
    warning: 'warning', w: 'warning',
    danger: 'danger', d: 'danger',
    success: 'success', s: 'success',
    right: 'right', r: 'right',
    center: 'center', c: 'center',
    left: 'left', l: 'left',
    justify: 'justify', j: 'justify',
};
const ALIGN_TYPES = new Set(['left', 'right', 'center', 'justify']);

interface CherryPanelToken extends Tokens.Generic {
    panelType: string;
    titleTokens: Tokens.Generic[];
    hasTitle: boolean;
}

interface CherryColorToken extends Tokens.Generic {
    property: 'color' | 'background-color';
    color: string;
}

const cherryMarked = new Marked({
    gfm: true,
    breaks: true,
    extensions: [
        {
            // ::: type [title]\n body \n:::   (panels and text alignment)
            name: 'cherryPanel',
            level: 'block',
            start(src: string) {
                const m = /(^|\n)[^\S\n]*:::[^:]/.exec(src);
                return m ? m.index + m[1].length : undefined;
            },
            tokenizer(src: string) {
                const m = /^[^\S\n]*:::([^:][^\n]+?)\s*\n([\w\W]*?)\n[ \t]*:::[ \t]*(?=\n|$)/.exec(src);
                if (!m) return undefined;
                const info = m[1].trim();
                const title = /\s/.test(info) ? info.replace(/[^\s]+\s/, '') : '';
                return {
                    type: 'cherryPanel',
                    raw: m[0],
                    panelType: PANEL_TYPES[info.split(/\s/)[0].toLowerCase()] ?? 'primary',
                    hasTitle: !!title,
                    titleTokens: this.lexer.inlineTokens(title),
                    tokens: this.lexer.blockTokens(m[2]),
                } as CherryPanelToken;
            },
            renderer(token) {
                const t = token as CherryPanelToken;
                const isAlign = ALIGN_TYPES.has(t.panelType);
                const cls = isAlign
                    ? `cherry-text-align cherry-text-align__${t.panelType}`
                    : `cherry-panel cherry-panel__${t.panelType}`;
                const style = isAlign ? ` style="text-align:${t.panelType};"` : '';
                const titleCls = t.hasTitle ? 'cherry-panel--title cherry-panel--title__not-empty' : 'cherry-panel--title';
                return (
                    `<div class="${cls}"${style}>` +
                    `<div class="${titleCls}">${this.parser.parseInline(t.titleTokens)}</div>` +
                    `<div class="cherry-panel--body">${this.parser.parse(t.tokens ?? [])}</div>` +
                    `</div>\n`
                );
            },
        },
        {
            // !!#color text!!  and  !!!#color text!!!  (text / background color)
            name: 'cherryColor',
            level: 'inline',
            start(src: string) {
                const i = src.indexOf('!!');
                return i < 0 ? undefined : i;
            },
            tokenizer(src: string) {
                const bg = /^!!!(#[0-9a-zA-Z]{3,6}|[a-z]{3,10})\s([\w\W]+?)!!!/.exec(src);
                const fg = bg ? null : /^!!(#[0-9a-zA-Z]{3,6}|[a-z]{3,20})\s([\w\W]+?)!!/.exec(src);
                const m = bg ?? fg;
                if (!m) return undefined;
                return {
                    type: 'cherryColor',
                    raw: m[0],
                    property: bg ? 'background-color' : 'color',
                    color: m[1],
                    tokens: this.lexer.inlineTokens(m[2]),
                } as CherryColorToken;
            },
            renderer(token) {
                const t = token as CherryColorToken;
                return `<span style="${t.property}:${escapeAttr(t.color)}">${this.parser.parseInline(t.tokens ?? [])}</span>`;
            },
        },
    ],
    renderer: {
        heading({ tokens, depth }: Tokens.Heading) {
            const inner = this.parser.parseInline(tokens);
            const id = escapeAttr(headingSlug(inner));
            return `<h${depth} id="${id}"><a class="anchor" href="#${id}"></a>${inner}</h${depth}>\n`;
        },
        code({ text, lang }: Tokens.Code) {
            // Cherry's engine bundles Prism's default grammars only, and renders
            // anything else (or no language) with the JavaScript grammar.
            const requested = (lang || '').trim().split(/\s+/)[0];
            const language = requested && Prism.languages[requested] ? requested : 'javascript';
            const highlighted = Prism.highlight(text, Prism.languages[language], language);
            const langAttr = escapeAttr(language);
            return (
                `<div data-type="codeBlock" data-lang="${langAttr}" style="position:relative" class="cherry-code-expand">` +
                `<pre class="language-${langAttr}"><code class="language-${langAttr}">${highlighted}\n</code></pre>` +
                `</div>\n`
            );
        },
    },
});

/** Add Cherry's list and table wrappers/classes to marked's output. */
function addCherryClasses(html: string): string {
    return html
        .replace(/<ul>/g, '<ul class="cherry-list__default">')
        .replace(/<ol>/g, '<ol start="1" class="cherry-list__default">')
        .replace(/<ol start="(\d+)">/g, '<ol start="$1" class="cherry-list__default">')
        .replace(/<li>/g, '<li class="cherry-list-item">')
        .replace(/<table>/g, '<div class="cherry-table-container"><table class="cherry-table">')
        .replace(/<\/table>/g, '</table></div>');
}

/**
 * Markdown to HTML shaped like CherryEngine's output (see above), for the
 * focus page's first paint. Workers-safe: no DOM required.
 */
export function markdownToCherryHtml(markdown: string | null | undefined): string {
    if (!markdown?.trim()) return '';

    try {
        // Not cleanCherryMarkdown(): that is meant for excerpts and collapses
        // blank lines, which would merge paragraphs here.
        const raw = cherryMarked.parse(proxyContentImages(markdown), { async: false }) as string;
        return addCherryClasses(stripScripts(raw));
    } catch {
        return plainTextFallback(markdown);
    }
}
