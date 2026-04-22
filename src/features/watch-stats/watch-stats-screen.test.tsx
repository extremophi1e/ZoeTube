import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiRequest } from "@/lib/client-api";
import { WatchStatsScreen } from "@/features/watch-stats/watch-stats-screen";

const { push } = vi.hoisted(() => ({
  push: vi.fn()
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push
  })
}));

vi.mock("@/lib/client-api", () => ({
  apiRequest: vi.fn()
}));

describe("WatchStatsScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders date-grouped stats with thumbnails and watch times", async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      days: [
        {
          date: "2026-04-21",
          playlists: [{ playlistId: "11111111-1111-1111-1111-111111111111", name: "Morning Songs" }],
          totalWatchSeconds: 185,
          totalWatchSessions: 2,
          videos: [{ youtubeVideoId: "abc123", thumbnailUrl: "https://example.com/thumb.jpg", totalWatchSeconds: 65 }]
        }
      ]
    });

    render(<WatchStatsScreen />);

    expect(await screen.findByText("2026-04-21")).toBeInTheDocument();
    expect(await screen.findByText("3m 5s")).toBeInTheDocument();
    expect(screen.getByText("1m 5s")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByAltText("Watched video thumbnail")).toHaveAttribute("src", "https://example.com/thumb.jpg");
  });

  it("navigates back to the dashboard", async () => {
    const user = userEvent.setup();
    vi.mocked(apiRequest).mockResolvedValue({ days: [] });

    render(<WatchStatsScreen />);
    await waitFor(() => expect(apiRequest).toHaveBeenCalled());
    await user.click(screen.getByRole("button", { name: /dashboard/i }));

    expect(push).toHaveBeenCalledWith("/");
  });
});
