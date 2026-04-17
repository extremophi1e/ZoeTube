import { reorderPlaylistVideosPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext, requireUnlockedPasscode } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { listPlaylists, reorderPlaylistVideos } from "@/server/services/playlist-service";

type Context = {
  params: Promise<{
    playlistId: string;
  }>;
};

export async function PATCH(request: Request, context: Context) {
  try {
    const auth = await requireAuthContext();
    await requireUnlockedPasscode(auth.parentUserId);
    const { playlistId } = await context.params;
    const payload = await parseJsonBody(request, reorderPlaylistVideosPayloadSchema);

    await reorderPlaylistVideos(auth.householdId, playlistId, payload.orderedIds);

    return ok({
      playlists: await listPlaylists(auth.householdId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
