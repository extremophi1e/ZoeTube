import { describe, expect, it } from "vitest";

import { extractYoutubeVideoId } from "@/server/services/youtube-video-service";

describe("extractYoutubeVideoId", () => {
  it("accepts a raw YouTube video id", () => {
    expect(extractYoutubeVideoId("dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("extracts ids from common YouTube URL formats", () => {
    expect(extractYoutubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractYoutubeVideoId("youtu.be/dQw4w9WgXcQ?t=4")).toBe("dQw4w9WgXcQ");
    expect(extractYoutubeVideoId("https://youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(extractYoutubeVideoId("youtube.com/embed/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });
});
