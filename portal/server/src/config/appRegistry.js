import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function resolveConfigPath() {
  const configured = process.env.APPS_CONFIG_PATH || "../config/apps.json";
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(__dirname, "../../", configured);
}

/**
 * Rewrites loopback service URLs (127.0.0.1 / localhost) for server-to-server
 * calls when running inside Docker, without altering browser-facing launchUrls.
 */
export function resolveInternalServiceUrl(rawUrl, appId = "") {
  if (!rawUrl || typeof rawUrl !== "string") return rawUrl;
  const trimmed = rawUrl.trim();

  const safeclickOverride = process.env.SAFECLICK_INTERNAL_BASE_URL?.trim();
  const lmsOverride = process.env.LMS_INTERNAL_BASE_URL?.trim();
  const safeclickBase = process.env.SAFECLICK_BASE_URL?.trim();
  const lmsBase = process.env.LMS_API_BASE_URL?.trim() || process.env.LMS_BASE_URL?.trim();
  const dockerHostAlias = process.env.DOCKER_HOST_ALIAS?.trim();

  try {
    const parsed = new URL(trimmed);
    const isLoopback =
      parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";

    if (safeclickOverride && appId.startsWith("safeclick")) {
      const base = new URL(safeclickOverride);
      return `${base.origin}${parsed.pathname}${parsed.search}`;
    }

    if (lmsOverride && appId.startsWith("lms")) {
      const base = new URL(lmsOverride);
      return `${base.origin}${parsed.pathname}${parsed.search}`;
    }

    if (safeclickOverride && safeclickBase && parsed.origin === new URL(safeclickBase).origin) {
      const base = new URL(safeclickOverride);
      return `${base.origin}${parsed.pathname}${parsed.search}`;
    }

    if (lmsOverride && lmsBase && parsed.origin === new URL(lmsBase).origin) {
      const base = new URL(lmsOverride);
      return `${base.origin}${parsed.pathname}${parsed.search}`;
    }

    if (dockerHostAlias && isLoopback) {
      parsed.hostname = dockerHostAlias;
      return parsed.toString();
    }
  } catch {
    return trimmed;
  }

  return trimmed;
}

export function isSafeUrl(urlStr, allowRelative = false) {
  if (!urlStr || typeof urlStr !== "string") return false;
  const trimmed = urlStr.trim();
  if (allowRelative && (trimmed.startsWith("/") || trimmed.startsWith("#"))) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function slugifyAppId(input) {
  return String(input || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeApp(raw) {
  const id = slugifyAppId(raw.id || raw.name);
  if (!id) {
    throw new Error("Application id or name is required");
  }
  const name = String(raw.name || "").trim();
  if (!name) {
    throw new Error("Application name is required");
  }
  const launchUrl = String(raw.launchUrl || "").trim();
  if (!isSafeUrl(launchUrl, true)) {
    throw new Error("Launch URL must start with http://, https://, or /");
  }
  const baseUrl = String(raw.baseUrl || launchUrl.split("?")[0]).trim();
  const healthCheckUrl = String(raw.healthCheckUrl || "").trim();
  if (healthCheckUrl && !isSafeUrl(healthCheckUrl, false)) {
    throw new Error("Health check URL must start with http:// or https://");
  }

  const ssoInput = raw.sso || {};
  const strategy = ["jwt_query", "jwt_post", "direct"].includes(ssoInput.strategy)
    ? ssoInput.strategy
    : "jwt_query";
  const verifyUrl = String(ssoInput.verifyCredentialsUrl || "").trim();
  if (verifyUrl && !isSafeUrl(verifyUrl, false)) {
    throw new Error("Verify credentials URL must start with http:// or https://");
  }
  const checkUserUrl = String(ssoInput.checkUserUrl || "").trim();
  if (checkUserUrl && !isSafeUrl(checkUserUrl, false)) {
    throw new Error("Check user URL must start with http:// or https://");
  }

  const roles = Array.isArray(raw.roles) && raw.roles.length > 0
    ? raw.roles.map((r) => String(r).trim()).filter(Boolean)
    : ["*"];

  return {
    id,
    name,
    subtitle: String(raw.subtitle || "").trim(),
    description: String(raw.description || "").trim(),
    category: slugifyAppId(raw.category || "applications") || "applications",
    icon: String(raw.icon || "box").trim(),
    accentColor: String(raw.accentColor || "#4F46E5").trim(),
    badge: String(raw.badge || "").trim(),
    launchUrl,
    baseUrl,
    healthCheckUrl,
    featured: Boolean(raw.featured),
    enabled: raw.enabled !== false,
    roles,
    sso: {
      enabled: ssoInput.enabled !== false && strategy !== "direct",
      strategy,
      audience: String(ssoInput.audience || id).trim(),
      tokenParam: String(ssoInput.tokenParam || "sso_token").trim(),
      ...(verifyUrl ? { verifyCredentialsUrl: verifyUrl } : {}),
      ...(checkUserUrl ? { checkUserUrl } : {}),
      ...(ssoInput.verifyCredentialsType
        ? { verifyCredentialsType: String(ssoInput.verifyCredentialsType).trim() }
        : {}),
    },
  };
}

export function loadConfig(customPath) {
  const filePath = customPath || resolveConfigPath();
  const raw = fs.readFileSync(filePath, "utf8");
  const parsed = JSON.parse(raw);

  // Keep deploy-specific service origins out of apps.json. Values use the
  // ${NAME} form so the checked-in config remains portable across environments.
  const resolveEnvValues = (value) => {
    if (typeof value === "string") {
      return value.replace(/\$\{([A-Z0-9_]+)\}/g, (placeholder, name) => {
        const configured = process.env[name]?.trim();
        if (!configured) return placeholder;
        return name.endsWith("_BASE_URL")
          ? configured.replace(/\/+$/, "")
          : configured;
      });
    }
    if (Array.isArray(value)) return value.map(resolveEnvValues);
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value).map(([key, entry]) => [key, resolveEnvValues(entry)])
      );
    }
    return value;
  };
  const resolved = resolveEnvValues(parsed);

  return {
    portal: {
      name: resolved.portal?.name || "Risqora",
      tagline: resolved.portal?.tagline || "Unified Security & Learning Suite",
      defaultWorkspace: resolved.portal?.defaultWorkspace || "Risqora",
      headerLinks: Array.isArray(resolved.portal?.headerLinks)
        ? resolved.portal.headerLinks
        : [],
    },
    categories: Array.isArray(resolved.categories)
      ? [...resolved.categories].sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
      : [{ id: "applications", label: "Applications", order: 1 }],
    apps: Array.isArray(resolved.apps) ? resolved.apps : [],
  };
}

export function saveConfig(nextConfig, customPath) {
  const filePath = customPath || resolveConfigPath();
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(nextConfig, null, 2) + "\n", "utf8");
  fs.renameSync(tmpPath, filePath);
  return nextConfig;
}

export function appAllowsRole(app, role) {
  if (!app.enabled) return false;
  if (!app.roles || app.roles.includes("*")) return true;
  if (!role) return false;
  return app.roles.includes(role);
}

export function getPublicPortalView(userRole, customPath) {
  const cfg = loadConfig(customPath);
  return {
    portal: cfg.portal,
    categories: cfg.categories,
    apps: cfg.apps.filter((app) => appAllowsRole(app, userRole)),
  };
}

export function getCredentialProviders(customPath) {
  const cfg = loadConfig(customPath);
  return cfg.apps.filter(
    (app) => app.enabled && app.sso?.verifyCredentialsUrl
  );
}

export function upsertApp(payload, existingId, customPath) {
  const cfg = loadConfig(customPath);
  const normalized = normalizeApp(
    existingId ? { ...payload, id: existingId } : payload
  );

  // Ensure category exists if admin specified a new or existing one
  if (!cfg.categories.some((c) => c.id === normalized.category)) {
    cfg.categories.push({
      id: normalized.category,
      label:
        String(payload.categoryLabel || normalized.category)
          .replace(/-/g, " ")
          .replace(/\b\w/g, (m) => m.toUpperCase()),
      order: cfg.categories.length + 1,
    });
  }

  const idx = cfg.apps.findIndex((a) => a.id === normalized.id);
  if (idx >= 0) {
    cfg.apps[idx] = normalized;
  } else {
    cfg.apps.push(normalized);
  }

  saveConfig(cfg, customPath);
  return normalized;
}

export function deleteApp(appId, customPath) {
  const cfg = loadConfig(customPath);
  const before = cfg.apps.length;
  cfg.apps = cfg.apps.filter((a) => a.id !== appId);
  if (cfg.apps.length === before) {
    return false;
  }
  saveConfig(cfg, customPath);
  return true;
}

export function updatePortalMeta(meta, customPath) {
  const cfg = loadConfig(customPath);
  if (meta.portal) {
    cfg.portal = {
      ...cfg.portal,
      name: String(meta.portal.name ?? cfg.portal.name).trim() || cfg.portal.name,
      tagline: String(meta.portal.tagline ?? cfg.portal.tagline).trim(),
      defaultWorkspace:
        String(meta.portal.defaultWorkspace ?? cfg.portal.defaultWorkspace).trim() ||
        cfg.portal.defaultWorkspace,
      headerLinks: Array.isArray(meta.portal.headerLinks)
        ? meta.portal.headerLinks
            .filter((l) => l && l.label && isSafeUrl(l.url, true))
            .map((l) => ({
              id: slugifyAppId(l.id || l.label),
              label: String(l.label).trim(),
              url: String(l.url).trim(),
              external: Boolean(l.external),
            }))
        : cfg.portal.headerLinks,
    };
  }
  if (Array.isArray(meta.categories)) {
    cfg.categories = meta.categories
      .filter((c) => c && (c.id || c.label))
      .map((c, idx) => ({
        id: slugifyAppId(c.id || c.label),
        label: String(c.label || c.id).trim(),
        order: Number.isFinite(Number(c.order)) ? Number(c.order) : idx + 1,
      }));
  }
  saveConfig(cfg, customPath);
  return cfg;
}
