import { z } from "zod";

import { MAX_CUSTOM_TIME_LIMIT_MINUTES, MIN_CUSTOM_TIME_LIMIT_MINUTES } from "@/lib/time-limit";

export const themePreferenceSchema = z.enum(["pink", "blue"]);
export const appModeSchema = z.enum(["parent", "child"]);
export const timeLimitEndBehaviorSchema = z.enum(["sound", "screen", "sound_screen", "nothing"]);
export const timeLimitSoundRepeatSecondsSchema = z.number().int().min(0).max(3600);
export const resetTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const playlistVideoSchema = z.object({
  id: z.string().uuid(),
  youtubeVideoId: z.string().min(3),
  title: z.string().min(1),
  channelTitle: z.string().min(1),
  description: z.string().default(""),
  thumbnailUrl: z.string().url(),
  durationSeconds: z.number().int().nonnegative().nullable(),
  sortOrder: z.number().int().nonnegative()
});

export const childSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  avatarUrl: z.string().min(1).nullable(),
  theme: themePreferenceSchema,
  sortOrder: z.number().int().nonnegative()
});

export const playlistSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(80),
  sortOrder: z.number().int().nonnegative(),
  videoCount: z.number().int().nonnegative(),
  videos: z.array(playlistVideoSchema)
});

export const playbackSessionSchema = z.object({
  playlistId: z.string().uuid(),
  playlistName: z.string().min(1),
  watchSessionId: z.string().uuid().nullable(),
  requestedTimeLimitMinutes: z.number().int().min(MIN_CUSTOM_TIME_LIMIT_MINUTES).max(MAX_CUSTOM_TIME_LIMIT_MINUTES).nullable(),
  timeLimitMinutes: z.number().int().nonnegative().nullable(),
  timeLimitSeconds: z.number().int().nonnegative().nullable(),
  remainingTimeLimitSeconds: z.number().nonnegative().nullable(),
  timeLimitStartedAt: z.string().nullable(),
  timeLimitEndsAt: z.string().nullable(),
  timeLimitExpired: z.boolean(),
  dailyLimitOverride: z.boolean(),
  dailyLimitWindowStartedAt: z.string().nullable(),
  dailyLimitWindowEndsAt: z.string().nullable(),
  currentVideoId: z.string().uuid(),
  currentYoutubeVideoId: z.string().min(3),
  currentIndex: z.number().int().nonnegative(),
  startedAt: z.string(),
  updatedAt: z.string(),
  videos: z.array(playlistVideoSchema)
});

export const aiSearchCandidateSchema = z.object({
  youtubeVideoId: z.string().min(3),
  title: z.string().min(1),
  channelTitle: z.string().min(1),
  description: z.string().default(""),
  thumbnailUrl: z.string().url(),
  durationSeconds: z.number().int().nonnegative().nullable(),
  score: z.number().min(0).max(1),
  reason: z.string().min(1),
  madeForKids: z.boolean().optional()
});

export const passcodeStatusSchema = z.object({
  unlocked: z.boolean(),
  expiresAt: z.string().nullable()
});

export const bootstrapResponseSchema = z.object({
  configured: z.boolean(),
  authenticated: z.boolean(),
  appMode: appModeSchema,
  childModeChildId: z.string().uuid().nullable(),
  children: z.array(childSchema),
  selectedChildId: z.string().uuid().nullable(),
  childName: z.string().nullable(),
  householdName: z.string().nullable(),
  passcode: passcodeStatusSchema,
  theme: themePreferenceSchema,
  timeLimitEndBehavior: timeLimitEndBehaviorSchema,
  timeLimitSoundRepeatSeconds: timeLimitSoundRepeatSecondsSchema,
  playback: playbackSessionSchema.nullable()
});

export const setupPayloadSchema = z.object({
  householdName: z.string().trim().min(2).max(80),
  childName: z.string().trim().min(2).max(80).optional(),
  childNames: z.string().trim().min(2).max(500).optional(),
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
  passcode: z.string().regex(/^\d{4}$/)
}).refine((payload) => payload.childNames || payload.childName, {
  message: "Enter at least one child name.",
  path: ["childNames"]
});

export const loginPayloadSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1)
});

export const passcodeUnlockPayloadSchema = z.object({
  passcode: z.string().regex(/^\d{4}$/)
});

export const childModeEnterPayloadSchema = z.object({
  childId: z.string().uuid()
});

export const createPlaylistPayloadSchema = z.object({
  childId: z.string().uuid(),
  name: z.string().trim().min(1).max(80)
});

export const patchPlaylistPayloadSchema = z.object({
  childId: z.string().uuid().optional(),
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(80).optional(),
  orderedIds: z.array(z.string().uuid()).optional()
});

export const playlistVideoInputSchema = z.object({
  youtubeVideoId: z.string().min(3),
  title: z.string().min(1),
  channelTitle: z.string().min(1),
  description: z.string().default(""),
  thumbnailUrl: z.string().url(),
  durationSeconds: z.number().int().nonnegative().nullable()
});

export const bulkAddPlaylistVideosPayloadSchema = z.object({
  videos: z.array(playlistVideoInputSchema).min(1).max(50)
});

export const manualAddPlaylistVideoPayloadSchema = z.object({
  source: z.string().trim().min(3).max(500)
});

export const reorderPlaylistVideosPayloadSchema = z.object({
  orderedIds: z.array(z.string().uuid()).min(1)
});

export const aiVideoSearchPayloadSchema = z.object({
  playlistId: z.string().uuid().optional(),
  query: z.string().trim().min(2).max(120)
});

export const youtubeChannelLookupPayloadSchema = z.object({
  videoIds: z.array(z.string().min(3)).min(1).max(50)
});

export const selectPlaylistPayloadSchema = z.object({
  playlistId: z.string().uuid(),
  startIndex: z.number().int().nonnegative().optional(),
  requestedTimeLimitMinutes: z
    .number()
    .int()
    .min(MIN_CUSTOM_TIME_LIMIT_MINUTES)
    .max(MAX_CUSTOM_TIME_LIMIT_MINUTES)
    .nullable()
    .optional(),
  timeLimitMinutes: z
    .number()
    .int()
    .min(MIN_CUSTOM_TIME_LIMIT_MINUTES)
    .max(MAX_CUSTOM_TIME_LIMIT_MINUTES)
    .nullable()
    .optional(),
  dailyLimitOverride: z.boolean().optional(),
  dailyWatchResetTimezone: z.string().min(1).max(64).optional()
});

export const navigatePlaybackPayloadSchema = z.object({
  direction: z.enum(["next", "previous", "jump"]),
  targetIndex: z.number().int().nonnegative().optional()
});

export const watchHeartbeatPayloadSchema = z.object({
  watchSessionId: z.string().uuid(),
  playlistVideoId: z.string().uuid(),
  youtubeVideoId: z.string().min(3),
  thumbnailUrl: z.string().url()
});

export const watchStopPayloadSchema = z.object({
  watchSessionId: z.string().uuid()
});

export const watchStatsVideoSchema = z.object({
  youtubeVideoId: z.string().min(3),
  thumbnailUrl: z.string().url(),
  totalWatchSeconds: z.number().int().nonnegative()
});

export const watchStatsPlaylistSchema = z.object({
  playlistId: z.string().uuid(),
  name: z.string().min(1)
});

export const watchStatsDaySchema = z.object({
  date: z.string(),
  totalWatchSeconds: z.number().int().nonnegative(),
  totalWatchSessions: z.number().int().nonnegative(),
  videos: z.array(watchStatsVideoSchema),
  playlists: z.array(watchStatsPlaylistSchema)
});

export const watchStatsResponseSchema = z.object({
  childId: z.string().uuid(),
  childName: z.string().min(1),
  avatarUrl: z.string().min(1).nullable(),
  days: z.array(watchStatsDaySchema),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  totalDays: z.number().int().nonnegative(),
  totalPages: z.number().int().positive()
});

export const createChildrenPayloadSchema = z.object({
  names: z.string().trim().min(2).max(500)
});

export const patchChildPayloadSchema = z.object({
  name: z.string().trim().min(2).max(80)
});

export const dailyWatchStatusSchema = z.object({
  enabled: z.boolean(),
  limitMinutes: z.number().int().positive(),
  resetTime: resetTimeSchema,
  resetTimezone: z.string().min(1),
  windowStartedAt: z.string(),
  windowEndsAt: z.string(),
  usedSeconds: z.number().int(),
  remainingSeconds: z.number().int()
});

export const settingsResponseSchema = z.object({
  childId: z.string().uuid(),
  childName: z.string().min(1),
  avatarUrl: z.string().min(1).nullable(),
  email: z.string().email(),
  theme: themePreferenceSchema,
  timeLimitEndBehavior: timeLimitEndBehaviorSchema,
  timeLimitSoundRepeatSeconds: timeLimitSoundRepeatSecondsSchema,
  dailyWatch: dailyWatchStatusSchema
});

export const patchProfileSettingsPayloadSchema = z.object({
  childId: z.string().uuid(),
  childName: z.string().trim().min(2).max(80).optional(),
  timeLimitEndBehavior: timeLimitEndBehaviorSchema.optional(),
  timeLimitSoundRepeatSeconds: timeLimitSoundRepeatSecondsSchema.optional(),
  theme: themePreferenceSchema.optional()
});

export const patchDailyWatchLimitPayloadSchema = z.object({
  childId: z.string().uuid(),
  enabled: z.boolean(),
  limitMinutes: z.number().int().min(1).max(1440),
  resetTime: resetTimeSchema,
  resetTimezone: z.string().min(1).max(64)
});

export const patchEmailPayloadSchema = z.object({
  currentPassword: z.string().min(1),
  email: z.string().trim().email()
});

export const patchPasswordPayloadSchema = z.object({
  currentPassword: z.string().min(1),
  password: z.string().min(8).max(128)
});

export const patchPasscodePayloadSchema = z.object({
  currentPasscode: z.string().regex(/^\d{4}$/),
  passcode: z.string().regex(/^\d{4}$/)
});

export type PlaylistVideo = z.infer<typeof playlistVideoSchema>;
export type Child = z.infer<typeof childSchema>;
export type Playlist = z.infer<typeof playlistSchema>;
export type PlaybackSession = z.infer<typeof playbackSessionSchema>;
export type PasscodeStatus = z.infer<typeof passcodeStatusSchema>;
export type AiSearchCandidate = z.infer<typeof aiSearchCandidateSchema>;
export type BootstrapResponse = z.infer<typeof bootstrapResponseSchema>;
export type SetupPayload = z.infer<typeof setupPayloadSchema>;
export type LoginPayload = z.infer<typeof loginPayloadSchema>;
export type CreatePlaylistPayload = z.infer<typeof createPlaylistPayloadSchema>;
export type PlaylistVideoInput = z.infer<typeof playlistVideoInputSchema>;
export type NavigatePlaybackPayload = z.infer<typeof navigatePlaybackPayloadSchema>;
export type WatchHeartbeatPayload = z.infer<typeof watchHeartbeatPayloadSchema>;
export type WatchStopPayload = z.infer<typeof watchStopPayloadSchema>;
export type WatchStatsDay = z.infer<typeof watchStatsDaySchema>;
export type WatchStatsResponse = z.infer<typeof watchStatsResponseSchema>;
export type AppMode = z.infer<typeof appModeSchema>;
export type ThemePreference = z.infer<typeof themePreferenceSchema>;
export type TimeLimitEndBehavior = z.infer<typeof timeLimitEndBehaviorSchema>;
export type DailyWatchStatus = z.infer<typeof dailyWatchStatusSchema>;
export type SettingsResponse = z.infer<typeof settingsResponseSchema>;
