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
        childName: null,
        householdName: null,
        passcode: {
          unlocked: false,
          expiresAt: null
        },
        theme: "pink",
        timeLimitEndBehavior: "screen",
        timeLimitSoundRepeatSeconds: 0,
        playback: null
      });
    }

    return ok({
      configured: true,
      authenticated: true,
      childName: auth.childName,
      householdName: auth.householdName,
      passcode: await getPasscodeStatus(auth.parentUserId),
      theme: auth.theme,
      timeLimitEndBehavior: auth.timeLimitEndBehavior,
      timeLimitSoundRepeatSeconds: auth.timeLimitSoundRepeatSeconds,
      playback: await getPlaybackSession(auth.householdId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
