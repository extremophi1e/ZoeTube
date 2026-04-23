"use client";

import { useCallback, useEffect, useState } from "react";
import { startTransition } from "react";

import { apiRequest } from "@/lib/client-api";
import type { BootstrapResponse } from "@/lib/contracts/zoetube";
import { DashboardShell } from "@/features/dashboard/dashboard-shell";
import { LoginForm } from "@/features/auth/login-form";
import { SetupForm } from "@/features/auth/setup-form";

export function AppShell() {
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const updateBootstrap = useCallback((nextBootstrap: BootstrapResponse | null) => {
    startTransition(() => {
      setBootstrap(nextBootstrap);
    });
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await apiRequest<BootstrapResponse>("/api/bootstrap");
      startTransition(() => {
        setError(null);
        setBootstrap(data);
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
    document.documentElement.dataset.theme = bootstrap?.theme ?? "pink";
  }, [bootstrap?.theme]);

  return (
    <main className="relative isolate min-h-screen overflow-x-clip px-4 pb-10 pt-[max(env(safe-area-inset-top),1rem)] md:px-6">
      <div aria-hidden="true" className="ambient-glow ambient-grid pointer-events-none absolute inset-0 -z-10 overflow-hidden" />

      <div className="mx-auto w-full max-w-5xl">
        {!bootstrap ? (
          <section className="mx-auto grid min-h-[70vh] max-w-3xl place-items-center">
            <div className="panel text-center">
              <h1 className="mt-5 font-display text-6xl text-[var(--color-ink)]">Loading ZoeTube</h1>
              {error ? (
                <button className="button-primary mt-6" onClick={() => void loadBootstrap()} type="button">
                  Retry
                </button>
              ) : null}
            </div>
          </section>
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
