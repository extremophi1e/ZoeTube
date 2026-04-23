export const CHILD_AVATAR_SOURCE_LIMIT_BYTES = 2 * 1024 * 1024;
export const CHILD_AVATAR_UPLOAD_LIMIT_BYTES = 512 * 1024;
export const CHILD_AVATAR_OUTPUT_SIZE = 192;
export const CHILD_AVATAR_OUTPUT_MIME_TYPE = "image/webp";
export const CHILD_AVATAR_SOURCE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export function isSupportedChildAvatarSourceType(type: string) {
  return CHILD_AVATAR_SOURCE_MIME_TYPES.includes(type as (typeof CHILD_AVATAR_SOURCE_MIME_TYPES)[number]);
}

export function buildChildAvatarUrl(
  childId: string,
  avatarUpdatedAt: Date | string | number | null | undefined,
  hasAvatar: boolean
) {
  if (!hasAvatar || !avatarUpdatedAt) {
    return null;
  }

  const version =
    avatarUpdatedAt instanceof Date
      ? avatarUpdatedAt.getTime()
      : typeof avatarUpdatedAt === "number"
        ? avatarUpdatedAt
        : new Date(avatarUpdatedAt).getTime();

  if (!Number.isFinite(version)) {
    return null;
  }

  return `/api/children/${childId}/avatar?v=${version}`;
}

export function getChildAvatarFallback(name: string) {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);
  const initials = parts.map((part) => part[0]?.toUpperCase() ?? "").join("");

  return initials || "?";
}
