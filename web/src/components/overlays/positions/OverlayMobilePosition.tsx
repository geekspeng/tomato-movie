import classNames from "classnames";
import { ReactNode } from "react";

import { useInternalOverlayRouter } from "@/hooks/useOverlayRouter";

interface MobilePositionProps {
  children?: ReactNode;
  className?: string;
}

export function OverlayMobilePosition(props: MobilePositionProps) {
  void useInternalOverlayRouter("hello world :)");

  return (
    <div
      className={classNames([
        "pointer-events-auto px-4 pb-6 z-10 ml-[env(safe-area-inset-left)] mr-[env(safe-area-inset-right)] bottom-0 origin-top-left inset-x-0 absolute overflow-hidden max-h-[calc(100vh-1.5rem)] grid grid-rows-[minmax(0,1fr),auto]",
        props.className,
      ])}>
      {props.children}

      {/* Gradient to hide the progress */}
      <div className="pointer-events-none absolute z-0 bottom-0 left-0 w-full h-32 bg-gradient-to-t from-black to-transparent" />
    </div>
  );
}
