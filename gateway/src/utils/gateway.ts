import { H3Event, EventHandlerRequest } from 'h3';

import { sendJson } from '@/utils/sending';
import { isAllowedToMakeRequestWithToken } from '@/utils/turnstile';

function firstQueryValue(input: unknown): string | undefined {
  if (Array.isArray(input)) return typeof input[0] === 'string' ? input[0] : undefined;
  return typeof input === 'string' ? input : undefined;
}

/** token query parameter, used by EventSource (SSE) requests */
export function getQueryToken(event: H3Event<EventHandlerRequest>): string | null {
  return firstQueryValue((getQuery(event) as Record<string, unknown>).token) ?? null;
}

/**
 * Shared setup for gateway endpoints: CORS preflight handling and token
 * validation. The token may come from the `token` query parameter (needed for
 * SSE, because EventSource cannot set headers) or the `X-Token` header.
 *
 * Returns false when the request was handled (preflight) or rejected (401).
 */
export async function setupGatewayRequest(event: H3Event<EventHandlerRequest>): Promise<boolean> {
  if (isPreflightRequest(event)) {
    await handleCors(event, {});
    return false;
  }
  setHeader(event, 'access-control-allow-origin', '*');
  setHeader(event, 'access-control-allow-methods', 'GET, POST, OPTIONS');
  setHeader(event, 'access-control-allow-headers', 'X-Token, Content-Type');

  const query = getQuery(event) as Record<string, unknown>;
  const token = firstQueryValue(query.token) ?? event.headers.get('X-Token');
  const allowed = await isAllowedToMakeRequestWithToken(token, event);
  if (!allowed) {
    await sendJson({
      event,
      status: 401,
      data: {
        error: 'Invalid or missing token',
      },
    });
    return false;
  }
  return true;
}

export function gatewaySourcesInput(event?: H3Event): string {
  // NITRO_GATEWAY_SOURCES env overrides the runtimeConfig default (GATEWAY_SOURCES)
  return useRuntimeConfig(event).gatewaySources || process.env.GATEWAY_SOURCES || '';
}
