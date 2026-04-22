import { requireAuthContext } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { getWatchStats } from "@/server/services/watch-stats-service";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthContext();
    const url = new URL(request.url);

    return ok(await getWatchStats(auth.householdId, url.searchParams.get("timezone")));
  } catch (error) {
    return handleRouteError(error);
  }
}
