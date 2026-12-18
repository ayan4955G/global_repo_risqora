import React, { useEffect, useId, useRef, useState } from "react";
import { X, Eye, EyeOff, AlertCircle } from "lucide-react";

export default function ResetPasswordDialog({ open, user, onClose, onSubmit }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setPassword("");
      setConfirm("");
      setShow(false);
      setError("");
    }
  }, [open]);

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
    if (password.length < 8) {
      setError("Password must be at least 8 characters long");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setSaving(true);
    try {
      await onSubmit(user.id, password);
      onClose();
    } catch (err) {
      setError(err?.message || "Failed to reset password");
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
      className="m-auto w-[min(440px,calc(100vw-2rem))] rounded-2xl border border-gray-200 bg-white p-0 shadow-2xl text-gray-900"
    >
      <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
        <div>
          <h2 id={titleId} className="text-base font-bold text-gray-900">
            Reset Account Password
          </h2>
          <p className="text-xs text-gray-500 mt-0.5 truncate">
            {user?.name} ({user?.email})
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close reset password dialog"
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
          <label htmlFor="rp-new" className="block text-xs font-medium text-gray-700 mb-1">
            New Password *
          </label>
          <div className="relative">
            <input
              id="rp-new"
              type={show ? "text" : "password"}
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full pl-3 pr-10 py-2 text-sm border border-gray-300 rounded-lg"
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-700 cursor-pointer"
            >
              {show ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="rp-confirm" className="block text-xs font-medium text-gray-700 mb-1">
            Confirm New Password *
          </label>
          <input
            id="rp-confirm"
            type={show ? "text" : "password"}
            required
            minLength={8}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Re-enter password"
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
          />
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
            {saving ? "Updating..." : "Reset Password"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
