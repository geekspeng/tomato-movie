import { fetchTmdbImage } from "@/utils/tmdbproxy";

/**
 * GET /api/tmdb-image/t/p/<size>/<file>   reverse proxy for image.tmdb.org
 *
 * Posters/backdrops for visitors that cannot reach image.tmdb.org (mainland
 * China). <img> tags make simple requests, so only CORS-safe headers are set
 * here (no token check by design). Responses are immutable -> long cache.
 */
export default defineEventHandler(async (event) => {
  if (isPreflightRequest(event)) {
    await handleCors(event, {});
    return;
  }
  setHeader(event, "access-control-allow-origin", "*");

  const path = (event.context.params?.path ?? "").replace(/^\/+/, "");
  if (!path || !path.startsWith("t/") || event.method !== "GET") {
    throw createError({ statusCode: 405, statusMessage: "only GET /api/tmdb-image/t/... is supported" });
  }

  const upstream = await fetchTmdbImage(path);
  setHeader(event, "content-type", upstream.headers.get("content-type") ?? "image/jpeg");
  setHeader(event, "cache-control", "public, max-age=604800, immutable");
  return sendStream(event, upstream.body);
});
