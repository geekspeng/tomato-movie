import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useAsync } from "react-use";

import { getMetaFromId } from "@/backend/metadata/getmeta";
import { MWMediaType, MWSeasonMeta } from "@/backend/metadata/types/mw";
import { Icon, Icons } from "@/components/Icon";
import { VideoPlayerButton } from "@/components/player/internals/Button";
import { usePlayerMeta } from "@/components/player/hooks/usePlayerMeta";
import { PlayerMeta } from "@/stores/player/slices/source";
import { usePlayerStore } from "@/stores/player/store";
import { usePreferencesStore } from "@/stores/preferences";
import { useProgressStore } from "@/stores/progress";
import { isAutoplayAllowed } from "@/utils/autoplay";

import { hasAired } from "../utils/aired";

function useSeasons(mediaId: string | undefined, isLastEpisode: boolean = false) {
  const state = useAsync(async () => {
    if (isLastEpisode) {
      if (!mediaId) return null;
      const data = await getMetaFromId(MWMediaType.SERIES, mediaId);
      if (data?.meta.type !== MWMediaType.SERIES) return null;
      return data.meta.seasons;
    }
  }, [mediaId, isLastEpisode]);

  return state;
}

function useNextSeasonEpisode(nextSeason: MWSeasonMeta | undefined, mediaId: string | undefined) {
  const state = useAsync(async () => {
    if (nextSeason) {
      if (!mediaId) return null;
      const data = await getMetaFromId(MWMediaType.SERIES, mediaId, nextSeason?.id);
      if (data?.meta.type !== MWMediaType.SERIES) return null;

      const nextSeasonEpisodes = data?.meta?.seasonData?.episodes
        .filter((episode) => hasAired(episode.air_date))
        .map((episode) => ({
          number: episode.number,
          title: episode.title,
          tmdbId: episode.id,
        }));

      if (nextSeasonEpisodes.length > 0) return nextSeasonEpisodes[0];
    }
  }, [mediaId, nextSeason?.id]);
  return state;
}

/** 下一集逻辑（底栏图标与自动连播共用） */
function useNextEpisodeLogic(onChange?: (meta: PlayerMeta) => void) {
  const meta = usePlayerStore((s) => s.meta);
  const { setDirectMeta } = usePlayerMeta();
  const setShouldStartFromBeginning = usePlayerStore((s) => s.setShouldStartFromBeginning);
  const updateItem = useProgressStore((s) => s.updateItem);

  const isLastEpisode = !meta?.episode?.number || !meta?.episodes?.at(-1)?.number ? false : meta.episode.number === meta.episodes.at(-1)!.number;

  const seasons = useSeasons(meta?.tmdbId, isLastEpisode);
  const nextSeason = seasons.value?.find((season) => season.number === (meta?.season?.number ?? 0) + 1);
  const nextSeasonEpisode = useNextSeasonEpisode(nextSeason, meta?.tmdbId);
  const nextEp = isLastEpisode ? nextSeasonEpisode.value : meta?.episodes?.find((v) => v.number === (meta?.episode?.number ?? 0) + 1);

  const loadNextEpisode = useCallback(() => {
    if (!meta || !nextEp) return;
    const metaCopy = { ...meta };
    metaCopy.episode = nextEp;
    metaCopy.season =
      isLastEpisode && nextSeason
        ? {
            ...nextSeason,
            tmdbId: nextSeason.id,
          }
        : metaCopy.season;
    setShouldStartFromBeginning(true);
    setDirectMeta(metaCopy);
    onChange?.(metaCopy);
    const defaultProgress = { duration: 0, watched: 0 };
    updateItem({
      meta: metaCopy,
      progress: defaultProgress,
    });
  }, [setDirectMeta, nextEp, meta, onChange, setShouldStartFromBeginning, updateItem, isLastEpisode, nextSeason]);

  return { meta, nextEp, isLastEpisode, nextSeason, loadNextEpisode };
}

/** 底栏下一集按钮（进度条左侧），仅剧集且有下一集时显示；无浮窗、无文字提示 */
export function NextEpisodeBar() {
  const { t } = useTranslation();
  const metaType = usePlayerStore((s) => s.meta?.type);
  const duration = usePlayerStore((s) => s.progress.duration);
  const time = usePlayerStore((s) => s.progress.time);
  const enableAutoplay = usePreferencesStore((s) => s.enableAutoplay);
  const { meta, nextEp, loadNextEpisode } = useNextEpisodeLogic();
  const hasAutoplayed = useRef(false);

  // 自动连播（需在设置中开启且环境允许）：临近结尾静默切下一集
  useEffect(() => {
    if (!enableAutoplay || metaType !== "show") return;
    const onePercent = duration / 100;
    const isEnding = time >= duration - onePercent && duration !== 0;

    if (duration === 0) hasAutoplayed.current = false;
    if (isEnding && isAutoplayAllowed() && !hasAutoplayed.current) {
      hasAutoplayed.current = true;
      loadNextEpisode();
    }
  }, [duration, enableAutoplay, loadNextEpisode, metaType, time]);

  if (metaType !== "show" || !meta?.episode || !nextEp) return null;

  return (
    <VideoPlayerButton onClick={loadNextEpisode} title={t("player.nextEpisode.next")}>
      <Icon icon={Icons.SKIP_EPISODE} />
    </VideoPlayerButton>
  );
}
