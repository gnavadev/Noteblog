import { createBrowserClient } from '@supabase/ssr';
import { navigatorLock, NavigatorLockAcquireTimeoutError, type LockFunc } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.PUBLIC_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Missing PUBLIC_SUPABASE_URL or PUBLIC_SUPABASE_ANON_KEY');
}

/**
 * Supabase's own lock, minus a false alarm. When its background login refresh
 * finds the lock taken (timeout 0), it throws inside the browser's lock
 * callback. Supabase handles that and retries later, but Firefox still prints
 * "Uncaught (in promise)" on every page. Throwing outside the callback doesn't.
 */
const quietLock: LockFunc = async (name, acquireTimeout, fn) => {
    if (acquireTimeout !== 0) return navigatorLock(name, acquireTimeout, fn);

    const run = await navigator.locks.request(name, { ifAvailable: true }, async (lock) => {
        if (!lock) return null;
        // Wait for it here, so the lock is held until the work is done
        const [result] = await Promise.allSettled([fn()]);
        return result;
    });

    if (!run) throw new NavigatorLockAcquireTimeoutError(`Lock "${name}" is in use`);
    if (run.status === 'rejected') throw run.reason;
    return run.value;
};

const hasLocks = typeof navigator !== 'undefined' && !!navigator.locks;

export const supabase = createBrowserClient(
    supabaseUrl,
    supabaseAnonKey,
    hasLocks ? { auth: { lock: quietLock } } : undefined
);
