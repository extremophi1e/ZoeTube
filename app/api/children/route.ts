import { createChildrenPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext, requireParentMode } from "@/server/auth/session";
import { createChildren, listChildren } from "@/server/services/child-service";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";

export async function GET() {
  try {
    const auth = await requireAuthContext();

    return ok({
      children: await listChildren(auth.householdId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const payload = await parseJsonBody(request, createChildrenPayloadSchema);

    return ok({
      children: await createChildren(auth.householdId, auth.parentUserId, payload.names)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
