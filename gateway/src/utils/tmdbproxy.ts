/**
 * TMDB proxy helpers: the gateway server can reach api.tmdb.org /
 * image.tmdb.org even when visitors (mainland China) cannot, so the web app
 * routes TMDB traffic through the gateway.
 */

const TMDB_API_BASES = ["https://api.tmdb.org/3", "https://api.themoviedb.org/3"];
const TMDB_IMAGE_BASE = "https://image.tmdb.org";

export function resolveTmdbApiKey(): string {
  return useRuntimeConfig().tmdbApiKey || process.env.TMDB_READ_API_KEY || "";
}

type CacheEntry = { status: number; body: string; at: number };
const responseCache = new Map<string, CacheEntry>();
const CACHE_TTL = 5 * 60 * 1000;
const CACHE_MAX = 400;

function cacheGet(key: string): CacheEntry | null {
  const hit = responseCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL) {
    responseCache.delete(key);
    return null;
  }
  return hit;
}

function cacheSet(key: string, entry: CacheEntry) {
  if (responseCache.size >= CACHE_MAX) {
    const oldest = responseCache.keys().next().value;
    if (oldest) responseCache.delete(oldest);
  }
  responseCache.set(key, entry);
}

/** GET a TMDB API path (relative to /3), trying api.tmdb.org then api.themoviedb.org. */
export async function fetchTmdbApi(path: string, query: Record<string, unknown>, clientAuth?: string | null) {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (typeof v === "string") search.set(k, v);
  }
  const qs = search.toString();
  const cacheKey = `${path}?${qs}`;
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  const apiKey = resolveTmdbApiKey();
  const auth = apiKey ? `Bearer ${apiKey}` : clientAuth || "";
  let lastError = "no upstream attempt";

  for (const base of TMDB_API_BASES) {
    try {
      const res = await fetch(`${base}/${path}${qs ? `?${qs}` : ""}`, {
        headers: { accept: "application/json", ...(auth ? { Authorization: auth } : {}) },
        signal: AbortSignal.timeout(12000),
      });
      const body = await res.text();
      if (!res.ok) {
        // real TMDB responses (404 invalid id, 401 invalid key) pass through as-is
        cacheSet(cacheKey, { status: res.status, body, at: Date.now() });
        return { status: res.status, body };
      }
      cacheSet(cacheKey, { status: res.status, body, at: Date.now() });
      return { status: res.status, body };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  throw createError({ statusCode: 502, statusMessage: `tmdb upstream failed: ${lastError}` });
}

/** GET a TMDB image path like "t/p/w500/xxx.jpg" from the image CDN. */
export async function fetchTmdbImage(path: string): Promise<Response> {
  const res = await fetch(`${TMDB_IMAGE_BASE}/${path}`, { signal: AbortSignal.timeout(15000) });
  if (!res.ok || !res.body) {
    throw createError({ statusCode: res.status === 404 ? 404 : 502, statusMessage: `tmdb image failed (${res.status})` });
  }
  return res;
}
