import { patchPasscodePayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext, requireParentMode } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { updatePasscode } from "@/server/services/settings-service";

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const payload = await parseJsonBody(request, patchPasscodePayloadSchema);

    return ok(await updatePasscode(auth, payload));
  } catch (error) {
    return handleRouteError(error);
  }
}
