import { describe, expect, it } from "vitest";

import {
  patchDailyWatchLimitPayloadSchema,
  patchPasswordPayloadSchema,
  patchProfileSettingsPayloadSchema
} from "@/lib/contracts/zoetube";

describe("settings contracts", () => {
  it("accepts supported profile theme and child name updates", () => {
    expect(
      patchProfileSettingsPayloadSchema.parse({
        childName: "Zoe",
        timeLimitEndBehavior: "sound_screen",
        timeLimitSoundRepeatSeconds: 30,
        theme: "blue"
      })
    ).toEqual({
      childName: "Zoe",
      timeLimitEndBehavior: "sound_screen",
      timeLimitSoundRepeatSeconds: 30,
      theme: "blue"
    });
  });

  it("validates repeat-sound seconds", () => {
    expect(
      patchProfileSettingsPayloadSchema.parse({
        timeLimitSoundRepeatSeconds: 0
      })
    ).toEqual({
      timeLimitSoundRepeatSeconds: 0
    });

    expect(() =>
      patchProfileSettingsPayloadSchema.parse({
        timeLimitSoundRepeatSeconds: -1
      })
    ).toThrow();
  });

  it("validates daily watch limit fields", () => {
    expect(
      patchDailyWatchLimitPayloadSchema.parse({
        enabled: true,
        limitMinutes: 60,
        resetTime: "00:00",
        resetTimezone: "America/Los_Angeles"
      })
    ).toEqual({
      enabled: true,
      limitMinutes: 60,
      resetTime: "00:00",
      resetTimezone: "America/Los_Angeles"
    });

    expect(() =>
      patchDailyWatchLimitPayloadSchema.parse({
        enabled: true,
        limitMinutes: 0,
        resetTime: "24:00",
        resetTimezone: "America/Los_Angeles"
      })
    ).toThrow();
  });

  it("requires new passwords to be at least 8 characters", () => {
    expect(() =>
      patchPasswordPayloadSchema.parse({
        currentPassword: "old-password",
        password: "short"
      })
    ).toThrow();

    expect(
      patchPasswordPayloadSchema.parse({
        currentPassword: "old-password",
        password: "new-pass"
      })
    ).toEqual({
      currentPassword: "old-password",
      password: "new-pass"
    });
  });
});
