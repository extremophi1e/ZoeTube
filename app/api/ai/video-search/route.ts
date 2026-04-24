import { aiVideoSearchPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext, requireParentMode } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { searchAndRankVideos } from "@/server/services/ai-search-service";

export async function POST(request: Request) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const payload = await parseJsonBody(request, aiVideoSearchPayloadSchema);

    return ok(await searchAndRankVideos(auth.householdId, payload.query, payload.playlistId));
  } catch (error) {
    return handleRouteError(error);
  }
}
