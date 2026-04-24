import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";

import "./globals.css";
import { PwaRegistrar } from "@/features/pwa/pwa-registrar";
import { readLoadingShellHintFromCookie } from "@/lib/loading-shell-hint";

export const metadata: Metadata = {
  title: "ZoeTube",
  description: "A parent-controlled YouTube playlist app for child-safe playback."
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ff73b8"
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const loadingHint = readLoadingShellHintFromCookie(
    cookieStore
      .getAll()
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join("; ")
  );

  return (
    <html
      data-loading-shell-child-selector={loadingHint?.hasChildSelector ? "show" : undefined}
      data-loading-shell-mode={loadingHint?.mode}
      data-theme={loadingHint?.theme}
      lang="en"
      suppressHydrationWarning
    >
      <head />
      <body>
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}
