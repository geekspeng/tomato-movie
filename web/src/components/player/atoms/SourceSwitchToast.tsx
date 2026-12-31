import { useEffect, useState } from "react";

import { Icon, Icons } from "@/components/Icon";
import { Flare } from "@/components/utils/Flare";
import { Transition } from "@/components/utils/Transition";

type SourceSnapshot = { sourceId: string | null; source: unknown };
type SwitchNotice = { text: string; ok: boolean };

const listeners = new Set<(n: SwitchNotice) => void>();

/** 换源轻提示：短暂显示在播放器顶部中央 */
export function notifySourceSwitch(text: string, ok: boolean) {
  listeners.forEach((l) => l({ text, ok }));
}

// 最近一次线路直切的切换前快照，供播放错误时自动回退
let lastSwitch: { prev: SourceSnapshot; at: number; reverted: boolean } | null = null;

export function recordSourceSwitch(prev: SourceSnapshot) {
  lastSwitch = { prev, at: Date.now(), reverted: false };
}

/** 播放出错时取回切换前快照（30s 内有效，一次性） */
export function consumeSourceSwitchRevert(maxAgeMs = 30000): SourceSnapshot | null {
  if (!lastSwitch || lastSwitch.reverted) return null;
  if (Date.now() - lastSwitch.at > maxAgeMs) return null;
  lastSwitch.reverted = true;
  return lastSwitch.prev;
}

export function SourceSwitchToast() {
  const [notice, setNotice] = useState<SwitchNotice | null>(null);

  useEffect(() => {
    const listener = (n: SwitchNotice) => setNotice(n);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  return (
    <Transition
      animation="slide-down"
      show={!!notice}
      className="absolute inset-x-0 top-4 flex justify-center pointer-events-none">
      <Flare.Base className="pointer-events-auto bg-video-context-background px-5 py-3 rounded-lg text-video-context-type-main">
        <Flare.Light
          enabled
          flareSize={200}
          cssColorVar="--colors-video-context-light"
          backgroundClass="bg-video-context-background duration-100"
          className="rounded-lg"
        />
        <Flare.Child className="flex items-center gap-3 relative">
          <Icon className="text-2xl" icon={notice?.ok ? Icons.CIRCLE_CHECK : Icons.CIRCLE_EXCLAMATION} />
          <span className="font-medium">{notice?.text ?? ""}</span>
        </Flare.Child>
      </Flare.Base>
    </Transition>
  );
}
