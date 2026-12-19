import React, { useCallback, useEffect, useState } from "react";
import api from "./services/api";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import ApplicationNotPermittedPage from "./pages/ApplicationNotPermittedPage";

export default function App() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  const checkSession = useCallback(async () => {
    try {
      const res = await api.get("/auth/me");
      if (res?.success && res?.user) {
        setSession({
          user: res.user,
          workspaces: res.workspaces || [],
          activeWorkspace: res.activeWorkspace || null,
        });
      } else {
        setSession(null);
      }
    } catch {
      sessionStorage.removeItem("portalToken");
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const handleLogout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Ignore logout network failures
    }
    sessionStorage.removeItem("portalToken");
    setSession(null);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#fafbfc] flex items-center justify-center">
        <div className="w-7 h-7 border-2 border-gray-300 border-t-[#5B5FEF] rounded-full animate-spin" />
      </div>
    );
  }

  if (!session) {
    return (
      <LoginPage
        onLoginSuccess={(res) =>
          setSession({
            user: res.user,
            workspaces: res.workspaces || [],
            activeWorkspace: res.activeWorkspace || null,
          })
        }
      />
    );
  }

  if (window.location.pathname === "/application-not-permitted") {
    return <ApplicationNotPermittedPage session={session} />;
  }

  return (
    <DashboardPage
      session={session}
      onUpdateSession={(res) =>
        setSession({
          user: res.user,
          workspaces: res.workspaces || [],
          activeWorkspace: res.activeWorkspace || null,
        })
      }
      onLogout={handleLogout}
    />
  );
}
