import React, { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Search,
  X,
  SlidersHorizontal,
  LogOut,
  ShieldCheck,
  Building2,
  ExternalLink,
  Check,
} from "lucide-react";

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

export default function Header({
  user,
  portal,
  workspaces = [],
  activeWorkspace,
  onSwitchWorkspace,
  searchQuery,
  onSearchChange,
  onOpenConfig,
  onLogout,
  connectedCount = 0,
  totalSsoApps = 0,
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const searchInputRef = useRef(null);
  const workspaceRef = useRef(null);
  const userMenuRef = useRef(null);

  const firstName = (user?.name || user?.email || "User").split(/[\s@]/)[0];
  const isAdmin = ["super_admin", "admin", "system_admin", "tenant_admin"].includes(
    user?.role
  );

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (workspaceRef.current && !workspaceRef.current.contains(e.target)) {
        setWorkspaceOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setWorkspaceOpen(false);
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <header className="w-full bg-white border-b border-gray-200/80">
      <div className="max-w-[1320px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        {/* Left: Greeting & Workspace Switcher (matching screenshot) */}
        <div className="flex flex-col">
          <p className="text-[13px] text-gray-500 leading-snug">
            {getGreeting()}, {firstName}!
          </p>
          <div className="relative" ref={workspaceRef}>
            <button
              type="button"
              onClick={() => setWorkspaceOpen((v) => !v)}
              aria-expanded={workspaceOpen}
              className="mt-0.5 inline-flex items-center gap-1.5 text-[19px] font-bold text-gray-900 hover:text-indigo-700 transition-colors rounded-md py-0.5"
            >
              <span>{activeWorkspace?.name || portal?.defaultWorkspace || "Risqora"}</span>
              <ChevronDown
                size={16}
                className={`text-gray-500 transition-transform ${
                  workspaceOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {workspaceOpen && (
              <div className="absolute left-0 top-full mt-2 w-64 bg-white border border-gray-200 rounded-xl shadow-lg py-2 z-30">
                <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  Workspaces
                </div>
                {workspaces.length > 0 ? (
                  workspaces.map((ws) => {
                    const active = ws.id === activeWorkspace?.id;
                    return (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => {
                          onSwitchWorkspace(ws.id);
                          setWorkspaceOpen(false);
                        }}
                        className="w-full px-3 py-2 text-left text-sm flex items-center justify-between hover:bg-gray-50 transition-colors"
                      >
                        <span className="flex items-center gap-2 text-gray-800 font-medium truncate">
                          <Building2 size={14} className="text-gray-400 shrink-0" />
                          <span className="truncate">{ws.name}</span>
                        </span>
                        {active && <Check size={14} className="text-indigo-600 shrink-0" />}
                      </button>
                    );
                  })
                ) : (
                  <div className="px-3 py-2 text-xs text-gray-500">
                    {activeWorkspace?.name || "Default Workspace"}
                  </div>
                )}
                {user?.connectedApps?.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-gray-100 px-3">
                    <p className="text-[11px] text-gray-400 mb-1">SSO Enabled Apps</p>
                    <div className="flex flex-wrap gap-1">
                      {user.connectedApps.map((appId) => (
                        <span
                          key={appId}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium"
                        >
                          <ShieldCheck size={11} />
                          {appId}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Search, Configurable Links, Status Pill, Primary Button, User Menu */}
        <nav aria-label="Portal utilities" className="flex flex-wrap items-center gap-3 sm:gap-5">
          {/* Expandable Search */}
          <search>
            {searchOpen || searchQuery ? (
              <div className="relative flex items-center">
                <Search
                  size={15}
                  className="absolute left-2.5 text-gray-400 pointer-events-none"
                />
                <label htmlFor="portal-app-search" className="sr-only">
                  Search applications
                </label>
                <input
                  ref={searchInputRef}
                  id="portal-app-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search apps..."
                  className="pl-8 pr-7 py-1.5 w-48 sm:w-56 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:bg-white focus:border-indigo-500"
                />
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    onSearchChange("");
                    setSearchOpen(false);
                  }}
                  className="absolute right-2 text-gray-400 hover:text-gray-700"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                aria-label="Search applications"
                onClick={() => setSearchOpen(true)}
                className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <Search size={18} />
              </button>
            )}
          </search>

          {/* Configurable Header Links from apps.json */}
          <div className="hidden md:flex items-center gap-5">
            {(portal?.headerLinks || []).map((link) => (
              <a
                key={link.id}
                href={link.url}
                target={link.external ? "_blank" : undefined}
                rel={link.external ? "noopener noreferrer" : undefined}
                className="text-[13px] font-medium text-gray-600 hover:text-gray-900 transition-colors inline-flex items-center gap-1"
              >
                <span>{link.label}</span>
                {link.external && <ExternalLink size={11} className="text-gray-400" />}
              </a>
            ))}
          </div>

          {/* SSO Status / Quota Pill (matching screenshot's bordered pill) */}
          <div
            className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-100/90 border border-gray-200 text-[13px] font-medium text-gray-700"
            title="Active SSO Applications"
          >
            <ShieldCheck size={15} className="text-emerald-600" />
            <span>
              {connectedCount}/{totalSsoApps} Online
            </span>
          </div>

          {/* Primary Indigo Action Button (matching screenshot's Add Funds button) */}
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenConfig}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#5B5FEF] hover:bg-[#4F46E5] text-white text-[13px] font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <SlidersHorizontal size={14} />
              <span>Configure Apps</span>
            </button>
          )}

          {/* User Avatar / Sign Out */}
          <div className="relative" ref={userMenuRef}>
            <button
              type="button"
              onClick={() => setUserMenuOpen((v) => !v)}
              aria-expanded={userMenuOpen}
              aria-label="Account menu"
              className="w-9 h-9 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 font-semibold text-sm flex items-center justify-center hover:bg-indigo-100 transition-colors cursor-pointer"
            >
              {firstName.slice(0, 2).toUpperCase()}
            </button>

            {userMenuOpen && (
              <div className="absolute right-0 top-full mt-2 w-60 bg-white border border-gray-200 rounded-xl shadow-lg py-2 z-30">
                <div className="px-3.5 py-2 border-b border-gray-100">
                  <p className="text-sm font-semibold text-gray-900 truncate">
                    {user?.name || firstName}
                  </p>
                  <p className="text-xs text-gray-500 truncate">{user?.email}</p>
                  <span className="mt-1 inline-block text-[11px] font-medium px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                    {user?.role}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full px-3.5 py-2 text-left text-sm text-red-600 hover:bg-red-50 flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <LogOut size={14} />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
