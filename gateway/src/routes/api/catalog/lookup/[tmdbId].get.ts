import { lookupTmdbStreams } from "@/utils/catalog/lookup";
import { setupGatewayRequest } from "@/utils/gateway";

/**
 * GET /api/catalog/lookup/:tmdbId?type=movie|show&episode=N
 *
 * Direct-play lookup: all catalog entries matched to a TMDB id, with the
 * requested episode's m3u8 URL per play line. Powers the player's
 * "catalog hit -> instant playback, scrape only as fallback" flow.
 */
export default defineEventHandler(async (event) => {
  if (!(await setupGatewayRequest(event))) return;

  const tmdbId = getRouterParam(event, "tmdbId");
  if (!tmdbId) throw createError({ statusCode: 400, statusMessage: "missing tmdbId" });

  const q = getQuery(event) as Record<string, unknown>;
  const first = (v: unknown) => (Array.isArray(v) ? v[0] : v);
  const type = first(q.type) === "movie" ? "movie" : "show";
  const episode = Number(first(q.episode)) || undefined;

  return lookupTmdbStreams(tmdbId, type, episode);
});
