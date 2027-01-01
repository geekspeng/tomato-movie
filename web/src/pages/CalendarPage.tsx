import classNames from "classnames";
import { useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { getCatalogUrl, proxiedTmdbImage } from "@/backend/helpers/catalogApi";
import { TMDBContentTypes } from "@/backend/metadata/types/tmdb";
import { getEpisodes, getMediaDetails, mediaItemToId } from "@/backend/metadata/tmdb";
import { Icon, Icons } from "@/components/Icon";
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

const FETCH_BACK_DAYS = 28;
const FETCH_FORWARD_DAYS = 28;

function toDateKey(d: Date): string {
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/** 本周的周一（时区安全：都基于当天零点） */
function getMonday(d: Date): Date {
  const day = d.getDay(); // 0=周日
  const monday = new Date(d.getTime());
  monday.setDate(d.getDate() - ((day + 6) % 7));
  return monday;
}

/**
 * 追剧日历（B 站时间表式）：按周 tab 查看，默认选中今天。
 * 数据=收藏剧集最近两季的 TMDB 分集播出日期。
 */
export default function CalendarPage() {
  const { t, i18n } = useTranslation();
  const bookmarks = useBookmarkStore((s) => s.bookmarks);
  const [entries, setEntries] = useState<CalendarEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [weekOffset, setWeekOffset] = useState(0);
  const [dayIndex, setDayIndex] = useState((new Date().getDay() + 6) % 7); // 0=周一

  const bookmarkList = useMemo(() => Object.entries(bookmarks).map(([id, item]) => ({ ...item, id })), [bookmarks]);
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
      const min = today.getTime() - FETCH_BACK_DAYS * 86400000;
      const max = today.getTime() + FETCH_FORWARD_DAYS * 86400000;

      await Promise.allSettled(
        shows.map(async (show) => {
          const id = show.id;
          const details = await getMediaDetails<
            TMDBContentTypes.TV,
            {
              seasons: Array<{ season_number: number; episode_count: number; air_date: string | null }>;
            }
          >(id, TMDBContentTypes.TV);
          const seasons = details.seasons
            .filter((s) => s.season_number > 0 && s.episode_count > 0)
            .sort((a, b) => b.season_number - a.season_number)
            .slice(0, 2);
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

  const todayKey = toDateKey(new Date());
  const mondayBase = useMemo(() => getMonday(new Date()), []);

  // 当前选中周的 7 天
  const weekDays = useMemo(() => {
    const start = new Date(mondayBase.getTime() + weekOffset * 7 * 86400000);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start.getTime() + i * 86400000);
      return { date: d, key: toDateKey(d) };
    });
  }, [mondayBase, weekOffset]);

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>();
    (entries ?? []).forEach((entry) => {
      const list = map.get(entry.date) ?? [];
      list.push(entry);
      map.set(entry.date, list);
    });
    return map;
  }, [entries]);

  const selectedKey = weekDays[Math.min(dayIndex, 6)]?.key ?? "";
  const selectedList = byDate.get(selectedKey) ?? [];

  const weekdayLabel = (jsDay: number) => t(`calendar.d${jsDay}`);
  const weekRangeLabel = t("calendar.weekRange", {
    start: `${weekDays[0].date.getMonth() + 1}/${weekDays[0].date.getDate()}`,
    end: `${weekDays[6].date.getMonth() + 1}/${weekDays[6].date.getDate()}`,
  });

  const dayTabClass = (selected: boolean, isToday: boolean) =>
    classNames(
      "tabbable flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 transition-colors flex-1",
      selected ? "bg-theme-primary text-white" : isToday ? "text-theme-primary hover:bg-white/5" : "text-type-secondary hover:bg-white/5 hover:text-type-text",
    );

  return (
    <HomeLayout showBg>
      <Helmet>
        <title>{t("calendar.title")}</title>
      </Helmet>
      <WideContainer ultraWide>
        <h1 className="mb-2 mt-40 text-3xl font-bold text-type-text md:mt-28">{t("calendar.title")}</h1>
        <p className="mb-6 text-sm text-type-secondary">{t("calendar.subtitle")}</p>

        {failed ? (
          <p className="py-24 text-center text-type-secondary">{t("calendar.loadFailed")}</p>
        ) : entries === null ? (
          <div className="flex justify-center py-24">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-utils-divider border-t-buttons-purple" />
          </div>
        ) : bookmarkList.filter((item) => item.type === "show").length === 0 ? (
          <p className="py-24 text-center text-type-secondary">{t("calendar.noFollowing")}</p>
        ) : (
          <div className="mb-16">
            {/* 周切换 */}
            <div className="mb-3 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w - 1)}
                className="tabbable flex h-8 w-8 items-center justify-center rounded-full text-type-secondary transition-colors hover:bg-white/10 hover:text-type-text">
                <Icon icon={Icons.CHEVRON_LEFT} />
              </button>
              <p className="text-sm font-bold text-type-text">{weekRangeLabel}</p>
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w + 1)}
                className="tabbable flex h-8 w-8 items-center justify-center rounded-full text-type-secondary transition-colors hover:bg-white/10 hover:text-type-text">
                <Icon icon={Icons.CHEVRON_RIGHT} />
              </button>
            </div>

            {/* 星期 tab 行（B 站时间表式，默认选中今天） */}
            <div className="mb-4 grid grid-cols-7 gap-1">
              {weekDays.map((day, i) => {
                const jsDay = day.date.getDay(); // 0=周日
                const isToday = day.key === todayKey;
                const selected = i === Math.min(dayIndex, 6);
                const count = (byDate.get(day.key) ?? []).length;
                return (
                  <button key={day.key} type="button" onClick={() => setDayIndex(i)} className={dayTabClass(selected, isToday && !selected)}>
                    <span className="text-xs font-semibold">{weekdayLabel(jsDay)}</span>
                    <span className="text-[11px] opacity-80">{isToday ? t("calendar.todayBadge") : `${day.date.getMonth() + 1}/${day.date.getDate()}`}</span>
                    {count > 0 ? (
                      <span className={classNames("h-1 w-1 rounded-full", selected ? "bg-white/90" : isToday ? "bg-buttons-purple" : "bg-type-secondary/60")} />
                    ) : (
                      <span className="h-1 w-1" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* 选中日期的更新列表 */}
            {selectedList.length === 0 ? (
              <p className="py-16 text-center text-type-secondary">{t("calendar.emptyDay")}</p>
            ) : (
              <div className="flex flex-col gap-2">
                {selectedList.map((entry, i) => {
                  const aired = entry.date <= todayKey;
                  return (
                    <Link
                      key={`${entry.tmdbId}-${entry.seasonNumber}-${entry.episodeNumber}-${i}`}
                      to={aired ? `/media/${encodeURIComponent(mediaItemToId({ id: entry.tmdbId, type: "show", title: entry.title }))}` : "#"}
                      className={classNames(
                        "flex items-center gap-3 rounded-xl border border-utils-divider/40 bg-background-main p-3 transition-colors",
                        aired ? "tabbable hover:bg-white/5" : "",
                      )}>
                      {entry.poster ? <img src={entry.poster} alt={entry.title} className="h-16 w-11 flex-shrink-0 rounded-md object-cover" /> : null}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-type-text">{entry.title}</p>
                        <p className="text-xs text-type-secondary">{t("calendar.episode", { season: entry.seasonNumber, episode: entry.episodeNumber })}</p>
                      </div>
                      <span
                        className={classNames(
                          "flex-shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                          aired ? "bg-utils-divider/60 text-type-secondary" : "bg-buttons-purple text-white",
                        )}>
                        {aired ? t("calendar.updated") : t("calendar.upcoming")}
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </WideContainer>
    </HomeLayout>
  );
}
