import { runCollect } from "@/utils/catalog/collect";

/**
 * Scheduled incremental collection (see `scheduledTasks` in nitro.config.ts):
 * pulls everything the stations updated in the last CATALOG_INCREMENT_HOURS
 * hours and refreshes TMDB matches.
 */
export default defineTask({
  meta: {
    name: "catalog:collect",
    description: "Incremental catalog collection + TMDB matching",
  },
  async run() {
    const cfg = useRuntimeConfig();
    const hours = Number(cfg.catalogIncrementHours) || Number(process.env.CATALOG_INCREMENT_HOURS) || 24;

    const summary = await runCollect({
      sourcesInput: cfg.gatewaySources || process.env.GATEWAY_SOURCES || "",
      mode: "increment",
      hours,
    });
    console.log("[catalog:collect] done", JSON.stringify(summary));
    return { result: "ok" };
  },
});
