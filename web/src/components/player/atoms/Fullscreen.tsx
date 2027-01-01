import { useTranslation } from "react-i18next";

import { Icon, Icons } from "@/components/Icon";
import { VideoPlayerButton } from "@/components/player/internals/Button";
import { usePlayerStore } from "@/stores/player/store";

export function Fullscreen() {
  const { t } = useTranslation();
  const { isFullscreen } = usePlayerStore((s) => s.interface);
  const display = usePlayerStore((s) => s.display);

  return (
    <VideoPlayerButton
      onClick={() => display?.toggleFullscreen()}
      title={isFullscreen ? t("player.exitFullscreenLabel") : t("player.fullscreenLabel")}
      iconSizeClass="text-[22px]">
      <Icon icon={isFullscreen ? Icons.COMPRESS : Icons.EXPAND} />
    </VideoPlayerButton>
  );
}
