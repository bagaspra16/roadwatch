"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function AdminLoginForm({
  supabaseConfigured,
  localPasscodeEnabled,
}: {
  supabaseConfigured: boolean;
  localPasscodeEnabled: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
        body: JSON.stringify({
          email: supabaseConfigured ? email.trim() : undefined,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sign in failed.");
      router.push("/admin");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed signing in as administrator."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="mx-auto max-w-md p-6 sm:p-8">
      <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[#e11d2e]">
        <ShieldAlert className="h-4 w-4" aria-hidden="true" />
        AUTHORIZED OPERATORS ONLY
      </div>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#111214]">
        ROADWATCH Admin Sign In
      </h1>
      <p className="mt-2 text-sm text-zinc-600">
        Ordinary citizens do not need an account to report road damage. This
        sign-in is strictly for authorized moderators and audit administrators.
      </p>

      {!supabaseConfigured && !localPasscodeEnabled ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 space-y-1"
        >
          <p className="font-semibold">
            Administrator authentication is not configured
          </p>
          <p>
            Configure Supabase Authentication (<code>NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
            <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>,{" "}
            <code>SUPABASE_SERVICE_ROLE_KEY</code>) and register your user in{" "}
            <code>admin_users</code>, or set{" "}
            <code>ROADWATCH_LOCAL_ADMIN_PASSCODE</code> in{" "}
            <code>.env.local</code> for offline testing.
          </p>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {error}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        {supabaseConfigured ? (
          <div>
            <label
              htmlFor="admin-email"
              className="block text-sm font-medium text-[#111214] mb-1"
            >
              Administrator Email <span aria-hidden="true">*</span>
            </label>
            <input
              id="admin-email"
              type="email"
              required
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rw-input w-full px-3.5"
            />
          </div>
        ) : null}

        <div>
          <label
            htmlFor="admin-password"
            className="block text-sm font-medium text-[#111214] mb-1"
          >
            {supabaseConfigured ? "Password" : "Local Admin Passcode"}{" "}
            <span aria-hidden="true">*</span>
          </label>
          <div className="relative">
            <input
              id="admin-password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="rw-input w-full px-3.5 pr-12"
            />
            <button
              type="button"
              aria-pressed={showPassword}
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-zinc-600 hover:bg-zinc-100"
            >
              {showPassword ? (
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
          disabled={loading || (!supabaseConfigured && !localPasscodeEnabled)}
          className="w-full"
        >
          {loading ? "Signing In..." : "Sign In to Admin Console"}
        </Button>
      </form>
    </Card>
  );
}
