import { getPool } from "../db/database.js";
import { appAllowsRole, loadConfig, slugifyAppId } from "../config/appRegistry.js";
import {
  hashPassword,
  validatePasswordStrength,
  verifyPassword,
} from "./passwordService.js";

export const VALID_ROLES = [
  "super_admin",
  "admin",
  "system_admin",
  "tenant_admin",
  "user",
];

export const VALID_STATUSES = ["active", "inactive", "suspended"];

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function mapWorkspaceRow(row) {
  return {
    id: String(row.id),
    numericId: Number(row.id),
    slug: row.slug,
    name: row.name,
    tenantId:
      row.lms_tenant_id !== null && row.lms_tenant_id !== undefined
        ? Number(row.lms_tenant_id)
        : null,
    safeclickOrg: row.safeclick_org || row.name,
    status: row.status,
    sourceApp: "portal-db",
  };
}

async function getUserWorkspaces(db, userRow) {
  const assigned = await db.query(
    `SELECT w.*
     FROM workspaces w
     INNER JOIN user_workspaces uw ON uw.workspace_id = w.id
     WHERE uw.user_id = $1 AND w.status = 'active'
     ORDER BY CASE WHEN w.id = $2 THEN 0 ELSE 1 END, w.id ASC`,
    [userRow.id, userRow.default_workspace_id ?? -1]
  );

  if (assigned.rows.length > 0) {
    return assigned.rows.map(mapWorkspaceRow);
  }

  if (userRow.default_workspace_id) {
    const fallbackDefault = await db.query(
      "SELECT * FROM workspaces WHERE id = $1 AND status = 'active'",
      [userRow.default_workspace_id]
    );
    if (fallbackDefault.rows.length > 0) {
      return [mapWorkspaceRow(fallbackDefault.rows[0])];
    }
  }

  const firstActive = await db.query(
    "SELECT * FROM workspaces WHERE status = 'active' ORDER BY id ASC LIMIT 1"
  );
  return firstActive.rows.length > 0
    ? [mapWorkspaceRow(firstActive.rows[0])]
    : [];
}

async function getUserAllowedAppIds(db, userId) {
  const res = await db.query(
    "SELECT app_id FROM user_apps WHERE user_id = $1 ORDER BY app_id ASC",
    [userId]
  );
  return res.rows.map((r) => r.app_id);
}

function computeConnectedApps(role, allApps, allowedAppIds) {
  try {
    const cfg = loadConfig();
    return cfg.apps
      .filter((app) => {
        if (!appAllowsRole(app, role)) return false;
        if (!allApps && !allowedAppIds.includes(app.id)) return false;
        return app.sso?.enabled !== false && app.sso?.strategy !== "direct";
      })
      .map((app) => app.id);
  } catch {
    return [];
  }
}

async function formatUserRecord(db, row) {
  if (!row) return null;

  const wsRes = await db.query(
    `SELECT w.*
     FROM workspaces w
     INNER JOIN user_workspaces uw ON uw.workspace_id = w.id
     WHERE uw.user_id = $1
     ORDER BY CASE WHEN w.id = $2 THEN 0 ELSE 1 END, w.id ASC`,
    [row.id, row.default_workspace_id ?? -1]
  );

  const workspaces = wsRes.rows.map(mapWorkspaceRow);
  const allowedAppIds = await getUserAllowedAppIds(db, row.id);
  const allApps = Boolean(row.all_apps);

  return {
    id: Number(row.id),
    email: row.email,
    name: row.name,
    role: row.role,
    status: row.status,
    allApps,
    allowedAppIds,
    defaultWorkspaceId: row.default_workspace_id
      ? String(row.default_workspace_id)
      : null,
    workspaces,
    createdBy: row.created_by ? Number(row.created_by) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLoginAt: row.last_login_at || null,
  };
}

async function buildSessionPayload(db, userRow, preferredWorkspaceId = null) {
  const workspaces = await getUserWorkspaces(db, userRow);
  const activeWorkspace =
    (preferredWorkspaceId &&
      workspaces.find((w) => w.id === String(preferredWorkspaceId))) ||
    workspaces[0] ||
    null;

  const allApps = Boolean(userRow.all_apps);
  const allowedAppIds = allApps
    ? []
    : await getUserAllowedAppIds(db, userRow.id);
  const connectedApps = computeConnectedApps(
    userRow.role,
    allApps,
    allowedAppIds
  );

  return {
    user: {
      id: Number(userRow.id),
      email: userRow.email,
      name: userRow.name,
      role: userRow.role,
      status: userRow.status,
      org: activeWorkspace?.name || "Risqora",
      allApps,
      allowedAppIds,
      connectedApps,
      authSource: "portal_db",
      metrics: activeWorkspace?.tenantId
        ? { lmsTenantId: activeWorkspace.tenantId }
        : {},
    },
    workspaces,
    activeWorkspace,
  };
}

export async function authenticatePortalUser(
  email,
  password,
  { requireSuperAdmin = false } = {}
) {
  const pool = getPool();
  const normalizedEmail = normalizeEmail(email);

  if (!normalizedEmail || !password) {
    return {
      ok: false,
      status: 400,
      message: "Email and password are required",
    };
  }

  const userRes = await pool.query(
    "SELECT * FROM users WHERE email = $1 LIMIT 1",
    [normalizedEmail]
  );
  const userRow = userRes.rows[0];

  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    return {
      ok: false,
      status: 401,
      message: "Invalid email or password",
    };
  }

  if (userRow.status !== "active") {
    return {
      ok: false,
      status: 403,
      message:
        userRow.status === "suspended"
          ? "Your portal account has been suspended. Contact your Super Admin."
          : "Your portal account is inactive. Contact your Super Admin.",
    };
  }

  if (requireSuperAdmin && userRow.role !== "super_admin") {
    return {
      ok: false,
      status: 403,
      message: "Super Admin privileges are required to sign in here.",
    };
  }

  const now = new Date().toISOString();
  await pool.query(
    "UPDATE users SET last_login_at = $1, updated_at = $1 WHERE id = $2",
    [now, userRow.id]
  );

  const payload = await buildSessionPayload(pool, {
    ...userRow,
    last_login_at: now,
  });
  return {
    ok: true,
    ...payload,
  };
}

export async function getSessionContextForUserId(
  userId,
  { activeWorkspaceId = null, requireSuperAdmin = false } = {}
) {
  const pool = getPool();
  const res = await pool.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [
    Number(userId),
  ]);
  const userRow = res.rows[0];

  if (!userRow || userRow.status !== "active") {
    return null;
  }
  if (requireSuperAdmin && userRow.role !== "super_admin") {
    return null;
  }

  return buildSessionPayload(pool, userRow, activeWorkspaceId);
}

export async function listUsers({
  search = "",
  role = "",
  status = "",
  workspaceId = "",
} = {}) {
  const pool = getPool();
  const conditions = [];
  const params = [];

  if (search.trim()) {
    params.push(`%${search.trim().toLowerCase()}%`);
    const p = `$${params.length}`;
    conditions.push(`(LOWER(u.name) LIKE ${p} OR LOWER(u.email) LIKE ${p})`);
  }
  if (role && VALID_ROLES.includes(role)) {
    params.push(role);
    conditions.push(`u.role = $${params.length}`);
  }
  if (status && VALID_STATUSES.includes(status)) {
    params.push(status);
    conditions.push(`u.status = $${params.length}`);
  }
  if (workspaceId) {
    params.push(Number(workspaceId));
    conditions.push(
      `EXISTS (SELECT 1 FROM user_workspaces uw WHERE uw.user_id = u.id AND uw.workspace_id = $${params.length})`
    );
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const res = await pool.query(
    `SELECT u.* FROM users u ${whereClause} ORDER BY u.created_at DESC, u.id DESC`,
    params
  );

  return Promise.all(res.rows.map((row) => formatUserRecord(pool, row)));
}

export async function getUserById(userId) {
  const pool = getPool();
  const res = await pool.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [
    Number(userId),
  ]);
  return formatUserRecord(pool, res.rows[0]);
}

async function resolveWorkspaceAssignment(
  client,
  workspaceIdsInput,
  defaultWorkspaceIdInput
) {
  const rawIds = Array.isArray(workspaceIdsInput)
    ? workspaceIdsInput
        .map((id) => Number(id))
        .filter((n) => Number.isInteger(n) && n > 0)
    : [];

  let uniqueIds = [...new Set(rawIds)];

  if (uniqueIds.length === 0) {
    const fallback = await client.query(
      "SELECT id FROM workspaces ORDER BY id ASC LIMIT 1"
    );
    if (fallback.rows.length > 0) {
      uniqueIds = [Number(fallback.rows[0].id)];
    }
  } else {
    const existing = await client.query(
      "SELECT id FROM workspaces WHERE id = ANY($1::int[])",
      [uniqueIds]
    );
    if (existing.rows.length !== uniqueIds.length) {
      throw new Error("One or more selected workspaces do not exist");
    }
  }

  let defaultWsId = defaultWorkspaceIdInput
    ? Number(defaultWorkspaceIdInput)
    : null;
  if (defaultWsId && !uniqueIds.includes(defaultWsId)) {
    uniqueIds.unshift(defaultWsId);
  }
  if (!defaultWsId && uniqueIds.length > 0) {
    defaultWsId = uniqueIds[0];
  }

  return { workspaceIds: uniqueIds, defaultWorkspaceId: defaultWsId };
}

async function syncUserAssociations(
  client,
  userId,
  role,
  workspaceIds,
  allApps,
  allowedAppIds
) {
  await client.query("DELETE FROM user_workspaces WHERE user_id = $1", [userId]);
  for (const wsId of workspaceIds) {
    await client.query(
      "INSERT INTO user_workspaces (user_id, workspace_id, role) VALUES ($1, $2, $3)",
      [userId, wsId, role]
    );
  }

  await client.query("DELETE FROM user_apps WHERE user_id = $1", [userId]);
  if (!allApps && Array.isArray(allowedAppIds)) {
    const uniqueApps = [
      ...new Set(allowedAppIds.map((id) => String(id).trim()).filter(Boolean)),
    ];
    for (const appId of uniqueApps) {
      await client.query(
        "INSERT INTO user_apps (user_id, app_id) VALUES ($1, $2)",
        [userId, appId]
      );
    }
  }
}

export async function createUser(payload, actorId = null) {
  const pool = getPool();
  const name = String(payload?.name || "").trim();
  const email = normalizeEmail(payload?.email);
  const password = String(payload?.password || "");
  const role = String(payload?.role || "user").trim();
  const status = String(payload?.status || "active").trim();
  const allApps = payload?.allApps !== false;
  const allowedAppIds = Array.isArray(payload?.allowedAppIds)
    ? payload.allowedAppIds
    : [];

  if (!name) {
    throw new Error("Full name is required");
  }
  if (!email || !isValidEmail(email)) {
    throw new Error("A valid work email address is required");
  }
  if (!VALID_ROLES.includes(role)) {
    throw new Error(`Invalid role. Must be one of: ${VALID_ROLES.join(", ")}`);
  }
  if (!VALID_STATUSES.includes(status)) {
    throw new Error(
      `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}`
    );
  }
  const passwordError = validatePasswordStrength(password);
  if (passwordError) {
    throw new Error(passwordError);
  }

  const existing = await pool.query(
    "SELECT id FROM users WHERE email = $1 LIMIT 1",
    [email]
  );
  if (existing.rows.length > 0) {
    const err = new Error(`An account with email "${email}" already exists`);
    err.status = 409;
    throw err;
  }

  const passwordHash = hashPassword(password);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const { workspaceIds, defaultWorkspaceId } = await resolveWorkspaceAssignment(
      client,
      payload?.workspaceIds,
      payload?.defaultWorkspaceId
    );

    const inserted = await client.query(
      `INSERT INTO users (email, name, password_hash, role, status, all_apps, default_workspace_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        email,
        name,
        passwordHash,
        role,
        status,
        allApps,
        defaultWorkspaceId,
        actorId ? Number(actorId) : null,
      ]
    );

    const newUserId = Number(inserted.rows[0].id);
    await syncUserAssociations(
      client,
      newUserId,
      role,
      workspaceIds,
      allApps,
      allowedAppIds
    );
    await client.query("COMMIT");

    return getUserById(newUserId);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function countOtherActiveSuperAdmins(client, excludeUserId) {
  const res = await client.query(
    "SELECT COUNT(*)::int AS cnt FROM users WHERE role = 'super_admin' AND status = 'active' AND id != $1",
    [Number(excludeUserId)]
  );
  return Number(res.rows[0]?.cnt || 0);
}

export async function updateUser(userId, payload, actorId = null) {
  const pool = getPool();
  const targetId = Number(userId);
  const existingRes = await pool.query(
    "SELECT * FROM users WHERE id = $1 LIMIT 1",
    [targetId]
  );
  const existing = existingRes.rows[0];

  if (!existing) {
    const err = new Error("User account not found");
    err.status = 404;
    throw err;
  }

  const name =
    payload?.name !== undefined ? String(payload.name).trim() : existing.name;
  const email =
    payload?.email !== undefined
      ? normalizeEmail(payload.email)
      : existing.email;
  const role =
    payload?.role !== undefined ? String(payload.role).trim() : existing.role;
  const status =
    payload?.status !== undefined
      ? String(payload.status).trim()
      : existing.status;
  const allApps =
    payload?.allApps !== undefined
      ? Boolean(payload.allApps)
      : Boolean(existing.all_apps);

  if (!name) {
    throw new Error("Full name is required");
  }
  if (!email || !isValidEmail(email)) {
    throw new Error("A valid work email address is required");
  }
  if (!VALID_ROLES.includes(role)) {
    throw new Error(`Invalid role. Must be one of: ${VALID_ROLES.join(", ")}`);
  }
  if (!VALID_STATUSES.includes(status)) {
    throw new Error(
      `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}`
    );
  }

  if (actorId && Number(actorId) === targetId) {
    if (role !== "super_admin" || status !== "active") {
      throw new Error(
        "You cannot demote or deactivate your own currently signed-in Super Admin account"
      );
    }
  }

  if (
    existing.role === "super_admin" &&
    existing.status === "active" &&
    (role !== "super_admin" || status !== "active") &&
    (await countOtherActiveSuperAdmins(pool, targetId)) === 0
  ) {
    throw new Error("At least one active Super Admin account must remain");
  }

  const duplicate = await pool.query(
    "SELECT id FROM users WHERE email = $1 AND id != $2 LIMIT 1",
    [email, targetId]
  );
  if (duplicate.rows.length > 0) {
    const err = new Error(`An account with email "${email}" already exists`);
    err.status = 409;
    throw err;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const existingWsRows = await client.query(
      "SELECT workspace_id FROM user_workspaces WHERE user_id = $1",
      [targetId]
    );
    const existingWsIds = existingWsRows.rows.map((r) => r.workspace_id);

    const { workspaceIds, defaultWorkspaceId } = await resolveWorkspaceAssignment(
      client,
      payload?.workspaceIds !== undefined ? payload.workspaceIds : existingWsIds,
      payload?.defaultWorkspaceId !== undefined
        ? payload.defaultWorkspaceId
        : existing.default_workspace_id
    );

    const allowedAppIds =
      payload?.allowedAppIds !== undefined
        ? payload.allowedAppIds
        : await getUserAllowedAppIds(client, targetId);

    await client.query(
      `UPDATE users
       SET email = $1, name = $2, role = $3, status = $4, all_apps = $5, default_workspace_id = $6, updated_at = NOW()
       WHERE id = $7`,
      [email, name, role, status, allApps, defaultWorkspaceId, targetId]
    );

    await syncUserAssociations(
      client,
      targetId,
      role,
      workspaceIds,
      allApps,
      allowedAppIds
    );
    await client.query("COMMIT");

    return getUserById(targetId);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function resetUserPassword(userId, newPassword) {
  const pool = getPool();
  const targetId = Number(userId);
  const existing = await pool.query(
    "SELECT id FROM users WHERE id = $1 LIMIT 1",
    [targetId]
  );
  if (existing.rows.length === 0) {
    const err = new Error("User account not found");
    err.status = 404;
    throw err;
  }

  const passwordError = validatePasswordStrength(newPassword);
  if (passwordError) {
    throw new Error(passwordError);
  }

  const passwordHash = hashPassword(newPassword);
  await pool.query(
    "UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2",
    [passwordHash, targetId]
  );

  return getUserById(targetId);
}

export async function deleteUser(userId, actorId = null) {
  const pool = getPool();
  const targetId = Number(userId);
  const existingRes = await pool.query(
    "SELECT * FROM users WHERE id = $1 LIMIT 1",
    [targetId]
  );
  const existing = existingRes.rows[0];

  if (!existing) {
    return false;
  }
  if (actorId && Number(actorId) === targetId) {
    throw new Error("You cannot delete your own currently signed-in account");
  }
  if (
    existing.role === "super_admin" &&
    existing.status === "active" &&
    (await countOtherActiveSuperAdmins(pool, targetId)) === 0
  ) {
    throw new Error("Cannot delete the last active Super Admin account");
  }

  await pool.query("DELETE FROM users WHERE id = $1", [targetId]);
  return true;
}

export async function listWorkspaces() {
  const pool = getPool();
  const res = await pool.query(
    `SELECT w.*, COUNT(uw.user_id)::int AS user_count
     FROM workspaces w
     LEFT JOIN user_workspaces uw ON uw.workspace_id = w.id
     GROUP BY w.id
     ORDER BY w.id ASC`
  );

  return res.rows.map((row) => ({
    ...mapWorkspaceRow(row),
    userCount: Number(row.user_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export async function createWorkspace(payload) {
  const pool = getPool();
  const name = String(payload?.name || "").trim();
  if (!name) {
    throw new Error("Workspace name is required");
  }
  const slug = slugifyAppId(payload?.slug || name);
  if (!slug) {
    throw new Error("Workspace slug is required");
  }
  const lmsTenantId =
    payload?.lmsTenantId !== undefined &&
    payload?.lmsTenantId !== null &&
    String(payload.lmsTenantId).trim() !== ""
      ? Number(payload.lmsTenantId)
      : null;

  if (lmsTenantId !== null && (!Number.isInteger(lmsTenantId) || lmsTenantId < 1)) {
    throw new Error("LMS Tenant ID must be a positive integer");
  }

  const safeclickOrg = String(payload?.safeclickOrg || name).trim();
  const status = payload?.status === "inactive" ? "inactive" : "active";

  const existing = await pool.query(
    "SELECT id FROM workspaces WHERE slug = $1 LIMIT 1",
    [slug]
  );
  if (existing.rows.length > 0) {
    const err = new Error(`Workspace with slug "${slug}" already exists`);
    err.status = 409;
    throw err;
  }

  const inserted = await pool.query(
    `INSERT INTO workspaces (slug, name, lms_tenant_id, safeclick_org, status)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [slug, name, lmsTenantId, safeclickOrg, status]
  );

  const created = inserted.rows[0];
  return {
    ...mapWorkspaceRow(created),
    userCount: 0,
    createdAt: created.created_at,
    updatedAt: created.updated_at,
  };
}

export async function updateWorkspace(workspaceId, payload) {
  const pool = getPool();
  const id = Number(workspaceId);
  const existingRes = await pool.query(
    "SELECT * FROM workspaces WHERE id = $1 LIMIT 1",
    [id]
  );
  const existing = existingRes.rows[0];
  if (!existing) {
    const err = new Error("Workspace not found");
    err.status = 404;
    throw err;
  }

  const name =
    payload?.name !== undefined ? String(payload.name).trim() : existing.name;
  if (!name) {
    throw new Error("Workspace name is required");
  }
  const slug =
    payload?.slug !== undefined ? slugifyAppId(payload.slug) : existing.slug;
  if (!slug) {
    throw new Error("Workspace slug is required");
  }

  const duplicate = await pool.query(
    "SELECT id FROM workspaces WHERE slug = $1 AND id != $2 LIMIT 1",
    [slug, id]
  );
  if (duplicate.rows.length > 0) {
    const err = new Error(`Workspace with slug "${slug}" already exists`);
    err.status = 409;
    throw err;
  }

  let lmsTenantId = existing.lms_tenant_id;
  if (payload?.lmsTenantId !== undefined) {
    lmsTenantId =
      payload.lmsTenantId === null || String(payload.lmsTenantId).trim() === ""
        ? null
        : Number(payload.lmsTenantId);
    if (lmsTenantId !== null && (!Number.isInteger(lmsTenantId) || lmsTenantId < 1)) {
      throw new Error("LMS Tenant ID must be a positive integer");
    }
  }

  const safeclickOrg =
    payload?.safeclickOrg !== undefined
      ? String(payload.safeclickOrg).trim() || name
      : existing.safeclick_org || name;
  const status =
    payload?.status !== undefined
      ? payload.status === "inactive"
        ? "inactive"
        : "active"
      : existing.status;

  const updatedRes = await pool.query(
    `UPDATE workspaces
     SET slug = $1, name = $2, lms_tenant_id = $3, safeclick_org = $4, status = $5, updated_at = NOW()
     WHERE id = $6
     RETURNING *`,
    [slug, name, lmsTenantId, safeclickOrg, status, id]
  );
  const updated = updatedRes.rows[0];

  const countRow = await pool.query(
    "SELECT COUNT(*)::int AS cnt FROM user_workspaces WHERE workspace_id = $1",
    [id]
  );

  return {
    ...mapWorkspaceRow(updated),
    userCount: Number(countRow.rows[0]?.cnt || 0),
    createdAt: updated.created_at,
    updatedAt: updated.updated_at,
  };
}

export async function deleteWorkspace(workspaceId) {
  const pool = getPool();
  const id = Number(workspaceId);
  const total = await pool.query("SELECT COUNT(*)::int AS cnt FROM workspaces");
  if (Number(total.rows[0]?.cnt || 0) <= 1) {
    throw new Error("At least one workspace must remain in the portal");
  }
  const info = await pool.query("DELETE FROM workspaces WHERE id = $1", [id]);
  return info.rowCount > 0;
}

export async function getSuperAdminStats() {
  const pool = getPool();
  const userCounts = await pool.query(`
    SELECT
      COUNT(*)::int AS "totalUsers",
      COUNT(*) FILTER (WHERE status = 'active')::int AS "activeUsers",
      COUNT(*) FILTER (WHERE status != 'active')::int AS "inactiveUsers",
      COUNT(*) FILTER (WHERE role = 'super_admin')::int AS "superAdmins"
    FROM users
  `);

  const workspaceCount = await pool.query(
    "SELECT COUNT(*)::int AS cnt FROM workspaces WHERE status = 'active'"
  );

  let enabledAppsCount = 0;
  try {
    const cfg = loadConfig();
    enabledAppsCount = cfg.apps.filter((a) => a.enabled).length;
  } catch {
    enabledAppsCount = 0;
  }

  const row = userCounts.rows[0] || {};
  return {
    totalUsers: Number(row.totalUsers || 0),
    activeUsers: Number(row.activeUsers || 0),
    inactiveUsers: Number(row.inactiveUsers || 0),
    superAdmins: Number(row.superAdmins || 0),
    activeWorkspaces: Number(workspaceCount.rows[0]?.cnt || 0),
    enabledApps: enabledAppsCount,
  };
}
