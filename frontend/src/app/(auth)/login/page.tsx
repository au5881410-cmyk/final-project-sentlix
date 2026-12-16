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
        <h1 className="ds-page-heading">Sign in to your workspace</h1>
        <p className="mt-2 text-sm text-muted-foreground">Use your analyst credentials or password manager to continue.</p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          aria-live="assertive"
          className="flex items-start gap-2.5 p-3 rounded-lg border border-destructive/25 bg-destructive/5 text-sm text-foreground leading-relaxed break-words"
        >
          <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div>
        <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-foreground">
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
          className="ds-input block w-full"
        />
      </div>

      <div>
        <label htmlFor="password" className="mb-1.5 block text-sm font-semibold text-foreground">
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
            className="ds-input block w-full pr-12"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {showPassword ? (
              <EyeOff className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Eye className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-center">
          <input
            id="remember-me"
            name="remember-me"
            type="checkbox"
            className="size-4 cursor-pointer accent-primary"
          />
          <label htmlFor="remember-me" className="ml-2 cursor-pointer text-xs text-foreground">
            Keep session active
          </label>
        </div>
        <span className="text-xs text-muted-foreground">Contact admin for resets</span>
      </div>

      <button
        type="submit"
        disabled={isLoading}
        className="ds-button ds-button-primary w-full"
      >
        {isLoading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
        <span>{isLoading ? "Signing in..." : "Sign in"}</span>
      </button>

      <div className="border-t border-border pt-4 text-center text-sm">
        <span className="text-muted-foreground">Don&apos;t have an account? </span>
        <Link href="/register" className="font-semibold text-primary underline-offset-4 hover:underline">
          Create one now
        </Link>
      </div>
    </form>
  );
}
