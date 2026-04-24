import { requireAuthContext, requireParentMode } from "@/server/auth/session";
import { selectChild } from "@/server/services/child-service";
import { handleRouteError, ok } from "@/server/http";

type ChildSelectRouteContext = {
  params: Promise<{
    childId: string;
  }>;
};

export async function POST(_request: Request, context: ChildSelectRouteContext) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const { childId } = await context.params;

    await selectChild(auth.householdId, auth.parentUserId, childId);

    return ok({ selectedChildId: childId });
  } catch (error) {
    return handleRouteError(error);
  }
}
