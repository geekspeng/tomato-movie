import { useTranslation } from "react-i18next";

import { VideoPlayerButton } from "@/components/player/internals/Button";
import { usePlayerStore } from "@/stores/player/store";
import { canPictureInPicture, canWebkitPictureInPicture } from "@/utils/detectFeatures";

export function Pip() {
  const { t } = useTranslation();
  const display = usePlayerStore((s) => s.display);

  if (!canPictureInPicture() && !canWebkitPictureInPicture()) return null;

  return (
    <VideoPlayerButton onClick={() => display?.togglePictureInPicture()} className="px-2">
      <span className="text-[13px] font-semibold text-white">{t("player.pipLabel")}</span>
    </VideoPlayerButton>
  );
}
