import { getCatalogDb } from "@/utils/catalog/db";
import { HITS_EXPR } from "@/utils/catalog/queries";
import { categoryToType, normalizeTitle } from "@/utils/catalog/parse";
import type { CatalogEpisodeLine } from "@/utils/catalog/parse";

/**
 * Standard appleCMS `provide/vod` JSON compatibility layer.
 *
 * Lets TVBox-style clients (影视仓 / FongMi TV / MoonTV / LibreTV ...) consume
 * the whole catalog as a single maccms source:
 *   {"key":"tomato","name":"Tomato片库","type":0,"api":"https://gateway/provide/vod"}
 *
 * Supported params:
 *   ac=list   &pg=&t=&wd=&h=      paged lightweight index
 *   ac=detail &ids=1,2,3          full items incl. vod_play_url (by catalog ids)
 *   ac=detail &wd=&pg=&t=         search / browse with full items
 */

// stable numeric taxonomy for the `t` filter
const TYPE_BY_ID: Record<string, string> = { "1": "movie", "2": "show", "3": "anime", "4": "variety" };
const NAME_BY_TYPE: Record<string, string> = { movie: "电影", show: "剧集", anime: "动漫", variety: "综艺" };
const PAGE_SIZE = 20;

function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function formatTime(ts: number | null): string {
  if (!ts) return "";
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function stripHtml(input: string | null): string {
  return (input ?? "").replace(/<[^>]*>/g, "").trim();
}

function typeIdOf(type: string): number {
  const found = Object.entries(TYPE_BY_ID).find(([, value]) => value === type);
  return found ? Number(found[0]) : 1;
}

function parseEpisodesSafe(raw: string | null): CatalogEpisodeLine[] {
  try {
    return raw ? (JSON.parse(raw) as CatalogEpisodeLine[]) : [];
  } catch {
    return [];
  }
}

type VodRow = {
  id: number;
  name: string;
  type: string;
  category: string | null;
  year: number | null;
  area: string | null;
  lang: string | null;
  pic: string | null;
  poster: string | null;
  content: string | null;
  director: string | null;
  actor: string | null;
  remarks: string | null;
  hits: number | null;
  score: number | null;
  rating: number | null;
  episodes: string | null;
  updated_at: number | null;
};

const SELECT_COLUMNS = `id, name, type, category, year, area, lang, pic, poster, content, director, actor, remarks, ${HITS_EXPR} AS hits, score, rating, episodes, updated_at`;

function toListItem(row: VodRow) {
  return {
    vod_id: row.id,
    vod_name: row.name,
    vod_time: formatTime(row.updated_at),
    vod_remarks: row.remarks ?? "",
    vod_class: row.category ?? "",
    vod_pic: (row.poster && row.poster.length > 0 ? row.poster : row.pic) ?? "",
    vod_year: row.year ? String(row.year) : "",
    vod_area: row.area ?? "",
    vod_lang: row.lang ?? "",
    vod_score: (row.rating ?? row.score ?? 0).toFixed(1),
    vod_hits: row.hits ?? 0,
    type_id: typeIdOf(row.type),
    type_name: NAME_BY_TYPE[row.type] ?? "电影",
  };
}

function toDetailItem(row: VodRow) {
  const lines = parseEpisodesSafe(row.episodes);
  const playFrom = lines.map((line) => line.from || "m3u8").join("$$$");
  const playUrl = lines
    .map((line) => line.eps.map((ep) => `${ep.name}$${ep.url}`).join("#"))
    .join("$$$");
  const content = stripHtml(row.content);
  return {
    ...toListItem(row),
    vod_actor: row.actor ?? "",
    vod_director: row.director ?? "",
    vod_content: content,
    vod_blurb: content.slice(0, 200),
    vod_status: 1,
    vod_total: lines.reduce((sum, line) => Math.max(sum, line.eps.length), 0),
    vod_play_from: playFrom,
    vod_play_server: "no",
    vod_play_note: "",
    vod_play_url: playUrl,
  };
}

function envelope(page: number, total: number, list: unknown[]) {
  return {
    code: 1,
    msg: "数据列表",
    page,
    pagecount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    limit: PAGE_SIZE,
    total,
    list,
  };
}

export function provideList(params: { pg?: number; t?: string; wd?: string; h?: number }) {
  const db = getCatalogDb();
  const page = Math.max(1, params.pg ?? 1);
  const clauses: string[] = [];
  const args: unknown[] = [];

  const type = params.t ? TYPE_BY_ID[String(params.t)] : undefined;
  if (type) {
    clauses.push("type = ?");
    args.push(type);
  }
  if (params.wd) {
    clauses.push("(norm_name LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\')");
    const pattern = `%${escapeLike(params.wd)}%`;
    args.push(`%${escapeLike(normalizeTitle(params.wd))}%`, pattern);
  }
  if (params.h && params.h > 0) {
    clauses.push("updated_at >= ?");
    args.push(Date.now() - params.h * 3600 * 1000);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";

  const total = db.prepare(`SELECT COUNT(*) AS c FROM vod ${where}`).get(...args)?.c ?? 0;
  const rows = db
    .prepare(`SELECT ${SELECT_COLUMNS} FROM vod ${where} ORDER BY updated_at DESC LIMIT ? OFFSET ?`)
    .all(...args, PAGE_SIZE, (page - 1) * PAGE_SIZE);

  return envelope(page, Number(total), rows.map(toListItem));
}

export function provideDetail(params: { ids?: string; wd?: string; t?: string; pg?: number }) {
  const db = getCatalogDb();

  // by explicit catalog ids (what TVBox does before playing)
  if (params.ids) {
    const ids = params.ids
      .split(",")
      .map((id) => Number(id.trim()))
      .filter((id) => Number.isInteger(id) && id > 0);
    if (ids.length === 0) return envelope(1, 0, []);
    const placeholders = ids.map(() => "?").join(",");
    const rows = db.prepare(`SELECT ${SELECT_COLUMNS} FROM vod WHERE id IN (${placeholders})`).all(...ids);
    return envelope(1, rows.length, rows.map(toDetailItem));
  }

  // search or paged browse, with full items
  const page = Math.max(1, params.pg ?? 1);
  const clauses: string[] = [];
  const args: unknown[] = [];

  const type = params.t ? TYPE_BY_ID[String(params.t)] : undefined;
  if (type) {
    clauses.push("type = ?");
    args.push(type);
  }
  if (params.wd) {
    clauses.push("(norm_name LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\')");
    const pattern = `%${escapeLike(params.wd)}%`;
    args.push(`%${escapeLike(normalizeTitle(params.wd))}%`, pattern);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";

  const total = db.prepare(`SELECT COUNT(*) AS c FROM vod ${where}`).get(...args)?.c ?? 0;
  const rows = db
    .prepare(`SELECT ${SELECT_COLUMNS} FROM vod ${where} ORDER BY updated_at DESC LIMIT ? OFFSET ?`)
    .all(...args, PAGE_SIZE, (page - 1) * PAGE_SIZE);

  return envelope(page, Number(total), rows.map(toDetailItem));
}
