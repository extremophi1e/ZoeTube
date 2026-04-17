import {
  createPlaylistPayloadSchema,
  patchPlaylistPayloadSchema
} from "@/lib/contracts/zoetube";
import { requireAuthContext, requireUnlockedPasscode } from "@/server/auth/session";
import { handleRouteError, ok, parseJsonBody } from "@/server/http";
import { createPlaylist, listPlaylists, reorderPlaylists } from "@/server/services/playlist-service";

export async function GET() {
  try {
    const auth = await requireAuthContext();
    return ok({
      playlists: await listPlaylists(auth.householdId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthContext();
    await requireUnlockedPasscode(auth.parentUserId);
    const payload = await parseJsonBody(request, createPlaylistPayloadSchema);
    await createPlaylist(auth.householdId, payload.name);

    return ok({
      playlists: await listPlaylists(auth.householdId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuthContext();
    await requireUnlockedPasscode(auth.parentUserId);
    const payload = await parseJsonBody(request, patchPlaylistPayloadSchema);

    if (!payload.orderedIds) {
      throw new Error("Playlist reordering requires orderedIds.");
    }

    await reorderPlaylists(auth.householdId, payload.orderedIds);
    return ok({
      playlists: await listPlaylists(auth.householdId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
