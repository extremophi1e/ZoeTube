"use client";

import { useCallback, useEffect, useState } from "react";
import { startTransition } from "react";
import { useRouter } from "next/navigation";
import { Home } from "lucide-react";

import { apiRequest } from "@/lib/client-api";
import type { BootstrapResponse } from "@/lib/contracts/zoetube";
import { PasscodeDialog } from "@/features/passcode/passcode-dialog";
import { PlaylistCarousel } from "@/features/player/playlist-carousel";
import { YoutubePlayer } from "@/features/player/youtube-player";

export function PlayerScreen() {
  const router = useRouter();
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const [passcodeOpen, setPasscodeOpen] = useState(false);
  const [pendingExit, setPendingExit] = useState(false);

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await apiRequest<BootstrapResponse>("/api/bootstrap");
      startTransition(() => {
        setError(null);
        setBootstrap(data);
      });
    } catch (loadError) {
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

  async function navigatePlayback(direction: "next" | "previous" | "jump", targetIndex?: number) {
    const data = await apiRequest<{ playback: BootstrapResponse["playback"] }>("/api/playback/navigate", {
      method: "POST",
      body: JSON.stringify({ direction, targetIndex })
    });

    setBootstrap((current) => (current ? { ...current, playback: data.playback } : current));
  }

  async function exitChildMode() {
    try {
      await apiRequest("/api/playback/exit", { method: "POST" });
      router.push("/");
    } catch (exitError) {
      setError(exitError instanceof Error ? exitError.message : "Unable to exit child mode.");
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
          <p className="mt-4 text-white/70">{error ?? "Go back to the dashboard, unlock controls, and start a playlist first."}</p>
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
            await loadBootstrap();
            await exitChildMode();
          }
        }}
      />

      <PlaylistCarousel
        currentIndex={playback.currentIndex}
        onClose={() => setQueueOpen(false)}
        onSelect={async (index) => {
          await navigatePlayback("jump", index);
          setQueueOpen(false);
        }}
        open={queueOpen}
        videos={playback.videos}
      />

      <YoutubePlayer
        key={currentVideo.id}
        currentIndex={playback.currentIndex}
        onEnded={() => navigatePlayback("next")}
        onExit={() => {
          if (bootstrap.passcode.unlocked) {
            void exitChildMode();
          } else {
            setPendingExit(true);
            setPasscodeOpen(true);
          }
        }}
        onNext={() => navigatePlayback("next")}
        onOpenQueue={() => setQueueOpen(true)}
        onPrevious={() => navigatePlayback("previous")}
        totalVideos={playback.videos.length}
        title={currentVideo.title}
        videoId={currentVideo.youtubeVideoId}
      />
    </main>
  );
}
