import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { and, asc, desc, eq, gte } from "drizzle-orm";
import { z } from "zod";

import { aiSearchCandidateSchema } from "@/lib/contracts/zoetube";
import type { AiSearchCandidate } from "@/lib/contracts/zoetube";
import { normalizeYoutubeThumbnailUrl } from "@/lib/utils";
import { env } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { aiSearchCandidates, aiSearchRuns } from "@/server/db/schema";
import { HttpError } from "@/server/http";

const rankingSchema = z.object({
  picks: z
    .array(
      z.object({
        youtubeVideoId: z.string(),
        score: z.number().min(0).max(1),
        reason: z.string().min(1)
      })
    )
    .min(1)
    .max(10)
});

const YOUTUBE_SEARCH_RESULTS_LIMIT = 24;
const OPENAI_RANKING_CANDIDATE_LIMIT = 20;
const OPENAI_DESCRIPTION_MAX_LENGTH = 180;
const AI_SEARCH_CACHE_WINDOW_DAYS = 7;

type YouTubeSearchResponse = {
  items?: Array<{
    id?: { videoId?: string };
  }>;
};

type YouTubeVideosResponse = {
  items?: Array<{
    id?: string;
    snippet?: {
      title?: string;
      description?: string;
      channelTitle?: string;
      thumbnails?: {
        maxres?: { url?: string };
        high?: { url?: string };
        medium?: { url?: string };
        standard?: { url?: string };
        default?: { url?: string };
      };
    };
    contentDetails?: {
      duration?: string;
    };
    status?: {
      embeddable?: boolean;
      madeForKids?: boolean;
    };
  }>;
};

let openAiClient: OpenAI | null = null;

function getOpenAiClient() {
  if (!env.openAiApiKey) {
    return null;
  }

  if (!openAiClient) {
    openAiClient = new OpenAI({
      apiKey: env.openAiApiKey
    });
  }

  return openAiClient;
}

function parseIso8601Duration(duration: string | undefined) {
  if (!duration) {
    return null;
  }

  const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) {
    return null;
  }

  const [, hours, minutes, seconds] = match;
  return (Number(hours ?? 0) * 3600) + (Number(minutes ?? 0) * 60) + Number(seconds ?? 0);
}

async function fetchJson<T>(url: URL) {
  const response = await fetch(url, {
    next: { revalidate: 0 }
  });

  if (!response.ok) {
    const message = await response.text();
    throw new HttpError(`External API request failed: ${message}`, 502);
  }

  return response.json() as Promise<T>;
}

function normalizeTokens(value: string) {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);
}

export function normalizeAiSearchQuery(query: string) {
  return query
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function clampScore(value: number) {
  return Math.max(0, Math.min(1, value));
}

async function getCachedAiSearchResult(householdId: string, query: string) {
  const db = getDb();
  const normalizedQuery = normalizeAiSearchQuery(query);
  const cacheCutoff = new Date(Date.now() - AI_SEARCH_CACHE_WINDOW_DAYS * 24 * 60 * 60 * 1000);

  const [cachedRun] = await db
    .select({
      id: aiSearchRuns.id
    })
    .from(aiSearchRuns)
    .where(
      and(
        eq(aiSearchRuns.householdId, householdId),
        eq(aiSearchRuns.query, normalizedQuery),
        eq(aiSearchRuns.status, "completed"),
        gte(aiSearchRuns.completedAt, cacheCutoff)
      )
    )
    .orderBy(desc(aiSearchRuns.completedAt))
    .limit(1);

  if (!cachedRun) {
    return null;
  }

  const cachedCandidates = await db
    .select({
      youtubeVideoId: aiSearchCandidates.youtubeVideoId,
      title: aiSearchCandidates.title,
      channelTitle: aiSearchCandidates.channelTitle,
      description: aiSearchCandidates.description,
      thumbnailUrl: aiSearchCandidates.thumbnailUrl,
      durationSeconds: aiSearchCandidates.durationSeconds,
      score: aiSearchCandidates.modelScore,
      reason: aiSearchCandidates.reason,
      madeForKids: aiSearchCandidates.madeForKids
    })
    .from(aiSearchCandidates)
    .where(eq(aiSearchCandidates.aiSearchRunId, cachedRun.id))
    .orderBy(asc(aiSearchCandidates.rankOrder));

  if (cachedCandidates.length === 0) {
    return null;
  }

  return cachedCandidates
    .map((candidate) => aiSearchCandidateSchema.safeParse(candidate))
    .filter((candidate) => candidate.success)
    .map((candidate) => candidate.data);
}

export function buildFallbackRanking(query: string, candidates: AiSearchCandidate[], warning: string) {
  const queryTokens = normalizeTokens(query);

  return candidates
    .map((candidate, index) => {
      const haystack = `${candidate.title} ${candidate.description} ${candidate.channelTitle}`;
      const candidateTokens = new Set(normalizeTokens(haystack));
      const queryMatchCount = queryTokens.filter((token) => candidateTokens.has(token)).length;
      const textMatch = queryTokens.length === 0 ? 0.5 : queryMatchCount / queryTokens.length;
      const youtubeOrderScore = 1 - index / Math.max(candidates.length, 1);
      const kidsBoost = candidate.madeForKids ? 0.12 : 0;
      const durationBoost =
        candidate.durationSeconds !== null && candidate.durationSeconds >= 60 && candidate.durationSeconds <= 900 ? 0.06 : 0;

      return {
        youtubeVideoId: candidate.youtubeVideoId,
        score: clampScore((youtubeOrderScore * 0.55) + (textMatch * 0.27) + kidsBoost + durationBoost),
        reason: `${warning} Showing a fallback ranking based on YouTube relevance and child-friendly heuristics.`
      };
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, 10);
}

async function rankCandidates(query: string, candidates: AiSearchCandidate[]) {
  const client = getOpenAiClient();
  if (!client) {
    return {
      picks: buildFallbackRanking(query, candidates, "OpenAI ranking is not configured."),
      rankingSource: "youtube_fallback" as const,
      warning: "OpenAI ranking is not configured. Showing a YouTube-based fallback ranking."
    };
  }

  try {
    return {
      picks: await rankCandidatesWithOpenAi(query, candidates),
      rankingSource: "openai" as const,
      warning: null
    };
  } catch (error) {
    const warning =
      error instanceof Error && "code" in error && error.code === "insufficient_quota"
        ? "OpenAI quota is currently exhausted."
        : "OpenAI ranking is temporarily unavailable.";

    return {
      picks: buildFallbackRanking(query, candidates, warning),
      rankingSource: "youtube_fallback" as const,
      warning: `${warning} Showing a YouTube-based fallback ranking instead.`
    };
  }
}

async function fetchYoutubeCandidates(query: string) {
  if (!env.youtubeApiKey) {
    throw new HttpError("YOUTUBE_API_KEY is not configured.", 500);
  }

  const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
  searchUrl.searchParams.set("part", "id");
  searchUrl.searchParams.set("type", "video");
  searchUrl.searchParams.set("safeSearch", "strict");
  searchUrl.searchParams.set("videoEmbeddable", "true");
  searchUrl.searchParams.set("maxResults", String(YOUTUBE_SEARCH_RESULTS_LIMIT));
  searchUrl.searchParams.set("regionCode", "US");
  searchUrl.searchParams.set("q", query);
  searchUrl.searchParams.set("key", env.youtubeApiKey);

  const searchResults = await fetchJson<YouTubeSearchResponse>(searchUrl);
  const videoIds = Array.from(
    new Set(searchResults.items?.map((item) => item.id?.videoId).filter(Boolean) as string[])
  );

  if (videoIds.length === 0) {
    return [];
  }

  const videosUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
  videosUrl.searchParams.set("part", "snippet,contentDetails,status");
  videosUrl.searchParams.set("id", videoIds.join(","));
  videosUrl.searchParams.set("key", env.youtubeApiKey);

  const videosResponse = await fetchJson<YouTubeVideosResponse>(videosUrl);

  return (videosResponse.items ?? [])
    .filter((item) => item.id && item.status?.embeddable)
    .map((item) => ({
      youtubeVideoId: item.id!,
      title: item.snippet?.title ?? "Untitled video",
      channelTitle: item.snippet?.channelTitle ?? "Unknown channel",
      description: item.snippet?.description ?? "",
      thumbnailUrl: normalizeYoutubeThumbnailUrl(
        item.snippet?.thumbnails?.maxres?.url ??
          item.snippet?.thumbnails?.medium?.url ??
          item.snippet?.thumbnails?.high?.url ??
          item.snippet?.thumbnails?.standard?.url ??
          item.snippet?.thumbnails?.default?.url ??
          "https://placehold.co/640x360/png"
      ),
      durationSeconds: parseIso8601Duration(item.contentDetails?.duration),
      madeForKids: item.status?.madeForKids ?? false
    }));
}

async function rankCandidatesWithOpenAi(query: string, candidates: AiSearchCandidate[]) {
  const client = getOpenAiClient();
  if (!client) {
    return candidates.slice(0, 10).map((candidate, index) => ({
      youtubeVideoId: candidate.youtubeVideoId,
      score: Number((1 - index * 0.05).toFixed(2)),
      reason: "Picked from YouTube's embeddable top results because OpenAI ranking is not configured."
    }));
  }

  const completion = await client.chat.completions.parse({
    model: env.openAiModel,
    messages: [
      {
        role: "system",
        content:
          "You rank YouTube videos for a parent-controlled kid playlist. Prioritize query relevance, educational value, calm tone, likely safety for kids, and broad usefulness. Return exactly up to 10 best candidates."
      },
      {
        role: "user",
        content: JSON.stringify({
          query,
          candidates: candidates.slice(0, OPENAI_RANKING_CANDIDATE_LIMIT).map((candidate) => ({
            youtubeVideoId: candidate.youtubeVideoId,
            title: candidate.title,
            channelTitle: candidate.channelTitle,
            description: candidate.description.slice(0, OPENAI_DESCRIPTION_MAX_LENGTH),
            durationSeconds: candidate.durationSeconds,
            madeForKids: candidate.madeForKids ?? false
          }))
        })
      }
    ],
    response_format: zodResponseFormat(rankingSchema, "zoetube_candidate_ranking")
  });

  const parsed = completion.choices[0]?.message.parsed;
  if (!parsed) {
    throw new HttpError("OpenAI did not return a usable ranking.", 502);
  }

  return parsed.picks;
}

export async function searchAndRankVideos(householdId: string, query: string) {
  const cached = await getCachedAiSearchResult(householdId, query);
  if (cached) {
    return {
      runId: "cached",
      candidates: cached,
      rankingSource: "cache" as const,
      warning: null
    };
  }

  const db = getDb();
  const normalizedQuery = normalizeAiSearchQuery(query);

  const [run] = await db
    .insert(aiSearchRuns)
    .values({
      householdId,
      query: normalizedQuery,
      status: "searching"
    })
    .$returningId();

  try {
    const rawCandidates = await fetchYoutubeCandidates(query);
    const parsedCandidates = rawCandidates
      .map((candidate) =>
        aiSearchCandidateSchema.safeParse({
          ...candidate,
          score: 0.5,
          reason: "Candidate fetched from YouTube."
        })
      )
      .filter((candidate) => candidate.success)
      .map((candidate) => candidate.data);

    if (parsedCandidates.length === 0) {
      await db
        .update(aiSearchRuns)
        .set({
          status: "completed",
          completedAt: new Date()
        })
        .where(eq(aiSearchRuns.id, run.id));

      return {
        runId: run.id,
        candidates: [] as AiSearchCandidate[]
      };
    }

    const rankingResult = await rankCandidates(query, parsedCandidates);
    const rankedCandidates = rankingResult.picks
      .map((pick) => {
        const source = parsedCandidates.find((candidate) => candidate.youtubeVideoId === pick.youtubeVideoId);
        if (!source) {
          return null;
        }

        return {
          ...source,
          score: pick.score,
          reason: pick.reason
        };
      })
      .filter((candidate): candidate is AiSearchCandidate => candidate !== null)
      .slice(0, 10);

    if (rankedCandidates.length > 0) {
      await db.insert(aiSearchCandidates).values(
        rankedCandidates.map((candidate, index) => ({
          aiSearchRunId: run.id,
          youtubeVideoId: candidate.youtubeVideoId,
          title: candidate.title,
          channelTitle: candidate.channelTitle,
          description: candidate.description,
          thumbnailUrl: candidate.thumbnailUrl,
          durationSeconds: candidate.durationSeconds,
          modelScore: candidate.score,
          reason: candidate.reason,
          rankOrder: index,
          madeForKids: candidate.madeForKids ?? false
        }))
      );
    }

    await db
      .update(aiSearchRuns)
      .set({
        status: "completed",
        completedAt: new Date()
      })
      .where(eq(aiSearchRuns.id, run.id));

    return {
      runId: run.id,
      candidates: rankedCandidates,
      rankingSource: rankingResult.rankingSource,
      warning: rankingResult.warning
    };
  } catch (error) {
    await db
      .update(aiSearchRuns)
      .set({
        status: "failed",
        completedAt: new Date()
      })
      .where(eq(aiSearchRuns.id, run.id));

    throw error;
  }
}
