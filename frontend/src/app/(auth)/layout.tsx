import { Shield } from "lucide-react";
import React from "react";

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen bg-background flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="mx-auto w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shadow-xs">
          <Shield className="w-6 h-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-foreground tracking-tight">
          SentinelX
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          Enterprise Cloud Security & Threat Operations Platform
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="relative overflow-hidden bg-surface py-8 px-5 sm:px-9 shadow-sm border border-border rounded-xl">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-primary/60 via-primary to-cyan-500/60"
          />
          {children}
        </div>
      </div>
    </div>
  );
}
