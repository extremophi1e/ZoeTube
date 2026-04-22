import { describe, expect, it } from "vitest";

import {
  computeTimeLimitEndsAt,
  computeTimeLimitEndsAtFromSeconds,
  getCountdownProgress,
  isTimeLimitExpired
} from "@/lib/time-limit";

describe("time limit helpers", () => {
  it("computes a deadline from minutes", () => {
    expect(computeTimeLimitEndsAt(new Date("2026-04-21T10:00:00.000Z"), 20).toISOString()).toBe(
      "2026-04-21T10:20:00.000Z"
    );
  });

  it("computes a deadline from seconds", () => {
    expect(computeTimeLimitEndsAtFromSeconds(new Date("2026-04-21T10:00:00.000Z"), 75).toISOString()).toBe(
      "2026-04-21T10:01:15.000Z"
    );
  });

  it("detects expired deadlines", () => {
    expect(isTimeLimitExpired("2026-04-21T10:00:00.000Z", new Date("2026-04-21T10:00:01.000Z"))).toBe(true);
    expect(isTimeLimitExpired("2026-04-21T10:00:00.000Z", new Date("2026-04-21T09:59:59.000Z"))).toBe(false);
  });

  it("calculates countdown progress", () => {
    expect(
      getCountdownProgress(
        "2026-04-21T10:00:00.000Z",
        "2026-04-21T10:10:00.000Z",
        new Date("2026-04-21T10:05:00.000Z")
      )
    ).toBe(0.5);
  });
});
