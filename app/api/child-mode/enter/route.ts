import { childModeEnterPayloadSchema } from "@/lib/contracts/zoetube";
import { enterChildModeSession, requireAuthContext, requireParentMode } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { getChild } from "@/server/services/child-service";

export async function POST(request: Request) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const payload = await parseJsonBody(request, childModeEnterPayloadSchema);
    await getChild(auth.householdId, payload.childId);
    await enterChildModeSession(payload.childId);

    return ok({
      appMode: "child" as const,
      childModeChildId: payload.childId
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
