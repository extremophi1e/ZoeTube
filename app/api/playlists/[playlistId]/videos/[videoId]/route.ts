import { requireAuthContext, requireUnlockedPasscode } from "@/server/auth/session";
import { handleRouteError, ok } from "@/server/http";
import { listPlaylists, removePlaylistVideo } from "@/server/services/playlist-service";

type Context = {
  params: Promise<{
    playlistId: string;
    videoId: string;
  }>;
};

export async function DELETE(_: Request, context: Context) {
  try {
    const auth = await requireAuthContext();
    await requireUnlockedPasscode(auth.parentUserId);
    const { playlistId, videoId } = await context.params;

    await removePlaylistVideo(auth.householdId, playlistId, videoId);

    return ok({
      playlists: await listPlaylists(auth.householdId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
