import { randomUUID } from "node:crypto";
import {
  boolean,
  char,
  double,
  int,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar
} from "drizzle-orm/mysql-core";

const timestamps = {
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date" }).defaultNow().onUpdateNow().notNull()
};

export const households = mysqlTable("households", {
  id: char("id", { length: 36 }).primaryKey().$defaultFn(() => randomUUID()),
  name: varchar("name", { length: 80 }).notNull(),
  childName: varchar("child_name", { length: 80 }).notNull(),
  ...timestamps
});

export const parentUsers = mysqlTable(
  "parent_users",
  {
    id: char("id", { length: 36 }).primaryKey().$defaultFn(() => randomUUID()),
    householdId: char("household_id", { length: 36 }).notNull(),
    email: varchar("email", { length: 191 }).notNull(),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    passcodeHash: varchar("passcode_hash", { length: 255 }).notNull(),
    ...timestamps
  },
  (table) => ({
    emailUnique: uniqueIndex("parent_users_email_unique").on(table.email)
  })
);

export const authSessions = mysqlTable(
  "auth_sessions",
  {
    id: char("id", { length: 36 }).primaryKey().$defaultFn(() => randomUUID()),
    parentUserId: char("parent_user_id", { length: 36 }).notNull(),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    expiresAt: timestamp("expires_at", { mode: "date" }).notNull(),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull()
  },
  (table) => ({
    tokenHashUnique: uniqueIndex("auth_sessions_token_hash_unique").on(table.tokenHash)
  })
);

export const passcodeUnlockSessions = mysqlTable(
  "passcode_unlock_sessions",
  {
    id: char("id", { length: 36 }).primaryKey().$defaultFn(() => randomUUID()),
    parentUserId: char("parent_user_id", { length: 36 }).notNull(),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    expiresAt: timestamp("expires_at", { mode: "date" }).notNull(),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull()
  },
  (table) => ({
    tokenHashUnique: uniqueIndex("passcode_unlock_sessions_token_hash_unique").on(table.tokenHash)
  })
);

export const playlists = mysqlTable("playlists", {
  id: char("id", { length: 36 }).primaryKey().$defaultFn(() => randomUUID()),
  householdId: char("household_id", { length: 36 }).notNull(),
  name: varchar("name", { length: 80 }).notNull(),
  sortOrder: int("sort_order").notNull().default(0),
  ...timestamps
});

export const playlistVideos = mysqlTable(
  "playlist_videos",
  {
    id: char("id", { length: 36 }).primaryKey().$defaultFn(() => randomUUID()),
    playlistId: char("playlist_id", { length: 36 }).notNull(),
    youtubeVideoId: varchar("youtube_video_id", { length: 32 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    channelTitle: varchar("channel_title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    thumbnailUrl: varchar("thumbnail_url", { length: 512 }).notNull(),
    durationSeconds: int("duration_seconds"),
    sortOrder: int("sort_order").notNull().default(0),
    approvedAt: timestamp("approved_at", { mode: "date" }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull()
  },
  (table) => ({
    uniqueVideoPerPlaylist: uniqueIndex("playlist_videos_playlist_youtube_unique").on(
      table.playlistId,
      table.youtubeVideoId
    )
  })
);

export const playbackSessions = mysqlTable(
  "playback_sessions",
  {
    id: char("id", { length: 36 }).primaryKey().$defaultFn(() => randomUUID()),
    householdId: char("household_id", { length: 36 }).notNull(),
    playlistId: char("playlist_id", { length: 36 }).notNull(),
    currentVideoId: char("current_video_id", { length: 36 }).notNull(),
    currentIndex: int("current_index").notNull().default(0),
    startedAt: timestamp("started_at", { mode: "date" }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { mode: "date" }).defaultNow().onUpdateNow().notNull()
  },
  (table) => ({
    householdUnique: uniqueIndex("playback_sessions_household_unique").on(table.householdId)
  })
);

export const aiSearchRuns = mysqlTable("ai_search_runs", {
  id: char("id", { length: 36 }).primaryKey().$defaultFn(() => randomUUID()),
  householdId: char("household_id", { length: 36 }).notNull(),
  query: varchar("query", { length: 120 }).notNull(),
  status: varchar("status", { length: 32 }).notNull().default("pending"),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  completedAt: timestamp("completed_at", { mode: "date" })
});

export const aiSearchCandidates = mysqlTable(
  "ai_search_candidates",
  {
    id: char("id", { length: 36 }).primaryKey().$defaultFn(() => randomUUID()),
    aiSearchRunId: char("ai_search_run_id", { length: 36 }).notNull(),
    youtubeVideoId: varchar("youtube_video_id", { length: 32 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    channelTitle: varchar("channel_title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    thumbnailUrl: varchar("thumbnail_url", { length: 512 }).notNull(),
    durationSeconds: int("duration_seconds"),
    modelScore: double("model_score").notNull().default(0),
    reason: text("reason").notNull(),
    rankOrder: int("rank_order").notNull(),
    madeForKids: boolean("made_for_kids").notNull().default(false),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull()
  },
  (table) => ({
    uniqueCandidate: uniqueIndex("ai_search_candidates_run_youtube_unique").on(
      table.aiSearchRunId,
      table.youtubeVideoId
    )
  })
);
