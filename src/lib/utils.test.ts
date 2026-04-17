import { describe, expect, it } from "vitest";

import { normalizeYoutubeThumbnailUrl, wrapIndex } from "@/lib/utils";

describe("wrapIndex", () => {
  it("wraps forward indices back to the start", () => {
    expect(wrapIndex(4, 4)).toBe(0);
    expect(wrapIndex(5, 4)).toBe(1);
  });

  it("wraps negative indices to the end", () => {
    expect(wrapIndex(-1, 4)).toBe(3);
    expect(wrapIndex(-2, 4)).toBe(2);
  });
});

describe("normalizeYoutubeThumbnailUrl", () => {
  it("converts letterboxed YouTube thumbnail variants to mqdefault", () => {
    expect(normalizeYoutubeThumbnailUrl("https://i.ytimg.com/vi/abc123/hqdefault.jpg")).toBe(
      "https://i.ytimg.com/vi/abc123/mqdefault.jpg"
    );
    expect(normalizeYoutubeThumbnailUrl("https://img.youtube.com/vi/abc123/sddefault.webp")).toBe(
      "https://img.youtube.com/vi/abc123/mqdefault.webp"
    );
  });

  it("leaves non-YouTube thumbnail URLs unchanged", () => {
    expect(normalizeYoutubeThumbnailUrl("https://example.com/thumb.jpg")).toBe("https://example.com/thumb.jpg");
  });
});
