import {
  verifyPortalSession,
  verifySuperAdminSession,
} from "../services/ssoService.js";
import { getSessionContextForUserId } from "../services/portalUserStore.js";

export const PORTAL_COOKIE_NAME = "risqora_portal_session";
export const SUPER_ADMIN_COOKIE_NAME = "risqora_super_admin_session";

function extractToken(req, cookieName) {
  if (req.cookies?.[cookieName]) {
    return req.cookies[cookieName];
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export async function requireAuth(req, res, next) {
  const token = extractToken(req, PORTAL_COOKIE_NAME);
  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  try {
    const decoded = verifyPortalSession(token);
    if (decoded?.user?.id) {
      const fresh = await getSessionContextForUserId(decoded.user.id, {
        activeWorkspaceId: decoded.activeWorkspace?.id,
      });
      if (!fresh) {
        return res.status(401).json({
          success: false,
          message: "Account is inactive or no longer exists",
        });
      }
      req.portalSession = fresh;
    } else {
      req.portalSession = decoded;
    }
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Session expired or invalid",
    });
  }
}

export function requirePortalAdmin(req, res, next) {
  const role = req.portalSession?.user?.role;
  if (!["super_admin", "admin", "system_admin", "tenant_admin"].includes(role)) {
    return res.status(403).json({
      success: false,
      message: "Admin privileges required to configure portal applications",
    });
  }
  return next();
}

export async function requireSuperAdminAuth(req, res, next) {
  const token = extractToken(req, SUPER_ADMIN_COOKIE_NAME);
  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Super Admin authentication required",
    });
  }

  try {
    const decoded = verifySuperAdminSession(token);
    const fresh = await getSessionContextForUserId(decoded?.user?.id, {
      requireSuperAdmin: true,
    });
    if (!fresh) {
      return res.status(403).json({
        success: false,
        message: "Super Admin privileges required or account is inactive",
      });
    }
    req.superAdminSession = fresh;
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Super Admin session expired or invalid",
    });
  }
}
