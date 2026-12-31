import { flags } from '@/entrypoint/utils/targets';
import { SourcererOutput, makeSourcerer } from '@/providers/base';
import { MovieScrapeContext, ShowScrapeContext } from '@/utils/context';
import { NotFoundError } from '@/utils/errors';

/**
 * Generic appleCMS (maccms) JSON resource station scraper.
 *
 * Any public resource station that exposes the standard `provide/vod` JSON API
 * can be turned into a source by passing a config:
 *
 *   createMaccmsScraper({ id: 'ffzy', name: 'Feifan (ffzy)', baseUrl: 'https://api.ffzyapi.com/api.php/provide/vod/' })
 *
 * The base URL must answer both:
 *   `${baseUrl}?ac=list&wd=<keyword>`  -> search (paged index)
 *   `${baseUrl}?ac=detail&ids=<id>`    -> detail (contains vod_play_url)
 */
export type MaccmsSourceConfig = {
  id: string;
  name: string;
  baseUrl: string;
  rank: number;
  disabled?: boolean;
};

type MaccmsItem = {
  vod_id: number;
  vod_name: string;
  vod_year?: string;
  vod_play_from?: string;
  vod_play_url?: string;
};

type MaccmsResponse = {
  list?: MaccmsItem[];
};

type MaccmsPlayEntry = {
  name: string;
  url: string;
};

function cleanTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, '')
    .replace(/(第[一二三四五六七八九十\d]+季|season\d+)$/i, '');
}

function getSeasonNumber(item: MaccmsItem): number | null {
  const name = item.vod_name;
  const digitMatch = name.match(/第(\d+)季/);
  if (digitMatch) return Number(digitMatch[1]);
  const chineseMap: Record<string, number> = {
    一: 1,
    二: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
    七: 7,
    八: 8,
    九: 9,
    十: 10,
  };
  const chineseMatch = name.match(/第([一二三四五六七八九十])季/);
  if (chineseMatch) return chineseMap[chineseMatch[1]] ?? null;
  const seasonMatch = name.match(/season\s*(\d+)/i);
  if (seasonMatch) return Number(seasonMatch[1]);
  return null;
}

function pickItem(media: MovieScrapeContext['media'] | ShowScrapeContext['media'], items: MaccmsItem[]): MaccmsItem | null {
  const mediaTitle = cleanTitle(media.title);
  let best: { item: MaccmsItem; score: number } | null = null;

  for (const item of items) {
    const itemTitle = cleanTitle(item.vod_name);
    let score = 0;

    if (itemTitle === mediaTitle) score += 10;
    else if (itemTitle.includes(mediaTitle) || mediaTitle.includes(itemTitle)) score += 6;
    else continue;

    const year = Number(item.vod_year || 0);
    if (year > 0) {
      if (year === media.releaseYear) score += 5;
      else if (Math.abs(year - media.releaseYear) <= 1) score += 2;
      else score -= 2;
    }

    if (media.type === 'show') {
      const itemSeason = getSeasonNumber(item);
      if (itemSeason === media.season.number) score += 4;
      else if (media.season.number === 1 && itemSeason === null) score += 2;
      else if (itemSeason !== null) score -= 3;
    }

    if (!best || score > best.score) best = { item, score };
  }

  return best?.item ?? null;
}

function parsePlayEntries(item: MaccmsItem): MaccmsPlayEntry[][] {
  const lines = (item.vod_play_url ?? '').split('$$$');
  return lines
    .map((line) => {
      const entries = line
        .split('#')
        .map((segment) => {
          const separator = segment.indexOf('$');
          if (separator === -1) return { name: '', url: segment };
          return { name: segment.slice(0, separator), url: segment.slice(separator + 1) };
        })
        .filter((entry) => /\.m3u8(\?|$)/i.test(entry.url));
      return entries;
    })
    .filter((entries) => entries.length > 0);
}

function selectEpisode(entries: MaccmsPlayEntry[], episodeNumber: number): MaccmsPlayEntry | null {
  const pattern = new RegExp(`第0*${episodeNumber}[集话期]`);
  const matched = entries.find((entry) => pattern.test(entry.name));
  if (matched) return matched;
  return entries[episodeNumber - 1] ?? null;
}

export function createMaccmsScraper(config: MaccmsSourceConfig) {
  async function scrapeSource(ctx: MovieScrapeContext | ShowScrapeContext): Promise<SourcererOutput> {
    const parseResponse = (raw: unknown): MaccmsResponse =>
      typeof raw === 'string' ? JSON.parse(raw) : (raw as MaccmsResponse);

    const search = parseResponse(
      await ctx.proxiedFetcher<MaccmsResponse | string>(
        `${config.baseUrl}?ac=list&wd=${encodeURIComponent(ctx.media.title)}`,
      ),
    );
    const item = pickItem(ctx.media, search.list ?? []);
    if (!item) throw new NotFoundError('No result found');

    ctx.progress(35);

    const detail = parseResponse(
      await ctx.proxiedFetcher<MaccmsResponse | string>(`${config.baseUrl}?ac=detail&ids=${item.vod_id}`),
    );
    const detailItem = detail.list?.[0];
    if (!detailItem) throw new NotFoundError('No result found');

    ctx.progress(60);

    const playLines = parsePlayEntries(detailItem);
    if (playLines.length === 0) throw new NotFoundError('No playable streams found');

    let playlist: string | undefined;
    if (ctx.media.type === 'show') {
      const episodeNumber = ctx.media.episode.number;
      const episode = playLines.map((entries) => selectEpisode(entries, episodeNumber)).find((entry) => entry !== null);
      playlist = episode?.url;
    } else {
      playlist = playLines[0][0]?.url;
    }

    if (!playlist) throw new NotFoundError('No playable streams found');
    ctx.progress(90);

    return {
      embeds: [],
      stream: [
        {
          id: 'primary',
          playlist,
          type: 'hls',
          flags: [flags.CORS_ALLOWED],
          captions: [],
        },
      ],
    };
  }

  return makeSourcerer({
    id: config.id,
    name: config.name,
    disabled: config.disabled ?? false,
    rank: config.rank,
    flags: [flags.CORS_ALLOWED],
    scrapeMovie: scrapeSource,
    scrapeShow: scrapeSource,
  });
}
