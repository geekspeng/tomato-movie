import { buildProviders, createMaccmsScraper, makeProviders, makeStandardFetcher, targets } from "@tomato-movie/providers";

import { isExtensionActiveCached } from "@/backend/extension/messaging";
import { makeExtensionFetcher, makeLoadBalancedSimpleProxyFetcher } from "@/backend/providers/fetchers";
import { conf } from "@/setup/config";

type ParsedMaccmsSource = {
  id: string;
  name: string;
  baseUrl: string;
};

/**
 * Parse VITE_MACCMS_SOURCES into source configs.
 *
 * Format: comma separated entries of `id|name|baseUrl`, where baseUrl is an
 * appleCMS (maccms) `provide/vod` JSON endpoint, e.g.
 *   ffzy|Feifan|https://api.ffzyapi.com/api.php/provide/vod/
 */
export function parseMaccmsSources(input: string): ParsedMaccmsSource[] {
  return (input ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
    .map((entry) => {
      const [id, name, baseUrl] = entry.split("|").map((part) => part.trim());
      return { id, name, baseUrl };
    })
    .filter((config) => config.id && config.name && config.baseUrl);
}

export function getProviders() {
  if (isExtensionActiveCached()) {
    return makeProviders({
      fetcher: makeExtensionFetcher(),
      target: targets.BROWSER_EXTENSION,
      consistentIpForRequests: true,
    });
  }

  // extra appleCMS resource stations configured at runtime; ranks are unique
  // among themselves and far above builtin ranks, so config order == priority
  const extraSources = parseMaccmsSources(conf().MACCMS_SOURCES);
  if (extraSources.length > 0) {
    const builder = buildProviders()
      .setTarget(targets.BROWSER)
      .setFetcher(makeStandardFetcher(fetch))
      .setProxiedFetcher(makeLoadBalancedSimpleProxyFetcher())
      .addBuiltinProviders();
    extraSources.forEach((config, index) => {
      builder.addSource(createMaccmsScraper({ ...config, rank: 50000 - index }));
    });
    return builder.build();
  }

  return makeProviders({
    fetcher: makeStandardFetcher(fetch),
    proxiedFetcher: makeLoadBalancedSimpleProxyFetcher(),
    target: targets.BROWSER,
  });
}
