import express from "express";
import {
  appAllowsRole,
  getPublicPortalView,
  resolveInternalServiceUrl,
} from "../config/appRegistry.js";
import { buildLaunchPayload } from "../services/ssoService.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

function userCanAccessApp(user, app) {
  if (!appAllowsRole(app, user?.role)) return false;
  if (user?.allApps === false) {
    const allowed = Array.isArray(user.allowedAppIds) ? user.allowedAppIds : [];
    return allowed.includes(app.id);
  }
  return true;
}

router.get("/portal", requireAuth, (req, res) => {
  try {
    const user = req.portalSession.user;
    const view = getPublicPortalView(user?.role);
    const sanitizedApps = view.apps
      .filter((app) => userCanAccessApp(user, app))
      .map(({ sso, ...rest }) => ({
        ...rest,
        ssoEnabled: sso?.enabled !== false && sso?.strategy !== "direct",
        ssoStrategy: sso?.strategy || "jwt_query",
      }));

    return res.json({
      success: true,
      portal: view.portal,
      categories: view.categories,
      apps: sanitizedApps,
    });
  } catch (err) {
    console.error("LOAD PORTAL CONFIG ERROR:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to load portal configuration",
    });
  }
});

router.get("/apps/health", requireAuth, async (req, res) => {
  try {
    const user = req.portalSession.user;
    const view = getPublicPortalView(user?.role);
    const visibleApps = view.apps.filter((app) => userCanAccessApp(user, app));

    const checks = await Promise.all(
      visibleApps.map(async (app) => {
        if (!app.healthCheckUrl) {
          return [app.id, { status: "unmonitored" }];
        }
        try {
          const checkUrl = resolveInternalServiceUrl(app.healthCheckUrl, app.id);
          const r = await fetch(checkUrl, {
            method: "GET",
            signal: AbortSignal.timeout(1500),
          });
          return [app.id, { status: r.ok ? "online" : "degraded", code: r.status }];
        } catch {
          return [app.id, { status: "offline" }];
        }
      })
    );

    return res.json({
      success: true,
      health: Object.fromEntries(checks),
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Health check failed",
    });
  }
});

router.post("/apps/:id/launch", requireAuth, (req, res) => {
  try {
    const appId = req.params.id;
    const { user, activeWorkspace } = req.portalSession;
    const view = getPublicPortalView(user?.role);
    const app = view.apps.find((a) => a.id === appId);

    if (!app || !userCanAccessApp(user, app)) {
      return res.status(404).json({
        success: false,
        message: "Application not found or not accessible for your account",
      });
    }

    const launch = buildLaunchPayload({
      user,
      workspace: activeWorkspace,
      app,
    });

    return res.json({
      success: true,
      appId: app.id,
      appName: app.name,
      ...launch,
    });
  } catch (err) {
    console.error("SSO LAUNCH ERROR:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to build SSO launch URL",
    });
  }
});

export default router;
