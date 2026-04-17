import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { PlaylistCarousel } from "@/features/player/playlist-carousel";

const videos = [
  {
    id: "11111111-1111-1111-1111-111111111111",
    youtubeVideoId: "abc123",
    title: "Alpha",
    channelTitle: "Channel A",
    description: "",
    thumbnailUrl: "https://example.com/1.jpg",
    durationSeconds: 61,
    sortOrder: 0
  },
  {
    id: "22222222-2222-2222-2222-222222222222",
    youtubeVideoId: "def456",
    title: "Beta",
    channelTitle: "Channel B",
    description: "",
    thumbnailUrl: "https://example.com/2.jpg",
    durationSeconds: 120,
    sortOrder: 1
  }
];

describe("PlaylistCarousel", () => {
  it("renders thumbnail buttons and lets the user jump to another item", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    render(<PlaylistCarousel currentIndex={0} onClose={vi.fn()} onSelect={onSelect} open videos={videos} />);

    expect(screen.queryByText("Alpha")).not.toBeInTheDocument();
    expect(screen.queryByText("Beta")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Play Beta" }));

    expect(onSelect).toHaveBeenCalledWith(1);
  });

  it("closes when the user taps the overlay outside the thumbnails", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(<PlaylistCarousel currentIndex={0} onClose={onClose} onSelect={vi.fn()} open videos={videos} />);

    await user.click(screen.getByLabelText("Playlist browser overlay"));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
