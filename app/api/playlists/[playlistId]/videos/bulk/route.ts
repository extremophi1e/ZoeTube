import { bulkAddPlaylistVideosPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext, requireParentMode } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { bulkAddVideosToPlaylist, getPlaylistOwnedByHousehold, listPlaylists } from "@/server/services/playlist-service";

type Context = {
  params: Promise<{
    playlistId: string;
  }>;
};

export async function POST(request: Request, context: Context) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const { playlistId } = await context.params;
    const payload = await parseJsonBody(request, bulkAddPlaylistVideosPayloadSchema);

    const playlist = await getPlaylistOwnedByHousehold(playlistId, auth.householdId);
    const result = await bulkAddVideosToPlaylist(auth.householdId, playlistId, payload.videos);

    return ok({
      result,
      playlists: await listPlaylists(auth.householdId, playlist.childId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
