import { and, eq } from "drizzle-orm";

import type { NavigatePlaybackPayload, PlaybackSession } from "@/lib/contracts/zoetube";
import { computeTimeLimitEndsAt, isTimeLimitExpired } from "@/lib/time-limit";
import { shuffleStartIndex, toIsoString, wrapIndex } from "@/lib/utils";
import { getDb } from "@/server/db/client";
import { playbackSessions, playlists, playlistVideos } from "@/server/db/schema";
import { HttpError } from "@/server/http";
import { closeWatchSession, createWatchSession } from "@/server/services/watch-stats-service";

async function getPlayablePlaylist(householdId: string, playlistId: string) {
  const db = getDb();
  const [playlist] = await db
    .select()
    .from(playlists)
    .where(and(eq(playlists.id, playlistId), eq(playlists.householdId, householdId)))
    .limit(1);

  if (!playlist) {
    throw new HttpError("Playlist not found.", 404);
  }

  const videos = await db
    .select()
    .from(playlistVideos)
    .where(eq(playlistVideos.playlistId, playlistId))
    .orderBy(playlistVideos.sortOrder);

  if (videos.length === 0) {
    throw new HttpError("Add at least one approved video before starting playback.", 400);
  }

  return { playlist, videos };
}

function buildPlaybackSession(
  playlist: typeof playlists.$inferSelect,
  videos: (typeof playlistVideos.$inferSelect)[],
  currentIndex: number,
  startedAt: Date,
  updatedAt: Date,
  watchSessionId: string | null,
  timeLimitMinutes: number | null,
  timeLimitStartedAt: Date | null,
  timeLimitEndsAt: Date | null
): PlaybackSession {
  const normalizedIndex = wrapIndex(currentIndex, videos.length);
  const currentVideo = videos[normalizedIndex];

  return {
    playlistId: playlist.id,
    playlistName: playlist.name,
    watchSessionId,
    timeLimitMinutes,
    timeLimitStartedAt: timeLimitStartedAt ? toIsoString(timeLimitStartedAt) : null,
    timeLimitEndsAt: timeLimitEndsAt ? toIsoString(timeLimitEndsAt) : null,
    timeLimitExpired: isTimeLimitExpired(timeLimitEndsAt),
    currentVideoId: currentVideo.id,
    currentYoutubeVideoId: currentVideo.youtubeVideoId,
    currentIndex: normalizedIndex,
    startedAt: toIsoString(startedAt),
    updatedAt: toIsoString(updatedAt),
    videos: videos.map((video) => ({
      id: video.id,
      youtubeVideoId: video.youtubeVideoId,
      title: video.title,
      channelTitle: video.channelTitle,
      description: video.description,
      thumbnailUrl: video.thumbnailUrl,
      durationSeconds: video.durationSeconds,
      sortOrder: video.sortOrder
    }))
  };
}

export async function getPlaybackSession(householdId: string): Promise<PlaybackSession | null> {
  const db = getDb();
  const [session] = await db
    .select()
    .from(playbackSessions)
    .where(eq(playbackSessions.householdId, householdId))
    .limit(1);

  if (!session) {
    return null;
  }

  const { playlist, videos } = await getPlayablePlaylist(householdId, session.playlistId);
  return buildPlaybackSession(
    playlist,
    videos,
    session.currentIndex,
    session.startedAt,
    session.updatedAt,
    session.watchSessionId,
    session.timeLimitMinutes,
    session.timeLimitStartedAt,
    session.timeLimitEndsAt
  );
}

export async function selectPlaylistForPlayback(
  householdId: string,
  playlistId: string,
  startIndex?: number,
  timeLimitMinutes?: number | null
) {
  const db = getDb();
  const { playlist, videos } = await getPlayablePlaylist(householdId, playlistId);
  const normalizedStartIndex = startIndex === undefined ? shuffleStartIndex(videos.length) : wrapIndex(startIndex, videos.length);
  const currentVideo = videos[normalizedStartIndex];

  const [existing] = await db
    .select()
    .from(playbackSessions)
    .where(eq(playbackSessions.householdId, householdId))
    .limit(1);

  if (existing?.watchSessionId) {
    await closeWatchSession(householdId, existing.watchSessionId);
  }

  const now = new Date();
  const normalizedTimeLimitMinutes = timeLimitMinutes ?? null;
  const timeLimitStartedAt = normalizedTimeLimitMinutes ? now : null;
  const timeLimitEndsAt = normalizedTimeLimitMinutes
    ? computeTimeLimitEndsAt(now, normalizedTimeLimitMinutes)
    : null;
  const watchSession = await createWatchSession(householdId, playlist.id, playlist.name, timeLimitEndsAt);

  if (existing) {
    await db
      .update(playbackSessions)
      .set({
        playlistId,
        watchSessionId: watchSession.id,
        currentVideoId: currentVideo.id,
        currentIndex: normalizedStartIndex,
        timeLimitMinutes: normalizedTimeLimitMinutes,
        timeLimitStartedAt,
        timeLimitEndsAt,
        startedAt: now,
        updatedAt: now
      })
      .where(eq(playbackSessions.householdId, householdId));
  } else {
    await db.insert(playbackSessions).values({
      householdId,
      playlistId,
      watchSessionId: watchSession.id,
      currentVideoId: currentVideo.id,
      currentIndex: normalizedStartIndex,
      timeLimitMinutes: normalizedTimeLimitMinutes,
      timeLimitStartedAt,
      timeLimitEndsAt,
      startedAt: now,
      updatedAt: now
    });
  }

  return getPlaybackSession(householdId);
}

export async function navigatePlayback(householdId: string, payload: NavigatePlaybackPayload) {
  const db = getDb();
  const [session] = await db
    .select()
    .from(playbackSessions)
    .where(eq(playbackSessions.householdId, householdId))
    .limit(1);

  if (!session) {
    throw new HttpError("No active playlist is selected.", 404);
  }

  if (isTimeLimitExpired(session.timeLimitEndsAt)) {
    throw new HttpError("The viewing time limit has ended.", 403);
  }

  const { playlist, videos } = await getPlayablePlaylist(householdId, session.playlistId);

  let nextIndex = session.currentIndex;

  if (payload.direction === "next") {
    nextIndex = wrapIndex(session.currentIndex + 1, videos.length);
  } else if (payload.direction === "previous") {
    nextIndex = wrapIndex(session.currentIndex - 1, videos.length);
  } else if (payload.direction === "jump") {
    if (payload.targetIndex === undefined || payload.targetIndex >= videos.length) {
      throw new HttpError("Requested video index is out of range.", 400);
    }
    nextIndex = payload.targetIndex;
  }

  const currentVideo = videos[nextIndex];
  await db
    .update(playbackSessions)
    .set({
      currentVideoId: currentVideo.id,
      currentIndex: nextIndex,
      updatedAt: new Date()
    })
    .where(eq(playbackSessions.householdId, householdId));

  return buildPlaybackSession(
    playlist,
    videos,
    nextIndex,
    session.startedAt,
    new Date(),
    session.watchSessionId,
    session.timeLimitMinutes,
    session.timeLimitStartedAt,
    session.timeLimitEndsAt
  );
}

export async function clearPlaybackSession(householdId: string) {
  const db = getDb();
  const [session] = await db
    .select()
    .from(playbackSessions)
    .where(eq(playbackSessions.householdId, householdId))
    .limit(1);

  if (session?.watchSessionId) {
    await closeWatchSession(householdId, session.watchSessionId);
  }

  await db.delete(playbackSessions).where(eq(playbackSessions.householdId, householdId));
}
