import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import cookieParser from "cookie-parser";
import fs from "fs";
import os from "os";
import path from "path";
import jwt from "jsonwebtoken";

import authRoutes from "../src/routes/auth.js";
import portalRoutes from "../src/routes/portal.js";
import adminRoutes from "../src/routes/admin.js";
import { getSSOSecret } from "../src/services/ssoService.js";

test("End-to-end portal login, workspace switch, SSO launch, and dynamic app configuration", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "risqora-int-"));
  const cfgPath = path.join(dir, "apps.json");

  // 1. Spin up mock SafeClick + LMS auth verification server
  const mockServer = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      if (req.url === "/safeclick/verify") {
        assert.equal(req.headers["x-portal-secret"], getSSOSecret());
        const parsed = JSON.parse(body);
        if (parsed.email === "nazish@risqora.io" && parsed.password === "Secret123!") {
          res.end(
            JSON.stringify({
              valid: true,
              user: {
                id: 1,
                name: "Nazish",
                email: "nazish@risqora.io",
                role: "tenant_admin",
                org: "risqora3",
                emailQuota: 500,
                emailSend: 12,
              },
            })
          );
        } else {
          res.statusCode = 401;
          res.end(JSON.stringify({ valid: false, error: "Invalid credentials" }));
        }
        return;
      }
      if (req.url === "/lms/verify") {
        const parsed = JSON.parse(body);
        if (parsed.email === "nazish@risqora.io" && parsed.password === "Secret123!") {
          res.end(
            JSON.stringify({
              success: true,
              token: "lms-jwt",
              user: {
                id: 42,
                name: "Nazish",
                email: "nazish@risqora.io",
                role: "tenant_admin",
                tenant_id: 9,
                tenant_name: "Risqora Learning",
              },
            })
          );
        } else {
          res.statusCode = 401;
          res.end(JSON.stringify({ success: false, message: "Invalid" }));
        }
        return;
      }
      if (req.url === "/health") {
        res.end(JSON.stringify({ ok: true }));
        return;
      }
      res.statusCode = 404;
      res.end("{}");
    });
  });

  await new Promise((resolve) => mockServer.listen(0, "127.0.0.1", resolve));
  const mockPort = mockServer.address().port;

  fs.writeFileSync(
    cfgPath,
    JSON.stringify({
      portal: { name: "Risqora", defaultWorkspace: "risqora3", headerLinks: [] },
      categories: [{ id: "applications", label: "Applications", order: 1 }],
      apps: [
        {
          id: "safeclick",
          name: "SafeClick",
          subtitle: "Phishing Simulation",
          category: "applications",
          launchUrl: "http://localhost:9091/sso/login?token={{sso_token}}&next=/",
          healthCheckUrl: `http://127.0.0.1:${mockPort}/health`,
          enabled: true,
          roles: ["*"],
          sso: {
            enabled: true,
            strategy: "jwt_query",
            audience: "safeclick",
            verifyCredentialsUrl: `http://127.0.0.1:${mockPort}/safeclick/verify`,
            verifyCredentialsType: "safeclick_instance",
          },
        },
        {
          id: "lms",
          name: "Risqora LMS",
          subtitle: "Awareness LMS",
          category: "applications",
          launchUrl: "http://localhost:3001/sso?sso_token={{sso_token}}",
          healthCheckUrl: `http://127.0.0.1:${mockPort}/health`,
          enabled: true,
          roles: ["*"],
          sso: {
            enabled: true,
            strategy: "jwt_query",
            audience: "lms",
            verifyCredentialsUrl: `http://127.0.0.1:${mockPort}/lms/verify`,
            verifyCredentialsType: "lms_tenant",
          },
        },
      ],
    })
  );

  process.env.APPS_CONFIG_PATH = cfgPath;

  const portalApp = express();
  portalApp.use(express.json());
  portalApp.use(cookieParser());
  portalApp.use("/api/auth", authRoutes);
  portalApp.use("/api", portalRoutes);
  portalApp.use("/api/admin", adminRoutes);

  const portalServer = await new Promise((resolve) => {
    const srv = portalApp.listen(0, "127.0.0.1", () => resolve(srv));
  });
  const portalUrl = `http://127.0.0.1:${portalServer.address().port}`;

  try {
    // 2. Reject unauthenticated portal access
    const unauth = await fetch(`${portalUrl}/api/portal`);
    assert.equal(unauth.status, 401);

    // 3. Reject invalid password
    const badLogin = await fetch(`${portalUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "nazish@risqora.io", password: "wrong" }),
    });
    assert.equal(badLogin.status, 401);

    // 4. Valid login sets cookie & merges workspaces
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

    const cookie = loginRes.headers.get("set-cookie").split(";")[0];

    // 5. Launch SafeClick & LMS with SSO tokens
    const scLaunch = await fetch(`${portalUrl}/api/apps/safeclick/launch`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    const scJson = await scLaunch.json();
    const scToken = new URL(scJson.launchUrl).searchParams.get("token");
    const scClaims = jwt.verify(scToken, getSSOSecret(), {
      issuer: "risqora-portal",
      audience: "safeclick",
    });
    assert.equal(scClaims.email, "nazish@risqora.io");

    const lmsLaunch = await fetch(`${portalUrl}/api/apps/lms/launch`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    const lmsJson = await lmsLaunch.json();
    const lmsToken = new URL(lmsJson.launchUrl).searchParams.get("sso_token");
    const lmsClaims = jwt.verify(lmsToken, getSSOSecret(), {
      issuer: "risqora-portal",
      audience: "lms",
    });
    assert.equal(lmsClaims.email, "nazish@risqora.io");

    // 6. Dynamically configure a new 3rd application via Admin API and launch it
    const addRes = await fetch(`${portalUrl}/api/admin/apps`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({
        name: "VulnScanner",
        subtitle: "Continuous Asset Monitoring",
        category: "applications",
        launchUrl: "https://scanner.risqora.io/sso?sso_token={{sso_token}}",
        sso: { enabled: true, strategy: "jwt_query", audience: "vulnscanner" },
      }),
    });
    assert.equal(addRes.status, 201);

    const customLaunch = await fetch(`${portalUrl}/api/apps/vulnscanner/launch`, {
      method: "POST",
      headers: { Cookie: cookie },
    });
    const customJson = await customLaunch.json();
    assert.ok(customJson.launchUrl.startsWith("https://scanner.risqora.io/sso?sso_token="));
  } finally {
    delete process.env.APPS_CONFIG_PATH;
    portalServer.close();
    mockServer.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
