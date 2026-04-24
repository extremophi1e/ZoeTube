import { reorderPlaylistVideosPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext, requireParentMode } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { getPlaylistOwnedByHousehold, listPlaylists, reorderPlaylistVideos } from "@/server/services/playlist-service";

type Context = {
  params: Promise<{
    playlistId: string;
  }>;
};

export async function PATCH(request: Request, context: Context) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const { playlistId } = await context.params;
    const payload = await parseJsonBody(request, reorderPlaylistVideosPayloadSchema);
    const playlist = await getPlaylistOwnedByHousehold(playlistId, auth.householdId);

    await reorderPlaylistVideos(auth.householdId, playlistId, payload.orderedIds);

    return ok({
      playlists: await listPlaylists(auth.householdId, playlist.childId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
