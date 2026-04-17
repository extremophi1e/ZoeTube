import type { Metadata, Viewport } from "next";

import "./globals.css";
import { PwaRegistrar } from "@/features/pwa/pwa-registrar";

export const metadata: Metadata = {
  title: "ZoeTube",
  description: "A parent-controlled YouTube playlist app for child-safe playback."
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ff7a18"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}
