import { requireAuthContext } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { getWatchStats } from "@/server/services/watch-stats-service";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthContext();
    const url = new URL(request.url);
    const requestedPage = Number.parseInt(url.searchParams.get("page") ?? "1", 10);
    const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

    return ok(await getWatchStats(auth.householdId, url.searchParams.get("timezone"), page));
  } catch (error) {
    return handleRouteError(error);
  }
}
