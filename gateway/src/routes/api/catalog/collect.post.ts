import { runCollect } from "@/utils/catalog/collect";
import type { CollectMode } from "@/utils/catalog/collect";
import { gatewaySourcesInput } from "@/utils/gateway";

/**
 * POST /api/catalog/collect?mode=recent|increment|full&pages=&hours=
 *
 * Manual catalog collection trigger. Protected by CATALOG_ADMIN_TOKEN
 * (header `x-admin-token`) when that env is set. `full` collects every page
 * of every source and can take a long time - prefer running it against the
 * task/cron or with patience.
 */
export default defineEventHandler(async (event) => {
  const adminToken = useRuntimeConfig(event).catalogAdminToken || process.env.CATALOG_ADMIN_TOKEN || "";
  if (adminToken && event.headers.get("x-admin-token") !== adminToken) {
    throw createError({ statusCode: 401, statusMessage: "invalid admin token" });
  }

  const q = getQuery(event) as Record<string, unknown>;
  const first = (v: unknown) => (Array.isArray(v) ? v[0] : v);
  const rawMode = first(q.mode) as string | undefined;
  const mode: CollectMode = rawMode === "full" || rawMode === "increment" ? rawMode : "recent";

  const cfg = useRuntimeConfig(event);
  const pages = Number(first(q.pages)) || Number(cfg.catalogCollectPages) || 5;
  const hours = Number(first(q.hours)) || Number(cfg.catalogIncrementHours) || 24;

  return await runCollect({
    sourcesInput: gatewaySourcesInput(event),
    mode,
    pages,
    hours,
  });
});
