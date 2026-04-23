import { ok, handleRouteError } from "@/server/http";
import { resolveAuthContext, getPasscodeStatus } from "@/server/auth/session";
import { getSelectedChild, listChildren, mapChild } from "@/server/services/child-service";
import { getPlaybackSession } from "@/server/services/playback-service";

export async function GET() {
  try {
    const auth = await resolveAuthContext();

    if (!auth) {
      return ok({
        configured: true,
        authenticated: false,
        children: [],
        selectedChildId: null,
        childName: null,
        householdName: null,
        passcode: {
          unlocked: false,
          expiresAt: null
        },
        theme: "pink",
        timeLimitEndBehavior: "sound",
        timeLimitSoundRepeatSeconds: 10,
        playback: null
      });
    }

    const [childRows, selectedChild] = await Promise.all([
      listChildren(auth.householdId),
      getSelectedChild(auth.householdId, auth.selectedChildId)
    ]);
    const selectedChildId = selectedChild?.id ?? null;

    return ok({
      configured: true,
      authenticated: true,
      children: childRows,
      selectedChildId,
      childName: selectedChild?.name ?? null,
      householdName: auth.householdName,
      passcode: await getPasscodeStatus(auth.parentUserId),
      theme: selectedChild ? mapChild(selectedChild).theme : "pink",
      timeLimitEndBehavior: selectedChild?.timeLimitEndBehavior ?? "sound",
      timeLimitSoundRepeatSeconds: selectedChild?.timeLimitSoundRepeatSeconds ?? 10,
      playback: await getPlaybackSession(auth.householdId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
