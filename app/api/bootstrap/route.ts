import { ok, handleRouteError } from "@/server/http";
import { resolveAuthContext, getPasscodeStatus } from "@/server/auth/session";
import { getPlaybackSession } from "@/server/services/playback-service";
import { isConfigured } from "@/server/services/setup-service";

export async function GET() {
  try {
    const configured = await isConfigured();
    const auth = await resolveAuthContext();

    if (!configured || !auth) {
      return ok({
        configured,
        authenticated: false,
        parentName: null,
        householdName: null,
        passcode: {
          unlocked: false,
          expiresAt: null
        },
        playback: null
      });
    }

    return ok({
      configured: true,
      authenticated: true,
      parentName: auth.parentName,
      householdName: auth.householdName,
      passcode: await getPasscodeStatus(auth.parentUserId),
      playback: await getPlaybackSession(auth.householdId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
