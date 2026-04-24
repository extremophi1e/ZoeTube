import { patchEmailPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext, requireParentMode } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { updateEmail } from "@/server/services/settings-service";

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const payload = await parseJsonBody(request, patchEmailPayloadSchema);

    return ok(await updateEmail(auth, payload));
  } catch (error) {
    return handleRouteError(error);
  }
}
