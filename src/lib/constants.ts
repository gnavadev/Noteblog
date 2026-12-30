export const ADMIN_USER_IDS = (import.meta.env.PUBLIC_ADMIN_USER_ID || '').split(',').filter(Boolean);

/** Exact version and checksum, so a changed file on the CDN can't run on this site. */
export const MATHJAX_URL = 'https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js';
export const MATHJAX_INTEGRITY =
    'sha384-KKWa9jJ1MZvssLeOoXG6FiOAZfAgmzsIIfw8BXwI9+kYm0lPCbC6yTQPBC00F1/L';

export const TOPIC_COLOR_PALETTE = [
    '#ff9500', '#ff2d55', '#007aff', '#5856d6',
    '#00b96b', '#af52de', '#ff3b30', '#ffcc00',
    '#00c7be', '#30b0c7', '#32ade6', '#5e5ce6',
    '#a2845e', '#8e8e93', '#5ac8fa', '#ff6a00'
] as const;
