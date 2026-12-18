import React, { useEffect, useId, useRef, useState } from "react";
import { X, AlertCircle } from "lucide-react";

export default function WorkspaceDialog({ open, workspace, onClose, onSubmit }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const isEdit = Boolean(workspace);

  const [form, setForm] = useState({
    name: "",
    slug: "",
    lmsTenantId: "",
    safeclickOrg: "",
    status: "active",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    if (workspace) {
      setForm({
        name: workspace.name || "",
        slug: workspace.slug || "",
        lmsTenantId:
          workspace.tenantId !== null && workspace.tenantId !== undefined
            ? String(workspace.tenantId)
            : "",
        safeclickOrg: workspace.safeclickOrg || "",
        status: workspace.status || "active",
      });
    } else {
      setForm({
        name: "",
        slug: "",
        lmsTenantId: "",
        safeclickOrg: "",
        status: "active",
      });
    }
  }, [open, workspace]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      await onSubmit({
        name: form.name.trim(),
        slug: form.slug.trim() || undefined,
        lmsTenantId: form.lmsTenantId.trim() ? Number(form.lmsTenantId.trim()) : null,
        safeclickOrg: form.safeclickOrg.trim() || form.name.trim(),
        status: form.status,
      });
      onClose();
    } catch (err) {
      setError(err?.message || "Failed to save workspace");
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
      className="m-auto w-[min(500px,calc(100vw-2rem))] rounded-2xl border border-gray-200 bg-white p-0 shadow-2xl text-gray-900"
    >
      <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
        <div>
          <h2 id={titleId} className="text-base font-bold text-gray-900">
            {isEdit ? `Edit Workspace: ${workspace.name}` : "Create Organization Workspace"}
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Maps portal users to an LMS Tenant ID and SafeClick organization name during SSO launch.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close workspace dialog"
          className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        {error && (
          <div
            role="alert"
            className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2"
          >
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label htmlFor="ws-name" className="block text-xs font-medium text-gray-700 mb-1">
            Workspace Name *
          </label>
          <input
            id="ws-name"
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Acme Corp"
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="ws-slug" className="block text-xs font-medium text-gray-700 mb-1">
              Slug
            </label>
            <input
              id="ws-slug"
              type="text"
              spellCheck={false}
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
              placeholder="auto-generated if blank"
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="ws-status" className="block text-xs font-medium text-gray-700 mb-1">
              Status
            </label>
            <select
              id="ws-status"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="ws-lms-id" className="block text-xs font-medium text-gray-700 mb-1">
              LMS Tenant ID (optional)
            </label>
            <input
              id="ws-lms-id"
              type="number"
              min={1}
              value={form.lmsTenantId}
              onChange={(e) => setForm({ ...form, lmsTenantId: e.target.value })}
              placeholder="e.g. 1"
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="ws-sc-org" className="block text-xs font-medium text-gray-700 mb-1">
              SafeClick Organization
            </label>
            <input
              id="ws-sc-org"
              type="text"
              value={form.safeclickOrg}
              onChange={(e) => setForm({ ...form, safeclickOrg: e.target.value })}
              placeholder="Defaults to workspace name"
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
            />
          </div>
        </div>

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
            {saving ? "Saving..." : isEdit ? "Save Workspace" : "Create Workspace"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
