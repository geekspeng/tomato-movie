import { getCatalogDb } from "@/utils/catalog/db";

/**
 * Play-stat write-back: web clients report a catalog hit being played, we bump
 * `local_hits`. It is kept as a separate column from the station-provided
 * `hits` (which the daily collect overwrites) so local popularity survives
 * re-collection; queries/provide/lookup rank and display the sum of both.
 *
 * Returns the number of catalog rows bumped (0 = tmdb id not in the catalog).
 */
export function reportCatalogPlay(tmdbId: string): number {
  const db = getCatalogDb();
  const result = db.prepare(`UPDATE vod SET local_hits = local_hits + 1 WHERE tmdb_id = ?`).run(String(tmdbId));
  return Number(result.changes);
}
