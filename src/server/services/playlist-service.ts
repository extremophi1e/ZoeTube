import { and, asc, desc, eq, inArray } from "drizzle-orm";

import type { Playlist, PlaylistVideoInput } from "@/lib/contracts/zoetube";
import { toIsoString } from "@/lib/utils";
import { getDb } from "@/server/db/client";
import { children, playbackSessions, playlists, playlistVideos } from "@/server/db/schema";
import { HttpError } from "@/server/http";
import { closeWatchSession } from "@/server/services/watch-stats-service";

function mapPlaylistVideo(row: typeof playlistVideos.$inferSelect) {
  return {
    id: row.id,
    youtubeVideoId: row.youtubeVideoId,
    title: row.title,
    channelTitle: row.channelTitle,
    description: row.description,
    thumbnailUrl: row.thumbnailUrl,
    durationSeconds: row.durationSeconds,
    sortOrder: row.sortOrder
  };
}

export async function listPlaylists(householdId: string, childId: string): Promise<Playlist[]> {
  const db = getDb();
  const playlistRows = await db
    .select()
    .from(playlists)
    .where(and(eq(playlists.householdId, householdId), eq(playlists.childId, childId)))
    .orderBy(asc(playlists.sortOrder), asc(playlists.createdAt));

  if (playlistRows.length === 0) {
    return [];
  }

  const playlistIds = playlistRows.map((item) => item.id);
  const videoRows = await db
    .select()
    .from(playlistVideos)
    .where(inArray(playlistVideos.playlistId, playlistIds))
    .orderBy(asc(playlistVideos.sortOrder), asc(playlistVideos.createdAt));

  const videosByPlaylist = new Map<string, ReturnType<typeof mapPlaylistVideo>[]>();

  for (const row of videoRows) {
    const bucket = videosByPlaylist.get(row.playlistId) ?? [];
    bucket.push(mapPlaylistVideo(row));
    videosByPlaylist.set(row.playlistId, bucket);
  }

  return playlistRows.map((playlist) => {
    const videos = videosByPlaylist.get(playlist.id) ?? [];
    return {
      id: playlist.id,
      name: playlist.name,
      sortOrder: playlist.sortOrder,
      videoCount: videos.length,
      videos
    };
  });
}

export async function createPlaylist(householdId: string, childId: string, name: string) {
  const db = getDb();
  const [child] = await db
    .select({ id: children.id })
    .from(children)
    .where(and(eq(children.id, childId), eq(children.householdId, householdId)))
    .limit(1);

  if (!child) {
    throw new HttpError("Child not found.", 404);
  }

  const [lastPlaylist] = await db
    .select()
    .from(playlists)
    .where(and(eq(playlists.householdId, householdId), eq(playlists.childId, childId)))
    .orderBy(desc(playlists.sortOrder))
    .limit(1);

  await db.insert(playlists).values({
    householdId,
    childId,
    name,
    sortOrder: (lastPlaylist?.sortOrder ?? -1) + 1
  });
}

export async function getPlaylistOwnedByHousehold(playlistId: string, householdId: string, childId?: string | null) {
  const db = getDb();
  const conditions = [eq(playlists.id, playlistId), eq(playlists.householdId, householdId)];
  if (childId) {
    conditions.push(eq(playlists.childId, childId));
  }
  const [playlist] = await db
    .select()
    .from(playlists)
    .where(and(...conditions))
    .limit(1);

  if (!playlist) {
    throw new HttpError("Playlist not found.", 404);
  }

  return playlist;
}

export async function renamePlaylist(householdId: string, playlistId: string, name: string) {
  await getPlaylistOwnedByHousehold(playlistId, householdId);
  const db = getDb();

  await db
    .update(playlists)
    .set({
      name,
      updatedAt: new Date()
    })
    .where(eq(playlists.id, playlistId));
}

export async function reorderPlaylists(householdId: string, childId: string, orderedIds: string[]) {
  const current = await listPlaylists(householdId, childId);
  if (current.length !== orderedIds.length) {
    throw new HttpError("Playlist ordering payload is incomplete.", 400);
  }

  const currentIds = new Set(current.map((playlist) => playlist.id));
  for (const id of orderedIds) {
    if (!currentIds.has(id)) {
      throw new HttpError("Playlist ordering payload includes an unknown playlist.", 400);
    }
  }

  const db = getDb();
  await db.transaction(async (tx) => {
    for (const [index, playlistId] of orderedIds.entries()) {
      await tx
        .update(playlists)
        .set({
          sortOrder: index,
          updatedAt: new Date()
        })
        .where(and(eq(playlists.id, playlistId), eq(playlists.householdId, householdId), eq(playlists.childId, childId)));
    }
  });
}

export async function deletePlaylist(householdId: string, playlistId: string) {
  const playlist = await getPlaylistOwnedByHousehold(playlistId, householdId);
  const db = getDb();
  const [activePlayback] = await db
    .select()
    .from(playbackSessions)
    .where(
      and(
        eq(playbackSessions.householdId, householdId),
        eq(playbackSessions.childId, playlist.childId),
        eq(playbackSessions.playlistId, playlistId)
      )
    )
    .limit(1);

  if (activePlayback?.watchSessionId) {
    await closeWatchSession(householdId, activePlayback.watchSessionId);
  }

  await db.transaction(async (tx) => {
    await tx.delete(playlistVideos).where(eq(playlistVideos.playlistId, playlistId));
    await tx.delete(playlists).where(eq(playlists.id, playlistId));
    await tx.delete(playbackSessions).where(
      and(
        eq(playbackSessions.householdId, householdId),
        eq(playbackSessions.childId, playlist.childId),
        eq(playbackSessions.playlistId, playlistId)
      )
    );
  });
}

export async function bulkAddVideosToPlaylist(
  householdId: string,
  playlistId: string,
  videos: PlaylistVideoInput[]
) {
  await getPlaylistOwnedByHousehold(playlistId, householdId);
  const db = getDb();

  const existing = await db
    .select({
      id: playlistVideos.id,
      youtubeVideoId: playlistVideos.youtubeVideoId,
      sortOrder: playlistVideos.sortOrder
    })
    .from(playlistVideos)
    .where(eq(playlistVideos.playlistId, playlistId))
    .orderBy(asc(playlistVideos.sortOrder));

  const existingIds = new Set(existing.map((item) => item.youtubeVideoId));
  let nextOrder = existing.length > 0 ? existing[existing.length - 1].sortOrder + 1 : 0;

  const inserts = videos
    .filter((video) => !existingIds.has(video.youtubeVideoId))
    .map((video) => ({
      playlistId,
      youtubeVideoId: video.youtubeVideoId,
      title: video.title,
      channelTitle: video.channelTitle,
      description: video.description,
      thumbnailUrl: video.thumbnailUrl,
      durationSeconds: video.durationSeconds,
      sortOrder: nextOrder++
    }));

  if (inserts.length > 0) {
    await db.insert(playlistVideos).values(inserts);
  }

  return {
    addedCount: inserts.length,
    skippedCount: videos.length - inserts.length
  };
}

export async function reorderPlaylistVideos(
  householdId: string,
  playlistId: string,
  orderedIds: string[]
) {
  await getPlaylistOwnedByHousehold(playlistId, householdId);
  const db = getDb();
  const current = await db
    .select({
      id: playlistVideos.id
    })
    .from(playlistVideos)
    .where(eq(playlistVideos.playlistId, playlistId))
    .orderBy(asc(playlistVideos.sortOrder));

  if (current.length !== orderedIds.length) {
    throw new HttpError("Video ordering payload is incomplete.", 400);
  }

  const currentIds = new Set(current.map((video) => video.id));
  for (const id of orderedIds) {
    if (!currentIds.has(id)) {
      throw new HttpError("Video ordering payload includes an unknown video.", 400);
    }
  }

  await db.transaction(async (tx) => {
    for (const [index, id] of orderedIds.entries()) {
      await tx
        .update(playlistVideos)
        .set({
          sortOrder: index
        })
        .where(and(eq(playlistVideos.id, id), eq(playlistVideos.playlistId, playlistId)));
    }
  });
}

export async function removePlaylistVideo(householdId: string, playlistId: string, videoId: string) {
  await getPlaylistOwnedByHousehold(playlistId, householdId);
  const db = getDb();

  await db.delete(playlistVideos).where(
    and(eq(playlistVideos.id, videoId), eq(playlistVideos.playlistId, playlistId))
  );

  const remaining = await db
    .select({
      id: playlistVideos.id
    })
    .from(playlistVideos)
    .where(eq(playlistVideos.playlistId, playlistId))
    .orderBy(asc(playlistVideos.sortOrder), asc(playlistVideos.createdAt));

  await db.transaction(async (tx) => {
    for (const [index, row] of remaining.entries()) {
      await tx
        .update(playlistVideos)
        .set({ sortOrder: index })
        .where(eq(playlistVideos.id, row.id));
    }
  });
}

export async function getPlaybackPlaylistsPayload(householdId: string, childId: string) {
  const allPlaylists = await listPlaylists(householdId, childId);
  return allPlaylists.map((playlist) => ({
    ...playlist,
    updatedAt: toIsoString(new Date())
  }));
}
