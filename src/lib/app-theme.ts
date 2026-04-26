import type { ThemePreference } from "@/lib/contracts/zoetube";

const THEME_COLORS: Record<ThemePreference, string> = {
  blue: "#58b8ff",
  pink: "#ff73b8"
};

const THEME_SHELL_COLORS: Record<ThemePreference, string> = {
  blue: "#f3fbff",
  pink: "#fff5fb"
};

export function getAppThemeColor(theme: ThemePreference) {
  return THEME_COLORS[theme];
}

export function getAppThemeShellColor(theme: ThemePreference) {
  return THEME_SHELL_COLORS[theme];
}

export function applyAppTheme(theme: ThemePreference) {
  if (typeof document === "undefined") {
    return;
  }

  document.documentElement.dataset.theme = theme;

  let themeColorMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!themeColorMeta) {
    themeColorMeta = document.createElement("meta");
    themeColorMeta.name = "theme-color";
    document.head.appendChild(themeColorMeta);
  }

  themeColorMeta.content = getAppThemeColor(theme);
}
