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

  return (
    <main className="min-h-screen overflow-hidden px-4 pb-10 pt-[max(env(safe-area-inset-top),1rem)] md:px-6">
      <div className="ambient-glow ambient-grid pointer-events-none absolute inset-0 -z-10" />

      {!bootstrap ? (
        <section className="mx-auto grid min-h-[70vh] max-w-3xl place-items-center">
          <div className="panel text-center">
            <p className="badge">Loading ZoeTube</p>
            <h1 className="mt-5 font-display text-6xl text-[var(--color-ink)]">Preparing the playlist lane...</h1>
            <p className="mt-4 text-base text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
              {error ?? "Connecting the dashboard and child-mode shell."}
            </p>
            {error ? (
              <button className="button-primary mt-6" onClick={() => void loadBootstrap()} type="button">
                Retry
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      {bootstrap && !bootstrap.configured ? <SetupForm onSuccess={loadBootstrap} /> : null}
      {bootstrap && bootstrap.configured && !bootstrap.authenticated ? <LoginForm onSuccess={loadBootstrap} /> : null}
      {bootstrap && bootstrap.configured && bootstrap.authenticated ? <DashboardShell bootstrap={bootstrap} onRefresh={loadBootstrap} /> : null}
    </main>
  );
}
