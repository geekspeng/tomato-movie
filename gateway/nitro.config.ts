import { join } from "path";
import pkg from "./package.json";

//https://nitro.unjs.io/config
export default defineNitroConfig({
  noPublicDir: true,
  srcDir: "./src",
  // nitro's default manual chunking (grouping nitro runtime modules) creates
  // circular chunks with rollup >= 4.68, crashing at startup with TDZ errors
  // ("Cannot access 'STR_SPLITTERS'/'appConfig' before initialization"). This
  // server is a single-entry static-import graph, so disable manual chunking
  // entirely and let rollup assign chunks automatically (acyclic).
  rollupConfig: {
    output: {
      manualChunks() {}
    }
  },
  runtimeConfig: {
    version: pkg.version,
    // comma separated `id|name|baseUrl` entries (appleCMS provide/vod endpoints).
    // override at runtime with NITRO_GATEWAY_SOURCES or GATEWAY_SOURCES env.
    gatewaySources: process.env.GATEWAY_SOURCES || "",
    // catalog (requires Node >= 22.5 / node:sqlite)
    catalogDbPath: process.env.CATALOG_DB_PATH || "",
    catalogAdminToken: process.env.CATALOG_ADMIN_TOKEN || "",
    catalogIncrementHours: process.env.CATALOG_INCREMENT_HOURS || "",
    catalogCollectPages: process.env.CATALOG_COLLECT_PAGES || "",
    tmdbApiKey: process.env.TMDB_READ_API_KEY || ""
  },
  scheduledTasks: {
    // daily incremental collection at 04:00 (node preset only)
    "0 4 * * *": ["catalog:collect"]
  },
  alias: {
    "@": join(__dirname, "src")
  }
});
