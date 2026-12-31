import { fetchTmdbApi } from "@/utils/tmdbproxy";
import { setupGatewayRequest } from "@/utils/gateway";

/**
 * GET /api/tmdb/<path>   (path relative to the TMDB /3 root)
 *
 * Server-side TMDB API proxy for visitors that cannot reach api.tmdb.org
 * directly (mainland China). Injects the server-side TMDB_READ_API_KEY,
 * caches GET responses for 5 minutes, answers with CORS headers.
 */
export default defineEventHandler(async (event) => {
  if (!(await setupGatewayRequest(event))) return;

  const path = (event.context.params?.path ?? "").replace(/^\/+/, "");
  if (!path || event.method !== "GET") {
    throw createError({ statusCode: 405, statusMessage: "only GET /api/tmdb/<path> is supported" });
  }

  const query = getQuery(event) as Record<string, unknown>;
  const clientAuth = event.headers.get("authorization");

  const { status, body } = await fetchTmdbApi(path, query, clientAuth);
  setHeader(event, "content-type", "application/json");
  setHeader(event, "cache-control", "private, max-age=60");
  setResponseStatus(event, status);
  return body;
});
