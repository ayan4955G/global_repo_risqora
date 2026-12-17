import React, { useEffect, useId, useRef, useState } from "react";
import {
  Plus,
  Trash2,
  Pencil,
  CheckCircle2,
  AlertCircle,
  X,
  Activity,
  Code2,
  LayoutGrid,
  Settings2,
} from "lucide-react";
import api from "../services/api";
import AppIcon, { ICON_OPTIONS } from "./AppIcon";

const EMPTY_APP_FORM = {
  id: "",
  name: "",
  subtitle: "",
  description: "",
  category: "applications",
  categoryLabel: "",
  icon: "box",
  accentColor: "#4F46E5",
  badge: "SSO",
  launchUrl: "http://localhost:8080/sso?sso_token={{sso_token}}",
  baseUrl: "http://localhost:8080",
  healthCheckUrl: "",
  featured: false,
  enabled: true,
  rolesText: "*",
  ssoEnabled: true,
  ssoStrategy: "jwt_query",
  ssoAudience: "",
  ssoTokenParam: "sso_token",
  verifyCredentialsUrl: "",
  verifyCredentialsType: "generic",
};

function appToForm(app) {
  return {
    id: app.id || "",
    name: app.name || "",
    subtitle: app.subtitle || "",
    description: app.description || "",
    category: app.category || "applications",
    categoryLabel: "",
    icon: app.icon || "box",
    accentColor: app.accentColor || "#4F46E5",
    badge: app.badge || "",
    launchUrl: app.launchUrl || "",
    baseUrl: app.baseUrl || "",
    healthCheckUrl: app.healthCheckUrl || "",
    featured: Boolean(app.featured),
    enabled: app.enabled !== false,
    rolesText: Array.isArray(app.roles) ? app.roles.join(", ") : "*",
    ssoEnabled: app.sso?.enabled !== false,
    ssoStrategy: app.sso?.strategy || "jwt_query",
    ssoAudience: app.sso?.audience || app.id || "",
    ssoTokenParam: app.sso?.tokenParam || "sso_token",
    verifyCredentialsUrl: app.sso?.verifyCredentialsUrl || "",
    verifyCredentialsType: app.sso?.verifyCredentialsType || "generic",
  };
}

function formToPayload(form) {
  return {
    id: form.id.trim() || undefined,
    name: form.name.trim(),
    subtitle: form.subtitle.trim(),
    description: form.description.trim(),
    category: form.category.trim() || "applications",
    categoryLabel: form.categoryLabel.trim() || undefined,
    icon: form.icon,
    accentColor: form.accentColor,
    badge: form.badge.trim(),
    launchUrl: form.launchUrl.trim(),
    baseUrl: form.baseUrl.trim() || form.launchUrl.trim().split("?")[0],
    healthCheckUrl: form.healthCheckUrl.trim(),
    featured: form.featured,
    enabled: form.enabled,
    roles: form.rolesText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    sso: {
      enabled: form.ssoEnabled && form.ssoStrategy !== "direct",
      strategy: form.ssoStrategy,
      audience: form.ssoAudience.trim() || form.id.trim(),
      tokenParam: form.ssoTokenParam.trim() || "sso_token",
      ...(form.verifyCredentialsUrl.trim()
        ? {
            verifyCredentialsUrl: form.verifyCredentialsUrl.trim(),
            verifyCredentialsType: form.verifyCredentialsType,
          }
        : {}),
    },
  };
}

export default function AppConfigDialog({ open, onClose, onSaved }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const [tab, setTab] = useState("apps");
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_APP_FORM);
  const [healthTest, setHealthTest] = useState(null);

  const [rawJson, setRawJson] = useState("");
  const [portalForm, setPortalForm] = useState({
    name: "",
    tagline: "",
    defaultWorkspace: "",
    headerLinks: [],
  });

  const loadAdminConfig = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await api.get("/admin/config");
      setConfig(res.config);
      setRawJson(JSON.stringify(res.config, null, 2));
      setPortalForm({
        name: res.config.portal?.name || "",
        tagline: res.config.portal?.tagline || "",
        defaultWorkspace: res.config.portal?.defaultWorkspace || "",
        headerLinks: res.config.portal?.headerLinks || [],
      });
    } catch (err) {
      setFeedback({ type: "error", text: err?.message || "Failed to load configuration" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
      loadAdminConfig();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Pointer light-dismiss fallback when closedby="any" is unsupported (e.g. Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const onDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };

    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog?.open) {
      dialog.returnValue = "";
      dialog.close();
    }
    onClose();
  };

  const handleSaveApp = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const payload = formToPayload(form);
      if (editingId) {
        await api.put(`/admin/apps/${editingId}`, payload);
      } else {
        await api.post("/admin/apps", payload);
      }
      await loadAdminConfig();
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_APP_FORM);
      setFeedback({ type: "success", text: "Application configuration saved to apps.json." });
      onSaved();
    } catch (err) {
      setFeedback({ type: "error", text: err?.message || "Failed to save application" });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteApp = async (appId) => {
    setSaving(true);
    setFeedback(null);
    try {
      await api.delete(`/admin/apps/${appId}`);
      await loadAdminConfig();
      setFeedback({ type: "success", text: `Removed "${appId}" from portal.` });
      onSaved();
    } catch (err) {
      setFeedback({ type: "error", text: err?.message || "Failed to delete application" });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleField = async (app, field) => {
    try {
      await api.put(`/admin/apps/${app.id}`, {
        ...app,
        [field]: !app[field],
      });
      await loadAdminConfig();
      onSaved();
    } catch (err) {
      setFeedback({ type: "error", text: err?.message || "Failed to update app" });
    }
  };

  const handleTestHealth = async () => {
    if (!form.healthCheckUrl.trim()) return;
    setHealthTest({ testing: true });
    try {
      const res = await api.post("/admin/apps/test-health", {
        url: form.healthCheckUrl.trim(),
      });
      setHealthTest({
        testing: false,
        reachable: res.reachable,
        detail: res.reachable ? `Reachable (HTTP ${res.status})` : res.error || `HTTP ${res.status}`,
      });
    } catch (err) {
      setHealthTest({
        testing: false,
        reachable: false,
        detail: err?.message || "Connection failed",
      });
    }
  };

  const handleSavePortalSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await api.put("/admin/portal", { portal: portalForm });
      await loadAdminConfig();
      setFeedback({ type: "success", text: "Portal header settings updated." });
      onSaved();
    } catch (err) {
      setFeedback({ type: "error", text: err?.message || "Failed to update settings" });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRawJson = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const parsed = JSON.parse(rawJson);
      await api.put("/admin/config/raw", { config: parsed });
      await loadAdminConfig();
      setFeedback({ type: "success", text: "apps.json saved and reloaded." });
      onSaved();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.message || "Invalid JSON configuration",
      });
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
      className="m-auto w-[min(960px,calc(100vw-2rem))] max-h-[88vh] rounded-2xl border border-gray-200 bg-white p-0 shadow-2xl text-gray-900"
    >
      <div className="flex flex-col max-h-[88vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h1 id={titleId} className="text-lg font-bold text-gray-900">
              Configure Portal Applications
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">
              Changes persist directly to <code className="bg-gray-100 px-1.5 py-0.5 rounded">portal/config/apps.json</code>
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close configuration dialog"
            className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 border-b border-gray-200 flex items-center gap-6 bg-gray-50/70 shrink-0">
          <button
            type="button"
            onClick={() => setTab("apps")}
            className={`py-3 text-sm font-medium border-b-2 inline-flex items-center gap-2 transition-colors cursor-pointer ${
              tab === "apps"
                ? "border-indigo-600 text-indigo-700"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <LayoutGrid size={15} />
            <span>Applications ({config?.apps?.length || 0})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("portal")}
            className={`py-3 text-sm font-medium border-b-2 inline-flex items-center gap-2 transition-colors cursor-pointer ${
              tab === "portal"
                ? "border-indigo-600 text-indigo-700"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <Settings2 size={15} />
            <span>Portal & Header Links</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("json")}
            className={`py-3 text-sm font-medium border-b-2 inline-flex items-center gap-2 transition-colors cursor-pointer ${
              tab === "json"
                ? "border-indigo-600 text-indigo-700"
                : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            <Code2 size={15} />
            <span>apps.json</span>
          </button>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            role="status"
            aria-live="polite"
            className={`mx-6 mt-4 px-4 py-2.5 rounded-lg text-sm flex items-center gap-2 shrink-0 ${
              feedback.type === "error"
                ? "bg-red-50 text-red-700 border border-red-200"
                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
            }`}
          >
            {feedback.type === "error" ? (
              <AlertCircle size={16} className="shrink-0" />
            ) : (
              <CheckCircle2 size={16} className="shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1">
          {loading ? (
            <div className="py-12 text-center text-sm text-gray-500">
              Loading portal configuration...
            </div>
          ) : tab === "apps" ? (
            showForm ? (
              <form onSubmit={handleSaveApp} className="space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-gray-900">
                    {editingId ? `Edit Application: ${editingId}` : "Add New Application"}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      setEditingId(null);
                      setHealthTest(null);
                    }}
                    className="text-sm text-gray-500 hover:text-gray-800 cursor-pointer"
                  >
                    Back to list
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="app-name" className="block text-xs font-medium text-gray-700 mb-1">
                      Application Name <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="app-name"
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="e.g. Threat Intel"
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="app-id" className="block text-xs font-medium text-gray-700 mb-1">
                      App ID / Slug
                    </label>
                    <input
                      id="app-id"
                      type="text"
                      disabled={Boolean(editingId)}
                      value={form.id}
                      onChange={(e) => setForm({ ...form, id: e.target.value })}
                      placeholder="auto-generated if blank"
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg disabled:bg-gray-100"
                    />
                  </div>

                  <div>
                    <label htmlFor="app-subtitle" className="block text-xs font-medium text-gray-700 mb-1">
                      Subtitle
                    </label>
                    <input
                      id="app-subtitle"
                      type="text"
                      value={form.subtitle}
                      onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                      placeholder="Short one-line tagline"
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label htmlFor="app-category" className="block text-xs font-medium text-gray-700 mb-1">
                      Category
                    </label>
                    <select
                      id="app-category"
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                    >
                      {(config?.categories || []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                      <option value="custom">Custom Category...</option>
                    </select>
                  </div>

                  {form.category === "custom" && (
                    <div className="sm:col-span-2">
                      <label htmlFor="app-custom-cat" className="block text-xs font-medium text-gray-700 mb-1">
                        Custom Category Name
                      </label>
                      <input
                        id="app-custom-cat"
                        type="text"
                        value={form.categoryLabel}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            category: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
                            categoryLabel: e.target.value,
                          })
                        }
                        placeholder="e.g. Security Operations"
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                      />
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label htmlFor="app-desc" className="block text-xs font-medium text-gray-700 mb-1">
                      Description (shown when card is expanded)
                    </label>
                    <textarea
                      id="app-desc"
                      rows={2}
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label htmlFor="app-icon" className="block text-xs font-medium text-gray-700 mb-1">
                      Icon & Accent Color
                    </label>
                    <div className="flex items-center gap-2">
                      <AppIcon icon={form.icon} accentColor={form.accentColor} />
                      <select
                        id="app-icon"
                        value={form.icon}
                        onChange={(e) => setForm({ ...form, icon: e.target.value })}
                        className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                      >
                        {ICON_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="color"
                        aria-label="Accent color"
                        value={form.accentColor}
                        onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                        className="w-10 h-9 rounded border border-gray-300 cursor-pointer"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="app-badge" className="block text-xs font-medium text-gray-700 mb-1">
                      Badge (optional)
                    </label>
                    <input
                      id="app-badge"
                      type="text"
                      value={form.badge}
                      onChange={(e) => setForm({ ...form, badge: e.target.value })}
                      placeholder="e.g. SSO, Beta, New"
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                    />
                  </div>
                </div>

                {/* SSO & URLs */}
                <fieldset className="border border-gray-200 rounded-xl p-4 space-y-4">
                  <legend className="px-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
                    SSO & Launch Routing
                  </legend>

                  <div>
                    <label htmlFor="app-launch-url" className="block text-xs font-medium text-gray-700 mb-1">
                      Launch URL Template <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="app-launch-url"
                      type="text"
                      required
                      spellCheck={false}
                      value={form.launchUrl}
                      onChange={(e) => setForm({ ...form, launchUrl: e.target.value })}
                      className="w-full px-3 py-2 text-sm font-mono border border-gray-300 rounded-lg"
                    />
                    <p className="text-[11px] text-gray-500 mt-1">
                      Include <code className="bg-gray-100 px-1 rounded">{"{{sso_token}}"}</code> where the short-lived signed JWT should be inserted.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="sso-strategy" className="block text-xs font-medium text-gray-700 mb-1">
                        SSO Strategy
                      </label>
                      <select
                        id="sso-strategy"
                        value={form.ssoStrategy}
                        onChange={(e) => setForm({ ...form, ssoStrategy: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                      >
                        <option value="jwt_query">Signed JWT Query Redirect</option>
                        <option value="jwt_post">Signed JWT Form POST</option>
                        <option value="direct">Direct Link (No Token)</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="sso-audience" className="block text-xs font-medium text-gray-700 mb-1">
                        JWT Audience (`aud`)
                      </label>
                      <input
                        id="sso-audience"
                        type="text"
                        spellCheck={false}
                        value={form.ssoAudience}
                        onChange={(e) => setForm({ ...form, ssoAudience: e.target.value })}
                        placeholder="Defaults to app ID"
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="sso-param" className="block text-xs font-medium text-gray-700 mb-1">
                        Token Parameter
                      </label>
                      <input
                        id="sso-param"
                        type="text"
                        spellCheck={false}
                        value={form.ssoTokenParam}
                        onChange={(e) => setForm({ ...form, ssoTokenParam: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="app-health-url" className="block text-xs font-medium text-gray-700 mb-1">
                        Health Check URL (optional)
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="app-health-url"
                          type="url"
                          spellCheck={false}
                          value={form.healthCheckUrl}
                          onChange={(e) => setForm({ ...form, healthCheckUrl: e.target.value })}
                          placeholder="http://127.0.0.1:8080/health"
                          className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={handleTestHealth}
                          className="px-3 py-2 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Activity size={13} />
                          <span>Test</span>
                        </button>
                      </div>
                      {healthTest && (
                        <p
                          className={`text-xs mt-1 ${
                            healthTest.reachable ? "text-emerald-600" : "text-amber-600"
                          }`}
                        >
                          {healthTest.testing ? "Checking..." : healthTest.detail}
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="app-verify-url" className="block text-xs font-medium text-gray-700 mb-1">
                        Credential Verify URL (optional)
                      </label>
                      <input
                        id="app-verify-url"
                        type="url"
                        spellCheck={false}
                        value={form.verifyCredentialsUrl}
                        onChange={(e) =>
                          setForm({ ...form, verifyCredentialsUrl: e.target.value })
                        }
                        placeholder="http://127.0.0.1:8080/api/sso/verify"
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                      />
                    </div>
                  </div>
                </fieldset>

                <div className="flex flex-wrap items-center gap-6">
                  <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.enabled}
                      onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                      className="rounded border-gray-300"
                    />
                    <span>Enabled on Portal</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.featured}
                      onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                      className="rounded border-gray-300"
                    />
                    <span>Expanded by Default (Featured)</span>
                  </label>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      setEditingId(null);
                    }}
                    className="px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-60 cursor-pointer"
                  >
                    {saving ? "Saving..." : "Save Application"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-gray-600">
                    Add new products or internal tools to the unified launcher with automatic SSO token brokering.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setForm(EMPTY_APP_FORM);
                      setHealthTest(null);
                      setShowForm(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    <Plus size={15} />
                    <span>Add Application</span>
                  </button>
                </div>

                <div className="divide-y divide-gray-200 border border-gray-200 rounded-xl overflow-hidden">
                  {(config?.apps || []).map((app) => (
                    <div
                      key={app.id}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-white hover:bg-gray-50/70"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AppIcon icon={app.icon} accentColor={app.accentColor} size={18} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-gray-900">
                              {app.name}
                            </span>
                            <span className="text-[11px] font-mono text-gray-400">
                              {app.id}
                            </span>
                            <span className="text-[11px] px-2 py-0.5 rounded bg-gray-100 text-gray-600">
                              {app.category}
                            </span>
                            {!app.enabled && (
                              <span className="text-[11px] px-2 py-0.5 rounded bg-rose-50 text-rose-600">
                                Disabled
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-500 truncate max-w-md">
                            {app.launchUrl}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleField(app, "enabled")}
                          className={`px-2.5 py-1 rounded text-xs font-medium border cursor-pointer ${
                            app.enabled
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-gray-200 bg-gray-100 text-gray-600"
                          }`}
                        >
                          {app.enabled ? "Enabled" : "Disabled"}
                        </button>
                        <button
                          type="button"
                          aria-label={`Edit ${app.name}`}
                          onClick={() => {
                            setEditingId(app.id);
                            setForm(appToForm(app));
                            setHealthTest(null);
                            setShowForm(true);
                          }}
                          className="p-1.5 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg cursor-pointer"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${app.name}`}
                          onClick={() => handleDeleteApp(app.id)}
                          className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )
          ) : tab === "portal" ? (
            <form onSubmit={handleSavePortalSettings} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="portal-name" className="block text-xs font-medium text-gray-700 mb-1">
                    Portal Name
                  </label>
                  <input
                    id="portal-name"
                    type="text"
                    value={portalForm.name}
                    onChange={(e) => setPortalForm({ ...portalForm, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="portal-tagline" className="block text-xs font-medium text-gray-700 mb-1">
                    Tagline
                  </label>
                  <input
                    id="portal-tagline"
                    type="text"
                    value={portalForm.tagline}
                    onChange={(e) => setPortalForm({ ...portalForm, tagline: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="portal-ws" className="block text-xs font-medium text-gray-700 mb-1">
                    Default Workspace Name
                  </label>
                  <input
                    id="portal-ws"
                    type="text"
                    value={portalForm.defaultWorkspace}
                    onChange={(e) =>
                      setPortalForm({ ...portalForm, defaultWorkspace: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-gray-800">Header Quick Links</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setPortalForm({
                        ...portalForm,
                        headerLinks: [
                          ...portalForm.headerLinks,
                          { id: `link-${Date.now()}`, label: "", url: "https://", external: true },
                        ],
                      })
                    }
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>Add Link</span>
                  </button>
                </div>

                {portalForm.headerLinks.map((link, idx) => (
                  <div key={link.id || idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      aria-label={`Header link ${idx + 1} label`}
                      placeholder="Label"
                      value={link.label}
                      onChange={(e) => {
                        const next = [...portalForm.headerLinks];
                        next[idx] = { ...next[idx], label: e.target.value };
                        setPortalForm({ ...portalForm, headerLinks: next });
                      }}
                      className="col-span-4 px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                    />
                    <input
                      type="text"
                      aria-label={`Header link ${idx + 1} URL`}
                      placeholder="URL"
                      value={link.url}
                      onChange={(e) => {
                        const next = [...portalForm.headerLinks];
                        next[idx] = { ...next[idx], url: e.target.value };
                        setPortalForm({ ...portalForm, headerLinks: next });
                      }}
                      className="col-span-6 px-3 py-1.5 text-sm border border-gray-300 rounded-lg"
                    />
                    <label className="col-span-1 inline-flex items-center justify-center gap-1 text-xs text-gray-600">
                      <input
                        type="checkbox"
                        checked={Boolean(link.external)}
                        onChange={(e) => {
                          const next = [...portalForm.headerLinks];
                          next[idx] = { ...next[idx], external: e.target.checked };
                          setPortalForm({ ...portalForm, headerLinks: next });
                        }}
                      />
                      <span>Ext</span>
                    </label>
                    <button
                      type="button"
                      aria-label="Remove header link"
                      onClick={() => {
                        const next = portalForm.headerLinks.filter((_, i) => i !== idx);
                        setPortalForm({ ...portalForm, headerLinks: next });
                      }}
                      className="col-span-1 p-1.5 text-gray-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? "Saving..." : "Save Portal Settings"}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <label htmlFor="raw-apps-json" className="block text-xs font-medium text-gray-600">
                Direct JSON Configuration (<code className="bg-gray-100 px-1 rounded">portal/config/apps.json</code>)
              </label>
              <textarea
                id="raw-apps-json"
                rows={16}
                spellCheck={false}
                value={rawJson}
                onChange={(e) => setRawJson(e.target.value)}
                className="w-full p-3 font-mono text-xs bg-gray-950 text-gray-100 rounded-xl border border-gray-800"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveRawJson}
                  className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? "Saving..." : "Save apps.json"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
