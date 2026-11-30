/**
 * Must be imported before `prismjs`. Prism reads these flags from
 * `globalThis.Prism` while it initialises:
 *  - manual: never auto-highlight the document (there isn't one on the server)
 *  - disableWorkerMessageHandler: without a `document`, Prism assumes it is in
 *    a Web Worker and registers a global `message` listener, which we don't
 *    want inside a Cloudflare Worker.
 */
(globalThis as any).Prism = {
    ...((globalThis as any).Prism || {}),
    manual: true,
    disableWorkerMessageHandler: true,
};

export {};
