import React from "react";
import { ShieldOff, ArrowLeft } from "lucide-react";

export default function ApplicationNotPermittedPage({ session }) {
  const params = new URLSearchParams(window.location.search);
  const appName = params.get("app") || "this application";
  const reason =
    params.get("reason") ||
    `Your account does not have permission to access ${appName}.`;

  return (
    <div className="min-h-screen bg-[#fafbfc] flex flex-col justify-center items-center px-4 py-12">
      <main className="w-full max-w-[480px] bg-white border border-gray-200 rounded-2xl shadow-sm p-8 text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-red-50 border border-red-200 text-red-600 mb-5">
          <ShieldOff size={26} />
        </div>

        <h1 className="text-xl font-bold text-gray-900 tracking-tight">
          Application is not permitted
        </h1>

        <p className="text-sm text-gray-600 mt-2.5 leading-relaxed">
          {reason}
        </p>

        {session?.user?.email && (
          <p className="text-xs text-gray-500 mt-3">
            Signed in as <span className="font-semibold text-gray-700">{session.user.email}</span>
          </p>
        )}

        <div className="mt-6 flex justify-center">
          <a
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#5B5FEF] hover:bg-[#4F46E5] text-white text-sm font-semibold shadow-xs transition-colors"
          >
            <ArrowLeft size={15} />
            <span>Return to Portal</span>
          </a>
        </div>
      </main>
    </div>
  );
}
