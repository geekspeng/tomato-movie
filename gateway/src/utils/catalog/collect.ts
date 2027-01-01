import { getCatalogDb } from "@/utils/catalog/db";
import {
  classifyCatalogType,
  fetchMaccmsJson,
  normalizeTitle,
  parseEpisodes,
  parseYear,
} from "@/utils/catalog/parse";
import type { MaccmsDetailItem, MaccmsDetailResponse, MaccmsListResponse } from "@/utils/catalog/parse";
import { defaultGatewaySources, parseGatewaySources } from "@/utils/sources";
import type { GatewaySourceConfig } from "@/utils/sources";
import { runMatcher } from "@/utils/catalog/match";

export type CollectMode = "recent" | "increment" | "full";

export type CollectOptions = {
  sourcesInput: string;
  mode: CollectMode;
  pages?: number; // recent mode: pages per source (default 5)
  hours?: number; // increment mode: look-back window (default 24)
  match?: boolean; // run TMDB matcher afterwards (default true)
};

export type CollectSummary = {
  mode: CollectMode;
  sources: Array<{ id: string; collected: number; pages: number; errors: number }>;
  matched?: number;
};

const DETAIL_BATCH_SIZE = 80;

const upsertSql = `
  INSERT INTO vod (source_id, vod_id, name, norm_name, type, category, year, area, lang,
                   pic, content, director, actor, remarks, hits, score, episodes,
                   updated_at, collected_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(source_id, vod_id) DO UPDATE SET
    name = excluded.name,
    norm_name = excluded.norm_name,
    type = excluded.type,
    category = excluded.category,
    year = excluded.year,
    area = excluded.area,
    lang = excluded.lang,
    pic = excluded.pic,
    content = excluded.content,
    director = excluded.director,
    actor = excluded.actor,
    remarks = excluded.remarks,
    hits = excluded.hits,
    score = excluded.score,
    episodes = excluded.episodes,
    updated_at = excluded.updated_at,
    collected_at = excluded.collected_at
`;

export async function runCollect(options: CollectOptions): Promise<CollectSummary> {
  // fall back to the built-in default source (ffzy) when nothing is configured
  const sources = parseGatewaySources(options.sourcesInput || defaultGatewaySources);
  if (sources.length === 0) throw new Error("no gateway sources configured (GATEWAY_SOURCES)");

  const summary: CollectSummary = { mode: options.mode, sources: [] };
  for (const source of sources) {
    try {
      summary.sources.push(await collectSource(source, options));
      console.log(`[catalog] collected ${source.id}`);
    } catch (err) {
      console.error(`[catalog] source ${source.id} failed:`, err);
      summary.sources.push({ id: source.id, collected: 0, pages: 0, errors: 1 });
    }
  }

  if (options.match !== false) {
    try {
      const apiKey = useRuntimeConfig().tmdbApiKey || process.env.TMDB_READ_API_KEY || "";
      summary.matched = await runMatcher(apiKey, 200);
    } catch (err) {
      console.error("[catalog] matcher failed:", err);
    }
  }
  return summary;
}

async function collectSource(source: GatewaySourceConfig, options: CollectOptions) {
  const db = getCatalogDb();
  const base = source.baseUrl.endsWith("/") ? source.baseUrl : `${source.baseUrl}/`;

  // 1) page through the list endpoint, collecting vod ids
  const ids: Array<number | string> = [];
  const listMeta = new Map<string, MaccmsDetailItem>();
  let page = 1;
  let pageCount = 1;
  let errors = 0;
  const maxPages =
    options.mode === "full" ? Number.POSITIVE_INFINITY : options.mode === "recent" ? Math.max(1, options.pages ?? 5) : 100;

  while (page <= Math.min(pageCount, maxPages)) {
    const url = new URL(base);
    url.searchParams.set("ac", "list");
    url.searchParams.set("pg", String(page));
    if (options.mode === "increment") url.searchParams.set("h", String(options.hours ?? 24));

    const data = await fetchMaccmsJson<MaccmsListResponse>(url.toString());
    if (!data?.list?.length) break;
    if (typeof data.pagecount === "number" && data.pagecount > 0) pageCount = data.pagecount;

    for (const item of data.list) {
      const key = String(item.vod_id);
      if (listMeta.has(key)) continue;
      listMeta.set(key, item);
      ids.push(item.vod_id);
    }
    page += 1;
  }

  // 2) fetch details in batches and upsert
  let collected = 0;
  const now = Date.now();
  for (let start = 0; start < ids.length; start += DETAIL_BATCH_SIZE) {
    const batch = ids.slice(start, start + DETAIL_BATCH_SIZE);
    const url = new URL(base);
    url.searchParams.set("ac", "detail");
    url.searchParams.set("ids", batch.join(","));

    const detail = await fetchMaccmsJson<MaccmsDetailResponse>(url.toString());
    if (!detail?.list?.length) {
      errors += 1;
      continue;
    }
    for (const item of detail.list) {
      try {
        upsertVod(db, source.id, item, now);
        collected += 1;
      } catch (err) {
        errors += 1;
        console.error(`[catalog] upsert failed for ${source.id}#${item.vod_id}:`, err);
      }
    }
  }

  return { id: source.id, collected, pages: page - 1, errors };
}

function upsertVod(db: ReturnType<typeof getCatalogDb>, sourceId: string, item: MaccmsDetailItem, now: number) {
  const name = (item.vod_name ?? "").trim();
  if (!name) return;
  const category = (item.vod_class ?? item.type_name ?? "").trim();
  const stationTime = Number(item.vod_time ?? 0);
  const updatedAt = stationTime > 0 ? stationTime * 1000 : now;
  const episodeLines = parseEpisodes(item.vod_play_from, item.vod_play_url);
  const episodeCount = episodeLines.reduce((sum, line) => sum + line.eps.length, 0);

  db.prepare(upsertSql).run(
    sourceId,
    String(item.vod_id),
    name,
    normalizeTitle(name),
    classifyCatalogType({ category, remarks: item.vod_remarks, episodeCount }),
    category,
    parseYear(item.vod_year),
    (item.vod_area ?? "").trim() || null,
    (item.vod_lang ?? "").trim() || null,
    (item.vod_pic ?? "").trim() || null,
    (item.vod_content ?? "").trim() || null,
    (item.vod_director ?? "").trim() || null,
    (item.vod_actor ?? "").trim() || null,
    (item.vod_remarks ?? "").trim() || null,
    Number(item.vod_hits ?? 0) || 0,
    Number.parseFloat(item.vod_score ?? "0") || 0,
    JSON.stringify(episodeLines),
    updatedAt,
    now,
  );
}
