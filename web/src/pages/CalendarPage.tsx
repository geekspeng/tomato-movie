import classNames from "classnames";
import { useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { getCatalogUrl, proxiedTmdbImage } from "@/backend/helpers/catalogApi";
import { TMDBContentTypes } from "@/backend/metadata/types/tmdb";
import { getEpisodes, getMediaDetails, mediaItemToId } from "@/backend/metadata/tmdb";
import { WideContainer } from "@/components/layout/WideContainer";
import { HomeLayout } from "@/pages/layouts/HomeLayout";
import { useBookmarkStore } from "@/stores/bookmarks";

interface CalendarEntry {
  date: string; // YYYY-MM-DD
  tmdbId: string;
  title: string;
  poster?: string;
  seasonNumber: number;
  episodeNumber: number;
}

const PAST_DAYS = 3;
const FUTURE_DAYS = 10;

function toDateKey(d: Date): string {
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/**
 * 追剧日历：基于收藏的剧集，从 TMDB 拉取最近季的分集播出日期，
 * 聚合出近两周的更新日程（已更新可直达播放）。
 */
export default function CalendarPage() {
  const { t, i18n } = useTranslation();
  const bookmarks = useBookmarkStore((s) => s.bookmarks);
  const [entries, setEntries] = useState<CalendarEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  const bookmarkList = useMemo(
    () => Object.entries(bookmarks).map(([id, item]) => ({ ...item, id })),
    [bookmarks],
  );
  const enabled = !!getCatalogUrl();

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    setFailed(false);

    (async () => {
      const shows = bookmarkList.filter((item) => item.type === "show");
      const output: CalendarEntry[] = [];
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const min = today.getTime() - PAST_DAYS * 86400000;
      const max = today.getTime() + FUTURE_DAYS * 86400000;

      // 每部收藏剧集：取详情 → 最近一季有集数的季 → 拉分集播出日期
      await Promise.allSettled(
        shows.map(async (show) => {
          const id = show.id;
          const details = await getMediaDetails<TMDBContentTypes.TV, {
            seasons: Array<{ season_number: number; episode_count: number; air_date: string | null }>;
          }>(id, TMDBContentTypes.TV);
          const seasons = details.seasons
            .filter((s) => s.season_number > 0 && s.episode_count > 0)
            .sort((a, b) => b.season_number - a.season_number)
            .slice(0, 2); // 只看最近两季，避免长剧全量拉取
          for (const season of seasons) {
            const episodes = await getEpisodes(id, season.season_number);
            episodes.forEach((ep) => {
              if (!ep.air_date) return;
              const ts = new Date(`${ep.air_date}T00:00:00`).getTime();
              if (Number.isNaN(ts) || ts < min || ts > max) return;
              output.push({
                date: ep.air_date,
                tmdbId: id,
                title: show.title,
                poster: proxiedTmdbImage(show.poster),
                seasonNumber: season.season_number,
                episodeNumber: ep.episode_number,
              });
            });
          }
        }),
      );

      if (!alive) return;
      output.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
      setEntries(output);
    })().catch(() => {
      if (alive) setFailed(true);
    });

    return () => {
      alive = false;
    };
  }, [enabled, bookmarkList]);

  const grouped = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>();
    (entries ?? []).forEach((entry) => {
      const list = map.get(entry.date) ?? [];
      list.push(entry);
      map.set(entry.date, list);
    });
    return Array.from(map.entries());
  }, [entries]);

  const todayKey = toDateKey(new Date());
  const dateLabel = (date: string) => {
    const d = new Date(`${date}T00:00:00`);
    const locale = i18n.language || "zh";
    const weekday = d.toLocaleDateString(locale, { weekday: "short" });
    if (date === todayKey) return t("calendar.today", { date: d.getDate(), weekday });
    return t("calendar.day", { month: d.getMonth() + 1, date: d.getDate(), weekday });
  };

  return (
    <HomeLayout showBg>
      <Helmet>
        <title>{t("calendar.title")}</title>
      </Helmet>
      <WideContainer ultraWide>
        <h1 className="mb-2 mt-40 text-3xl font-bold text-type-text md:mt-28">{t("calendar.title")}</h1>
        <p className="mb-8 text-sm text-type-secondary">{t("calendar.subtitle")}</p>

        {failed ? (
          <p className="py-24 text-center text-type-secondary">{t("calendar.loadFailed")}</p>
        ) : entries === null ? (
          <div className="flex justify-center py-24">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-utils-divider border-t-buttons-purple" />
          </div>
        ) : bookmarkList.filter((item) => item.type === "show").length === 0 ? (
          <p className="py-24 text-center text-type-secondary">{t("calendar.noFollowing")}</p>
        ) : entries.length === 0 ? (
          <p className="py-24 text-center text-type-secondary">{t("calendar.empty")}</p>
        ) : (
          <div className="mb-16">
            {grouped.map(([date, list]) => {
              const aired = date <= todayKey;
              return (
                <div key={date} className="mb-8">
                  <div className="mb-3 flex items-center gap-3">
                    <h2 className={classNames("text-lg font-bold", aired ? "text-type-secondary" : "text-type-text")}>
                      {dateLabel(date)}
                    </h2>
                    <span
                      className={classNames(
                        "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                        aired ? "bg-utils-divider/60 text-type-secondary" : "bg-buttons-purple text-white",
                      )}>
                      {aired ? t("calendar.updated") : t("calendar.upcoming")}
                    </span>
                  </div>
                  <div className="flex flex-col gap-2">
                    {list.map((entry, i) => (
                      <Link
                        key={`${entry.tmdbId}-${entry.seasonNumber}-${entry.episodeNumber}-${i}`}
                        to={aired ? `/media/${encodeURIComponent(mediaItemToId({ id: entry.tmdbId, type: "show", title: entry.title }))}` : "#"}
                        className={classNames(
                          "flex items-center gap-3 rounded-xl border border-utils-divider/40 bg-background-main p-3 transition-colors",
                          aired ? "tabbable hover:bg-white/5" : "",
                        )}>
                        {entry.poster ? (
                          <img src={entry.poster} alt={entry.title} className="h-16 w-11 flex-shrink-0 rounded-md object-cover" />
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-type-text">{entry.title}</p>
                          <p className="text-xs text-type-secondary">
                            {t("calendar.episode", { season: entry.seasonNumber, episode: entry.episodeNumber })}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </WideContainer>
    </HomeLayout>
  );
}
