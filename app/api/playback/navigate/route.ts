import { navigatePlaybackPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { navigatePlayback } from "@/server/services/playback-service";

export async function POST(request: Request) {
  try {
    const auth = await requireAuthContext();
    const payload = await parseJsonBody(request, navigatePlaybackPayloadSchema);

    return ok({
      playback: await navigatePlayback(auth.householdId, payload)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
