import crypto from "crypto";
import jwt from "jsonwebtoken";

function getSessionSecret() {
  return (
    process.env.PORTAL_SESSION_SECRET?.trim() ||
    "portal-dev-session-secret-change-in-production"
  );
}

export function getSSOSecret() {
  return (
    process.env.PORTAL_SSO_SECRET?.trim() ||
    "1c00d905c28dfaae1128d7617a864ff1840e845687b85f0670d4a7badbceeef1"
  );
}

export function signPortalSession(sessionPayload) {
  return jwt.sign(sessionPayload, getSessionSecret(), {
    algorithm: "HS256",
    expiresIn: "24h",
    issuer: "risqora-portal-session",
  });
}

export function verifyPortalSession(token) {
  return jwt.verify(token, getSessionSecret(), {
    algorithms: ["HS256"],
    issuer: "risqora-portal-session",
  });
}

export function signSuperAdminSession(sessionPayload) {
  return jwt.sign(sessionPayload, getSessionSecret(), {
    algorithm: "HS256",
    expiresIn: "12h",
    issuer: "risqora-super-admin-session",
  });
}

export function verifySuperAdminSession(token) {
  return jwt.verify(token, getSessionSecret(), {
    algorithms: ["HS256"],
    issuer: "risqora-super-admin-session",
  });
}

export function signAppSSOToken({ user, workspace, app }) {
  const audience = app.sso?.audience || app.id;
  const orgName =
    (audience === "safeclick" ? workspace?.safeclickOrg : null) ||
    workspace?.name ||
    user.org ||
    "";
  const payload = {
    iss: "risqora-portal",
    aud: audience,
    sub: user.email,
    email: user.email,
    name: user.name || user.email,
    role: user.role || "tenant_admin",
    org: orgName,
    ...(workspace?.tenantId ? { tenant_id: Number(workspace.tenantId) } : {}),
    jti: crypto.randomUUID(),
  };

  return jwt.sign(payload, getSSOSecret(), {
    algorithm: "HS256",
    expiresIn: 60,
  });
}

export function buildLaunchPayload({ user, workspace, app }) {
  const strategy = app.sso?.strategy || "jwt_query";
  const ssoEnabled = app.sso?.enabled !== false && strategy !== "direct";

  if (!ssoEnabled || strategy === "direct") {
    return {
      strategy: "direct",
      launchUrl: app.launchUrl,
    };
  }

  const ssoToken = signAppSSOToken({ user, workspace, app });

  if (strategy === "jwt_post") {
    const paramName = app.sso?.tokenParam || "sso_token";
    return {
      strategy: "jwt_post",
      actionUrl: app.launchUrl,
      fields: {
        [paramName]: ssoToken,
      },
    };
  }

  // Default: jwt_query
  let launchUrl = app.launchUrl;
  if (launchUrl.includes("{{sso_token}}")) {
    launchUrl = launchUrl.replaceAll("{{sso_token}}", encodeURIComponent(ssoToken));
  } else {
    const urlObj = new URL(launchUrl);
    urlObj.searchParams.set(app.sso?.tokenParam || "sso_token", ssoToken);
    launchUrl = urlObj.toString();
  }

  launchUrl = launchUrl
    .replaceAll("{{email}}", encodeURIComponent(user.email || ""))
    .replaceAll("{{org}}", encodeURIComponent(workspace?.name || ""));

  return {
    strategy: "jwt_query",
    launchUrl,
  };
}
