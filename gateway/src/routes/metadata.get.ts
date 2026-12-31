import { gatewaySourcesInput, setupGatewayRequest } from '@/utils/gateway';
import { getGatewayProviders } from '@/utils/providers';

/**
 * GET /metadata
 *
 * Returns `[sourceMeta[], embedMeta[]]`, the frontend flattens it
 * (see fetchMetadata() in web/src/backend/helpers/providerApi.ts).
 */
export default defineEventHandler(async (event) => {
  if (!(await setupGatewayRequest(event))) return;

  const providers = getGatewayProviders(gatewaySourcesInput(event));
  return [providers.listSources(), providers.listEmbeds()];
});
