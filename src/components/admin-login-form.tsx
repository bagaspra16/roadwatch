"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function AdminLoginForm({
  passcodeConfigured,
}: {
  passcodeConfigured: boolean;
}) {
  const router = useRouter();
  const [passcode, setPasscode] = useState("");
  const [showPasscode, setShowPasscode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid passcode.");
      router.push("/admin");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed verifying administrator passcode."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="mx-auto w-full max-w-md rounded-3xl p-6 sm:p-8">
      <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[#ff8a8d]">
        <ShieldAlert className="h-4 w-4" aria-hidden="true" />
        PASSCODE ACCESS ONLY
      </div>
      <h1 className="display-font mt-2 text-2xl sm:text-3xl tracking-tight text-white">
        ROADWATCH Admin Access
      </h1>
      <p className="mt-1.5 text-xs sm:text-sm text-slate-300">
        Enter the administrator passcode to open the moderation, AI override,
        and repair verification console.
      </p>

      {!passcodeConfigured ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-amber-300/30 bg-amber-300/10 p-3.5 text-xs text-amber-100 space-y-1"
        >
          <p className="font-semibold">
            Administrator passcode is not configured
          </p>
          <p>
            Set <code>ROADWATCH_LOCAL_ADMIN_PASSCODE</code> in{" "}
            <code>.env.local</code> to enable passcode access.
          </p>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-xs sm:text-sm text-red-200"
        >
          {error}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label
            htmlFor="admin-passcode"
            className="block text-xs sm:text-sm font-medium text-white mb-1.5"
          >
            Admin Passcode <span aria-hidden="true">*</span>
          </label>
          <div className="relative">
            <input
              id="admin-passcode"
              type={showPasscode ? "text" : "password"}
              required
              autoFocus
              autoComplete="current-password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter admin passcode..."
              className="rw-input w-full px-3.5 pr-12"
            />
            <button
              type="button"
              aria-pressed={showPasscode}
              aria-label={showPasscode ? "Hide passcode" : "Show passcode"}
              onClick={() => setShowPasscode((prev) => !prev)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-300 hover:bg-white/10 cursor-pointer"
            >
              {showPasscode ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <Button
          type="submit"
          size="lg"
          disabled={loading || !passcodeConfigured}
          className="w-full"
        >
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          {loading ? "Verifying Passcode..." : "Unlock Admin Console"}
        </Button>
      </form>
    </Card>
  );
}
