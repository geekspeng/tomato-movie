import { gatewaySourcesInput, getQueryToken, setupGatewayRequest } from '@/utils/gateway';
import { mediaFromQuery } from '@/utils/media';
import { getGatewayProviders } from '@/utils/providers';
import { createSseResponse } from '@/utils/sse';
import { sendJson } from '@/utils/sending';
import { createTokenIfNeeded } from '@/utils/turnstile';

function firstQueryValue(input: unknown): string | undefined {
  if (Array.isArray(input)) return typeof input[0] === 'string' ? input[0] : undefined;
  return typeof input === 'string' ? input : undefined;
}

/**
 * GET /scrape/source?id=<sourceId>&<media query>
 *
 * Run a single source scraper, streaming progress as SSE. Ends with a
 * `completed` event (SourcererOutput JSON) or an `error` event, matching
 * useSourceSelection.ts on the frontend.
 */
export default defineEventHandler(async (event) => {
  if (!(await setupGatewayRequest(event))) return;

  const providers = getGatewayProviders(gatewaySourcesInput(event));

  const query = getQuery(event) as Record<string, unknown>;
  const id = firstQueryValue(query.id);
  if (!id) {
    return await sendJson({
      event,
      status: 400,
      data: { error: 'missing id' },
    });
  }

  let media;
  try {
    media = mediaFromQuery(query);
  } catch (err: any) {
    return await sendJson({
      event,
      status: 400,
      data: { error: err?.message ?? 'invalid media' },
    });
  }

  const refreshedToken = await createTokenIfNeeded(event, getQueryToken(event));

  return createSseResponse(event, async (send) => {
    if (refreshedToken) send('token', refreshedToken);
    const output = await providers.runSourceScraper({
      media,
      id,
      events: {
        update: (evt) => send('update', evt),
      },
    });
    send('completed', output);
  });
});
