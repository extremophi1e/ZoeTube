import { count, eq } from "drizzle-orm";

import type { LoginPayload, SetupPayload } from "@/lib/contracts/zoetube";
import { getDb } from "@/server/db/client";
import { children, households, parentUsers } from "@/server/db/schema";
import { HttpError } from "@/server/http";
import { hashSecret, verifySecret } from "@/server/auth/security";
import { parseChildNames } from "@/server/services/child-service";
import { selectThemeForChildName } from "@/server/services/theme-suggestion-service";

export async function isConfigured() {
  const db = getDb();
  const [result] = await db.select({ value: count() }).from(parentUsers);
  return (result?.value ?? 0) > 0;
}

export async function createInitialSetup(input: SetupPayload) {
  const db = getDb();
  const email = input.email.toLowerCase();
  const [existingUser] = await db
    .select({ id: parentUsers.id })
    .from(parentUsers)
    .where(eq(parentUsers.email, email))
    .limit(1);

  if (existingUser) {
    throw new HttpError("That email is already in use.", 409);
  }

  const passwordHash = await hashSecret(input.password);
  const passcodeHash = await hashSecret(input.passcode);
  const childNames = parseChildNames(input.childNames ?? input.childName ?? "");
  const childThemes = await Promise.all(childNames.map((childName) => selectThemeForChildName(childName)));

  return db.transaction(async (tx) => {
    const [household] = await tx
      .insert(households)
      .values({
        name: input.householdName,
        childName: childNames[0]
      })
      .returning({ id: households.id });

    const [user] = await tx
      .insert(parentUsers)
      .values({
        householdId: household.id,
        email,
        passwordHash,
        passcodeHash,
        themePreference: childThemes[0],
        dailyWatchLimitEnabled: false,
        timeLimitEndBehavior: "sound",
        timeLimitSoundRepeatSeconds: 10
      })
      .returning({ id: parentUsers.id });

    const createdChildren = await tx
      .insert(children)
      .values(
        childNames.map((name, index) => ({
          householdId: household.id,
          name,
          themePreference: childThemes[index],
          dailyWatchLimitEnabled: false,
          timeLimitEndBehavior: "sound",
          timeLimitSoundRepeatSeconds: 10,
          sortOrder: index
        }))
      )
      .returning({ id: children.id });

    await tx
      .update(parentUsers)
      .set({
        selectedChildId: createdChildren[0].id
      })
      .where(eq(parentUsers.id, user.id));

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
