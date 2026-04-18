"use client";

import { useCallback, useEffect, useState } from "react";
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
import { wrapIndex } from "@/lib/utils";
import { PasscodeDialog } from "@/features/passcode/passcode-dialog";
import { PlaylistCarousel } from "@/features/player/playlist-carousel";
import { YoutubePlayer } from "@/features/player/youtube-player";

function buildBootstrapFromOptimisticPlayback(playback: NonNullable<BootstrapResponse["playback"]>): BootstrapResponse {
  return {
    configured: true,
    authenticated: true,
    householdName: null,
    childName: null,
    passcode: {
      expiresAt: null,
      unlocked: false
    },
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
  const [fullscreenSupported] = useState(() => isFullscreenSupported());
  const [isStandalone] = useState(() => isStandaloneDisplayMode());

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

  async function navigatePlayback(direction: "next" | "previous" | "jump", targetIndex?: number) {
    if (!bootstrap?.playback) {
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
      <main className="mx-auto grid min-h-screen max-w-4xl place-items-center px-4 text-center text-white">
        <div>
          <p className="badge border-white/20 bg-white/10 text-white">Loading child mode</p>
          <h1 className="mt-4 font-display text-5xl">Loading the playlist shell...</h1>
        </div>
      </main>
    );
  }

  if (!bootstrap.authenticated || !bootstrap.playback) {
    return (
      <main className="mx-auto grid min-h-screen max-w-3xl place-items-center px-4 text-center text-white">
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

  const playback = bootstrap.playback;
  const currentVideo = playback.videos[playback.currentIndex];

  return (
    <main className="relative h-screen overflow-hidden bg-black text-white">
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
        onPrevious={() => navigatePlayback("previous")}
        onToggleFullscreen={() => {
          void toggleFullscreen();
        }}
        totalVideos={playback.videos.length}
        title={currentVideo.title}
        videoId={currentVideo.youtubeVideoId}
      />
    </main>
  );
}
