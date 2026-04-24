import { and, eq, ne } from "drizzle-orm";

import { buildChildAvatarUrl } from "@/lib/child-avatar";
import type { AuthContext } from "@/server/auth/session";
import type { ThemePreference, SettingsResponse, TimeLimitEndBehavior } from "@/lib/contracts/zoetube";
import { hashSecret, verifySecret } from "@/server/auth/security";
import { getDb } from "@/server/db/client";
import { children, parentUsers } from "@/server/db/schema";
import { HttpError } from "@/server/http";
import { getDailyWatchStatus, normalizeDailyWatchTimezone } from "@/server/services/daily-watch-service";
import { toIsoString } from "@/lib/utils";
import { getSelectedChild } from "@/server/services/child-service";
import { verifyParentPasscode } from "@/server/services/setup-service";

type ProfileSettingsPayload = {
  childId: string;
  childName?: string;
  timeLimitEndBehavior?: TimeLimitEndBehavior;
  timeLimitSoundRepeatSeconds?: number;
  theme?: ThemePreference;
};

type DailyWatchLimitPayload = {
  childId: string;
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

type PasscodePayload = {
  currentPasscode: string;
  passcode: string;
};

type SettingsRow = {
  childId: string;
  childName: string;
  avatarMimeType: string | null;
  avatarUpdatedAt: Date | null;
  email: string;
  passwordHash: string;
  passcodeHash: string;
  timeLimitEndBehavior: string;
  timeLimitSoundRepeatSeconds: number;
  theme: string;
  dailyWatchLimitEnabled: boolean;
  dailyWatchLimitMinutes: number;
  dailyWatchResetTime: string;
  dailyWatchResetTimezone: string;
};

async function resolveSettingsChildId(auth: AuthContext, childId?: string | null) {
  if (childId) {
    return childId;
  }

  const selectedChild = await getSelectedChild(auth.householdId, auth.selectedChildId);
  if (!selectedChild) {
    throw new HttpError("Create a child profile before changing settings.", 400);
  }

  return selectedChild.id;
}

async function getSettingsRow(auth: AuthContext, childId?: string | null) {
  const db = getDb();
  const resolvedChildId = await resolveSettingsChildId(auth, childId);
  const [row] = await db
    .select({
      childId: children.id,
      childName: children.name,
      avatarMimeType: children.avatarMimeType,
      avatarUpdatedAt: children.avatarUpdatedAt,
      email: parentUsers.email,
      passwordHash: parentUsers.passwordHash,
      passcodeHash: parentUsers.passcodeHash,
      timeLimitEndBehavior: children.timeLimitEndBehavior,
      timeLimitSoundRepeatSeconds: children.timeLimitSoundRepeatSeconds,
      theme: children.themePreference,
      dailyWatchLimitEnabled: children.dailyWatchLimitEnabled,
      dailyWatchLimitMinutes: children.dailyWatchLimitMinutes,
      dailyWatchResetTime: children.dailyWatchResetTime,
      dailyWatchResetTimezone: children.dailyWatchResetTimezone
    })
    .from(children)
    .innerJoin(parentUsers, eq(parentUsers.householdId, children.householdId))
    .where(
      and(
        eq(children.id, resolvedChildId),
        eq(children.householdId, auth.householdId),
        eq(parentUsers.id, auth.parentUserId)
      )
    )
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
    childId: row.childId,
    childName: row.childName,
    avatarUrl: buildChildAvatarUrl(row.childId, row.avatarUpdatedAt, Boolean(row.avatarMimeType && row.avatarUpdatedAt)),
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

async function maybeAdoptBrowserTimezone(childId: string, storedTimeZone: string, requestedTimeZone?: string | null) {
  const normalizedRequested = normalizeDailyWatchTimezone(requestedTimeZone);

  if (!requestedTimeZone || storedTimeZone !== "UTC" || normalizedRequested === "UTC") {
    return storedTimeZone;
  }

  const db = getDb();
  await db
    .update(children)
    .set({
      dailyWatchResetTimezone: normalizedRequested,
      updatedAt: new Date()
    })
    .where(eq(children.id, childId));

  return normalizedRequested;
}

export async function getSettings(auth: AuthContext, childId?: string | null, requestedTimeZone?: string | null) {
  const row = await getSettingsRow(auth, childId);
  const resetTimezone = await maybeAdoptBrowserTimezone(row.childId, row.dailyWatchResetTimezone, requestedTimeZone);
  const dailyWatch = await getDailyWatchStatus(auth.householdId, row.childId, {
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
        .update(children)
        .set({
          name: payload.childName,
          updatedAt: now
        })
        .where(and(eq(children.id, payload.childId), eq(children.householdId, auth.householdId)));
    }

    if (payload.theme) {
      await tx
        .update(children)
        .set({
          themePreference: payload.theme,
          updatedAt: now
        })
        .where(and(eq(children.id, payload.childId), eq(children.householdId, auth.householdId)));
    }

    if (payload.timeLimitEndBehavior) {
      await tx
        .update(children)
        .set({
          timeLimitEndBehavior: payload.timeLimitEndBehavior,
          updatedAt: now
        })
        .where(and(eq(children.id, payload.childId), eq(children.householdId, auth.householdId)));
    }

    if (payload.timeLimitSoundRepeatSeconds !== undefined) {
      await tx
        .update(children)
        .set({
          timeLimitSoundRepeatSeconds: payload.timeLimitSoundRepeatSeconds,
          updatedAt: now
        })
        .where(and(eq(children.id, payload.childId), eq(children.householdId, auth.householdId)));
    }
  });

  return getSettings(auth, payload.childId);
}

export async function updateDailyWatchLimit(auth: AuthContext, payload: DailyWatchLimitPayload) {
  const db = getDb();
  const resetTimezone = normalizeDailyWatchTimezone(payload.resetTimezone);

  await db
    .update(children)
    .set({
      dailyWatchLimitEnabled: payload.enabled,
      dailyWatchLimitMinutes: payload.limitMinutes,
      dailyWatchResetTime: payload.resetTime,
      dailyWatchResetTimezone: resetTimezone,
      updatedAt: new Date()
    })
    .where(and(eq(children.id, payload.childId), eq(children.householdId, auth.householdId)));

  return getSettings(auth, payload.childId, resetTimezone);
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

export async function updatePasscode(auth: AuthContext, payload: PasscodePayload) {
  await verifyParentPasscode(auth.parentUserId, payload.currentPasscode);

  const db = getDb();
  await db
    .update(parentUsers)
    .set({
      passcodeHash: await hashSecret(payload.passcode),
      updatedAt: new Date()
    })
    .where(eq(parentUsers.id, auth.parentUserId));

  return getSettings(auth);
}
