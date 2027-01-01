import classNames from "classnames";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";

import { fetchCatalogList, getCatalogUrl } from "@/backend/helpers/catalogApi";
import type { CatalogListItem } from "@/backend/helpers/catalogApi";
import { WideContainer } from "@/components/layout/WideContainer";
import { CatalogCard, CatalogGrid } from "@/components/media/CatalogCard";
import { HomeLayout } from "@/pages/layouts/HomeLayout";

const TYPE_OPTIONS = ["", "movie", "show", "anime", "variety"] as const;
const SORT_OPTIONS = ["time", "score", "hits"] as const;
const AREA_OPTIONS = ["", "大陆", "香港", "台湾", "美国", "韩国", "日本", "英国", "泰国", "法国", "印度"] as const;
const PAGE_SIZE = 24;

/** vidhub 式片种细分：按当前大类的常见子类型做 cat 模糊过滤（源站分类词各异，用短词 LIKE 命中） */
const GENRE_OPTIONS: Record<string, string[]> = {
  movie: ["动作", "喜剧", "爱情", "科幻", "恐怖", "剧情", "战争", "犯罪", "惊悚", "奇幻"],
  show: ["古装", "武侠", "都市", "家庭", "悬疑", "喜剧", "爱情", "历史", "战争", "短剧"],
  anime: ["玄幻", "冒险", "战斗", "恋爱", "搞笑", "科幻", "机战", "运动"],
  variety: ["真人秀", "脱口秀", "访谈", "音乐", "晚会", "选秀"],
};

/**
 * 片库/分类页：参考 vidhub 分类页——标题 + 子类型/地区/年份筛选 + 网格。
 * 大类切换走顶部导航（/library?type=X），页面内不重复类型导航和搜索框。
 */
export default function LibraryPage() {
  const { t } = useTranslation();
  const enabled = !!getCatalogUrl();
  const [searchParams, setSearchParams] = useSearchParams();

  // 类型从 URL 读取（导航栏分类链接 /library?type=movie 直达对应片库）；页内分类 chips 可切换
  const urlType = TYPE_OPTIONS.find((option) => option === searchParams.get("type")) ?? "";
  const switchType = (value: string) => {
    setSearchParams(value ? { type: value } : {}, { replace: true });
  };
  const [cat, setCat] = useState<string>("");
  const [year, setYear] = useState<string>("");
  const [area, setArea] = useState<string>("");
  const [sort, setSort] = useState<string>("time");

  // 切大类时清空子类型筛选
  useEffect(() => {
    setCat("");
  }, [urlType]);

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
        const result = await fetchCatalogList({
          type: urlType || undefined,
          cat: cat || undefined,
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
    [urlType, cat, year, area, sort],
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
        <title>{t(urlType ? `library.type.${urlType}` : "library.title")}</title>
      </Helmet>
      <WideContainer ultraWide>
        {/* 从导航点分类进来直接上筛选，不再重复大类标题（导航本身已高亮）；仅无类型的片库视图保留标题 */}
        <div className="pt-36 md:pt-24">
          {!urlType ? <h1 className="mb-6 text-3xl font-bold text-type-text">{t("library.title")}</h1> : null}

          {/* 分类 chips（第一行：大类切换，和地区/年份同款展开式） */}
          <div className={classNames(scrollRow, "mb-2")}>
            <span className="mr-1 flex-shrink-0 text-sm text-type-secondary">{t("library.categoryLabel")}</span>
            {TYPE_OPTIONS.map((option) => (
              <button key={option || "all"} type="button" className={chipClass(urlType === option)} onClick={() => switchType(option)}>
                {t(option ? `library.type.${option}` : "library.all")}
              </button>
            ))}
          </div>

          {/* 子类型 chips（vidhub 分类页式，cat 模糊过滤） */}
          {urlType && GENRE_OPTIONS[urlType] ? (
            <div className={classNames(scrollRow, "mb-2")}>
              <span className="mr-1 flex-shrink-0 text-sm text-type-secondary">{t("library.genreLabel")}</span>
              <button type="button" className={chipClass(cat === "")} onClick={() => setCat("")}>
                {t("library.all")}
              </button>
              {GENRE_OPTIONS[urlType].map((genre) => (
                <button key={genre} type="button" className={chipClass(cat === genre)} onClick={() => setCat(genre)}>
                  {genre}
                </button>
              ))}
            </div>
          ) : null}

          {/* 地区 chips（与子类型同款展开式，不再用下拉框） */}
          <div className={classNames(scrollRow, "mb-2")}>
            <span className="mr-1 flex-shrink-0 text-sm text-type-secondary">{t("library.area")}</span>
            {AREA_OPTIONS.map((option) => (
              <button key={option || "all"} type="button" className={chipClass(area === option)} onClick={() => setArea(option)}>
                {option || t("library.all")}
              </button>
            ))}
          </div>

          {/* 年份 chips */}
          <div className={classNames(scrollRow, "mb-2")}>
            <span className="mr-1 flex-shrink-0 text-sm text-type-secondary">{t("library.year")}</span>
            <button type="button" className={chipClass(year === "")} onClick={() => setYear("")}>
              {t("library.all")}
            </button>
            {years.map((option) => (
              <button key={option} type="button" className={chipClass(year === String(option))} onClick={() => setYear(String(option))}>
                {option}
              </button>
            ))}
          </div>

          {/* 排序 + 总数 */}
          <div className={classNames(scrollRow, "mb-8")}>
            <span className="mr-1 flex-shrink-0 text-sm text-type-secondary">{t("library.sortLabel")}</span>
            {SORT_OPTIONS.map((option) => (
              <button key={option} type="button" className={chipClass(sort === option)} onClick={() => setSort(option)}>
                {t(`library.sort.${option}`)}
              </button>
            ))}
            {!loading && !error ? <span className="ml-auto flex-shrink-0 pl-3 text-xs text-type-secondary">{t("library.total", { total })}</span> : null}
          </div>

          {/* 结果区 */}
          {error ? (
            <div className="py-16 text-center">
              <p className="text-type-secondary">{t("library.failed")}</p>
              <button type="button" className="mt-4 rounded-full bg-background-main px-6 py-2 text-sm text-type-text tabbable" onClick={() => load(1, false)}>
                {t("library.retry")}
              </button>
            </div>
          ) : items.length === 0 && !loading ? (
            <p className="py-16 text-center text-type-secondary">{t("library.empty")}</p>
          ) : (
            <CatalogGrid>
              {items.map((item) => (
                <CatalogCard key={item.id} item={item} />
              ))}
            </CatalogGrid>
          )}

          {/* 加载更多 */}
          <div className="mt-8 flex justify-center pb-24">
            {loading ? (
              <p className="text-sm text-type-secondary">{t("library.loading")}</p>
            ) : !error && items.length > 0 ? (
              items.length < total ? (
                <button
                  type="button"
                  className="rounded-full border border-utils-divider/50 bg-background-main px-8 py-2.5 text-sm font-bold text-type-text tabbable"
                  onClick={() => load(page + 1, true)}>
                  {t("library.loadMore")}
                </button>
              ) : (
                <p className="text-sm text-type-secondary">{t("library.noMore")}</p>
              )
            ) : null}
          </div>
        </div>
      </WideContainer>
    </HomeLayout>
  );
}
