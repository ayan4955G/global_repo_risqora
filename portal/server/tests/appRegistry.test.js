import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import dotenv from "dotenv";
import {
  deleteApp,
  getPublicPortalView,
  loadConfig,
  resolveInternalServiceUrl,
  saveConfig,
  upsertApp,
} from "../src/config/appRegistry.js";

dotenv.config({ path: new URL("../.env", import.meta.url) });
const SAFECLICK_BASE_URL = process.env.SAFECLICK_BASE_URL.replace(/\/+$/, "");

function withTempConfig(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "risqora-portal-test-"));
  const cfgPath = path.join(dir, "apps.json");
  saveConfig(
    {
      portal: { name: "Risqora", headerLinks: [] },
      categories: [{ id: "applications", label: "Applications", order: 1 }],
      apps: [
        {
          id: "safeclick",
          name: "SafeClick",
          subtitle: "Phishing Simulation",
          category: "applications",
          launchUrl: `${SAFECLICK_BASE_URL}/sso/login?token={{sso_token}}`,
          enabled: true,
          roles: ["*"],
          sso: { enabled: true, strategy: "jwt_query", audience: "safeclick" },
        },
      ],
    },
    cfgPath
  );
  try {
    return fn(cfgPath);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("upsertApp adds new configurable app and creates missing category", () => {
  withTempConfig((cfgPath) => {
    const added = upsertApp(
      {
        name: "SIEM Monitor",
        subtitle: "Security Event Streaming",
        category: "observability",
        launchUrl: "https://siem.example.com/sso?sso_token={{sso_token}}",
        sso: { enabled: true, strategy: "jwt_query", audience: "siem" },
      },
      null,
      cfgPath
    );

    assert.equal(added.id, "siem-monitor");
    const cfg = loadConfig(cfgPath);
    assert.equal(cfg.apps.length, 2);
    assert.ok(cfg.categories.some((c) => c.id === "observability"));

    const view = getPublicPortalView("user", cfgPath);
    assert.equal(view.apps.length, 2);
  });
});

test("upsertApp rejects unsafe javascript: launchUrl", () => {
  withTempConfig((cfgPath) => {
    assert.throws(() => {
      upsertApp(
        {
          name: "Bad App",
          launchUrl: "javascript:alert(1)",
        },
        null,
        cfgPath
      );
    }, /http:\/\/, https:\/\/, or \//);
  });
});

test("deleteApp removes app from registry", () => {
  withTempConfig((cfgPath) => {
    assert.equal(deleteApp("safeclick", cfgPath), true);
    assert.equal(deleteApp("safeclick", cfgPath), false);
    assert.equal(loadConfig(cfgPath).apps.length, 0);
  });
});

test("resolveInternalServiceUrl rewrites loopback URLs for Docker when configured", () => {
  process.env.DOCKER_HOST_ALIAS = "host.docker.internal";
  process.env.LMS_INTERNAL_BASE_URL = "http://lms-backend:5000";
  try {
    assert.equal(
      resolveInternalServiceUrl("http://127.0.0.1:9091/api/sso/health", "safeclick"),
      "http://host.docker.internal:9091/api/sso/health"
    );
    assert.equal(
      resolveInternalServiceUrl("http://127.0.0.1:5000/api/auth/sso-health", "lms"),
      "http://lms-backend:5000/api/auth/sso-health"
    );
  } finally {
    delete process.env.DOCKER_HOST_ALIAS;
    delete process.env.LMS_INTERNAL_BASE_URL;
  }
});
