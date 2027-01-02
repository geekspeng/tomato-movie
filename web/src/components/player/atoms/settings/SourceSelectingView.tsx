import classNames from "classnames";
import { ReactNode, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";

import { getCachedMetadata } from "@/backend/helpers/providerApi";
import { Loading } from "@/components/layout/Loading";
import { Spinner } from "@/components/layout/Spinner";
import { Icon, Icons } from "@/components/Icon";
import { useEmbedScraping, useSourceScraping } from "@/components/player/hooks/useSourceSelection";
import { Menu } from "@/components/player/internals/ContextMenu";
import { SelectableLink } from "@/components/player/internals/ContextMenu/Links";
import { useOverlayRouter } from "@/hooks/useOverlayRouter";
import { usePlayerStore } from "@/stores/player/store";

export interface SourceSelectionViewProps {
  id: string;
  onChoose?: (id: string) => void;
}

export interface EmbedSelectionViewProps {
  id: string;
  sourceId: string | null;
}

export function EmbedOption(props: { embedId: string; url: string; sourceId: string; routerId: string }) {
  const { t } = useTranslation();
  const unknownEmbedName = t("player.menus.sources.unknownOption");

  const embedName = useMemo(() => {
    if (!props.embedId) return unknownEmbedName;
    const sourceMeta = getCachedMetadata().find((s) => s.id === props.embedId);
    return sourceMeta?.name ?? unknownEmbedName;
  }, [props.embedId, unknownEmbedName]);

  const { run, errored, loading } = useEmbedScraping(props.routerId, props.sourceId, props.url, props.embedId);

  return (
    <SelectableLink loading={loading} error={errored} onClick={run}>
      <span className="flex flex-col">
        <span>{embedName}</span>
      </span>
    </SelectableLink>
  );
}

export function EmbedSelectionView({ sourceId, id }: EmbedSelectionViewProps) {
  const { t } = useTranslation();
  const router = useOverlayRouter(id);
  const { run, watching, notfound, loading, items, errored } = useSourceScraping(sourceId, id);

  const sourceName = useMemo(() => {
    if (!sourceId) return "...";
    const sourceMeta = getCachedMetadata().find((s) => s.id === sourceId);
    return sourceMeta?.name ?? "...";
  }, [sourceId]);

  const lastSourceId = useRef<string | null>(null);
  useEffect(() => {
    if (lastSourceId.current === sourceId) return;
    lastSourceId.current = sourceId;
    if (!sourceId) return;
    run();
  }, [run, sourceId]);

  let content: ReactNode = null;
  if (loading)
    content = (
      <Menu.TextDisplay noIcon>
        <Loading />
      </Menu.TextDisplay>
    );
  else if (notfound)
    content = <Menu.TextDisplay title={t("player.menus.sources.noStream.title") ?? undefined}>{t("player.menus.sources.noStream.text")}</Menu.TextDisplay>;
  else if (items?.length === 0)
    content = <Menu.TextDisplay title={t("player.menus.sources.noEmbeds.title") ?? undefined}>{t("player.menus.sources.noEmbeds.text")}</Menu.TextDisplay>;
  else if (errored)
    content = <Menu.TextDisplay title={t("player.menus.sources.failed.title") ?? undefined}>{t("player.menus.sources.failed.text")}</Menu.TextDisplay>;
  else if (watching)
    content = null; // when it starts watching, empty the display
  else if (items && sourceId)
    content = items.map((v) => <EmbedOption key={`${v.embedId}-${v.url}`} embedId={v.embedId} url={v.url} routerId={id} sourceId={sourceId} />);

  return (
    <>
      <Menu.BackLink onClick={() => router.navigate("/source")}>{sourceName}</Menu.BackLink>
      <Menu.Section>{content}</Menu.Section>
    </>
  );
}

/** 片库直连线路：点击原地切换，不跳转 embeds 页；条目自带加载/失败反馈。选中=主题色高亮 */
function CatalogLineOption(props: { id: string; name: string; routerId: string; selected: boolean; onChoose?: (id: string) => void }) {
  const { run, loading, errored } = useSourceScraping(props.id, props.routerId);
  return (
    <button
      type="button"
      onClick={() => {
        props.onChoose?.(props.id);
        run();
      }}
      className={classNames(
        "flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors",
        props.selected
          ? "bg-video-context-buttons-active font-semibold text-white"
          : "text-video-context-type-main hover:bg-video-context-hoverColor",
      )}>
      <span className="min-w-0 truncate">{props.name}</span>
      {loading ? (
        <Spinner className="flex-shrink-0 text-lg" />
      ) : errored ? (
        <span className="flex flex-shrink-0 items-center text-video-context-error">
          <Icon className="ml-2" icon={Icons.WARNING} />
        </span>
      ) : null}
    </button>
  );
}

export function SourceSelectionView({ id, onChoose }: SourceSelectionViewProps) {
  const { t } = useTranslation();
  const router = useOverlayRouter(id);
  const metaType = usePlayerStore((s) => s.meta?.type);
  const currentSourceId = usePlayerStore((s) => s.sourceId);
  const sources = useMemo(() => {
    if (!metaType) return [];
    const all = getCachedMetadata()
      .filter((v) => v.type === "source")
      .filter((v) => v.mediaTypes?.includes(metaType));
    // 片库直连线路存在时只展示它们（同一批资源站，直连更快）；否则展示抓取源
    const catalogLines = all.filter((v) => v.id.startsWith("catalog-"));
    return catalogLines.length > 0 ? catalogLines : all;
  }, [metaType]);

  return (
    <>
      <Menu.Title>线路</Menu.Title>
      <Menu.Section className="pb-4">
        {sources.map((v) =>
          v.id.startsWith("catalog-") ? (
            <CatalogLineOption key={v.id} id={v.id} name={v.name} routerId={id} selected={v.id === currentSourceId} onChoose={onChoose} />
          ) : (
            <button
              key={v.id}
              type="button"
              onClick={() => {
                onChoose?.(v.id);
                router.navigate("/source/embeds");
              }}
              className={classNames(
                "flex w-full items-center rounded-lg px-3 py-2 text-left text-sm transition-colors",
                v.id === currentSourceId
                  ? "bg-video-context-buttons-active font-semibold text-white"
                  : "text-video-context-type-main hover:bg-video-context-hoverColor",
              )}>
              {v.name}
            </button>
          ),
        )}
      </Menu.Section>
    </>
  );
}
