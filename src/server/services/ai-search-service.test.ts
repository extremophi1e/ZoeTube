import { describe, expect, it } from "vitest";

import {
  excludeAlreadyApprovedVideos,
  normalizeAiSearchQuery,
  rankYoutubeCandidates
} from "@/server/services/ai-search-service";
import type { AiSearchCandidate } from "@/lib/contracts/zoetube";

const candidates: AiSearchCandidate[] = [
  {
    youtubeVideoId: "dino-1",
    title: "Calm dinosaur learning for kids",
    channelTitle: "Museum Kids",
    description: "Dinosaurs, learning, and calm preschool facts.",
    thumbnailUrl: "https://example.com/1.jpg",
    durationSeconds: 240,
    score: 0.5,
    reason: "seed",
    madeForKids: true
  },
  {
    youtubeVideoId: "cars-1",
    title: "Fast cars compilation",
    channelTitle: "Cars Now",
    description: "Engines and races.",
    thumbnailUrl: "https://example.com/2.jpg",
    durationSeconds: 1200,
    score: 0.5,
    reason: "seed",
    madeForKids: false
  },
  {
    youtubeVideoId: "dino-2",
    title: "Kids dinosaur song",
    channelTitle: "Sing Along",
    description: "A gentle song about dinosaurs for toddlers.",
    thumbnailUrl: "https://example.com/3.jpg",
    durationSeconds: 180,
    score: 0.5,
    reason: "seed",
    madeForKids: true
  }
];

describe("rankYoutubeCandidates", () => {
  it("prefers query-relevant, child-friendly candidates", () => {
    const ranking = rankYoutubeCandidates("calm kids dinosaur learning videos", candidates);

    expect(ranking).toHaveLength(3);
    expect(ranking[0].youtubeVideoId).toBe("dino-1");
    expect(ranking[1].youtubeVideoId).toBe("dino-2");
    expect(ranking[0].reason).toContain("YouTube results");
  });

  it("returns all ranked candidates", () => {
    const manyCandidates = Array.from({ length: 15 }, (_, index) => ({
      ...candidates[0],
      youtubeVideoId: `video-${index}`
    }));

    const ranking = rankYoutubeCandidates("dinosaurs", manyCandidates);

    expect(ranking).toHaveLength(15);
  });
});

describe("normalizeAiSearchQuery", () => {
  it("normalizes whitespace and casing for cache reuse", () => {
    expect(normalizeAiSearchQuery("  Calm   Dino SONGS  ")).toBe("calm dino songs");
  });
});

describe("excludeAlreadyApprovedVideos", () => {
  it("removes videos already approved in the active playlist", () => {
    const filtered = excludeAlreadyApprovedVideos(candidates, new Set(["cars-1"]));

    expect(filtered.map((candidate) => candidate.youtubeVideoId)).toEqual(["dino-1", "dino-2"]);
  });
});
