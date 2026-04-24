"use client";

import { useEffect, useRef, useState } from "react";

import { buildYoutubeEmbedUrl, loadYoutubeIframeApi } from "@/lib/youtube-iframe-api";

type YoutubePreviewLightboxProps = {
  title: string;
  videoId: string;
  onClose: () => void;
};

export function YoutubePreviewLightbox({ title, videoId, onClose }: YoutubePreviewLightboxProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const playerRef = useRef<any>(null);
  const [isReady, setIsReady] = useState(false);
  const iframeSrc = buildYoutubeEmbedUrl(videoId, {
    autoplay: 1,
    controls: 1,
    fs: 1,
    iv_load_policy: 3,
    playsinline: 1,
    rel: 0
  });

  useEffect(() => {
    let cancelled = false;

    void loadYoutubeIframeApi().then(() => {
      if (cancelled || !iframeRef.current) {
        return;
      }

      const YouTube = window.YT!;

      if (!playerRef.current) {
        playerRef.current = new YouTube.Player(iframeRef.current, {
          playerVars: {
            controls: 1,
            enablejsapi: 1,
            fs: 1,
            iv_load_policy: 3,
            origin: window.location.origin,
            playsinline: 1,
            rel: 0
          },
          events: {
            onReady: (event: any) => {
              setIsReady(true);
              event.target.unMute?.();
              event.target.playVideo?.();
            }
          }
        });
      } else {
        playerRef.current.unMute?.();
        playerRef.current.loadVideoById(videoId);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [videoId]);

  useEffect(() => {
    return () => {
      playerRef.current?.destroy?.();
      playerRef.current = null;
    };
  }, []);

  return (
    <div
      className="fixed left-0 top-0 z-50 grid h-[var(--zoetube-viewport-height)] w-screen place-items-center overflow-y-auto bg-black/80 p-4"
      onClick={onClose}
    >
      <div
        className="relative my-auto w-full max-w-5xl overflow-hidden rounded-[2rem] bg-black shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          aria-label="Close preview"
          className="absolute right-4 top-4 z-10 rounded-full bg-black/65 px-3 py-2 text-sm font-semibold text-white transition hover:bg-black/80"
          onClick={onClose}
          type="button"
        >
          X
        </button>
        <div className="aspect-video w-full bg-black">
          {!isReady ? (
            <div className="grid h-full w-full place-items-center text-sm text-white/70">Loading preview...</div>
          ) : null}
          <iframe
            aria-label={`Preview player for ${title}`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className={`h-full w-full border-0 ${isReady ? "" : "absolute inset-0 opacity-0"}`}
            ref={iframeRef}
            referrerPolicy="strict-origin-when-cross-origin"
            src={iframeSrc}
            title={title}
          />
        </div>
      </div>
    </div>
  );
}
