/**
 * Catalog database (SQLite via node:sqlite, Node >= 22.5).
 *
 * The DB is opened lazily on first catalog use: on non-Node runtimes
 * (cloudflare workers) only the scrape/proxy endpoints are expected to work,
 * catalog routes will answer 500 with a clear message instead of crashing the
 * whole server at boot.
 */
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

type AnyDatabase = {
  exec(sql: string): void;
  prepare(sql: string): {
    run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
    get(...params: unknown[]): any;
    all(...params: unknown[]): any[];
  };
};

let catalogDb: AnyDatabase | null = null;

function resolveDbPath(): string {
  const configured = useRuntimeConfig().catalogDbPath || process.env.CATALOG_DB_PATH || "";
  const raw = configured || ".data/catalog.db";
  return raw;
}

export function getCatalogDb(): AnyDatabase {
  if (catalogDb) return catalogDb;

  // avoid a static `import 'node:sqlite'` so non-node builds keep working
  const sqlite = (process as any).getBuiltinModule?.("node:sqlite");
  if (!sqlite?.DatabaseSync) {
    throw createError({
      statusCode: 500,
      statusMessage: "catalog requires the Node runtime (>=22.5, node:sqlite); it is not available in this deploy target",
    });
  }

  const dbPath = resolveDbPath();
  const dir = dirname(dbPath);
  if (dir && dir !== ".") mkdirSync(dir, { recursive: true });

  const db = new sqlite.DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA synchronous = NORMAL;");
  migrate(db);

  catalogDb = db;
  return catalogDb;
}

function migrate(db: AnyDatabase) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS vod (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_id TEXT NOT NULL,
      vod_id TEXT NOT NULL,
      name TEXT NOT NULL,
      norm_name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'movie',
      category TEXT,
      year INTEGER,
      area TEXT,
      lang TEXT,
      pic TEXT,
      content TEXT,
      director TEXT,
      actor TEXT,
      remarks TEXT,
      hits INTEGER DEFAULT 0,
      local_hits INTEGER NOT NULL DEFAULT 0,
      score REAL DEFAULT 0,
      tmdb_id TEXT,
      tmdb_type TEXT,
      poster TEXT,
      rating REAL,
      episodes TEXT,
      updated_at INTEGER,
      collected_at INTEGER,
      matched_at INTEGER,
      match_attempts INTEGER DEFAULT 0,
      UNIQUE(source_id, vod_id)
    );
    CREATE INDEX IF NOT EXISTS idx_vod_norm ON vod(norm_name);
    CREATE INDEX IF NOT EXISTS idx_vod_updated ON vod(updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_vod_filter ON vod(type, year);
    CREATE INDEX IF NOT EXISTS idx_vod_match ON vod(match_attempts, tmdb_id);
    CREATE INDEX IF NOT EXISTS idx_vod_tmdb ON vod(tmdb_id);
  `);

  // older DBs (created before play-stat write-back) lack the local_hits column
  const cols = db.prepare("PRAGMA table_info(vod)").all() as Array<{ name: string }>;
  if (!cols.some((col) => col.name === "local_hits")) {
    db.exec("ALTER TABLE vod ADD COLUMN local_hits INTEGER NOT NULL DEFAULT 0;");
  }
}
