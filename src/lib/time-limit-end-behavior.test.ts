import { describe, expect, it } from "vitest";

import { timeLimitBehaviorPlaysSound, timeLimitBehaviorShowsScreen } from "@/lib/time-limit-end-behavior";

describe("time limit end behavior", () => {
  it("treats sound and screen actions independently", () => {
    expect(timeLimitBehaviorPlaysSound("sound")).toBe(true);
    expect(timeLimitBehaviorShowsScreen("sound")).toBe(false);

    expect(timeLimitBehaviorPlaysSound("screen")).toBe(false);
    expect(timeLimitBehaviorShowsScreen("screen")).toBe(true);

    expect(timeLimitBehaviorPlaysSound("sound_screen")).toBe(true);
    expect(timeLimitBehaviorShowsScreen("sound_screen")).toBe(true);

    expect(timeLimitBehaviorPlaysSound("nothing")).toBe(false);
    expect(timeLimitBehaviorShowsScreen("nothing")).toBe(false);
  });
});
