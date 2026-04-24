import type { PlaybackSession, Playlist } from "@/lib/contracts/zoetube";
import { computeTimeLimitEndsAtFromSeconds } from "@/lib/time-limit";
import { shuffleStartIndex, toIsoString, wrapIndex } from "@/lib/utils";

const OPTIMISTIC_PLAYBACK_STORAGE_KEY = "zoetube.optimisticPlayback";
const DASHBOARD_ERROR_STORAGE_KEY = "zoetube.dashboardError";
const CHILD_FULLSCREEN_REQUEST_STORAGE_KEY = "zoetube.childFullscreenRequest";

type OptimisticPlaybackRecord = {
  error: string | null;
  playback: PlaybackSession;
  status: "failed" | "pending";
};

type OptimisticPlaybackOptions = {
  dailyLimitOverride?: boolean;
  dailyLimitWindowEndsAt?: string | null;
  dailyLimitWindowStartedAt?: string | null;
  effectiveTimeLimitSeconds?: number | null;
  requestedTimeLimitMinutes?: number | null;
};

function canUseStorage() {
  return typeof window !== "undefined" && typeof window.sessionStorage !== "undefined";
}

export function pickPlaybackStartIndex(videoCount: number) {
  return shuffleStartIndex(videoCount);
}

export function buildOptimisticPlaybackSession(
  playlist: Playlist,
  currentIndex: number,
  options: OptimisticPlaybackOptions = {}
): PlaybackSession {
  const normalizedIndex = wrapIndex(currentIndex, playlist.videos.length);
  const nowDate = new Date();
  const now = toIsoString(nowDate);
  const effectiveTimeLimitSeconds = options.effectiveTimeLimitSeconds ?? null;
  const timeLimitEndsAt =
    effectiveTimeLimitSeconds === null ? null : computeTimeLimitEndsAtFromSeconds(nowDate, effectiveTimeLimitSeconds);
  const currentVideo = playlist.videos[normalizedIndex];

  return {
    playlistId: playlist.id,
    playlistName: playlist.name,
    watchSessionId: null,
    requestedTimeLimitMinutes: options.requestedTimeLimitMinutes ?? null,
    timeLimitMinutes: effectiveTimeLimitSeconds === null ? null : Math.ceil(effectiveTimeLimitSeconds / 60),
    timeLimitSeconds: effectiveTimeLimitSeconds,
    remainingTimeLimitSeconds: effectiveTimeLimitSeconds,
    timeLimitStartedAt: effectiveTimeLimitSeconds === null ? null : now,
    timeLimitEndsAt: timeLimitEndsAt ? toIsoString(timeLimitEndsAt) : null,
    timeLimitExpired: effectiveTimeLimitSeconds === 0,
    dailyLimitOverride: options.dailyLimitOverride ?? false,
    dailyLimitWindowStartedAt: options.dailyLimitWindowStartedAt ?? null,
    dailyLimitWindowEndsAt: options.dailyLimitWindowEndsAt ?? null,
    currentVideoId: currentVideo.id,
    currentYoutubeVideoId: currentVideo.youtubeVideoId,
    currentIndex: normalizedIndex,
    startedAt: now,
    updatedAt: now,
    videos: playlist.videos.map((video, index) => ({
      ...video,
      sortOrder: index
    }))
  };
}

export function readOptimisticPlaybackRecord() {
  if (!canUseStorage()) {
    return null;
  }

  const raw = window.sessionStorage.getItem(OPTIMISTIC_PLAYBACK_STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as OptimisticPlaybackRecord;
  } catch {
    window.sessionStorage.removeItem(OPTIMISTIC_PLAYBACK_STORAGE_KEY);
    return null;
  }
}

export function writePendingOptimisticPlayback(playback: PlaybackSession) {
  if (!canUseStorage()) {
    return;
  }

  window.sessionStorage.setItem(
    OPTIMISTIC_PLAYBACK_STORAGE_KEY,
    JSON.stringify({
      error: null,
      playback,
      status: "pending"
    } satisfies OptimisticPlaybackRecord)
  );
}

export function writeFailedOptimisticPlayback(playback: PlaybackSession, error: string) {
  if (!canUseStorage()) {
    return;
  }

  window.sessionStorage.setItem(
    OPTIMISTIC_PLAYBACK_STORAGE_KEY,
    JSON.stringify({
      error,
      playback,
      status: "failed"
    } satisfies OptimisticPlaybackRecord)
  );
}

export function clearOptimisticPlaybackRecord() {
  if (!canUseStorage()) {
    return;
  }

  window.sessionStorage.removeItem(OPTIMISTIC_PLAYBACK_STORAGE_KEY);
}

export function readDashboardError() {
  if (!canUseStorage()) {
    return null;
  }

  const error = window.sessionStorage.getItem(DASHBOARD_ERROR_STORAGE_KEY);
  if (!error) {
    return null;
  }

  window.sessionStorage.removeItem(DASHBOARD_ERROR_STORAGE_KEY);
  return error;
}

export function writeDashboardError(error: string) {
  if (!canUseStorage()) {
    return;
  }

  window.sessionStorage.setItem(DASHBOARD_ERROR_STORAGE_KEY, error);
}

export function readPendingChildFullscreenRequest() {
  if (!canUseStorage()) {
    return false;
  }

  return window.sessionStorage.getItem(CHILD_FULLSCREEN_REQUEST_STORAGE_KEY) === "pending";
}

export function writePendingChildFullscreenRequest() {
  if (!canUseStorage()) {
    return;
  }

  window.sessionStorage.setItem(CHILD_FULLSCREEN_REQUEST_STORAGE_KEY, "pending");
}

export function clearPendingChildFullscreenRequest() {
  if (!canUseStorage()) {
    return;
  }

  window.sessionStorage.removeItem(CHILD_FULLSCREEN_REQUEST_STORAGE_KEY);
}
