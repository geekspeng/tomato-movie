import { catalogHome } from "@/utils/catalog/queries";
import { setupGatewayRequest } from "@/utils/gateway";

/** GET /api/catalog/home - recent updates + hot, for the home page */
export default defineEventHandler(async (event) => {
  if (!(await setupGatewayRequest(event))) return;
  return catalogHome();
});
