import { catalogDetail } from "@/utils/catalog/queries";
import { setupGatewayRequest } from "@/utils/gateway";

/** GET /api/catalog/detail/:id */
export default defineEventHandler(async (event) => {
  if (!(await setupGatewayRequest(event))) return;

  const id = Number(getRouterParam(event, "id"));
  if (!id || id < 1) {
    throw createError({ statusCode: 400, statusMessage: "invalid id" });
  }

  const detail = catalogDetail(id);
  if (!detail) {
    throw createError({ statusCode: 404, statusMessage: "not found" });
  }
  return detail;
});
