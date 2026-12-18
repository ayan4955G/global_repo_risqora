import crypto from "crypto";
import pg from "pg";
import { closeDatabase, initDatabase } from "../../src/db/database.js";

const { Pool } = pg;

function basePgConfig() {
  if (process.env.DATABASE_URL?.trim()) {
    return { connectionString: process.env.DATABASE_URL.trim() };
  }
  return {
    host: process.env.PGHOST || "127.0.0.1",
    port: Number(process.env.PGPORT || 5432),
    user: process.env.PGUSER || "risqora",
    password: process.env.PGPASSWORD || "risqora_portal_pass",
    database: process.env.PGDATABASE || "risqora_portal",
  };
}

export async function withTestPostgresSchema(fn) {
  const schema = `portal_test_${crypto.randomBytes(6).toString("hex")}`;
  const adminPool = new Pool(basePgConfig());

  await adminPool.query(`CREATE SCHEMA ${schema}`);

  const scopedPool = new Pool({
    ...basePgConfig(),
    options: `-c search_path=${schema}`,
  });

  process.env.PORTAL_DB_SILENT_SEED = "1";
  process.env.PORTAL_SUPER_ADMIN_EMAIL = "rootadmin@risqora.io";
  process.env.PORTAL_SUPER_ADMIN_PASSWORD = "RootPassword123!";

  try {
    await initDatabase(scopedPool);
    return await fn({ schema, pool: scopedPool });
  } finally {
    await closeDatabase();
    delete process.env.PORTAL_DB_SILENT_SEED;
    delete process.env.PORTAL_SUPER_ADMIN_EMAIL;
    delete process.env.PORTAL_SUPER_ADMIN_PASSWORD;
    await adminPool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`).catch(() => {});
    await adminPool.end();
  }
}
