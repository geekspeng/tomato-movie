import classNames from "classnames";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { catalogItemToMediaItem } from "@/backend/helpers/catalogApi";
import type { CatalogListItem } from "@/backend/helpers/catalogApi";
import { mediaItemToId } from "@/backend/metadata/tmdb";
import { Icon, Icons } from "@/components/Icon";

const SLIDE_COUNT = 5;
const SLIDE_INTERVAL = 6000;

/**
 * vidhub 风格全宽轮播：热门片库条目 + 大图背景 + 类型/标题/更新状态 + 立即播放。
 */
export function CatalogHeroCarousel(props: { items: CatalogListItem[] }) {
  const { t } = useTranslation();
  const slides = useMemo(() => {
    const seen = new Set<string>();
    const output: CatalogListItem[] = [];
    props.items.forEach((item) => {
      const key = item.tmdbId ?? `catalog-${item.id}`;
      if (seen.has(key)) return;
      seen.add(key);
      output.push(item);
    });
    return output.slice(0, SLIDE_COUNT);
  }, [props.items]);

  const [index, setIndex] = useState(0);
  const touchX = useRef<number | null>(null);

  useEffect(() => {
    if (slides.length < 2) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % slides.length), SLIDE_INTERVAL);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  // 触摸滑动切页：左滑下一张，右滑上一张
  const onTouchStart = (e: React.TouchEvent) => {
    touchX.current = e.touches[0].clientX;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchX.current === null || slides.length < 2) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) < 40) return;
    setIndex((i) => (dx < 0 ? (i + 1) % slides.length : (i - 1 + slides.length) % slides.length));
  };

  if (slides.length === 0) return null;
  const active = slides[Math.min(index, slides.length - 1)];
  const media = catalogItemToMediaItem(active);

  return (
    <div className="mb-10">
      <div className="relative overflow-hidden rounded-2xl">
        {/* 背景大图 */}
        <div className="relative h-[220px] sm:h-[300px] lg:h-[360px]">
          {active.poster ? (
            <img
              key={active.id}
              src={active.poster}
              alt={active.name}
              className="absolute inset-0 h-full w-full object-cover object-top"
            />
          ) : (
            <div className="absolute inset-0 bg-background-main" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/10" />
          <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/30 to-transparent" />

          {/* 文案区 */}
          <div className="absolute bottom-0 left-0 max-w-[85%] p-5 sm:max-w-[70%] sm:p-8">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="rounded bg-white/15 px-2 py-1 text-xs font-semibold text-white backdrop-blur-sm">
                {t(`library.type.${active.type}`)}
              </span>
              {active.year ? (
                <span className="text-xs text-white/70">{active.year}</span>
              ) : null}
              {active.rating ? <span className="text-xs text-white/70">★ {active.rating}</span> : null}
            </div>
            <h2 className="mb-1 line-clamp-2 text-xl font-bold text-white sm:text-3xl">{active.name}</h2>
            {active.remarks ? <p className="mb-3 text-xs text-white/70 sm:text-sm">{active.remarks}</p> : <div className="mb-3" />}
            {media ? (
              <Link
                to={`/media/${encodeURIComponent(mediaItemToId(media))}`}
                className="tabbable inline-flex items-center gap-2 rounded-full bg-type-text px-5 py-2 text-sm font-bold text-background-main transition-transform hover:scale-105">
                <Icon icon={Icons.PLAY} />
                {t("home.catalog.playNow")}
              </Link>
            ) : null}
          </div>

          {/* 指示点 */}
          {slides.length > 1 ? (
            <div className="absolute bottom-5 right-5 flex items-center gap-2">
              {slides.map((slide, i) => (
                <button
                  key={slide.id}
                  type="button"
                  aria-label={`slide ${i + 1}`}
                  onClick={() => setIndex(i)}
                  className={classNames(
                    "h-1.5 rounded-full transition-all duration-300",
                    i === index ? "w-6 bg-white" : "w-1.5 bg-white/40 hover:bg-white/70",
                  )}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
