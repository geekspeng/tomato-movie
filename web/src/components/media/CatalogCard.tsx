import classNames from "classnames";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { catalogItemToMediaItem } from "@/backend/helpers/catalogApi";
import type { CatalogListItem } from "@/backend/helpers/catalogApi";

import { Icon, Icons } from "../Icon";

/**
 * vidhub 风格片库卡片：类型/年份/地区/更新状态全部收进海报右下角悬浮层，
 * 海报下方只留一行标题，视觉更干净、海报占比更大。
 */
export function CatalogCard(props: { item: CatalogListItem }) {
  const { t } = useTranslation();
  const { item } = props;

  const media = catalogItemToMediaItem(item);
  const body = (
    <div
      className={classNames(
        "group w-full transition-transform duration-200",
        media ? "tabbable hover:scale-[1.03]" : "",
      )}
      tabIndex={media ? 0 : -1}
      onKeyUp={(e) => e.key === "Enter" && media && e.currentTarget.click()}>
      <div className="relative mb-2 w-full overflow-hidden rounded-lg pb-[138%] bg-mediaCard-hoverBackground">
        <div
          className="absolute inset-0 bg-cover bg-center transition-opacity duration-200 group-hover:opacity-90"
          style={{ backgroundImage: item.poster ? `url(${item.poster})` : undefined }}
        />
        {/* 右下角信息层：渐变 + 类型/年份/地区/更新状态 */}
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
        <div className="absolute bottom-0 right-0 flex max-w-full flex-col items-end gap-1 p-2 text-right">
          <p className="text-[10px] font-semibold leading-none text-white/90">
            {[item.year ?? "", t(`library.type.${item.type}`), item.area ?? ""].filter(Boolean).join(" · ")}
          </p>
          {item.remarks ? (
            <p className="max-w-full truncate rounded bg-black/60 px-1.5 py-0.5 text-[10px] leading-none text-white/90">
              {item.remarks}
            </p>
          ) : null}
        </div>
        {media ? (
          <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm">
              <Icon icon={Icons.PLAY} className="text-2xl text-white" />
            </span>
          </div>
        ) : null}
      </div>
      <p className="truncate text-sm font-bold text-type-text">{item.name}</p>
    </div>
  );

  if (!media) return body;
  return (
    <Link to={`/detail/${encodeURIComponent(media.id)}`} className="block" tabIndex={-1}>
      {body}
    </Link>
  );
}

/** vidhub 风格网格：3/4/5/6 列响应式，配合 CatalogCard 使用 */
export function CatalogGrid(props: { children?: React.ReactNode; className?: string }) {
  return (
    <div
      className={classNames(
        "grid grid-cols-3 gap-x-4 gap-y-5 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6",
        props.className,
      )}>
      {props.children}
    </div>
  );
}
