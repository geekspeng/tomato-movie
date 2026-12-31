import { getCatalogDb } from "@/utils/catalog/db";
import { normalizeTitle } from "@/utils/catalog/parse";
import type { CatalogEpisodeLine } from "@/utils/catalog/parse";

export type CatalogListParams = {
  type?: string; // movie | show | anime | variety
  cat?: string; // raw station category, fuzzy match
  year?: number;
  area?: string;
  lang?: string;
  sort?: "time" | "score" | "hits";
  page?: number;
  size?: number;
};

export type CatalogListItem = {
  id: number;
  sourceId: string;
  name: string;
  type: string;
  category: string | null;
  year: number | null;
  area: string | null;
  lang: string | null;
  remarks: string | null;
  poster: string | null;
  rating: number | null;
  score: number | null;
  hits: number | null;
  updatedAt: number | null;
  tmdbId: string | null;
  tmdbType: string | null;
};

/**
 * Combined popularity: station-provided `hits` (overwritten on every collect)
 * + local play write-backs (`local_hits`, never touched by collect).
 */
export const HITS_EXPR = "COALESCE(hits, 0) + COALESCE(local_hits, 0)";

const SORTS: Record<string, string> = {
  time: "updated_at DESC",
  score: "COALESCE(rating, score) DESC",
  hits: `${HITS_EXPR} DESC`,
};

const LIST_COLUMNS = `id, source_id, name, type, category, year, area, lang, remarks,
  CASE WHEN COALESCE(poster, '') != '' THEN poster ELSE pic END AS poster,
  rating, score, ${HITS_EXPR} AS hits, updated_at, tmdb_id, tmdb_type`;

function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function mapListItem(row: any): CatalogListItem {
  return {
    id: row.id,
    sourceId: row.source_id,
    name: row.name,
    type: row.type,
    category: row.category,
    year: row.year,
    area: row.area,
    lang: row.lang,
    remarks: row.remarks,
    poster: row.poster,
    rating: row.rating,
    score: row.score,
    hits: row.hits,
    updatedAt: row.updated_at,
    tmdbId: row.tmdb_id,
    tmdbType: row.tmdb_type,
  };
}

function buildFilters(params: CatalogListParams): { where: string; args: unknown[] } {
  const clauses: string[] = [];
  const args: unknown[] = [];

  if (params.type) {
    clauses.push("type = ?");
    args.push(params.type);
  }
  if (params.cat) {
    clauses.push("(category LIKE ? ESCAPE '\\' OR type = ?)");
    args.push(`%${escapeLike(params.cat)}%`, params.cat);
  }
  if (params.year && params.year > 1900) {
    clauses.push("year = ?");
    args.push(params.year);
  }
  if (params.area) {
    clauses.push("area LIKE ? ESCAPE '\\'");
    args.push(`%${escapeLike(params.area)}%`);
  }
  if (params.lang) {
    clauses.push("lang LIKE ? ESCAPE '\\'");
    args.push(`%${escapeLike(params.lang)}%`);
  }

  return { where: clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "", args };
}

export function listCatalog(params: CatalogListParams) {
  const db = getCatalogDb();
  const page = Math.max(1, params.page ?? 1);
  const size = Math.min(50, Math.max(1, params.size ?? 24));
  const { where, args } = buildFilters(params);
  const orderBy = SORTS[params.sort ?? "time"] ?? SORTS.time;

  const total = db.prepare(`SELECT COUNT(*) AS c FROM vod ${where}`).get(...args)?.c ?? 0;
  const rows = db
    .prepare(`SELECT ${LIST_COLUMNS} FROM vod ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
    .all(...args, size, (page - 1) * size);

  return { total, page, size, list: rows.map(mapListItem) };
}

export function searchCatalog(query: string, page?: number, size?: number) {
  const db = getCatalogDb();
  const normalized = normalizeTitle(query);
  if (!normalized) return { total: 0, page: 1, size: size ?? 24, list: [] as CatalogListItem[] };

  const p = Math.max(1, page ?? 1);
  const s = Math.min(50, Math.max(1, size ?? 24));
  const pattern = `%${escapeLike(normalized)}%`;
  const where = `WHERE norm_name LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\'`;

  const total = db.prepare(`SELECT COUNT(*) AS c FROM vod ${where}`).get(pattern, `%${escapeLike(query)}%`)?.c ?? 0;
  const rows = db
    .prepare(
      `SELECT ${LIST_COLUMNS} FROM vod ${where}
       ORDER BY (norm_name = ?) DESC, ${HITS_EXPR} DESC LIMIT ? OFFSET ?`,
    )
    .all(pattern, `%${escapeLike(query)}%`, normalized, s, (p - 1) * s);

  return { total, page: p, size: s, list: rows.map(mapListItem) };
}

export function catalogDetail(id: number) {
  const db = getCatalogDb();
  const row = db.prepare(`SELECT * FROM vod WHERE id = ?`).get(id);
  if (!row) return null;

  let episodes: CatalogEpisodeLine[] = [];
  try {
    episodes = row.episodes ? JSON.parse(row.episodes) : [];
  } catch {}

  return { ...mapListItem(row), content: row.content, director: row.director, actor: row.actor, episodes };
}

export function catalogHome(recentSize = 24, hotSize = 10) {
  const db = getCatalogDb();
  const recent = db
    .prepare(`SELECT ${LIST_COLUMNS} FROM vod ORDER BY updated_at DESC LIMIT ?`)
    .all(recentSize);
  const hot = db
    .prepare(`SELECT ${LIST_COLUMNS} FROM vod ORDER BY ${HITS_EXPR} DESC LIMIT ?`)
    .all(hotSize);
  // 今日更新数：以服务器本地时区当天零点为界（部署机为国内时区，与 vidhub 类站点口径一致）
  const todayStart = new Date().setHours(0, 0, 0, 0);
  const todayCount =
    db.prepare(`SELECT COUNT(*) AS c FROM vod WHERE updated_at >= ?`).get(todayStart)?.c ?? 0;
  return { recent: recent.map(mapListItem), hot: hot.map(mapListItem), todayCount };
}

export function catalogRank(range: "week" | "month" | "all" = "week", size = 20, type?: string) {
  const db = getCatalogDb();
  const windows: Record<string, number> = { week: 7, month: 30, all: 0 };
  const days = windows[range] ?? 7;
  const clauses: string[] = [];
  const args: unknown[] = [];
  if (days > 0) {
    clauses.push("updated_at >= ?");
    args.push(Date.now() - days * 24 * 3600 * 1000);
  }
  if (type) {
    clauses.push("type = ?");
    args.push(type);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = db
    .prepare(`SELECT ${LIST_COLUMNS} FROM vod ${where} ORDER BY ${HITS_EXPR} DESC LIMIT ?`)
    .all(...args, size);
  return { range, list: rows.map(mapListItem) };
}
