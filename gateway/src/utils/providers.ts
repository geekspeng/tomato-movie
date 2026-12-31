import { buildProviders, createMaccmsScraper, makeStandardFetcher, targets } from '@tomato-movie/providers';
import type { ProviderControls } from '@tomato-movie/providers';

import { defaultGatewaySources, parseGatewaySources } from '@/utils/sources';

let cachedProviders: ProviderControls | null = null;

/**
 * Build (once) the provider list used by the gateway endpoints.
 *
 * The gateway runs server-side, so it has no CORS restrictions: the "proxied"
 * fetcher is just a direct fetch. The target is still BROWSER, because the
 * streams it returns are played directly by the user's browser (hls.js) and
 * must therefore be CORS_ALLOWED / not IP locked.
 */
export function getGatewayProviders(sourcesInput: string): ProviderControls {
  if (cachedProviders) return cachedProviders;

  // node 18+ / workers both expose global fetch
  const directFetcher = makeStandardFetcher(((...args: Parameters<typeof fetch>) => fetch(...args)) as any);

  const builder = buildProviders().setTarget(targets.BROWSER).setFetcher(directFetcher).setProxiedFetcher(directFetcher);

  // fall back to the built-in default source (ffzy) when nothing is configured
  const sources = parseGatewaySources(sourcesInput || defaultGatewaySources);

  // ranks must be unique: descending from config order, config order == priority
  sources.forEach((source, index) => {
    builder.addSource(
      createMaccmsScraper({
        ...source,
        rank: 100 - index,
      }),
    );
  });

  cachedProviders = builder.build();
  return cachedProviders;
}
