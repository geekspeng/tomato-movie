import classNames from "classnames";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";

import { NoUserAvatar, UserAvatar } from "@/components/Avatar";
import { LinksDropdown } from "@/components/LinksDropdown";
import { Lightbar } from "@/components/utils/Lightbar";
import { getCatalogUrl } from "@/backend/helpers/catalogApi";
import { useAuth } from "@/hooks/auth/useAuth";
import { BlurEllipsis } from "@/pages/layouts/SubPageLayout";
import { useBannerSize } from "@/stores/banner";

import { BrandPill } from "./BrandPill";

export interface NavigationProps {
  bg?: boolean;
  noLightbar?: boolean;
  doBackground?: boolean;
}

export function Navigation(props: NavigationProps) {
  const bannerHeight = useBannerSize();
  const { loggedIn } = useAuth();
  const { t } = useTranslation();
  const location = useLocation();
  const catalogEnabled = !!getCatalogUrl();

  // vidhub 式平铺导航：分类直达片库筛选；观看记录读浏览器本地进度；设置收尾。
  // 手机宽度有限：首页 + 观看记录常显，分类和设置仅在 md+ 展示（其余收进头像菜单）。
  const navItems: Array<{ to: string; label: string; end?: boolean; mobile: boolean; catalog?: boolean }> = [
    { to: "/", label: t("nav.home"), end: true, mobile: true },
    { to: "/library?type=movie", label: t("library.type.movie"), mobile: false, catalog: true },
    { to: "/library?type=show", label: t("library.type.show"), mobile: false, catalog: true },
    { to: "/library?type=anime", label: t("library.type.anime"), mobile: false, catalog: true },
    { to: "/library?type=variety", label: t("library.type.variety"), mobile: false, catalog: true },
    { to: "/history", label: t("nav.history"), mobile: true },
    { to: "/settings", label: t("nav.settings"), mobile: false },
  ];

  // 手动计算高亮：/library?type=X 需要同时匹配路径和 type 参数（NavLink 做不到）
  const isItemActive = (to: string, end?: boolean) => {
    const [path, query] = to.split("?");
    if (location.pathname !== path) return false;
    if (path === "/library" && query) {
      return new URLSearchParams(location.search).get("type") === new URLSearchParams(query).get("type");
    }
    return end ? true : true;
  };

  return (
    <>
      {/* lightbar */}
      {!props.noLightbar ? (
        <div
          className="absolute inset-x-0 top-0 flex h-[88px] items-center justify-center"
          style={{
            top: `${bannerHeight}px`,
          }}>
          <div className="absolute inset-x-0 -mt-[22%] flex items-center sm:mt-0">
            <Lightbar />
          </div>
        </div>
      ) : null}

      {/* backgrounds - these are seperate because of z-index issues */}
      <div
        className="fixed z-[20] pointer-events-none left-0 right-0 top-0 min-h-[150px]"
        style={{
          top: `${bannerHeight}px`,
        }}>
        <div
          className={classNames(
            "fixed left-0 right-0 h-20 flex items-center",
            props.doBackground ? "bg-background-main border-b border-utils-divider border-opacity-50" : null,
          )}>
          {props.doBackground ? (
            <div className="absolute w-full h-full inset-0 overflow-hidden">
              <BlurEllipsis positionClass="absolute" />
            </div>
          ) : null}
          <div className="opacity-0 absolute inset-0 block h-20 pointer-events-auto" />
          <div className={`${props.bg ? "opacity-100" : "opacity-0"} absolute inset-0 block h-24 bg-background-main transition-opacity duration-300`}>
            <div className="absolute -bottom-24 h-24 w-full bg-gradient-to-b from-background-main to-transparent" />
          </div>
        </div>
      </div>

      {/* content */}
      <div
        className="fixed pointer-events-none left-0 right-0 z-[60] top-0 min-h-[150px]"
        style={{
          top: `${bannerHeight}px`,
        }}>
        <div className={classNames("fixed left-0 right-0 flex items-center")}>
          <div className="px-4 py-5 ssm:px-7 relative z-[60] flex flex-1 items-center justify-between">
            <div className="flex min-w-0 items-center space-x-1.5 ssm:space-x-2 pointer-events-auto">
              <Link className="block tabbable flex-shrink-0 rounded-full text-xs ssm:text-base" to="/">
                <BrandPill clickable />
              </Link>
              {catalogEnabled ? (
                <nav className="flex min-w-0 items-center gap-0.5 ssm:gap-1">
                  {navItems.map((entry) => (
                    <Link
                      key={entry.to}
                      to={entry.to}
                      className={classNames(
                        "tabbable whitespace-nowrap rounded-full px-2 py-1.5 ssm:px-3 text-xs ssm:text-sm font-semibold transition-colors",
                        entry.mobile ? "inline-block" : "hidden md:inline-block",
                        isItemActive(entry.to, entry.end)
                          ? "bg-white/15 text-white"
                          : "text-white/80 hover:bg-white/10 hover:text-white",
                      )}>
                      {entry.label}
                    </Link>
                  ))}
                </nav>
              ) : (
                <nav className="flex min-w-0 items-center gap-1">
                  <Link
                    to="/"
                    className={classNames(
                      "tabbable whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold transition-colors",
                      location.pathname === "/" ? "bg-white/15 text-white" : "text-white/80 hover:bg-white/10 hover:text-white",
                    )}>
                    {t("nav.home")}
                  </Link>
                  <Link
                    to="/history"
                    className={classNames(
                      "tabbable whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold transition-colors",
                      location.pathname === "/history" ? "bg-white/15 text-white" : "text-white/80 hover:bg-white/10 hover:text-white",
                    )}>
                    {t("nav.history")}
                  </Link>
                </nav>
              )}
            </div>
            <div className="relative pointer-events-auto flex-shrink-0 pl-2">
              <LinksDropdown>{loggedIn ? <UserAvatar withName /> : <NoUserAvatar />}</LinksDropdown>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
