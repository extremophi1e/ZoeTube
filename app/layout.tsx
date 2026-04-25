import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";

import "./globals.css";
import { PwaRegistrar } from "@/features/pwa/pwa-registrar";
import { getAppThemeColor } from "@/lib/app-theme";
import { readLoadingShellHintFromCookie } from "@/lib/loading-shell-hint";

export const metadata: Metadata = {
  title: "ZoeTube",
  description: "A parent-controlled YouTube playlist app for child-safe playback."
};

export async function generateViewport(): Promise<Viewport> {
  const cookieStore = await cookies();
  const loadingHint = readLoadingShellHintFromCookie(
    cookieStore
      .getAll()
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join("; ")
  );

  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: getAppThemeColor(loadingHint?.theme ?? "pink")
  };
}

function buildViewportHeightBootstrapScript() {
  return `(function(){var doc=document.documentElement;var set=function(){var viewport=window.visualViewport;var height=(viewport&&viewport.height)||window.innerHeight;if(height){doc.style.setProperty('--zoetube-viewport-height',height+'px');}};set();window.addEventListener('resize',set,{passive:true});window.addEventListener('orientationchange',set,{passive:true});if(window.visualViewport){window.visualViewport.addEventListener('resize',set,{passive:true});window.visualViewport.addEventListener('scroll',set,{passive:true});}})();`;
}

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
      <head>
        <script dangerouslySetInnerHTML={{ __html: buildViewportHeightBootstrapScript() }} />
      </head>
      <body>
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}
