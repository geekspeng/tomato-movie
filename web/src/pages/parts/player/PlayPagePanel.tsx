import classNames from "classnames";
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsync } from "react-use";

import { getCatalogStreamSources } from "@/backend/helpers/catalogApi";
import { getMetaFromId } from "@/backend/metadata/getmeta";
import { MWMediaType } from "@/backend/metadata/types/mw";
import { TMDBContentTypes } from "@/backend/metadata/types/tmdb";
import { getMediaDetails } from "@/backend/metadata/tmdb";
import { Button } from "@/components/buttons/Button";
import { Icon, Icons } from "@/components/Icon";
import { Loading } from "@/components/layout/Loading";
import { DotList } from "@/components/text/DotList";
import { usePlayerMeta } from "@/components/player/hooks/usePlayerMeta";
import { useSourceScraping } from "@/components/player/hooks/useSourceSelection";
import { hasAired } from "@/components/player/utils/aired";
import { PlayerMeta } from "@/stores/player/slices/source";
import { usePlayerStore } from "@/stores/player/store";
import { useProgressStore } from "@/stores/progress";

function CenteredText(props: { children: ReactNode }) {
  return <div className="flex h-full w-full items-center justify-center p-6 text-center text-sm text-type-secondary">{props.children}</div>;
}

/** 剧集横向选集条：横向滚动 + 鼠标按住拖动（触摸设备原生滚动），当前集高亮 + 观看进度线 */
function EpisodeStrip(props: {
  episodes: Array<{ id: string; number: number; title: string; airDate?: string }>;
  activeEpisodeId?: string;
  onSelect: (episodeId: string) => void;
}) {
  const { t } = useTranslation();
  const tmdbId = usePlayerStore((s) => s.meta?.tmdbId);
  const progressItems = useProgressStore((s) => s.items);
  const stripRef = useRef<HTMLDivElement>(null);
  const drag = useRef({ down: false, startX: 0, scrollLeft: 0, moved: false });

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !stripRef.current) return;
    drag.current = { down: true, startX: e.clientX, scrollLeft: stripRef.current.scrollLeft, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current.down || !stripRef.current) return;
    const dx = e.clientX - drag.current.startX;
    if (Math.abs(dx) > 4) drag.current.moved = true;
    stripRef.current.scrollLeft = drag.current.scrollLeft - dx;
  };
  const endDrag = () => {
    drag.current.down = false;
  };
  const onClickCapture = (e: React.MouseEvent) => {
    if (drag.current.moved) {
      e.preventDefault();
      e.stopPropagation();
      drag.current.moved = false;
    }
  };

  return (
    <div
      ref={stripRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerLeave={endDrag}
      onClickCapture={onClickCapture}
      className="flex w-full cursor-grab gap-2 overflow-x-auto pb-2 active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {props.episodes.map((ep) => {
        const aired = !!ep.airDate && hasAired(ep.airDate);
        const active = ep.id === props.activeEpisodeId;
        const episodeProgress = tmdbId ? progressItems[tmdbId]?.episodes?.[ep.id] : undefined;
        const watchedPct = episodeProgress
          ? Math.min(100, (episodeProgress.progress.watched / episodeProgress.progress.duration) * 100)
          : 0;
        return (
          <button
            key={ep.id}
            type="button"
            title={aired ? ep.title : t("player.menus.episodes.unairedEpisodes")}
            disabled={!aired}
            onClick={() => props.onSelect(ep.id)}
            className={classNames(
              "relative w-14 flex-shrink-0 overflow-hidden rounded-lg py-2 text-center text-sm font-medium transition-colors",
              aired ? "tabbable" : "cursor-not-allowed opacity-40",
              active ? "bg-theme-primary text-white" : "bg-background-secondary text-type-text hover:bg-white/10",
            )}>
            {String(ep.number).padStart(2, "0")}
            {watchedPct > 2 && !active ? (
              <span className="absolute bottom-0 left-0 h-0.5 bg-theme-primary" style={{ width: `${watchedPct}%` }} />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/**
 * vidhub/主流视频网站式播放页下方面板：标题元信息 + 线路条 + 选集条 + 简介弹窗按钮。
 */
export function PlayPagePanel(props: { onMetaChange?: (meta: PlayerMeta) => void }) {
  const { t } = useTranslation();
  const meta = usePlayerStore((s) => s.meta);
  const sourceId = usePlayerStore((s) => s.sourceId);
  const { setPlayerMeta } = usePlayerMeta();
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>("");

  // 简介数据：按需从 TMDB 拉取
  const tmdbId = meta?.tmdbId;
  const metaType = meta?.type;
  const detailsState = useAsync(async () => {
    if (!showInfoModal || !tmdbId) return null;
    return getMediaDetails<TMDBContentTypes, { overview?: string }>(
      tmdbId,
      metaType === "show" ? TMDBContentTypes.TV : TMDBContentTypes.MOVIE,
    );
  }, [showInfoModal, tmdbId, metaType]);

  // 剧集数据：getMetaFromId 拉全部季 + 当前季分集（收敛成固定形状供 UI 用）
  const seasonData = useAsync(async () => {
    if (meta?.type !== "show" || !meta.tmdbId) return null;
    const seasonId = selectedSeasonId || meta.season?.tmdbId || "";
    if (!seasonId) return null;
    const data = await getMetaFromId(MWMediaType.SERIES, meta.tmdbId, seasonId);
    if (data?.meta.type !== MWMediaType.SERIES) return null;
    return {
      seasons: data.meta.seasons ?? [],
      seasonData: data.meta.seasonData,
      fullData: data,
    };
  }, [meta?.type, meta?.tmdbId, meta?.season?.tmdbId, selectedSeasonId]);

  // 进入播放页时同步当前季
  useEffect(() => {
    setSelectedSeasonId(meta?.season?.tmdbId ?? "");
  }, [meta?.season?.tmdbId]);

  // 换集：与播放器分集浮层同款逻辑（setPlayerMeta + URL replace）
  const playEpisode = useCallback(
    (episodeId: string) => {
      if (seasonData.value) {
        const newData = setPlayerMeta(seasonData.value.fullData, episodeId);
        if (newData) props.onMetaChange?.(newData);
      }
    },
    [seasonData.value, setPlayerMeta, props],
  );

  // 线路列表：片库直连缓存（换线复用 useSourceScraping 的 catalog 快速路径）
  const catalogLines = useMemo(() => getCatalogStreamSources(), [sourceId]);
  const lineSwitch = useSourceScraping(sourceId, "source");

  if (!meta) return null;

  const typeLabel = t(`media.types.${meta.type === "movie" ? "movie" : "show"}`);
  const activeSeasonId = selectedSeasonId || meta.season?.tmdbId || "";
  const currentSeasonEpisodes = seasonData.value?.seasonData.episodes ?? [];

  return (
    <div className="mb-16">
      {/* 标题 + 元信息 */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="text-xl font-bold text-type-text">{meta.title}</h1>
        <DotList className="text-xs" content={[typeLabel, ...(meta.releaseYear ? [String(meta.releaseYear)] : [])]} />
        <Button theme="secondary" className="ml-auto !px-4 !py-1 text-xs" onClick={() => setShowInfoModal(true)}>
          {t("player.infoButton")}
        </Button>
      </div>

      {/* 线路条：片库直连线路 */}
      {catalogLines.length > 0 ? (
        <div className="mt-4">
          <p className="mb-2 text-sm font-semibold text-type-secondary">{t("player.linesLabel")}</p>
          <div className="flex flex-wrap items-center gap-2">
            {catalogLines.map((line) => (
              <button
                key={line.sourceId}
                type="button"
                disabled={lineSwitch.loading}
                onClick={() => lineSwitch.run()}
                className={classNames(
                  "tabbable rounded-full px-4 py-1.5 text-sm font-semibold transition-colors",
                  line.sourceId === sourceId
                    ? "bg-theme-primary text-white"
                    : "bg-background-secondary text-type-dimmed hover:text-white",
                )}>
                {line.name}
              </button>
            ))}
            {lineSwitch.loading ? (
              <span className="text-xs text-type-secondary">{t("library.loading")}</span>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* 选集条：季 + 横向剧集 */}
      {meta.type === "show" ? (
        <div className="mt-5">
          {seasonData.loading ? (
            <CenteredText>{t("player.menus.episodes.loadingList")}</CenteredText>
          ) : seasonData.error ? (
            <CenteredText>{t("player.menus.episodes.loadingError")}</CenteredText>
          ) : seasonData.value ? (
            <>
              {seasonData.value.seasons.length > 1 ? (
                <div className="mb-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {seasonData.value.seasons.map((season) => (
                    <button
                      key={season.id}
                      type="button"
                      onClick={() => setSelectedSeasonId(season.id)}
                      className={classNames(
                        "tabbable flex-shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors",
                        season.id === activeSeasonId
                          ? "bg-theme-primary text-white"
                          : "bg-background-secondary text-type-dimmed hover:text-white",
                      )}>
                      {season.title}
                    </button>
                  ))}
                </div>
              ) : null}
              {currentSeasonEpisodes.length > 0 ? (
                <EpisodeStrip
                  episodes={currentSeasonEpisodes.map((ep) => ({
                    id: ep.id,
                    number: ep.number,
                    title: ep.title,
                    airDate: ep.air_date,
                  }))}
                  activeEpisodeId={meta.episode?.tmdbId}
                  onSelect={playEpisode}
                />
              ) : (
                <CenteredText>{t("player.menus.episodes.emptyState")}</CenteredText>
              )}
            </>
          ) : null}
        </div>
      ) : null}

      {/* 简介弹窗 */}
      {showInfoModal ? (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4"
          onClick={() => setShowInfoModal(false)}>
          <div
            className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-background-main p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-4">
              <h2 className="text-xl font-bold text-white">{meta.title}</h2>
              <button
                type="button"
                onClick={() => setShowInfoModal(false)}
                className="tabbable rounded-full p-1 text-type-secondary transition-colors hover:text-white"
                aria-label="close">
                <Icon icon={Icons.X} />
              </button>
            </div>
            <div className="mb-4">
              <DotList className="text-type-dimmed" content={[typeLabel, ...(meta.releaseYear ? [String(meta.releaseYear)] : [])]} />
            </div>
            {detailsState.loading ? (
              <div className="flex justify-center py-6">
                <Loading />
              </div>
            ) : (
              <p className="whitespace-pre-wrap leading-relaxed text-type-text">
                {detailsState.value?.overview || t("detail.noOverview")}
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
