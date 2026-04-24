import { Buffer } from "node:buffer";
import { and, asc, desc, eq, inArray } from "drizzle-orm";

import { buildChildAvatarUrl } from "@/lib/child-avatar";
import type { Child, ThemePreference } from "@/lib/contracts/zoetube";
import { getDb } from "@/server/db/client";
import {
  children,
  parentUsers,
  playbackSessions,
  playlists,
  playlistVideos,
  watchPlaybackIntervals,
  watchSessions
} from "@/server/db/schema";
import { HttpError } from "@/server/http";
import { selectThemeForChildName } from "@/server/services/theme-suggestion-service";

type CreateChildrenOptions = {
  selectFirst?: boolean;
};

function normalizeTheme(theme: string): ThemePreference {
  return theme === "blue" ? "blue" : "pink";
}

export function parseChildNames(source: string) {
  const names = source
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const uniqueNames: string[] = [];

  for (const name of names) {
    const key = name.toLocaleLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      uniqueNames.push(name);
    }
  }

  if (uniqueNames.length === 0) {
    throw new HttpError("Enter at least one child name.", 400);
  }

  if (uniqueNames.some((name) => name.length < 2 || name.length > 80)) {
    throw new HttpError("Each child name must be 2 to 80 characters.", 400);
  }

  return uniqueNames;
}

export function mapChild(row: typeof children.$inferSelect): Child {
  return {
    id: row.id,
    name: row.name,
    avatarUrl: buildChildAvatarUrl(row.id, row.avatarUpdatedAt, Boolean(row.avatarMimeType && row.avatarUpdatedAt)),
    sortOrder: row.sortOrder,
    theme: normalizeTheme(row.themePreference)
  };
}

export async function listChildren(householdId: string) {
  const db = getDb();
  const rows = await db
    .select()
    .from(children)
    .where(eq(children.householdId, householdId))
    .orderBy(asc(children.sortOrder), asc(children.createdAt));

  return rows.map(mapChild);
}

export async function getChild(householdId: string, childId: string) {
  const db = getDb();
  const [child] = await db
    .select()
    .from(children)
    .where(and(eq(children.id, childId), eq(children.householdId, householdId)))
    .limit(1);

  if (!child) {
    throw new HttpError("Child not found.", 404);
  }

  return child;
}

export async function getSelectedChild(householdId: string, selectedChildId: string | null | undefined) {
  const db = getDb();

  if (selectedChildId) {
    const [selectedChild] = await db
      .select()
      .from(children)
      .where(and(eq(children.id, selectedChildId), eq(children.householdId, householdId)))
      .limit(1);

    if (selectedChild) {
      return selectedChild;
    }
  }

  const [firstChild] = await db
    .select()
    .from(children)
    .where(eq(children.householdId, householdId))
    .orderBy(asc(children.sortOrder), asc(children.createdAt))
    .limit(1);

  return firstChild ?? null;
}

export async function createChildren(
  householdId: string,
  parentUserId: string,
  namesSource: string,
  options: CreateChildrenOptions = {}
) {
  const db = getDb();
  const names = parseChildNames(namesSource);
  const [lastChild] = await db
    .select({ sortOrder: children.sortOrder })
    .from(children)
    .where(eq(children.householdId, householdId))
    .orderBy(desc(children.sortOrder))
    .limit(1);
  let nextSortOrder = (lastChild?.sortOrder ?? -1) + 1;

  const values = await Promise.all(
    names.map(async (name) => ({
      householdId,
      name,
      sortOrder: nextSortOrder++,
      themePreference: await selectThemeForChildName(name),
      dailyWatchLimitEnabled: false,
      timeLimitEndBehavior: "sound",
      timeLimitSoundRepeatSeconds: 10
    }))
  );

  const createdChildren = await db.insert(children).values(values).returning();

  if (options.selectFirst && createdChildren[0]) {
    await selectChild(householdId, parentUserId, createdChildren[0].id);
  }

  return createdChildren.map(mapChild);
}

export async function selectChild(householdId: string, parentUserId: string, childId: string) {
  await getChild(householdId, childId);
  const db = getDb();

  await db
    .update(parentUsers)
    .set({
      selectedChildId: childId,
      updatedAt: new Date()
    })
    .where(and(eq(parentUsers.id, parentUserId), eq(parentUsers.householdId, householdId)));
}

export async function renameChild(householdId: string, childId: string, name: string) {
  await getChild(householdId, childId);
  const db = getDb();

  await db
    .update(children)
    .set({
      name,
      updatedAt: new Date()
    })
    .where(and(eq(children.id, childId), eq(children.householdId, householdId)));
}

export async function getChildAvatar(householdId: string, childId: string) {
  const db = getDb();
  const [child] = await db
    .select({
      avatarData: children.avatarData,
      avatarMimeType: children.avatarMimeType
    })
    .from(children)
    .where(and(eq(children.id, childId), eq(children.householdId, householdId)))
    .limit(1);

  if (!child) {
    throw new HttpError("Child not found.", 404);
  }

  if (!child.avatarData || !child.avatarMimeType) {
    throw new HttpError("Avatar not found.", 404);
  }

  return {
    data: Buffer.from(child.avatarData),
    mimeType: child.avatarMimeType
  };
}

export async function saveChildAvatar(householdId: string, childId: string, avatarData: Buffer, avatarMimeType: string) {
  await getChild(householdId, childId);
  const db = getDb();
  const now = new Date();

  await db
    .update(children)
    .set({
      avatarData,
      avatarMimeType,
      avatarUpdatedAt: now,
      updatedAt: now
    })
    .where(and(eq(children.id, childId), eq(children.householdId, householdId)));
}

export async function deleteChildProfile(householdId: string, parentUserId: string, childId: string) {
  await getChild(householdId, childId);
  const db = getDb();
  const childRows = await db
    .select({
      id: children.id
    })
    .from(children)
    .where(eq(children.householdId, householdId))
    .orderBy(asc(children.sortOrder), asc(children.createdAt));

  if (childRows.length <= 1) {
    throw new HttpError("Add another child before deleting this profile.", 400);
  }

  const fallbackChildId = childRows.find((row) => row.id !== childId)?.id ?? null;
  const [parentUser] = await db
    .select({
      selectedChildId: parentUsers.selectedChildId
    })
    .from(parentUsers)
    .where(and(eq(parentUsers.id, parentUserId), eq(parentUsers.householdId, householdId)))
    .limit(1);
  const playlistRows = await db
    .select({
      id: playlists.id
    })
    .from(playlists)
    .where(and(eq(playlists.householdId, householdId), eq(playlists.childId, childId)));
  const playlistIds = playlistRows.map((playlist) => playlist.id);

  await db.transaction(async (tx) => {
    if (parentUser?.selectedChildId === childId) {
      await tx
        .update(parentUsers)
        .set({
          selectedChildId: fallbackChildId,
          updatedAt: new Date()
        })
        .where(and(eq(parentUsers.id, parentUserId), eq(parentUsers.householdId, householdId)));
    }

    await tx
      .delete(playbackSessions)
      .where(and(eq(playbackSessions.householdId, householdId), eq(playbackSessions.childId, childId)));

    await tx
      .delete(watchPlaybackIntervals)
      .where(and(eq(watchPlaybackIntervals.householdId, householdId), eq(watchPlaybackIntervals.childId, childId)));

    await tx
      .delete(watchSessions)
      .where(and(eq(watchSessions.householdId, householdId), eq(watchSessions.childId, childId)));

    if (playlistIds.length > 0) {
      await tx.delete(playlistVideos).where(inArray(playlistVideos.playlistId, playlistIds));
    }

    await tx
      .delete(playlists)
      .where(and(eq(playlists.householdId, householdId), eq(playlists.childId, childId)));

    await tx
      .delete(children)
      .where(and(eq(children.id, childId), eq(children.householdId, householdId)));
  });

  return {
    children: await listChildren(householdId),
    selectedChildId: parentUser?.selectedChildId === childId ? fallbackChildId : parentUser?.selectedChildId ?? fallbackChildId
  };
}
