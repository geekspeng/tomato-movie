import classNames from "classnames";
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsync } from "react-use";

import { getCatalogStreamSources } from "@/backend/helpers/catalogApi";
import { getMetaFromId } from "@/backend/metadata/getmeta";
import { MWMediaType } from "@/backend/metadata/types/mw";
import { TMDBContentTypes } from "@/backend/metadata/types/tmdb";
import { getMediaDetails } from "@/backend/metadata/tmdb";
import { Icon, Icons } from "@/components/Icon";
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
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const drag = useRef({ down: false, startX: 0, scrollLeft: 0, moved: false });
  const lastScrolledRef = useRef("");

  // 仅在「切集」或「集数列表真正变化」时定位到当前集（列表内容键稳定，普通重渲染不触发，
  // 这样手动拖动浏览时不会被强制拉回）
  const episodesKey =
    props.episodes.length > 0 ? `${props.episodes.length}:${props.episodes[0]?.id ?? ""}` : "empty";
  useEffect(() => {
    const key = `${props.activeEpisodeId}@${episodesKey}`;
    if (!props.activeEpisodeId || lastScrolledRef.current === key) return;
    lastScrolledRef.current = key;
    requestAnimationFrame(() => activeRef.current?.scrollIntoView({ inline: "center", block: "nearest" }));
  }, [props.activeEpisodeId, episodesKey]);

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
            ref={active ? (el) => (activeRef.current = el) : undefined}
            title={aired ? ep.title : t("player.menus.episodes.unairedEpisodes")}
            disabled={!aired}
            onClick={() => props.onSelect(ep.id)}
            className={classNames(
              "relative flex w-36 flex-shrink-0 items-center gap-2 overflow-hidden rounded-lg px-2.5 py-2 text-left transition-colors",
              aired ? "tabbable" : "cursor-not-allowed opacity-40",
              active ? "bg-buttons-purple text-white" : "bg-background-secondary text-type-text hover:bg-white/10",
            )}>
            <span className="flex-shrink-0 text-sm font-bold">{String(ep.number).padStart(2, "0")}</span>
            <span
              className={classNames("min-w-0 flex-1 truncate text-xs", active ? "text-white/90" : "text-type-text")}
              title={ep.title}>
              {ep.title || t("player.menus.episodes.episodeBadge", { episode: ep.number })}
            </span>
            {watchedPct > 2 && !active ? (
              <span className="absolute bottom-0 left-0 h-0.5 bg-buttons-purple" style={{ width: `${watchedPct}%` }} />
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
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>("");
  const [overviewExpanded, setOverviewExpanded] = useState(false);

  // 简介数据：进入播放页即拉取（网关 TMDB 代理有 5 分钟缓存）
  const tmdbId = meta?.tmdbId;
  const metaType = meta?.type;
  const detailsState = useAsync(async () => {
    if (!tmdbId) return null;
    return getMediaDetails<TMDBContentTypes, { overview?: string }>(
      tmdbId,
      metaType === "show" ? TMDBContentTypes.TV : TMDBContentTypes.MOVIE,
    );
  }, [tmdbId, metaType]);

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

  // 非全屏选集条：50 集/段分类（1-50 / 51-100…），默认定位当前集所在段
  const currentSeasonEpisodes = seasonData.value?.seasonData.episodes ?? [];
  const stripRanges = useMemo(() => {
    const out: Array<{ label: string; from: number; to: number }> = [];
    for (let i = 0; i < currentSeasonEpisodes.length; i += 50) {
      const chunk = currentSeasonEpisodes.slice(i, i + 50);
      out.push({
        label: `${chunk[0].number}-${chunk[chunk.length - 1].number}`,
        from: chunk[0].number,
        to: chunk[chunk.length - 1].number,
      });
    }
    return out;
  }, [currentSeasonEpisodes]);
  const [stripRangeIdx, setStripRangeIdx] = useState(0);
  const activeEpNumber = meta?.episode?.number;
  useEffect(() => {
    // 季/集变化时定位到当前集所在段（用户手动切换段后不强制拉回）
    if (!activeEpNumber || stripRanges.length === 0) return;
    const idx = stripRanges.findIndex((r) => activeEpNumber >= r.from && activeEpNumber <= r.to);
    setStripRangeIdx(idx === -1 ? 0 : idx);
  }, [activeEpNumber, stripRanges]);
  const shownStripEpisodes = useMemo(() => {
    const r = stripRanges[Math.min(stripRangeIdx, stripRanges.length - 1)];
    if (!r) return currentSeasonEpisodes;
    return currentSeasonEpisodes.filter((ep) => ep.number >= r.from && ep.number <= r.to);
  }, [stripRanges, stripRangeIdx, currentSeasonEpisodes]);

  if (!meta) return null;

  const typeLabel = t(`media.types.${meta.type === "movie" ? "movie" : "show"}`);
  const activeSeasonId = selectedSeasonId || meta.season?.tmdbId || "";

  return (
    <div className="mb-16">
      {/* 标题 + 元信息 */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="text-xl font-bold text-type-text">{meta.title}</h1>
        <DotList className="text-xs" content={[typeLabel, ...(meta.releaseYear ? [String(meta.releaseYear)] : [])]} />
      </div>

      {/* 简介：默认折叠两行，点击展开/收起 */}
      <div className="mt-2 max-w-3xl">
        {detailsState.loading ? null : (
          <>
            <p
              onClick={() => setOverviewExpanded((v) => !v)}
              className={classNames(
                "cursor-pointer text-sm leading-relaxed text-type-secondary",
                !overviewExpanded && "line-clamp-2",
              )}>
              {detailsState.value?.overview || t("detail.noOverview")}
            </p>
            <button
              type="button"
              onClick={() => setOverviewExpanded((v) => !v)}
              className="mt-1 flex items-center gap-1 text-xs text-type-secondary tabbable hover:text-type-text">
              <Icon icon={overviewExpanded ? Icons.CHEVRON_UP : Icons.CHEVRON_DOWN} />
              {overviewExpanded ? t("player.overviewCollapse") : t("player.overviewExpand")}
            </button>
          </>
        )}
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
                    ? "bg-buttons-purple text-white"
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
                          ? "bg-buttons-purple text-white"
                          : "bg-background-secondary text-type-dimmed hover:text-white",
                      )}>
                      {season.title}
                    </button>
                  ))}
                </div>
              ) : null}
              {/* 非全屏选集条：范围分类（1-50 / 51-100…），默认定位当前集所在段 */}
              {stripRanges.length > 1 ? (
                <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {stripRanges.map((range, i) => (
                    <button
                      key={range.label}
                      type="button"
                      onClick={() => setStripRangeIdx(i)}
                      className={classNames(
                        "tabbable flex-shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                        i === Math.min(stripRangeIdx, stripRanges.length - 1)
                          ? "bg-buttons-purple text-white"
                          : "bg-background-secondary text-type-dimmed hover:text-white",
                      )}>
                      {range.label}
                    </button>
                  ))}
                </div>
              ) : null}
              {currentSeasonEpisodes.length > 0 ? (
                <EpisodeStrip
                  episodes={shownStripEpisodes.map((ep) => ({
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

      {/* 简介弹窗已移除：简介折叠显示在标题下方 */}
    </div>
  );
}
