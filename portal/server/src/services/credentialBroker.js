import {
  getCredentialProviders,
  resolveInternalServiceUrl,
} from "../config/appRegistry.js";
import { getSSOSecret } from "./ssoService.js";

async function verifyAgainstProvider(provider, email, password) {
  const url = resolveInternalServiceUrl(
    provider.sso?.verifyCredentialsUrl,
    provider.id
  );
  const type = provider.sso?.verifyCredentialsType || "generic";
  const headers = {
    "Content-Type": "application/json",
  };

  if (type === "safeclick_instance" || type === "generic") {
    headers["X-Portal-Secret"] = getSSOSecret();
  }

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(5000),
  });

  const data = await res.json().catch(() => ({}));

  if (type === "lms_tenant") {
    if (res.ok && data?.success && data?.user) {
      return {
        providerId: provider.id,
        providerName: provider.name,
        ok: true,
        user: {
          id: data.user.id,
          name: data.user.name,
          email: data.user.email,
          role: data.user.role || "tenant_admin",
          org: data.user.tenant_name || "LMS Organization",
          tenantId: data.user.tenant_id || null,
        },
      };
    }
    return {
      providerId: provider.id,
      providerName: provider.name,
      ok: false,
      status: res.status,
      message: data?.message || "Invalid credentials",
    };
  }

  // safeclick_instance & generic
  if (res.ok && (data?.valid || data?.success) && data?.user) {
    return {
      providerId: provider.id,
      providerName: provider.name,
      ok: true,
      user: {
        id: data.user.id,
        name: data.user.name || data.user.email,
        email: data.user.email,
        role: data.user.role || "tenant_admin",
        org: data.user.org || data.user.name || "SafeClick Workspace",
        emailQuota: data.user.emailQuota,
        emailSend: data.user.emailSend,
      },
    };
  }

  return {
    providerId: provider.id,
    providerName: provider.name,
    ok: false,
    status: res.status,
    message: data?.error || data?.message || "Invalid credentials",
  };
}

export async function verifyUserCredentials(email, password) {
  const providers = getCredentialProviders();

  if (providers.length === 0) {
    return {
      ok: false,
      status: 500,
      message: "No authentication providers are configured in apps.json",
    };
  }

  const results = await Promise.allSettled(
    providers.map((p) => verifyAgainstProvider(p, email, password))
  );

  const succeeded = [];
  const rejected = [];
  const unreachable = [];

  results.forEach((result, idx) => {
    const provider = providers[idx];
    if (result.status === "fulfilled") {
      if (result.value.ok) {
        succeeded.push(result.value);
      } else {
        rejected.push(result.value);
      }
    } else {
      unreachable.push({
        providerId: provider.id,
        providerName: provider.name,
        reason: result.reason?.message || "Connection failed",
      });
    }
  });

  if (succeeded.length === 0) {
    if (rejected.length === 0 && unreachable.length > 0) {
      return {
        ok: false,
        status: 503,
        message: `Product auth services unreachable (${unreachable
          .map((u) => u.providerName)
          .join(", ")}). Ensure SafeClick and/or LMS backend is running.`,
        unreachable,
      };
    }

    const forbidden = rejected.find((r) => r.status === 403);
    return {
      ok: false,
      status: forbidden ? 403 : 401,
      message: forbidden?.message || "Invalid email or password",
    };
  }

  // Merge profile & workspaces across verified providers
  const primary = succeeded[0].user;
  const workspaceMap = new Map();

  for (const item of succeeded) {
    const orgName = String(item.user.org || item.providerName).trim();
    const key = `${orgName.toLowerCase()}::${item.user.tenantId || ""}`;
    if (!workspaceMap.has(key)) {
      workspaceMap.set(key, {
        id: key,
        name: orgName,
        tenantId: item.user.tenantId || null,
        sourceApp: item.providerId,
      });
    }
  }

  const workspaces = Array.from(workspaceMap.values());
  const safeclickMatch = succeeded.find((s) => s.providerId === "safeclick");
  const lmsMatch = succeeded.find((s) => s.providerId === "lms");

  const mergedUser = {
    email: primary.email,
    name: primary.name || primary.email.split("@")[0],
    role:
      succeeded.some((s) => s.user.role === "tenant_admin" || s.user.role === "admin")
        ? "tenant_admin"
        : primary.role || "user",
    org: workspaces[0]?.name || "Risqora",
    connectedApps: succeeded.map((s) => s.providerId),
    metrics: {
      ...(safeclickMatch
        ? {
            emailQuota: safeclickMatch.user.emailQuota ?? 0,
            emailSend: safeclickMatch.user.emailSend ?? 0,
          }
        : {}),
      ...(lmsMatch ? { lmsTenantId: lmsMatch.user.tenantId } : {}),
    },
  };

  return {
    ok: true,
    user: mergedUser,
    workspaces,
    activeWorkspace: workspaces[0],
  };
}
