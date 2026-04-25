"use client";

import { useCallback, useEffect, useState } from "react";
import { startTransition } from "react";

import { apiRequest } from "@/lib/client-api";
import type { BootstrapResponse } from "@/lib/contracts/zoetube";
import { applyAppTheme } from "@/lib/app-theme";
import { AuthLoadingSkeleton, DashboardLoadingSkeleton } from "@/features/dashboard/dashboard-skeleton";
import { DashboardShell } from "@/features/dashboard/dashboard-shell";
import { LoginForm } from "@/features/auth/login-form";
import { SetupForm } from "@/features/auth/setup-form";
import { readLoadingShellHint, type LoadingShellHint, writeLoadingShellHint } from "@/lib/loading-shell-hint";

type AppShellProps = {
  initialLoadingHint?: LoadingShellHint | null;
};

export function AppShell({ initialLoadingHint = null }: AppShellProps) {
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingHint, setLoadingHint] = useState<LoadingShellHint | null>(initialLoadingHint);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const loadingShellMode = loadingHint?.mode ?? "auth";
  const showLoadingShellChildSelector = loadingHint?.hasChildSelector ?? false;
  const updateBootstrap = useCallback((nextBootstrap: BootstrapResponse | null) => {
    startTransition(() => {
      setBootstrap(nextBootstrap);
    });
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await apiRequest<BootstrapResponse>("/api/bootstrap");
      const nextLoadingHint: LoadingShellHint = data.authenticated
        ? {
            hasChildSelector: data.children.length > 1,
            mode: "dashboard",
            theme: data.theme
          }
        : {
            hasChildSelector: false,
            mode: "auth",
            theme: data.theme
          };
      writeLoadingShellHint(nextLoadingHint);
      startTransition(() => {
        setError(null);
        setBootstrap(data);
        setLoadingHint(nextLoadingHint);
      });
    } catch (loadError) {
      startTransition(() => {
        setError(loadError instanceof Error ? loadError.message : "Unable to load ZoeTube.");
      });
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    const persistedLoadingHint = readLoadingShellHint();
    if (persistedLoadingHint) {
      setLoadingHint(persistedLoadingHint);
    }
  }, []);

  useEffect(() => {
    applyAppTheme(bootstrap?.theme ?? loadingHint?.theme ?? "pink");
  }, [bootstrap?.theme, loadingHint?.theme]);

  return (
    <main className="relative isolate min-h-[var(--zoetube-viewport-height)] overflow-x-clip px-4 pb-10 pt-[max(env(safe-area-inset-top),1rem)] md:px-6">
      <div aria-hidden="true" className="ambient-glow ambient-grid pointer-events-none absolute inset-0 -z-10 overflow-hidden" />

      <div className="mx-auto w-full max-w-5xl">
        {!bootstrap ? (
          <div className="bootstrap-loading-shell space-y-6">
            {error ? (
              <section className="panel border-red-200 bg-red-50 text-red-800">
                <p>{error}</p>
                <button className="button-primary mt-4" onClick={() => void loadBootstrap()} type="button">
                  Retry
                </button>
              </section>
            ) : null}
            {loadingShellMode === "dashboard" ? <DashboardLoadingSkeleton showChildSelector={showLoadingShellChildSelector} /> : <AuthLoadingSkeleton />}
          </div>
        ) : null}

        {bootstrap && !bootstrap.authenticated && authMode === "signup" ? (
          <SetupForm onLogin={() => setAuthMode("login")} onSuccess={loadBootstrap} />
        ) : null}
        {bootstrap && !bootstrap.authenticated && authMode === "login" ? (
          <LoginForm onSignup={() => setAuthMode("signup")} onSuccess={loadBootstrap} />
        ) : null}
        {bootstrap && bootstrap.configured && bootstrap.authenticated ? (
          <DashboardShell bootstrap={bootstrap} onBootstrapUpdate={updateBootstrap} onRefresh={loadBootstrap} />
        ) : null}
      </div>
    </main>
  );
}
