import { getCatalogDb } from "@/utils/catalog/db";

/**
 * TMDB enrichment for catalog entries: resolve tmdbId / poster / rating.
 * Runs best-effort after collection; entries that fail get their
 * match_attempts incremented and are retried on later runs (max 3).
 */
export async function runMatcher(apiKey: string, limit = 200): Promise<number> {
  if (!apiKey) return 0;
  const db = getCatalogDb();

  const rows = db
    .prepare(
      `SELECT id, name, type, year FROM vod
       WHERE tmdb_id IS NULL AND match_attempts < 3
       ORDER BY collected_at DESC
       LIMIT ?`,
    )
    .all(limit);

  let matched = 0;
  for (const row of rows) {
    const result = await searchTmdb(apiKey, row.name, row.type, row.year);
    const now = Date.now();
    if (result) {
      db.prepare(
        `UPDATE vod SET tmdb_id = ?, tmdb_type = ?, poster = COALESCE(NULLIF(?, ''), pic), rating = ?, matched_at = ?, match_attempts = match_attempts + 1 WHERE id = ?`,
      ).run(result.tmdbId, result.tmdbType, result.poster, result.rating, now, row.id);
      matched += 1;
    } else {
      db.prepare(`UPDATE vod SET match_attempts = match_attempts + 1, matched_at = ? WHERE id = ?`).run(now, row.id);
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  return matched;
}

type TmdbSearchResult = { tmdbId: string; tmdbType: "movie" | "tv"; poster: string; rating: number };

async function searchTmdb(apiKey: string, name: string, type: string, year: number | null): Promise<TmdbSearchResult | null> {
  const isMovie = type === "movie";
  const query = new URLSearchParams({ query: name, language: "zh-CN" });
  if (year && year > 1900) {
    if (isMovie) query.set("year", String(year));
    else query.set("first_air_date_year", String(year));
  }

  // api.themoviedb.org is unreachable from some networks; api.tmdb.org usually
  // answers there. TMDB_API_BASE env wins when a custom mirror is configured.
  const customBase = process.env.TMDB_API_BASE || "";
  const bases = customBase ? [customBase] : ["https://api.themoviedb.org/3", "https://api.tmdb.org/3"];

  for (const base of bases) {
    try {
      const res = await fetch(`${base}/search/${isMovie ? "movie" : "tv"}?${query}`, {
        headers: { authorization: `Bearer ${apiKey}`, accept: "application/json" },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) continue;
      const data: { results?: Array<{ id: number; poster_path?: string | null; vote_average?: number; release_date?: string; first_air_date?: string }> } = await res.json();
      const results = data.results ?? [];
      if (results.length === 0) return null;

      // prefer a result whose date matches the station year, else take the first
      const yearPrefix = year && year > 1900 ? String(year) : null;
      const best =
        (yearPrefix
          ? results.find(
              (r) => (r.release_date ?? r.first_air_date ?? "").startsWith(yearPrefix),
            )
          : undefined) ?? results[0];

      return {
        tmdbId: String(best.id),
        tmdbType: isMovie ? "movie" : "tv",
        poster: best.poster_path ? `https://image.tmdb.org/t/p/w500${best.poster_path}` : "",
        rating: Number(best.vote_average ?? 0) || 0,
      };
    } catch {
      continue;
    }
  }
  return null;
}
