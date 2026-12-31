import { gatewaySourcesInput, getQueryToken, setupGatewayRequest } from '@/utils/gateway';
import { mediaFromQuery } from '@/utils/media';
import { getGatewayProviders } from '@/utils/providers';
import { createSseResponse } from '@/utils/sse';
import { sendJson } from '@/utils/sending';
import { createTokenIfNeeded } from '@/utils/turnstile';

/**
 * GET /scrape
 *
 * Run all sources for a media item, streaming progress as SSE. Ends with a
 * `completed` event (RunOutput JSON) or a `noOutput` event when nothing was
 * found, matching useProviderScrape.tsx on the frontend.
 */
export default defineEventHandler(async (event) => {
  if (!(await setupGatewayRequest(event))) return;

  const providers = getGatewayProviders(gatewaySourcesInput(event));

  let media;
  try {
    media = mediaFromQuery(getQuery(event) as Record<string, unknown>);
  } catch (err: any) {
    return await sendJson({
      event,
      status: 400,
      data: { error: err?.message ?? 'invalid media' },
    });
  }

  // exchange a turnstile token for a jwt token, so the client can skip
  // turnstile verification on subsequent requests
  const refreshedToken = await createTokenIfNeeded(event, getQueryToken(event));

  return createSseResponse(event, async (send) => {
    if (refreshedToken) send('token', refreshedToken);
    const output = await providers.runAll({
      media,
      events: {
        init: (evt) => send('init', evt),
        start: (id) => send('start', id),
        update: (evt) => send('update', evt),
        discoverEmbeds: (evt) => send('discoverEmbeds', evt),
      },
    });
    if (output) send('completed', output);
    else send('noOutput', {});
  });
});
