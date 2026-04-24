import { patchChildPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext, requireParentMode } from "@/server/auth/session";
import { deleteChildProfile, renameChild } from "@/server/services/child-service";
import { getSettings } from "@/server/services/settings-service";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";

type ChildRouteContext = {
  params: Promise<{
    childId: string;
  }>;
};

export async function PATCH(request: Request, context: ChildRouteContext) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const payload = await parseJsonBody(request, patchChildPayloadSchema);
    const { childId } = await context.params;

    await renameChild(auth.householdId, childId, payload.name);

    return ok(await getSettings(auth, childId));
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: ChildRouteContext) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const { childId } = await context.params;

    return ok(await deleteChildProfile(auth.householdId, auth.parentUserId, childId));
  } catch (error) {
    return handleRouteError(error);
  }
}
