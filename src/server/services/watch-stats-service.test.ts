import { describe, expect, it } from "vitest";

import {
  getEffectiveWatchIntervalEnd,
  normalizeStatsTimeZone,
  splitIntervalByDate
} from "@/server/services/watch-stats-service";

describe("watch stats time handling", () => {
  it("falls back to UTC for missing or invalid time zones", () => {
    expect(normalizeStatsTimeZone(null)).toBe("UTC");
    expect(normalizeStatsTimeZone("Not/A_Timezone")).toBe("UTC");
  });

  it("caps abandoned playback shortly after the last heartbeat", () => {
    const startedAt = new Date("2026-04-21T10:00:00.000Z");
    const lastHeartbeatAt = new Date("2026-04-21T10:00:10.000Z");
    const now = new Date("2026-04-21T10:05:00.000Z");

    expect(getEffectiveWatchIntervalEnd(startedAt, lastHeartbeatAt, null, now).toISOString()).toBe(
      "2026-04-21T10:00:30.000Z"
    );
  });

  it("uses a real stop time when the interval closes before the abandoned cap", () => {
    const startedAt = new Date("2026-04-21T10:00:00.000Z");
    const lastHeartbeatAt = new Date("2026-04-21T10:00:10.000Z");
    const endedAt = new Date("2026-04-21T10:00:14.000Z");
    const now = new Date("2026-04-21T10:05:00.000Z");

    expect(getEffectiveWatchIntervalEnd(startedAt, lastHeartbeatAt, endedAt, now).toISOString()).toBe(
      endedAt.toISOString()
    );
  });

  it("uses a hard time-limit cap before heartbeat and stop caps", () => {
    const startedAt = new Date("2026-04-21T10:00:00.000Z");
    const lastHeartbeatAt = new Date("2026-04-21T10:10:00.000Z");
    const now = new Date("2026-04-21T10:20:00.000Z");
    const hardCapAt = new Date("2026-04-21T10:05:00.000Z");

    expect(getEffectiveWatchIntervalEnd(startedAt, lastHeartbeatAt, null, now, hardCapAt).toISOString()).toBe(
      hardCapAt.toISOString()
    );
  });

  it("splits watch time across parent-local dates", () => {
    const segments = splitIntervalByDate(
      new Date("2026-04-21T06:59:50.000Z"),
      new Date("2026-04-21T07:00:10.000Z"),
      "America/Los_Angeles"
    );

    expect(segments).toEqual([
      { date: "2026-04-20", seconds: 10 },
      { date: "2026-04-21", seconds: 10 }
    ]);
  });
});
