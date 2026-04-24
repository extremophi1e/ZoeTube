"use client";

import { useState } from "react";
import { Shield } from "lucide-react";

import { apiRequest } from "@/lib/client-api";

type PasscodeDialogProps = {
  open: boolean;
  title?: string;
  description?: string;
  onClose: () => void;
  onUnlocked: () => void | Promise<void>;
};

export function PasscodeDialog({
  open,
  title = "Parent passcode",
  description = "This action changes playlists, settings, or child mode.",
  onClose,
  onUnlocked
}: PasscodeDialogProps) {
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  if (!open) {
    return null;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsPending(true);

    try {
      await apiRequest("/api/passcode/unlock", {
        method: "POST",
        body: JSON.stringify({ passcode })
      });

      setPasscode("");
      await onUnlocked();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unlock failed.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="fixed left-0 top-0 z-50 grid h-[var(--zoetube-viewport-height)] w-screen place-items-center overflow-y-auto bg-[color:color-mix(in_oklab,var(--color-ink)_65%,black)]/60 p-5 backdrop-blur-sm">
      <div className="panel my-auto w-full max-w-md max-h-[calc(var(--zoetube-viewport-height)-2.5rem)] overflow-y-auto">
        <div className="flex items-center gap-3">
          <div className="grid size-12 place-items-center rounded-2xl bg-[var(--color-sun)]/20 text-[var(--color-sun-deep)]">
            <Shield className="size-5" />
          </div>
          <div>
            <h2 className="font-display text-3xl text-[var(--color-ink)]">{title}</h2>
            <p className="text-sm text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">{description}</p>
          </div>
        </div>

        <form className="mt-6 grid gap-4" onSubmit={handleSubmit}>
          <label className="grid gap-2">
            <span className="text-sm font-medium text-[var(--color-ink)]">4-digit passcode</span>
            <input
              autoFocus
              className="field text-center text-2xl tracking-[0.6em]"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              value={passcode}
              onChange={(event) => setPasscode(event.target.value.replace(/\D/g, "").slice(0, 4))}
              required
            />
          </label>

          {error ? <div className="rounded-3xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

          <div className="flex gap-3">
            <button className="button-primary" disabled={isPending || passcode.length !== 4} type="submit">
              {isPending ? "Unlocking..." : "Unlock controls"}
            </button>
            <button className="button-secondary" onClick={onClose} type="button">
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
