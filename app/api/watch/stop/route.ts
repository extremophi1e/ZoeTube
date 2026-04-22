import { watchStopPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { stopWatchHeartbeat } from "@/server/services/watch-stats-service";

export async function POST(request: Request) {
  try {
    const auth = await requireAuthContext();
    const payload = await parseJsonBody(request, watchStopPayloadSchema);

    return ok(await stopWatchHeartbeat(auth.householdId, payload));
  } catch (error) {
    return handleRouteError(error);
  }
}
