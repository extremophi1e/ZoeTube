import type { ThemePreference } from "@/lib/contracts/zoetube";

export const LOADING_SHELL_HINT_STORAGE_KEY = "zoetube-loading-shell-hint";
export const LOADING_SHELL_HINT_COOKIE_KEY = "zoetube-loading-shell-hint";

export type LoadingShellHint = {
  hasChildSelector: boolean;
  mode: "auth" | "dashboard";
  theme: ThemePreference;
};

function normalizeLoadingShellHint(value: unknown): LoadingShellHint | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const candidate = value as Partial<LoadingShellHint>;

  if ((candidate.mode !== "auth" && candidate.mode !== "dashboard") || (candidate.theme !== "pink" && candidate.theme !== "blue")) {
    return null;
  }

  return {
    hasChildSelector: Boolean(candidate.hasChildSelector),
    mode: candidate.mode,
    theme: candidate.theme
  };
}

export function readLoadingShellHint(): LoadingShellHint | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    if (typeof window.localStorage !== "undefined") {
      const raw = window.localStorage.getItem(LOADING_SHELL_HINT_STORAGE_KEY);
      if (raw) {
        const parsed = normalizeLoadingShellHint(JSON.parse(raw));
        if (parsed) {
          return parsed;
        }
      }
    }
  } catch {
    // Fall through to the cookie path.
  }

  return readLoadingShellHintFromCookie(document.cookie);
}

export function readLoadingShellHintFromCookie(cookieHeader: string | null | undefined) {
  if (!cookieHeader) {
    return null;
  }

  const segments = cookieHeader.split(";");
  for (const segment of segments) {
    const trimmed = segment.trim();
    if (!trimmed.startsWith(`${LOADING_SHELL_HINT_COOKIE_KEY}=`)) {
      continue;
    }

    const rawValue = trimmed.slice(LOADING_SHELL_HINT_COOKIE_KEY.length + 1);
    if (!rawValue) {
      return null;
    }

    try {
      return normalizeLoadingShellHint(JSON.parse(decodeURIComponent(rawValue)));
    } catch {
      return null;
    }
  }

  return null;
}

export function serializeLoadingShellHintCookie(hint: LoadingShellHint) {
  return `${LOADING_SHELL_HINT_COOKIE_KEY}=${encodeURIComponent(JSON.stringify(hint))}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

export function writeLoadingShellHint(hint: LoadingShellHint) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    if (typeof window.localStorage !== "undefined") {
      window.localStorage.setItem(LOADING_SHELL_HINT_STORAGE_KEY, JSON.stringify(hint));
    }
  } catch {
    // Ignore storage failures and fall back to the cookie-backed loading shell.
  }

  try {
    document.cookie = serializeLoadingShellHintCookie(hint);
  } catch {
    // Ignore cookie failures and fall back to the default loading shell.
  }
}

export function writeLoadingShellThemeHint(theme: ThemePreference) {
  const current = readLoadingShellHint();
  writeLoadingShellHint({
    hasChildSelector: current?.hasChildSelector ?? false,
    mode: current?.mode ?? "dashboard",
    theme
  });
}
