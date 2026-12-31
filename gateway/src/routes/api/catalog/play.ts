import { reportCatalogPlay } from "@/utils/catalog/stats";
import { setupGatewayRequest } from "@/utils/gateway";

/**
 * POST /api/catalog/play   body: { tmdbId }
 *
 * Play-stat write-back from the web player: reported once per fresh catalog
 * lookup that yielded playable lines (line switching and cache hits do not
 * re-report). All-methods handler so the CORS preflight of the JSON POST is
 * answered by setupGatewayRequest; token policy matches the other catalog
 * endpoints (public unless Turnstile is configured on the gateway).
 */
export default defineEventHandler(async (event) => {
  if (!(await setupGatewayRequest(event))) return;

  if (event.method !== "POST") {
    setHeader(event, "allow", "POST");
    throw createError({ statusCode: 405, statusMessage: "method not allowed" });
  }

  const body = await readBody<Record<string, unknown>>(event).catch(() => null);
  const raw = body?.tmdbId;
  const tmdbId =
    typeof raw === "string" ? raw.trim() : typeof raw === "number" && Number.isFinite(raw) ? String(raw) : "";
  if (!tmdbId) throw createError({ statusCode: 400, statusMessage: "tmdbId is required" });

  return { ok: true, updated: reportCatalogPlay(tmdbId) };
});
