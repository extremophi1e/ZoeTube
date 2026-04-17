import { manualAddPlaylistVideoPayloadSchema } from "@/lib/contracts/zoetube";
import { requireAuthContext, requireUnlockedPasscode } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { bulkAddVideosToPlaylist, listPlaylists } from "@/server/services/playlist-service";
import { resolveYoutubeVideoInput } from "@/server/services/youtube-video-service";

type Context = {
  params: Promise<{
    playlistId: string;
  }>;
};

export async function POST(request: Request, context: Context) {
  try {
    const auth = await requireAuthContext();
    await requireUnlockedPasscode(auth.parentUserId);
    const { playlistId } = await context.params;
    const payload = await parseJsonBody(request, manualAddPlaylistVideoPayloadSchema);
    const video = await resolveYoutubeVideoInput(payload.source);
    const result = await bulkAddVideosToPlaylist(auth.householdId, playlistId, [video]);

    return ok({
      ...result,
      video,
      playlists: await listPlaylists(auth.householdId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
