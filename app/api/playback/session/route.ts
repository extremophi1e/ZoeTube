import { requireAuthContext } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { getPlaybackSession } from "@/server/services/playback-service";

export async function GET() {
  try {
    const auth = await requireAuthContext();
    return ok({
      playback: await getPlaybackSession(auth.householdId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
