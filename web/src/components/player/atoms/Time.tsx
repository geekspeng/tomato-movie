import { useTranslation } from "react-i18next";

import { VideoPlayerButton } from "@/components/player/internals/Button";
import { usePlayerStore } from "@/stores/player/store";
import { durationExceedsHour, formatSeconds } from "@/utils/formatSeconds";

/** 播放时间：固定显示「已播 / 总时长」纯数字，不再点击切换剩余模式 */
export function Time(props: { short?: boolean }) {
  const { duration: timeDuration, time, draggingTime } = usePlayerStore((s) => s.progress);
  const { isSeeking } = usePlayerStore((s) => s.interface);
  const { t } = useTranslation();
  const hasHours = durationExceedsHour(timeDuration);

  const currentTime = Math.min(Math.max(isSeeking ? draggingTime : time, 0), timeDuration);
  const timeWatched = formatSeconds(currentTime, hasHours);
  const duration = formatSeconds(timeDuration, hasHours);

  if (props.short) {
    return (
      <VideoPlayerButton className="cursor-default">
        <span>{timeWatched}</span>
      </VideoPlayerButton>
    );
  }

  return (
    <VideoPlayerButton className="cursor-default">
      <span>
        {t("player.time.regular", {
          timeWatched,
          duration,
        })}
      </span>
    </VideoPlayerButton>
  );
}
