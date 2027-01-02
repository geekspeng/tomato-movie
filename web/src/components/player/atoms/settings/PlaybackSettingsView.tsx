import classNames from "classnames";
import { useCallback } from "react";

import { Menu } from "@/components/player/internals/ContextMenu";
import { useOverlayRouter } from "@/hooks/useOverlayRouter";
import { usePlayerStore } from "@/stores/player/store";

function ButtonList(props: { options: number[]; selected: number; onClick: (v: any) => void }) {
  return (
    <div className="flex flex-col gap-0.5">
      {props.options.map((option) => {
        return (
          <button
            type="button"
            className={classNames(
              "rounded-lg px-3 py-2 text-left text-sm tabbable transition-colors",
              props.selected === option
                ? "bg-video-context-buttons-active font-semibold text-white"
                : "text-video-context-type-main hover:bg-video-context-hoverColor",
            )}
            onClick={() => props.onClick(option)}
            key={option}>
            {option}x
          </button>
        );
      })}
    </div>
  );
}

export function PlaybackSettingsView({ id }: { id: string }) {
  const router = useOverlayRouter(id);
  const playbackRate = usePlayerStore((s) => s.mediaPlaying.playbackRate);
  const display = usePlayerStore((s) => s.display);

  // 一级直选：点速度立即生效并关闭浮层
  const setPlaybackRate = useCallback(
    (v: number) => {
      display?.setPlaybackRate(v);
      router.close();
    },
    [display, router],
  );

  const options = [2, 1.5, 1.25, 1, 0.75, 0.5];

  return (
    <>
      <Menu.Title>倍速</Menu.Title>
      <Menu.Section>
        <div className="mt-1">
          <ButtonList options={options} selected={playbackRate} onClick={setPlaybackRate} />
        </div>
      </Menu.Section>
    </>
  );
}
