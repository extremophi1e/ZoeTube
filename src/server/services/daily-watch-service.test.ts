import { describe, expect, it } from "vitest";

import {
  getDailyWatchWindow,
  normalizeDailyWatchTimezone,
  resolveEffectiveTimeLimitSeconds
} from "@/server/services/daily-watch-service";

describe("daily watch limit handling", () => {
  it("falls back to UTC for missing or invalid time zones", () => {
    expect(normalizeDailyWatchTimezone(null)).toBe("UTC");
    expect(normalizeDailyWatchTimezone("Not/A_Timezone")).toBe("UTC");
  });

  it("calculates the reset window in the parent timezone", () => {
    const window = getDailyWatchWindow(
      new Date("2026-04-21T08:00:00.000Z"),
      "00:00",
      "America/Los_Angeles"
    );

    expect(window.startedAt.toISOString()).toBe("2026-04-21T07:00:00.000Z");
    expect(window.endsAt.toISOString()).toBe("2026-04-22T07:00:00.000Z");
    expect(window.timeZone).toBe("America/Los_Angeles");
  });

  it("caps selected playback to the remaining daily time without override", () => {
    const status = {
      enabled: true,
      limitMinutes: 60,
      remainingSeconds: 300,
      resetTime: "00:00",
      resetTimezone: "America/Los_Angeles",
      usedSeconds: 3300,
      windowEndsAt: new Date("2026-04-22T07:00:00.000Z"),
      windowStartedAt: new Date("2026-04-21T07:00:00.000Z")
    };

    expect(resolveEffectiveTimeLimitSeconds(10, false, status)).toBe(300);
    expect(resolveEffectiveTimeLimitSeconds(null, false, status)).toBe(300);
  });

  it("allows override playback to exceed the daily limit", () => {
    const status = {
      enabled: true,
      limitMinutes: 60,
      remainingSeconds: -300,
      resetTime: "00:00",
      resetTimezone: "America/Los_Angeles",
      usedSeconds: 3900,
      windowEndsAt: new Date("2026-04-22T07:00:00.000Z"),
      windowStartedAt: new Date("2026-04-21T07:00:00.000Z")
    };

    expect(resolveEffectiveTimeLimitSeconds(10, false, status)).toBe(0);
    expect(resolveEffectiveTimeLimitSeconds(10, true, status)).toBe(600);
    expect(resolveEffectiveTimeLimitSeconds(null, true, status)).toBeNull();
  });
});
