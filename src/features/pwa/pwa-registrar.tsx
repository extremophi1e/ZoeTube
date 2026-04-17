"use client";

import { useEffect } from "react";

export function PwaRegistrar() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      return;
    }

    const shouldEnablePwa =
      process.env.NODE_ENV === "production" &&
      window.location.protocol === "https:" &&
      window.location.hostname !== "localhost" &&
      window.location.hostname !== "127.0.0.1";

    if (!shouldEnablePwa) {
      void Promise.all([
        navigator.serviceWorker.getRegistrations().then((registrations) =>
          Promise.all(registrations.map((registration) => registration.unregister()))
        ),
        "caches" in window
          ? caches.keys().then((keys) =>
              Promise.all(
                keys
                  .filter((key) => key.startsWith("zoetube-"))
                  .map((key) => caches.delete(key))
              )
            )
          : Promise.resolve()
      ]);
      return;
    }

    void navigator.serviceWorker.register("/sw.js");
  }, []);

  return null;
}
