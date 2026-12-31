import type { ScrapeMedia } from "@tomato-movie/providers";

import { mwFetch } from "@/backend/helpers/fetch";
import { conf } from "@/setup/config";
import { getProviderApiUrls } from "@/utils/proxyUrls";
import { MediaItem } from "@/utils/mediaTypes";

export type CatalogType = "movie" | "show" | "anime" | "variety";

export interface CatalogListItem {
  id: number;
  sourceId: string;
  name: string;
  type: CatalogType;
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
}

export interface CatalogListResult {
  total: number;
  page: number;
  size: number;
  list: CatalogListItem[];
}

export interface CatalogDetail extends CatalogListItem {
  content: string | null;
  director: string | null;
  actor: string | null;
  episodes: Array<{ from: string; eps: Array<{ name: string; url: string }> }>;
}

/**
 * 片库网关地址：优先 VITE_CATALOG_URL，回落到 provider API（网关）地址。
 * 未配置时片库功能整体隐藏。
 */
export function getCatalogUrl(): string | null {
  const configured = conf().CATALOG_URL;
  if (configured) return configured.replace(/\/+$/, "");
  const providerApi = getProviderApiUrls()[0];
  return providerApi ? providerApi.replace(/\/+$/, "") : null;
}

/**
 * TMDB 图片地址代理：国内访问不了 image.tmdb.org，配置了网关时改走
 * 网关的 /api/tmdb-image 反代（服务器能直连 TMDB）。
 */
export function proxiedTmdbImage(url?: string | null): string | undefined {
  if (!url) return undefined;
  const base = getCatalogUrl();
  const prefix = "https://image.tmdb.org/";
  if (base && url.startsWith(prefix)) {
    return `${base}/api/tmdb-image/${url.slice(prefix.length)}`;
  }
  return url;
}

async function catalogGet<T>(path: string): Promise<T> {
  const base = getCatalogUrl();
  if (!base) throw new Error("catalog is not configured");
  return mwFetch<T>(`${base}/api/catalog${path}`);
}

export function fetchCatalogHome() {
  return catalogGet<{ recent: CatalogListItem[]; hot: CatalogListItem[]; todayCount: number }>("/home");
}

/** 热度榜单（range=week|month|all，type 可选：按分类出榜，供首页侧栏月榜用） */
export function fetchCatalogRank(range: "week" | "month" | "all" = "week", type?: string, size = 10) {
  const search = new URLSearchParams({ range });
  if (type) search.set("type", type);
  if (size) search.set("size", String(size));
  return catalogGet<{ range: string; list: CatalogListItem[] }>(`/rank?${search.toString()}`);
}

export function fetchCatalogList(
  params: {
    type?: string;
    cat?: string;
    year?: number;
    area?: string;
    lang?: string;
    sort?: string;
    page?: number;
    size?: number;
  } = {},
) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  });
  const qs = search.toString();
  return catalogGet<CatalogListResult>(`/list${qs ? `?${qs}` : ""}`);
}

export function fetchCatalogSearch(q: string, page?: number, size?: number) {
  const search = new URLSearchParams({ q });
  if (page) search.set("page", String(page));
  if (size) search.set("size", String(size));
  return catalogGet<CatalogListResult>(`/search?${search.toString()}`);
}

/**
 * 匹配了 TMDB 的条目转成 MediaItem（可跳转标准详情/播放页）；
 * 未匹配 TMDB 的条目返回 null —— 没有稳定元数据，不能走标准详情路由。
 */
export function catalogItemToMediaItem(item: CatalogListItem): MediaItem | null {
  if (!item.tmdbId) return null;
  const type = item.tmdbType === "movie" ? "movie" : "show";
  return {
    id: item.tmdbId,
    title: item.name,
    type,
    poster: proxiedTmdbImage(item.poster),
    year: item.year ?? undefined,
  };
}

/** 未匹配 TMDB 的条目也给出卡片数据（仅展示，不可跳转） */
export function catalogItemToDisplayItem(item: CatalogListItem): MediaItem {
  return (
    catalogItemToMediaItem(item) ?? {
      id: `catalog-${item.id}`,
      title: item.name,
      type: item.type === "movie" ? "movie" : "show",
      poster: proxiedTmdbImage(item.poster),
      year: item.year ?? undefined,
    }
  );
}

// ---- 直连播放（catalog 命中则跳过抓取，直接用库里的 m3u8） ----

export interface CatalogStreamSource {
  /** 形如 catalog-ffzy，注入播放器源列表的伪源 id */
  sourceId: string;
  name: string;
  url: string;
}

interface CatalogLookupResponse {
  sources: CatalogLookupSource[];
}

interface CatalogLookupSource {
  catalogId: number;
  sourceId: string;
  name: string;
  lines: Array<{ from: string; url: string }>;
}

let lastCatalogLookup: { key: string; sources: CatalogStreamSource[] } | null = null;
let pendingCatalogLookup: { key: string; promise: Promise<CatalogStreamSource[]> } | null = null;

/**
 * 按 TMDB id 反查片库，返回每个源线路当前集的直连 m3u8。
 * 结果缓存在模块内，供换线路时直接取用（getCatalogStreamSource）。
 */
export async function fetchCatalogStreams(media: ScrapeMedia): Promise<CatalogStreamSource[]> {
  const base = getCatalogUrl();
  if (!base || !media.tmdbId) return [];

  const key = [
    media.tmdbId,
    media.type,
    media.type === "show" ? media.season.number : "",
    media.type === "show" ? media.episode.number : "",
  ].join("|");
  if (lastCatalogLookup?.key === key) return lastCatalogLookup.sources;
  if (pendingCatalogLookup?.key === key) return pendingCatalogLookup.promise;

  const run = (async () => {
    const search = new URLSearchParams({ type: media.type });
    if (media.type === "show") search.set("episode", String(media.episode.number));
    const data = await mwFetch<CatalogLookupResponse>(
      `${base}/api/catalog/lookup/${encodeURIComponent(media.tmdbId)}?${search.toString()}`,
    );

    const sources: CatalogStreamSource[] = [];
    data.sources.forEach((entry: CatalogLookupSource) => {
      entry.lines.forEach((line: CatalogLookupSource["lines"][number], index: number) => {
        const suffix = entry.lines.length > 1 ? `-${index}` : "";
        sources.push({
          sourceId: `catalog-${entry.sourceId}${suffix}`,
          name: entry.lines.length > 1 ? `${entry.name} ${index + 1}` : entry.name,
          url: line.url,
        });
      });
    });
    lastCatalogLookup = { key, sources };
    // 播放统计回写：仅在拿到可播线路的新鲜反查时上报一次（换线路/缓存命中不重复计）
    if (sources.length > 0) reportCatalogPlay(media.tmdbId);
    return sources;
  })().finally(() => {
    if (pendingCatalogLookup?.key === key) pendingCatalogLookup = null;
  });

  pendingCatalogLookup = { key, promise: run };
  return run;
}

/**
 * 播放统计回写：向网关上报一次片库播放（fire-and-forget，失败静默）。
 * 网关记到 local_hits，与资源站 hits 分开累计，采集不会清掉。
 */
export function reportCatalogPlay(tmdbId: string): void {
  const base = getCatalogUrl();
  if (!base || !tmdbId) return;
  mwFetch(`${base}/api/catalog/play`, { method: "POST", body: { tmdbId }, keepalive: true }).catch(() => {});
}

/** 取回当前查询里某个伪源的直连地址（换线路用） */
export function getCatalogStreamSource(sourceId: string): CatalogStreamSource | null {
  return lastCatalogLookup?.sources.find((s) => s.sourceId === sourceId) ?? null;
}

/** 取回当前查询的全部片库直连线路（播放页下方线路条用） */
export function getCatalogStreamSources(): CatalogStreamSource[] {
  return lastCatalogLookup?.sources ?? [];
}
