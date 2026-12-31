import { searchCatalog } from "@/utils/catalog/queries";
import { setupGatewayRequest } from "@/utils/gateway";

/** GET /api/catalog/search?q=&page=&size= */
export default defineEventHandler(async (event) => {
  if (!(await setupGatewayRequest(event))) return;

  const q = getQuery(event) as Record<string, unknown>;
  const first = (v: unknown) => (Array.isArray(v) ? v[0] : v);
  const query = (first(q.q) as string) ?? "";
  if (!query.trim()) {
    throw createError({ statusCode: 400, statusMessage: "missing q" });
  }

  return searchCatalog(query, Number(first(q.page)) || 1, Number(first(q.size)) || undefined);
});
