import { exitChildModeSession, requireAuthContext, requireUnlockedPasscode } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";

export async function POST() {
  try {
    const auth = await requireAuthContext();
    await requireUnlockedPasscode(auth.parentUserId);
    await exitChildModeSession();

    return ok({
      appMode: "parent" as const,
      childModeChildId: null
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
