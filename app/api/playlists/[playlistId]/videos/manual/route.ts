import { manualAddPlaylistVideoPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext, requireParentMode } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { bulkAddVideosToPlaylist, getPlaylistOwnedByHousehold, listPlaylists } from "@/server/services/playlist-service";
import { resolveYoutubeVideoInput } from "@/server/services/youtube-video-service";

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
    const payload = await parseJsonBody(request, manualAddPlaylistVideoPayloadSchema);
    const video = await resolveYoutubeVideoInput(payload.source);
    const playlist = await getPlaylistOwnedByHousehold(playlistId, auth.householdId);
    const result = await bulkAddVideosToPlaylist(auth.householdId, playlistId, [video]);

    return ok({
      ...result,
      video,
      playlists: await listPlaylists(auth.householdId, playlist.childId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
