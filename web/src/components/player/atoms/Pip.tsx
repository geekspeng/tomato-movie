import { useTranslation } from "react-i18next";

import { Icon, Icons } from "@/components/Icon";
import { VideoPlayerButton } from "@/components/player/internals/Button";
import { usePlayerStore } from "@/stores/player/store";
import { canPictureInPicture, canWebkitPictureInPicture } from "@/utils/detectFeatures";

export function Pip() {
  const { t } = useTranslation();
  const display = usePlayerStore((s) => s.display);

  if (!canPictureInPicture() && !canWebkitPictureInPicture()) return null;

  return (
    <VideoPlayerButton
      onClick={() => display?.togglePictureInPicture()}
      title={t("player.pipLabel")}
      iconSizeClass="text-[22px]">
      <Icon icon={Icons.AIRPLAY} />
    </VideoPlayerButton>
  );
}
