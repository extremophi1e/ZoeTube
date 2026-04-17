import { env } from "@/server/config/env";
import { HttpError } from "@/server/http";

type YouTubeVideosResponse = {
  items?: Array<{
    id?: string;
    snippet?: {
      channelId?: string;
    };
  }>;
};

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

export async function lookupYoutubeChannelLinks(videoIds: string[]) {
  if (!env.youtubeApiKey) {
    throw new HttpError("YOUTUBE_API_KEY is not configured.", 500);
  }

  const dedupedVideoIds = Array.from(new Set(videoIds)).slice(0, 50);
  if (dedupedVideoIds.length === 0) {
    return {};
  }

  const url = new URL("https://www.googleapis.com/youtube/v3/videos");
  url.searchParams.set("part", "snippet");
  url.searchParams.set("id", dedupedVideoIds.join(","));
  url.searchParams.set("key", env.youtubeApiKey);

  const response = await fetchJson<YouTubeVideosResponse>(url);

  return Object.fromEntries(
    (response.items ?? [])
      .filter((item) => item.id && item.snippet?.channelId)
      .map((item) => [item.id!, `https://www.youtube.com/channel/${item.snippet!.channelId!}`])
  );
}
