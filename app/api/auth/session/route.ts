import { ok, handleRouteError } from "@/server/http";
import { resolveAuthContext } from "@/server/auth/session";
import { isConfigured } from "@/server/services/setup-service";

export async function GET() {
  try {
    const configured = await isConfigured();
    const auth = await resolveAuthContext();

    return ok({
      configured,
      authenticated: Boolean(auth),
      parentName: auth?.parentName ?? null,
      householdName: auth?.householdName ?? null,
      email: auth?.email ?? null
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
