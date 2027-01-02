import { useCallback, useRef, useState } from "react";

import { Icon, Icons } from "@/components/Icon";
import { usePlayerStore } from "@/stores/player/store";
import { canChangeVolume } from "@/utils/detectFeatures";

import { useVolume } from "../hooks/useVolume";

interface Props {
  className?: string;
}

/**
 * 音量按钮：图标在底栏（下一集之后），悬停/按压时向上弹出竖向滑杆，上下拖动调节
 */
export function Volume(props: Props) {
  const sliderRef = useRef<HTMLDivElement>(null);
  const setHovering = usePlayerStore((s) => s.setHoveringLeftControls);
  const volume = usePlayerStore((s) => s.mediaPlaying.volume);
  const { setVolume, toggleMute } = useVolume();
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragPct, setDragPct] = useState(0);

  const closeTimer = useRef<number | null>(null);

  const cancelClose = useCallback(() => {
    if (closeTimer.current !== null) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);

  const scheduleClose = useCallback(() => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => setOpen(false), 250);
  }, [cancelClose]);

  const handleMouseEnter = useCallback(async () => {
    cancelClose();
    const can = await canChangeVolume();
    setHovering(can);
    setOpen(can);
  }, [cancelClose, setHovering]);

  const handleMouseLeave = useCallback(() => {
    if (!dragging) {
      setHovering(false);
      scheduleClose();
    }
  }, [dragging, setHovering, scheduleClose]);

  const computePct = useCallback(
    (clientY: number) => {
      const rect = sliderRef.current?.getBoundingClientRect();
      if (!rect) return;
      const pct = Math.min(1, Math.max(0, (rect.bottom - clientY) / rect.height));
      setDragPct(pct);
      setVolume(pct);
    },
    [setVolume],
  );

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
      computePct(e.clientY);
    },
    [computePct],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragging) return;
      computePct(e.clientY);
    },
    [dragging, computePct],
  );

  const endDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      setDragging(false);
      // 鼠标：滑杆仍在悬停区，移开时经 mouseleave 延迟关闭；触摸：松手后延迟关闭
      if (e.pointerType !== "mouse") {
        setHovering(false);
        scheduleClose();
      }
    },
    [scheduleClose, setHovering],
  );

  const handleWheel = useCallback(
    (event: React.WheelEvent<HTMLDivElement>) => {
      event.preventDefault();
      let newVolume = volume - event.deltaY / 1000;
      newVolume = Math.max(0, Math.min(newVolume, 1));
      setVolume(newVolume);
    },
    [volume, setVolume],
  );

  const percentage = dragging ? dragPct : volume;

  return (
    <div
      className={`relative ${props.className ?? ""}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onWheel={handleWheel}>
      {/* 向上弹出的竖向滑杆（pb-3 桥接图标与滑杆间隙，鼠标移动途中不消失） */}
      {open ? (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 pb-3">
          <div
            ref={sliderRef}
            className="pointer-events-auto flex h-28 w-9 touch-none items-center justify-center rounded-lg border border-video-context-border bg-video-context-background bg-opacity-95"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}>
            <div className="relative h-24 w-1.5 rounded-full bg-video-context-slider bg-opacity-25">
              <div
                className="absolute inset-x-0 bottom-0 rounded-full bg-video-context-sliderFilled"
                style={{ height: `${percentage * 100}%` }}
              />
              <div
                className="absolute left-1/2 h-3 w-3 -translate-x-1/2 translate-y-1/2 rounded-full bg-white"
                style={{ bottom: `calc(${percentage * 100}% - 6px)` }}
              />
            </div>
          </div>
        </div>
      ) : null}
      <div className="pointer-events-auto flex cursor-pointer items-center py-0 touch-none">
        <div
          className="px-2 text-2xl text-white"
          onClick={() => {
            if (!open) setOpen(true);
            else toggleMute();
          }}>
          <Icon icon={percentage > 0 ? Icons.VOLUME : Icons.VOLUME_X} />
        </div>
      </div>
    </div>
  );
}
