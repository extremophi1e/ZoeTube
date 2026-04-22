import { count, eq } from "drizzle-orm";

import type { LoginPayload, SetupPayload } from "@/lib/contracts/zoetube";
import { getDb } from "@/server/db/client";
import { households, parentUsers } from "@/server/db/schema";
import { HttpError } from "@/server/http";
import { hashSecret, verifySecret } from "@/server/auth/security";
import { selectThemeForChildName } from "@/server/services/theme-suggestion-service";

export async function isConfigured() {
  const db = getDb();
  const [result] = await db.select({ value: count() }).from(parentUsers);
  return (result?.value ?? 0) > 0;
}

export async function createInitialSetup(input: SetupPayload) {
  if (await isConfigured()) {
    throw new HttpError("ZoeTube has already been configured.", 409);
  }

  const db = getDb();
  const passwordHash = await hashSecret(input.password);
  const passcodeHash = await hashSecret(input.passcode);
  const themePreference = await selectThemeForChildName(input.childName);

  return db.transaction(async (tx) => {
    const [household] = await tx
      .insert(households)
      .values({
        name: input.householdName,
        childName: input.childName
      })
      .returning({ id: households.id });

    const [user] = await tx
      .insert(parentUsers)
      .values({
        householdId: household.id,
        email: input.email.toLowerCase(),
        passwordHash,
        passcodeHash,
        themePreference,
        dailyWatchLimitEnabled: false,
        timeLimitEndBehavior: "sound",
        timeLimitSoundRepeatSeconds: 10
      })
      .returning({ id: parentUsers.id });

    return {
      householdId: household.id,
      parentUserId: user.id
    };
  });
}

export async function authenticateParent(input: LoginPayload) {
  const db = getDb();
  const [user] = await db
    .select()
    .from(parentUsers)
    .where(eq(parentUsers.email, input.email.toLowerCase()))
    .limit(1);

  if (!user) {
    throw new HttpError("Invalid email or password.", 401);
  }

  const isValid = await verifySecret(user.passwordHash, input.password);

  if (!isValid) {
    throw new HttpError("Invalid email or password.", 401);
  }

  return user;
}

export async function verifyParentPasscode(parentUserId: string, passcode: string) {
  const db = getDb();
  const [user] = await db.select().from(parentUsers).where(eq(parentUsers.id, parentUserId)).limit(1);

  if (!user) {
    throw new HttpError("Parent account not found.", 404);
  }

  const isValid = await verifySecret(user.passcodeHash, passcode);

  if (!isValid) {
    throw new HttpError("Incorrect parent passcode.", 401);
  }

  return user;
}
