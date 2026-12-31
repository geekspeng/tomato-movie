export type GatewaySourceConfig = {
  id: string;
  name: string;
  baseUrl: string;
};

// default source, used when GATEWAY_SOURCES is not configured
export const defaultGatewaySources =
  'ffzy|Feifan (ffzy)|https://api.ffzyapi.com/api.php/provide/vod/';

/**
 * Parse the GATEWAY_SOURCES env value into source configs.
 *
 * Format: comma separated entries of `id|name|baseUrl`, e.g.
 *   ffzy|Feifan|https://api.ffzyapi.com/api.php/provide/vod/,lz|Liangzi|https://cj.lziapi.com/api.php/provide/vod
 *
 * Every baseUrl must be an appleCMS (maccms) `provide/vod` JSON endpoint.
 */
export function parseGatewaySources(input: string): GatewaySourceConfig[] {
  const entries = (input ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  const configs: GatewaySourceConfig[] = [];
  const seenIds = new Set<string>();
  for (const entry of entries) {
    const parts = entry.split('|').map((part) => part.trim());
    if (parts.length < 3) continue;
    const [id, name, baseUrl] = parts;
    if (!id || !name || !baseUrl || seenIds.has(id)) continue;
    seenIds.add(id);
    configs.push({ id, name, baseUrl });
  }
  return configs;
}
