import classNames from "classnames";
import { Link } from "react-router-dom";

import { catalogItemToMediaItem } from "@/backend/helpers/catalogApi";
import type { CatalogListItem } from "@/backend/helpers/catalogApi";
import { mediaItemToId } from "@/backend/metadata/tmdb";

import { Icon, Icons } from "../Icon";

/**
 * vidhub 风格片库卡片：海报右下角只显示更新状态（更新至第X集 / 已完结），
 * 海报下方只留一行标题。
 */
export function CatalogCard(props: { item: CatalogListItem }) {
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
        {/* 右下角更新状态 */}
        {item.remarks ? (
          <div className="absolute bottom-0 right-0 max-w-full p-2 text-right">
            <span className="inline-block max-w-full truncate rounded bg-black/70 px-1.5 py-1 text-[10px] leading-none text-white/90">
              {item.remarks}
            </span>
          </div>
        ) : null}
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
    <Link to={`/media/${encodeURIComponent(mediaItemToId(media))}`} className="block" tabIndex={-1}>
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
