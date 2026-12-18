import React, { useEffect, useId, useRef, useState } from "react";
import { X, Eye, EyeOff, AlertCircle } from "lucide-react";

const ROLE_OPTIONS = [
  { value: "user", label: "Standard User (user)" },
  { value: "tenant_admin", label: "Tenant Admin (tenant_admin)" },
  { value: "admin", label: "Portal Admin (admin)" },
  { value: "system_admin", label: "System Admin (system_admin)" },
  { value: "super_admin", label: "Super Admin (super_admin)" },
];

export default function UserFormDialog({
  open,
  user,
  workspaces = [],
  apps = [],
  onClose,
  onSubmit,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const isEdit = Boolean(user);

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "tenant_admin",
    status: "active",
    workspaceIds: [],
    defaultWorkspaceId: "",
    allApps: true,
    allowedAppIds: [],
  });
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setShowPassword(false);
    if (user) {
      const wsIds = (user.workspaces || []).map((w) => String(w.id));
      setForm({
        name: user.name || "",
        email: user.email || "",
        password: "",
        role: user.role || "user",
        status: user.status || "active",
        workspaceIds: wsIds,
        defaultWorkspaceId: user.defaultWorkspaceId || wsIds[0] || "",
        allApps: user.allApps !== false,
        allowedAppIds: user.allowedAppIds || [],
      });
    } else {
      const firstWsId = workspaces[0]?.id ? String(workspaces[0].id) : "";
      setForm({
        name: "",
        email: "",
        password: "",
        role: "tenant_admin",
        status: "active",
        workspaceIds: firstWsId ? [firstWsId] : [],
        defaultWorkspaceId: firstWsId,
        allApps: true,
        allowedAppIds: apps.map((a) => a.id),
      });
    }
  }, [open, user, workspaces, apps]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const toggleWorkspace = (wsId) => {
    setForm((prev) => {
      const exists = prev.workspaceIds.includes(wsId);
      const nextIds = exists
        ? prev.workspaceIds.filter((id) => id !== wsId)
        : [...prev.workspaceIds, wsId];
      const nextDefault = nextIds.includes(prev.defaultWorkspaceId)
        ? prev.defaultWorkspaceId
        : nextIds[0] || "";
      return {
        ...prev,
        workspaceIds: nextIds,
        defaultWorkspaceId: nextDefault,
      };
    });
  };

  const toggleApp = (appId) => {
    setForm((prev) => {
      const exists = prev.allowedAppIds.includes(appId);
      return {
        ...prev,
        allowedAppIds: exists
          ? prev.allowedAppIds.filter((id) => id !== appId)
          : [...prev.allowedAppIds, appId],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.workspaceIds.length === 0) {
      setError("Assign at least one workspace to this user account.");
      return;
    }
    if (!form.allApps && form.allowedAppIds.length === 0) {
      setError("Select at least one application or enable All Portal Apps.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        role: form.role,
        status: form.status,
        workspaceIds: form.workspaceIds.map((id) => Number(id)),
        defaultWorkspaceId: form.defaultWorkspaceId
          ? Number(form.defaultWorkspaceId)
          : undefined,
        allApps: form.allApps,
        allowedAppIds: form.allApps ? [] : form.allowedAppIds,
      };
      if (!isEdit) {
        payload.password = form.password;
      }
      await onSubmit(payload);
      onClose();
    } catch (err) {
      setError(err?.message || "Failed to save user account");
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[min(680px,calc(100vw-2rem))] max-h-[90vh] rounded-2xl border border-gray-200 bg-white p-0 shadow-2xl text-gray-900"
    >
      <div className="flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between shrink-0">
          <div>
            <h2 id={titleId} className="text-lg font-bold text-gray-900">
              {isEdit ? `Edit User: ${user.name}` : "Create Portal User Account"}
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Users sign in once with this portal account and launch SafeClick, LMS, and connected apps via SSO.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close user modal"
            className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2"
            >
              <AlertCircle size={16} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="uf-name" className="block text-xs font-medium text-gray-700 mb-1">
                Full Name *
              </label>
              <input
                id="uf-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Jane Doe"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="uf-email" className="block text-xs font-medium text-gray-700 mb-1">
                Work Email *
              </label>
              <input
                id="uf-email"
                type="email"
                required
                spellCheck={false}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="jane@company.com"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
              />
            </div>

            {!isEdit && (
              <div className="sm:col-span-2">
                <label htmlFor="uf-password" className="block text-xs font-medium text-gray-700 mb-1">
                  Initial Password * (min 8 characters)
                </label>
                <div className="relative">
                  <input
                    id="uf-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Enter a strong initial password"
                    className="w-full pl-3 pr-10 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
            )}

            <div>
              <label htmlFor="uf-role" className="block text-xs font-medium text-gray-700 mb-1">
                Portal & SSO Role
              </label>
              <select
                id="uf-role"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="uf-status" className="block text-xs font-medium text-gray-700 mb-1">
                Account Status
              </label>
              <select
                id="uf-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
          </div>

          {/* Workspaces */}
          <fieldset className="border border-gray-200 rounded-xl p-4 space-y-3">
            <legend className="px-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
              Assigned Workspaces
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {workspaces.map((ws) => {
                const wsId = String(ws.id);
                const checked = form.workspaceIds.includes(wsId);
                return (
                  <label
                    key={wsId}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-sm cursor-pointer transition-colors ${
                      checked
                        ? "border-indigo-300 bg-indigo-50/50 text-gray-900"
                        : "border-gray-200 bg-white text-gray-600"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleWorkspace(wsId)}
                        className="rounded border-gray-300"
                      />
                      <span className="truncate font-medium">{ws.name}</span>
                    </span>
                    {ws.tenantId && (
                      <span className="text-[11px] text-gray-400 shrink-0">
                        LMS #{ws.tenantId}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>

            {form.workspaceIds.length > 0 && (
              <div>
                <label
                  htmlFor="uf-default-ws"
                  className="block text-xs font-medium text-gray-700 mb-1"
                >
                  Default Workspace
                </label>
                <select
                  id="uf-default-ws"
                  value={form.defaultWorkspaceId}
                  onChange={(e) =>
                    setForm({ ...form, defaultWorkspaceId: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                >
                  {form.workspaceIds.map((wsId) => {
                    const ws = workspaces.find((w) => String(w.id) === wsId);
                    return (
                      <option key={wsId} value={wsId}>
                        {ws?.name || wsId}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}
          </fieldset>

          {/* App Access */}
          <fieldset className="border border-gray-200 rounded-xl p-4 space-y-3">
            <legend className="px-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
              Application Access
            </legend>
            <label className="inline-flex items-center gap-2 text-sm font-medium text-gray-800 cursor-pointer">
              <input
                type="checkbox"
                checked={form.allApps}
                onChange={(e) => setForm({ ...form, allApps: e.target.checked })}
                className="rounded border-gray-300"
              />
              <span>Grant access to all enabled portal apps permitted for this role</span>
            </label>

            {!form.allApps && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 max-h-44 overflow-y-auto">
                {apps.map((app) => {
                  const checked = form.allowedAppIds.includes(app.id);
                  return (
                    <label
                      key={app.id}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-700 cursor-pointer hover:bg-gray-50"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleApp(app.id)}
                        className="rounded border-gray-300"
                      />
                      <span className="font-medium truncate">{app.name}</span>
                      <span className="text-gray-400 ml-auto shrink-0">{app.category}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-60 cursor-pointer"
            >
              {saving ? "Saving..." : isEdit ? "Save Changes" : "Create User"}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
