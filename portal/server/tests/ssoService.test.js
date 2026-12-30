import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import {
  buildLaunchPayload,
  getSSOSecret,
  signPortalSession,
  verifyPortalSession,
} from "../src/services/ssoService.js";

dotenv.config({ path: new URL("../.env", import.meta.url) });
const SAFECLICK_BASE_URL = process.env.SAFECLICK_BASE_URL.replace(/\/+$/, "");

test("signPortalSession and verifyPortalSession round-trip", () => {
  const token = signPortalSession({
    user: { email: "nazish@risqora.io", name: "Nazish", role: "tenant_admin" },
    activeWorkspace: { id: "ws1", name: "risqora3" },
  });

  const decoded = verifyPortalSession(token);
  assert.equal(decoded.user.email, "nazish@risqora.io");
  assert.equal(decoded.activeWorkspace.name, "risqora3");
});

test("buildLaunchPayload interpolates {{sso_token}} and signs valid HS256 JWT", () => {
  const result = buildLaunchPayload({
    user: { email: "nazish@risqora.io", name: "Nazish", role: "tenant_admin" },
    workspace: { name: "risqora3", tenantId: 7 },
    app: {
      id: "safeclick",
      launchUrl: `${SAFECLICK_BASE_URL}/sso/login?token={{sso_token}}&next=/campaigns`,
      sso: {
        enabled: true,
        strategy: "jwt_query",
        audience: "safeclick",
      },
    },
  });

  assert.equal(result.strategy, "jwt_query");
  const parsed = new URL(result.launchUrl);
  assert.equal(parsed.pathname, "/sso/login");
  assert.equal(parsed.searchParams.get("next"), "/campaigns");
  const token = parsed.searchParams.get("token");
  assert.ok(token);

  const verified = jwt.verify(token, getSSOSecret(), {
    algorithms: ["HS256"],
    issuer: "risqora-portal",
    audience: "safeclick",
  });
  assert.equal(verified.email, "nazish@risqora.io");
  assert.equal(verified.org, "risqora3");
  assert.equal(verified.tenant_id, 7);
});

test("buildLaunchPayload handles direct strategy without token", () => {
  const result = buildLaunchPayload({
    user: { email: "nazish@risqora.io" },
    workspace: { name: "risqora3" },
    app: {
      id: "docs",
      launchUrl: "https://docs.risqora.io",
      sso: { enabled: false, strategy: "direct" },
    },
  });

  assert.equal(result.strategy, "direct");
  assert.equal(result.launchUrl, "https://docs.risqora.io");
});
