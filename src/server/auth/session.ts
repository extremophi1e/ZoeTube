import { cookies } from "next/headers";
import { and, eq } from "drizzle-orm";

import type { ThemePreference, TimeLimitEndBehavior } from "@/lib/contracts/zoetube";
import { env } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { authSessions, households, parentUsers, passcodeUnlockSessions } from "@/server/db/schema";
import { HttpError } from "@/server/http";
import { addDays, addMinutes, createSessionToken, hashToken } from "@/server/auth/security";

export const AUTH_COOKIE_NAME = "zoetube_session";
export const PASSCODE_COOKIE_NAME = "zoetube_passcode";

const baseCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: env.isProduction,
  path: "/"
};

export type AuthContext = {
  householdId: string;
  householdName: string;
  childName: string;
  parentUserId: string;
  email: string;
  theme: ThemePreference;
  timeLimitEndBehavior: TimeLimitEndBehavior;
  timeLimitSoundRepeatSeconds: number;
};

async function deleteSessionRecord(table: typeof authSessions | typeof passcodeUnlockSessions, token: string) {
  const db = getDb();
  await db.delete(table).where(eq(table.tokenHash, hashToken(token)));
}

export async function createAuthSession(parentUserId: string) {
  const db = getDb();
  const token = createSessionToken();
  const expiresAt = addDays(env.sessionTtlDays);

  await db.insert(authSessions).values({
    parentUserId,
    tokenHash: hashToken(token),
    expiresAt
  });

  return { token, expiresAt };
}

export async function createPasscodeUnlockSession(parentUserId: string) {
  const db = getDb();
  const token = createSessionToken();
  const expiresAt = addMinutes(env.passcodeSessionMinutes);

  await db.insert(passcodeUnlockSessions).values({
    parentUserId,
    tokenHash: hashToken(token),
    expiresAt
  });

  return { token, expiresAt };
}

export async function resolveAuthContext(): Promise<AuthContext | null> {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(AUTH_COOKIE_NAME)?.value;

  if (!sessionToken) {
    return null;
  }

  const db = getDb();
  const [record] = await db
    .select({
      parentUserId: parentUsers.id,
      email: parentUsers.email,
      householdId: households.id,
      householdName: households.name,
      childName: households.childName,
      theme: parentUsers.themePreference,
      timeLimitEndBehavior: parentUsers.timeLimitEndBehavior,
      timeLimitSoundRepeatSeconds: parentUsers.timeLimitSoundRepeatSeconds,
      expiresAt: authSessions.expiresAt
    })
    .from(authSessions)
    .innerJoin(parentUsers, eq(parentUsers.id, authSessions.parentUserId))
    .innerJoin(households, eq(households.id, parentUsers.householdId))
    .where(eq(authSessions.tokenHash, hashToken(sessionToken)))
    .limit(1);

  if (!record) {
    return null;
  }

  if (record.expiresAt.getTime() <= Date.now()) {
    await deleteSessionRecord(authSessions, sessionToken);
    return null;
  }

  return {
    householdId: record.householdId,
    householdName: record.householdName,
    childName: record.childName,
    parentUserId: record.parentUserId,
    email: record.email,
    theme: record.theme === "blue" ? "blue" : "pink",
    timeLimitEndBehavior:
      record.timeLimitEndBehavior === "sound" ||
      record.timeLimitEndBehavior === "sound_screen" ||
      record.timeLimitEndBehavior === "nothing"
        ? record.timeLimitEndBehavior
        : "screen",
    timeLimitSoundRepeatSeconds: record.timeLimitSoundRepeatSeconds
  };
}

export async function requireAuthContext() {
  const context = await resolveAuthContext();
  if (!context) {
    throw new HttpError("You must log in first.", 401);
  }

  return context;
}

export async function getPasscodeStatus(parentUserId: string) {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(PASSCODE_COOKIE_NAME)?.value;

  if (!sessionToken) {
    return { unlocked: false, expiresAt: null };
  }

  const db = getDb();
  const [record] = await db
    .select({
      expiresAt: passcodeUnlockSessions.expiresAt
    })
    .from(passcodeUnlockSessions)
    .where(
      and(
        eq(passcodeUnlockSessions.tokenHash, hashToken(sessionToken)),
        eq(passcodeUnlockSessions.parentUserId, parentUserId)
      )
    )
    .limit(1);

  if (!record) {
    return { unlocked: false, expiresAt: null };
  }

  if (record.expiresAt.getTime() <= Date.now()) {
    await deleteSessionRecord(passcodeUnlockSessions, sessionToken);
    return { unlocked: false, expiresAt: null };
  }

  return { unlocked: true, expiresAt: record.expiresAt.toISOString() };
}

export async function requireUnlockedPasscode(parentUserId: string) {
  const status = await getPasscodeStatus(parentUserId);
  if (!status.unlocked) {
    throw new HttpError("Parent passcode is required for this action.", 403);
  }

  return status;
}

export function applyAuthCookie(response: Response, token: string, expiresAt: Date) {
  const nextResponse = response as Response & {
    cookies: {
      set: (name: string, value: string, options: Record<string, unknown>) => void;
    };
  };

  nextResponse.cookies.set(AUTH_COOKIE_NAME, token, {
    ...baseCookieOptions,
    expires: expiresAt
  });
}

export function clearAuthCookie(response: Response) {
  const nextResponse = response as Response & {
    cookies: {
      set: (name: string, value: string, options: Record<string, unknown>) => void;
    };
  };

  nextResponse.cookies.set(AUTH_COOKIE_NAME, "", {
    ...baseCookieOptions,
    expires: new Date(0)
  });
}

export function applyPasscodeCookie(response: Response, token: string, expiresAt: Date) {
  const nextResponse = response as Response & {
    cookies: {
      set: (name: string, value: string, options: Record<string, unknown>) => void;
    };
  };

  nextResponse.cookies.set(PASSCODE_COOKIE_NAME, token, {
    ...baseCookieOptions,
    expires: expiresAt
  });
}

export function clearPasscodeCookie(response: Response) {
  const nextResponse = response as Response & {
    cookies: {
      set: (name: string, value: string, options: Record<string, unknown>) => void;
    };
  };

  nextResponse.cookies.set(PASSCODE_COOKIE_NAME, "", {
    ...baseCookieOptions,
    expires: new Date(0)
  });
}

export async function destroyAuthSession() {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(AUTH_COOKIE_NAME)?.value;

  if (sessionToken) {
    await deleteSessionRecord(authSessions, sessionToken);
  }
}

export async function destroyPasscodeSession() {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(PASSCODE_COOKIE_NAME)?.value;

  if (sessionToken) {
    await deleteSessionRecord(passcodeUnlockSessions, sessionToken);
  }
}
