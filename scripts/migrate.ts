import "dotenv/config";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Client } from "pg";
import { buildPgConfig } from "../src/data/pgConfig.js";

async function migrate() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    if (process.argv.includes("--if-configured")) {
      console.log("DATABASE_URL not set; skipping PostgreSQL migrations.");
      return;
    }
    throw new Error("Set DATABASE_URL to a PostgreSQL connection string before migrating.");
  }

  const client = new Client(buildPgConfig(connectionString));
  await client.connect();
  try {
    await client.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    for (const [version, file] of [
      [1, "001_initial.sql"],
      [2, "002_application_state.sql"],
    ] as const) {
      const existing = await client.query("SELECT version FROM schema_migrations WHERE version = $1", [version]);
      if (existing.rowCount) continue;
      const sql = await readFile(resolve(process.cwd(), "db", "migrations", file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [version]);
        await client.query("COMMIT");
        console.log(`Applied migration ${version}: ${file}`);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    await client.end();
  }
}

migrate().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
