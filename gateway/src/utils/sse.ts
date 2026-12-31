import type { H3Event } from 'h3';

type SendFn = (eventName: string, data: unknown) => void;

const sseHeaders: Record<string, string> = {
  'content-type': 'text/event-stream; charset=utf-8',
  'cache-control': 'no-cache, no-transform',
  connection: 'keep-alive',
  'x-accel-buffering': 'no',
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'X-Token, Content-Type',
};

/**
 * Run an async operation and stream its progress as server-sent events.
 *
 * The frontend (web/src/backend/helpers/providerApi.ts) listens with
 * EventSource, so every message is emitted as a named event with a JSON
 * (or pre-serialized string) payload. Errors are reported through a named
 * `error` event: `{ name, message, details }`.
 */
export function createSseResponse(event: H3Event, run: (send: SendFn) => Promise<void>): Response {
  const encoder = new TextEncoder();
  let ping: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const finish = () => {
        if (ping) clearInterval(ping);
        ping = null;
        closed = true;
      };

      // stop pinging when the client disconnects (node preset only)
      try {
        (event.node as any)?.req?.once?.('close', finish);
      } catch {}

      const send: SendFn = (eventName, data) => {
        if (closed) return;
        const payload = typeof data === 'string' ? data : JSON.stringify(data);
        try {
          controller.enqueue(encoder.encode(`event: ${eventName}\ndata: ${payload}\n\n`));
        } catch {
          finish();
        }
      };

      // keep the connection alive through proxies/middleboxes
      ping = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(': ping\n\n'));
        } catch {
          finish();
        }
      }, 15000);

      try {
        await run(send);
      } catch (err: any) {
        send('error', {
          name: err?.name ?? 'Error',
          message: err?.message ?? String(err),
          details: err?.details,
        });
      } finally {
        finish();
        try {
          controller.close();
        } catch {}
      }
    },
    cancel() {
      if (ping) clearInterval(ping);
      ping = null;
    },
  });

  return new Response(stream, { headers: sseHeaders });
}
