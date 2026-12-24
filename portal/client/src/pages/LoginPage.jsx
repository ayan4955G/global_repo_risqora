import React, { useState } from "react";
import { Eye, EyeOff, Info, Loader2, Ticket } from "lucide-react";
import api from "../services/api";
import risqoraBadge from "../assets/risqora-badge.jpg";

function VerifiedSealIcon() {
  return (
    <svg
      width="44"
      height="44"
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="mx-auto"
    >
      <path
        d="M22 2.5L26.2 5.4L31.3 4.8L33.4 9.5L38.3 11.1L38.1 16.3L41.5 20.1L39 24.6L40.3 29.6L36 32.3L35 37.3L29.9 37.9L26.8 42L22 40L17.2 42L14.1 37.9L9 37.3L8 32.3L3.7 29.6L5 24.6L2.5 20.1L5.9 16.3L5.7 11.1L10.6 9.5L12.7 4.8L17.8 5.4L22 2.5Z"
        fill="#1D9BF0"
      />
      <path
        d="M16.2 22.3L20.1 26.2L28.1 18.2"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function LoginPage({ onLoginSuccess }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await api.post("/auth/login", { email, password });
      if (res?.token) {
        sessionStorage.setItem("portalToken", res.token);
      }
      onLoginSuccess(res);
    } catch (err) {
      setError(err?.message || "Invalid email or password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#1D1D1B] flex flex-col justify-between">
      <div className="flex-1 w-full max-w-[1200px] mx-auto px-6 sm:px-10 lg:px-12 grid grid-cols-1 lg:grid-cols-2 items-center gap-10 lg:gap-8 pb-12 lg:pb-0">
        {/* Left: Hanging Risqora Secure 2026 Pass Artwork anchored at top */}
        <div className="hidden lg:flex justify-center self-start">
          <img
            src={risqoraBadge}
            alt="Risqora Secure 2026 Pass"
            className="w-[260px] sm:w-[320px] lg:w-[min(30vw,420px)] max-w-full h-auto select-none pointer-events-none mix-blend-multiply"
          />
        </div>

        {/* Right: Clean Reference-Style Auth Panel */}
        <main className="w-full max-w-[390px] mx-auto text-center lg:py-12">
          <div className="mb-3">
            <VerifiedSealIcon />
          </div>

          <h1 className="text-[22px] font-medium text-[#1D9BF0] tracking-tight">
            Sign in to Risqora.
          </h1>
          <p className="text-[15px] text-[#6B7280] mt-1">
            You&apos;re entering Risqora Unified Portal
          </p>

          <div className="h-px bg-gray-200/90 my-6" />

          <div className="flex flex-col items-center">
            <p className="text-[14.5px] font-normal text-[#1D1D1B] tracking-tight">
              SafeClick &nbsp;•&nbsp; Risqora LMS
            </p>
            <span className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#222423] text-white text-[10.5px] font-semibold uppercase tracking-[0.06em]">
              <Ticket size={12} strokeWidth={2.2} />
              <span>Unified Portal Access</span>
            </span>
          </div>

          <form onSubmit={handleSubmit} className="mt-7 space-y-3 text-left">
            {error && (
              <div
                role="alert"
                aria-live="polite"
                className="px-4 py-2.5 rounded-2xl bg-red-50 border border-red-200 text-[13px] text-red-700 text-center"
              >
                {error}
              </div>
            )}

            <div>
              <label htmlFor="portal-email" className="sr-only">
                Work Email
              </label>
              <input
                id="portal-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="next"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Work email (name@company.com)"
                className="w-full px-4 py-3 text-[14px] border border-gray-200 rounded-2xl bg-[#FAFAFA] text-[#1D1D1B] placeholder:text-gray-400 focus:bg-white focus:border-[#1D9BF0] transition-colors"
              />
            </div>

            <div>
              <label htmlFor="portal-password" className="sr-only">
                Password
              </label>
              <div className="relative">
                <input
                  id="portal-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full pl-4 pr-11 py-3 text-[14px] border border-gray-200 rounded-2xl bg-[#FAFAFA] text-[#1D1D1B] placeholder:text-gray-400 focus:bg-white focus:border-[#1D9BF0] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-6 rounded-full bg-[#222423] hover:bg-[#111211] text-white text-[15px] font-medium transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer mt-2"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <span>Sign in</span>
              )}
            </button>
          </form>

          <div className="mt-4 flex items-center justify-center gap-1.5 text-[12.5px] text-[#8E939A]">
            <Info size={13} className="text-[#9CA3AF] shrink-0" />
            <span>Single Sign-On enabled via Risqora Portal.</span>
          </div>
        </main>
      </div>
    </div>
  );
}
