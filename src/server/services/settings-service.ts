import { and, eq, ne } from "drizzle-orm";

import type { AuthContext } from "@/server/auth/session";
import type { ThemePreference, SettingsResponse, TimeLimitEndBehavior } from "@/lib/contracts/zoetube";
import { hashSecret, verifySecret } from "@/server/auth/security";
import { getDb } from "@/server/db/client";
import { households, parentUsers } from "@/server/db/schema";
import { HttpError } from "@/server/http";
import { getDailyWatchStatus, normalizeDailyWatchTimezone } from "@/server/services/daily-watch-service";
import { toIsoString } from "@/lib/utils";

type ProfileSettingsPayload = {
  childName?: string;
  timeLimitEndBehavior?: TimeLimitEndBehavior;
  timeLimitSoundRepeatSeconds?: number;
  theme?: ThemePreference;
};

type DailyWatchLimitPayload = {
  enabled: boolean;
  limitMinutes: number;
  resetTime: string;
  resetTimezone: string;
};

type EmailPayload = {
  currentPassword: string;
  email: string;
};

type PasswordPayload = {
  currentPassword: string;
  password: string;
};

type SettingsRow = {
  childName: string;
  email: string;
  passwordHash: string;
  timeLimitEndBehavior: string;
  timeLimitSoundRepeatSeconds: number;
  theme: string;
  dailyWatchLimitEnabled: boolean;
  dailyWatchLimitMinutes: number;
  dailyWatchResetTime: string;
  dailyWatchResetTimezone: string;
};

async function getSettingsRow(auth: AuthContext) {
  const db = getDb();
  const [row] = await db
    .select({
      childName: households.childName,
      email: parentUsers.email,
      passwordHash: parentUsers.passwordHash,
      timeLimitEndBehavior: parentUsers.timeLimitEndBehavior,
      timeLimitSoundRepeatSeconds: parentUsers.timeLimitSoundRepeatSeconds,
      theme: parentUsers.themePreference,
      dailyWatchLimitEnabled: parentUsers.dailyWatchLimitEnabled,
      dailyWatchLimitMinutes: parentUsers.dailyWatchLimitMinutes,
      dailyWatchResetTime: parentUsers.dailyWatchResetTime,
      dailyWatchResetTimezone: parentUsers.dailyWatchResetTimezone
    })
    .from(parentUsers)
    .innerJoin(households, eq(households.id, parentUsers.householdId))
    .where(and(eq(parentUsers.id, auth.parentUserId), eq(parentUsers.householdId, auth.householdId)))
    .limit(1);

  if (!row) {
    throw new HttpError("Parent account not found.", 404);
  }

  return row;
}

function normalizeTheme(theme: string): ThemePreference {
  return theme === "blue" ? "blue" : "pink";
}

function normalizeTimeLimitEndBehavior(behavior: string): TimeLimitEndBehavior {
  return behavior === "sound" || behavior === "sound_screen" || behavior === "nothing" ? behavior : "screen";
}

function serializeSettingsResponse(
  row: SettingsRow,
  dailyWatch: Awaited<ReturnType<typeof getDailyWatchStatus>>
): SettingsResponse {
  return {
    childName: row.childName,
    email: row.email,
    theme: normalizeTheme(row.theme),
    timeLimitEndBehavior: normalizeTimeLimitEndBehavior(row.timeLimitEndBehavior),
    timeLimitSoundRepeatSeconds: row.timeLimitSoundRepeatSeconds,
    dailyWatch: {
      enabled: dailyWatch.enabled,
      limitMinutes: dailyWatch.limitMinutes,
      resetTime: dailyWatch.resetTime,
      resetTimezone: dailyWatch.resetTimezone,
      windowStartedAt: toIsoString(dailyWatch.windowStartedAt),
      windowEndsAt: toIsoString(dailyWatch.windowEndsAt),
      usedSeconds: dailyWatch.usedSeconds,
      remainingSeconds: dailyWatch.remainingSeconds
    }
  };
}

async function maybeAdoptBrowserTimezone(auth: AuthContext, storedTimeZone: string, requestedTimeZone?: string | null) {
  const normalizedRequested = normalizeDailyWatchTimezone(requestedTimeZone);

  if (!requestedTimeZone || storedTimeZone !== "UTC" || normalizedRequested === "UTC") {
    return storedTimeZone;
  }

  const db = getDb();
  await db
    .update(parentUsers)
    .set({
      dailyWatchResetTimezone: normalizedRequested,
      updatedAt: new Date()
    })
    .where(eq(parentUsers.id, auth.parentUserId));

  return normalizedRequested;
}

export async function getSettings(auth: AuthContext, requestedTimeZone?: string | null) {
  const row = await getSettingsRow(auth);
  const resetTimezone = await maybeAdoptBrowserTimezone(auth, row.dailyWatchResetTimezone, requestedTimeZone);
  const dailyWatch = await getDailyWatchStatus(auth.householdId, {
    enabled: row.dailyWatchLimitEnabled,
    limitMinutes: row.dailyWatchLimitMinutes,
    resetTime: row.dailyWatchResetTime,
    resetTimezone
  });

  return serializeSettingsResponse(
    {
      ...row,
      dailyWatchResetTimezone: resetTimezone
    },
    dailyWatch
  );
}

export async function updateProfileSettings(auth: AuthContext, payload: ProfileSettingsPayload) {
  const db = getDb();
  const now = new Date();

  await db.transaction(async (tx) => {
    if (payload.childName) {
      await tx
        .update(households)
        .set({
          childName: payload.childName,
          updatedAt: now
        })
        .where(eq(households.id, auth.householdId));
    }

    if (payload.theme) {
      await tx
        .update(parentUsers)
        .set({
          themePreference: payload.theme,
          updatedAt: now
        })
        .where(eq(parentUsers.id, auth.parentUserId));
    }

    if (payload.timeLimitEndBehavior) {
      await tx
        .update(parentUsers)
        .set({
          timeLimitEndBehavior: payload.timeLimitEndBehavior,
          updatedAt: now
        })
        .where(eq(parentUsers.id, auth.parentUserId));
    }

    if (payload.timeLimitSoundRepeatSeconds !== undefined) {
      await tx
        .update(parentUsers)
        .set({
          timeLimitSoundRepeatSeconds: payload.timeLimitSoundRepeatSeconds,
          updatedAt: now
        })
        .where(eq(parentUsers.id, auth.parentUserId));
    }
  });

  return getSettings(auth);
}

export async function updateDailyWatchLimit(auth: AuthContext, payload: DailyWatchLimitPayload) {
  const db = getDb();
  const resetTimezone = normalizeDailyWatchTimezone(payload.resetTimezone);

  await db
    .update(parentUsers)
    .set({
      dailyWatchLimitEnabled: payload.enabled,
      dailyWatchLimitMinutes: payload.limitMinutes,
      dailyWatchResetTime: payload.resetTime,
      dailyWatchResetTimezone: resetTimezone,
      updatedAt: new Date()
    })
    .where(eq(parentUsers.id, auth.parentUserId));

  return getSettings(auth, resetTimezone);
}

export async function updateEmail(auth: AuthContext, payload: EmailPayload) {
  const db = getDb();
  const row = await getSettingsRow(auth);
  const isValidPassword = await verifySecret(row.passwordHash, payload.currentPassword);

  if (!isValidPassword) {
    throw new HttpError("Current password is incorrect.", 401);
  }

  const email = payload.email.toLowerCase();
  const [existing] = await db
    .select({ id: parentUsers.id })
    .from(parentUsers)
    .where(and(eq(parentUsers.email, email), ne(parentUsers.id, auth.parentUserId)))
    .limit(1);

  if (existing) {
    throw new HttpError("That email is already in use.", 409);
  }

  await db
    .update(parentUsers)
    .set({
      email,
      updatedAt: new Date()
    })
    .where(eq(parentUsers.id, auth.parentUserId));

  return getSettings(auth);
}

export async function updatePassword(auth: AuthContext, payload: PasswordPayload) {
  const row = await getSettingsRow(auth);
  const isValidPassword = await verifySecret(row.passwordHash, payload.currentPassword);

  if (!isValidPassword) {
    throw new HttpError("Current password is incorrect.", 401);
  }

  const db = getDb();
  await db
    .update(parentUsers)
    .set({
      passwordHash: await hashSecret(payload.password),
      updatedAt: new Date()
    })
    .where(eq(parentUsers.id, auth.parentUserId));

  return getSettings(auth);
}
