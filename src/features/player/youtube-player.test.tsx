import { act, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { YoutubePlayer } from "@/features/player/youtube-player";

describe("YoutubePlayer", () => {
  const playerApi = {
    destroy: vi.fn(),
    getCurrentTime: vi.fn(() => 12),
    getDuration: vi.fn(() => 120),
    getVolume: vi.fn(() => 80),
    loadVideoById: vi.fn(),
    pauseVideo: vi.fn(),
    playVideo: vi.fn(),
    seekTo: vi.fn(),
    setVolume: vi.fn()
  };

  const playerCtor = vi.fn(function (
    this: unknown,
    _: HTMLElement,
    options: { events?: { onReady?: (event: { target: typeof playerApi }) => void } }
  ) {
    options.events?.onReady?.({ target: playerApi });
    return playerApi;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    window.YT = {
      Player: playerCtor as never,
      PlayerState: {
        PAUSED: 2,
        ENDED: 0,
        PLAYING: 1
      }
    };
  });

  afterEach(() => {
    Reflect.deleteProperty(window, "YT");
  });

  it("does not reload the current video when callback props change", async () => {
    const { rerender } = render(
      <YoutubePlayer
        currentIndex={0}
        onEnded={vi.fn()}
        onExit={vi.fn()}
        onNext={vi.fn()}
        onOpenQueue={vi.fn()}
        onPrevious={vi.fn()}
        title="Video A"
        totalVideos={3}
        videoId="abc123"
      />
    );

    await waitFor(() => expect(playerCtor).toHaveBeenCalledTimes(1));
    expect(playerApi.loadVideoById).not.toHaveBeenCalled();

    rerender(
      <YoutubePlayer
        currentIndex={0}
        onEnded={vi.fn()}
        onExit={vi.fn()}
        onNext={vi.fn()}
        onOpenQueue={vi.fn()}
        onPrevious={vi.fn()}
        title="Video A"
        totalVideos={3}
        videoId="abc123"
      />
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(playerApi.loadVideoById).not.toHaveBeenCalled();
  });
});
