import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Shield,
  Users,
  Building2,
  UserPlus,
  Search,
  Pencil,
  Trash2,
  KeyRound,
  LogOut,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  RefreshCw,
  Plus,
} from "lucide-react";
import api from "../services/api";
import UserFormDialog from "../components/UserFormDialog";
import ResetPasswordDialog from "../components/ResetPasswordDialog";
import WorkspaceDialog from "../components/WorkspaceDialog";

const ROLE_BADGE_STYLES = {
  super_admin: "bg-slate-900 text-white",
  system_admin: "bg-purple-50 text-purple-700 border border-purple-200",
  admin: "bg-indigo-50 text-indigo-700 border border-indigo-200",
  tenant_admin: "bg-blue-50 text-blue-700 border border-blue-200",
  user: "bg-gray-100 text-gray-700 border border-gray-200",
};

const STATUS_BADGE_STYLES = {
  active: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  inactive: "bg-gray-100 text-gray-600 border border-gray-200",
  suspended: "bg-rose-50 text-rose-700 border border-rose-200",
};

function formatDate(iso) {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function SuperAdminDashboard({ session, onLogout }) {
  const [tab, setTab] = useState("users");
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [workspaces, setWorkspaces] = useState([]);
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [wsModalOpen, setWsModalOpen] = useState(false);
  const [editingWs, setEditingWs] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [statsRes, usersRes, wsRes, appsRes] = await Promise.all([
        api.get("/stats"),
        api.get("/users"),
        api.get("/workspaces"),
        api.get("/apps"),
      ]);
      setStats(statsRes.stats || null);
      setUsers(usersRes.users || []);
      setWorkspaces(wsRes.workspaces || []);
      setApps(appsRes.apps || []);
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        onLogout();
        return;
      }
      setFeedback({
        type: "error",
        text: err?.message || "Failed to load Super Admin data",
      });
    } finally {
      setLoading(false);
    }
  }, [onLogout]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter && u.role !== roleFilter) return false;
      if (statusFilter && u.status !== statusFilter) return false;
      if (
        q &&
        !u.name.toLowerCase().includes(q) &&
        !u.email.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [users, search, roleFilter, statusFilter]);

  const handleSaveUser = async (payload) => {
    if (editingUser) {
      await api.put(`/users/${editingUser.id}`, payload);
      setFeedback({ type: "success", text: `Updated account for ${payload.email}.` });
    } else {
      await api.post("/users", payload);
      setFeedback({ type: "success", text: `Created portal account for ${payload.email}.` });
    }
    await loadAll();
  };

  const handleToggleUserStatus = async (user) => {
    const nextStatus = user.status === "active" ? "inactive" : "active";
    try {
      await api.put(`/users/${user.id}`, { status: nextStatus });
      setFeedback({
        type: "success",
        text: `${user.email} is now ${nextStatus}.`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.message || "Failed to update user status",
      });
    }
  };

  const handleDeleteUser = async (user) => {
    if (!window.confirm(`Delete portal account "${user.email}"? This cannot be undone.`)) {
      return;
    }
    try {
      await api.delete(`/users/${user.id}`);
      setFeedback({ type: "success", text: `Deleted account ${user.email}.` });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.message || "Failed to delete user",
      });
    }
  };

  const handleResetPassword = async (userId, password) => {
    await api.post(`/users/${userId}/reset-password`, { password });
    setFeedback({ type: "success", text: "Password updated successfully." });
  };

  const handleSaveWorkspace = async (payload) => {
    if (editingWs) {
      await api.put(`/workspaces/${editingWs.id}`, payload);
      setFeedback({ type: "success", text: `Updated workspace "${payload.name}".` });
    } else {
      await api.post("/workspaces", payload);
      setFeedback({ type: "success", text: `Created workspace "${payload.name}".` });
    }
    await loadAll();
  };

  const handleDeleteWorkspace = async (ws) => {
    if (!window.confirm(`Delete workspace "${ws.name}"?`)) return;
    try {
      await api.delete(`/workspaces/${ws.id}`);
      setFeedback({ type: "success", text: `Deleted workspace "${ws.name}".` });
      await loadAll();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.message || "Failed to delete workspace",
      });
    }
  };

  const portalLaunchHref =
    import.meta.env.VITE_PORTAL_UI_URL || "http://localhost:4001";

  return (
    <div className="min-h-screen bg-[#fafbfc] flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-[1320px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
              <Shield size={20} />
            </div>
            <div>
              <h1 className="text-lg font-bold text-gray-900 leading-tight">
                Risqora Super Admin Console
              </h1>
              <p className="text-xs text-gray-500">
                Portal Identity Database & User Provisioning
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href={portalLaunchHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-xs font-medium text-gray-700"
            >
              <span>Open User Portal</span>
              <ExternalLink size={12} />
            </a>

            <div className="hidden sm:flex flex-col text-right pr-2 border-r border-gray-200">
              <span className="text-xs font-semibold text-gray-900">
                {session?.user?.name}
              </span>
              <span className="text-[11px] text-gray-500">
                {session?.user?.email}
              </span>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 cursor-pointer"
            >
              <LogOut size={14} />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1320px] mx-auto px-6 py-8 space-y-6">
        {/* Feedback Banner */}
        {feedback && (
          <div
            role="status"
            aria-live="polite"
            className={`px-4 py-3 rounded-xl text-sm flex items-center justify-between gap-3 ${
              feedback.type === "error"
                ? "bg-red-50 border border-red-200 text-red-700"
                : "bg-emerald-50 border border-emerald-200 text-emerald-700"
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === "error" ? (
                <AlertCircle size={16} />
              ) : (
                <CheckCircle2 size={16} />
              )}
              <span>{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-medium underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Stats Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-xs font-medium text-gray-500">Total Portal Accounts</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">
              {stats?.totalUsers ?? users.length}
            </p>
          </div>
          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-xs font-medium text-gray-500">Active Accounts</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">
              {stats?.activeUsers ?? 0}
            </p>
          </div>
          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-xs font-medium text-gray-500">Active Workspaces</p>
            <p className="text-2xl font-bold text-indigo-600 mt-1">
              {stats?.activeWorkspaces ?? workspaces.length}
            </p>
          </div>
          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <p className="text-xs font-medium text-gray-500">Enabled SSO Apps</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">
              {stats?.enabledApps ?? apps.filter((a) => a.enabled).length}
            </p>
          </div>
        </section>

        {/* Tabs & Primary CTA */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab("users")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                tab === "users"
                  ? "bg-slate-900 text-white"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              <Users size={15} />
              <span>User Accounts ({users.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("workspaces")}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                tab === "workspaces"
                  ? "bg-slate-900 text-white"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              <Building2 size={15} />
              <span>Workspaces ({workspaces.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-xs font-medium text-gray-700 cursor-pointer"
            >
              <RefreshCw size={13} />
              <span>Refresh</span>
            </button>

            {tab === "users" ? (
              <button
                type="button"
                onClick={() => {
                  setEditingUser(null);
                  setUserModalOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#5B5FEF] hover:bg-[#4F46E5] text-white text-sm font-semibold shadow-xs cursor-pointer"
              >
                <UserPlus size={15} />
                <span>Create User Account</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditingWs(null);
                  setWsModalOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#5B5FEF] hover:bg-[#4F46E5] text-white text-sm font-semibold shadow-xs cursor-pointer"
              >
                <Plus size={15} />
                <span>New Workspace</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab Content */}
        {tab === "users" ? (
          <section className="space-y-4">
            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search users by name or email..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-gray-200 rounded-lg"
                />
              </div>

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                aria-label="Filter by role"
                className="px-3 py-2 text-sm bg-white border border-gray-200 rounded-lg"
              >
                <option value="">All Roles</option>
                <option value="super_admin">super_admin</option>
                <option value="system_admin">system_admin</option>
                <option value="admin">admin</option>
                <option value="tenant_admin">tenant_admin</option>
                <option value="user">user</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
                className="px-3 py-2 text-sm bg-white border border-gray-200 rounded-lg"
              >
                <option value="">All Statuses</option>
                <option value="active">active</option>
                <option value="inactive">inactive</option>
                <option value="suspended">suspended</option>
              </select>
            </div>

            {/* Users Table */}
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                      <th className="px-4 py-3">User</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Workspaces</th>
                      <th className="px-4 py-3">App Access</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Last Login</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 text-sm">
                    {loading ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-gray-500">
                          Loading portal user accounts...
                        </td>
                      </tr>
                    ) : filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-gray-500">
                          No matching user accounts found.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => {
                        const isSelf = u.id === session?.user?.id;
                        return (
                          <tr key={u.id} className="hover:bg-gray-50/70">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-gray-900">
                                {u.name}
                                {isSelf && (
                                  <span className="ml-2 text-[10px] font-medium px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">
                                    You
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-gray-500">{u.email}</div>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded ${
                                  ROLE_BADGE_STYLES[u.role] || ROLE_BADGE_STYLES.user
                                }`}
                              >
                                {u.role}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1">
                                {(u.workspaces || []).map((ws) => (
                                  <span
                                    key={ws.id}
                                    className="text-[11px] px-2 py-0.5 rounded bg-gray-100 text-gray-700"
                                  >
                                    {ws.name}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs text-gray-600">
                              {u.allApps
                                ? "All Permitted Apps"
                                : `${u.allowedAppIds?.length || 0} Selected`}
                            </td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                disabled={isSelf}
                                onClick={() => handleToggleUserStatus(u)}
                                title={
                                  isSelf
                                    ? "Cannot deactivate your own account"
                                    : "Click to toggle active/inactive"
                                }
                                className={`text-[11px] font-medium px-2 py-0.5 rounded cursor-pointer disabled:cursor-not-allowed ${
                                  STATUS_BADGE_STYLES[u.status] ||
                                  STATUS_BADGE_STYLES.inactive
                                }`}
                              >
                                {u.status}
                              </button>
                            </td>
                            <td className="px-4 py-3 text-xs text-gray-500">
                              {formatDate(u.lastLoginAt)}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingUser(u);
                                    setUserModalOpen(true);
                                  }}
                                  aria-label={`Edit ${u.email}`}
                                  title="Edit user"
                                  className="p-1.5 rounded-lg text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                                >
                                  <Pencil size={15} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setResetTarget(u)}
                                  aria-label={`Reset password for ${u.email}`}
                                  title="Reset password"
                                  className="p-1.5 rounded-lg text-gray-500 hover:text-amber-600 hover:bg-amber-50 cursor-pointer"
                                >
                                  <KeyRound size={15} />
                                </button>
                                <button
                                  type="button"
                                  disabled={isSelf}
                                  onClick={() => handleDeleteUser(u)}
                                  aria-label={`Delete ${u.email}`}
                                  title={
                                    isSelf
                                      ? "Cannot delete active session user"
                                      : "Delete user"
                                  }
                                  className="p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {workspaces.map((ws) => (
              <div
                key={ws.id}
                className="bg-white border border-gray-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-gray-900">{ws.name}</h3>
                      <p className="text-xs font-mono text-gray-400 mt-0.5">
                        {ws.slug}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded ${
                        STATUS_BADGE_STYLES[ws.status] ||
                        STATUS_BADGE_STYLES.inactive
                      }`}
                    >
                      {ws.status}
                    </span>
                  </div>

                  <dl className="mt-4 space-y-1.5 text-xs text-gray-600">
                    <div className="flex justify-between">
                      <dt className="text-gray-400">SafeClick Org</dt>
                      <dd className="font-medium text-gray-800">{ws.safeclickOrg}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-gray-400">LMS Tenant ID</dt>
                      <dd className="font-medium text-gray-800">
                        {ws.tenantId ?? "Not linked"}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-gray-400">Assigned Users</dt>
                      <dd className="font-medium text-gray-800">{ws.userCount}</dd>
                    </div>
                  </dl>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingWs(ws);
                      setWsModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-gray-700 hover:bg-gray-100 cursor-pointer"
                  >
                    <Pencil size={13} />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    disabled={workspaces.length <= 1}
                    onClick={() => handleDeleteWorkspace(ws)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Trash2 size={13} />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}
      </main>

      <UserFormDialog
        open={userModalOpen}
        user={editingUser}
        workspaces={workspaces}
        apps={apps}
        onClose={() => {
          setUserModalOpen(false);
          setEditingUser(null);
        }}
        onSubmit={handleSaveUser}
      />

      <ResetPasswordDialog
        open={Boolean(resetTarget)}
        user={resetTarget}
        onClose={() => setResetTarget(null)}
        onSubmit={handleResetPassword}
      />

      <WorkspaceDialog
        open={wsModalOpen}
        workspace={editingWs}
        onClose={() => {
          setWsModalOpen(false);
          setEditingWs(null);
        }}
        onSubmit={handleSaveWorkspace}
      />
    </div>
  );
}
