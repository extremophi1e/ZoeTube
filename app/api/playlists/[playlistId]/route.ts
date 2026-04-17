import { patchPlaylistPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext, requireUnlockedPasscode } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { deletePlaylist, listPlaylists, renamePlaylist } from "@/server/services/playlist-service";

type Context = {
  params: Promise<{
    playlistId: string;
  }>;
};

export async function PATCH(request: Request, context: Context) {
  try {
    const auth = await requireAuthContext();
    await requireUnlockedPasscode(auth.parentUserId);
    const payload = await parseJsonBody(request, patchPlaylistPayloadSchema);
    const { playlistId } = await context.params;

    if (!payload.name) {
      throw new Error("Playlist rename requires a name.");
    }

    await renamePlaylist(auth.householdId, playlistId, payload.name);

    return ok({
      playlists: await listPlaylists(auth.householdId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_: Request, context: Context) {
  try {
    const auth = await requireAuthContext();
    await requireUnlockedPasscode(auth.parentUserId);
    const { playlistId } = await context.params;

    await deletePlaylist(auth.householdId, playlistId);

    return ok({
      playlists: await listPlaylists(auth.householdId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
