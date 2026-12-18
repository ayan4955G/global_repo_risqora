import test from "node:test";
import assert from "node:assert/strict";

import {
  authenticatePortalUser,
  createUser,
  createWorkspace,
  deleteUser,
  listUsers,
  listWorkspaces,
  resetUserPassword,
  updateUser,
} from "../src/services/portalUserStore.js";
import { withTestPostgresSchema } from "./helpers/pgTestHarness.js";

test("seeds default workspace and super_admin account in PostgreSQL", async () => {
  await withTestPostgresSchema(async () => {
    const workspaces = await listWorkspaces();
    assert.equal(workspaces.length, 1);
    assert.equal(workspaces[0].name, "Risqora");

    const users = await listUsers();
    assert.equal(users.length, 1);
    assert.equal(users[0].email, "rootadmin@risqora.io");
    assert.equal(users[0].role, "super_admin");

    const okAuth = await authenticatePortalUser(
      "rootadmin@risqora.io",
      "RootPassword123!",
      { requireSuperAdmin: true }
    );
    assert.equal(okAuth.ok, true);
    assert.equal(okAuth.user.role, "super_admin");
  });
});

test("createUser, updateUser, resetUserPassword, and status enforcement in PostgreSQL", async () => {
  await withTestPostgresSchema(async () => {
    const ws2 = await createWorkspace({
      name: "Acme Corp",
      lmsTenantId: 12,
      safeclickOrg: "acme-org",
    });

    const created = await createUser({
      name: "Alice Security",
      email: "Alice@Acme.com",
      password: "Password@123",
      role: "tenant_admin",
      workspaceIds: [ws2.numericId],
      defaultWorkspaceId: ws2.numericId,
      allApps: false,
      allowedAppIds: ["safeclick", "lms"],
    });

    assert.equal(created.email, "alice@acme.com");
    assert.equal(created.allApps, false);
    assert.deepEqual(created.allowedAppIds, ["lms", "safeclick"]);

    // Non-super_admin cannot authenticate with requireSuperAdmin: true
    const saDenied = await authenticatePortalUser("alice@acme.com", "Password@123", {
      requireSuperAdmin: true,
    });
    assert.equal(saDenied.ok, false);
    assert.equal(saDenied.status, 403);

    // Portal login succeeds
    const portalOk = await authenticatePortalUser("alice@acme.com", "Password@123");
    assert.equal(portalOk.ok, true);
    assert.equal(portalOk.activeWorkspace.tenantId, 12);
    assert.equal(portalOk.activeWorkspace.safeclickOrg, "acme-org");

    // Reset password works
    await resetUserPassword(created.id, "NewPassword@456");
    assert.equal(
      (await authenticatePortalUser("alice@acme.com", "Password@123")).ok,
      false
    );
    assert.equal(
      (await authenticatePortalUser("alice@acme.com", "NewPassword@456")).ok,
      true
    );

    // Deactivating blocks login
    await updateUser(created.id, { status: "inactive" });
    const inactiveRes = await authenticatePortalUser(
      "alice@acme.com",
      "NewPassword@456"
    );
    assert.equal(inactiveRes.ok, false);
    assert.equal(inactiveRes.status, 403);

    // Delete user
    assert.equal(await deleteUser(created.id), true);
  });
});
