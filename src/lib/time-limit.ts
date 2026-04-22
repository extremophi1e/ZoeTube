export const TIME_LIMIT_PRESET_MINUTES = [1, 2, 5, 10, 20, 30, 60] as const;
export const MIN_CUSTOM_TIME_LIMIT_MINUTES = 1;
export const MAX_CUSTOM_TIME_LIMIT_MINUTES = 720;

export function computeTimeLimitEndsAt(startedAt: Date, timeLimitMinutes: number) {
  return new Date(startedAt.getTime() + timeLimitMinutes * 60_000);
}

export function computeTimeLimitEndsAtFromSeconds(startedAt: Date, timeLimitSeconds: number) {
  return new Date(startedAt.getTime() + timeLimitSeconds * 1000);
}

export function isTimeLimitExpired(timeLimitEndsAt: Date | string | null | undefined, now = new Date()) {
  if (!timeLimitEndsAt) {
    return false;
  }

  const endsAt = timeLimitEndsAt instanceof Date ? timeLimitEndsAt : new Date(timeLimitEndsAt);
  return endsAt.getTime() <= now.getTime();
}

export function getCountdownProgress(
  timeLimitStartedAt: Date | string | null | undefined,
  timeLimitEndsAt: Date | string | null | undefined,
  now = new Date()
) {
  if (!timeLimitStartedAt || !timeLimitEndsAt) {
    return 1;
  }

  const startedAt = timeLimitStartedAt instanceof Date ? timeLimitStartedAt : new Date(timeLimitStartedAt);
  const endsAt = timeLimitEndsAt instanceof Date ? timeLimitEndsAt : new Date(timeLimitEndsAt);
  const totalMs = endsAt.getTime() - startedAt.getTime();

  if (totalMs <= 0) {
    return 0;
  }

  const remainingMs = endsAt.getTime() - now.getTime();
  return Math.min(Math.max(remainingMs / totalMs, 0), 1);
}
