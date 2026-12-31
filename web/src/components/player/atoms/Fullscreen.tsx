import { useTranslation } from "react-i18next";

import { VideoPlayerButton } from "@/components/player/internals/Button";
import { usePlayerStore } from "@/stores/player/store";

export function Fullscreen() {
  const { t } = useTranslation();
  const { isFullscreen } = usePlayerStore((s) => s.interface);
  const display = usePlayerStore((s) => s.display);

  return (
    <VideoPlayerButton onClick={() => display?.toggleFullscreen()} className="px-3">
      <span className="text-sm font-bold text-white">{isFullscreen ? t("player.exitFullscreenLabel") : t("player.fullscreenLabel")}</span>
    </VideoPlayerButton>
  );
}
