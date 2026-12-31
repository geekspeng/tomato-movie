import { getCatalogDb } from "@/utils/catalog/db";
import { HITS_EXPR } from "@/utils/catalog/queries";
import { pickEpisode } from "@/utils/catalog/parse";
import type { CatalogEpisodeLine } from "@/utils/catalog/parse";
import { defaultGatewaySources, parseGatewaySources } from "@/utils/sources";

export type LookupLine = { from: string; url: string };

export type LookupSource = {
  catalogId: number;
  sourceId: string;
  name: string;
  lines: LookupLine[];
};

/**
 * Reverse lookup by tmdbId: return every catalog entry matched to this TMDB
 * id, with the requested episode's direct m3u8 URL picked per play line.
 * Used by the web player for direct playback (skip scraping entirely).
 */
export function lookupTmdbStreams(
  tmdbId: string,
  type: "movie" | "show",
  episodeNumber?: number,
): { sources: LookupSource[] } {
  const db = getCatalogDb();
  const rows = db
    .prepare(`SELECT id, source_id, name, episodes, ${HITS_EXPR} AS hits FROM vod WHERE tmdb_id = ? ORDER BY hits DESC`)
    .all(String(tmdbId));

  // display names come from the configured gateway sources (or the built-in
  // defaults when none configured), falling back to the raw source id
  const nameById = new Map(
    parseGatewaySources(gatewaySourcesInputFallback() || defaultGatewaySources).map((s) => [s.id, s.name]),
  );

  const sources: LookupSource[] = [];
  for (const row of rows) {
    let lines: CatalogEpisodeLine[] = [];
    try {
      lines = row.episodes ? JSON.parse(row.episodes) : [];
    } catch {}

    const picked: LookupLine[] = [];
    for (const line of lines) {
      let ep = null;
      if (type === "movie") ep = line.eps[0] ?? null;
      else if (episodeNumber && episodeNumber > 0) ep = pickEpisode(line.eps, episodeNumber);
      if (ep) picked.push({ from: line.from, url: ep.url });
    }
    if (picked.length === 0) continue;

    const sourceId = row.source_id;
    sources.push({
      catalogId: row.id,
      sourceId,
      name: nameById.get(sourceId) ?? sourceId,
      lines: picked,
    });
  }

  return { sources };
}

// avoid importing the h3 event chain here; task/context-free helper
function gatewaySourcesInputFallback(): string {
  return useRuntimeConfig().gatewaySources || process.env.GATEWAY_SOURCES || "";
}
