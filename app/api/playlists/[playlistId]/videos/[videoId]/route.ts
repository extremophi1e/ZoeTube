import { requireAuthContext, requireParentMode } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { getPlaylistOwnedByHousehold, listPlaylists, removePlaylistVideo } from "@/server/services/playlist-service";

type Context = {
  params: Promise<{
    playlistId: string;
    videoId: string;
  }>;
};

export async function DELETE(_: Request, context: Context) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const { playlistId, videoId } = await context.params;
    const playlist = await getPlaylistOwnedByHousehold(playlistId, auth.householdId);

    await removePlaylistVideo(auth.householdId, playlistId, videoId);

    return ok({
      playlists: await listPlaylists(auth.householdId, playlist.childId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
