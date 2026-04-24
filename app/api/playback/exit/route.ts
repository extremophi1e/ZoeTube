import { requireAuthContext } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { clearPlaybackSession } from "@/server/services/playback-service";

export async function POST() {
  try {
    const auth = await requireAuthContext();
    await clearPlaybackSession(auth.householdId);

    return ok({
      exited: true
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
