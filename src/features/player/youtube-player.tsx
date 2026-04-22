"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { ChevronUp, Maximize, Minimize, Pause, Play, SkipBack, SkipForward, Volume2, X } from "lucide-react";

import { clamp, formatDuration } from "@/lib/utils";
import { buildYoutubeEmbedUrl, loadYoutubeIframeApi } from "@/lib/youtube-iframe-api";

type YoutubePlayerProps = {
  videoId: string;
  title: string;
  currentIndex: number;
  totalVideos: number;
  fullscreenAvailable: boolean;
  isFullscreen: boolean;
  onNext: () => void | Promise<void>;
  onPrevious: () => void | Promise<void>;
  onEnded: () => void | Promise<void>;
  onOpenQueue: () => void;
  onPlaybackStateChange?: (state: "playing" | "paused" | "ended") => void;
  onExit: () => void;
  onToggleFullscreen: () => void;
};

export function YoutubePlayer({
  videoId,
  title,
  currentIndex,
  totalVideos,
  fullscreenAvailable,
  isFullscreen,
  onNext,
  onPrevious,
  onEnded,
  onOpenQueue,
  onPlaybackStateChange,
  onExit,
  onToggleFullscreen
}: YoutubePlayerProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const playerRef = useRef<any>(null);
  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(80);
  const [controlsVisible, setControlsVisible] = useState(false);
  const [touchStartY, setTouchStartY] = useState<number | null>(null);
  const hideControlsTimeoutRef = useRef<number | null>(null);
  const controlsRevealArmedAtRef = useRef(0);
  const isPlayingRef = useRef(true);
  const hasHandledInitialPlaybackRef = useRef(false);
  const handleEnded = useEffectEvent(() => {
    void onEnded();
  });
  const handlePlaybackStateChange = useEffectEvent((state: "playing" | "paused" | "ended") => {
    onPlaybackStateChange?.(state);
  });
  const iframeSrc = buildYoutubeEmbedUrl(videoId, {
    autoplay: 1,
    controls: 0,
    disablekb: 1,
    fs: 1,
    iv_load_policy: 3,
    modestbranding: 1,
    playsinline: 1,
    rel: 0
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
    if (performance.now() < controlsRevealArmedAtRef.current) {
      return;
    }

    showControls();
    scheduleHideControls();
  }, [scheduleHideControls, showControls]);

  useEffect(() => {
    let cancelled = false;
    controlsRevealArmedAtRef.current = performance.now() + 600;

    void loadYoutubeIframeApi().then(() => {
      if (cancelled || !iframeRef.current) {
        return;
      }

      const YouTube = window.YT!;

      if (!playerRef.current) {
        playerRef.current = new YouTube.Player(iframeRef.current, {
          playerVars: {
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
              scheduleHideControls();
            },
            onStateChange: (event: any) => {
              const state = event.data;
              const playerState = YouTube.PlayerState;
              const playing = state === YouTube.PlayerState.PLAYING;
              isPlayingRef.current = playing;
              setIsPlaying(playing);

              if (state === playerState.PLAYING) {
                handlePlaybackStateChange("playing");
                if (!hasHandledInitialPlaybackRef.current) {
                  hasHandledInitialPlaybackRef.current = true;
                } else {
                  showControls();
                }
                scheduleHideControls();
              } else if (state === playerState.PAUSED) {
                handlePlaybackStateChange("paused");
                clearHideControlsTimer();
                showControls();
              }

              if (state === playerState.ENDED) {
                handlePlaybackStateChange("ended");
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
          <iframe
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="h-full w-full border-0"
            ref={iframeRef}
            referrerPolicy="strict-origin-when-cross-origin"
            src={iframeSrc}
            title={title}
          />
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
            className={`pointer-events-auto inline-flex size-8 items-center justify-center rounded-full border border-white/16 bg-black/35 text-white backdrop-blur-md transition hover:bg-black/50 ${
              controlsVisible ? "opacity-100" : "pointer-events-none opacity-0"
            }`}
            onClick={onExit}
            aria-label="Exit child mode"
            type="button"
          >
            <X className="size-4" />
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

          <div className="pointer-events-auto rounded-[1.5rem] border border-white/12 bg-black/28 px-3 py-2.5 backdrop-blur-md md:px-4">
            <div className="flex items-center gap-2.5 text-xs text-white/76">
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

            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <button
                className="inline-flex size-8 items-center justify-center rounded-full border border-white/14 bg-white/10 text-white transition hover:bg-white/18 disabled:opacity-45"
                onClick={() => {
                  registerInteraction();
                  void onPrevious();
                }}
                type="button"
              >
                <SkipBack className="size-4" />
              </button>
              <button
                className="inline-flex size-10 items-center justify-center rounded-full bg-white text-[var(--color-ink)] shadow-lg transition hover:scale-[1.02] disabled:opacity-45"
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
                {isPlaying ? <Pause className="size-4" /> : <Play className="ml-0.5 size-4" />}
              </button>
              <button
                className="inline-flex size-8 items-center justify-center rounded-full border border-white/14 bg-white/10 text-white transition hover:bg-white/18 disabled:opacity-45"
                onClick={() => {
                  registerInteraction();
                  void onNext();
                }}
                type="button"
              >
                <SkipForward className="size-4" />
              </button>
              <button
                className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/18"
                onClick={() => {
                  registerInteraction();
                  onOpenQueue();
                }}
                type="button"
              >
                <ChevronUp className="size-3.5" />
                Browse
              </button>
              {fullscreenAvailable ? (
                <button
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/18"
                  onClick={() => {
                    registerInteraction();
                    onToggleFullscreen();
                  }}
                  type="button"
                >
                  {isFullscreen ? <Minimize className="size-3.5" /> : <Maximize className="size-3.5" />}
                  {isFullscreen ? "Exit full screen" : "Full screen"}
                </button>
              ) : null}

              <div className="ml-auto flex min-w-[130px] items-center gap-2 rounded-full border border-white/14 bg-white/10 px-3 py-1.5 text-white">
                <Volume2 className="size-3.5 shrink-0" />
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
