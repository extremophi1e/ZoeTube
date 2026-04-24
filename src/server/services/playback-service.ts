import { and, eq } from "drizzle-orm";

import type { NavigatePlaybackPayload, PlaybackSession } from "@/lib/contracts/zoetube";
import { computeTimeLimitEndsAtFromSeconds, isTimeLimitExpired } from "@/lib/time-limit";
import { timeLimitBehaviorShowsScreen } from "@/lib/time-limit-end-behavior";
import { shuffleStartIndex, toIsoString, wrapIndex } from "@/lib/utils";
import { getDb } from "@/server/db/client";
import { children, parentUsers, playbackSessions, playlists, playlistVideos, watchSessions } from "@/server/db/schema";
import { HttpError } from "@/server/http";
import {
  getDailyWatchStatus,
  normalizeDailyWatchTimezone,
  resolveEffectiveTimeLimitSeconds
} from "@/server/services/daily-watch-service";
import { closeWatchSession, createWatchSession, getWatchSessionTimeLimitProgress } from "@/server/services/watch-stats-service";

type PlaybackLimitSnapshot = {
  dailyLimitOverride: boolean;
  dailyLimitWindowEndsAt: Date | null;
  dailyLimitWindowStartedAt: Date | null;
  remainingTimeLimitSeconds: number | null;
  requestedTimeLimitMinutes: number | null;
  timeLimitEndsAt: Date | null;
  timeLimitMinutes: number | null;
  timeLimitSeconds: number | null;
  timeLimitStartedAt: Date | null;
};

type SelectPlaybackOptions = {
  accessibleChildId?: string | null;
  dailyLimitOverride?: boolean;
  dailyWatchResetTimezone?: string | null;
  requestedTimeLimitMinutes?: number | null;
  startIndex?: number;
};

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
  limit: PlaybackLimitSnapshot
): PlaybackSession {
  const normalizedIndex = wrapIndex(currentIndex, videos.length);
  const currentVideo = videos[normalizedIndex];

  return {
    playlistId: playlist.id,
    playlistName: playlist.name,
    watchSessionId,
    requestedTimeLimitMinutes: limit.requestedTimeLimitMinutes,
    timeLimitMinutes: limit.timeLimitMinutes,
    timeLimitSeconds: limit.timeLimitSeconds,
    remainingTimeLimitSeconds: limit.remainingTimeLimitSeconds,
    timeLimitStartedAt: limit.timeLimitStartedAt ? toIsoString(limit.timeLimitStartedAt) : null,
    timeLimitEndsAt: limit.timeLimitEndsAt ? toIsoString(limit.timeLimitEndsAt) : null,
    timeLimitExpired:
      limit.remainingTimeLimitSeconds !== null ? limit.remainingTimeLimitSeconds <= 0 : isTimeLimitExpired(limit.timeLimitEndsAt),
    dailyLimitOverride: limit.dailyLimitOverride,
    dailyLimitWindowStartedAt: limit.dailyLimitWindowStartedAt ? toIsoString(limit.dailyLimitWindowStartedAt) : null,
    dailyLimitWindowEndsAt: limit.dailyLimitWindowEndsAt ? toIsoString(limit.dailyLimitWindowEndsAt) : null,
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
  const timeLimitProgress =
    session.watchSessionId && session.timeLimitSeconds !== null
      ? await getWatchSessionTimeLimitProgress(householdId, session.watchSessionId)
      : {
          remainingSeconds: session.timeLimitSeconds,
          timeLimitExpired: false
        };
  return buildPlaybackSession(
    playlist,
    videos,
    session.currentIndex,
    session.startedAt,
    session.updatedAt,
    session.watchSessionId,
    {
      requestedTimeLimitMinutes: session.requestedTimeLimitMinutes,
      remainingTimeLimitSeconds: timeLimitProgress.remainingSeconds,
      timeLimitMinutes: session.timeLimitMinutes,
      timeLimitSeconds: session.timeLimitSeconds,
      timeLimitStartedAt: session.timeLimitStartedAt,
      timeLimitEndsAt: session.timeLimitEndsAt,
      dailyLimitOverride: session.dailyLimitOverride,
      dailyLimitWindowStartedAt: session.dailyLimitWindowStartedAt,
      dailyLimitWindowEndsAt: session.dailyLimitWindowEndsAt
    }
  );
}

export async function selectPlaylistForPlayback(
  householdId: string,
  parentUserId: string,
  playlistId: string,
  options: SelectPlaybackOptions = {}
) {
  const db = getDb();
  const { playlist, videos } = await getPlayablePlaylist(householdId, playlistId);

  if (options.accessibleChildId && playlist.childId !== options.accessibleChildId) {
    throw new HttpError("Child mode is locked to a different child.", 403);
  }

  const normalizedStartIndex =
    options.startIndex === undefined ? shuffleStartIndex(videos.length) : wrapIndex(options.startIndex, videos.length);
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
  const [settings] = await db
    .select({
      dailyWatchLimitEnabled: children.dailyWatchLimitEnabled,
      dailyWatchLimitMinutes: children.dailyWatchLimitMinutes,
      dailyWatchResetTime: children.dailyWatchResetTime,
      dailyWatchResetTimezone: children.dailyWatchResetTimezone,
      timeLimitEndBehavior: children.timeLimitEndBehavior
    })
    .from(children)
    .innerJoin(parentUsers, eq(parentUsers.householdId, children.householdId))
    .where(
      and(
        eq(children.id, playlist.childId),
        eq(children.householdId, householdId),
        eq(parentUsers.id, parentUserId)
      )
    )
    .limit(1);

  if (!settings) {
    throw new HttpError("Child profile not found.", 404);
  }

  let resetTimezone = settings.dailyWatchResetTimezone;
  const requestedTimezone = normalizeDailyWatchTimezone(options.dailyWatchResetTimezone);
  if (options.dailyWatchResetTimezone && resetTimezone === "UTC" && requestedTimezone !== "UTC") {
    resetTimezone = requestedTimezone;
    await db
      .update(children)
      .set({
        dailyWatchResetTimezone: resetTimezone,
        updatedAt: now
      })
      .where(and(eq(children.id, playlist.childId), eq(children.householdId, householdId)));
  }

  const dailyWatchStatus = await getDailyWatchStatus(
    householdId,
    playlist.childId,
    {
      enabled: settings.dailyWatchLimitEnabled,
      limitMinutes: settings.dailyWatchLimitMinutes,
      resetTime: settings.dailyWatchResetTime,
      resetTimezone
    },
    now
  );
  const requestedTimeLimitMinutes = options.requestedTimeLimitMinutes ?? null;
  const dailyLimitOverride = options.dailyLimitOverride ?? false;
  const effectiveTimeLimitSeconds = resolveEffectiveTimeLimitSeconds(
    requestedTimeLimitMinutes,
    dailyLimitOverride,
    dailyWatchStatus
  );
  const timeLimitStartedAt = effectiveTimeLimitSeconds === null ? null : now;
  const timeLimitEndsAt =
    effectiveTimeLimitSeconds === null ? null : computeTimeLimitEndsAtFromSeconds(now, effectiveTimeLimitSeconds);
  const timeLimitMinutes = effectiveTimeLimitSeconds === null ? null : Math.ceil(effectiveTimeLimitSeconds / 60);
  const watchSession = await createWatchSession(householdId, playlist.childId, playlist.id, playlist.name, {
    requestedTimeLimitMinutes,
    timeLimitSeconds: effectiveTimeLimitSeconds,
    timeLimitEndsAt,
    timeLimitEnforced: timeLimitBehaviorShowsScreen(settings.timeLimitEndBehavior),
    dailyLimitOverride,
    dailyLimitWindowStartedAt: dailyWatchStatus.windowStartedAt,
    dailyLimitWindowEndsAt: dailyWatchStatus.windowEndsAt
  });

  if (existing) {
    await db
      .update(playbackSessions)
      .set({
        playlistId,
        childId: playlist.childId,
        watchSessionId: watchSession.id,
        currentVideoId: currentVideo.id,
        currentIndex: normalizedStartIndex,
        requestedTimeLimitMinutes,
        timeLimitMinutes,
        timeLimitSeconds: effectiveTimeLimitSeconds,
        timeLimitStartedAt,
        timeLimitEndsAt,
        dailyLimitOverride,
        dailyLimitWindowStartedAt: dailyWatchStatus.windowStartedAt,
        dailyLimitWindowEndsAt: dailyWatchStatus.windowEndsAt,
        startedAt: now,
        updatedAt: now
      })
      .where(eq(playbackSessions.householdId, householdId));
  } else {
    await db.insert(playbackSessions).values({
      householdId,
      childId: playlist.childId,
      playlistId,
      watchSessionId: watchSession.id,
      currentVideoId: currentVideo.id,
      currentIndex: normalizedStartIndex,
      requestedTimeLimitMinutes,
      timeLimitMinutes,
      timeLimitSeconds: effectiveTimeLimitSeconds,
      timeLimitStartedAt,
      timeLimitEndsAt,
      dailyLimitOverride,
      dailyLimitWindowStartedAt: dailyWatchStatus.windowStartedAt,
      dailyLimitWindowEndsAt: dailyWatchStatus.windowEndsAt,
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

  let timeLimitEnforced = true;
  if (session.watchSessionId) {
    const [watchSession] = await db
      .select({
        timeLimitEnforced: watchSessions.timeLimitEnforced
      })
      .from(watchSessions)
      .where(and(eq(watchSessions.id, session.watchSessionId), eq(watchSessions.householdId, householdId)))
      .limit(1);

    timeLimitEnforced = watchSession?.timeLimitEnforced ?? true;
  }

  const timeLimitProgress =
    session.watchSessionId && session.timeLimitSeconds !== null
      ? await getWatchSessionTimeLimitProgress(householdId, session.watchSessionId)
      : {
          remainingSeconds: session.timeLimitSeconds,
          timeLimitExpired: false
        };

  if (timeLimitEnforced && timeLimitProgress.timeLimitExpired) {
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
    {
      requestedTimeLimitMinutes: session.requestedTimeLimitMinutes,
      remainingTimeLimitSeconds: timeLimitProgress.remainingSeconds,
      timeLimitMinutes: session.timeLimitMinutes,
      timeLimitSeconds: session.timeLimitSeconds,
      timeLimitStartedAt: session.timeLimitStartedAt,
      timeLimitEndsAt: session.timeLimitEndsAt,
      dailyLimitOverride: session.dailyLimitOverride,
      dailyLimitWindowStartedAt: session.dailyLimitWindowStartedAt,
      dailyLimitWindowEndsAt: session.dailyLimitWindowEndsAt
    }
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
