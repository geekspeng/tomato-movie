import { FullScraperEvents, RunOutput, ScrapeMedia, flags } from "@tomato-movie/providers";
import { RefObject, useCallback, useEffect, useRef, useState } from "react";

import { isExtensionActiveCached } from "@/backend/extension/messaging";
import { prepareStream } from "@/backend/extension/streams";
import { fetchCatalogStreams } from "@/backend/helpers/catalogApi";
import { connectServerSideEvents, getCachedMetadata, makeProviderUrl, setCachedMetadata } from "@/backend/helpers/providerApi";
import { getLoadbalancedProviderApiUrl } from "@/backend/providers/fetchers";
import { getProviders } from "@/backend/providers/providers";

export interface ScrapingItems {
  id: string;
  children: string[];
}

export interface ScrapingSegment {
  name: string;
  id: string;
  embedId?: string;
  status: "failure" | "pending" | "notfound" | "success" | "waiting";
  reason?: string;
  error?: any;
  percentage: number;
}

type ScraperEvent<Event extends keyof FullScraperEvents> = Parameters<NonNullable<FullScraperEvents[Event]>>[0];

function useBaseScrape() {
  const [sources, setSources] = useState<Record<string, ScrapingSegment>>({});
  const [sourceOrder, setSourceOrder] = useState<ScrapingItems[]>([]);
  const [currentSource, setCurrentSource] = useState<string>();
  const lastId = useRef<string | null>(null);

  const initEvent = useCallback((evt: ScraperEvent<"init">) => {
    setSources(
      evt.sourceIds
        .map((v) => {
          const source = getCachedMetadata().find((s) => s.id === v);
          if (!source) throw new Error("invalid source id");
          const out: ScrapingSegment = {
            name: source.name,
            id: source.id,
            status: "waiting",
            percentage: 0,
          };
          return out;
        })
        .reduce<Record<string, ScrapingSegment>>((a, v) => {
          a[v.id] = v;
          return a;
        }, {}),
    );
    setSourceOrder(evt.sourceIds.map((v) => ({ id: v, children: [] })));
  }, []);

  const startEvent = useCallback((id: ScraperEvent<"start">) => {
    const lastIdTmp = lastId.current;
    setSources((s) => {
      if (s[id]) s[id].status = "pending";
      if (lastIdTmp && s[lastIdTmp] && s[lastIdTmp].status === "pending") s[lastIdTmp].status = "success";
      return { ...s };
    });
    setCurrentSource(id);
    lastId.current = id;
  }, []);

  const updateEvent = useCallback((evt: ScraperEvent<"update">) => {
    setSources((s) => {
      if (s[evt.id]) {
        s[evt.id].status = evt.status;
        s[evt.id].reason = evt.reason;
        s[evt.id].error = evt.error;
        s[evt.id].percentage = evt.percentage;
      }
      return { ...s };
    });
  }, []);

  const discoverEmbedsEvent = useCallback((evt: ScraperEvent<"discoverEmbeds">) => {
    setSources((s) => {
      evt.embeds.forEach((v) => {
        const source = getCachedMetadata().find((src) => src.id === v.embedScraperId);
        if (!source) throw new Error("invalid source id");
        const out: ScrapingSegment = {
          embedId: v.embedScraperId,
          name: source.name,
          id: v.id,
          status: "waiting",
          percentage: 0,
        };
        s[v.id] = out;
      });
      return { ...s };
    });
    setSourceOrder((s) => {
      const source = s.find((v) => v.id === evt.sourceId);
      if (!source) throw new Error("invalid source id");
      source.children = evt.embeds.map((v) => v.id);
      return [...s];
    });
  }, []);

  const startScrape = useCallback(() => {
    lastId.current = null;
  }, []);

  const getResult = useCallback((output: RunOutput | null) => {
    if (output && lastId.current) {
      setSources((s) => {
        if (!lastId.current) return s;
        if (s[lastId.current]) s[lastId.current].status = "success";
        return { ...s };
      });
    }
    return output;
  }, []);

  return {
    initEvent,
    startEvent,
    updateEvent,
    discoverEmbedsEvent,
    startScrape,
    getResult,
    sources,
    sourceOrder,
    currentSource,
  };
}

export function useScrape() {
  const { sources, sourceOrder, currentSource, updateEvent, discoverEmbedsEvent, initEvent, getResult, startEvent, startScrape } = useBaseScrape();

  const startScraping = useCallback(
    async (media: ScrapeMedia) => {
      startScrape();

      // 片库直连：索引命中则直接用库里的 m3u8 起播，跳过抓取（秒开），失败再走抓取
      try {
        const catalogSources = await fetchCatalogStreams(media);
        if (catalogSources.length > 0) {
          // 注册伪源到元数据缓存，让源列表 UI（init/start/update 事件）正常工作
          const known = getCachedMetadata();
          const newMetas = catalogSources
            .filter((s) => !known.find((m) => m.id === s.sourceId))
            .map((s) => ({ type: "source" as const, id: s.sourceId, rank: 0, name: s.name, mediaTypes: [media.type] }));
          if (newMetas.length > 0) setCachedMetadata([...known, ...newMetas]);

          initEvent({ sourceIds: catalogSources.map((s) => s.sourceId) });
          for (const source of catalogSources) {
            startEvent(source.sourceId);
            updateEvent({ id: source.sourceId, percentage: 100, status: "success" });
          }
          const chosen = catalogSources[0];
          const output: RunOutput = {
            sourceId: chosen.sourceId,
            stream: {
              id: "primary",
              type: "hls",
              playlist: chosen.url,
              flags: [flags.CORS_ALLOWED],
              captions: [],
            },
          };
          if (isExtensionActiveCached()) await prepareStream(output.stream);
          return getResult(output);
        }
      } catch (err) {
        console.warn("catalog direct-play lookup failed, falling back to scraping", err);
      }

      const providerApiUrl = getLoadbalancedProviderApiUrl();
      if (providerApiUrl && !isExtensionActiveCached()) {
        const baseUrlMaker = makeProviderUrl(providerApiUrl);
        const conn = await connectServerSideEvents<RunOutput | "">(baseUrlMaker.scrapeAll(media), ["completed", "noOutput"]);
        conn.on("init", initEvent);
        conn.on("start", startEvent);
        conn.on("update", updateEvent);
        conn.on("discoverEmbeds", discoverEmbedsEvent);
        const sseOutput = await conn.promise();
        if (sseOutput && isExtensionActiveCached()) await prepareStream(sseOutput.stream);

        return getResult(sseOutput === "" ? null : sseOutput);
      }

      const providers = getProviders();
      const output = await providers.runAll({
        media,
        events: {
          init: initEvent,
          start: startEvent,
          update: updateEvent,
          discoverEmbeds: discoverEmbedsEvent,
        },
      });
      if (output && isExtensionActiveCached()) await prepareStream(output.stream);
      return getResult(output);
    },
    [initEvent, startEvent, updateEvent, discoverEmbedsEvent, getResult, startScrape],
  );

  return {
    startScraping,
    sourceOrder,
    sources,
    currentSource,
  };
}

export function useListCenter(
  containerRef: RefObject<HTMLDivElement | null>,
  listRef: RefObject<HTMLDivElement | null>,
  sourceOrder: ScrapingItems[],
  currentSource: string | undefined,
) {
  const [renderedOnce, setRenderedOnce] = useState(false);

  const updatePosition = useCallback(() => {
    if (!containerRef.current) return;
    if (!listRef.current) return;

    const elements = [...listRef.current.querySelectorAll("div[data-source-id]")] as HTMLDivElement[];

    const currentIndex = elements.findIndex((e) => e.getAttribute("data-source-id") === currentSource);

    const currentElement = elements[currentIndex];

    if (!currentElement) return;

    const containerWidth = containerRef.current.getBoundingClientRect().width;
    const listWidth = listRef.current.getBoundingClientRect().width;

    const containerHeight = containerRef.current.getBoundingClientRect().height;

    const listTop = listRef.current.getBoundingClientRect().top;

    const currentTop = currentElement.getBoundingClientRect().top;
    const currentHeight = currentElement.getBoundingClientRect().height;

    const topDifference = currentTop - listTop;

    const listNewLeft = containerWidth / 2 - listWidth / 2;
    const listNewTop = containerHeight / 2 - topDifference - currentHeight / 2;

    listRef.current.style.transform = `translateY(${listNewTop}px) translateX(${listNewLeft}px)`;
    setTimeout(() => {
      setRenderedOnce(true);
    }, 150);
  }, [currentSource, containerRef, listRef, setRenderedOnce]);

  const updatePositionRef = useRef(updatePosition);

  useEffect(() => {
    updatePosition();
    updatePositionRef.current = updatePosition;
  }, [updatePosition, sourceOrder]);

  useEffect(() => {
    function resize() {
      updatePositionRef.current();
    }
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
    };
  }, []);

  return renderedOnce;
}
