import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import {
  boolean,
  customType,
  doublePrecision,
  integer,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
  uniqueIndex,
  varchar
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date" }).defaultNow().notNull()
};

const bytea = customType<{ data: Buffer }>({
  dataType() {
    return "bytea";
  }
});

export const households = pgTable("households", {
  id: uuid("id").primaryKey().$defaultFn(() => randomUUID()),
  name: varchar("name", { length: 80 }).notNull(),
  childName: varchar("child_name", { length: 80 }).notNull(),
  ...timestamps
});

export const children = pgTable(
  "children",
  {
    id: uuid("id").primaryKey().$defaultFn(() => randomUUID()),
    householdId: uuid("household_id").notNull(),
    name: varchar("name", { length: 80 }).notNull(),
    avatarData: bytea("avatar_data"),
    avatarMimeType: varchar("avatar_mime_type", { length: 64 }),
    avatarUpdatedAt: timestamp("avatar_updated_at", { mode: "date" }),
    themePreference: varchar("theme_preference", { length: 16 }).notNull().default("pink"),
    timeLimitEndBehavior: varchar("time_limit_end_behavior", { length: 16 }).notNull().default("sound"),
    timeLimitSoundRepeatSeconds: integer("time_limit_sound_repeat_seconds").notNull().default(10),
    dailyWatchLimitEnabled: boolean("daily_watch_limit_enabled").notNull().default(false),
    dailyWatchLimitMinutes: integer("daily_watch_limit_minutes").notNull().default(60),
    dailyWatchResetTime: varchar("daily_watch_reset_time", { length: 5 }).notNull().default("00:00"),
    dailyWatchResetTimezone: varchar("daily_watch_reset_timezone", { length: 64 }).notNull().default("UTC"),
    sortOrder: integer("sort_order").notNull().default(0),
    ...timestamps
  },
  (table) => ({
    householdSortOrder: index("children_household_sort_order_idx").on(table.householdId, table.sortOrder)
  })
);

export const parentUsers = pgTable(
  "parent_users",
  {
    id: uuid("id").primaryKey().$defaultFn(() => randomUUID()),
    householdId: uuid("household_id").notNull(),
    selectedChildId: uuid("selected_child_id"),
    email: varchar("email", { length: 191 }).notNull(),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    passcodeHash: varchar("passcode_hash", { length: 255 }).notNull(),
    themePreference: varchar("theme_preference", { length: 16 }).notNull().default("pink"),
    timeLimitEndBehavior: varchar("time_limit_end_behavior", { length: 16 }).notNull().default("sound"),
    timeLimitSoundRepeatSeconds: integer("time_limit_sound_repeat_seconds").notNull().default(10),
    dailyWatchLimitEnabled: boolean("daily_watch_limit_enabled").notNull().default(false),
    dailyWatchLimitMinutes: integer("daily_watch_limit_minutes").notNull().default(60),
    dailyWatchResetTime: varchar("daily_watch_reset_time", { length: 5 }).notNull().default("00:00"),
    dailyWatchResetTimezone: varchar("daily_watch_reset_timezone", { length: 64 }).notNull().default("UTC"),
    ...timestamps
  },
  (table) => ({
    emailUnique: uniqueIndex("parent_users_email_unique").on(table.email)
  })
);

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: uuid("id").primaryKey().$defaultFn(() => randomUUID()),
    parentUserId: uuid("parent_user_id").notNull(),
    childModeChildId: uuid("child_mode_child_id"),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    expiresAt: timestamp("expires_at", { mode: "date" }).notNull(),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull()
  },
  (table) => ({
    tokenHashUnique: uniqueIndex("auth_sessions_token_hash_unique").on(table.tokenHash)
  })
);

export const passcodeUnlockSessions = pgTable(
  "passcode_unlock_sessions",
  {
    id: uuid("id").primaryKey().$defaultFn(() => randomUUID()),
    parentUserId: uuid("parent_user_id").notNull(),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    expiresAt: timestamp("expires_at", { mode: "date" }).notNull(),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull()
  },
  (table) => ({
    tokenHashUnique: uniqueIndex("passcode_unlock_sessions_token_hash_unique").on(table.tokenHash)
  })
);

export const playlists = pgTable(
  "playlists",
  {
    id: uuid("id").primaryKey().$defaultFn(() => randomUUID()),
    householdId: uuid("household_id").notNull(),
    childId: uuid("child_id").notNull(),
    name: varchar("name", { length: 80 }).notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    ...timestamps
  },
  (table) => ({
    householdChildSortOrder: index("playlists_household_child_sort_order_idx").on(
      table.householdId,
      table.childId,
      table.sortOrder
    )
  })
);

export const playlistVideos = pgTable(
  "playlist_videos",
  {
    id: uuid("id").primaryKey().$defaultFn(() => randomUUID()),
    playlistId: uuid("playlist_id").notNull(),
    youtubeVideoId: varchar("youtube_video_id", { length: 32 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    channelTitle: varchar("channel_title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    thumbnailUrl: varchar("thumbnail_url", { length: 512 }).notNull(),
    durationSeconds: integer("duration_seconds"),
    sortOrder: integer("sort_order").notNull().default(0),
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

export const playbackSessions = pgTable(
  "playback_sessions",
  {
    id: uuid("id").primaryKey().$defaultFn(() => randomUUID()),
    householdId: uuid("household_id").notNull(),
    childId: uuid("child_id").notNull(),
    playlistId: uuid("playlist_id").notNull(),
    watchSessionId: uuid("watch_session_id"),
    currentVideoId: uuid("current_video_id").notNull(),
    currentIndex: integer("current_index").notNull().default(0),
    requestedTimeLimitMinutes: integer("requested_time_limit_minutes"),
    timeLimitMinutes: integer("time_limit_minutes"),
    timeLimitSeconds: integer("time_limit_seconds"),
    timeLimitStartedAt: timestamp("time_limit_started_at", { mode: "date" }),
    timeLimitEndsAt: timestamp("time_limit_ends_at", { mode: "date" }),
    dailyLimitOverride: boolean("daily_limit_override").notNull().default(false),
    dailyLimitWindowStartedAt: timestamp("daily_limit_window_started_at", { mode: "date" }),
    dailyLimitWindowEndsAt: timestamp("daily_limit_window_ends_at", { mode: "date" }),
    startedAt: timestamp("started_at", { mode: "date" }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { mode: "date" }).defaultNow().notNull()
  },
  (table) => ({
    householdUnique: uniqueIndex("playback_sessions_household_unique").on(table.householdId)
  })
);

export const watchSessions = pgTable(
  "watch_sessions",
  {
    id: uuid("id").primaryKey().$defaultFn(() => randomUUID()),
    householdId: uuid("household_id").notNull(),
    childId: uuid("child_id").notNull(),
    playlistId: uuid("playlist_id").notNull(),
    playlistName: varchar("playlist_name", { length: 80 }).notNull(),
    requestedTimeLimitMinutes: integer("requested_time_limit_minutes"),
    timeLimitSeconds: integer("time_limit_seconds"),
    timeLimitEndsAt: timestamp("time_limit_ends_at", { mode: "date" }),
    timeLimitEnforced: boolean("time_limit_enforced").notNull().default(true),
    dailyLimitOverride: boolean("daily_limit_override").notNull().default(false),
    dailyLimitWindowStartedAt: timestamp("daily_limit_window_started_at", { mode: "date" }),
    dailyLimitWindowEndsAt: timestamp("daily_limit_window_ends_at", { mode: "date" }),
    startedAt: timestamp("started_at", { mode: "date" }).defaultNow().notNull(),
    endedAt: timestamp("ended_at", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull()
  },
  (table) => ({
    householdChildStartedAt: index("watch_sessions_household_child_started_at_idx").on(
      table.householdId,
      table.childId,
      table.startedAt
    )
  })
);

export const watchPlaybackIntervals = pgTable(
  "watch_playback_intervals",
  {
    id: uuid("id").primaryKey().$defaultFn(() => randomUUID()),
    watchSessionId: uuid("watch_session_id").notNull(),
    householdId: uuid("household_id").notNull(),
    childId: uuid("child_id").notNull(),
    playlistId: uuid("playlist_id").notNull(),
    playlistName: varchar("playlist_name", { length: 80 }).notNull(),
    playlistVideoId: uuid("playlist_video_id").notNull(),
    youtubeVideoId: varchar("youtube_video_id", { length: 32 }).notNull(),
    thumbnailUrl: varchar("thumbnail_url", { length: 512 }).notNull(),
    startedAt: timestamp("started_at", { mode: "date" }).notNull(),
    lastHeartbeatAt: timestamp("last_heartbeat_at", { mode: "date" }).notNull(),
    endedAt: timestamp("ended_at", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { mode: "date" }).defaultNow().notNull()
  },
  (table) => ({
    sessionActive: index("watch_playback_intervals_session_active_idx").on(table.watchSessionId, table.endedAt),
    householdChildStartedAt: index("watch_playback_intervals_household_child_started_at_idx").on(
      table.householdId,
      table.childId,
      table.startedAt
    )
  })
);

export const aiSearchRuns = pgTable("ai_search_runs", {
  id: uuid("id").primaryKey().$defaultFn(() => randomUUID()),
  householdId: uuid("household_id").notNull(),
  query: varchar("query", { length: 120 }).notNull(),
  status: varchar("status", { length: 32 }).notNull().default("pending"),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  completedAt: timestamp("completed_at", { mode: "date" })
});

export const aiSearchCandidates = pgTable(
  "ai_search_candidates",
  {
    id: uuid("id").primaryKey().$defaultFn(() => randomUUID()),
    aiSearchRunId: uuid("ai_search_run_id").notNull(),
    youtubeVideoId: varchar("youtube_video_id", { length: 32 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    channelTitle: varchar("channel_title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    thumbnailUrl: varchar("thumbnail_url", { length: 512 }).notNull(),
    durationSeconds: integer("duration_seconds"),
    modelScore: doublePrecision("model_score").notNull().default(0),
    reason: text("reason").notNull(),
    rankOrder: integer("rank_order").notNull(),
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
