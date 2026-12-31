import classNames from "classnames";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { catalogItemToMediaItem } from "@/backend/helpers/catalogApi";
import type { CatalogListItem } from "@/backend/helpers/catalogApi";

import { Icon, Icons } from "../Icon";

/**
 * vidhub 风格片库卡片：海报底部悬浮 年份/类型/地区 角标，
 * 下方一行标题 + 一行更新状态（更新至第X集 / HD / 已完结）。
 */
export function CatalogCard(props: { item: CatalogListItem }) {
  const { t } = useTranslation();
  const { item } = props;

  const chips = [item.year ? String(item.year) : "", t(`library.type.${item.type}`), item.area ?? ""].filter(
    Boolean,
  );

  const media = catalogItemToMediaItem(item);
  const body = (
    <div
      className={classNames(
        "group w-full transition-transform duration-200",
        media ? "tabbable hover:scale-[1.03]" : "",
      )}
      tabIndex={media ? 0 : -1}
      onKeyUp={(e) => e.key === "Enter" && media && e.currentTarget.click()}>
      <div className="relative mb-2 w-full overflow-hidden rounded-lg pb-[138%] bg-mediaCard-hoverBackground bg-cover bg-center">
        <div
          className="absolute inset-0 bg-cover bg-center transition-opacity duration-200 group-hover:opacity-90"
          style={{ backgroundImage: item.poster ? `url(${item.poster})` : undefined }}
        />
        {/* 底部渐变 + 角标行 */}
        <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/80 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-1 p-2">
          {chips.map((chip) => (
            <span
              key={chip}
              className="rounded bg-black/60 px-1.5 py-0.5 text-[10px] leading-none text-white/90">
              {chip}
            </span>
          ))}
        </div>
        {media ? (
          <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm">
              <Icon icon={Icons.PLAY} className="text-2xl text-white" />
            </span>
          </div>
        ) : null}
      </div>
      <p className="mb-0.5 truncate text-sm font-bold text-type-text">{item.name}</p>
      {item.remarks ? <p className="truncate text-xs text-type-secondary">{item.remarks}</p> : null}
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
