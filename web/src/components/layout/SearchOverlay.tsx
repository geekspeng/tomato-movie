import classNames from "classnames";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { fetchCatalogList } from "@/backend/helpers/catalogApi";
import { catalogItemToMediaItem } from "@/backend/helpers/catalogApi";
import { mediaItemToId } from "@/backend/metadata/tmdb";
import { Icon, Icons } from "@/components/Icon";
import { Loading } from "@/components/layout/Loading";
import {
  addSearchHistory,
  clearSearchHistory,
  loadSearchHistory,
  removeSearchHistory,
} from "@/utils/searchHistory";
import type { CatalogListItem } from "@/backend/helpers/catalogApi";

/**
 * 全屏搜索层（vidhub 式）：遮罩整个页面，
 * 空输入时展示 搜索历史 + 热门推荐；回车/点搜索跳结果页。
 */
export function SearchOverlay(props: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [hot, setHot] = useState<CatalogListItem[] | null>(null);

  // 打开时重置并读历史 + 拉热门（网关热度排序）
  useEffect(() => {
    if (!props.open) return;
    setText("");
    setHistory(loadSearchHistory());
    fetchCatalogList({ sort: "hits", size: 10 })
      .then((data) => setHot(data.list))
      .catch(() => setHot([]));
  }, [props.open]);

  const submit = (query: string) => {
    const q = query.trim();
    if (!q) return;
    setHistory(addSearchHistory(q));
    navigate(`/browse/${encodeURIComponent(q)}`);
    props.onClose();
  };

  if (!props.open) return null;

  return (
    <div className="fixed inset-0 z-[110] flex flex-col bg-background-main">
      {/* 顶栏：返回 + 输入框 + 搜索按钮 */}
      <div className="border-b border-utils-divider/40 px-4 py-3 ssm:px-7">
        <div className="mx-auto flex max-w-3xl items-center gap-2">
          <button
            type="button"
            onClick={props.onClose}
            className="tabbable flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-type-secondary transition-colors hover:bg-white/10 hover:text-type-text"
            aria-label="close">
            <Icon icon={Icons.ARROW_LEFT} />
          </button>
          <div className="relative min-w-0 flex-1">
            <input
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit(text)}
              placeholder={t("nav.searchPlaceholder")}
              className="w-full rounded-full border border-utils-divider/50 bg-background-secondary py-2.5 pl-10 pr-3 text-sm text-type-text placeholder-type-secondary/60 outline-none focus:border-utils-divider"
            />
            <Icon icon={Icons.SEARCH} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-type-secondary" />
          </div>
          <button
            type="button"
            onClick={() => submit(text)}
            className="tabbable flex-shrink-0 rounded-full bg-buttons-purple px-5 py-2.5 text-sm font-bold text-white">
            {t("nav.searchButton")}
          </button>
        </div>
      </div>

      {/* 内容区 */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 ssm:px-7">
        <div className="mx-auto max-w-3xl">
          {text.trim() === "" ? (
            <>
              {/* 搜索历史 */}
              {history.length > 0 ? (
                <div className="mb-8">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="font-bold text-type-text">{t("nav.searchHistory")}</p>
                    <button
                      type="button"
                      onClick={() => setHistory(clearSearchHistory())}
                      className="tabbable flex items-center gap-1 text-xs text-type-secondary hover:text-type-text">
                      <Icon icon={Icons.X} />
                      {t("nav.clearHistory")}
                    </button>
                  </div>
                  <div className="flex flex-col">
                    {history.map((item) => (
                      <div key={item} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-white/5">
                        <Icon icon={Icons.CLOCK} className="flex-shrink-0 text-type-secondary" />
                        <button
                          type="button"
                          onClick={() => submit(item)}
                          className="tabbable min-w-0 flex-1 truncate text-left text-sm text-type-text">
                          {item}
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistory(removeSearchHistory(item))}
                          className="tabbable flex-shrink-0 text-type-secondary/60 hover:text-type-text"
                          aria-label="delete">
                          <Icon icon={Icons.X} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* 热门推荐 */}
              <div>
                <p className="mb-3 font-bold text-type-text">{t("nav.hotRecommend")}</p>
                {hot === null ? (
                  <div className="flex justify-center py-8">
                    <Loading />
                  </div>
                ) : hot.length === 0 ? (
                  <p className="text-sm text-type-secondary">{t("library.empty")}</p>
                ) : (
                  <div className="flex flex-col">
                    {hot.map((item, i) => {
                      const media = catalogItemToMediaItem(item);
                      const row = (
                        <>
                          <span
                            className={classNames(
                              "w-5 flex-shrink-0 text-center text-sm font-bold",
                              i < 3 ? "text-buttons-primary" : "text-type-secondary/60",
                            )}>
                            {i + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm text-type-text">{item.name}</p>
                          </div>
                          {item.remarks ? (
                            <span className="flex-shrink-0 text-xs text-type-secondary">{item.remarks}</span>
                          ) : null}
                        </>
                      );
                      const go = () => {
                        if (media) {
                          navigate(`/media/${encodeURIComponent(mediaItemToId(media))}`);
                          props.onClose();
                        } else {
                          submit(item.name);
                        }
                      };
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={go}
                          className="tabbable flex items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-white/5">
                          {row}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="py-8 text-center text-sm text-type-secondary">
              {t("nav.searchHintEnter", { query: text.trim() })}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
