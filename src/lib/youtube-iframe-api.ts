"use client";

let apiPromise: Promise<void> | null = null;

export function buildYoutubeEmbedUrl(videoId: string, playerVars: Record<string, string | number>) {
  const params = new URLSearchParams({
    ...Object.fromEntries(Object.entries(playerVars).map(([key, value]) => [key, String(value)])),
    enablejsapi: "1"
  });

  if (typeof window !== "undefined") {
    params.set("origin", window.location.origin);
  }

  return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
}

export function loadYoutubeIframeApi() {
  if (apiPromise) {
    return apiPromise;
  }

  apiPromise = new Promise((resolve) => {
    if (window.YT?.Player) {
      resolve();
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      document.head.append(script);
    }

    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previousReady?.();
      resolve();
    };
  });

  return apiPromise;
}
