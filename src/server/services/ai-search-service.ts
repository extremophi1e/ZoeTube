import { and, asc, desc, eq, gte } from "drizzle-orm";

import { aiSearchCandidateSchema } from "@/lib/contracts/zoetube";
import type { AiSearchCandidate } from "@/lib/contracts/zoetube";
import { normalizeYoutubeThumbnailUrl } from "@/lib/utils";
import { env } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { aiSearchCandidates, aiSearchRuns, playlistVideos, playlists } from "@/server/db/schema";
import { HttpError } from "@/server/http";

const MIN_ELIGIBLE_SEARCH_RESULTS = 20;
const YOUTUBE_SEARCH_PAGE_SIZE = 50;
const MAX_YOUTUBE_SEARCH_PAGES = 3;
const SEARCH_CACHE_WINDOW_DAYS = 7;

type YouTubeSearchResponse = {
  items?: Array<{
    id?: { videoId?: string };
  }>;
  nextPageToken?: string;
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

async function getPlaylistYoutubeVideoIds(householdId: string, playlistId: string | undefined) {
  if (!playlistId) {
    return new Set<string>();
  }

  const db = getDb();
  const rows = await db
    .select({
      youtubeVideoId: playlistVideos.youtubeVideoId
    })
    .from(playlistVideos)
    .innerJoin(playlists, eq(playlists.id, playlistVideos.playlistId))
    .where(and(eq(playlists.id, playlistId), eq(playlists.householdId, householdId)));

  return new Set(rows.map((row) => row.youtubeVideoId));
}

export function excludeAlreadyApprovedVideos(candidates: AiSearchCandidate[], approvedYoutubeVideoIds: Set<string>) {
  if (approvedYoutubeVideoIds.size === 0) {
    return candidates;
  }

  return candidates.filter((candidate) => !approvedYoutubeVideoIds.has(candidate.youtubeVideoId));
}

async function getCachedAiSearchResult(householdId: string, query: string, approvedYoutubeVideoIds: Set<string>) {
  const db = getDb();
  const normalizedQuery = normalizeAiSearchQuery(query);
  const cacheCutoff = new Date(Date.now() - SEARCH_CACHE_WINDOW_DAYS * 24 * 60 * 60 * 1000);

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

  const parsedCandidates = cachedCandidates
    .map((candidate) => aiSearchCandidateSchema.safeParse(candidate))
    .filter((candidate) => candidate.success)
    .map((candidate) => candidate.data);

  return excludeAlreadyApprovedVideos(parsedCandidates, approvedYoutubeVideoIds);
}

export function rankYoutubeCandidates(query: string, candidates: AiSearchCandidate[]) {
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
        ...candidate,
        score: clampScore((youtubeOrderScore * 0.55) + (textMatch * 0.27) + kidsBoost + durationBoost),
        reason: "Ranked from YouTube results using query relevance and child-friendly heuristics."
      };
    })
    .sort((left, right) => right.score - left.score);
}

async function fetchYoutubeVideoDetails(videoIds: string[]) {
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

async function fetchYoutubeCandidates(query: string, approvedYoutubeVideoIds: Set<string>) {
  if (!env.youtubeApiKey) {
    throw new HttpError("YOUTUBE_API_KEY is not configured.", 500);
  }

  const candidates: Awaited<ReturnType<typeof fetchYoutubeVideoDetails>> = [];
  const seenVideoIds = new Set<string>(approvedYoutubeVideoIds);
  let nextPageToken: string | undefined;

  for (let page = 0; page < MAX_YOUTUBE_SEARCH_PAGES && candidates.length < MIN_ELIGIBLE_SEARCH_RESULTS; page += 1) {
    const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
    searchUrl.searchParams.set("part", "id");
    searchUrl.searchParams.set("type", "video");
    searchUrl.searchParams.set("safeSearch", "strict");
    searchUrl.searchParams.set("videoEmbeddable", "true");
    searchUrl.searchParams.set("maxResults", String(YOUTUBE_SEARCH_PAGE_SIZE));
    searchUrl.searchParams.set("regionCode", "US");
    searchUrl.searchParams.set("q", query);
    searchUrl.searchParams.set("key", env.youtubeApiKey);

    if (nextPageToken) {
      searchUrl.searchParams.set("pageToken", nextPageToken);
    }

    const searchResults = await fetchJson<YouTubeSearchResponse>(searchUrl);
    const videoIds = Array.from(
      new Set(searchResults.items?.map((item) => item.id?.videoId).filter(Boolean) as string[])
    ).filter((videoId) => {
      if (seenVideoIds.has(videoId)) {
        return false;
      }

      seenVideoIds.add(videoId);
      return true;
    });

    candidates.push(...(await fetchYoutubeVideoDetails(videoIds)));
    nextPageToken = searchResults.nextPageToken;

    if (!nextPageToken) {
      break;
    }
  }

  return candidates;
}

export async function searchAndRankVideos(householdId: string, query: string, playlistId?: string) {
  const approvedYoutubeVideoIds = await getPlaylistYoutubeVideoIds(householdId, playlistId);
  const cached = await getCachedAiSearchResult(householdId, query, approvedYoutubeVideoIds);
  if (cached && cached.length >= MIN_ELIGIBLE_SEARCH_RESULTS) {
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
    .returning({ id: aiSearchRuns.id });

  try {
    const rawCandidates = await fetchYoutubeCandidates(query, approvedYoutubeVideoIds);
    const parsedCandidates = rawCandidates
      .map((candidate) =>
        aiSearchCandidateSchema.safeParse({
          ...candidate,
          score: 0.5,
          reason: "Fetched from YouTube."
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
        candidates: [] as AiSearchCandidate[],
        rankingSource: "youtube" as const,
        warning: null
      };
    }

    const rankedCandidates = rankYoutubeCandidates(query, parsedCandidates);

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
      rankingSource: "youtube" as const,
      warning: null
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
