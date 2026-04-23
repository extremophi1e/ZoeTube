"use client";

import { useCallback, useEffect, useState } from "react";
import { startTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, LoaderCircle } from "lucide-react";

import { apiRequest } from "@/lib/client-api";
import type { SettingsResponse, ThemePreference, TimeLimitEndBehavior } from "@/lib/contracts/zoetube";

type BusyAction = "daily" | "email" | "end-behavior" | "password" | "profile" | "repeat-sound" | "theme" | null;

function getBrowserTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

function formatDuration(seconds: number) {
  const sign = seconds < 0 ? "-" : "";
  const absoluteSeconds = Math.abs(seconds);
  const hours = Math.floor(absoluteSeconds / 3600);
  const minutes = Math.floor((absoluteSeconds % 3600) / 60);
  const remainingSeconds = absoluteSeconds % 60;

  if (hours > 0) {
    return `${sign}${hours}h ${minutes}m`;
  }

  if (minutes > 0) {
    return `${sign}${minutes}m ${remainingSeconds}s`;
  }

  return `${sign}${remainingSeconds}s`;
}

function timeLimitBehaviorFromOptions(playSound: boolean, showScreen: boolean): TimeLimitEndBehavior {
  if (playSound && showScreen) {
    return "sound_screen";
  }

  if (playSound) {
    return "sound";
  }

  if (showScreen) {
    return "screen";
  }

  return "nothing";
}

function timeLimitBehaviorHasSound(behavior: TimeLimitEndBehavior) {
  return behavior === "sound" || behavior === "sound_screen";
}

function timeLimitBehaviorShowsScreen(behavior: TimeLimitEndBehavior) {
  return behavior === "screen" || behavior === "sound_screen";
}

export function SettingsScreen() {
  const router = useRouter();
  const [settings, setSettings] = useState<SettingsResponse | null>(null);
  const [childNameDraft, setChildNameDraft] = useState("");
  const [dailyEnabled, setDailyEnabled] = useState(true);
  const [dailyLimitMinutes, setDailyLimitMinutes] = useState("60");
  const [dailyResetTime, setDailyResetTime] = useState("00:00");
  const [timeLimitEndBehavior, setTimeLimitEndBehavior] = useState<TimeLimitEndBehavior>("screen");
  const [timeLimitSoundRepeatSeconds, setTimeLimitSoundRepeatSeconds] = useState("0");
  const [emailDraft, setEmailDraft] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [currentPasswordForChange, setCurrentPasswordForChange] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<BusyAction>(null);

  const applySettings = useCallback((nextSettings: SettingsResponse) => {
    startTransition(() => {
      setSettings(nextSettings);
      setChildNameDraft(nextSettings.childName);
      setDailyEnabled(nextSettings.dailyWatch.enabled);
      setDailyLimitMinutes(String(nextSettings.dailyWatch.limitMinutes));
      setDailyResetTime(nextSettings.dailyWatch.resetTime);
      setTimeLimitEndBehavior(nextSettings.timeLimitEndBehavior);
      setTimeLimitSoundRepeatSeconds(String(nextSettings.timeLimitSoundRepeatSeconds));
      setEmailDraft(nextSettings.email);
    });
    document.documentElement.dataset.theme = nextSettings.theme;
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadSettings() {
      try {
        const timeZone = getBrowserTimeZone();
        const data = await apiRequest<SettingsResponse>(`/api/settings?timezone=${encodeURIComponent(timeZone)}`);

        if (!cancelled) {
          applySettings(data);
          setError(null);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load settings.");
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadSettings();

    return () => {
      cancelled = true;
    };
  }, [applySettings]);

  async function runAction(action: () => Promise<void>, actionKey: BusyAction, successMessage: string) {
    setBusyAction(actionKey);
    setError(null);
    setNotice(null);

    try {
      await action();
      setNotice(successMessage);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Unable to save settings.");
    } finally {
      setBusyAction(null);
    }
  }

  async function updateTheme(theme: ThemePreference) {
    if (!settings || settings.theme === theme) {
      return;
    }

    const previousSettings = settings;
    const optimisticSettings = {
      ...settings,
      theme
    };

    setSettings(optimisticSettings);
    document.documentElement.dataset.theme = theme;

    setBusyAction("theme");
    setError(null);
    setNotice(null);

    try {
      const response = await apiRequest<SettingsResponse>("/api/settings/profile", {
        method: "PATCH",
        body: JSON.stringify({ childId: settings.childId, theme })
      });
      applySettings(response);
      setNotice("Theme updated.");
    } catch (actionError) {
      setSettings(previousSettings);
      document.documentElement.dataset.theme = previousSettings.theme;
      setError(actionError instanceof Error ? actionError.message : "Unable to save settings.");
    } finally {
      setBusyAction(null);
    }
  }

  async function saveProfile() {
    await runAction(
      async () => {
        const response = await apiRequest<SettingsResponse>("/api/settings/profile", {
          method: "PATCH",
          body: JSON.stringify({ childId: settings?.childId, childName: childNameDraft.trim() })
        });
        applySettings(response);
      },
      "profile",
      "Child name updated."
    );
  }

  async function saveDailyLimit() {
    const minutes = Number(dailyLimitMinutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
      setError("Daily watch limit must be a whole number from 1 to 1440 minutes.");
      return;
    }

    await runAction(
      async () => {
        const response = await apiRequest<SettingsResponse>("/api/settings/daily-watch-limit", {
          method: "PATCH",
          body: JSON.stringify({
            childId: settings?.childId,
            enabled: dailyEnabled,
            limitMinutes: minutes,
            resetTime: dailyResetTime,
            resetTimezone: getBrowserTimeZone()
          })
        });
        applySettings(response);
      },
      "daily",
      "Daily watch limit updated."
    );
  }

  async function saveTimeLimitEndBehavior(nextBehavior: TimeLimitEndBehavior) {
    if (!settings || settings.timeLimitEndBehavior === nextBehavior) {
      setTimeLimitEndBehavior(nextBehavior);
      return;
    }

    const previousSettings = settings;
    setTimeLimitEndBehavior(nextBehavior);
    setSettings({
      ...settings,
      timeLimitEndBehavior: nextBehavior
    });
    setBusyAction("end-behavior");
    setError(null);

    try {
      const response = await apiRequest<SettingsResponse>("/api/settings/profile", {
        method: "PATCH",
        body: JSON.stringify({ childId: settings.childId, timeLimitEndBehavior: nextBehavior })
      });
      applySettings(response);
    } catch (actionError) {
      setSettings(previousSettings);
      setTimeLimitEndBehavior(previousSettings.timeLimitEndBehavior);
      setError(actionError instanceof Error ? actionError.message : "Unable to save settings.");
    } finally {
      setBusyAction(null);
    }
  }

  async function saveTimeLimitSoundRepeatSeconds() {
    if (!settings) {
      return;
    }

    const seconds = Number(timeLimitSoundRepeatSeconds);
    if (!Number.isInteger(seconds) || seconds < 0 || seconds > 3600) {
      setError("Repeat sound must be a whole number from 0 to 3600 seconds.");
      return;
    }

    const previousSettings = settings;
    setSettings({
      ...settings,
      timeLimitSoundRepeatSeconds: seconds
    });
    setBusyAction("repeat-sound");
    setError(null);

    try {
      const response = await apiRequest<SettingsResponse>("/api/settings/profile", {
        method: "PATCH",
        body: JSON.stringify({ childId: settings.childId, timeLimitSoundRepeatSeconds: seconds })
      });
      applySettings(response);
    } catch (actionError) {
      setSettings(previousSettings);
      setTimeLimitSoundRepeatSeconds(String(previousSettings.timeLimitSoundRepeatSeconds));
      setError(actionError instanceof Error ? actionError.message : "Unable to save settings.");
    } finally {
      setBusyAction(null);
    }
  }

  async function saveEmail() {
    await runAction(
      async () => {
        const response = await apiRequest<SettingsResponse>("/api/settings/email", {
          method: "PATCH",
          body: JSON.stringify({
            currentPassword: emailPassword,
            email: emailDraft.trim()
          })
        });
        applySettings(response);
        setEmailPassword("");
      },
      "email",
      "Email updated."
    );
  }

  async function savePassword() {
    await runAction(
      async () => {
        const response = await apiRequest<SettingsResponse>("/api/settings/password", {
          method: "PATCH",
          body: JSON.stringify({
            currentPassword: currentPasswordForChange,
            password: newPassword
          })
        });
        applySettings(response);
        setCurrentPasswordForChange("");
        setNewPassword("");
      },
      "password",
      "Password updated."
    );
  }

  const theme = settings?.theme ?? "pink";

  return (
    <main className="relative isolate min-h-screen overflow-x-clip px-4 pb-10 pt-[max(env(safe-area-inset-top),1rem)] md:px-6">
      <div aria-hidden="true" className="ambient-glow ambient-grid pointer-events-none absolute inset-0 -z-10 overflow-hidden" />

      <div className="mx-auto grid w-full max-w-5xl gap-6">
        <div className="flex items-center justify-between gap-3">
          <button className="button-secondary" onClick={() => router.push("/")} type="button">
            <ArrowLeft className="size-4" />
            Dashboard
          </button>
        </div>

        {error ? <div className="rounded-3xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

        {isLoading ? (
          <section className="panel grid min-h-48 place-items-center text-center">
            <div>
              <LoaderCircle className="mx-auto size-8 animate-spin text-[var(--color-sun)]" />
              <p className="mt-3 text-sm text-[var(--color-ink-soft)]">Loading settings...</p>
            </div>
          </section>
        ) : null}

        {!isLoading && settings ? (
          <>
            <section className="panel">
              <p className="badge w-fit">Child settings</p>
              <h1 className="mt-4 font-display text-5xl leading-tight text-[var(--color-ink)]">
                {settings.childName}&apos;s Settings
              </h1>
              <p className="mt-3 text-sm text-[var(--color-ink-soft)]">
                Theme, daily limits, and time&apos;s-up behavior only apply to this child profile.
              </p>
            </section>

            <section className="panel">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-sun-deep)]">Theme</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <button
                  className={`rounded-[2rem] border p-5 text-left transition hover:-translate-y-0.5 ${
                    theme === "pink"
                      ? "border-[var(--color-sun)] bg-[color:color-mix(in_oklab,var(--color-sun)_12%,white)] ring-2 ring-[color:color-mix(in_oklab,var(--color-sun)_22%,white)]"
                      : "border-white/70 bg-white/70"
                  }`}
                  onClick={() => void updateTheme("pink")}
                  type="button"
                >
                  <div className="h-24 rounded-[1.5rem] bg-[radial-gradient(circle_at_25%_25%,#ff73b8,transparent_38%),linear-gradient(135deg,#fff5fb,#ffe7f4)]" />
                  <h2 className="mt-4 font-display text-3xl text-[var(--color-ink)]">Pink sparkle</h2>
                </button>
                <button
                  className={`rounded-[2rem] border p-5 text-left transition hover:-translate-y-0.5 ${
                    theme === "blue"
                      ? "border-[var(--color-sun)] bg-[color:color-mix(in_oklab,var(--color-sun)_12%,white)] ring-2 ring-[color:color-mix(in_oklab,var(--color-sun)_22%,white)]"
                      : "border-white/70 bg-white/70"
                  }`}
                  onClick={() => void updateTheme("blue")}
                  type="button"
                >
                  <div className="h-24 rounded-[1.5rem] bg-[radial-gradient(circle_at_25%_25%,#55b8ff,transparent_38%),linear-gradient(135deg,#f2fbff,#dff2ff)]" />
                  <h2 className="mt-4 font-display text-3xl text-[var(--color-ink)]">Blue rocket</h2>
                </button>
              </div>
            </section>

            <section className="panel">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-sun-deep)]">Daily watch limit</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
                <label className="flex items-center gap-3 rounded-[1.4rem] border border-white/70 bg-white/70 px-4 py-3 text-sm font-semibold text-[var(--color-ink)]">
                  <input
                    checked={dailyEnabled}
                    className="size-5 accent-[var(--color-teal-deep)]"
                    onChange={(event) => setDailyEnabled(event.target.checked)}
                    type="checkbox"
                  />
                  Enable daily watch limit
                </label>
                <div className="rounded-[1.4rem] border border-white/70 bg-white/70 px-4 py-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-[var(--color-ink-soft)]">Time left today</p>
                  <p
                    className={`mt-1 text-xl font-semibold ${
                      settings.dailyWatch.remainingSeconds < 0
                        ? "text-[var(--color-danger)]"
                        : "text-[var(--color-ink)]"
                    }`}
                  >
                    {formatDuration(settings.dailyWatch.remainingSeconds)}
                  </p>
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="grid gap-2">
                  <span className="text-sm font-medium text-[var(--color-ink)]">Max minutes per day</span>
                  <input
                    className="field"
                    inputMode="numeric"
                    min={1}
                    onChange={(event) => setDailyLimitMinutes(event.target.value.replace(/\D/g, "").slice(0, 4))}
                    type="number"
                    value={dailyLimitMinutes}
                  />
                </label>
                <label className="grid gap-2">
                  <span className="text-sm font-medium text-[var(--color-ink)]">Daily reset time</span>
                  <input
                    className="field"
                    onChange={(event) => setDailyResetTime(event.target.value)}
                    type="time"
                    value={dailyResetTime}
                  />
                </label>
              </div>
              <p className="mt-3 text-xs text-[var(--color-ink-soft)]">
                Reset timezone: {settings.dailyWatch.resetTimezone}. Saving uses this device&apos;s timezone.
              </p>
              <button className="button-primary mt-5" disabled={busyAction === "daily"} onClick={() => void saveDailyLimit()} type="button">
                {busyAction === "daily" ? <LoaderCircle className="size-4 animate-spin" /> : null}
                Save daily limit
              </button>
            </section>

            <section className="panel">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-sun-deep)]">When time is done</p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {[
                  {
                    checked: timeLimitBehaviorHasSound(timeLimitEndBehavior),
                    label: "Play sound",
                    nextBehavior: (checked: boolean) =>
                      timeLimitBehaviorFromOptions(checked, timeLimitBehaviorShowsScreen(timeLimitEndBehavior))
                  },
                  {
                    checked: timeLimitBehaviorShowsScreen(timeLimitEndBehavior),
                    label: "Show Time's Up screen",
                    nextBehavior: (checked: boolean) =>
                      timeLimitBehaviorFromOptions(timeLimitBehaviorHasSound(timeLimitEndBehavior), checked)
                  }
                ].map((option) => (
                  <button
                    className={`rounded-[1.5rem] border px-4 py-4 text-left font-semibold transition hover:-translate-y-0.5 ${
                      option.checked
                        ? "border-[var(--color-sun)] bg-[color:color-mix(in_oklab,var(--color-sun)_12%,white)] ring-2 ring-[color:color-mix(in_oklab,var(--color-sun)_22%,white)]"
                        : "border-white/70 bg-white/70 text-[var(--color-ink)]"
                    }`}
                    disabled={busyAction === "end-behavior"}
                    key={option.label}
                    onClick={() => void saveTimeLimitEndBehavior(option.nextBehavior(!option.checked))}
                    type="button"
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              {timeLimitBehaviorHasSound(timeLimitEndBehavior) ? (
                <div className="mt-5 grid gap-4 rounded-[1.5rem] border border-white/70 bg-white/70 p-4 sm:grid-cols-[1fr_auto] sm:items-end">
                  <label className="grid gap-2">
                    <span className="text-sm font-medium text-[var(--color-ink)]">Repeat sound every seconds</span>
                    <input
                      className="field"
                      inputMode="numeric"
                      min={0}
                      onChange={(event) => setTimeLimitSoundRepeatSeconds(event.target.value.replace(/\D/g, "").slice(0, 4))}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void saveTimeLimitSoundRepeatSeconds();
                        }
                      }}
                      type="number"
                      value={timeLimitSoundRepeatSeconds}
                    />
                  </label>
                  <button
                    className="button-primary"
                    disabled={busyAction === "repeat-sound"}
                    onClick={() => void saveTimeLimitSoundRepeatSeconds()}
                    type="button"
                  >
                    {busyAction === "repeat-sound" ? <LoaderCircle className="size-4 animate-spin" /> : null}
                    Save repeat
                  </button>
                </div>
              ) : null}
            </section>

            <section className="panel">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-sun-deep)]">Child profile</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
                <label className="grid gap-2">
                  <span className="text-sm font-medium text-[var(--color-ink)]">Child&apos;s name</span>
                  <input className="field" onChange={(event) => setChildNameDraft(event.target.value)} value={childNameDraft} />
                </label>
                <button
                  className="button-primary"
                  disabled={busyAction === "profile" || childNameDraft.trim().length < 2}
                  onClick={() => void saveProfile()}
                  type="button"
                >
                  {busyAction === "profile" ? <LoaderCircle className="size-4 animate-spin" /> : null}
                  Save name
                </button>
              </div>
            </section>

            <section className="panel">
              <p className="badge w-fit">Family account</p>
              <h2 className="mt-4 font-display text-4xl text-[var(--color-ink)]">Login email</h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="grid gap-2">
                  <span className="text-sm font-medium text-[var(--color-ink)]">New email</span>
                  <input className="field" onChange={(event) => setEmailDraft(event.target.value)} type="email" value={emailDraft} />
                </label>
                <label className="grid gap-2">
                  <span className="text-sm font-medium text-[var(--color-ink)]">Current password</span>
                  <input
                    className="field"
                    onChange={(event) => setEmailPassword(event.target.value)}
                    type="password"
                    value={emailPassword}
                  />
                </label>
              </div>
              <button
                className="button-primary mt-5"
                disabled={busyAction === "email" || emailDraft.trim().length === 0 || emailPassword.length === 0}
                onClick={() => void saveEmail()}
                type="button"
              >
                {busyAction === "email" ? <LoaderCircle className="size-4 animate-spin" /> : null}
                Save email
              </button>
            </section>

            <section className="panel">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-sun-deep)]">Family account password</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="grid gap-2">
                  <span className="text-sm font-medium text-[var(--color-ink)]">Current password</span>
                  <input
                    className="field"
                    onChange={(event) => setCurrentPasswordForChange(event.target.value)}
                    type="password"
                    value={currentPasswordForChange}
                  />
                </label>
                <label className="grid gap-2">
                  <span className="text-sm font-medium text-[var(--color-ink)]">New password</span>
                  <input className="field" onChange={(event) => setNewPassword(event.target.value)} type="password" value={newPassword} />
                </label>
              </div>
              <button
                className="button-primary mt-5"
                disabled={busyAction === "password" || currentPasswordForChange.length === 0 || newPassword.length < 8}
                onClick={() => void savePassword()}
                type="button"
              >
                {busyAction === "password" ? <LoaderCircle className="size-4 animate-spin" /> : null}
                Save password
              </button>
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}
