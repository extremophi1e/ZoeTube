import { clsx, type ClassValue } from "clsx";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function formatDuration(totalSeconds: number | null) {
  if (totalSeconds === null) {
    return "Unknown";
  }

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function normalizeYoutubeThumbnailUrl(url: string) {
  try {
    const parsed = new URL(url);
    const isYoutubeThumbnailHost = parsed.hostname === "i.ytimg.com" || parsed.hostname === "img.youtube.com";

    if (!isYoutubeThumbnailHost) {
      return url;
    }

    parsed.pathname = parsed.pathname.replace(/\/(?:default|hqdefault|hq720|sddefault)\.(jpg|webp)$/i, "/mqdefault.$1");
    return parsed.toString();
  } catch {
    return url;
  }
}

export function shuffleStartIndex(length: number) {
  if (length <= 1) {
    return 0;
  }

  return Math.floor(Math.random() * length);
}

export function wrapIndex(index: number, length: number) {
  if (length === 0) {
    return 0;
  }

  return ((index % length) + length) % length;
}

export function toIsoString(value: Date | string) {
  return value instanceof Date ? value.toISOString() : value;
}
