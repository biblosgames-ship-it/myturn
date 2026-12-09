import { createClient } from '@supabase/supabase-js';

const rawUrl = ((import.meta as any).env.VITE_SUPABASE_URL || '').trim().replace(/^["']|["']$/g, '');
const rawKey = ((import.meta as any).env.VITE_SUPABASE_ANON_KEY || '').trim().replace(/^["']|["']$/g, '');

if (!rawUrl || !rawKey) {
  console.error("Missing Supabase Environment Variables. Check your .env file.");
}

/**
 * Resilient fetch wrapper that automatically retries transient mobile/browser
 * network errors (e.g. "Failed to fetch" / "Load failed" after switching apps or
 * when an idle HTTP/2 socket is closed by the OS).
 */
const resilientFetch: typeof fetch = async (input, init) => {
  const maxAttempts = 3;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fetch(input, init);
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || err || '').toLowerCase();
      const isTransientNetworkError =
        err?.name === 'TypeError' ||
        msg.includes('failed to fetch') ||
        msg.includes('load failed') ||
        msg.includes('networkerror') ||
        msg.includes('network request failed');

      if (!isTransientNetworkError || attempt === maxAttempts) {
        throw err;
      }

      // Exponential backoff (350ms, then 900ms)
      await new Promise((resolve) => setTimeout(resolve, attempt === 1 ? 350 : 900));
    }
  }

  throw lastError;
};

export const supabase = createClient(
  rawUrl || 'https://placeholder.supabase.co',
  rawKey || 'placeholder',
  {
    global: {
      fetch: resilientFetch
    }
  }
);
