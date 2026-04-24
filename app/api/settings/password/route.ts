import { patchPasswordPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext, requireParentMode } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { updatePassword } from "@/server/services/settings-service";

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const payload = await parseJsonBody(request, patchPasswordPayloadSchema);

    return ok(await updatePassword(auth, payload));
  } catch (error) {
    return handleRouteError(error);
  }
}
