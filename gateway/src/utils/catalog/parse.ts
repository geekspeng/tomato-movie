/** appleCMS `provide/vod` JSON parsing helpers for the catalog collector. */

export type MaccmsListItem = {
  vod_id: number | string;
  vod_name?: string;
  vod_time?: number | string;
  vod_remarks?: string;
  type_id?: number | string;
  type_name?: string;
};

export type MaccmsListResponse = {
  page?: number;
  pagecount?: number;
  total?: number;
  limit?: number;
  list?: MaccmsListItem[];
};

export type MaccmsDetailItem = MaccmsListItem & {
  vod_class?: string;
  vod_area?: string;
  vod_year?: string;
  vod_lang?: string;
  vod_director?: string;
  vod_actor?: string;
  vod_pic?: string;
  vod_content?: string;
  vod_score?: string;
  vod_hits?: number | string;
  vod_play_from?: string;
  vod_play_url?: string;
};

export type MaccmsDetailResponse = {
  list?: MaccmsDetailItem[];
};

export type CatalogEpisode = { name: string; url: string };
export type CatalogEpisodeLine = { from: string; eps: CatalogEpisode[] };

/** lowercase and strip whitespace/punctuation, keeps CJK and alphanumerics */
export function normalizeTitle(name: string): string {
  return (name ?? "")
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, "");
}

export type CatalogType = "movie" | "show" | "anime" | "variety";

/**
 * 片种分类：源站分类关键词 + 备注（更新至第N期→综艺）+ 分集数启发式。
 * 注意关键词顺序——"剧情片"含"剧"但不能判成剧集，所以剧集只认
 * 连续剧/电视剧/短剧/tv/series 这类完整词。
 */
export function classifyCatalogType(input: {
  category?: string;
  remarks?: string;
  episodeCount?: number;
}): CatalogType {
  const c = (input.category ?? "").trim();
  if (/综艺|真人秀|脱口秀|脫口秀|晚[会會]|娛樂|娱乐|variety|talk.?show/i.test(c)) return "variety";
  if (/动漫|動漫|动画|動畵|anime|comic|特摄|特攝/i.test(c)) return "anime";
  if (/连续剧|連續劇|电视剧|電視劇|短剧|短劇|\btv\b|series/i.test(c)) return "show";
  // 备注更新到第 N 期是综艺的强特征（电影/剧集不会有"期"）
  if (input.remarks && /第\s*\d+\s*期/.test(input.remarks)) return "variety";
  // 多集连载内容不会是电影（电影合集极少，宁可归入剧集）
  if ((input.episodeCount ?? 0) >= 2) return "show";
  return "movie";
}

/** `name$url#name$url$$$name$url` -> lines of named episodes, m3u8 only */
export function parseEpisodes(playFrom?: string, playUrl?: string): CatalogEpisodeLine[] {
  const froms = (playFrom ?? "").split("$$$");
  const lines = (playUrl ?? "").split("$$$");
  return lines
    .map((line, index) => ({
      from: froms[index] ?? froms[0] ?? "",
      eps: line
        .split("#")
        .map((segment) => {
          const separator = segment.indexOf("$");
          if (separator === -1) return { name: "", url: segment };
          return { name: segment.slice(0, separator), url: segment.slice(separator + 1) };
        })
        .filter((entry) => /\.m3u8(\?|$)/i.test(entry.url)),
    }))
    .filter((line) => line.eps.length > 0);
}

/** "2023-2024" -> 2023, "2024" -> 2024, garbage -> null */
export function parseYear(input?: string): number | null {
  const match = (input ?? "").match(/\d{4}/);
  return match ? Number(match[0]) : null;
}

/** station APIs occasionally return JSON with BOM / html error pages */
export async function fetchMaccmsJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; tomato-gateway)" },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return null;
    const text = (await res.text()).replace(/^\uFEFF/, "").trim();
    if (!text.startsWith("{") && !text.startsWith("[")) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

/**
 * Pick the episode entry matching `episodeNumber` from one play line:
 * prefer "第01集/话/期" style names, fall back to positional index.
 */
export function pickEpisode(eps: CatalogEpisode[], episodeNumber: number): CatalogEpisode | null {
  const pattern = new RegExp(`第0*${episodeNumber}[集话期]`);
  const matched = eps.find((entry) => pattern.test(entry.name));
  if (matched) return matched;
  return eps[episodeNumber - 1] ?? null;
}
