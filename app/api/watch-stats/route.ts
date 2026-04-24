import { requireAuthContext, requireParentMode } from "@/server/auth/session";
import { handleRouteError, HttpError, ok } from "@/server/http";
import { getSelectedChild, mapChild } from "@/server/services/child-service";
import { getWatchStats } from "@/server/services/watch-stats-service";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const url = new URL(request.url);
    const requestedPage = Number.parseInt(url.searchParams.get("page") ?? "1", 10);
    const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const requestedChildId = url.searchParams.get("childId");
    const child = await getSelectedChild(auth.householdId, requestedChildId ?? auth.selectedChildId);

    if (!child) {
      throw new HttpError("Create a child profile before viewing watch stats.", 400);
    }

    return ok({
      childId: child.id,
      childName: child.name,
      avatarUrl: mapChild(child).avatarUrl,
      ...(await getWatchStats(auth.householdId, child.id, url.searchParams.get("timezone"), page))
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
