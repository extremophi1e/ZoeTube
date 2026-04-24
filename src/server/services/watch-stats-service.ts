import { and, asc, desc, eq, isNull } from "drizzle-orm";

import type { WatchHeartbeatPayload, WatchStatsDay, WatchStopPayload } from "@/lib/contracts/zoetube";
import { getDb } from "@/server/db/client";
import { playlistVideos, watchPlaybackIntervals, watchSessions } from "@/server/db/schema";
import { HttpError } from "@/server/http";

export const WATCH_HEARTBEAT_INTERVAL_MS = 10_000;
export const WATCH_ABANDONED_CAP_MS = 20_000;
export const WATCH_STATS_PAGE_SIZE = 10;

type WatchInterval = typeof watchPlaybackIntervals.$inferSelect;
type WatchSession = typeof watchSessions.$inferSelect;

type CreateWatchSessionOptions = {
  dailyLimitOverride?: boolean;
  dailyLimitWindowEndsAt?: Date | null;
  dailyLimitWindowStartedAt?: Date | null;
  requestedTimeLimitMinutes?: number | null;
  timeLimitEndsAt?: Date | null;
  timeLimitEnforced?: boolean;
  timeLimitSeconds?: number | null;
};

type DayAccumulator = {
  date: string;
  totalWatchSeconds: number;
  totalWatchSessions: number;
  videos: Map<string, { youtubeVideoId: string; thumbnailUrl: string; totalWatchSeconds: number }>;
  playlists: Map<string, { playlistId: string; name: string }>;
};

const dateFormatters = new Map<string, Intl.DateTimeFormat>();

function getDateFormatter(timeZone: string) {
  const cached = dateFormatters.get(timeZone);
  if (cached) {
    return cached;
  }

  const formatter = new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    month: "2-digit",
    timeZone,
    year: "numeric"
  });
  dateFormatters.set(timeZone, formatter);
  return formatter;
}

export function normalizeStatsTimeZone(timeZone: string | null | undefined) {
  if (!timeZone) {
    return "UTC";
  }

  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
    return timeZone;
  } catch {
    return "UTC";
  }
}

export function formatDateInTimeZone(date: Date, timeZone: string) {
  const parts = getDateFormatter(timeZone).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "0000";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";

  return `${year}-${month}-${day}`;
}

function findNextDateBoundary(date: Date, timeZone: string) {
  const currentDateKey = formatDateInTimeZone(date, timeZone);
  let low = date.getTime() + 1;
  let high = date.getTime() + 36 * 60 * 60 * 1000;

  while (formatDateInTimeZone(new Date(high), timeZone) === currentDateKey) {
    high += 36 * 60 * 60 * 1000;
  }

  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (formatDateInTimeZone(new Date(mid), timeZone) === currentDateKey) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }

  return new Date(low);
}

export function splitIntervalByDate(startedAt: Date, endedAt: Date, timeZone: string) {
  const segments: { date: string; seconds: number }[] = [];
  let cursor = startedAt;

  while (cursor.getTime() < endedAt.getTime()) {
    const date = formatDateInTimeZone(cursor, timeZone);
    const nextBoundary = findNextDateBoundary(cursor, timeZone);
    const segmentEnd = new Date(Math.min(endedAt.getTime(), nextBoundary.getTime()));
    const seconds = Math.floor((segmentEnd.getTime() - cursor.getTime()) / 1000);

    if (seconds > 0) {
      segments.push({ date, seconds });
    }

    cursor = segmentEnd.getTime() <= cursor.getTime() ? new Date(cursor.getTime() + 1000) : segmentEnd;
  }

  return segments;
}

export function getEffectiveWatchIntervalEnd(
  startedAt: Date,
  lastHeartbeatAt: Date,
  endedAt: Date | null,
  now: Date,
  hardCapAt: Date | null = null
) {
  const rawEnd = endedAt ?? now;
  const cappedEnd = new Date(lastHeartbeatAt.getTime() + WATCH_ABANDONED_CAP_MS);
  const capTimes = [rawEnd.getTime(), cappedEnd.getTime()];

  if (hardCapAt) {
    capTimes.push(hardCapAt.getTime());
  }

  const effectiveEnd = new Date(Math.min(...capTimes));

  if (effectiveEnd.getTime() < startedAt.getTime()) {
    return startedAt;
  }

  return effectiveEnd;
}

function getEffectiveIntervalEnd(interval: WatchInterval, now: Date, hardCapAt: Date | null = null) {
  return getEffectiveWatchIntervalEnd(
    interval.startedAt,
    interval.lastHeartbeatAt,
    interval.endedAt,
    now,
    hardCapAt
  );
}

export function getWatchIntervalConsumedSeconds(interval: WatchInterval, now: Date, hardCapAt: Date | null = null) {
  const endedAt = getEffectiveIntervalEnd(interval, now, hardCapAt);
  return Math.max(0, Math.floor((endedAt.getTime() - interval.startedAt.getTime()) / 1000));
}

function getTimeLimitHardCap(session: Pick<WatchSession, "timeLimitEndsAt" | "timeLimitEnforced">) {
  return session.timeLimitEnforced ? session.timeLimitEndsAt : null;
}

async function getWatchSession(householdId: string, watchSessionId: string) {
  const db = getDb();
  const [session] = await db
    .select()
    .from(watchSessions)
    .where(and(eq(watchSessions.id, watchSessionId), eq(watchSessions.householdId, householdId)))
    .limit(1);

  if (!session) {
    throw new HttpError("Watch session not found.", 404);
  }

  return session;
}

async function getActiveInterval(householdId: string, watchSessionId: string) {
  const db = getDb();
  const [activeInterval] = await db
    .select()
    .from(watchPlaybackIntervals)
    .where(
      and(
        eq(watchPlaybackIntervals.householdId, householdId),
        eq(watchPlaybackIntervals.watchSessionId, watchSessionId),
        isNull(watchPlaybackIntervals.endedAt)
      )
    )
    .orderBy(desc(watchPlaybackIntervals.startedAt))
    .limit(1);

  return activeInterval ?? null;
}

export async function createWatchSession(
  householdId: string,
  childId: string,
  playlistId: string,
  playlistName: string,
  options: CreateWatchSessionOptions = {}
) {
  const db = getDb();
  const now = new Date();
  const [watchSession] = await db
    .insert(watchSessions)
    .values({
      householdId,
      childId,
      playlistId,
      playlistName,
      requestedTimeLimitMinutes: options.requestedTimeLimitMinutes ?? null,
      timeLimitSeconds: options.timeLimitSeconds ?? null,
      timeLimitEndsAt: options.timeLimitEndsAt ?? null,
      timeLimitEnforced: options.timeLimitEnforced ?? true,
      dailyLimitOverride: options.dailyLimitOverride ?? false,
      dailyLimitWindowStartedAt: options.dailyLimitWindowStartedAt ?? null,
      dailyLimitWindowEndsAt: options.dailyLimitWindowEndsAt ?? null,
      startedAt: now
    })
    .returning({
      id: watchSessions.id,
      startedAt: watchSessions.startedAt
    });

  if (!watchSession) {
    throw new HttpError("Unable to create watch session.", 500);
  }

  return watchSession;
}

export async function closeWatchSession(householdId: string, watchSessionId: string, now = new Date()) {
  const db = getDb();
  const session = await getWatchSession(householdId, watchSessionId);
  const activeInterval = await getActiveInterval(householdId, watchSessionId);

  await db.transaction(async (tx) => {
    if (activeInterval) {
      await tx
        .update(watchPlaybackIntervals)
        .set({
          endedAt: getEffectiveIntervalEnd(activeInterval, now, getTimeLimitHardCap(session)),
          updatedAt: now
        })
        .where(eq(watchPlaybackIntervals.id, activeInterval.id));
    }

    await tx
      .update(watchSessions)
      .set({
        endedAt: now
      })
      .where(and(eq(watchSessions.id, watchSessionId), eq(watchSessions.householdId, householdId)));
  });
}

export async function getWatchSessionTimeLimitProgress(householdId: string, watchSessionId: string, now = new Date()) {
  const db = getDb();
  const session = await getWatchSession(householdId, watchSessionId);

  if (session.timeLimitSeconds === null) {
    return {
      remainingSeconds: null,
      timeLimitExpired: false
    };
  }

  const intervals = await db
    .select()
    .from(watchPlaybackIntervals)
    .where(and(eq(watchPlaybackIntervals.householdId, householdId), eq(watchPlaybackIntervals.watchSessionId, watchSessionId)))
    .orderBy(asc(watchPlaybackIntervals.startedAt));

  const consumedSeconds = intervals.reduce((total, interval) => total + getWatchIntervalConsumedSeconds(interval, now), 0);
  const remainingSeconds = Math.max(0, session.timeLimitSeconds - consumedSeconds);

  return {
    remainingSeconds,
    timeLimitExpired: remainingSeconds <= 0
  };
}

export async function recordWatchHeartbeat(householdId: string, payload: WatchHeartbeatPayload) {
  const db = getDb();
  const session = await getWatchSession(householdId, payload.watchSessionId);
  const now = new Date();

  const timeLimitHardCap = getTimeLimitHardCap(session);

  if (session.endedAt || (timeLimitHardCap && timeLimitHardCap.getTime() <= now.getTime())) {
    return { tracked: false };
  }

  const [currentVideo] = await db
    .select()
    .from(playlistVideos)
    .where(and(eq(playlistVideos.id, payload.playlistVideoId), eq(playlistVideos.playlistId, session.playlistId)))
    .limit(1);

  const activeInterval = await getActiveInterval(householdId, payload.watchSessionId);
  const youtubeVideoId = currentVideo?.youtubeVideoId ?? payload.youtubeVideoId;
  const thumbnailUrl = currentVideo?.thumbnailUrl ?? payload.thumbnailUrl;

  await db.transaction(async (tx) => {
    if (activeInterval?.playlistVideoId === payload.playlistVideoId) {
      await tx
        .update(watchPlaybackIntervals)
        .set({
          lastHeartbeatAt: now,
          updatedAt: now
        })
        .where(eq(watchPlaybackIntervals.id, activeInterval.id));
      return;
    }

    if (activeInterval) {
      await tx
        .update(watchPlaybackIntervals)
        .set({
          endedAt: getEffectiveIntervalEnd(activeInterval, now, timeLimitHardCap),
          updatedAt: now
        })
        .where(eq(watchPlaybackIntervals.id, activeInterval.id));
    }

    await tx.insert(watchPlaybackIntervals).values({
      householdId,
      childId: session.childId,
      watchSessionId: session.id,
      playlistId: session.playlistId,
      playlistName: session.playlistName,
      playlistVideoId: payload.playlistVideoId,
      youtubeVideoId,
      thumbnailUrl,
      startedAt: now,
      lastHeartbeatAt: now,
      updatedAt: now
    });
  });

  return { tracked: true };
}

export async function stopWatchHeartbeat(householdId: string, payload: WatchStopPayload) {
  const session = await getWatchSession(householdId, payload.watchSessionId);
  const db = getDb();
  const now = new Date();
  const activeInterval = await getActiveInterval(householdId, payload.watchSessionId);

  if (!activeInterval) {
    return { stopped: false };
  }

  await db
    .update(watchPlaybackIntervals)
    .set({
      endedAt: getEffectiveIntervalEnd(activeInterval, now, getTimeLimitHardCap(session)),
      updatedAt: now
    })
    .where(eq(watchPlaybackIntervals.id, activeInterval.id));

  return { stopped: true };
}

function getOrCreateDay(days: Map<string, DayAccumulator>, date: string) {
  const existing = days.get(date);
  if (existing) {
    return existing;
  }

  const day: DayAccumulator = {
    date,
    totalWatchSeconds: 0,
    totalWatchSessions: 0,
    videos: new Map(),
    playlists: new Map()
  };
  days.set(date, day);
  return day;
}

function addSessionToDay(days: Map<string, DayAccumulator>, session: WatchSession, timeZone: string) {
  const day = getOrCreateDay(days, formatDateInTimeZone(session.startedAt, timeZone));
  day.totalWatchSessions += 1;
  day.playlists.set(session.playlistId, {
    playlistId: session.playlistId,
    name: session.playlistName
  });
}

function addIntervalToDays(
  days: Map<string, DayAccumulator>,
  interval: WatchInterval,
  now: Date,
  timeZone: string,
  hardCapAt: Date | null
) {
  const endedAt = getEffectiveIntervalEnd(interval, now, hardCapAt);

  for (const segment of splitIntervalByDate(interval.startedAt, endedAt, timeZone)) {
    const day = getOrCreateDay(days, segment.date);
    day.totalWatchSeconds += segment.seconds;

    const existingVideo = day.videos.get(interval.youtubeVideoId);
    if (existingVideo) {
      existingVideo.totalWatchSeconds += segment.seconds;
    } else {
      day.videos.set(interval.youtubeVideoId, {
        youtubeVideoId: interval.youtubeVideoId,
        thumbnailUrl: interval.thumbnailUrl,
        totalWatchSeconds: segment.seconds
      });
    }

    day.playlists.set(interval.playlistId, {
      playlistId: interval.playlistId,
      name: interval.playlistName
    });
  }
}

export async function getWatchStats(
  householdId: string,
  childId: string,
  requestedTimeZone: string | null | undefined,
  requestedPage = 1
) {
  const db = getDb();
  const timeZone = normalizeStatsTimeZone(requestedTimeZone);
  const now = new Date();
  const days = new Map<string, DayAccumulator>();

  const [sessionRows, intervalRows] = await Promise.all([
    db
      .select()
      .from(watchSessions)
      .where(and(eq(watchSessions.householdId, householdId), eq(watchSessions.childId, childId)))
      .orderBy(desc(watchSessions.startedAt)),
    db
      .select()
      .from(watchPlaybackIntervals)
      .where(and(eq(watchPlaybackIntervals.householdId, householdId), eq(watchPlaybackIntervals.childId, childId)))
      .orderBy(asc(watchPlaybackIntervals.startedAt))
  ]);

  for (const session of sessionRows) {
    addSessionToDay(days, session, timeZone);
  }

  const sessionsById = new Map(sessionRows.map((session) => [session.id, session]));

  for (const interval of intervalRows) {
    const session = sessionsById.get(interval.watchSessionId);
    addIntervalToDays(days, interval, now, timeZone, session ? getTimeLimitHardCap(session) : null);
  }

  const sortedDays = Array.from(days.values())
    .sort((left, right) => right.date.localeCompare(left.date))
    .map(
      (day): WatchStatsDay => ({
        date: day.date,
        totalWatchSeconds: day.totalWatchSeconds,
        totalWatchSessions: day.totalWatchSessions,
        videos: Array.from(day.videos.values()),
        playlists: Array.from(day.playlists.values())
      })
    );
  const totalDays = sortedDays.length;
  const totalPages = Math.max(1, Math.ceil(totalDays / WATCH_STATS_PAGE_SIZE));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const startIndex = (page - 1) * WATCH_STATS_PAGE_SIZE;

  return {
    days: sortedDays.slice(startIndex, startIndex + WATCH_STATS_PAGE_SIZE),
    page,
    pageSize: WATCH_STATS_PAGE_SIZE,
    totalDays,
    totalPages
  };
}
