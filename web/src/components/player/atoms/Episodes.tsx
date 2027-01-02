import classNames from "classnames";
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsync } from "react-use";

import { getMetaFromId } from "@/backend/metadata/getmeta";
import { MWMediaType, MWSeasonMeta } from "@/backend/metadata/types/mw";
import { ProgressRing } from "@/components/layout/ProgressRing";
import { OverlayAnchor } from "@/components/overlays/OverlayAnchor";
import { Overlay } from "@/components/overlays/OverlayDisplay";
import { OverlayPage } from "@/components/overlays/OverlayPage";
import { OverlayRouter } from "@/components/overlays/OverlayRouter";
import { usePlayerMeta } from "@/components/player/hooks/usePlayerMeta";
import { VideoPlayerButton } from "@/components/player/internals/Button";
import { Menu } from "@/components/player/internals/ContextMenu";
import { useOverlayRouter } from "@/hooks/useOverlayRouter";
import { PlayerMeta } from "@/stores/player/slices/source";
import { usePlayerStore } from "@/stores/player/store";
import { useProgressStore } from "@/stores/progress";

import { hasAired } from "../utils/aired";

function CenteredText(props: { children: React.ReactNode }) {
  return <div className="h-full w-full flex justify-center items-center p-8 text-center">{props.children}</div>;
}

function useSeasonData(mediaId: string, seasonId: string) {
  const [seasons, setSeason] = useState<MWSeasonMeta[] | null>(null);

  const state = useAsync(async () => {
    const data = await getMetaFromId(MWMediaType.SERIES, mediaId, seasonId);
    if (data?.meta.type !== MWMediaType.SERIES) return null;
    setSeason(data.meta.seasons);
    return {
      season: data.meta.seasonData,
      fullData: data,
    };
  }, [mediaId, seasonId]);

  return [state, seasons] as const;
}

function SeasonsView({ selectedSeason, setSeason }: { selectedSeason: string; setSeason: (id: string) => void }) {
  const { t } = useTranslation();
  const meta = usePlayerStore((s) => s.meta);
  const [loadingState, seasons] = useSeasonData(meta?.tmdbId ?? "", selectedSeason);

  let content: ReactNode = null;
  if (seasons) {
    content = (
      <Menu.Section className="pb-6">
        {seasons?.map((season) => {
          return (
            <Menu.ChevronLink key={season.id} onClick={() => setSeason(season.id)}>
              {season.title}
            </Menu.ChevronLink>
          );
        })}
      </Menu.Section>
    );
  } else if (loadingState.error) content = <CenteredText>{t("player.menus.episodes.loadingError")}</CenteredText>;
  else if (loadingState.loading) content = <CenteredText>{t("player.menus.episodes.loadingList")}</CenteredText>;

  return (
    <Menu.CardWithScrollable>
      <Menu.Title>{meta?.title ?? t("player.menus.episodes.loadingTitle")}</Menu.Title>
      {content}
    </Menu.CardWithScrollable>
  );
}

function EpisodesView({
  id,
  selectedSeason,
  onSeasonChange,
  onChange,
}: {
  id: string;
  selectedSeason: string;
  onSeasonChange: (seasonId: string) => void;
  onChange?: (meta: PlayerMeta) => void;
}) {
  const { t } = useTranslation();
  const router = useOverlayRouter(id);
  const { setPlayerMeta } = usePlayerMeta();
  const meta = usePlayerStore((s) => s.meta);
  const [loadingState, seasons] = useSeasonData(meta?.tmdbId ?? "", selectedSeason);
  const progress = useProgressStore();

  const playEpisode = useCallback(
    (episodeId: string) => {
      if (loadingState.value) {
        const newData = setPlayerMeta(loadingState.value.fullData, episodeId);
        if (newData) onChange?.(newData);
      }
      // prevent router clear here, otherwise its done double
      // player already switches route after meta change
      router.close(true);
    },
    [setPlayerMeta, loadingState, router, onChange],
  );

  const episodes = loadingState.value?.season.episodes ?? [];

  if (!meta?.tmdbId) return null;

  let content: ReactNode = null;
  if (loadingState.error) content = <CenteredText>{t("player.menus.episodes.loadingError")}</CenteredText>;
  else if (loadingState.loading) content = <CenteredText>{t("player.menus.episodes.loadingList")}</CenteredText>;
  else if (loadingState.value) {
    const hasUnairedEpisodes = loadingState.value.season.episodes.some((ep) => !hasAired(ep.air_date));
    content = (
      <Menu.ScrollToActiveSection className="pb-6">
        {episodes.length === 0 ? <Menu.TextDisplay title="No episodes found">{t("player.menus.episodes.emptyState")}</Menu.TextDisplay> : null}
        {episodes.map((ep) => {
          const episodeProgress = progress.items[meta?.tmdbId]?.episodes?.[ep.id];
          const isActive = ep.id === meta?.episode?.tmdbId;
          const clickable = hasAired(ep.air_date);

          let rightSide;
          if (episodeProgress) {
            const percentage = (episodeProgress.progress.watched / episodeProgress.progress.duration) * 100;
            rightSide = <ProgressRing className="h-[18px] w-[18px] text-white" percentage={percentage > 90 ? 100 : percentage} />;
          }

          // 无背景无边框的纯文字行：集数与标题融合，当前集用主题色文字标识
          return (
            <button
              key={ep.id}
              type="button"
              data-active-link={isActive || undefined}
              onClick={() => clickable && playEpisode(ep.id)}
              className={classNames(
                "flex w-full -ml-3 items-center py-2 px-3 text-left rounded-lg transition-colors",
                clickable ? "cursor-pointer tabbable hover:bg-video-context-hoverColor hover:bg-opacity-50" : "cursor-default",
                isActive
                  ? "text-video-context-type-accent font-semibold"
                  : clickable
                    ? "text-video-context-type-main"
                    : "text-video-context-type-main text-opacity-25",
              )}>
              <div className="flex w-full items-center space-x-3">
                <span className="flex-shrink-0 font-medium">{t("player.menus.episodes.episodeBadge", { episode: ep.number })}</span>
                <span className="line-clamp-1 break-all font-medium">{ep.title || t("player.menus.episodes.episodeBadge", { episode: ep.number })}</span>
                <span className="ml-auto flex-shrink-0">{rightSide}</span>
              </div>
            </button>
          );
        })}
        {hasUnairedEpisodes ? <p>{t("player.menus.episodes.unairedEpisodes")}</p> : null}
      </Menu.ScrollToActiveSection>
    );
  }

  return (
    <Menu.CardWithScrollable>
      {/* 固定头：选集标题 + 季 chips（多季时） */}
      <div className="pb-1">
        <Menu.Title>选集</Menu.Title>
        {seasons && seasons.length > 1 ? (
          <div className="mt-2 flex gap-1.5 overflow-x-auto px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {seasons.map((season) => (
              <button
                key={season.id}
                type="button"
                onClick={() => onSeasonChange(season.id)}
                className={classNames(
                  "tabbable flex-shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                  season.id === selectedSeason
                    ? "bg-video-context-buttons-active text-white"
                    : "text-video-context-type-main hover:bg-video-context-hoverColor",
                )}>
                {season.title}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {content}
    </Menu.CardWithScrollable>
  );
}

function EpisodesOverlay({ id, onChange }: { id: string; onChange?: (meta: PlayerMeta) => void }) {
  const router = useOverlayRouter(id);
  const meta = usePlayerStore((s) => s.meta);
  const [selectedSeason, setSelectedSeason] = useState("");

  const lastActiveState = useRef(false);
  useEffect(() => {
    if (lastActiveState.current === router.isRouterActive) return;
    lastActiveState.current = router.isRouterActive;
    setSelectedSeason(meta?.season?.tmdbId ?? "");
  }, [meta, selectedSeason, setSelectedSeason, router.isRouterActive]);

  const setSeason = useCallback((seasonId: string) => {
    setSelectedSeason(seasonId);
  }, []);

  return (
    <Overlay id={id}>
      <OverlayRouter id={id}>
        <OverlayPage id={id} path="/" width={343} height={431}>
          <SeasonsView setSeason={setSeason} selectedSeason={selectedSeason} />
        </OverlayPage>
        <OverlayPage id={id} path="/episodes" width={343} height={520}>
          {selectedSeason.length > 0 ? <EpisodesView selectedSeason={selectedSeason} id={id} onSeasonChange={setSeason} onChange={onChange} /> : null}
        </OverlayPage>
      </OverlayRouter>
    </Overlay>
  );
}

interface EpisodesProps {
  onChange?: (meta: PlayerMeta) => void;
}

export function EpisodesRouter(props: EpisodesProps) {
  return <EpisodesOverlay onChange={props.onChange} id="episodes" />;
}

export function Episodes() {
  const { t } = useTranslation();
  const router = useOverlayRouter("episodes");
  const setHasOpenOverlay = usePlayerStore((s) => s.setHasOpenOverlay);
  const type = usePlayerStore((s) => s.meta?.type);

  useEffect(() => {
    setHasOpenOverlay(router.isRouterActive);
  }, [setHasOpenOverlay, router.isRouterActive]);
  if (type !== "show") return null;

  return (
    <OverlayAnchor id={router.id}>
      <VideoPlayerButton onClick={() => router.open("/episodes")} className="px-2">
        <span className="text-[13px] font-semibold text-white">{t("player.menus.episodes.button")}</span>
      </VideoPlayerButton>
    </OverlayAnchor>
  );
}
