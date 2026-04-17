"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { ChevronUp, Pause, Play, SkipBack, SkipForward, Volume2, X } from "lucide-react";

import { clamp, formatDuration } from "@/lib/utils";

type YoutubePlayerProps = {
  videoId: string;
  title: string;
  currentIndex: number;
  totalVideos: number;
  onNext: () => void | Promise<void>;
  onPrevious: () => void | Promise<void>;
  onEnded: () => void | Promise<void>;
  onOpenQueue: () => void;
  onExit: () => void;
};

let apiPromise: Promise<void> | null = null;

function loadYoutubeApi() {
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

    window.onYouTubeIframeAPIReady = () => resolve();
  });

  return apiPromise;
}

export function YoutubePlayer({
  videoId,
  title,
  currentIndex,
  totalVideos,
  onNext,
  onPrevious,
  onEnded,
  onOpenQueue,
  onExit
}: YoutubePlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<any>(null);
  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(80);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [touchStartY, setTouchStartY] = useState<number | null>(null);
  const hideControlsTimeoutRef = useRef<number | null>(null);
  const isPlayingRef = useRef(true);
  const handleEnded = useEffectEvent(() => {
    void onEnded();
  });

  const clearHideControlsTimer = useCallback(() => {
    if (hideControlsTimeoutRef.current !== null) {
      window.clearTimeout(hideControlsTimeoutRef.current);
      hideControlsTimeoutRef.current = null;
    }
  }, []);

  const showControls = useCallback(() => {
    setControlsVisible(true);
  }, []);

  const scheduleHideControls = useCallback(() => {
    clearHideControlsTimer();

    if (!isPlayingRef.current) {
      return;
    }

    hideControlsTimeoutRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 3000);
  }, [clearHideControlsTimer]);

  const registerInteraction = useCallback(() => {
    showControls();
    scheduleHideControls();
  }, [scheduleHideControls, showControls]);

  useEffect(() => {
    let cancelled = false;

    void loadYoutubeApi().then(() => {
      if (cancelled || !containerRef.current) {
        return;
      }

      const YouTube = window.YT!;

      if (!playerRef.current) {
        playerRef.current = new YouTube.Player(containerRef.current, {
          height: "100%",
          videoId,
          width: "100%",
          playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            enablejsapi: 1,
            fs: 1,
            iv_load_policy: 3,
            modestbranding: 1,
            origin: window.location.origin,
            playsinline: 1,
            rel: 0
          },
          events: {
            onReady: (event: any) => {
              setIsReady(true);
              event.target.playVideo();
              setVolume(event.target.getVolume());
              showControls();
              scheduleHideControls();
            },
            onStateChange: (event: any) => {
              const state = event.data;
              const playing = state === YouTube.PlayerState.PLAYING;
              isPlayingRef.current = playing;
              setIsPlaying(playing);

              if (playing) {
                showControls();
                scheduleHideControls();
              } else {
                clearHideControlsTimer();
                showControls();
              }

              if (state === YouTube.PlayerState.ENDED) {
                handleEnded();
              }
            }
          }
        });
      } else {
        playerRef.current.loadVideoById(videoId);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [clearHideControlsTimer, scheduleHideControls, showControls, videoId]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (!playerRef.current || !isReady) {
        return;
      }

      const currentTime = Number(playerRef.current.getCurrentTime?.() ?? 0);
      const nextDuration = Number(playerRef.current.getDuration?.() ?? 0);
      setProgress(currentTime);
      setDuration(nextDuration);
      setVolume(Number(playerRef.current.getVolume?.() ?? volume));
    }, 400);

    return () => {
      window.clearInterval(interval);
    };
  }, [isReady, volume]);

  useEffect(() => {
    return () => {
      clearHideControlsTimer();
      playerRef.current?.destroy?.();
      playerRef.current = null;
    };
  }, [clearHideControlsTimer]);

  const durationLabel = formatDuration(Math.round(duration));
  const progressLabel = formatDuration(Math.round(progress));

  return (
    <div className="relative h-screen w-full overflow-hidden bg-black">
      <div
        className="absolute inset-0 bg-black"
      >
        <div className="h-full w-full bg-black">
          <div className="h-full w-full" ref={containerRef} />
        </div>
      </div>

      <div
        aria-label={`Video surface for ${title}`}
        className="absolute inset-0 z-10"
        onClick={registerInteraction}
        onMouseMove={registerInteraction}
        onTouchEnd={(event) => {
          registerInteraction();

          if (touchStartY === null) {
            return;
          }

          const delta = touchStartY - event.changedTouches[0].clientY;
          if (delta > 60) {
            onOpenQueue();
          }
          setTouchStartY(null);
        }}
        onTouchStart={(event) => {
          registerInteraction();
          setTouchStartY(event.changedTouches[0].clientY);
        }}
      />

      <div
        className={`pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/78 via-black/44 to-transparent px-4 pb-16 pt-[max(env(safe-area-inset-top),1rem)] transition-opacity duration-300 md:px-6 ${
          controlsVisible ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="flex items-start justify-end">
          <button
            className={`pointer-events-auto inline-flex size-11 items-center justify-center rounded-full border border-white/16 bg-black/35 text-white backdrop-blur-md transition hover:bg-black/50 ${
              controlsVisible ? "opacity-100" : "pointer-events-none opacity-0"
            }`}
            onClick={onExit}
            aria-label="Exit child mode"
            type="button"
          >
            <X className="size-5" />
          </button>
        </div>
      </div>

      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/84 via-black/52 to-transparent px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-16 transition-opacity duration-300 md:px-6 ${
          controlsVisible ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="mx-auto flex max-w-5xl flex-col gap-4">
          <div className="pointer-events-none flex items-center justify-between text-xs uppercase tracking-[0.24em] text-white/65">
            <span>
              Video {currentIndex + 1} of {totalVideos}
            </span>
            <span className="flex items-center gap-2">
              <ChevronUp className="size-4" />
              Swipe up
            </span>
          </div>

          <div className="pointer-events-auto rounded-[2rem] border border-white/12 bg-black/28 px-4 py-3 backdrop-blur-md md:px-5">
            <div className="flex items-center gap-3 text-sm text-white/76">
              <span className="min-w-12 text-left tabular-nums">{progressLabel}</span>
              <input
                className="w-full accent-[var(--color-sun)]"
                max={duration || 0}
                min={0}
                onChange={(event) => {
                  registerInteraction();
                  const nextValue = Number(event.target.value);
                  setProgress(nextValue);
                  playerRef.current?.seekTo?.(nextValue, true);
                }}
                type="range"
                value={Math.min(progress, duration || progress)}
              />
              <span className="min-w-12 text-right tabular-nums">{durationLabel}</span>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                className="inline-flex size-11 items-center justify-center rounded-full border border-white/14 bg-white/10 text-white transition hover:bg-white/18 disabled:opacity-45"
                onClick={() => {
                  registerInteraction();
                  void onPrevious();
                }}
                type="button"
              >
                <SkipBack className="size-5" />
              </button>
              <button
                className="inline-flex size-14 items-center justify-center rounded-full bg-white text-[var(--color-ink)] shadow-lg transition hover:scale-[1.02] disabled:opacity-45"
                disabled={!isReady}
                onClick={() => {
                  registerInteraction();
                  if (!playerRef.current) {
                    return;
                  }

                  if (isPlaying) {
                    playerRef.current.pauseVideo();
                  } else {
                    playerRef.current.playVideo();
                  }
                }}
                type="button"
              >
                {isPlaying ? <Pause className="size-6" /> : <Play className="ml-0.5 size-6" />}
              </button>
              <button
                className="inline-flex size-11 items-center justify-center rounded-full border border-white/14 bg-white/10 text-white transition hover:bg-white/18 disabled:opacity-45"
                onClick={() => {
                  registerInteraction();
                  void onNext();
                }}
                type="button"
              >
                <SkipForward className="size-5" />
              </button>
              <button
                className="inline-flex items-center gap-2 rounded-full border border-white/14 bg-white/10 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/18"
                onClick={() => {
                  registerInteraction();
                  onOpenQueue();
                }}
                type="button"
              >
                <ChevronUp className="size-4" />
                Browse
              </button>

              <div className="ml-auto flex min-w-[180px] items-center gap-3 rounded-full border border-white/14 bg-white/10 px-4 py-2 text-white">
                <Volume2 className="size-4 shrink-0" />
                <input
                  className="w-full accent-[var(--color-teal)]"
                  max={100}
                  min={0}
                  onChange={(event) => {
                    registerInteraction();
                    const nextValue = clamp(Number(event.target.value), 0, 100);
                    setVolume(nextValue);
                    playerRef.current?.setVolume?.(nextValue);
                  }}
                  type="range"
                  value={volume}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
