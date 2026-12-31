import { EmbedOutput, NotFoundError, SourcererOutput } from "@tomato-movie/providers";
import { t } from "i18next";
import { useEffect, useRef } from "react";
import { useAsyncFn } from "react-use";

import { isExtensionActiveCached } from "@/backend/extension/messaging";
import { prepareStream } from "@/backend/extension/streams";
import { getCatalogStreamSource } from "@/backend/helpers/catalogApi";
import { connectServerSideEvents, makeProviderUrl } from "@/backend/helpers/providerApi";
import { scrapeSourceOutputToProviderMetric, useReportProviders } from "@/backend/helpers/report";
import { getLoadbalancedProviderApiUrl } from "@/backend/providers/fetchers";
import { getProviders } from "@/backend/providers/providers";
import { consumeSourceSwitchRevert, notifySourceSwitch, recordSourceSwitch } from "@/components/player/atoms/SourceSwitchToast";
import { convertProviderCaption } from "@/components/player/utils/captions";
import { convertRunoutputToSource } from "@/components/player/utils/convertRunoutputToSource";
import { useOverlayRouter } from "@/hooks/useOverlayRouter";
import { metaToScrapeMedia, playerStatus } from "@/stores/player/slices/source";
import { usePlayerStore } from "@/stores/player/store";

export function useEmbedScraping(routerId: string, sourceId: string, url: string, embedId: string) {
  const setSource = usePlayerStore((s) => s.setSource);
  const setCaption = usePlayerStore((s) => s.setCaption);
  const setSourceId = usePlayerStore((s) => s.setSourceId);
  const progress = usePlayerStore((s) => s.progress.time);
  const meta = usePlayerStore((s) => s.meta);
  const router = useOverlayRouter(routerId);
  const { report } = useReportProviders();

  const [request, run] = useAsyncFn(async () => {
    const providerApiUrl = getLoadbalancedProviderApiUrl();
    let result: EmbedOutput | undefined;
    if (!meta) return;
    try {
      if (providerApiUrl && !isExtensionActiveCached()) {
        const baseUrlMaker = makeProviderUrl(providerApiUrl);
        const conn = await connectServerSideEvents<EmbedOutput>(baseUrlMaker.scrapeEmbed(embedId, url), ["completed", "noOutput"]);
        result = await conn.promise();
      } else {
        result = await getProviders().runEmbedScraper({
          id: embedId,
          url,
        });
      }
    } catch (err) {
      console.error(`Failed to scrape ${embedId}`, err);
      const notFound = err instanceof NotFoundError;
      const status = notFound ? "notfound" : "failed";
      report([scrapeSourceOutputToProviderMetric(meta, sourceId, embedId, status, err)]);
      throw err;
    }
    report([scrapeSourceOutputToProviderMetric(meta, sourceId, null, "success", null)]);
    if (isExtensionActiveCached()) await prepareStream(result.stream[0]);
    setSourceId(sourceId);
    setCaption(null);
    setSource(convertRunoutputToSource({ stream: result.stream[0] }), convertProviderCaption(result.stream[0].captions), progress);
    router.close();
  }, [embedId, sourceId, meta, router, report, setCaption]);

  return {
    run,
    loading: request.loading,
    errored: !!request.error,
  };
}

export function useSourceScraping(sourceId: string | null, routerId: string) {
  const meta = usePlayerStore((s) => s.meta);
  const setSource = usePlayerStore((s) => s.setSource);
  const setCaption = usePlayerStore((s) => s.setCaption);
  const setSourceId = usePlayerStore((s) => s.setSourceId);
  const progress = usePlayerStore((s) => s.progress.time);
  const router = useOverlayRouter(routerId);
  const { report } = useReportProviders();

  const [request, run] = useAsyncFn(async () => {
    if (!sourceId || !meta) return null;

    // 片库直连伪源：直接用查询缓存里的 m3u8 换线，不走抓取
    if (sourceId.startsWith("catalog-")) {
      const catalogSource = getCatalogStreamSource(sourceId);
      if (!catalogSource) {
        notifySourceSwitch(t("player.menus.sources.switchFailed"), false);
        throw new Error("catalog line is not cached");
      }
      const snapshot = usePlayerStore.getState();
      setSourceId(sourceId);
      setCaption(null);
      setSource({ type: "hls", url: catalogSource.url }, [], progress);
      recordSourceSwitch({ sourceId: snapshot.sourceId, source: snapshot.source });
      notifySourceSwitch(`${t("player.menus.sources.switched")} ${catalogSource.name}`, true);
      router.close();
      return null;
    }

    const scrapeMedia = metaToScrapeMedia(meta);
    const providerApiUrl = getLoadbalancedProviderApiUrl();

    let result: SourcererOutput | undefined;
    try {
      if (providerApiUrl && !isExtensionActiveCached()) {
        const baseUrlMaker = makeProviderUrl(providerApiUrl);
        const conn = await connectServerSideEvents<SourcererOutput>(baseUrlMaker.scrapeSource(sourceId, scrapeMedia), ["completed", "noOutput"]);
        result = await conn.promise();
      } else {
        result = await getProviders().runSourceScraper({
          id: sourceId,
          media: scrapeMedia,
        });
      }
    } catch (err) {
      console.error(`Failed to scrape ${sourceId}`, err);
      const notFound = err instanceof NotFoundError;
      const status = notFound ? "notfound" : "failed";
      report([scrapeSourceOutputToProviderMetric(meta, sourceId, null, status, err)]);
      throw err;
    }
    report([scrapeSourceOutputToProviderMetric(meta, sourceId, null, "success", null)]);

    if (result.stream) {
      if (isExtensionActiveCached()) await prepareStream(result.stream[0]);
      setCaption(null);
      setSource(convertRunoutputToSource({ stream: result.stream[0] }), convertProviderCaption(result.stream[0].captions), progress);
      setSourceId(sourceId);
      router.close();
      return null;
    }
    if (result.embeds.length === 1) {
      let embedResult: EmbedOutput | undefined;
      if (!meta) return;
      try {
        if (providerApiUrl && !isExtensionActiveCached()) {
          const baseUrlMaker = makeProviderUrl(providerApiUrl);
          const conn = await connectServerSideEvents<EmbedOutput>(baseUrlMaker.scrapeEmbed(result.embeds[0].embedId, result.embeds[0].url), [
            "completed",
            "noOutput",
          ]);
          embedResult = await conn.promise();
        } else {
          embedResult = await getProviders().runEmbedScraper({
            id: result.embeds[0].embedId,
            url: result.embeds[0].url,
          });
        }
      } catch (err) {
        console.error(`Failed to scrape ${result.embeds[0].embedId}`, err);
        const notFound = err instanceof NotFoundError;
        const status = notFound ? "notfound" : "failed";
        report([scrapeSourceOutputToProviderMetric(meta, sourceId, result.embeds[0].embedId, status, err)]);
        throw err;
      }
      report([scrapeSourceOutputToProviderMetric(meta, sourceId, result.embeds[0].embedId, "success", null)]);
      setSourceId(sourceId);
      setCaption(null);
      if (isExtensionActiveCached()) await prepareStream(embedResult.stream[0]);
      setSource(convertRunoutputToSource({ stream: embedResult.stream[0] }), convertProviderCaption(embedResult.stream[0].captions), progress);
      router.close();
    }
    return result.embeds;
  }, [sourceId, meta, router, setCaption]);

  return {
    run,
    watching: (request.value ?? null) === null,
    loading: request.loading,
    items: request.value,
    notfound: !!(request.error instanceof NotFoundError),
    errored: !!request.error,
  };
}

/**
 * 线路直切后的播放错误自动回退：新线路 30s 内播放出错就恢复切换前的源并提示。
 */
export function useSourceErrorRevert() {
  const status = usePlayerStore((s) => s.status);
  const setSource = usePlayerStore((s) => s.setSource);
  const setSourceId = usePlayerStore((s) => s.setSourceId);
  const lastStatus = useRef(status);

  useEffect(() => {
    const wasError = lastStatus.current === playerStatus.PLAYBACK_ERROR;
    lastStatus.current = status;
    if (status !== playerStatus.PLAYBACK_ERROR || wasError) return;

    const prev = consumeSourceSwitchRevert();
    if (!prev?.source) return;
    const progress = usePlayerStore.getState().progress.time;
    setSourceId(prev.sourceId);
    setSource(prev.source as Parameters<typeof setSource>[0], [], progress);
    notifySourceSwitch(t("player.menus.sources.switchReverted"), false);
  }, [status, setSource, setSourceId]);
}
