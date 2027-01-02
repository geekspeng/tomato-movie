import classNames from "classnames";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";

import { SearchOverlay } from "@/components/layout/SearchOverlay";
import { Lightbar } from "@/components/utils/Lightbar";
import { getCatalogUrl } from "@/backend/helpers/catalogApi";
import { Icon, Icons } from "@/components/Icon";
import { BlurEllipsis } from "@/pages/layouts/SubPageLayout";
import { useBannerSize } from "@/stores/banner";

import { BrandPill } from "./BrandPill";

export interface NavigationProps {
  bg?: boolean;
  noLightbar?: boolean;
  doBackground?: boolean;
}

/**
 * vidhub 式两行导航（所有视口一致，无头像菜单）：
 * 第一行：品牌 + 搜索框 + 观看记录 + 设置
 * 第二行：首页 + 电影/剧集/动漫/综艺（分类直达片库筛选）
 */
export function Navigation(props: NavigationProps) {
  const bannerHeight = useBannerSize();
  const { t } = useTranslation();
  const location = useLocation();
  const catalogEnabled = !!getCatalogUrl();
  const [showSearch, setShowSearch] = useState(false);

  const categoryItems = [
    { to: "/", label: t("nav.home"), end: true },
    ...(catalogEnabled
      ? [
          { to: "/library?type=movie", label: t("library.type.movie") },
          { to: "/library?type=show", label: t("library.type.show") },
          { to: "/library?type=anime", label: t("library.type.anime") },
          { to: "/library?type=variety", label: t("library.type.variety") },
        ]
      : []),
    { to: "/calendar", label: t("nav.calendar") },
  ];

  // 手动计算高亮：/library?type=X 需要同时匹配路径和 type 参数（NavLink 做不到）
  const isItemActive = (to: string, end?: boolean) => {
    const [path, query] = to.split("?");
    if (location.pathname !== path) return false;
    if (path === "/library" && query) {
      return new URLSearchParams(location.search).get("type") === new URLSearchParams(query).get("type");
    }
    return true;
  };

  const linkClass = (active: boolean, extra?: string) =>
    classNames(
      "tabbable whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold transition-colors",
      active ? "bg-white/15 text-white" : "text-white/80 hover:bg-white/10 hover:text-white",
      extra,
    );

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
            "fixed left-0 right-0 h-28 flex items-start",
            props.doBackground ? "bg-background-main border-b border-utils-divider border-opacity-50" : null,
          )}>
          {props.doBackground ? (
            <div className="absolute w-full h-full inset-0 overflow-hidden">
              <BlurEllipsis positionClass="absolute" />
            </div>
          ) : null}
          <div className="opacity-0 absolute inset-0 block h-28 pointer-events-auto" />
          <div className={`${props.bg ? "opacity-100" : "opacity-0"} absolute inset-0 block h-28 bg-background-main transition-opacity duration-300`} />
        </div>
      </div>

      {/* content */}
      <div
        className="fixed pointer-events-none left-0 right-0 z-[60] top-0 min-h-[150px]"
        style={{
          top: `${bannerHeight}px`,
        }}>
        <div className="fixed left-0 right-0">
          {/* 与内容列同宽居中：导航条目对齐电影列边缘，而非屏幕边缘 */}
          <div className="mx-auto w-full max-w-full px-4 sm:px-10 sm:w-[1520px]">
            {/* 第一行：品牌 + 右侧图标组（搜索靠右） */}
            <div className="pt-3 flex items-center gap-2 ssm:gap-4">
              <Link className="block tabbable flex-shrink-0 rounded-full text-xs ssm:text-base" to="/">
                <BrandPill clickable />
              </Link>
              <div className="flex-1" />
              <div className="pointer-events-auto flex flex-shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowSearch(true)}
                  title={t("nav.searchPlaceholder")}
                  className={classNames(
                    "tabbable flex h-9 w-9 items-center justify-center rounded-full transition-colors",
                    "text-white/80 hover:bg-white/10 hover:text-white",
                  )}>
                  <Icon icon={Icons.SEARCH} />
                </button>
                <Link
                  to="/history"
                  title={t("nav.history")}
                  className={classNames(
                    "tabbable flex h-9 w-9 items-center justify-center rounded-full transition-colors",
                    location.pathname === "/history" ? "bg-white/15 text-white" : "text-white/80 hover:bg-white/10 hover:text-white",
                  )}>
                  <Icon icon={Icons.CLOCK} />
                </Link>
                <Link
                  to="/settings"
                  title={t("nav.settings")}
                  className={classNames(
                    "tabbable flex h-9 w-9 items-center justify-center rounded-full transition-colors",
                    location.pathname === "/settings" ? "bg-white/15 text-white" : "text-white/80 hover:bg-white/10 hover:text-white",
                  )}>
                  <Icon icon={Icons.GEAR} />
                </Link>
              </div>
            </div>

            {/* 第二行：首页 + 分类 */}
            <nav className="pointer-events-auto mt-1 flex items-center gap-0.5 ssm:gap-1 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {categoryItems.map((entry) => (
                <Link key={entry.to} to={entry.to} className={linkClass(isItemActive(entry.to, entry.end))}>
                  {entry.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      </div>

      {/* 全屏搜索层（历史 + 热门推荐） */}
      <SearchOverlay open={showSearch} onClose={() => setShowSearch(false)} />
    </>
  );
}
