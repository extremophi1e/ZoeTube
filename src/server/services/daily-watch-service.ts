import { and, eq } from "drizzle-orm";

import { getDb } from "@/server/db/client";
import { watchSessions } from "@/server/db/schema";

type DailyWatchSettings = {
  enabled: boolean;
  limitMinutes: number;
  resetTime: string;
  resetTimezone: string;
};

type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string) {
  const cached = formatterCache.get(timeZone);
  if (cached) {
    return cached;
  }

  const formatter = new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    month: "2-digit",
    second: "2-digit",
    timeZone,
    year: "numeric"
  });
  formatterCache.set(timeZone, formatter);
  return formatter;
}

export function normalizeDailyWatchTimezone(timeZone: string | null | undefined) {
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

function getZonedParts(date: Date, timeZone: string): ZonedParts {
  const parts = getFormatter(timeZone).formatToParts(date);
  const getPart = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);

  return {
    year: getPart("year"),
    month: getPart("month"),
    day: getPart("day"),
    hour: getPart("hour"),
    minute: getPart("minute"),
    second: getPart("second")
  };
}

function compareParts(left: ZonedParts, right: ZonedParts) {
  const keys: (keyof ZonedParts)[] = ["year", "month", "day", "hour", "minute", "second"];

  for (const key of keys) {
    if (left[key] !== right[key]) {
      return left[key] - right[key];
    }
  }

  return 0;
}

function addDaysToLocalDate(parts: Pick<ZonedParts, "year" | "month" | "day">, days: number) {
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));

  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate()
  };
}

function parseResetTime(resetTime: string) {
  const [hour, minute] = resetTime.split(":").map(Number);
  return { hour, minute };
}

function zonedDateTimeToUtc(target: ZonedParts, timeZone: string) {
  const guess = Date.UTC(target.year, target.month - 1, target.day, target.hour, target.minute, target.second);
  let low = guess - 36 * 60 * 60 * 1000;
  let high = guess + 36 * 60 * 60 * 1000;

  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    const midParts = getZonedParts(new Date(mid), timeZone);

    if (compareParts(midParts, target) < 0) {
      low = mid + 1000;
    } else {
      high = mid;
    }
  }

  return new Date(Math.floor(low / 1000) * 1000);
}

export function getDailyWatchWindow(now: Date, resetTime: string, requestedTimeZone: string) {
  const timeZone = normalizeDailyWatchTimezone(requestedTimeZone);
  const nowParts = getZonedParts(now, timeZone);
  const reset = parseResetTime(resetTime);
  const todayReset = zonedDateTimeToUtc(
    {
      year: nowParts.year,
      month: nowParts.month,
      day: nowParts.day,
      hour: reset.hour,
      minute: reset.minute,
      second: 0
    },
    timeZone
  );

  const startLocalDate =
    now.getTime() >= todayReset.getTime()
      ? nowParts
      : addDaysToLocalDate(nowParts, -1);
  const endLocalDate =
    now.getTime() >= todayReset.getTime()
      ? addDaysToLocalDate(nowParts, 1)
      : nowParts;

  return {
    startedAt: zonedDateTimeToUtc(
      {
        year: startLocalDate.year,
        month: startLocalDate.month,
        day: startLocalDate.day,
        hour: reset.hour,
        minute: reset.minute,
        second: 0
      },
      timeZone
    ),
    endsAt: zonedDateTimeToUtc(
      {
        year: endLocalDate.year,
        month: endLocalDate.month,
        day: endLocalDate.day,
        hour: reset.hour,
        minute: reset.minute,
        second: 0
      },
      timeZone
    ),
    timeZone
  };
}

function getWatchSessionEnd(session: typeof watchSessions.$inferSelect, now: Date) {
  const candidates = [session.endedAt ?? now];

  if (session.timeLimitEndsAt) {
    candidates.push(session.timeLimitEndsAt);
  }

  return new Date(Math.min(...candidates.map((date) => date.getTime())));
}

export async function getDailyWatchStatus(householdId: string, childId: string, settings: DailyWatchSettings, now = new Date()) {
  const window = getDailyWatchWindow(now, settings.resetTime, settings.resetTimezone);
  const db = getDb();
  const sessions = await db
    .select()
    .from(watchSessions)
    .where(and(eq(watchSessions.householdId, householdId), eq(watchSessions.childId, childId)));
  let usedSeconds = 0;

  for (const session of sessions) {
    const segmentStartedAt = new Date(Math.max(session.startedAt.getTime(), window.startedAt.getTime()));
    const segmentEndedAt = new Date(
      Math.min(getWatchSessionEnd(session, now).getTime(), window.endsAt.getTime())
    );

    if (segmentEndedAt.getTime() > segmentStartedAt.getTime()) {
      usedSeconds += Math.floor((segmentEndedAt.getTime() - segmentStartedAt.getTime()) / 1000);
    }
  }

  return {
    enabled: settings.enabled,
    limitMinutes: settings.limitMinutes,
    resetTime: settings.resetTime,
    resetTimezone: window.timeZone,
    windowStartedAt: window.startedAt,
    windowEndsAt: window.endsAt,
    usedSeconds,
    remainingSeconds: settings.limitMinutes * 60 - usedSeconds
  };
}

export function resolveEffectiveTimeLimitSeconds(
  requestedTimeLimitMinutes: number | null,
  dailyLimitOverride: boolean,
  dailyWatchStatus: Awaited<ReturnType<typeof getDailyWatchStatus>>
) {
  if (!dailyWatchStatus.enabled || dailyLimitOverride) {
    return requestedTimeLimitMinutes === null ? null : requestedTimeLimitMinutes * 60;
  }

  const remainingSeconds = Math.max(0, dailyWatchStatus.remainingSeconds);

  if (requestedTimeLimitMinutes === null) {
    return remainingSeconds;
  }

  return Math.min(requestedTimeLimitMinutes * 60, remainingSeconds);
}
