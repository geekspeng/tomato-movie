import { ReactNode } from "react";

interface WideContainerProps {
  classNames?: string;
  children?: ReactNode;
  ultraWide?: boolean;
}

export function WideContainer(props: WideContainerProps) {
  return (
    <div className={`mx-auto max-w-full px-4 sm:px-8 ${props.ultraWide ? "w-[1520px] sm:px-10" : "w-[900px]"} ${props.classNames || ""}`}>{props.children}</div>
  );
}
