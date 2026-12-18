import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import cookieParser from "cookie-parser";
import fs from "fs";
import os from "os";
import path from "path";
import jwt from "jsonwebtoken";

import authRoutes from "../src/routes/auth.js";
import portalRoutes from "../src/routes/portal.js";
import adminRoutes from "../src/routes/admin.js";
import superAdminRoutes from "../src/routes/superAdmin.js";
import { getSSOSecret } from "../src/services/ssoService.js";
import { withTestPostgresSchema } from "./helpers/pgTestHarness.js";

test("End-to-end Super Admin provisioning, PostgreSQL Portal login, workspace switch, and SSO launch", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "risqora-int-"));
  const cfgPath = path.join(dir, "apps.json");

  fs.writeFileSync(
    cfgPath,
    JSON.stringify({
      portal: { name: "Risqora", defaultWorkspace: "Risqora", headerLinks: [] },
      categories: [{ id: "applications", label: "Applications", order: 1 }],
      apps: [
        {
          id: "safeclick",
          name: "SafeClick",
          subtitle: "Phishing Simulation",
          category: "applications",
          launchUrl: "http://localhost:9091/sso/login?token={{sso_token}}&next=/",
          enabled: true,
          roles: ["*"],
          sso: {
            enabled: true,
            strategy: "jwt_query",
            audience: "safeclick",
            tokenParam: "token",
          },
        },
        {
          id: "lms",
          name: "Risqora LMS",
          subtitle: "Awareness LMS",
          category: "applications",
          launchUrl: "http://localhost:3001/sso?sso_token={{sso_token}}",
          enabled: true,
          roles: ["*"],
          sso: {
            enabled: true,
            strategy: "jwt_query",
            audience: "lms",
            tokenParam: "sso_token",
          },
        },
      ],
    })
  );

  process.env.APPS_CONFIG_PATH = cfgPath;

  await withTestPostgresSchema(async () => {
    const portalApp = express();
    portalApp.use(express.json());
    portalApp.use(cookieParser());
    portalApp.use("/api/auth", authRoutes);
    portalApp.use("/api", portalRoutes);
    portalApp.use("/api/admin", adminRoutes);
    portalApp.use("/api/super-admin", superAdminRoutes);

    const portalServer = await new Promise((resolve) => {
      const srv = portalApp.listen(0, "127.0.0.1", () => resolve(srv));
    });
    const portalUrl = `http://127.0.0.1:${portalServer.address().port}`;

    try {
      // 1. Reject unauthenticated portal and super-admin access
      const unauthPortal = await fetch(`${portalUrl}/api/portal`);
      assert.equal(unauthPortal.status, 401);

      const unauthSA = await fetch(`${portalUrl}/api/super-admin/users`);
      assert.equal(unauthSA.status, 401);

      // 2. Super Admin logs into dedicated Super Admin auth endpoint
      const saLogin = await fetch(`${portalUrl}/api/super-admin/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "rootadmin@risqora.io",
          password: "RootPassword123!",
        }),
      });
      assert.equal(saLogin.status, 200);
      const saCookie = saLogin.headers.get("set-cookie").split(";")[0];

      // 3. Super Admin creates a workspace and a provisioned user account (only allowed SafeClick)
      const wsRes = await fetch(`${portalUrl}/api/super-admin/workspaces`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: saCookie },
        body: JSON.stringify({
          name: "Risqora Learning",
          lmsTenantId: 9,
          safeclickOrg: "risqora3",
        }),
      });
      assert.equal(wsRes.status, 201);
      const wsJson = await wsRes.json();

      const createUserRes = await fetch(`${portalUrl}/api/super-admin/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: saCookie },
        body: JSON.stringify({
          name: "Nazish",
          email: "nazish@risqora.io",
          password: "Secret123!",
          role: "tenant_admin",
          workspaceIds: [1, wsJson.workspace.numericId],
          defaultWorkspaceId: wsJson.workspace.numericId,
          allApps: false,
          allowedAppIds: ["safeclick"],
        }),
      });
      assert.equal(createUserRes.status, 201);
      const createdUser = (await createUserRes.json()).user;

      // 4. Provisioned user cannot sign into Super Admin UI
      const nonSaLogin = await fetch(`${portalUrl}/api/super-admin/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "nazish@risqora.io", password: "Secret123!" }),
      });
      assert.equal(nonSaLogin.status, 403);

      // 5. Reject invalid password on Portal login
      const badLogin = await fetch(`${portalUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "nazish@risqora.io", password: "wrong" }),
      });
      assert.equal(badLogin.status, 401);

      // 6. Valid Portal DB login sets cookie and scopes apps
      const loginRes = await fetch(`${portalUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "nazish@risqora.io", password: "Secret123!" }),
      });
      assert.equal(loginRes.status, 200);
      const loginJson = await loginRes.json();
      assert.equal(loginJson.success, true);
      assert.equal(loginJson.user.name, "Nazish");
      assert.equal(loginJson.workspaces.length, 2);
      assert.equal(loginJson.activeWorkspace.tenantId, 9);

      const cookie = loginRes.headers.get("set-cookie").split(";")[0];

      // User only sees SafeClick (LMS restricted)
      const portalView = await (
        await fetch(`${portalUrl}/api/portal`, { headers: { Cookie: cookie } })
      ).json();
      assert.deepEqual(
        portalView.apps.map((a) => a.id),
        ["safeclick"]
      );

      // Launching restricted LMS returns 404
      const deniedLms = await fetch(`${portalUrl}/api/apps/lms/launch`, {
        method: "POST",
        headers: { Cookie: cookie },
      });
      assert.equal(deniedLms.status, 404);

      // Launching SafeClick mints valid SSO token with workspace safeclickOrg
      const scLaunch = await fetch(`${portalUrl}/api/apps/safeclick/launch`, {
        method: "POST",
        headers: { Cookie: cookie },
      });
      assert.equal(scLaunch.status, 200);
      const scJson = await scLaunch.json();
      const scToken = new URL(scJson.launchUrl).searchParams.get("token");
      const scClaims = jwt.verify(scToken, getSSOSecret(), {
        issuer: "risqora-portal",
        audience: "safeclick",
      });
      assert.equal(scClaims.email, "nazish@risqora.io");
      assert.equal(scClaims.org, "risqora3");
      assert.equal(scClaims.tenant_id, 9);

      // 7. Super Admin grants access to all apps, then user can launch LMS immediately
      const updateRes = await fetch(
        `${portalUrl}/api/super-admin/users/${createdUser.id}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json", Cookie: saCookie },
          body: JSON.stringify({ allApps: true }),
        }
      );
      assert.equal(updateRes.status, 200);

      const lmsLaunch = await fetch(`${portalUrl}/api/apps/lms/launch`, {
        method: "POST",
        headers: { Cookie: cookie },
      });
      assert.equal(lmsLaunch.status, 200);
      const lmsJson = await lmsLaunch.json();
      const lmsToken = new URL(lmsJson.launchUrl).searchParams.get("sso_token");
      const lmsClaims = jwt.verify(lmsToken, getSSOSecret(), {
        issuer: "risqora-portal",
        audience: "lms",
      });
      assert.equal(lmsClaims.email, "nazish@risqora.io");
      assert.equal(lmsClaims.tenant_id, 9);
    } finally {
      delete process.env.APPS_CONFIG_PATH;
      portalServer.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
