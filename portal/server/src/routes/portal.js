import express from "express";
import {
  appAllowsRole,
  getPublicPortalView,
  loadConfig,
  resolveInternalServiceUrl,
} from "../config/appRegistry.js";
import { buildLaunchPayload, getSSOSecret } from "../services/ssoService.js";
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

function buildNotPermittedUrl(appName, reason) {
  const params = new URLSearchParams();
  if (appName) params.set("app", appName);
  if (reason) params.set("reason", reason);
  return `/application-not-permitted?${params.toString()}`;
}

async function checkRemoteAppAccess(app, user) {
  const checkUrl = app.sso?.checkUserUrl;
  if (!checkUrl) return { checked: false, permitted: true };

  try {
    const resolved = resolveInternalServiceUrl(checkUrl, app.id);
    const response = await fetch(resolved, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Portal-Secret": getSSOSecret(),
      },
      body: JSON.stringify({ email: user.email }),
      signal: AbortSignal.timeout(2000),
    });

    const data = await response.json().catch(() => ({}));
    if (response.status === 403 || data?.permitted === false) {
      return {
        checked: true,
        permitted: false,
        reason:
          data?.reason ||
          `Your account (${user.email}) is not permitted to access ${app.name}.`,
      };
    }

    if (response.ok && data?.permitted === true) {
      return { checked: true, permitted: true };
    }

    // Other unexpected status: fall back to target SSO login check
    return { checked: false, permitted: true };
  } catch {
    // Target check endpoint unreachable from server container; let browser SSO endpoint enforce access
    return { checked: false, permitted: true };
  }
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

router.post("/apps/:id/launch", requireAuth, async (req, res) => {
  try {
    const appId = req.params.id;
    const { user, activeWorkspace } = req.portalSession;
    const cfg = loadConfig();
    const app = cfg.apps.find((a) => a.id === appId && a.enabled);

    if (!app) {
      return res.status(404).json({
        success: false,
        message: "Application not found",
      });
    }

    if (!userCanAccessApp(user, app)) {
      const reason = `Application "${app.name}" is not permitted for your account (${user?.email}).`;
      return res.status(403).json({
        success: false,
        permitted: false,
        strategy: "not_permitted",
        message: reason,
        launchUrl: buildNotPermittedUrl(app.name, reason),
      });
    }

    const remoteCheck = await checkRemoteAppAccess(app, user);
    if (!remoteCheck.permitted) {
      return res.status(403).json({
        success: false,
        permitted: false,
        strategy: "not_permitted",
        message: remoteCheck.reason,
        launchUrl: buildNotPermittedUrl(app.name, remoteCheck.reason),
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
