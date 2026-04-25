"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { startTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, LoaderCircle, Plus, Trash2 } from "lucide-react";

import {
  CHILD_AVATAR_OUTPUT_MIME_TYPE,
  CHILD_AVATAR_SOURCE_LIMIT_BYTES,
  CHILD_AVATAR_SOURCE_MIME_TYPES,
  isSupportedChildAvatarSourceType
} from "@/lib/child-avatar";
import { applyAppTheme } from "@/lib/app-theme";
import { apiRequest } from "@/lib/client-api";
import type { Child, SettingsResponse, ThemePreference, TimeLimitEndBehavior } from "@/lib/contracts/zoetube";
import { writeLoadingShellThemeHint } from "@/lib/loading-shell-hint";
import { ChildAvatar } from "@/features/children/child-avatar";
import { ChildAvatarCropDialog } from "@/features/settings/child-avatar-crop-dialog";

type BusyAction =
  | "avatar"
  | "create-child"
  | "daily"
  | "delete-child"
  | "email"
  | "end-behavior"
  | "passcode"
  | "password"
  | "profile"
  | "repeat-sound"
  | "theme"
  | null;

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

function buildSettingsRequestUrl(timeZone: string, childId?: string | null) {
  const searchParams = new URLSearchParams({
    timezone: timeZone
  });

  if (childId) {
    searchParams.set("childId", childId);
  }

  return `/api/settings?${searchParams.toString()}`;
}

export function SettingsScreen() {
  const router = useRouter();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const optimisticAvatarUrlRef = useRef<string | null>(null);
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
  const [currentPasscode, setCurrentPasscode] = useState("");
  const [newPasscode, setNewPasscode] = useState("");
  const [confirmPasscode, setConfirmPasscode] = useState("");
  const [createChildOpen, setCreateChildOpen] = useState(false);
  const [deleteProfileOpen, setDeleteProfileOpen] = useState(false);
  const [newChildNames, setNewChildNames] = useState("");
  const [avatarSourceFile, setAvatarSourceFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<BusyAction>(null);

  const clearOptimisticAvatarUrl = useCallback(() => {
    if (optimisticAvatarUrlRef.current) {
      URL.revokeObjectURL(optimisticAvatarUrlRef.current);
      optimisticAvatarUrlRef.current = null;
    }
  }, []);

  const applySettings = useCallback((nextSettings: SettingsResponse) => {
    clearOptimisticAvatarUrl();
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
    applyAppTheme(nextSettings.theme);
    writeLoadingShellThemeHint(nextSettings.theme);
  }, [clearOptimisticAvatarUrl]);

  const loadSettings = useCallback(
    async (childId?: string | null) => {
      const timeZone = getBrowserTimeZone();
      const data = await apiRequest<SettingsResponse>(buildSettingsRequestUrl(timeZone, childId));
      applySettings(data);
      return data;
    },
    [applySettings]
  );

  useEffect(() => {
    let cancelled = false;

    async function loadInitialSettings() {
      try {
        await loadSettings();
        if (!cancelled) {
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

    void loadInitialSettings();

    return () => {
      cancelled = true;
    };
  }, [applySettings, loadSettings]);

  useEffect(() => () => clearOptimisticAvatarUrl(), [clearOptimisticAvatarUrl]);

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
    applyAppTheme(theme);
    writeLoadingShellThemeHint(theme);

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
      applyAppTheme(previousSettings.theme);
      writeLoadingShellThemeHint(previousSettings.theme);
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

  async function savePasscode() {
    if (newPasscode !== confirmPasscode) {
      setError("New passcode and confirmation must match.");
      return;
    }

    await runAction(
      async () => {
        const response = await apiRequest<SettingsResponse>("/api/settings/passcode", {
          method: "PATCH",
          body: JSON.stringify({
            currentPasscode,
            passcode: newPasscode
          })
        });
        applySettings(response);
        setCurrentPasscode("");
        setNewPasscode("");
        setConfirmPasscode("");
      },
      "passcode",
      "Passcode updated."
    );
  }

  async function createChildAction() {
    const names = newChildNames.trim();
    if (names.length < 2) {
      return;
    }

    setBusyAction("create-child");
    setError(null);
    setNotice(null);

    try {
      const response = await apiRequest<{ children: Child[] }>("/api/children", {
        method: "POST",
        body: JSON.stringify({ names })
      });
      const createdChild = response.children[0];

      if (createdChild) {
        await apiRequest(`/api/children/${createdChild.id}/select`, {
          method: "POST"
        });
        await loadSettings(createdChild.id);
      } else {
        await loadSettings();
      }

      startTransition(() => {
        setCreateChildOpen(false);
        setNewChildNames("");
      });
      setNotice("Child profile added.");
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Unable to create child profile.");
    } finally {
      setBusyAction(null);
    }
  }

  function handleAvatarFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";

    if (!file) {
      return;
    }

    setError(null);
    setNotice(null);

    if (!isSupportedChildAvatarSourceType(file.type)) {
      setError("Choose a PNG, JPG, or WebP image.");
      return;
    }

    if (file.size > CHILD_AVATAR_SOURCE_LIMIT_BYTES) {
      setError("Avatar images must be 2MB or smaller.");
      return;
    }

    setAvatarSourceFile(file);
  }

  async function saveAvatar(blob: Blob) {
    if (!settings) {
      return;
    }

    const previousSettings = settings;
    const optimisticAvatarUrl = URL.createObjectURL(blob);
    clearOptimisticAvatarUrl();
    optimisticAvatarUrlRef.current = optimisticAvatarUrl;
    setSettings({
      ...settings,
      avatarUrl: optimisticAvatarUrl
    });
    setBusyAction("avatar");
    setError(null);
    setNotice(null);

    try {
      const formData = new FormData();
      formData.set("avatar", new File([blob], "avatar.webp", { type: CHILD_AVATAR_OUTPUT_MIME_TYPE }));
      const response = await apiRequest<SettingsResponse>(`/api/children/${settings.childId}/avatar`, {
        method: "POST",
        body: formData
      });
      applySettings(response);
      setAvatarSourceFile(null);
      setNotice("Avatar updated.");
    } catch (actionError) {
      clearOptimisticAvatarUrl();
      setSettings(previousSettings);
      setError(actionError instanceof Error ? actionError.message : "Unable to save settings.");
    } finally {
      setBusyAction(null);
    }
  }

  async function deleteProfileAction() {
    if (!settings) {
      return;
    }

    setBusyAction("delete-child");
    setError(null);
    setNotice(null);

    try {
      await apiRequest(`/api/children/${settings.childId}`, {
        method: "DELETE"
      });
      router.push("/");
      router.refresh();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Unable to delete this child profile.");
    } finally {
      setBusyAction(null);
    }
  }

  const theme = settings?.theme ?? "pink";

  return (
    <main className="relative isolate min-h-[var(--zoetube-viewport-height)] overflow-x-clip px-4 pb-10 pt-[max(env(safe-area-inset-top),1rem)] md:px-6">
      <div aria-hidden="true" className="ambient-glow ambient-grid pointer-events-none absolute inset-0 -z-10 overflow-hidden" />

      <div className="mx-auto grid w-full max-w-5xl gap-6">
        <div className="flex items-center justify-between gap-3">
          <button className="button-secondary" onClick={() => router.push("/")} type="button">
            <ArrowLeft className="size-4" />
            Dashboard
          </button>
        </div>

        {error ? <div className="rounded-3xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
        {notice ? (
          <div className="rounded-3xl border border-[var(--color-teal)]/25 bg-[color:color-mix(in_oklab,var(--color-teal)_12%,white)] px-4 py-3 text-sm text-[var(--color-ink)]">
            {notice}
          </div>
        ) : null}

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
            <div className="mt-4 flex items-center gap-4">
              <ChildAvatar
                avatarUrl={settings.avatarUrl}
                className="size-14 shrink-0 sm:size-16"
                fallbackClassName="text-3xl sm:text-4xl"
                name={settings.childName}
              />
              <h1 className="font-display text-5xl leading-tight text-[var(--color-ink)]">
                {settings.childName}&apos;s Settings
              </h1>
            </div>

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
              <div className="mt-5 grid gap-6 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start">
                <div className="rounded-[1.8rem] border border-white/70 bg-white/70 p-4 text-center">
                  <ChildAvatar
                    avatarUrl={settings.avatarUrl}
                    className="mx-auto size-28 sm:size-32"
                    fallbackClassName="text-5xl"
                    name={settings.childName}
                  />
                  <input
                    accept={CHILD_AVATAR_SOURCE_MIME_TYPES.join(",")}
                    className="hidden"
                    onChange={handleAvatarFileChange}
                    ref={avatarInputRef}
                    type="file"
                  />
                  <button
                    className="button-secondary mt-4"
                    disabled={busyAction === "avatar"}
                    onClick={() => avatarInputRef.current?.click()}
                    type="button"
                  >
                    {busyAction === "avatar" ? <LoaderCircle className="size-4 animate-spin" /> : null}
                    {settings.avatarUrl ? "Change avatar" : "Upload avatar"}
                  </button>
                  <p className="mt-3 text-xs text-[var(--color-ink-soft)]">PNG, JPG, or WebP up to 2MB</p>
                </div>

                <div className="grid gap-4">
                  <label className="grid gap-2">
                    <span className="text-sm font-medium text-[var(--color-ink)]">Child&apos;s name</span>
                    <input className="field" onChange={(event) => setChildNameDraft(event.target.value)} value={childNameDraft} />
                  </label>

                  <div className="flex flex-wrap gap-3">
                    <button
                      className="button-primary"
                      disabled={busyAction === "profile" || childNameDraft.trim().length < 2}
                      onClick={() => void saveProfile()}
                      type="button"
                    >
                      {busyAction === "profile" ? <LoaderCircle className="size-4 animate-spin" /> : null}
                      Save name
                    </button>
                    <button
                      className="button-secondary"
                      disabled={busyAction === "create-child"}
                      onClick={() => {
                        setError(null);
                        setNotice(null);
                        setNewChildNames("");
                        setCreateChildOpen(true);
                      }}
                      type="button"
                    >
                      {busyAction === "create-child" ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
                      Child
                    </button>
                    <button
                      className="button-secondary text-red-700"
                      disabled={busyAction === "delete-child"}
                      onClick={() => setDeleteProfileOpen(true)}
                      type="button"
                    >
                      {busyAction === "delete-child" ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                      Delete profile
                    </button>
                  </div>
                </div>
              </div>
            </section>

            <section className="panel">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-sun-deep)]">Family account email</p>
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

            <section className="panel">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--color-sun-deep)]">Family account passcode</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <label className="grid gap-2">
                  <span className="text-sm font-medium text-[var(--color-ink)]">Current passcode</span>
                  <input
                    className="field text-center tracking-[0.35em]"
                    inputMode="numeric"
                    maxLength={4}
                    onChange={(event) => setCurrentPasscode(event.target.value.replace(/\D/g, "").slice(0, 4))}
                    type="password"
                    value={currentPasscode}
                  />
                </label>
                <label className="grid gap-2">
                  <span className="text-sm font-medium text-[var(--color-ink)]">New passcode</span>
                  <input
                    className="field text-center tracking-[0.35em]"
                    inputMode="numeric"
                    maxLength={4}
                    onChange={(event) => setNewPasscode(event.target.value.replace(/\D/g, "").slice(0, 4))}
                    type="password"
                    value={newPasscode}
                  />
                </label>
                <label className="grid gap-2">
                  <span className="text-sm font-medium text-[var(--color-ink)]">Confirm passcode</span>
                  <input
                    className="field text-center tracking-[0.35em]"
                    inputMode="numeric"
                    maxLength={4}
                    onChange={(event) => setConfirmPasscode(event.target.value.replace(/\D/g, "").slice(0, 4))}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void savePasscode();
                      }
                    }}
                    type="password"
                    value={confirmPasscode}
                  />
                </label>
              </div>
              <button
                className="button-primary mt-5"
                disabled={
                  busyAction === "passcode" ||
                  currentPasscode.length !== 4 ||
                  newPasscode.length !== 4 ||
                  confirmPasscode.length !== 4
                }
                onClick={() => void savePasscode()}
                type="button"
              >
                {busyAction === "passcode" ? <LoaderCircle className="size-4 animate-spin" /> : null}
                Save passcode
              </button>
            </section>
          </>
        ) : null}
      </div>

      {createChildOpen ? (
        <div
          className="fixed left-0 top-0 z-50 grid h-[var(--zoetube-viewport-height)] w-screen place-items-center overflow-y-auto bg-[color:color-mix(in_oklab,var(--color-ink)_65%,black)]/60 p-5 backdrop-blur-sm"
          onClick={() => setCreateChildOpen(false)}
        >
          <div className="panel my-auto w-full max-w-md max-h-[calc(var(--zoetube-viewport-height)-2.5rem)] overflow-y-auto" onClick={(event) => event.stopPropagation()}>
            <h2 className="font-display text-4xl text-[var(--color-ink)]">Add child profiles</h2>
            <p className="mt-3 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
              Enter one child name, or separate multiple names with commas.
            </p>

            <input
              autoFocus
              className="field mt-6"
              onChange={(event) => setNewChildNames(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && busyAction !== "create-child" && newChildNames.trim().length >= 2) {
                  event.preventDefault();
                  void createChildAction();
                }
              }}
              placeholder="Zoe, Leo"
              value={newChildNames}
            />

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                className="button-primary"
                disabled={busyAction === "create-child" || newChildNames.trim().length < 2}
                onClick={() => void createChildAction()}
                type="button"
              >
                {busyAction === "create-child" ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
                Add child
              </button>
              <button className="button-secondary" onClick={() => setCreateChildOpen(false)} type="button">
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {deleteProfileOpen && settings ? (
        <div
          className="fixed left-0 top-0 z-50 grid h-[var(--zoetube-viewport-height)] w-screen place-items-center overflow-y-auto bg-[color:color-mix(in_oklab,var(--color-ink)_65%,black)]/60 p-5 backdrop-blur-sm"
          onClick={() => setDeleteProfileOpen(false)}
        >
          <div className="panel my-auto w-full max-w-md max-h-[calc(var(--zoetube-viewport-height)-2.5rem)] overflow-y-auto" onClick={(event) => event.stopPropagation()}>
            <h2 className="font-display text-4xl text-[var(--color-ink)]">Delete &quot;{settings.childName}&quot;?</h2>
            <p className="mt-3 text-sm text-[color:color-mix(in_oklab,var(--color-ink)_72%,white)]">
              This removes the child profile, playlists, watch stats, playback history, and settings for this child. This cannot be undone.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                className="button-secondary text-red-700"
                onClick={() => {
                  setDeleteProfileOpen(false);
                  void deleteProfileAction();
                }}
                type="button"
              >
                <Trash2 className="size-4" />
                Delete profile
              </button>
              <button className="button-secondary" onClick={() => setDeleteProfileOpen(false)} type="button">
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {avatarSourceFile && settings ? (
        <ChildAvatarCropDialog
          file={avatarSourceFile}
          isSaving={busyAction === "avatar"}
          key={`${settings.childId}-${avatarSourceFile.name}-${avatarSourceFile.lastModified}`}
          onCancel={() => {
            if (busyAction !== "avatar") {
              setAvatarSourceFile(null);
            }
          }}
          onSave={saveAvatar}
        />
      ) : null}
    </main>
  );
}
