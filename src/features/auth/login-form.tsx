"use client";

import { startTransition, useState } from "react";

import { apiRequest } from "@/lib/client-api";

type LoginFormProps = {
  onSuccess: () => void | Promise<void>;
};

export function LoginForm({ onSuccess }: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsPending(true);

    try {
      await apiRequest("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });

      startTransition(() => {
        void onSuccess();
      });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to log in.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <section className="panel mx-auto max-w-xl">
      <p className="badge">Parent login</p>
      <h1 className="mt-4 font-display text-5xl text-[var(--color-ink)]">Pick the playlist. Lock the rest.</h1>
      <p className="mt-4 text-base text-[color:color-mix(in_oklab,var(--color-ink)_70%,white)]">
        Log in with the parent account, then use the passcode only when you need to manage content or exit child mode.
      </p>

      <form autoComplete="on" className="mt-8 grid gap-4" onSubmit={handleSubmit}>
        <label className="grid gap-2">
          <span className="text-sm font-medium text-[var(--color-ink)]">Email</span>
          <input
            autoCapitalize="none"
            autoComplete="username"
            autoCorrect="off"
            className="field"
            name="email"
            spellCheck={false}
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="parent@example.com"
            required
          />
        </label>
        <label className="grid gap-2">
          <span className="text-sm font-medium text-[var(--color-ink)]">Password</span>
          <input
            autoComplete="current-password"
            className="field"
            name="password"
            spellCheck={false}
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Password"
            required
          />
        </label>

        {error ? (
          <div className="rounded-3xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        ) : null}

        <div className="mt-2 flex items-center gap-3">
          <button className="button-primary" disabled={isPending} type="submit">
            {isPending ? "Logging in..." : "Log in"}
          </button>
          <span className="text-sm text-[color:color-mix(in_oklab,var(--color-ink)_70%,white)]">Child mode stays in the app. No open browsing.</span>
        </div>
      </form>
    </section>
  );
}
