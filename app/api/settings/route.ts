import { requireAuthContext, requireParentMode } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { getSettings } from "@/server/services/settings-service";

export async function GET(request: Request) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const url = new URL(request.url);

    return ok(await getSettings(auth, url.searchParams.get("childId"), url.searchParams.get("timezone")));
  } catch (error) {
    return handleRouteError(error);
  }
}
