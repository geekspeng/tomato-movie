import classNames from "classnames";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";

import {
  catalogItemToDisplayItem,
  fetchCatalogList,
  fetchCatalogSearch,
  getCatalogUrl,
} from "@/backend/helpers/catalogApi";
import type { CatalogListItem } from "@/backend/helpers/catalogApi";
import { WideContainer } from "@/components/layout/WideContainer";
import { MediaCard } from "@/components/media/MediaCard";
import { MediaGrid } from "@/components/media/MediaGrid";
import { HomeLayout } from "@/pages/layouts/HomeLayout";
import { useDebounce } from "@/hooks/useDebounce";

const TYPE_OPTIONS = ["", "movie", "show", "anime", "variety"] as const;
const SORT_OPTIONS = ["time", "score", "hits"] as const;
const AREA_OPTIONS = ["", "大陆", "香港", "台湾", "美国", "韩国", "日本", "英国", "泰国", "法国", "印度"] as const;
const PAGE_SIZE = 24;

export default function LibraryPage() {
  const { t } = useTranslation();
  const enabled = !!getCatalogUrl();

  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounce<string>(query, 500);
  const [type, setType] = useState<string>("");
  const [year, setYear] = useState<string>("");
  const [area, setArea] = useState<string>("");
  const [sort, setSort] = useState<string>("time");

  const [items, setItems] = useState<CatalogListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const reqIdRef = useRef(0);

  const years = useMemo(() => {
    const current = new Date().getFullYear();
    return Array.from({ length: 12 }, (_, i) => current - i);
  }, []);

  const load = useCallback(
    async (targetPage: number, append: boolean) => {
      const reqId = ++reqIdRef.current;
      setLoading(true);
      setError(false);
      try {
        const result = debouncedQuery
          ? await fetchCatalogSearch(debouncedQuery, targetPage, PAGE_SIZE)
          : await fetchCatalogList({
              type: type || undefined,
              year: year ? Number(year) : undefined,
              area: area || undefined,
              sort,
              page: targetPage,
              size: PAGE_SIZE,
            });
        if (reqId !== reqIdRef.current) return;
        setTotal(result.total);
        setItems((prev) => (append ? [...prev, ...result.list] : result.list));
        setPage(targetPage);
      } catch {
        if (reqId === reqIdRef.current) setError(true);
      } finally {
        if (reqId === reqIdRef.current) setLoading(false);
      }
    },
    [debouncedQuery, type, year, area, sort],
  );

  useEffect(() => {
    if (!enabled) return;
    load(1, false);
  }, [enabled, load]);

  if (!enabled) {
    return (
      <HomeLayout showBg>
        <Helmet>
          <title>{t("library.title")}</title>
        </Helmet>
        <WideContainer>
          <p className="py-24 text-center text-type-secondary">{t("library.notConfigured")}</p>
        </WideContainer>
      </HomeLayout>
    );
  }

  const chipClass = (active: boolean) =>
    classNames(
      "flex-shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm tabbable transition-colors",
      active ? "bg-type-text font-bold text-background-main" : "text-type-secondary hover:text-type-text",
    );

  const scrollRow = "flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

  return (
    <HomeLayout showBg>
      <Helmet>
        <title>{t("library.title")}</title>
      </Helmet>
      <WideContainer>
        <h1 className="mb-6 mt-40 text-3xl font-bold text-type-text md:mt-28">{t("library.title")}</h1>

        {/* 类型筛选：一行横向滚动 */}
        <div className={classNames(scrollRow, "mb-3")}>
          {TYPE_OPTIONS.map((option) => (
            <button key={option} type="button" className={chipClass(type === option)} onClick={() => setType(option)}>
              {t(option ? `library.type.${option}` : "library.all")}
            </button>
          ))}
        </div>

        {/* 搜索框 */}
        <div className="mb-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("library.searchPlaceholder")}
            className="w-full rounded-full bg-background-main px-4 py-2 text-sm text-type-text placeholder-type-secondary/60 outline-none border border-utils-divider/50 focus:border-utils-divider"
          />
        </div>

        {/* 地区 / 年份 + 总数 */}
        <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <label className="flex items-center gap-2 text-type-secondary">
            {t("library.area")}
            <select
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="rounded-full bg-background-main px-3 py-1.5 text-type-text outline-none border border-utils-divider/50">
              <option value="">{t("library.all")}</option>
              {AREA_OPTIONS.filter((option) => option !== "").map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-type-secondary">
            {t("library.year")}
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="rounded-full bg-background-main px-3 py-1.5 text-type-text outline-none border border-utils-divider/50">
              <option value="">{t("library.all")}</option>
              {years.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          {!loading && !error ? <span className="ml-auto text-xs text-type-secondary">{t("library.total", { total })}</span> : null}
        </div>

        {/* 排序：一行横向滚动 */}
        <div className={classNames(scrollRow, "mb-8")}>
          {SORT_OPTIONS.map((option) => (
            <button key={option} type="button" className={chipClass(sort === option)} onClick={() => setSort(option)}>
              {t(`library.sort.${option}`)}
            </button>
          ))}
        </div>

        {/* 结果区 */}
        {error ? (
          <div className="py-16 text-center">
            <p className="text-type-secondary">{t("library.failed")}</p>
            <button
              type="button"
              className="mt-4 rounded-full bg-background-main px-6 py-2 text-sm text-type-text tabbable"
              onClick={() => load(1, false)}>
              {t("library.retry")}
            </button>
          </div>
        ) : items.length === 0 && !loading ? (
          <p className="py-16 text-center text-type-secondary">{t("library.empty")}</p>
        ) : (
          <MediaGrid>
            {items.map((item) => {
              const media = catalogItemToDisplayItem(item);
              return (
                <div key={item.id} className="relative">
                  <MediaCard media={media} linkable={!!item.tmdbId} />
                  {item.remarks ? (
                    <span className="pointer-events-none absolute right-1 top-1 rounded-md bg-mediaCard-badge px-2 py-1 text-xs font-bold text-mediaCard-badgeText">
                      {item.remarks}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </MediaGrid>
        )}

        {/* 加载更多 */}
        <div className="mt-8 flex justify-center pb-24">
          {loading ? (
            <p className="text-sm text-type-secondary">{t("library.loading")}</p>
          ) : !error && items.length > 0 ? (
            items.length < total ? (
              <button
                type="button"
                className="rounded-full bg-background-main px-8 py-2.5 text-sm font-bold text-type-text tabbable border border-utils-divider/50"
                onClick={() => load(page + 1, true)}>
                {t("library.loadMore")}
              </button>
            ) : (
              <p className="text-sm text-type-secondary">{t("library.noMore")}</p>
            )
          ) : null}
        </div>
      </WideContainer>
    </HomeLayout>
  );
}
