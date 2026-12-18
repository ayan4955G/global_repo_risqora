import express from "express";
import { loadConfig } from "../config/appRegistry.js";
import {
  SUPER_ADMIN_COOKIE_NAME,
  requireSuperAdminAuth,
} from "../middleware/auth.js";
import { signSuperAdminSession } from "../services/ssoService.js";
import {
  authenticatePortalUser,
  createUser,
  createWorkspace,
  deleteUser,
  deleteWorkspace,
  getSuperAdminStats,
  getUserById,
  listUsers,
  listWorkspaces,
  resetUserPassword,
  updateUser,
  updateWorkspace,
} from "../services/portalUserStore.js";

const router = express.Router();

function superAdminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: 12 * 60 * 60 * 1000,
  };
}

router.post("/auth/login", async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim();
    const password = String(req.body?.password || "");

    const result = await authenticatePortalUser(email, password, {
      requireSuperAdmin: true,
    });
    if (!result.ok) {
      return res.status(result.status || 401).json({
        success: false,
        message: result.message,
      });
    }

    const sessionPayload = {
      user: result.user,
      workspaces: result.workspaces,
      activeWorkspace: result.activeWorkspace,
    };
    const token = signSuperAdminSession(sessionPayload);
    res.cookie(SUPER_ADMIN_COOKIE_NAME, token, superAdminCookieOptions());

    return res.json({
      success: true,
      token,
      ...sessionPayload,
    });
  } catch (err) {
    console.error("SUPER ADMIN LOGIN ERROR:", err);
    return res.status(500).json({
      success: false,
      message: "Unexpected Super Admin login error",
    });
  }
});

router.post("/auth/logout", (req, res) => {
  res.clearCookie(SUPER_ADMIN_COOKIE_NAME, { path: "/" });
  return res.json({ success: true });
});

router.use(requireSuperAdminAuth);

router.get("/auth/me", (req, res) => {
  const { user, workspaces, activeWorkspace } = req.superAdminSession;
  return res.json({
    success: true,
    user,
    workspaces,
    activeWorkspace,
  });
});

router.post("/auth/change-password", async (req, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword || "");
    const newPassword = String(req.body?.newPassword || "");
    const email = req.superAdminSession.user.email;

    const authCheck = await authenticatePortalUser(email, currentPassword, {
      requireSuperAdmin: true,
    });
    if (!authCheck.ok) {
      return res.status(401).json({
        success: false,
        message: "Current password is incorrect",
      });
    }

    await resetUserPassword(req.superAdminSession.user.id, newPassword);
    return res.json({
      success: true,
      message: "Super Admin password updated",
    });
  } catch (err) {
    return res.status(err.status || 400).json({
      success: false,
      message: err.message || "Failed to update password",
    });
  }
});

router.get("/stats", async (req, res) => {
  try {
    const stats = await getSuperAdminStats();
    return res.json({
      success: true,
      stats,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Failed to load portal statistics",
    });
  }
});

router.get("/apps", (req, res) => {
  try {
    const cfg = loadConfig();
    const apps = cfg.apps.map((app) => ({
      id: app.id,
      name: app.name,
      subtitle: app.subtitle,
      category: app.category,
      enabled: app.enabled,
      roles: app.roles,
    }));
    return res.json({ success: true, apps });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Failed to load portal applications",
    });
  }
});

// ================= USER MANAGEMENT =================

router.get("/users", async (req, res) => {
  try {
    const users = await listUsers({
      search: String(req.query.search || ""),
      role: String(req.query.role || ""),
      status: String(req.query.status || ""),
      workspaceId: String(req.query.workspaceId || ""),
    });
    return res.json({ success: true, users });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Failed to list portal users",
    });
  }
});

router.get("/users/:id", async (req, res) => {
  try {
    const user = await getUserById(req.params.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User account not found",
      });
    }
    return res.json({ success: true, user });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Failed to load user account",
    });
  }
});

router.post("/users", async (req, res) => {
  try {
    const created = await createUser(
      req.body || {},
      req.superAdminSession.user.id
    );
    return res.status(201).json({
      success: true,
      user: created,
    });
  } catch (err) {
    return res.status(err.status || 400).json({
      success: false,
      message: err.message || "Failed to create user account",
    });
  }
});

router.put("/users/:id", async (req, res) => {
  try {
    const updated = await updateUser(
      req.params.id,
      req.body || {},
      req.superAdminSession.user.id
    );
    return res.json({
      success: true,
      user: updated,
    });
  } catch (err) {
    return res.status(err.status || 400).json({
      success: false,
      message: err.message || "Failed to update user account",
    });
  }
});

router.post("/users/:id/reset-password", async (req, res) => {
  try {
    const newPassword = String(req.body?.password || "");
    const updated = await resetUserPassword(req.params.id, newPassword);
    return res.json({
      success: true,
      user: updated,
      message: "User password reset successfully",
    });
  } catch (err) {
    return res.status(err.status || 400).json({
      success: false,
      message: err.message || "Failed to reset password",
    });
  }
});

router.delete("/users/:id", async (req, res) => {
  try {
    const deleted = await deleteUser(
      req.params.id,
      req.superAdminSession.user.id
    );
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "User account not found",
      });
    }
    return res.json({ success: true });
  } catch (err) {
    return res.status(err.status || 400).json({
      success: false,
      message: err.message || "Failed to delete user account",
    });
  }
});

// ================= WORKSPACE MANAGEMENT =================

router.get("/workspaces", async (req, res) => {
  try {
    const workspaces = await listWorkspaces();
    return res.json({
      success: true,
      workspaces,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Failed to load workspaces",
    });
  }
});

router.post("/workspaces", async (req, res) => {
  try {
    const workspace = await createWorkspace(req.body || {});
    return res.status(201).json({
      success: true,
      workspace,
    });
  } catch (err) {
    return res.status(err.status || 400).json({
      success: false,
      message: err.message || "Failed to create workspace",
    });
  }
});

router.put("/workspaces/:id", async (req, res) => {
  try {
    const workspace = await updateWorkspace(req.params.id, req.body || {});
    return res.json({
      success: true,
      workspace,
    });
  } catch (err) {
    return res.status(err.status || 400).json({
      success: false,
      message: err.message || "Failed to update workspace",
    });
  }
});

router.delete("/workspaces/:id", async (req, res) => {
  try {
    const removed = await deleteWorkspace(req.params.id);
    if (!removed) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found",
      });
    }
    return res.json({ success: true });
  } catch (err) {
    return res.status(err.status || 400).json({
      success: false,
      message: err.message || "Failed to delete workspace",
    });
  }
});

export default router;
