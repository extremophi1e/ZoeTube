"use client";

import { startTransition, useState } from "react";

import { apiRequest } from "@/lib/client-api";

type SetupFormProps = {
  onLogin: () => void;
  onSuccess: () => void | Promise<void>;
};

export function SetupForm({ onLogin, onSuccess }: SetupFormProps) {
  const [form, setForm] = useState({
    householdName: "ZoeTube Home",
    childNames: "",
    email: "",
    password: "",
    passcode: ""
  });
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsPending(true);

    try {
      await apiRequest("/api/setup", {
        method: "POST",
        body: JSON.stringify(form)
      });

      startTransition(() => {
        void onSuccess();
      });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to finish setup.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <section className="panel mx-auto max-w-3xl">
      <div className="mb-8">
        <p className="badge">Family signup</p>
        <h1 className="mt-4 font-display text-5xl text-[var(--color-ink)]">Create your ZoeTube account</h1>
      </div>

      <form autoComplete="off" className="grid gap-4 md:grid-cols-2" onSubmit={handleSubmit}>
        <label className="grid gap-2">
          <span className="text-sm font-medium text-[var(--color-ink)]">Household name</span>
          <input
            autoComplete="organization"
            className="field"
            name="householdName"
            value={form.householdName}
            onChange={(event) => setForm((current) => ({ ...current, householdName: event.target.value }))}
            placeholder="Household name"
            required
          />
        </label>
        <label className="grid gap-2">
          <span className="text-sm font-medium text-[var(--color-ink)]">Children</span>
          <input
            autoComplete="given-name"
            className="field"
            name="childNames"
            value={form.childNames}
            onChange={(event) => setForm((current) => ({ ...current, childNames: event.target.value }))}
            placeholder="Zoe, Leo"
            required
          />
          <span className="text-xs text-[var(--color-ink-soft)]">Use commas to add multiple children.</span>
        </label>
        <label className="grid gap-2">
          <span className="text-sm font-medium text-[var(--color-ink)]">Email</span>
          <input
            autoCapitalize="none"
            autoComplete="section-zoetube-signup email"
            autoCorrect="off"
            className="field"
            name="parentEmail"
            spellCheck={false}
            type="email"
            value={form.email}
            onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
            placeholder="parent@example.com"
            required
          />
        </label>
        <label className="grid gap-2">
          <span className="text-sm font-medium text-[var(--color-ink)]">Password</span>
          <input
            autoComplete="section-zoetube-signup new-password"
            className="field"
            name="parentPassword"
            spellCheck={false}
            type="password"
            value={form.password}
            onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
            placeholder="At least 8 characters"
            minLength={8}
            required
          />
        </label>
        <label className="grid gap-2 md:col-span-2">
          <span className="text-sm font-medium text-[var(--color-ink)]">4-digit parent passcode</span>
          <input
            autoComplete="off"
            className="field max-w-xs tracking-[0.4em]"
            data-form-type="other"
            data-lpignore="true"
            inputMode="numeric"
            pattern="\d{4}"
            maxLength={4}
            name="parentPasscode"
            value={form.passcode}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                passcode: event.target.value.replace(/\D/g, "").slice(0, 4)
              }))
            }
            placeholder="1234"
            required
          />
        </label>

        {error ? (
          <div className="md:col-span-2 rounded-3xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        ) : null}

        <div className="mt-2 flex flex-wrap items-center gap-3 md:col-span-2">
          <button className="button-primary" disabled={isPending} type="submit">
            {isPending ? "Creating ZoeTube..." : "Create account"}
          </button>
          <button className="button-secondary" disabled={isPending} onClick={onLogin} type="button">
            Back to login
          </button>
        </div>
      </form>
    </section>
  );
}
