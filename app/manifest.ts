import type { MetadataRoute } from "next";
import { cookies } from "next/headers";

import { getAppThemeColor, getAppThemeShellColor } from "@/lib/app-theme";
import { readLoadingShellHintFromCookie } from "@/lib/loading-shell-hint";

export const dynamic = "force-dynamic";

async function readSavedTheme() {
  const cookieStore = await cookies();
  const loadingHint = readLoadingShellHintFromCookie(
    cookieStore
      .getAll()
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join("; ")
  );

  return loadingHint?.theme ?? "pink";
}

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const theme = await readSavedTheme();

  return {
    name: "ZoeTube",
    short_name: "ZoeTube",
    description: "Parent-controlled YouTube playlists for kids.",
    start_url: "/",
    display: "standalone",
    orientation: "any",
    background_color: getAppThemeShellColor(theme),
    theme_color: getAppThemeColor(theme),
    icons: [
      {
        src: "/icon?size=192",
        sizes: "192x192",
        type: "image/png"
      },
      {
        src: "/icon?size=512",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable"
      }
    ]
  };
}
