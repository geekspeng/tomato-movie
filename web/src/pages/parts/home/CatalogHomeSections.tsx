import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { catalogItemToMediaItem, fetchCatalogHome, getCatalogUrl } from "@/backend/helpers/catalogApi";
import type { CatalogListItem } from "@/backend/helpers/catalogApi";
import { Icons } from "@/components/Icon";
import { SectionHeading } from "@/components/layout/SectionHeading";
import { MediaCard } from "@/components/media/MediaCard";
import { MediaGrid } from "@/components/media/MediaGrid";
import { MediaItem } from "@/utils/mediaTypes";

function CatalogRow(props: { title: string; icon: Icons; items: CatalogListItem[] }) {
  const { t } = useTranslation();

  // 只展示匹配了 TMDB 的条目（可跳转详情），并按 tmdbId 去重（同一部片可能来自多个源）
  const matched = useMemo(() => {
    const seen = new Set<string>();
    const output: MediaItem[] = [];
    props.items.forEach((item) => {
      const media = catalogItemToMediaItem(item);
      if (!media || seen.has(media.id)) return;
      seen.add(media.id);
      output.push(media);
    });
    return output;
  }, [props.items]);

  if (matched.length === 0) return null;

  return (
    <div className="mb-16">
      <SectionHeading title={props.title} icon={props.icon}>
        <Link to="/library" className="text-sm text-type-secondary hover:text-type-text tabbable">
          {t("home.catalog.seeAll")}
        </Link>
      </SectionHeading>
      <MediaGrid>
        {matched.map((media) => (
          <MediaCard key={`${media.type}-${media.id}`} media={media} linkable />
        ))}
      </MediaGrid>
    </div>
  );
}

export function CatalogHomeSections() {
  const { t } = useTranslation();
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchCatalogHome>> | null>(null);

  useEffect(() => {
    if (!getCatalogUrl()) return;
    let alive = true;
    fetchCatalogHome()
      .then((home) => {
        if (alive) setData(home);
      })
      .catch(() => {
        // 片库不可用时静默隐藏区块，不影响首页其余内容
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!data) return null;

  return (
    <>
      <CatalogRow title={t("home.catalog.recent")} icon={Icons.CLOCK} items={data.recent} />
      <CatalogRow title={t("home.catalog.hot")} icon={Icons.PLAY} items={data.hot} />
    </>
  );
}
