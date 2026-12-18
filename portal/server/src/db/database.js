import pg from "pg";
import { loadConfig, slugifyAppId } from "../config/appRegistry.js";
import { hashPassword } from "../services/passwordService.js";

const { Pool } = pg;

let activePool = null;
let initPromise = null;

function buildPoolConfig() {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (connectionString) {
    return {
      connectionString,
      ssl:
        process.env.PGSSLMODE === "require"
          ? { rejectUnauthorized: false }
          : undefined,
    };
  }

  const host = process.env.PGHOST?.trim();
  const port = Number(process.env.PGPORT || 5432);
  const user = process.env.PGUSER?.trim();
  const password = process.env.PGPASSWORD ?? "";
  const database = process.env.PGDATABASE?.trim();

  if (!host || !user || !database) {
    throw new Error(
      "PostgreSQL configuration missing. Set DATABASE_URL or PGHOST, PGPORT, PGUSER, PGPASSWORD, and PGDATABASE."
    );
  }

  return {
    host,
    port,
    user,
    password: String(password),
    database,
    ssl:
      process.env.PGSSLMODE === "require"
        ? { rejectUnauthorized: false }
        : undefined,
  };
}

export function getPool() {
  if (!activePool) {
    activePool = new Pool(buildPoolConfig());
  }
  return activePool;
}

export function setPool(customPool) {
  activePool = customPool || null;
  initPromise = null;
}

async function createSchema(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS workspaces (
      id SERIAL PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      lms_tenant_id INTEGER,
      safeclick_org TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      status TEXT NOT NULL DEFAULT 'active',
      all_apps BOOLEAN NOT NULL DEFAULT TRUE,
      default_workspace_id INTEGER REFERENCES workspaces(id) ON DELETE SET NULL,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_login_at TIMESTAMPTZ
    );

    CREATE TABLE IF NOT EXISTS user_workspaces (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      role TEXT,
      PRIMARY KEY (user_id, workspace_id)
    );

    CREATE TABLE IF NOT EXISTS user_apps (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      app_id TEXT NOT NULL,
      PRIMARY KEY (user_id, app_id)
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
    CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
  `);
}

async function seedDefaults(client) {
  let defaultWorkspaceName = "Risqora";
  try {
    const cfg = loadConfig();
    if (cfg?.portal?.defaultWorkspace) {
      defaultWorkspaceName = cfg.portal.defaultWorkspace;
    }
  } catch {
    // Fallback if apps.json is absent during isolated tests
  }

  let wsRes = await client.query(
    "SELECT id, name, slug FROM workspaces ORDER BY id ASC LIMIT 1"
  );
  let defaultWs = wsRes.rows[0];

  if (!defaultWs) {
    const slug = slugifyAppId(defaultWorkspaceName) || "risqora";
    const insertedWs = await client.query(
      `INSERT INTO workspaces (slug, name, lms_tenant_id, safeclick_org, status)
       VALUES ($1, $2, $3, $4, 'active')
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
       RETURNING id, name, slug`,
      [slug, defaultWorkspaceName, 1, defaultWorkspaceName]
    );
    defaultWs = insertedWs.rows[0];
  }

  const existingSA = await client.query(
    "SELECT id FROM users WHERE role = 'super_admin' LIMIT 1"
  );

  if (existingSA.rows.length === 0) {
    const email = (
      process.env.PORTAL_SUPER_ADMIN_EMAIL || "superadmin@risqora.io"
    )
      .trim()
      .toLowerCase();
    const password =
      process.env.PORTAL_SUPER_ADMIN_PASSWORD || "SuperAdmin@123!";
    const name = (
      process.env.PORTAL_SUPER_ADMIN_NAME || "Portal Super Admin"
    ).trim();

    const existingEmail = await client.query(
      "SELECT id FROM users WHERE email = $1 LIMIT 1",
      [email]
    );

    let superAdminId;
    if (existingEmail.rows.length > 0) {
      superAdminId = existingEmail.rows[0].id;
      await client.query(
        "UPDATE users SET role = 'super_admin', status = 'active', updated_at = NOW() WHERE id = $1",
        [superAdminId]
      );
    } else {
      const passwordHash = hashPassword(password);
      const insertedUser = await client.query(
        `INSERT INTO users (email, name, password_hash, role, status, all_apps, default_workspace_id)
         VALUES ($1, $2, $3, 'super_admin', 'active', TRUE, $4)
         RETURNING id`,
        [email, name, passwordHash, defaultWs.id]
      );
      superAdminId = insertedUser.rows[0].id;
    }

    await client.query(
      `INSERT INTO user_workspaces (user_id, workspace_id, role)
       VALUES ($1, $2, 'super_admin')
       ON CONFLICT (user_id, workspace_id) DO NOTHING`,
      [superAdminId, defaultWs.id]
    );

    if (!process.env.PORTAL_DB_SILENT_SEED) {
      console.log(
        `[Portal DB] Seeded PostgreSQL Super Admin account: ${email}`
      );
    }
  }
}

export async function initDatabase(customPool) {
  if (customPool) {
    setPool(customPool);
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    const pool = getPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await createSchema(client);
      await seedDefaults(client);
      await client.query("COMMIT");
      return pool;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      initPromise = null;
      throw err;
    } finally {
      client.release();
    }
  })();

  return initPromise;
}

export async function closeDatabase() {
  initPromise = null;
  if (activePool) {
    const p = activePool;
    activePool = null;
    await p.end();
  }
}
