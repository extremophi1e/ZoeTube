"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

import type { PlaylistVideo } from "@/lib/contracts/zoetube";
import { normalizeYoutubeThumbnailUrl } from "@/lib/utils";

type PlaylistCarouselProps = {
  open: boolean;
  videos: PlaylistVideo[];
  currentIndex: number;
  onSelect: (index: number) => void | Promise<void>;
  onClose: () => void;
};

export function PlaylistCarousel({ open, videos, currentIndex, onSelect, onClose }: PlaylistCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || !scrollerRef.current) {
      return;
    }

    const activeThumbnail = scrollerRef.current.querySelector<HTMLElement>(`[data-index="${currentIndex}"]`);
    if (typeof activeThumbnail?.scrollIntoView === "function") {
      activeThumbnail.scrollIntoView({
        behavior: "instant",
        block: "nearest",
        inline: "center"
      });
    }
  }, [currentIndex, open]);

  if (!open) {
    return null;
  }

  return (
    <div
      aria-label="Playlist browser overlay"
      className="fixed left-0 top-0 z-40 h-[var(--zoetube-viewport-height)] w-screen bg-[color:color-mix(in_oklab,var(--color-ink)_68%,black)]/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div className="relative flex h-full flex-col justify-center overflow-hidden px-4">
        <button
          aria-label="Close playlist browser"
          className="absolute right-5 top-5 inline-flex size-11 items-center justify-center rounded-full border border-white/16 bg-black/35 text-white backdrop-blur-md transition hover:bg-black/50"
          onClick={(event) => {
            event.stopPropagation();
            onClose();
          }}
          type="button"
        >
          <X className="size-5" />
        </button>

        <div
          className="overflow-x-auto overscroll-x-contain px-2 py-6 touch-pan-x"
          ref={scrollerRef}
        >
          <div className="mx-auto flex w-max min-w-full items-center gap-4">
            {videos.map((video, index) => (
              <button
                aria-label={index === currentIndex ? `Current video: ${video.title}` : `Play ${video.title}`}
                className={`shrink-0 overflow-hidden rounded-[1.5rem] border-2 bg-black shadow-2xl transition ${
                  index === currentIndex ? "border-[#ff5fa2]" : "border-white/18"
                }`}
                data-index={index}
                key={video.id}
                onClick={(event) => {
                  event.stopPropagation();
                  void onSelect(index);
                }}
                type="button"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  alt=""
                  className="block h-auto w-[min(74vw,32rem)] object-cover md:w-[29rem]"
                  src={normalizeYoutubeThumbnailUrl(video.thumbnailUrl)}
                />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
