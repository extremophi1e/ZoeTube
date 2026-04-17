import { aiVideoSearchPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext, requireUnlockedPasscode } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { searchAndRankVideos } from "@/server/services/ai-search-service";

export async function POST(request: Request) {
  try {
    const auth = await requireAuthContext();
    await requireUnlockedPasscode(auth.parentUserId);
    const payload = await parseJsonBody(request, aiVideoSearchPayloadSchema);

    return ok(await searchAndRankVideos(auth.householdId, payload.query));
  } catch (error) {
    return handleRouteError(error);
  }
}
