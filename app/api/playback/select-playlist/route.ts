import { selectPlaylistPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { selectPlaylistForPlayback } from "@/server/services/playback-service";

export async function POST(request: Request) {
  try {
    const auth = await requireAuthContext();
    const payload = await parseJsonBody(request, selectPlaylistPayloadSchema);

    return ok({
      playback: await selectPlaylistForPlayback(
        auth.householdId,
        auth.parentUserId,
        payload.playlistId,
        {
          accessibleChildId: auth.childModeChildId,
          dailyLimitOverride: auth.childModeChildId ? false : payload.dailyLimitOverride,
          dailyWatchResetTimezone: payload.dailyWatchResetTimezone,
          requestedTimeLimitMinutes: auth.childModeChildId
            ? null
            : payload.requestedTimeLimitMinutes ?? payload.timeLimitMinutes ?? null,
          startIndex: payload.startIndex
        }
      )
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
