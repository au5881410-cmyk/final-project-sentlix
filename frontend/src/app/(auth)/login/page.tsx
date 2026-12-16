"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { API_URL, clearApiCache, prefetchEndpoint } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    router.prefetch("/overview");
  }, [router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.detail || "Invalid login credentials");
      }

      if (typeof window !== "undefined") {
        clearApiCache();
        localStorage.setItem("sentinelx_token", data.token);
        localStorage.setItem("sentinelx_user", JSON.stringify(data.user));
        void prefetchEndpoint("/api/overview");
      }

      router.push("/overview");
    } catch (err: unknown) {
      let message = err instanceof Error ? err.message : "Failed to sign in.";
      if (message.toLowerCase().includes("failed to fetch")) {
        message = `Cannot connect to backend server at ${API_URL}. Please ensure the backend is running and NEXT_PUBLIC_API_URL is configured correctly.`;
      }
      setErrorMessage(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form className="space-y-5" onSubmit={handleLogin} noValidate={false}>
      <div>
        <h2 className="text-lg font-semibold text-foreground">Sign in to your workspace</h2>
        <p className="mt-1 text-xs text-muted">Use your analyst credentials or password manager to continue.</p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          aria-live="assertive"
          className="flex items-start gap-2.5 p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-lg leading-relaxed"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div>
        <label htmlFor="email" className="block text-xs font-semibold text-slate-700 mb-1.5">
          Email address
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="analyst@company.com"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="block w-full px-3 py-2 border border-slate-300 rounded-md bg-white text-sm text-foreground placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-xs font-semibold text-slate-700 mb-1.5">
          Password
        </label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Enter your password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="block w-full pl-3 pr-10 py-2 border border-slate-300 rounded-md bg-white text-sm text-foreground placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded text-slate-500 hover:text-slate-800 transition-colors"
          >
            {showPassword ? (
              <EyeOff className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Eye className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center">
          <input
            id="remember-me"
            name="remember-me"
            type="checkbox"
            className="h-4 w-4 text-primary border-slate-300 rounded"
          />
          <label htmlFor="remember-me" className="ml-2 block text-xs text-slate-700">
            Keep session active
          </label>
        </div>
        <span className="text-[11px] text-muted">Contact admin for resets</span>
      </div>

      <button
        type="submit"
        disabled={isLoading}
        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md shadow-xs text-sm font-semibold text-white bg-primary hover:bg-blue-700 transition-colors disabled:opacity-60"
      >
        {isLoading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
        <span>{isLoading ? "Signing in..." : "Sign in"}</span>
      </button>

      <div className="pt-2 border-t border-border text-center text-xs">
        <span className="text-muted">Don&apos;t have an account? </span>
        <Link href="/register" className="font-semibold text-primary hover:text-blue-700 hover:underline">
          Create one now
        </Link>
      </div>
    </form>
  );
}
