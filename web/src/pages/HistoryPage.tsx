import { useAutoAnimate } from "@formkit/auto-animate/react";
import { useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";

import { EditButton } from "@/components/buttons/EditButton";
import { Icons } from "@/components/Icon";
import { WideContainer } from "@/components/layout/WideContainer";
import { MediaGrid } from "@/components/media/MediaGrid";
import { WatchedMediaCard } from "@/components/media/WatchedMediaCard";
import { HomeLayout } from "@/pages/layouts/HomeLayout";
import { useProgressStore } from "@/stores/progress";
import { shouldShowProgress } from "@/stores/progress/utils";
import { MediaItem } from "@/utils/mediaTypes";

/**
 * 观看记录：浏览器本地保存的播放进度（progress store），按最近观看排序。
 * 不含任何云端数据 —— 换设备/清浏览器数据即清空。
 */
export default function HistoryPage() {
  const { t } = useTranslation();
  const progressItems = useProgressStore((s) => s.items);
  const removeItem = useProgressStore((s) => s.removeItem);
  const [editing, setEditing] = useState(false);
  const [gridRef] = useAutoAnimate<HTMLDivElement>();

  const items = useMemo(() => {
    const output: MediaItem[] = [];
    Object.entries(progressItems)
      .filter((entry) => shouldShowProgress(entry[1]).show)
      .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
      .forEach((entry) => {
        output.push({ id: entry[0], ...entry[1] });
      });
    return output;
  }, [progressItems]);

  return (
    <HomeLayout showBg>
      <Helmet>
        <title>{t("history.title")}</title>
      </Helmet>
      <WideContainer ultraWide>
        <div className="mb-6 mt-40 flex items-center justify-between md:mt-28">
          <h1 className="text-3xl font-bold text-type-text">{t("history.title")}</h1>
          {items.length > 0 ? <EditButton editing={editing} onEdit={setEditing} /> : null}
        </div>
        {items.length === 0 ? (
          <p className="py-24 text-center text-type-secondary">{t("history.empty")}</p>
        ) : (
          <MediaGrid ref={gridRef}>
            {items.map((v) => (
              <WatchedMediaCard key={v.id} media={v} closable={editing} onClose={() => removeItem(v.id)} />
            ))}
          </MediaGrid>
        )}
        <p className="mb-16 mt-8 text-center text-xs text-type-secondary">{t("history.localOnly")}</p>
      </WideContainer>
    </HomeLayout>
  );
}
