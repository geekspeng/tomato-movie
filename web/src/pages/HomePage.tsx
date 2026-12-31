import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";

import { WideContainer } from "@/components/layout/WideContainer";
import { useDebounce } from "@/hooks/useDebounce";
import { useSearchQuery } from "@/hooks/useSearchQuery";
import { HomeLayout } from "@/pages/layouts/HomeLayout";
import { BookmarksPart } from "@/pages/parts/home/BookmarksPart";
import { CatalogHomeSections } from "@/pages/parts/home/CatalogHomeSections";
import { WatchingPart } from "@/pages/parts/home/WatchingPart";
import { SearchListPart } from "@/pages/parts/search/SearchListPart";
import { SearchLoadingPart } from "@/pages/parts/search/SearchLoadingPart";

function useSearch(search: string) {
  const [searching, setSearching] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);

  const debouncedSearch = useDebounce<string>(search, 500);
  useEffect(() => {
    setSearching(search !== "");
    setLoading(search !== "");
  }, [search]);
  useEffect(() => {
    setLoading(false);
  }, [debouncedSearch]);

  return {
    loading,
    searching,
  };
}

/**
 * 首页（vidhub 式）：顶部导航自带搜索，正文直接是轮播 + 各板块；
 * 旧的问候语大标题 + 大搜索框 hero 已移除（搜索统一走导航栏）。
 * /browse/:query 搜索结果页复用本页的 searching 分支。
 */
export function HomePage() {
  const { t } = useTranslation();
  const searchParams = useSearchQuery();
  const [search] = searchParams;
  const s = useSearch(search);

  return (
    <HomeLayout showBg={s.searching}>
      <Helmet>
        <title>{t("global.name")}</title>
      </Helmet>
      <WideContainer ultraWide>
        <div className="pt-36 md:pt-24">
          {s.loading ? (
            <SearchLoadingPart />
          ) : s.searching ? (
            <SearchListPart searchQuery={search} />
          ) : (
            <>
              <CatalogHomeSections />
              <WatchingPart />
              <BookmarksPart />
            </>
          )}
        </div>
      </WideContainer>
    </HomeLayout>
  );
}
