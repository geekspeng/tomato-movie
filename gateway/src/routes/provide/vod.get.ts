import { provideDetail, provideList } from "@/utils/catalog/provide";
import { setupGatewayRequest } from "@/utils/gateway";

function firstQueryValue(input: unknown): string | undefined {
  if (Array.isArray(input)) return typeof input[0] === "string" ? input[0] : undefined;
  return typeof input === "string" ? input : undefined;
}

/**
 * GET /provide/vod
 *
 * appleCMS `provide/vod` JSON compatibility endpoint backed by the catalog.
 * Add the gateway as ONE source in any TVBox-style client:
 *   {"key":"tomato","name":"Tomato片库","type":0,"api":"https://gateway.example.com/provide/vod"}
 */
export default defineEventHandler(async (event) => {
  if (!(await setupGatewayRequest(event))) return;

  const query = getQuery(event) as Record<string, unknown>;
  const ac = firstQueryValue(query.ac) ?? "list";
  const num = (name: string) => {
    const value = Number(firstQueryValue(query[name]));
    return Number.isFinite(value) && value > 0 ? value : undefined;
  };
  const str = (name: string) => firstQueryValue(query[name]) || undefined;

  if (ac === "list") {
    return provideList({ pg: num("pg"), t: str("t"), wd: str("wd"), h: num("h") });
  }
  return provideDetail({ ids: str("ids"), wd: str("wd"), t: str("t"), pg: num("pg") });
});
