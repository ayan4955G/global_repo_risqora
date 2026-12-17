import { verifyPortalSession } from "../services/ssoService.js";

export const PORTAL_COOKIE_NAME = "risqora_portal_session";

function extractToken(req) {
  if (req.cookies?.[PORTAL_COOKIE_NAME]) {
    return req.cookies[PORTAL_COOKIE_NAME];
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  try {
    const decoded = verifyPortalSession(token);
    req.portalSession = decoded;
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
  if (!["admin", "system_admin", "tenant_admin"].includes(role)) {
    return res.status(403).json({
      success: false,
      message: "Admin privileges required to configure portal applications",
    });
  }
  return next();
}
