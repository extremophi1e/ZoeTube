import { patchDailyWatchLimitPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext, requireParentMode } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { updateDailyWatchLimit } from "@/server/services/settings-service";

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const payload = await parseJsonBody(request, patchDailyWatchLimitPayloadSchema);

    return ok(await updateDailyWatchLimit(auth, payload));
  } catch (error) {
    return handleRouteError(error);
  }
}
