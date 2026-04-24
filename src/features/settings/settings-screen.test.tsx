import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiRequest } from "@/lib/client-api";
import type { SettingsResponse } from "@/lib/contracts/zoetube";
import { SettingsScreen } from "@/features/settings/settings-screen";

const { push } = vi.hoisted(() => ({
  push: vi.fn()
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push
  })
}));

vi.mock("@/lib/client-api", () => ({
  apiRequest: vi.fn()
}));

const settings: SettingsResponse = {
  childId: "11111111-1111-4111-8111-111111111111",
  childName: "Zoe",
  avatarUrl: null,
  dailyWatch: {
    enabled: true,
    limitMinutes: 60,
    remainingSeconds: 3600,
    resetTime: "00:00",
    resetTimezone: "America/Los_Angeles",
    usedSeconds: 0,
    windowEndsAt: "2026-04-22T07:00:00.000Z",
    windowStartedAt: "2026-04-21T07:00:00.000Z"
  },
  email: "parent@example.com",
  timeLimitEndBehavior: "screen",
  timeLimitSoundRepeatSeconds: 0,
  theme: "pink"
};

describe("SettingsScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.documentElement.dataset.theme = "pink";
  });

  it("loads settings and navigates back to the dashboard", async () => {
    const user = userEvent.setup();
    vi.mocked(apiRequest).mockResolvedValue(settings);

    render(<SettingsScreen />);

    expect(await screen.findByDisplayValue("Zoe")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^upload avatar$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /child/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /dashboard/i }));
    expect(push).toHaveBeenCalledWith("/");
  });

  it("applies theme updates optimistically", async () => {
    const user = userEvent.setup();
    vi.mocked(apiRequest)
      .mockResolvedValueOnce(settings)
      .mockResolvedValueOnce({
        ...settings,
        theme: "blue"
      });

    render(<SettingsScreen />);

    await screen.findByText("Blue rocket");
    await user.click(screen.getByRole("button", { name: /blue rocket/i }));

    expect(document.documentElement.dataset.theme).toBe("blue");
    await waitFor(() =>
      expect(apiRequest).toHaveBeenLastCalledWith(
        "/api/settings/profile",
        expect.objectContaining({
          body: JSON.stringify({ childId: settings.childId, theme: "blue" }),
          method: "PATCH"
        })
      )
    );
  });

  it("does not show repeat-save loading when toggling play sound", async () => {
    const user = userEvent.setup();
    let resolveToggle: (value: SettingsResponse) => void = () => undefined;
    const toggleRequest = new Promise<SettingsResponse>((resolve) => {
      resolveToggle = resolve;
    });

    vi.mocked(apiRequest).mockResolvedValueOnce(settings).mockReturnValueOnce(toggleRequest);

    render(<SettingsScreen />);

    await screen.findByText("Play sound");
    await user.click(screen.getByRole("button", { name: "Play sound" }));

    expect(screen.getByRole("button", { name: "Save repeat" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save repeat/i })?.querySelector(".animate-spin")).toBeNull();

    resolveToggle({
      ...settings,
      timeLimitEndBehavior: "sound"
    });
  });
});
