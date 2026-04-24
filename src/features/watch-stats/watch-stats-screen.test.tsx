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
    window.scrollTo = vi.fn();
  });

  it("renders date-grouped stats with thumbnails and watch times", async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      childId: "11111111-1111-4111-8111-111111111111",
      childName: "Zoe",
      avatarUrl: null,
      days: [
        {
          date: "2026-04-21",
          playlists: [{ playlistId: "11111111-1111-1111-1111-111111111111", name: "Morning Songs" }],
          totalWatchSeconds: 185,
          totalWatchSessions: 2,
          videos: [{ youtubeVideoId: "abc123", thumbnailUrl: "https://example.com/thumb.jpg", totalWatchSeconds: 65 }]
        }
      ],
      page: 1,
      pageSize: 10,
      totalDays: 1,
      totalPages: 1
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
    vi.mocked(apiRequest).mockResolvedValue({
      childId: "11111111-1111-4111-8111-111111111111",
      childName: "Zoe",
      avatarUrl: null,
      days: [],
      page: 1,
      pageSize: 10,
      totalDays: 0,
      totalPages: 1
    });

    render(<WatchStatsScreen />);
    await waitFor(() => expect(apiRequest).toHaveBeenCalled());
    await user.click(screen.getByRole("button", { name: /dashboard/i }));

    expect(push).toHaveBeenCalledWith("/");
  });

  it("only shows pagination when there are more than 10 days of stats", async () => {
    const user = userEvent.setup();
    vi.mocked(apiRequest)
      .mockResolvedValueOnce({
        childId: "11111111-1111-4111-8111-111111111111",
        childName: "Zoe",
        avatarUrl: null,
        days: [],
        page: 1,
        pageSize: 10,
        totalDays: 10,
        totalPages: 1
      })
      .mockResolvedValueOnce({
        childId: "11111111-1111-4111-8111-111111111111",
        childName: "Zoe",
        avatarUrl: null,
        days: [],
        page: 1,
        pageSize: 10,
        totalDays: 11,
        totalPages: 2
      })
      .mockResolvedValueOnce({
        childId: "11111111-1111-4111-8111-111111111111",
        childName: "Zoe",
        avatarUrl: null,
        days: [],
        page: 2,
        pageSize: 10,
        totalDays: 11,
        totalPages: 2
      });

    const firstRender = render(<WatchStatsScreen />);

    await waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("navigation", { name: /watch stats pages/i })).not.toBeInTheDocument();

    firstRender.unmount();
    render(<WatchStatsScreen />);

    expect(await screen.findByRole("navigation", { name: /watch stats pages/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "2" }));

    await waitFor(() =>
      expect(apiRequest).toHaveBeenLastCalledWith(expect.stringContaining("page=2"))
    );
  });
});
