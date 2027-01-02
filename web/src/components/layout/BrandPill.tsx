import classNames from "classnames";
import { useTranslation } from "react-i18next";

export function BrandPill(props: { clickable?: boolean; hideTextOnMobile?: boolean }) {
  const { t } = useTranslation();

  return (
    <div
      className={classNames(
        "flex items-center space-x-2 px-1 py-1 text-type-logo",
        props.clickable ? "transition-transform hover:scale-105 active:scale-95" : "",
      )}>
      {/* 番茄 logo（红果绿蒂+播放键），带一点红色光晕提质感 */}
      <img src="/logo.svg" alt="" className="h-6 w-6 drop-shadow-[0_1px_5px_rgba(228,79,79,0.6)]" />
      <span className={["font-semibold text-white", props.hideTextOnMobile ? "hidden sm:block" : ""].join(" ")}>{t("global.name")}</span>
    </div>
  );
}
