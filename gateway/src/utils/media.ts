import type { ScrapeMedia } from '@tomato-movie/providers';

function firstQueryValue(input: unknown): string | undefined {
  if (Array.isArray(input)) return typeof input[0] === 'string' ? input[0] : undefined;
  return typeof input === 'string' ? input : undefined;
}

/**
 * Rebuild a ScrapeMedia from the query parameters the frontend appends,
 * see scrapeMediaToQueryMedia() in web/src/backend/helpers/providerApi.ts.
 */
export function mediaFromQuery(query: Record<string, unknown>): ScrapeMedia {
  const type = firstQueryValue(query.type);
  const title = firstQueryValue(query.title) ?? '';
  const releaseYear = Number(firstQueryValue(query.releaseYear) ?? 0);
  const tmdbId = firstQueryValue(query.tmdbId) ?? '';
  const imdbId = firstQueryValue(query.imdbId);

  if (type === 'movie') {
    return {
      type: 'movie',
      title,
      releaseYear,
      tmdbId,
      imdbId,
    };
  }
  if (type === 'show') {
    return {
      type: 'show',
      title,
      releaseYear,
      tmdbId,
      imdbId,
      episode: {
        number: Number(firstQueryValue(query.episodeNumber) ?? 0),
        tmdbId: firstQueryValue(query.episodeTmdbId) ?? '',
      },
      season: {
        number: Number(firstQueryValue(query.seasonNumber) ?? 0),
        tmdbId: firstQueryValue(query.seasonTmdbId) ?? '',
      },
    };
  }
  throw new Error(`invalid media type: ${type}`);
}
