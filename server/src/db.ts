import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import * as schema from "./schema";

export type DB = ReturnType<typeof openDb>;

const MIGRATIONS = resolve(import.meta.dir, "../../drizzle");

/** DB를 열고 drizzle/ 폴더의 마이그레이션을 적용합니다. ":memory:"는 테스트용입니다. */
export function openDb(path = process.env.DB_PATH ?? "data/app.db") {
  if (path !== ":memory:") mkdirSync(dirname(resolve(path)), { recursive: true });
  const sqlite = new Database(path, { create: true });
  sqlite.run("PRAGMA journal_mode = WAL;");
  sqlite.run("PRAGMA foreign_keys = ON;");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: MIGRATIONS });
  return db;
}
