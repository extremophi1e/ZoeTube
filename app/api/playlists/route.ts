import {
  createPlaylistPayloadSchema,
  patchPlaylistPayloadSchema
} from "@/lib/contracts/zoetube";
import { requireAccessibleChild, requireAuthContext, requireParentMode } from "@/server/auth/session";
import { getSelectedChild } from "@/server/services/child-service";
import { handleRouteError, HttpError, ok, parseJsonBody } from "@/server/http";
import { createPlaylist, listPlaylists, reorderPlaylists } from "@/server/services/playlist-service";

type AuthContext = Awaited<ReturnType<typeof requireAuthContext>>;

async function resolveChildId(auth: AuthContext, requestedChildId?: string | null) {
  if (auth.childModeChildId) {
    if (requestedChildId) {
      requireAccessibleChild(auth, requestedChildId);
    }

    return auth.childModeChildId;
  }

  if (requestedChildId) {
    return requestedChildId;
  }

  const selectedChild = await getSelectedChild(auth.householdId, auth.selectedChildId);
  if (!selectedChild) {
    throw new HttpError("Create a child profile before managing playlists.", 400);
  }

  return selectedChild.id;
}

export async function GET(request: Request) {
  try {
    const auth = await requireAuthContext();
    const url = new URL(request.url);
    const childId = await resolveChildId(auth, url.searchParams.get("childId"));

    return ok({
      playlists: await listPlaylists(auth.householdId, childId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const payload = await parseJsonBody(request, createPlaylistPayloadSchema);
    await createPlaylist(auth.householdId, payload.childId, payload.name);

    return ok({
      playlists: await listPlaylists(auth.householdId, payload.childId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuthContext();
    requireParentMode(auth);
    const payload = await parseJsonBody(request, patchPlaylistPayloadSchema);

    if (!payload.orderedIds) {
      throw new HttpError("Playlist reordering requires orderedIds.", 400);
    }

    const childId = await resolveChildId(auth, payload.childId);
    await reorderPlaylists(auth.householdId, childId, payload.orderedIds);
    return ok({
      playlists: await listPlaylists(auth.householdId, childId)
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
