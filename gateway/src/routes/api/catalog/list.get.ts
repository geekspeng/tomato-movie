import { listCatalog } from "@/utils/catalog/queries";
import { setupGatewayRequest } from "@/utils/gateway";

/** GET /api/catalog/list?type=&cat=&year=&area=&lang=&sort=time|score|hits&page=&size= */
export default defineEventHandler(async (event) => {
  if (!(await setupGatewayRequest(event))) return;

  const q = getQuery(event) as Record<string, unknown>;
  const first = (v: unknown) => (Array.isArray(v) ? v[0] : v);

  return listCatalog({
    type: first(q.type) as string | undefined,
    cat: first(q.cat) as string | undefined,
    year: Number(first(q.year)) || undefined,
    area: first(q.area) as string | undefined,
    lang: first(q.lang) as string | undefined,
    sort: first(q.sort) as "time" | "score" | "hits" | undefined,
    page: Number(first(q.page)) || 1,
    size: Number(first(q.size)) || undefined,
  });
});
