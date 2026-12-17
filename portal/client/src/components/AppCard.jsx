import React from "react";
import { ChevronRight, Rocket, Loader2 } from "lucide-react";
import AppIcon from "./AppIcon";

export default function AppCard({
  app,
  health,
  isExpanded,
  isLaunching,
  onSelect,
  onLaunch,
}) {
  const status = health?.status;

  const statusBadge =
    status === "online" ? (
      <span
        className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
        title="Service online"
      />
    ) : status === "offline" ? (
      <span
        className="w-2 h-2 rounded-full bg-rose-400 shrink-0"
        title="Service offline"
      />
    ) : null;

  const cardBody = (
    <button
      type="button"
      onClick={() => onSelect(app)}
      aria-expanded={isExpanded}
      className={`w-full text-left bg-white border rounded-xl px-4 py-3.5 flex items-center gap-3.5 transition-all cursor-pointer ${
        isExpanded
          ? "border-gray-300 shadow-xs"
          : "border-gray-200 hover:border-gray-300 hover:shadow-sm"
      }`}
    >
      <AppIcon icon={app.icon} accentColor={app.accentColor} />

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[15px] text-gray-900 truncate">
            {app.name}
          </span>
          {app.badge && (
            <span
              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase tracking-wide ${
                app.badge.toLowerCase() === "beta"
                  ? "text-amber-700 bg-amber-50"
                  : "text-indigo-700 bg-indigo-50"
              }`}
            >
              {app.badge}
            </span>
          )}
          {statusBadge}
        </div>
        <p className="text-[12.5px] text-gray-500 truncate mt-0.5">
          {app.subtitle || app.baseUrl}
        </p>
      </div>

      <ChevronRight
        size={16}
        className={`text-gray-400 shrink-0 transition-transform ${
          isExpanded ? "rotate-90 text-gray-600" : ""
        }`}
      />
    </button>
  );

  if (!isExpanded) {
    return <div>{cardBody}</div>;
  }

  // Matches the "Campaign" featured/expanded card in the reference screenshot
  return (
    <div className="rounded-xl border border-dashed border-gray-300 bg-white/60 flex flex-col">
      <div className="-m-px">{cardBody}</div>
      <div className="px-4 py-3.5 flex flex-col gap-3">
        {app.description && (
          <p className="text-[12.5px] text-gray-600 leading-relaxed">
            {app.description}
          </p>
        )}
        <div>
          <button
            type="button"
            disabled={isLaunching}
            onClick={() => onLaunch(app)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-gray-300 bg-white hover:border-blue-500 hover:bg-blue-50/40 text-[#2563EB] text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-60"
          >
            {isLaunching ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Rocket size={14} />
            )}
            <span>
              {isLaunching ? "Signing in..." : `Launch ${app.name}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
