import { Shield } from "lucide-react";
import React from "react";

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-8 sm:px-6">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-3">
          <div
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary"
          >
            <Shield className="size-5" />
          </div>
          <span className="text-lg font-bold tracking-tight text-foreground">SentinelX</span>
        </div>
        <div className="ds-panel p-5 sm:p-8">
          {children}
        </div>
      </div>
    </main>
  );
}
