import { playlistVideoInputSchema } from "@/lib/contracts/zoetube";
import type { PlaylistVideoInput } from "@/lib/contracts/zoetube";
import { normalizeYoutubeThumbnailUrl } from "@/lib/utils";
import { env } from "@/server/config/env";
import { HttpError } from "@/server/http";

type YouTubeVideoResponse = {
  items?: Array<{
    id?: string;
    snippet?: {
      title?: string;
      description?: string;
      channelTitle?: string;
      thumbnails?: {
        default?: { url?: string };
        medium?: { url?: string };
        high?: { url?: string };
        standard?: { url?: string };
        maxres?: { url?: string };
      };
    };
    contentDetails?: {
      duration?: string;
    };
    status?: {
      embeddable?: boolean;
    };
  }>;
};

const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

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

function ensureYoutubeVideoId(candidate: string | null | undefined) {
  if (!candidate || !YOUTUBE_VIDEO_ID_PATTERN.test(candidate)) {
    throw new HttpError("Paste a valid YouTube video URL or 11-character video ID.", 400);
  }

  return candidate;
}

export function extractYoutubeVideoId(source: string) {
  const trimmed = source.trim();
  if (YOUTUBE_VIDEO_ID_PATTERN.test(trimmed)) {
    return trimmed;
  }

  const normalizedSource = /^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(normalizedSource);
  } catch {
    throw new HttpError("Paste a valid YouTube video URL or 11-character video ID.", 400);
  }

  const hostname = url.hostname.replace(/^www\./, "").toLowerCase();
  if (hostname === "youtu.be") {
    return ensureYoutubeVideoId(url.pathname.split("/").filter(Boolean)[0]);
  }

  if (hostname.endsWith("youtube.com")) {
    if (url.pathname === "/watch") {
      return ensureYoutubeVideoId(url.searchParams.get("v"));
    }

    const [, section, id] = url.pathname.split("/");
    if (section === "embed" || section === "shorts" || section === "live") {
      return ensureYoutubeVideoId(id);
    }
  }

  throw new HttpError("Paste a valid YouTube video URL or 11-character video ID.", 400);
}

async function fetchYoutubeJson<T>(url: URL) {
  const response = await fetch(url, {
    next: { revalidate: 0 }
  });

  if (!response.ok) {
    const message = await response.text();
    throw new HttpError(`External API request failed: ${message}`, 502);
  }

  return response.json() as Promise<T>;
}

export async function resolveYoutubeVideoInput(source: string): Promise<PlaylistVideoInput> {
  if (!env.youtubeApiKey) {
    throw new HttpError("YOUTUBE_API_KEY is not configured.", 500);
  }

  const youtubeVideoId = extractYoutubeVideoId(source);
  const url = new URL("https://www.googleapis.com/youtube/v3/videos");
  url.searchParams.set("part", "snippet,contentDetails,status");
  url.searchParams.set("id", youtubeVideoId);
  url.searchParams.set("key", env.youtubeApiKey);

  const response = await fetchYoutubeJson<YouTubeVideoResponse>(url);
  const item = response.items?.find((video) => video.id === youtubeVideoId && video.status?.embeddable);

  if (!item) {
    throw new HttpError("That YouTube video could not be found or is not embeddable.", 404);
  }

  const parsed = playlistVideoInputSchema.safeParse({
    youtubeVideoId,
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
    durationSeconds: parseIso8601Duration(item.contentDetails?.duration)
  });

  if (!parsed.success) {
    throw new HttpError(parsed.error.issues[0]?.message ?? "Unable to read the YouTube video details.", 400);
  }

  return parsed.data;
}
