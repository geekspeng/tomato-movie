import { catalogRank } from "@/utils/catalog/queries";
import { setupGatewayRequest } from "@/utils/gateway";

/** GET /api/catalog/rank?range=week|month|all&type=movie|show|anime|variety */
export default defineEventHandler(async (event) => {
  if (!(await setupGatewayRequest(event))) return;

  const q = getQuery(event) as Record<string, unknown>;
  const raw = (Array.isArray(q.range) ? q.range[0] : q.range) as string | undefined;
  const range = raw === "month" || raw === "all" ? raw : "week";
  const rawType = (Array.isArray(q.type) ? q.type[0] : q.type) as string | undefined;
  const type = ["movie", "show", "anime", "variety"].includes(rawType ?? "") ? rawType : undefined;
  const rawSize = Number(Array.isArray(q.size) ? q.size[0] : q.size);
  const size = Number.isFinite(rawSize) && rawSize > 0 ? Math.min(50, Math.floor(rawSize)) : 20;
  return catalogRank(range, size, type);
});
