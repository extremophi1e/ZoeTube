"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { startTransition } from "react";
import { useRouter } from "next/navigation";
import { Home } from "lucide-react";

import { apiRequest } from "@/lib/client-api";
import type { BootstrapResponse } from "@/lib/contracts/zoetube";
import {
  clearPendingChildFullscreenRequest,
  clearOptimisticPlaybackRecord,
  readPendingChildFullscreenRequest,
  readOptimisticPlaybackRecord,
  writeDashboardError
} from "@/lib/optimistic-playback";
import {
  exitAppFullscreen,
  isDocumentFullscreen,
  isFullscreenSupported,
  isOrientationLockSupported,
  isStandaloneDisplayMode,
  lockLandscapeOrientation,
  requestAppFullscreen,
  unlockOrientation
} from "@/lib/fullscreen";
import { playGoodbyeSound, stopGoodbyeSound } from "@/lib/client-sound";
import { isTimeLimitExpired } from "@/lib/time-limit";
import { timeLimitBehaviorPlaysSound, timeLimitBehaviorShowsScreen } from "@/lib/time-limit-end-behavior";
import { wrapIndex } from "@/lib/utils";
import { PasscodeDialog } from "@/features/passcode/passcode-dialog";
import { CountdownPieTimer } from "@/features/player/countdown-pie-timer";
import { PlaylistCarousel } from "@/features/player/playlist-carousel";
import { TimeLimitGoodbyeScreen } from "@/features/player/time-limit-goodbye-screen";
import { YoutubePlayer } from "@/features/player/youtube-player";

type WatchTelemetryContext = {
  watchSessionId: string | null;
  playlistVideoId: string | null;
  youtubeVideoId: string | null;
  thumbnailUrl: string | null;
};

type PlayerPlaybackState = "buffering" | "playing" | "paused" | "ended";

const WATCH_HEARTBEAT_INTERVAL_MS = 10_000;

function buildBootstrapFromOptimisticPlayback(playback: NonNullable<BootstrapResponse["playback"]>): BootstrapResponse {
  return {
    configured: true,
    authenticated: true,
    children: [],
    selectedChildId: null,
    householdName: null,
    childName: null,
    passcode: {
      expiresAt: null,
      unlocked: false
    },
    theme: "pink",
    timeLimitEndBehavior: "screen",
    timeLimitSoundRepeatSeconds: 0,
    playback
  };
}

export function PlayerScreen() {
  const router = useRouter();
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(() => {
    const optimisticRecord = readOptimisticPlaybackRecord();
    return optimisticRecord?.playback ? buildBootstrapFromOptimisticPlayback(optimisticRecord.playback) : null;
  });
  const [error, setError] = useState<string | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const [passcodeOpen, setPasscodeOpen] = useState(false);
  const [pendingExit, setPendingExit] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() => isDocumentFullscreen());
  const [orientationLockSupported] = useState(() => isOrientationLockSupported());
  const [optimisticPlaybackPending, setOptimisticPlaybackPending] = useState(() => {
    const optimisticRecord = readOptimisticPlaybackRecord();
    return optimisticRecord?.status === "pending";
  });
  const [playerPlaybackState, setPlayerPlaybackState] = useState<PlayerPlaybackState>("buffering");
  const [countdownTickMs, setCountdownTickMs] = useState(() => Date.now());
  const [remainingTimeLimitSeconds, setRemainingTimeLimitSeconds] = useState<number | null>(
    bootstrap?.playback?.remainingTimeLimitSeconds ?? null
  );
  const [fullscreenSupported] = useState(() => isFullscreenSupported());
  const [isStandalone] = useState(() => isStandaloneDisplayMode());
  const heartbeatTimerRef = useRef<number | null>(null);
  const soundRepeatTimerRef = useRef<number | null>(null);
  const playerPlayingRef = useRef(false);
  const telemetryActiveRef = useRef(false);
  const playedTimeLimitSoundKeyRef = useRef<string | null>(null);
  const telemetryContextRef = useRef<WatchTelemetryContext>({
    watchSessionId: null,
    playlistVideoId: null,
    youtubeVideoId: null,
    thumbnailUrl: null
  });
  const playbackCountdownStartedAtRef = useRef<number | null>(null);
  const playback = bootstrap?.playback ?? null;
  const currentVideo = playback ? playback.videos[playback.currentIndex] : null;
  const timeLimitEndBehavior = bootstrap?.timeLimitEndBehavior ?? "screen";
  const timeLimitSoundRepeatSeconds = bootstrap?.timeLimitSoundRepeatSeconds ?? 0;
  const liveRemainingTimeLimitSeconds =
    remainingTimeLimitSeconds === null
      ? null
      : Math.max(
          0,
          remainingTimeLimitSeconds -
            (playerPlayingRef.current && playbackCountdownStartedAtRef.current !== null
              ? (countdownTickMs - playbackCountdownStartedAtRef.current) / 1000
              : 0)
        );
  const timeLimitExpired = playback
    ? playback.timeLimitExpired || (liveRemainingTimeLimitSeconds !== null ? liveRemainingTimeLimitSeconds <= 0 : isTimeLimitExpired(playback.timeLimitEndsAt))
    : false;
  const timeLimitScreenActive = timeLimitExpired && timeLimitBehaviorShowsScreen(timeLimitEndBehavior);
  const timeLimitSoundKey = playback
    ? playback.timeLimitEndsAt
      ? `${playback.watchSessionId ?? playback.startedAt}:${playback.timeLimitEndsAt}`
      : playback.timeLimitSeconds !== null
        ? `${playback.watchSessionId ?? playback.startedAt}:${playback.timeLimitSeconds}`
        : null
    : null;
  const countdownProgress = playback
    ? playback.timeLimitSeconds !== null && playback.timeLimitSeconds > 0 && liveRemainingTimeLimitSeconds !== null
      ? Math.min(Math.max(liveRemainingTimeLimitSeconds / playback.timeLimitSeconds, 0), 1)
      : 1
    : 1;

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await apiRequest<BootstrapResponse>("/api/bootstrap");
      const optimisticRecord = readOptimisticPlaybackRecord();

      if (!data.playback && optimisticRecord?.status === "pending" && optimisticRecord.playback) {
        startTransition(() => {
          setError(null);
          setBootstrap(buildBootstrapFromOptimisticPlayback(optimisticRecord.playback));
          setOptimisticPlaybackPending(true);
        });
        return;
      }

      clearOptimisticPlaybackRecord();
      startTransition(() => {
        setError(null);
        setOptimisticPlaybackPending(false);
        setBootstrap(data);
      });
    } catch (loadError) {
      const optimisticRecord = readOptimisticPlaybackRecord();
      if (optimisticRecord?.status === "pending" && optimisticRecord.playback) {
        startTransition(() => {
          setError(null);
          setBootstrap(buildBootstrapFromOptimisticPlayback(optimisticRecord.playback));
          setOptimisticPlaybackPending(true);
        });
        return;
      }

      startTransition(() => {
        setError(loadError instanceof Error ? loadError.message : "Unable to load player.");
      });
      throw loadError;
    }
  }, []);

  useEffect(() => {
    void loadBootstrap().catch((loadError) => {
      setError(loadError instanceof Error ? loadError.message : "Unable to load player.");
    });
  }, [loadBootstrap]);

  useEffect(() => {
    document.documentElement.dataset.theme = bootstrap?.theme ?? "pink";
  }, [bootstrap?.theme]);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const previousHtmlOverflow = html.style.overflow;
    const previousHtmlHeight = html.style.height;
    const previousBodyOverflow = body.style.overflow;
    const previousBodyHeight = body.style.height;
    const previousBodyOverscrollBehaviorY = body.style.overscrollBehaviorY;

    html.style.overflow = "hidden";
    html.style.height = "var(--zoetube-viewport-height)";
    body.style.overflow = "hidden";
    body.style.height = "var(--zoetube-viewport-height)";
    body.style.overscrollBehaviorY = "none";

    return () => {
      html.style.overflow = previousHtmlOverflow;
      html.style.height = previousHtmlHeight;
      body.style.overflow = previousBodyOverflow;
      body.style.height = previousBodyHeight;
      body.style.overscrollBehaviorY = previousBodyOverscrollBehaviorY;
    };
  }, []);

  useEffect(() => {
    if (!optimisticPlaybackPending) {
      return;
    }

    const retryTimer = window.setTimeout(() => {
      void loadBootstrap().catch(() => undefined);
    }, 250);

    return () => window.clearTimeout(retryTimer);
  }, [loadBootstrap, optimisticPlaybackPending]);

  useEffect(() => {
    if (!optimisticPlaybackPending) {
      return;
    }

    const failureWatcher = window.setInterval(() => {
      const optimisticRecord = readOptimisticPlaybackRecord();

      if (!optimisticRecord) {
        setOptimisticPlaybackPending(false);
        return;
      }

      if (optimisticRecord.status === "failed") {
        clearOptimisticPlaybackRecord();
        writeDashboardError(optimisticRecord.error ?? "Unable to start child mode.");
        setOptimisticPlaybackPending(false);
        router.replace("/");
      }
    }, 150);

    return () => window.clearInterval(failureWatcher);
  }, [optimisticPlaybackPending, router]);

  useEffect(() => {
    function syncFullscreenState() {
      setIsFullscreen(isDocumentFullscreen());
    }

    syncFullscreenState();
    document.addEventListener("fullscreenchange", syncFullscreenState);
    document.addEventListener("webkitfullscreenchange", syncFullscreenState as EventListener);

    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreenState);
      document.removeEventListener("webkitfullscreenchange", syncFullscreenState as EventListener);
    };
  }, []);

  useEffect(() => {
    if (isStandalone || !fullscreenSupported) {
      clearPendingChildFullscreenRequest();
      return;
    }

    if (!readPendingChildFullscreenRequest()) {
      return;
    }

    clearPendingChildFullscreenRequest();
    if (isDocumentFullscreen()) {
      return;
    }

    void requestAppFullscreen().catch(() => undefined);
  }, [fullscreenSupported, isStandalone]);

  useEffect(() => {
    if (!fullscreenSupported || !orientationLockSupported || isStandalone) {
      return;
    }

    if (isFullscreen) {
      void lockLandscapeOrientation().catch(() => undefined);
      return;
    }

    unlockOrientation();
  }, [fullscreenSupported, isFullscreen, isStandalone, orientationLockSupported]);

  useEffect(() => {
    return () => {
      if (!orientationLockSupported || isStandalone) {
        return;
      }

      unlockOrientation();
    };
  }, [isStandalone, orientationLockSupported]);

  useEffect(() => {
    setRemainingTimeLimitSeconds(playback?.remainingTimeLimitSeconds ?? null);
    playbackCountdownStartedAtRef.current = null;
    playerPlayingRef.current = false;
    setPlayerPlaybackState("buffering");
  }, [playback?.currentVideoId, playback?.remainingTimeLimitSeconds, playback?.watchSessionId]);

  useEffect(() => {
    if (!playback?.timeLimitEndsAt) {
      if (playback?.timeLimitSeconds === null) {
        return;
      }
    }

    if (playerPlaybackState !== "playing" || remainingTimeLimitSeconds === null) {
      return;
    }

    setCountdownTickMs(Date.now());
    const timer = window.setInterval(() => {
      setCountdownTickMs(Date.now());
    }, 250);

    return () => window.clearInterval(timer);
  }, [playback?.timeLimitEndsAt, playback?.timeLimitSeconds, playerPlaybackState, remainingTimeLimitSeconds]);

  const clearHeartbeatTimer = useCallback(() => {
    if (heartbeatTimerRef.current !== null) {
      window.clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
  }, []);

  const postWatchTelemetry = useCallback((path: string, payload: unknown, useBeacon = false) => {
    const body = JSON.stringify(payload);

    if (useBeacon && typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const sent = navigator.sendBeacon(path, new Blob([body], { type: "application/json" }));
      if (sent) {
        return;
      }
    }

    void fetch(path, {
      body,
      headers: {
        "Content-Type": "application/json"
      },
      keepalive: useBeacon,
      method: "POST"
    }).catch(() => undefined);
  }, []);

  const getHeartbeatPayload = useCallback(() => {
    const context = telemetryContextRef.current;

    if (!context.watchSessionId || !context.playlistVideoId || !context.youtubeVideoId || !context.thumbnailUrl) {
      return null;
    }

    return {
      watchSessionId: context.watchSessionId,
      playlistVideoId: context.playlistVideoId,
      youtubeVideoId: context.youtubeVideoId,
      thumbnailUrl: context.thumbnailUrl
    };
  }, []);

  const sendWatchHeartbeat = useCallback(
    (useBeacon = false) => {
      const payload = getHeartbeatPayload();
      if (!payload) {
        return;
      }

      postWatchTelemetry("/api/watch/heartbeat", payload, useBeacon);
    },
    [getHeartbeatPayload, postWatchTelemetry]
  );

  const stopWatchTelemetry = useCallback(
    (useBeacon = false) => {
      clearHeartbeatTimer();
      telemetryActiveRef.current = false;

      const watchSessionId = telemetryContextRef.current.watchSessionId;
      if (!watchSessionId) {
        return;
      }

      postWatchTelemetry("/api/watch/stop", { watchSessionId }, useBeacon);
    },
    [clearHeartbeatTimer, postWatchTelemetry]
  );

  const startWatchTelemetry = useCallback(() => {
    const payload = getHeartbeatPayload();
    if (!payload || (typeof document !== "undefined" && document.visibilityState === "hidden")) {
      return;
    }

    clearHeartbeatTimer();
    telemetryActiveRef.current = true;
    sendWatchHeartbeat();
    heartbeatTimerRef.current = window.setInterval(() => {
      sendWatchHeartbeat();
    }, WATCH_HEARTBEAT_INTERVAL_MS);
  }, [clearHeartbeatTimer, getHeartbeatPayload, sendWatchHeartbeat]);

  useEffect(() => {
    const previousContext = telemetryContextRef.current;
    const nextContext = {
      watchSessionId: playback?.watchSessionId ?? null,
      playlistVideoId: currentVideo?.id ?? null,
      youtubeVideoId: currentVideo?.youtubeVideoId ?? null,
      thumbnailUrl: currentVideo?.thumbnailUrl ?? null
    };
    const contextChanged =
      previousContext.watchSessionId !== nextContext.watchSessionId ||
      previousContext.playlistVideoId !== nextContext.playlistVideoId;

    if (contextChanged && telemetryActiveRef.current && previousContext.watchSessionId) {
      postWatchTelemetry("/api/watch/stop", { watchSessionId: previousContext.watchSessionId }, true);
      clearHeartbeatTimer();
      telemetryActiveRef.current = false;
    }

    telemetryContextRef.current = nextContext;

    if (playerPlayingRef.current) {
      startWatchTelemetry();
    }
  }, [
    clearHeartbeatTimer,
    currentVideo?.id,
    currentVideo?.thumbnailUrl,
    currentVideo?.youtubeVideoId,
    playback?.watchSessionId,
    postWatchTelemetry,
    startWatchTelemetry
  ]);

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === "hidden") {
        stopWatchTelemetry(true);
        return;
      }

      if (playerPlayingRef.current) {
        startWatchTelemetry();
      }
    }

    function handlePageHide() {
      stopWatchTelemetry(true);
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("freeze", handlePageHide as EventListener);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("freeze", handlePageHide as EventListener);
      stopWatchTelemetry(true);
    };
  }, [startWatchTelemetry, stopWatchTelemetry]);

  function handlePlayerPlaybackStateChange(state: PlayerPlaybackState) {
    setPlayerPlaybackState(state);

    if (state === "playing") {
      if (!playerPlayingRef.current) {
        playbackCountdownStartedAtRef.current = Date.now();
        setCountdownTickMs(Date.now());
      }
      playerPlayingRef.current = true;
      startWatchTelemetry();
      return;
    }

    if (playerPlayingRef.current && playbackCountdownStartedAtRef.current !== null) {
      const elapsedSeconds = Math.max(0, (Date.now() - playbackCountdownStartedAtRef.current) / 1000);
      setRemainingTimeLimitSeconds((current) =>
        current === null ? null : Math.max(0, current - elapsedSeconds)
      );
    }

    playbackCountdownStartedAtRef.current = null;
    playerPlayingRef.current = false;
    stopWatchTelemetry();
  }

  useEffect(() => {
    if (!timeLimitExpired || !timeLimitSoundKey || !timeLimitBehaviorPlaysSound(timeLimitEndBehavior)) {
      return;
    }

    if (playedTimeLimitSoundKeyRef.current !== timeLimitSoundKey) {
      playedTimeLimitSoundKeyRef.current = timeLimitSoundKey;
      playGoodbyeSound();
    }

    if (timeLimitSoundRepeatSeconds > 0) {
      soundRepeatTimerRef.current = window.setInterval(() => {
        playGoodbyeSound();
      }, timeLimitSoundRepeatSeconds * 1000);
    }

    return () => {
      if (soundRepeatTimerRef.current !== null) {
        window.clearInterval(soundRepeatTimerRef.current);
        soundRepeatTimerRef.current = null;
      }
    };
  }, [timeLimitEndBehavior, timeLimitExpired, timeLimitSoundKey, timeLimitSoundRepeatSeconds]);

  useEffect(() => {
    return () => {
      if (soundRepeatTimerRef.current !== null) {
        window.clearInterval(soundRepeatTimerRef.current);
        soundRepeatTimerRef.current = null;
      }
      stopGoodbyeSound();
    };
  }, []);

  useEffect(() => {
    if (!timeLimitScreenActive) {
      return;
    }

    setRemainingTimeLimitSeconds(0);
    setPlayerPlaybackState("paused");
    playbackCountdownStartedAtRef.current = null;
    playerPlayingRef.current = false;
    setQueueOpen(false);
    stopWatchTelemetry(true);
  }, [stopWatchTelemetry, timeLimitScreenActive]);

  async function navigatePlayback(direction: "next" | "previous" | "jump", targetIndex?: number) {
    if (!bootstrap?.playback) {
      return;
    }

    if (timeLimitScreenActive) {
      return;
    }

    const previousPlayback = bootstrap.playback;
    let nextIndex = previousPlayback.currentIndex;

    if (direction === "next") {
      nextIndex = wrapIndex(previousPlayback.currentIndex + 1, previousPlayback.videos.length);
    } else if (direction === "previous") {
      nextIndex = wrapIndex(previousPlayback.currentIndex - 1, previousPlayback.videos.length);
    } else if (direction === "jump") {
      if (targetIndex === undefined || targetIndex >= previousPlayback.videos.length) {
        setError("Requested video index is out of range.");
        return;
      }

      nextIndex = targetIndex;
    }

    const nextVideo = previousPlayback.videos[nextIndex];
    const optimisticPlayback = {
      ...previousPlayback,
      currentIndex: nextIndex,
      currentVideoId: nextVideo.id,
      currentYoutubeVideoId: nextVideo.youtubeVideoId,
      updatedAt: new Date().toISOString()
    };

    setError(null);
    playerPlayingRef.current = false;
    stopWatchTelemetry();
    setBootstrap((current) => (current ? { ...current, playback: optimisticPlayback } : current));

    try {
      const data = await apiRequest<{ playback: BootstrapResponse["playback"] }>("/api/playback/navigate", {
        method: "POST",
        body: JSON.stringify({ direction, targetIndex })
      });

      setBootstrap((current) => (current ? { ...current, playback: data.playback } : current));
    } catch (navigationError) {
      setBootstrap((current) => (current ? { ...current, playback: previousPlayback } : current));
      setError(navigationError instanceof Error ? navigationError.message : "Unable to change videos.");
    }
  }

  async function exitChildMode() {
    try {
      stopWatchTelemetry(true);
      if (orientationLockSupported && !isStandalone) {
        unlockOrientation();
      }
      await apiRequest("/api/playback/exit", { method: "POST" });
      router.push("/");
    } catch (exitError) {
      setError(exitError instanceof Error ? exitError.message : "Unable to exit child mode.");
    }
  }

  async function toggleFullscreen() {
    if (isStandalone || !fullscreenSupported) {
      return;
    }

    try {
      if (isDocumentFullscreen()) {
        await exitAppFullscreen();
      } else {
        await requestAppFullscreen();
      }
    } catch (fullscreenError) {
      setError(fullscreenError instanceof Error ? fullscreenError.message : "Unable to change fullscreen mode.");
    }
  }

  if (!bootstrap) {
    return (
      <main className="mx-auto grid min-h-[var(--zoetube-viewport-height)] max-w-4xl place-items-center overflow-hidden px-4 text-center text-white">
        <div>
          <p className="badge border-white/20 bg-white/10 text-white">Loading child mode</p>
          <h1 className="mt-4 font-display text-5xl">Loading the playlist shell...</h1>
        </div>
      </main>
    );
  }

  if (!bootstrap.authenticated || !bootstrap.playback) {
    return (
      <main className="mx-auto grid min-h-[var(--zoetube-viewport-height)] max-w-3xl place-items-center overflow-hidden px-4 text-center text-white">
        <div className="panel max-w-xl bg-white/10 text-left">
          <p className="badge border-white/20 bg-white/10 text-white">Child mode unavailable</p>
          <h1 className="mt-4 font-display text-5xl text-white">No active playlist is ready to play.</h1>
          <p className="mt-4 text-white/70">{error ?? "Go back to the dashboard and start a playlist first."}</p>
          <button className="button-primary mt-6" onClick={() => router.push("/")} type="button">
            <Home className="size-4" />
            Back to dashboard
          </button>
        </div>
      </main>
    );
  }

  if (!playback || !currentVideo) {
    return null;
  }

  if (timeLimitScreenActive) {
    return (
      <main className="fixed left-0 top-0 h-[var(--zoetube-viewport-height)] w-screen overflow-hidden bg-black text-white">
        <PasscodeDialog
          open={passcodeOpen}
          title="Exit child mode"
          description="Leaving the active playlist requires the parent passcode."
          onClose={() => {
            setPasscodeOpen(false);
            setPendingExit(false);
          }}
          onUnlocked={async () => {
            setPasscodeOpen(false);
            if (pendingExit) {
              setPendingExit(false);
              await exitChildMode();
            }
          }}
        />
        <TimeLimitGoodbyeScreen
          onExit={() => {
            setPendingExit(true);
            setPasscodeOpen(true);
          }}
        />
        {playback.timeLimitSeconds !== null ? (
          <div className="pointer-events-none absolute left-[max(env(safe-area-inset-left),1rem)] top-[max(env(safe-area-inset-top),1rem)] z-30">
            <CountdownPieTimer expired progress={0} />
          </div>
        ) : null}
      </main>
    );
  }

  return (
    <main className="fixed left-0 top-0 h-[var(--zoetube-viewport-height)] w-screen overflow-hidden bg-black text-white">
      <PasscodeDialog
        open={passcodeOpen}
        title="Exit child mode"
        description="Leaving the active playlist requires the parent passcode."
        onClose={() => {
          setPasscodeOpen(false);
          setPendingExit(false);
        }}
        onUnlocked={async () => {
          setPasscodeOpen(false);
          if (pendingExit) {
            setPendingExit(false);
            await exitChildMode();
          }
        }}
      />

      <PlaylistCarousel
        currentIndex={playback.currentIndex}
        onClose={() => setQueueOpen(false)}
        onSelect={(index) => {
          setQueueOpen(false);
          void navigatePlayback("jump", index);
        }}
        open={queueOpen}
        videos={playback.videos}
      />

      <YoutubePlayer
        key={currentVideo.id}
        currentIndex={playback.currentIndex}
        fullscreenAvailable={!isStandalone && fullscreenSupported}
        isFullscreen={isFullscreen}
        onEnded={() => navigatePlayback("next")}
        onExit={() => {
          setPendingExit(true);
          setPasscodeOpen(true);
        }}
        onNext={() => navigatePlayback("next")}
        onOpenQueue={() => setQueueOpen(true)}
        onPlaybackStateChange={handlePlayerPlaybackStateChange}
        onPrevious={() => navigatePlayback("previous")}
        onToggleFullscreen={() => {
          void toggleFullscreen();
        }}
        totalVideos={playback.videos.length}
        title={currentVideo.title}
        videoId={currentVideo.youtubeVideoId}
      />

      {playback.timeLimitSeconds !== null ? (
        <div className="pointer-events-none absolute left-[max(env(safe-area-inset-left),1rem)] top-[max(env(safe-area-inset-top),1rem)] z-30">
          <CountdownPieTimer expired={timeLimitExpired} progress={timeLimitExpired ? 0 : countdownProgress} />
        </div>
      ) : null}
    </main>
  );
}
