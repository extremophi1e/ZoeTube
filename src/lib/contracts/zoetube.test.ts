import { describe, expect, it } from "vitest";

import {
  bootstrapResponseSchema,
  childSchema,
  patchDailyWatchLimitPayloadSchema,
  patchPasscodePayloadSchema,
  patchPasswordPayloadSchema,
  patchProfileSettingsPayloadSchema
} from "@/lib/contracts/zoetube";

const childId = "11111111-1111-4111-8111-111111111111";

describe("settings contracts", () => {
  it("accepts child avatar urls in child summaries", () => {
    expect(
      childSchema.parse({
        id: childId,
        name: "Zoe",
        avatarUrl: "/api/children/111/avatar?v=123",
        theme: "pink",
        sortOrder: 0
      })
    ).toEqual({
      id: childId,
      name: "Zoe",
      avatarUrl: "/api/children/111/avatar?v=123",
      theme: "pink",
      sortOrder: 0
    });
  });

  it("accepts supported profile theme and child name updates", () => {
    expect(
      patchProfileSettingsPayloadSchema.parse({
        childId,
        childName: "Zoe",
        timeLimitEndBehavior: "sound_screen",
        timeLimitSoundRepeatSeconds: 30,
        theme: "blue"
      })
    ).toEqual({
      childId,
      childName: "Zoe",
      timeLimitEndBehavior: "sound_screen",
      timeLimitSoundRepeatSeconds: 30,
      theme: "blue"
    });
  });

  it("validates repeat-sound seconds", () => {
    expect(
      patchProfileSettingsPayloadSchema.parse({
        childId,
        timeLimitSoundRepeatSeconds: 0
      })
    ).toEqual({
      childId,
      timeLimitSoundRepeatSeconds: 0
    });

    expect(() =>
      patchProfileSettingsPayloadSchema.parse({
        childId,
        timeLimitSoundRepeatSeconds: -1
      })
    ).toThrow();
  });

  it("validates daily watch limit fields", () => {
    expect(
      patchDailyWatchLimitPayloadSchema.parse({
        childId,
        enabled: true,
        limitMinutes: 60,
        resetTime: "00:00",
        resetTimezone: "America/Los_Angeles"
      })
    ).toEqual({
      childId,
      enabled: true,
      limitMinutes: 60,
      resetTime: "00:00",
      resetTimezone: "America/Los_Angeles"
    });

    expect(() =>
      patchDailyWatchLimitPayloadSchema.parse({
        childId,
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

  it("accepts bootstrap app mode fields", () => {
    expect(
      bootstrapResponseSchema.parse({
        configured: true,
        authenticated: true,
        appMode: "child",
        childModeChildId: childId,
        children: [],
        selectedChildId: null,
        childName: "Zoe",
        householdName: "Home",
        passcode: {
          unlocked: false,
          expiresAt: null
        },
        theme: "pink",
        timeLimitEndBehavior: "sound",
        timeLimitSoundRepeatSeconds: 10,
        playback: null
      })
    ).toMatchObject({
      appMode: "child",
      childModeChildId: childId
    });
  });

  it("requires both current and new passcodes to be four digits", () => {
    expect(
      patchPasscodePayloadSchema.parse({
        currentPasscode: "1234",
        passcode: "5678"
      })
    ).toEqual({
      currentPasscode: "1234",
      passcode: "5678"
    });

    expect(() =>
      patchPasscodePayloadSchema.parse({
        currentPasscode: "123",
        passcode: "abcd"
      })
    ).toThrow();
  });
});
