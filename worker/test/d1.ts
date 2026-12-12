import Database from "better-sqlite3";
import { readdirSync, readFileSync } from "node:fs";

// An in-memory SQLite with every real migration applied, behind the slice of the
// D1 API the routes use. Wrong SQL, column order or bindings fail for real here.
export function createTestDB() {
  const sqlite = new Database(":memory:");
  for (const file of readdirSync("migrations").sort()) {
    sqlite.exec(readFileSync(`migrations/${file}`, "utf8"));
  }

  const statement = (sql: string, values: unknown[] = []) => ({
    bind: (...next: unknown[]) => statement(sql, next),
    first: async () => sqlite.prepare(sql).get(...values) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
    run: async () => sqlite.prepare(sql).run(...values),
  });

  return {
    sqlite,
    DB: { prepare: (sql: string) => statement(sql) } as unknown as D1Database,
  };
}
