import { getPasscodeStatus, requireAuthContext } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";

export async function GET() {
  try {
    const auth = await requireAuthContext();
    return ok(await getPasscodeStatus(auth.parentUserId));
  } catch (error) {
    return handleRouteError(error);
  }
}
