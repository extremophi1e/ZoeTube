import { ok, handleRouteError } from "@/server/http";
import { resolveAuthContext } from "@/server/auth/session";
import { getSelectedChild } from "@/server/services/child-service";

export async function GET() {
  try {
    const auth = await resolveAuthContext();
    const selectedChild = auth ? await getSelectedChild(auth.householdId, auth.selectedChildId) : null;

    return ok({
      configured: true,
      authenticated: Boolean(auth),
      childName: selectedChild?.name ?? null,
      householdName: auth?.householdName ?? null,
      email: auth?.email ?? null
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
