import { describe, expect, it } from "vitest";

import { buildFallbackRanking, normalizeAiSearchQuery } from "@/server/services/ai-search-service";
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

describe("buildFallbackRanking", () => {
  it("prefers query-relevant, child-friendly candidates", () => {
    const ranking = buildFallbackRanking("calm kids dinosaur learning videos", candidates, "OpenAI unavailable.");

    expect(ranking).toHaveLength(3);
    expect(ranking[0].youtubeVideoId).toBe("dino-1");
    expect(ranking[1].youtubeVideoId).toBe("dino-2");
    expect(ranking[0].reason).toContain("OpenAI unavailable.");
  });

  it("limits the fallback list to 10 candidates", () => {
    const manyCandidates = Array.from({ length: 15 }, (_, index) => ({
      ...candidates[0],
      youtubeVideoId: `video-${index}`
    }));

    const ranking = buildFallbackRanking("dinosaurs", manyCandidates, "OpenAI unavailable.");

    expect(ranking).toHaveLength(10);
  });
});

describe("normalizeAiSearchQuery", () => {
  it("normalizes whitespace and casing for cache reuse", () => {
    expect(normalizeAiSearchQuery("  Calm   Dino SONGS  ")).toBe("calm dino songs");
  });
});
