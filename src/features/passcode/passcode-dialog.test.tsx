import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, beforeEach } from "vitest";

import { PasscodeDialog } from "@/features/passcode/passcode-dialog";
import { apiRequest } from "@/lib/client-api";

vi.mock("@/lib/client-api", () => ({
  apiRequest: vi.fn()
}));

describe("PasscodeDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("submits a 4-digit passcode and calls onUnlocked", async () => {
    const user = userEvent.setup();
    const onUnlocked = vi.fn();
    vi.mocked(apiRequest).mockResolvedValue({ unlocked: true, expiresAt: new Date().toISOString() });

    render(<PasscodeDialog onClose={vi.fn()} onUnlocked={onUnlocked} open />);

    await user.type(screen.getByLabelText(/4-digit passcode/i), "1234");
    await user.click(screen.getByRole("button", { name: /unlock controls/i }));

    expect(apiRequest).toHaveBeenCalledWith("/api/passcode/unlock", {
      body: JSON.stringify({ passcode: "1234" }),
      method: "POST"
    });
    expect(onUnlocked).toHaveBeenCalledTimes(1);
  });

  it("shows a server error when unlock fails", async () => {
    const user = userEvent.setup();
    vi.mocked(apiRequest).mockRejectedValue(new Error("Incorrect parent passcode."));

    render(<PasscodeDialog onClose={vi.fn()} onUnlocked={vi.fn()} open />);

    await user.type(screen.getByLabelText(/4-digit passcode/i), "1234");
    await user.click(screen.getByRole("button", { name: /unlock controls/i }));

    expect(await screen.findByText("Incorrect parent passcode.")).toBeInTheDocument();
  });
});
