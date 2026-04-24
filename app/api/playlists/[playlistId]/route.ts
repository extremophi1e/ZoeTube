import { patchPlaylistPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext, requireParentMode } from "@/server/auth/session";
import { handleRouteError, HttpError, ok, parseJsonBody } from "@/server/http";
import { deletePlaylist, getPlaylistOwnedByHousehold, listPlaylists, renamePlaylist } from "@/server/services/playlist-service";

type Context = {
  params: Promise<{
    playlistId: string;
  }>;
};

export async function PATCH(request: Request, context: Context) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const payload = await parseJsonBody(request, patchPlaylistPayloadSchema);
    const { playlistId } = await context.params;

    if (!payload.name) {
      throw new HttpError("Playlist rename requires a name.", 400);
    }

    const playlist = await getPlaylistOwnedByHousehold(playlistId, auth.householdId, payload.childId);
    await renamePlaylist(auth.householdId, playlistId, payload.name);

    return ok({
      playlists: await listPlaylists(auth.householdId, playlist.childId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_: Request, context: Context) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const { playlistId } = await context.params;

    const playlist = await getPlaylistOwnedByHousehold(playlistId, auth.householdId);
    await deletePlaylist(auth.householdId, playlistId);

    return ok({
      playlists: await listPlaylists(auth.householdId, playlist.childId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
