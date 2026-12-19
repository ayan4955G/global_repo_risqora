import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Plus } from "lucide-react";
import api from "../services/api";
import Header from "../components/Header";
import AppCard from "../components/AppCard";
import AppConfigDialog from "../components/AppConfigDialog";

export default function DashboardPage({
  session,
  onUpdateSession,
  onLogout,
}) {
  const [portalData, setPortalData] = useState({
    portal: { name: "Risqora", headerLinks: [] },
    categories: [],
    apps: [],
  });
  const [healthMap, setHealthMap] = useState({});
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedAppId, setExpandedAppId] = useState(null);
  const [launchingAppId, setLaunchingAppId] = useState(null);
  const [launchError, setLaunchError] = useState("");
  const [configOpen, setConfigOpen] = useState(false);

  const loadPortal = useCallback(async () => {
    try {
      const res = await api.get("/portal");
      setPortalData({
        portal: res.portal || {},
        categories: res.categories || [],
        apps: res.apps || [],
      });
      setExpandedAppId((prev) => {
        if (prev && res.apps?.some((a) => a.id === prev)) return prev;
        const featured = res.apps?.find((a) => a.featured);
        return featured ? featured.id : res.apps?.[0]?.id || null;
      });
    } catch (err) {
      if (err?.status === 401) {
        onLogout();
      }
    }
  }, [onLogout]);

  const loadHealth = useCallback(async () => {
    try {
      const res = await api.get("/apps/health");
      setHealthMap(res.health || {});
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    loadPortal();
    loadHealth();
  }, [loadPortal, loadHealth]);

  const handleSwitchWorkspace = async (workspaceId) => {
    try {
      const res = await api.post("/auth/switch-workspace", { workspaceId });
      if (res?.token) {
        sessionStorage.setItem("portalToken", res.token);
      }
      onUpdateSession(res);
    } catch (err) {
      setLaunchError(err?.message || "Failed to switch workspace");
    }
  };

  const handleLaunchApp = async (app) => {
    setLaunchError("");
    setLaunchingAppId(app.id);

    // Open tab synchronously inside click handler to avoid popup blockers
    const popup = window.open("", "_blank");
    if (popup) {
      popup.document.title = `Launching ${app.name}...`;
      popup.document.body.innerHTML = `<div style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;color:#374151;">Signing you into ${app.name}...</div>`;
    }

    try {
      const res = await api.post(`/apps/${app.id}/launch`);

      if (res.strategy === "jwt_post" && res.actionUrl) {
        const targetDoc = popup ? popup.document : document;
        const form = targetDoc.createElement("form");
        form.method = "POST";
        form.action = res.actionUrl;
        Object.entries(res.fields || {}).forEach(([k, v]) => {
          const input = targetDoc.createElement("input");
          input.type = "hidden";
          input.name = k;
          input.value = v;
          form.appendChild(input);
        });
        targetDoc.body.appendChild(form);
        form.submit();
        return;
      }

      if (popup) {
        popup.location.href = res.launchUrl;
      } else {
        window.location.href = res.launchUrl;
      }
    } catch (err) {
      if (err?.strategy === "not_permitted" && err?.launchUrl) {
        if (popup) {
          popup.location.href = err.launchUrl;
        } else {
          window.location.href = err.launchUrl;
        }
        return;
      }
      if (popup) popup.close();
      setLaunchError(err?.message || `Could not launch ${app.name}`);
    } finally {
      setLaunchingAppId(null);
    }
  };

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return portalData.apps;
    return portalData.apps.filter(
      (app) =>
        app.name.toLowerCase().includes(q) ||
        (app.subtitle || "").toLowerCase().includes(q) ||
        (app.description || "").toLowerCase().includes(q) ||
        app.category.toLowerCase().includes(q)
    );
  }, [portalData.apps, searchQuery]);

  const sections = useMemo(() => {
    const byCategory = new Map();
    for (const cat of portalData.categories) {
      byCategory.set(cat.id, { ...cat, items: [] });
    }
    for (const app of filteredApps) {
      if (!byCategory.has(app.category)) {
        byCategory.set(app.category, {
          id: app.category,
          label: app.category.replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()),
          order: 99,
          items: [],
        });
      }
      byCategory.get(app.category).items.push(app);
    }
    return Array.from(byCategory.values()).filter((s) => s.items.length > 0);
  }, [portalData.categories, filteredApps]);

  const onlineStats = useMemo(() => {
    const monitored = portalData.apps.filter((a) => a.healthCheckUrl);
    const uniqueUrls = new Set(monitored.map((a) => a.healthCheckUrl));
    let onlineCount = 0;
    const seen = new Set();
    for (const a of monitored) {
      if (seen.has(a.healthCheckUrl)) continue;
      seen.add(a.healthCheckUrl);
      if (healthMap[a.id]?.status === "online") onlineCount += 1;
    }
    return {
      online: onlineCount,
      total: uniqueUrls.size || portalData.apps.length,
    };
  }, [portalData.apps, healthMap]);

  const isAdmin = [
    "super_admin",
    "admin",
    "system_admin",
    "tenant_admin",
  ].includes(session?.user?.role);

  return (
    <div className="min-h-screen bg-[#fafbfc] flex flex-col">
      <Header
        user={session?.user}
        portal={portalData.portal}
        workspaces={session?.workspaces}
        activeWorkspace={session?.activeWorkspace}
        onSwitchWorkspace={handleSwitchWorkspace}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onOpenConfig={() => setConfigOpen(true)}
        onLogout={onLogout}
        connectedCount={onlineStats.online}
        totalSsoApps={onlineStats.total}
      />

      <main className="flex-1 w-full max-w-[1320px] mx-auto px-6 py-8">
        <h1 className="sr-only">
          {portalData.portal?.name || "Risqora"} Applications
        </h1>

        {launchError && (
          <div
            role="alert"
            className="mb-6 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <AlertCircle size={16} />
              <span>{launchError}</span>
            </div>
            <button
              type="button"
              onClick={() => setLaunchError("")}
              className="text-xs font-medium underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {sections.length === 0 ? (
          <div className="bg-white border border-gray-200 rounded-2xl p-12 text-center">
            <p className="text-base font-semibold text-gray-800">
              No matching applications found
            </p>
            <p className="text-sm text-gray-500 mt-1">
              {searchQuery
                ? `No apps matched "${searchQuery}". Try clearing your search.`
                : "Add your first application to the unified portal."}
            </p>
            {isAdmin && !searchQuery && (
              <button
                type="button"
                onClick={() => setConfigOpen(true)}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5B5FEF] text-white text-sm font-semibold cursor-pointer"
              >
                <Plus size={15} />
                <span>Add Application</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-9">
            {sections.map((section) => (
              <section key={section.id} aria-labelledby={`cat-${section.id}`}>
                <h2
                  id={`cat-${section.id}`}
                  className="text-[13px] font-medium text-gray-700 mb-3.5"
                >
                  {section.label}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
                  {section.items.map((app) => (
                    <AppCard
                      key={app.id}
                      app={app}
                      health={healthMap[app.id]}
                      isExpanded={expandedAppId === app.id}
                      isLaunching={launchingAppId === app.id}
                      onSelect={(selected) =>
                        setExpandedAppId((prev) =>
                          prev === selected.id ? null : selected.id
                        )
                      }
                      onLaunch={handleLaunchApp}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      <AppConfigDialog
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        onSaved={() => {
          loadPortal();
          loadHealth();
        }}
      />
    </div>
  );
}
