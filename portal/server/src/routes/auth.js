import express from "express";
import {
  authenticatePortalUser,
  getSessionContextForUserId,
} from "../services/portalUserStore.js";
import { signPortalSession } from "../services/ssoService.js";
import { PORTAL_COOKIE_NAME, requireAuth } from "../middleware/auth.js";

const router = express.Router();

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: 24 * 60 * 60 * 1000,
  };
}

router.post("/login", async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim();
    const password = String(req.body?.password || "");

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const result = await authenticatePortalUser(email, password);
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

    const sessionToken = signPortalSession(sessionPayload);
    res.cookie(PORTAL_COOKIE_NAME, sessionToken, cookieOptions());

    return res.json({
      success: true,
      token: sessionToken,
      ...sessionPayload,
    });
  } catch (err) {
    console.error("PORTAL LOGIN ERROR:", err);
    return res.status(500).json({
      success: false,
      message: "Unexpected login error",
    });
  }
});

router.post("/logout", (req, res) => {
  res.clearCookie(PORTAL_COOKIE_NAME, { path: "/" });
  return res.json({ success: true });
});

router.get("/me", requireAuth, (req, res) => {
  const { user, workspaces, activeWorkspace } = req.portalSession;
  return res.json({
    success: true,
    user,
    workspaces,
    activeWorkspace,
  });
});

router.post("/switch-workspace", requireAuth, async (req, res) => {
  try {
    const workspaceId = String(req.body?.workspaceId || "").trim();
    const { user, workspaces = [] } = req.portalSession;

    const found = workspaces.find((w) => w.id === workspaceId);
    if (!found) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found",
      });
    }

    const hydrated = user?.id
      ? await getSessionContextForUserId(user.id, { activeWorkspaceId: found.id })
      : null;

    const nextPayload = hydrated || {
      user: { ...user, org: found.name },
      workspaces,
      activeWorkspace: found,
    };
    const sessionToken = signPortalSession(nextPayload);
    res.cookie(PORTAL_COOKIE_NAME, sessionToken, cookieOptions());

    return res.json({
      success: true,
      token: sessionToken,
      ...nextPayload,
    });
  } catch (err) {
    console.error("SWITCH WORKSPACE ERROR:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to switch workspace",
    });
  }
});

export default router;
