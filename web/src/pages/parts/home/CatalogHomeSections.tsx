import classNames from "classnames";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import {
  catalogItemToMediaItem,
  fetchCatalogHome,
  fetchCatalogList,
  fetchCatalogRank,
  getCatalogUrl,
} from "@/backend/helpers/catalogApi";
import type { CatalogListItem } from "@/backend/helpers/catalogApi";
import { mediaItemToId } from "@/backend/metadata/tmdb";
import { CatalogHeroCarousel } from "@/pages/parts/home/CatalogHeroCarousel";
import { CatalogCard, CatalogGrid } from "@/components/media/CatalogCard";
import { Icon, Icons } from "@/components/Icon";
import { SectionHeading } from "@/components/layout/SectionHeading";

type CatalogType = "movie" | "show" | "anime" | "variety";

const SECTION_TYPES: Array<{ key: CatalogType; icon: Icons }> = [
  { key: "movie", icon: Icons.FILM },
  { key: "show", icon: Icons.PLAY },
  { key: "anime", icon: Icons.DRAGON },
  { key: "variety", icon: Icons.COINS },
];

const LATEST_TYPES: Array<CatalogType | ""> = ["", "movie", "show", "anime", "variety"];

/** 按 tmdbId 去重（同一部片多源只出现一次） */
function dedupe(items: CatalogListItem[]): CatalogListItem[] {
  const seen = new Set<string>();
  const output: CatalogListItem[] = [];
  items.forEach((item) => {
    const key = item.tmdbId ?? `catalog-${item.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    output.push(item);
  });
  return output;
}

/** vidhub 风格月榜侧栏：top3 彩色数字徽标，条目可跳详情 */
function RankList(props: { title: string; items: CatalogListItem[] }) {
  const { t } = useTranslation();
  const badgeColors = ["bg-amber-400 text-black", "bg-white/80 text-black", "bg-amber-700 text-white"];

  if (props.items.length === 0) return null;

  return (
    <aside className="hidden w-60 flex-shrink-0 lg:block">
      <div className="rounded-xl border border-utils-divider/40 bg-background-main p-4">
        <p className="mb-3 flex items-center gap-2 font-bold text-type-text">
          <Icon icon={Icons.TACHOMETER} className="text-type-secondary" />
          {props.title}
        </p>
        <ol>
          {props.items.map((item, i) => {
            const media = catalogItemToMediaItem(item);
            const row = (
              <div
                className={classNames(
                  "flex items-center gap-2.5 rounded-lg px-2 py-2",
                  i === 0 && "bg-type-text/10",
                )}>
                <span
                  className={classNames(
                    "flex h-5 w-5 flex-shrink-0 items-center justify-center rounded text-xs font-bold",
                    i < 3 ? badgeColors[i] : "bg-utils-divider/60 text-type-secondary",
                  )}>
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm text-type-text">{item.name}</p>
                  <p className="truncate text-xs text-type-secondary">
                    {item.remarks ?? t(`library.type.${item.type}`)}
                  </p>
                </div>
              </div>
            );
            return (
              <li key={item.id} className="mb-0.5">
                {media ? (
                  <Link
                    to={`/media/${encodeURIComponent(mediaItemToId(media))}`}
                    className="block tabbable hover:bg-white/5">
                    {row}
                  </Link>
                ) : (
                  row
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </aside>
  );
}

export function CatalogHomeSections() {
  const { t } = useTranslation();
  const [home, setHome] = useState<Awaited<ReturnType<typeof fetchCatalogHome>> | null>(null);
  const [hotItems, setHotItems] = useState<CatalogListItem[]>([]);
  const [sections, setSections] = useState<Partial<Record<CatalogType, { list: CatalogListItem[]; rank: CatalogListItem[] }>>>({});
  const [latestType, setLatestType] = useState<CatalogType | "">("");
  const [latestList, setLatestList] = useState<CatalogListItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  const catalogEnabled = !!getCatalogUrl();

  useEffect(() => {
    if (!catalogEnabled) return;
    let alive = true;

    // 首页核心数据：热门网格(12) + 最近更新(24) + 今日更新数
    Promise.all([
      fetchCatalogHome().catch(() => null),
      fetchCatalogList({ sort: "hits", size: 12 }).catch(() => null),
    ]).then(([homeData, hotData]) => {
      if (!alive) return;
      if (homeData) setHome(homeData);
      if (hotData) setHotItems(dedupe(hotData.list));
      setLoaded(true);
    });

    // 四大分类板块：各取人气 top10 + 月榜 top10，板块间互不影响
    SECTION_TYPES.forEach(({ key }) => {
      Promise.all([
        fetchCatalogList({ type: key, sort: "hits", size: 10 }).catch(() => null),
        fetchCatalogRank("month", key, 10).catch(() => null),
      ]).then(([listData, rankData]) => {
        if (!alive) return;
        if (listData || rankData) {
          setSections((prev) => ({
            ...prev,
            [key]: {
              list: listData?.list ?? [],
              rank: rankData?.list ?? [],
            },
          }));
        }
      });
    });

    return () => {
      alive = false;
    };
  }, [catalogEnabled]);

  // 最新更新区块：全部 用 home.recent，切分类时按需拉取
  useEffect(() => {
    if (!catalogEnabled) return;
    if (latestType === "") {
      setLatestList(home?.recent ?? []);
      return;
    }
    let alive = true;
    fetchCatalogList({ type: latestType, sort: "time", size: 12 })
      .then((data) => {
        if (alive) setLatestList(dedupe(data.list));
      })
      .catch(() => {
        if (alive) setLatestList([]);
      });
    return () => {
      alive = false;
    };
  }, [catalogEnabled, latestType, home]);

  const hot = useMemo(() => dedupe(hotItems).slice(0, 12), [hotItems]);
  const latest = useMemo(() => dedupe(latestList).slice(0, 12), [latestList]);

  if (!catalogEnabled) return null;
  // 加载中：轮播占位骨架，防止下方区块加载完成后跳动
  if (!loaded) return <div className="mb-14 h-[220px] animate-pulse rounded-2xl bg-background-main/40 sm:h-[300px] lg:h-[360px]" />;
  // 加载完但片库为空：整体隐藏，回落到纯 TMDB 首页
  if (!home && hotItems.length === 0) return null;

  const chipClass = (active: boolean) =>
    classNames(
      "flex-shrink-0 rounded-full px-4 py-1 text-sm tabbable transition-colors",
      active ? "bg-type-text font-bold text-background-main" : "text-type-secondary hover:text-type-text",
    );

  return (
    <>
      {/* 全宽轮播：热门片库大图 */}
      <CatalogHeroCarousel items={hotItems.length > 0 ? hotItems : home?.hot ?? []} />

      {/* 正在热播：网格 + 今日更新计数 */}
      {hot.length > 0 ? (
        <div className="mb-14">
          <SectionHeading title={t("home.catalog.hotNow")} icon={Icons.EYE}>
            {home && home.todayCount > 0 ? (
              <span className="text-sm text-type-secondary">{t("home.catalog.todayUpdates", { count: home.todayCount })}</span>
            ) : null}
          </SectionHeading>
          <CatalogGrid>
            {hot.map((item) => (
              <CatalogCard key={`hot-${item.id}`} item={item} />
            ))}
          </CatalogGrid>
        </div>
      ) : null}

      {/* 电影/剧集/动漫/综艺：人气精选 + 月榜侧栏 */}
      {SECTION_TYPES.map(({ key, icon }) => {
        const section = sections[key];
        if (!section) return null;
        const list = dedupe(section.list).slice(0, 10);
        if (list.length === 0 && section.rank.length === 0) return null;
        return (
          <div className="mb-14" key={key}>
            <SectionHeading title={t(`library.type.${key}`)} icon={icon}>
              <Link
                to={`/library?type=${key}`}
                className="text-sm text-type-secondary tabbable hover:text-type-text">
                {t("home.catalog.more", { type: t(`library.type.${key}`) })}
              </Link>
            </SectionHeading>
            <div className="flex gap-8">
              <div className="min-w-0 flex-1">
                {list.length > 0 ? (
                  <CatalogGrid>
                    {list.map((item) => (
                      <CatalogCard key={`${key}-${item.id}`} item={item} />
                    ))}
                  </CatalogGrid>
                ) : null}
              </div>
              <RankList title={t("home.catalog.monthlyRank", { type: t(`library.type.${key}`) })} items={dedupe(section.rank).slice(0, 10)} />
            </div>
          </div>
        );
      })}

      {/* 最新更新：分类 chips + 网格 + 查看更多 */}
      {latest.length > 0 ? (
        <div className="mb-8">
          <SectionHeading title={t("home.catalog.latest")} icon={Icons.CLOCK} />
          <div className="mb-5 flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {LATEST_TYPES.map((key) => (
              <button
                key={key}
                type="button"
                className={chipClass(latestType === key)}
                onClick={() => setLatestType(key)}>
                {t(key ? `library.type.${key}` : "library.all")}
              </button>
            ))}
          </div>
          <CatalogGrid>
            {latest.map((item) => (
              <CatalogCard key={`latest-${item.id}`} item={item} />
            ))}
          </CatalogGrid>
          <div className="mt-8 flex justify-center">
            <Link
              to="/library"
              className="tabbable rounded-full border border-utils-divider/50 bg-background-main px-8 py-2.5 text-sm font-bold text-type-text transition-colors hover:border-utils-divider">
              {t("home.catalog.seeAll")}
            </Link>
          </div>
        </div>
      ) : null}
    </>
  );
}
