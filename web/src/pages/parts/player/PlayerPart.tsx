import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { BrandPill } from "@/components/layout/BrandPill";
import { Icon, Icons } from "@/components/Icon";
import { Player } from "@/components/player";
import { useSourceErrorRevert } from "@/components/player/hooks/useSourceSelection";
import { useShouldShowControls } from "@/components/player/hooks/useShouldShowControls";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useLastNonPlayerLink } from "@/stores/history";
import { PlayerMeta, playerStatus } from "@/stores/player/slices/source";
import { usePlayerStore } from "@/stores/player/store";

export interface PlayerPartProps {
  children?: ReactNode;
  /** 保留兼容旧调用，但返回按钮已移除（用浏览器返回/手机滑动手势） */
  backUrl?: string;
  onLoad?: () => void;
  onMetaChange?: (meta: PlayerMeta) => void;
}

export function PlayerPart(props: PlayerPartProps) {
  const { showTargets, showTouchTargets } = useShouldShowControls();
  const status = usePlayerStore((s) => s.status);
  const { t } = useTranslation();
  const { isMobile } = useIsMobile();
  const isLoading = usePlayerStore((s) => s.mediaPlaying.isLoading);
  const display = usePlayerStore((s) => s.display);
  const navigate = useNavigate();
  const backUrl = useLastNonPlayerLink();
  // vidhub/主流交互：普通状态只留 播放/暂停+画中画+全屏；下一集/倍速/选集/线路仅全屏时出现
  const isFullscreen = usePlayerStore((s) => s.interface.isFullscreen);
  useSourceErrorRevert();

  return (
    <Player.Container onLoad={props.onLoad} showingControls={showTargets}>
      {props.children}
      <Player.BlackOverlay show={showTargets && status === playerStatus.PLAYING} />
      <Player.EpisodesRouter onChange={props.onMetaChange} />
      <Player.SettingsRouter />

      {status === playerStatus.PLAYING ? (
        <>
          <Player.CenterControls>
            <Player.LoadingSpinner />
            <Player.AutoPlayStart />
          </Player.CenterControls>
          <Player.CenterControls>
            <Player.CastingNotification />
          </Player.CenterControls>
        </>
      ) : null}

      <Player.CenterMobileControls className="text-white" show={showTouchTargets && status === playerStatus.PLAYING}>
        <Player.SkipBackward iconSizeClass="text-3xl" />
        <Player.Pause iconSizeClass="text-5xl" className={isLoading ? "opacity-0" : "opacity-100"} />
        <Player.SkipForward iconSizeClass="text-3xl" />
      </Player.CenterMobileControls>

      <Player.TopControls show={showTargets}>
        <div className="grid grid-cols-[1fr,auto] xl:grid-cols-3 items-center">
          <div className="flex space-x-3 items-center">
            {/* 返回：全屏=退出全屏；非全屏=回到进来的列表/搜索页 */}
            <button
              type="button"
              onClick={() => (isFullscreen ? display?.toggleFullscreen() : navigate(backUrl))}
              title={isFullscreen ? t("player.exitFullscreenLabel") : t("detail.back")}
              className="tabbable flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10">
              <Icon icon={Icons.ARROW_LEFT} />
            </button>
            <Player.Title />
            <Player.BookmarkButton />
          </div>
          <div className="text-center hidden xl:flex justify-center items-center">
            <Player.EpisodeTitle />
          </div>
          <div className="hidden sm:flex items-center justify-end">
            <BrandPill />
          </div>
          <div className="flex sm:hidden items-center justify-end">
            {status === playerStatus.PLAYING && !isFullscreen ? (
              <>
                <Player.Airplay />
                <Player.Chromecast />
              </>
            ) : null}
          </div>
        </div>
      </Player.TopControls>

      <Player.BottomControls show={showTargets}>
        {/* 进度行：播放 + 下一集图标在进度条左侧，时间在进度条右侧 */}
        <div className="flex items-center space-x-2">
          {status === playerStatus.PLAYING ? (
            <>
              <Player.Pause />
              <Player.NextEpisodeBar />
              <Player.ProgressBar />
              <Player.Time />
            </>
          ) : null}
        </div>
        <div className="hidden lg:flex justify-between" dir="ltr">
          <Player.LeftSideControls>
            {status === playerStatus.PLAYING ? (
              <>
                {isFullscreen ? (
                  <>
                    <Player.SkipBackward />
                    <Player.SkipForward />
                  </>
                ) : null}
                <Player.Volume />
              </>
            ) : null}
          </Player.LeftSideControls>
          {/* 全部靠右：分集 → 倍速 → 线路 → 画中画 → 全屏（分集/倍速/线路仅全屏） */}
          <div className="flex items-center space-x-1">
            {status === playerStatus.PLAYBACK_ERROR || status === playerStatus.PLAYING ? (
              <>
                {isFullscreen ? <Player.SettingsSpeedButton /> : null}
                {isFullscreen ? <Player.SettingsSourceButton /> : null}
                {isFullscreen ? <Player.Episodes /> : null}
              </>
            ) : null}
            {status === playerStatus.PLAYING ? <Player.Pip /> : null}
            <Player.Fullscreen />
          </div>
        </div>
        <div className="flex items-center justify-end gap-1 lg:hidden">
          {(isFullscreen && status === playerStatus.PLAYBACK_ERROR) || status === playerStatus.PLAYING ? (
            <>
              {isFullscreen ? <Player.SettingsSpeedButton /> : null}
              {isFullscreen ? <Player.SettingsSourceButton /> : null}
              {isFullscreen ? <Player.Episodes /> : null}
            </>
          ) : null}
          {status === playerStatus.PLAYING ? <Player.Pip /> : null}
          <Player.Fullscreen />
        </div>
      </Player.BottomControls>

      <Player.VolumeChangedPopout />
      <Player.SourceSwitchToast />

      <Player.NextEpisodeButton controlsShowing={showTargets} onChange={props.onMetaChange} />
    </Player.Container>
  );
}
