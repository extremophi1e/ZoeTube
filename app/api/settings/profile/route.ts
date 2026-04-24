import { patchProfileSettingsPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext, requireParentMode } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { updateProfileSettings } from "@/server/services/settings-service";

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const payload = await parseJsonBody(request, patchProfileSettingsPayloadSchema);

    return ok(await updateProfileSettings(auth, payload));
  } catch (error) {
    return handleRouteError(error);
  }
}
