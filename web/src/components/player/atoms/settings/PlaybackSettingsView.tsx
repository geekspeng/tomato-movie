import classNames from "classnames";
import { useCallback } from "react";

import { Menu } from "@/components/player/internals/ContextMenu";
import { useOverlayRouter } from "@/hooks/useOverlayRouter";
import { usePlayerStore } from "@/stores/player/store";

function ButtonList(props: { options: number[]; selected: number; onClick: (v: any) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-lg bg-video-context-buttons-list p-1">
      {props.options.map((option) => {
        return (
          <button
            type="button"
            className={classNames(
              "rounded-md px-2 py-1.5 text-center text-sm tabbable",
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

  const options = [0.5, 0.75, 1, 1.25, 1.5, 2];

  return (
    <>
      <Menu.Section>
        <div className="mt-3">
          <ButtonList options={options} selected={playbackRate} onClick={setPlaybackRate} />
        </div>
      </Menu.Section>
    </>
  );
}
