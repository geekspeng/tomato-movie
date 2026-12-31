import { catalogRank } from "@/utils/catalog/queries";
import { setupGatewayRequest } from "@/utils/gateway";

/** GET /api/catalog/rank?range=week|month|all */
export default defineEventHandler(async (event) => {
  if (!(await setupGatewayRequest(event))) return;

  const q = getQuery(event) as Record<string, unknown>;
  const raw = (Array.isArray(q.range) ? q.range[0] : q.range) as string | undefined;
  const range = raw === "month" || raw === "all" ? raw : "week";
  return catalogRank(range);
});
